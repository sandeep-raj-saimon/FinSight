import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import type { SessionData } from "@auth0/nextjs-auth0/types";
import { Pool } from "pg";
import { PostgresSessionStore, SESSION_MAX_SECONDS } from "./session-store.ts";

const database = process.env.FINSIGHT_WEB_TEST_DATABASE_URL;

test("web sessions are encrypted, locked across connections, and cannot be revived", { skip: !database }, async () => {
  const key = randomBytes(32).toString("hex");
  const store = new PostgresSessionStore(database!, key);
  const otherStore = new PostgresSessionStore(database!, key);
  const databasePool = new Pool({ connectionString: database });
  const id = randomBytes(16).toString("hex");
  const expiredID = randomBytes(16).toString("hex");
  const now = Math.floor(Date.now() / 1000);
  const data: SessionData = {
    user: { sub: "auth0|synthetic-user" },
    tokenSet: { accessToken: "synthetic-access", refreshToken: "synthetic-refresh", expiresAt: now + 60 },
    internal: { createdAt: now, sid: "synthetic-idp-session" },
  };

  try {
    await assert.rejects(databasePool.query("SELECT 1 FROM identity.users LIMIT 1"), { code: "42501" });
    await store.set(id, data);
    assert.deepEqual(await store.get(id), data);
    const encrypted = await databasePool.query<{ payload: Buffer }>("SELECT payload FROM web_sessions.sessions WHERE id = $1", [id]);
    assert.equal(encrypted.rows[0].payload.includes("synthetic-access"), false);

    let renewals = 0;
    const renew = (instance: PostgresSessionStore) => instance.withSessionLock(() => instance.get(id), async () => {
      const session = await instance.get(id);
      assert.ok(session);
      if (session.tokenSet.accessToken === "synthetic-access") {
        renewals++;
        await new Promise<void>((resolve) => setTimeout(resolve, 40));
        session.tokenSet.accessToken = "synthetic-renewed";
        assert.equal(await instance.update(id, session), true);
      }
    });
    await Promise.all([renew(store), renew(otherStore)]);
    assert.equal(renewals, 1);
    assert.equal((await store.get(id))?.tokenSet.accessToken, "synthetic-renewed");

    await store.withSessionLock(() => store.get(id), () => store.deleteCurrent());
    assert.equal(await otherStore.update(id, data), false);
    assert.equal(await otherStore.get(id), null);

    await store.set(expiredID, { ...data, internal: { ...data.internal, createdAt: now - SESSION_MAX_SECONDS - 10 } });
    assert.equal(await store.get(expiredID), null);
    assert.equal(await store.update(expiredID, data), false);
  } finally {
    await store.delete(id);
    await store.delete(expiredID);
    await Promise.all([store.close(), otherStore.close(), databasePool.end()]);
  }
});
