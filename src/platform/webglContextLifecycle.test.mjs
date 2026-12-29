import assert from "node:assert/strict";
import test from "node:test";
import { webglEngineOptions } from "./webglContextLifecycle.ts";

test("context recovery stays enabled unless the host explicitly takes ownership", () => {
  const defaults = webglEngineOptions(false, true);
  assert.equal(defaults.doNotHandleContextLost, false);
  assert.deepEqual(webglEngineOptions(false, true, true), defaults);
  assert.deepEqual(webglEngineOptions(false, true, false), { ...defaults, doNotHandleContextLost: true });
  assert.equal(webglEngineOptions(false, true).doNotHandleContextLost, false);
});
