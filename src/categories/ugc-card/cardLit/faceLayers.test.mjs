import assert from "node:assert/strict";
import test from "node:test";
import { FACE_DEPTH, FACE_LAYERS, packFaceSource } from "./faceLayers.ts";
import { getUnityCardLitFaceFragmentShaderSource } from "./shaders.ts";

test("all 13 face sources survive packing into seven RGBA slices", () => {
  assert.equal(FACE_LAYERS[0][0], "mainTex");
  assert.equal(FACE_DEPTH, 7);
  assert.equal(new Set(FACE_LAYERS.map(([name]) => name)).size, 13);
  const packed = new Uint8Array(8 * FACE_DEPTH);
  const input = FACE_LAYERS.map((_, i) => Uint8Array.from({ length: 8 }, (_, j) => i * 8 + j));
  FACE_LAYERS.forEach((source, i) => packFaceSource(packed, 8, source, input[i]));
  const shader = getUnityCardLitFaceFragmentShaderSource();
  for (const [i, [name, slice, channel]] of FACE_LAYERS.entries()) {
    const normal = /Normal/i.test(name);
    const scalar = /Mask|Distort/.test(name);
    assert.equal(channel !== undefined, scalar);
    for (const offset of [0, 4]) {
      const start = 8 * slice + offset;
      if (scalar) {
        assert.equal(packed[start + channel], input[i][offset]);
        assert.ok(shader.includes(`${slice}.0)).${"rgba"[channel].repeat(4)}.rgb`));
      } else {
        const n = normal ? 4 : 3;
        assert.deepEqual(packed.slice(start, start + n), input[i].slice(offset, offset + n));
      }
    }
  }
});

test("absent face sources still give flat normals and white masks", () => {
  const packed = new Uint8Array(4 * FACE_DEPTH);
  for (const source of FACE_LAYERS) packFaceSource(packed, 4, source, null);
  for (const [name, slice, channel] of FACE_LAYERS) {
    if (channel !== undefined) assert.equal(packed[4 * slice + channel], 255);
    else assert.deepEqual(Array.from(packed.slice(4 * slice, 4 * slice + 4)),
      /Normal/i.test(name) ? [128, 128, 255, 255] : [255, 255, 255, 255]);
  }
});
