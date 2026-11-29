import assert from "node:assert/strict";
import { inspect } from "node:util";
import test from "node:test";
import { appOrigin, sessionAPIOrigin, webConfig } from "./config.ts";

test("invalid URL settings report only the setting name", (t) => {
  const value = "https://user:synthetic-secret@[invalid-host";
  const env = {
    APP_BASE_URL: "https://web.example.invalid",
    FINSIGHT_API_BASE_URL: "https://api.example.invalid",
    AUTH0_DOMAIN: "login.example.invalid",
    AUTH0_CLIENT_ID: "synthetic-web-client",
    AUTH0_CLIENT_SECRET: "synthetic-client-secret",
    AUTH0_SECRET: "1".repeat(64),
    FINSIGHT_AUTH0_AUDIENCE: "https://api.example.invalid",
    FINSIGHT_WEB_DATABASE_URL: "postgresql://db.example.invalid/web",
    FINSIGHT_WEB_SESSION_KEY: "2".repeat(64),
  };
  for (const [name, setting] of Object.entries(env)) {
    const previous = process.env[name];
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
    process.env[name] = setting;
  }
  assert.doesNotThrow(webConfig);
  for (const [name, read] of [
    ["APP_BASE_URL", appOrigin],
    ["FINSIGHT_API_BASE_URL", sessionAPIOrigin],
    ["AUTH0_DOMAIN", webConfig],
    ["FINSIGHT_WEB_DATABASE_URL", webConfig],
  ] as const) {
    process.env[name] = value;
    assert.throws(() => read(), (error) => {
      assert.match(String(error), new RegExp(name));
      assert.doesNotMatch(inspect(error), /synthetic-secret/);
      return true;
    });
    process.env[name] = env[name];
  }
});
