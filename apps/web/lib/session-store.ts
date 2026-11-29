import { AsyncLocalStorage } from "node:async_hooks";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { SessionData, SessionDataStore } from "@auth0/nextjs-auth0/types";
import { Pool, type PoolClient } from "pg";

export const SESSION_IDLE_SECONDS = 30 * 60;
export const SESSION_MAX_SECONDS = 8 * 60 * 60;

interface SessionOperation {
  id?: string;
  client?: PoolClient;
}

export class PostgresSessionStore implements SessionDataStore {
  private readonly pool: Pool;
  private readonly key: Buffer;
  private readonly operation = new AsyncLocalStorage<SessionOperation>();

  constructor(databaseURL: string, encryptionKey: string) {
    if (!/^[a-f0-9]{64}$/i.test(encryptionKey)) {
      throw new Error("FINSIGHT_WEB_SESSION_KEY must contain 64 hexadecimal characters.");
    }
    this.key = Buffer.from(encryptionKey, "hex");
    this.pool = new Pool({ connectionString: databaseURL, max: 10, connectionTimeoutMillis: 5_000, statement_timeout: 5_000 });
    this.pool.on("error", () => console.error("A web session database connection was lost."));
  }

  async get(id: string): Promise<SessionData | null> {
    const operation = this.operation.getStore();
    if (operation && !operation.client) operation.id = id;
    const result = await this.connection(id).query<{ payload: Buffer }>(
      "SELECT payload FROM web_sessions.sessions WHERE id = $1 AND expires_at > statement_timestamp()",
      [id],
    );
    const row = result.rows[0];
    return row ? this.decrypt(id, row.payload) : null;
  }

  async set(id: string, session: SessionData): Promise<void> {
    // Limit expired-row cleanup to a small batch on each newly established session.
    await this.pool.query(`DELETE FROM web_sessions.sessions WHERE id IN (
      SELECT id FROM web_sessions.sessions WHERE expires_at <= statement_timestamp()
      ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
    )`);
    await this.pool.query(
      "INSERT INTO web_sessions.sessions (id, payload, expires_at) VALUES ($1, $2, $3)",
      [id, this.encrypt(id, session), expiry(session)],
    );
  }

  async update(id: string, session: SessionData): Promise<boolean> {
    const result = await this.connection(id).query(
      `UPDATE web_sessions.sessions SET payload = $2, expires_at = $3
       WHERE id = $1 AND expires_at > statement_timestamp()`,
      [id, this.encrypt(id, session), expiry(session)],
    );
    return result.rowCount === 1;
  }

  async delete(id: string): Promise<void> {
    await this.connection(id).query("DELETE FROM web_sessions.sessions WHERE id = $1", [id]);
  }

  async deleteCurrent(): Promise<void> {
    const id = this.operation.getStore()?.id;
    if (id) await this.delete(id);
  }

  async withSessionLock<T>(readSession: () => Promise<unknown>, action: () => Promise<T>): Promise<T> {
    const operation: SessionOperation = {};
    return this.operation.run(operation, async () => {
      await readSession();
      if (!operation.id) return action();

      const client = await this.pool.connect();
      operation.client = client;
      try {
        await client.query("BEGIN");
        // The SDK decrypts the cookie and supplies a stable row ID, even after the cookie rolls.
        await client.query("SELECT id FROM web_sessions.sessions WHERE id = $1 FOR UPDATE", [operation.id]);
        const result = await action();
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          client.release(true);
          operation.client = undefined;
        }
        throw error;
      } finally {
        if (operation.client) client.release();
      }
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private connection(id: string): PoolClient | Pool {
    const operation = this.operation.getStore();
    return operation?.id === id && operation.client ? operation.client : this.pool;
  }

  private encrypt(id: string, session: SessionData): Buffer {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    cipher.setAAD(Buffer.from(id));
    const payload = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), payload]);
  }

  private decrypt(id: string, payload: Buffer): SessionData {
    const decipher = createDecipheriv("aes-256-gcm", this.key, payload.subarray(0, 12));
    decipher.setAAD(Buffer.from(id));
    decipher.setAuthTag(payload.subarray(12, 28));
    const session = Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]);
    return JSON.parse(session.toString("utf8")) as SessionData;
  }
}

function expiry(session: SessionData): Date {
  const absolute = (session.internal.createdAt + SESSION_MAX_SECONDS) * 1000;
  return new Date(Math.min(Date.now() + SESSION_IDLE_SECONDS * 1000, absolute));
}
