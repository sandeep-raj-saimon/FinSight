#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, linkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = fileURLToPath(new URL('.', import.meta.url));
const web = join(root, 'apps/web');
const identity = join(root, 'services/identity');
const docker = join(root, 'infrastructure/docker');
const { FINSIGHT_DEV_IDENTITY_DB_PASSWORD, FINSIGHT_DEV_WEB_DB_PASSWORD, ...baseEnv } = process.env;
const children = new Set();
let interrupted = false;
let buildDirectory;

function run(label, command, args, { cwd, env = baseEnv, input, capture = false } = {}) {
  if (interrupted) throw new Error('Startup interrupted.');
  const child = spawn(command, args, {
    cwd, env, detached: true,
    stdio: [input === undefined ? 'ignore' : 'pipe', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  children.add(child);
  let output = '';
  child.stdout?.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.stdin?.on('error', () => {});
  child.stdin?.end(input);
  return new Promise((resolve, reject) => {
    child.once('error', (error) => reject(new Error(`${label} could not start (${error.code}).`)));
    child.once('close', (code, signal) => {
      children.delete(child);
      if (code === 0) resolve(output.trim());
      else reject(new Error(`${label} exited (${signal ?? code}).`));
    });
  });
}

function stopChildren(signal) {
  for (const child of children) {
    if (!child.pid) continue;
    try {
      process.kill(-child.pid, signal);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    interrupted = true;
    stopChildren('SIGTERM');
  });
}

function localOrigin(name, value) {
  let url;
  try { url = new URL(value); } catch { /* Report only the setting name. */ }
  if (!url || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an HTTP origin on localhost or 127.0.0.1.`);
  }
  return { origin: url.origin, port: Number(url.port || 80) };
}

function checkPort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', () => reject(new Error(`Cannot listen on 127.0.0.1:${port}. Check for another local server.`)));
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });
}

function localSecrets() {
  const path = join(docker, '.env.dev-runtime');
  const names = ['identityPassword', 'webPassword', 'auth0Secret', 'sessionKey'];
  if (!existsSync(path)) {
    const pending = `${path}.${process.pid}`;
    try {
      const keys = Object.fromEntries(names.map((name) => [name, randomBytes(32).toString('hex')]));
      writeFileSync(pending, JSON.stringify(keys), { mode: 0o600, flag: 'wx' });
      linkSync(pending, path);
    } catch (error) {
      if (error.code !== 'EEXIST') throw new Error('Could not save the local runtime settings.');
    } finally {
      rmSync(pending, { force: true });
    }
  }
  try {
    const keys = JSON.parse(readFileSync(path, 'utf8'));
    if (names.every((name) => /^[0-9a-f]{64}$/.test(keys[name]))) return keys;
  } catch { /* Report the path without revealing its contents. */ }
  throw new Error('Invalid local runtime settings in infrastructure/docker/.env.dev-runtime.');
}

function sql(path) {
  return readFileSync(join(root, path), 'utf8');
}

function migrations(schema, owner, initial, grants) {
  return `SET ROLE ${owner};
SELECT to_regnamespace('${schema}') IS NULL AS apply_migration \\gset
\\if :apply_migration
${sql(initial)}
\\endif
${sql(grants)}
RESET ROLE;`;
}

function initializePassword(role, password) {
  const encoded = Buffer.from(password).toString('base64');
  return `SELECT format('ALTER ROLE %I PASSWORD %L', rolname, convert_from(decode('${encoded}', 'base64'), 'UTF8'))
FROM pg_authid WHERE rolname = '${role}' AND rolpassword IS NULL \\gexec`;
}

async function checkDatabase(connectionString, query, setting) {
  const { Client } = createRequire(join(web, 'package.json'))('pg');
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await client.query(query);
  } catch {
    throw new Error(`Could not access the local database as the application runtime. If it already has a password, set ${setting} in infrastructure/docker/.env.dev-passwords.`);
  } finally {
    await client.end();
  }
}

async function ready(label, port, path, expectedStatus) {
  for (let attempt = 0; attempt < 90; attempt++) {
    if (interrupted) return;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      redirect: 'manual', signal: AbortSignal.timeout(2000),
    }).catch(() => null);
    await response?.body?.cancel();
    if (response?.status === expectedStatus) return;
    await delay(1000);
  }
  throw new Error(`${label} did not become ready on port ${port}. Check its startup logs.`);
}

function readEnv(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log('Usage: ./dev.mjs\nStarts local PostgreSQL, the Go identity API, and Next.js. See README.md for setup.');
    return;
  }
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Install Node.js 24 or newer.');
  const configured = { ...readEnv(join(web, '.env.local')), ...baseEnv };
  const passwords = readEnv(join(docker, '.env.dev-passwords'));
  const authFields = ['AUTH0_DOMAIN', 'AUTH0_CLIENT_ID', 'AUTH0_CLIENT_SECRET', 'FINSIGHT_AUTH0_AUDIENCE'];
  const missing = authFields.filter((key) => !configured[key]?.trim() || /^(synthetic-)|\.example\.invalid/.test(configured[key]));
  if (missing.length) throw new Error(`Set these nonproduction Auth0 settings in apps/web/.env.local: ${missing.join(', ')}.`);
  const issuer = new URL(configured.AUTH0_DOMAIN.includes('://') ? configured.AUTH0_DOMAIN : `https://${configured.AUTH0_DOMAIN}`);
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.pathname !== '/' || issuer.search || issuer.hash) {
    throw new Error('AUTH0_DOMAIN must identify an HTTPS Auth0 tenant.');
  }
  const app = localOrigin('APP_BASE_URL', configured.APP_BASE_URL || 'http://localhost:3000');
  const api = localOrigin('FINSIGHT_API_BASE_URL', configured.FINSIGHT_API_BASE_URL || 'http://127.0.0.1:8080');
  if (app.port === api.port) throw new Error('The web app and API need different ports.');
  await Promise.all([checkPort(app.port), checkPort(api.port)]);
  await run('Go toolchain', 'go', ['version'], { cwd: identity });
  await run('Docker Compose', 'docker', ['compose', 'version']);

  buildDirectory = mkdtempSync(join(tmpdir(), 'finsight-dev-'));
  const keys = localSecrets();
  const authSecret = configured.AUTH0_SECRET || keys.auth0Secret;
  const sessionKey = configured.FINSIGHT_WEB_SESSION_KEY || keys.sessionKey;
  for (const [name, key] of [['AUTH0_SECRET', authSecret], ['FINSIGHT_WEB_SESSION_KEY', sessionKey]]) {
    if (!/^[0-9a-f]{64}$/i.test(key) || /^(.)\1{63}$/.test(key)) {
      throw new Error(`${name} must be a 32-byte hexadecimal secret. Remove the example value to let the launcher generate one.`);
    }
  }
  const dependencyHash = createHash('sha256');
  for (const file of ['package.json', 'package-lock.json']) dependencyHash.update(readFileSync(join(web, file)));
  const stamp = dependencyHash.update(process.version).digest('hex');
  const installed = join(web, 'node_modules/.finsight-dev-lock');
  if (!existsSync(installed) || readFileSync(installed, 'utf8') !== stamp) {
    await run('Web dependency installation', 'npm', ['ci'], { cwd: web });
    writeFileSync(installed, stamp);
  }
  const binary = join(buildDirectory, 'finsight-api');
  await run('Identity API build', 'go', ['build', '-o', binary, './cmd/finsight-api'], { cwd: identity });

  const envFile = existsSync(join(docker, '.env')) ? '.env' : '.env.example';
  const compose = (args, options) => run('Local PostgreSQL', 'docker', ['compose', '--env-file', envFile, ...args], { cwd: docker, ...options });
  await compose(['up', '--wait', '--wait-timeout', '90']);
  const binding = await compose(['port', 'postgres', '5432'], { capture: true });
  const port = /^127\.0\.0\.1:(\d+)$/.exec(binding)?.[1];
  if (!port) throw new Error('PostgreSQL must publish its port on 127.0.0.1.');

  console.log('Applying local database migrations and runtime grants.');
  const admin = (args, options) => compose(['exec', '-T', 'postgres', 'sh', '-c',
    'exec psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"', 'psql', ...args], options);
  const database = await admin(['-Atc', 'SELECT current_database()'], { capture: true });
  const identityPassword = FINSIGHT_DEV_IDENTITY_DB_PASSWORD || passwords.FINSIGHT_DEV_IDENTITY_DB_PASSWORD || keys.identityPassword;
  const webPassword = FINSIGHT_DEV_WEB_DB_PASSWORD || passwords.FINSIGHT_DEV_WEB_DB_PASSWORD || keys.webPassword;
  await admin(['-f', '-'], { capture: true, input: `
SELECT pg_advisory_lock(663871023);
${sql('infrastructure/docker/provision-m0-roles.sql')}
${migrations('identity', 'finsight_identity_owner',
    'services/identity/migrations/0001_create_identity.sql',
    'services/identity/migrations/0002_grant_identity_runtime.sql')}
${migrations('web_sessions', 'finsight_web_owner',
    'apps/web/migrations/0001_create_web_sessions.sql',
    'apps/web/migrations/0002_grant_web_runtime.sql')}
BEGIN;
-- Retire the database privileges granted by the first local launcher.
SELECT 'REVOKE ALL ON SCHEMA identity FROM finsight_dev_identity; REVOKE ALL ON TABLE identity.users, identity.tenants, identity.memberships FROM finsight_dev_identity'
WHERE EXISTS (SELECT FROM pg_roles WHERE rolname = 'finsight_dev_identity') \\gexec
SELECT 'REVOKE ALL ON SCHEMA web_sessions FROM finsight_dev_web; REVOKE ALL ON TABLE web_sessions.sessions FROM finsight_dev_web'
WHERE EXISTS (SELECT FROM pg_roles WHERE rolname = 'finsight_dev_web') \\gexec
${initializePassword('finsight_identity_runtime', identityPassword)}
${initializePassword('finsight_web_runtime', webPassword)}
COMMIT;
` });

  const dsn = (user, password) => `postgresql://${user}:${encodeURIComponent(password)}@127.0.0.1:${port}/${encodeURIComponent(database)}?sslmode=disable`;
  const identityDatabase = dsn('finsight_identity_runtime', identityPassword);
  const webDatabase = dsn('finsight_web_runtime', webPassword);
  await checkDatabase(webDatabase, 'SELECT 1 FROM web_sessions.sessions LIMIT 0', 'FINSIGHT_DEV_WEB_DB_PASSWORD');
  await checkDatabase(identityDatabase, 'SELECT 1 FROM identity.users LIMIT 0', 'FINSIGHT_DEV_IDENTITY_DB_PASSWORD');
  const servers = Promise.race([
    run('Identity API', binary, [], { cwd: identity, env: {
      ...baseEnv,
      FINSIGHT_API_ADDR: `127.0.0.1:${api.port}`,
      FINSIGHT_AUTH0_ISSUER: issuer.href,
      FINSIGHT_AUTH0_AUDIENCE: configured.FINSIGHT_AUTH0_AUDIENCE,
      FINSIGHT_AUTH0_WEB_CLIENT_ID: configured.AUTH0_CLIENT_ID,
      FINSIGHT_IDENTITY_DATABASE_URL: identityDatabase,
    } }),
    run('Next.js', process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(app.port)], {
      cwd: web, env: {
        ...configured, APP_BASE_URL: app.origin, FINSIGHT_API_BASE_URL: `http://127.0.0.1:${api.port}`,
        AUTH0_SECRET: authSecret, FINSIGHT_WEB_SESSION_KEY: sessionKey,
        FINSIGHT_WEB_DATABASE_URL: webDatabase,
      },
    }),
  ]).then(() => { throw new Error('An application process stopped.'); });
  await Promise.race([servers, Promise.all([ready('Identity API', api.port, '/readyz', 200), ready('Next.js', app.port, '/', 200)])]);
  if (!interrupted) console.log(`\nFinSight is ready at ${app.origin}. Press Ctrl+C to stop both applications.\n`);
  await servers;
}

try {
  await main();
} catch (error) {
  if (!interrupted) {
    console.error(error instanceof TypeError ? 'FinSight configuration contains an invalid URL.' : error.message);
    process.exitCode = 1;
  }
} finally {
  interrupted = true;
  stopChildren('SIGTERM');
  for (let attempt = 0; children.size && attempt < 50; attempt++) await delay(100);
  stopChildren('SIGKILL');
  if (buildDirectory) rmSync(buildDirectory, { recursive: true, force: true });
}
