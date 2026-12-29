import assert from "node:assert/strict";
import test from "node:test";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import { createUnityCardBagShadowSystem } from "./unityShadows.ts";

for (const format of ["HalfFloat", "Float", "Byte"]) {
  test(`directional shadows use a single channel only for filterable float depth (${format})`, (t) => {
    const engine = new NullEngine();
    t.after(() => engine.dispose());
    const caps = engine.getCaps();
    caps.textureHalfFloatRender = caps.textureHalfFloatLinearFiltering = format === "HalfFloat";
    caps.textureFloatRender = caps.textureFloatLinearFiltering = format === "Float";
    const scene = new Scene(engine);
    const camera = new FreeCamera("camera", Vector3.Zero(), scene);
    const keyLight = new DirectionalLight("key", Vector3.Down(), scene);
    const { binding } = createUnityCardBagShadowSystem({ scene, camera, keyLight, enabled: true });
    assert.equal(binding.key.depthIsFloat, format !== "Byte");
    assert.equal(keyLight.getShadowGenerator(camera).useRedTextureFormat, format !== "Byte");
    assert.equal(binding.key.texture.getSize().width, 4096);
    assert.equal(binding.key.softnessTexels * binding.key.texelSize.x, 1.35 / 4096);
  });
}
