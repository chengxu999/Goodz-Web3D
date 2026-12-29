import assert from "node:assert/strict";
import test from "node:test";
import { releaseCanvasWebglContext } from "./webglContextLifecycle.ts";

test("shrink a live drawing buffer before losing its context", () => {
  let sizeAtLoss;
  const canvas = {
    width: 800, height: 600,
    getContext: () => ({
      getExtension: (name) => name === "WEBGL_lose_context" && {
        loseContext() { sizeAtLoss = [canvas.width, canvas.height]; }
      }
    })
  };
  assert.equal(releaseCanvasWebglContext(canvas), true);
  assert.deepEqual(sizeAtLoss, [1, 1]);
});

test("leave the canvas intact when context loss is unavailable", () => {
  const canvas = { width: 800, height: 600, getContext: () => ({ getExtension: () => null }) };
  assert.equal(releaseCanvasWebglContext(canvas), false);
  assert.deepEqual([canvas.width, canvas.height], [800, 600]);
});
