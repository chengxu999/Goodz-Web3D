import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector2, Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { getUnityRenderDevicePixelRatio } from "../../config/unityScene";
import { createTurntableGestureController } from "../../runtime/interaction/turntableGesture";
import type { RockerSide, ViewerRuntime } from "../../runtime/viewerTypes";
import type { CategoryViewerOptions } from "../types";
import { artworkError, orderedPlates, type LayeredStandeeItem } from "./catalog";
import { baseGeometry, bridgeGeometry, plateGeometry, runnerGeometry, tableGeometry } from "./geometry";
import { acrylicMaterial } from "./material";
import { RockerMotion, rollingOffset } from "./motion";

function loadPrint(scene: Scene, url: string, index?: number) {
  return new Promise<Texture>((resolve, reject) => {
    const texture = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE,
      () => resolve(texture), () => reject(artworkError(index)));
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  });
}

export async function createLayeredStandeeViewer(
  canvas: HTMLCanvasElement,
  item: LayeredStandeeItem,
  _sharedAssets: null,
  options: CategoryViewerOptions = {}
): Promise<ViewerRuntime> {
  const plates = orderedPlates(item.plates, item.baseType);
  const rocker = item.baseType === "rocker" ? item : undefined;
  let separation = 0;
  const listeners = new AbortController();
  const { signal } = listeners;
  const preview = document.createElement("img");
  function fallback() {
    preview.src = item.thumbnailUrl;
    preview.alt = item.name;
    preview.style.cssText = "position:absolute;inset:0;margin:auto;width:min(82vw,78vh);pointer-events:none";
    canvas.after(preview);
    canvas.style.display = "none";
  }

  canvas.hidden = false;
  canvas.style.display = "block";
  let engine: Engine;
  try {
    engine = new Engine(canvas, true, { preserveDrawingBuffer: true, alpha: true });
  } catch {
    fallback();
    return {
      resize() {}, setDisplayRegion() {}, setRotation() {}, getRotation: () => ({ yaw: 0, pitch: 0 }),
      dispose: () => preview.remove()
    };
  }
  const scene = new Scene(engine);
  const pitch = new TransformNode("pitch", scene);
  const root = new TransformNode("stand", scene);
  root.parent = pitch;
  root.position.y = rocker ? -850 : -725;
  const stand = rocker ? new TransformNode("rock", scene) : root;
  if (rocker) stand.parent = root;
  const turntable = createTurntableGestureController({
    canvas, objectRoot: root, pitchRoot: pitch, yawRoot: root,
    localEulerDegrees: Vector3.Zero(), initialYawDegrees: 0
  });
  function dispose() {
    listeners.abort();
    preview.remove();
    turntable.dispose();
    engine.dispose();
  }

  try {
    scene.clearColor = options.transparentBackground ? new Color4(0, 0, 0, 0) : new Color4(.905, .924, .955, 1);
    const camera = new FreeCamera("eye", new Vector3(0, rocker ? 620 : 520, -8200), scene);
    camera.maxZ = 12000;
    camera.setTarget(Vector3.Zero());
    let region = options.displayRegion;
    function resize() {
      engine.setHardwareScalingLevel(1 / getUnityRenderDevicePixelRatio(options.renderDevicePixelRatio));
      engine.resize();
      const { clientWidth: w, clientHeight: h } = canvas;
      const width = 1590 + 640 * separation;
      const units = rocker
        ? (region ? width * 1.245 / region.width : Math.max(width / w, width * 1.245 / h))
        : (region ? 1820 / region.width : Math.max(1560 / w, 1850 / h));
      camera.fov = 2 * Math.atan(.5 * h * units / camera.position.length());
      camera.unfreezeProjectionMatrix();
      if (region) {
        const projection = camera.getProjectionMatrix(true);
        projection.setRowFromFloats(2, 2 * region.center.x / w - 1, 1 - 2 * region.center.y / h, projection.m[10], 1);
        camera.freezeProjectionMatrix(projection);
      }
    }
    resize();
    window.addEventListener("resize", resize, { signal });
    canvas.addEventListener("webglcontextlost", fallback, { signal });
    canvas.addEventListener("webglcontextrestored", () => {
      preview.remove();
      canvas.style.display = "block";
      resize();
    }, { signal });

    const loading = Promise.all([
      ...plates.map((plate, i) => loadPrint(scene, plate.image, i)),
      ...(item.baseType === "rocker" ? [] : [loadPrint(scene, item.baseUrl)])
    ]);
    const request = options.signal;
    const textures = request ? await Promise.race([
      loading,
      new Promise<never>((_, reject) => {
        request.throwIfAborted();
        request.addEventListener("abort", () => reject(request.reason), { once: true, signal });
      })
    ]) : await loading;
    const motion = new RockerMotion();
    const platesAndBase = [...plates, null];
    const layers = platesAndBase.map((plate, i) => {
      const mesh = new Mesh(plate?.id ?? (rocker ? "bridge" : "base"), scene);
      mesh.parent = stand;
      mesh.position.z = plate ? -plate.z : 0;
      const material = acrylicMaterial(scene, plates, textures, i, plate ? 0 : rocker?.bridge.y);
      if (item.baseType === "rocker") {
        if (plate) textures[i].anisotropicFilteringLevel = 8;
        else mesh.position.y = item.bridge.y;
        (plate ? runnerGeometry(plate) : bridgeGeometry()).applyToMesh(mesh);
      } else {
        material.setVector2("baseSize", new Vector2(item.base.width, item.base.depth));
        (plate ? plateGeometry(plate, item.thickness) : baseGeometry(item)).applyToMesh(mesh);
      }
      material.setVector3("eye", camera.position);
      mesh.material = material;
      const tilt = i === 0 ? [.046, .040, 3.9, 1120]
        : i === plates.length - 1 ? [-.050, .044, .4, 300] : [.004, .030, 2.1, 950];
      material.setVector3("lean", Vector3.FromArray(tilt));
      return { mesh, material, center: tilt[3] };
    });

    const table = rocker && new Mesh("table", scene);
    const shadow = table && acrylicMaterial(scene, plates, textures, -1);
    if (table && shadow) {
      table.parent = root;
      table.isPickable = false;
      tableGeometry().applyToMesh(table);
      table.material = shadow;
    }

    let previous = performance.now();
    const handlers = new Set<(side: RockerSide) => void>();
    const controls: ViewerRuntime["rocker"] = rocker ? {
      setSeparation(progress) {
        if (!Number.isFinite(progress)) return;
        separation = Math.min(1, Math.max(0, progress));
        motion.reset();
        plates.forEach(({ z }, i) => {
          const mesh = layers[i].mesh;
          mesh.position.z = -z * (1 + separation * (i === 2 ? 3.1 : 2));
          mesh.position.y = i === 1 ? 330 * separation : 0;
        });
        resize();
      },
      rock(side, strength = .72) {
        if (separation || !Number.isFinite(strength) || strength <= 0) return;
        if (!motion.angle) previous = performance.now();
        motion.push(side, strength);
      },
      onPress(callback) {
        handlers.add(callback);
        return () => handlers.delete(callback);
      }
    } : undefined;

    if (rocker && controls) {
      let down: PointerEvent | null = null;
      let last: RockerSide = "right";
      canvas.addEventListener("pointerdown", event => {
        if (event.isPrimary) down = event;
      }, { signal });
      canvas.addEventListener("pointermove", event => {
        if (down?.pointerId === event.pointerId &&
          Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) >= 7) down = null;
      }, { signal });
      canvas.addEventListener("pointercancel", () => { down = null; }, { signal });
      canvas.addEventListener("pointerup", event => {
        if (down?.pointerId !== event.pointerId) return;
        const distance = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);
        down = null;
        if (distance >= 7) return;
        const rect = canvas.getBoundingClientRect();
        const hit = scene.pick(event.clientX - rect.left, event.clientY - rect.top);
        if (!hit?.pickedPoint) return;
        const { x } = Vector3.TransformCoordinates(hit.pickedPoint, stand.getWorldMatrix().clone().invert());
        last = Math.abs(x) < 40 ? (last === "left" ? "right" : "left") : (x < 0 ? "left" : "right");
        controls.rock(last, (.76 + .5 * Math.min(1, Math.abs(x) / rocker.halfWidth)) / 1.26);
        handlers.forEach(handler => handler(last));
      }, { signal });
      signal.addEventListener("abort", () => handlers.clear());
    }

    const key = new Vector3(-.46, .85, -1).normalize();
    const lamps = [new Vector3(.60, .92, -.66).normalize(), new Vector3(-.74, .78, -.52).normalize()];
    function draw() {
      turntable.applyRotation();
      if (rocker) {
        const now = performance.now();
        motion.advance((now - previous) / 1000);
        previous = now;
        const { x, y } = rollingOffset(motion.angle);
        stand.rotation.z = motion.angle;
        stand.position.set(x, y, 0);
      }
      const inverse = stand.computeWorldMatrix(true).clone().invert();
      const light = separation ? Vector3.Up() : Vector3.TransformNormal(key, inverse);
      const eye = Vector3.TransformCoordinates(camera.position, inverse);
      const toRoom = pitch.getWorldMatrix().clone().invert();
      if (rocker && table && shadow) {
        const world = root.getWorldMatrix();
        table.isVisible = !separation && Vector3.TransformCoordinates(camera.position, world.clone().invert()).y > 0;
        shadow.setMatrix("toStand", world.multiply(inverse));
        shadow.setVector2("contact", new Vector2(-rocker.radius * motion.angle, rocker.radius));
        shadow.setVector3("light", light);
      }
      const spots = lamps.map(lamp => {
        const d = Vector3.TransformNormal(lamp, inverse);
        const x = d.x * 3 + 2.4 * motion.angle;
        const k = 2300 / Math.hypot(x, d.y);
        return { x: x * k, y: d.y * k };
      });
      for (const [i, { material, mesh, center }] of layers.entries()) {
        material.setVector3("light", light);
        if (rocker) mesh.alphaIndex = (eye.z < 0 ? [1, 3, 4, 2] : [4, 3, 1, 2])[i];
        else mesh.alphaIndex = i === plates.length ? (eye.y < 0 ? 6 : 0) : (eye.z < 0 ? i + 1 : plates.length - i);
        if (i === plates.length) continue;
        material.setMatrix("toRoom", toRoom);
        material.setFloat("mirror", eye.z < 0 ? .4 : .28);
        material.setVector4("lamp", new Vector4(spots[0].x, center + spots[0].y, spots[1].x, center + spots[1].y));
      }
      scene.render();
    }
    await scene.whenReadyAsync();
    draw();
    engine.runRenderLoop(draw);
    return {
      dispose, resize, rocker: controls,
      setRotation: turntable.setRotation,
      getRotation: turntable.getRotation,
      setDisplayRegion(value) { region = value; resize(); }
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
