import assert from "node:assert/strict";
import { test } from "node:test";
import { isDemoMode } from "./demo-mode.ts";

test("only the exact demo mode flag enables the demo", (context) => {
  const previous = process.env.FINSIGHT_DEMO_MODE;
  context.after(() => {
    if (previous === undefined) delete process.env.FINSIGHT_DEMO_MODE;
    else process.env.FINSIGHT_DEMO_MODE = previous;
  });

  delete process.env.FINSIGHT_DEMO_MODE;
  assert.equal(isDemoMode(), false);
  for (const value of ["", "false", "TRUE", "1", "true "]) {
    process.env.FINSIGHT_DEMO_MODE = value;
    assert.equal(isDemoMode(), false);
  }
  process.env.FINSIGHT_DEMO_MODE = "true";
  assert.equal(isDemoMode(), true);
});
