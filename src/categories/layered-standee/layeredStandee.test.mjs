import assert from "node:assert/strict";
import test from "node:test";
import { LAYERED_STANDEE_CATEGORY, orderedPlates } from "./catalog.ts";
import { baseGeometry, bridgeGeometry, foot, plateGeometry, runnerGeometry } from "./geometry.ts";
import { RockerMotion, rollingOffset } from "./motion.ts";

const [item] = LAYERED_STANDEE_CATEGORY.items;
const [disc, figure, cloud] = item.plates;

for (const plates of [
  [cloud, disc],
  item.plates,
  [disc, { ...figure, z: -60 }, { ...figure, z: 60 }, cloud]
]) {
  test(`builds ${plates.length} freestanding plates and their matching slots`, () => {
    const sorted = orderedPlates(plates);
    assert.equal(sorted.length, plates.length);
    const base = baseGeometry({ ...item, plates });
    assert.ok(base.positions.every(Number.isFinite));
    for (const [i, plate] of sorted.entries()) {
      if (i) assert.ok(plate.z - sorted[i - 1].z > item.thickness);
      const data = plateGeometry(plate, item.thickness);
      assert.ok(data.positions.every(Number.isFinite) && data.normals.every(Number.isFinite));
      assert.ok(Math.min(...data.positions.filter((_, j) => j % 3 === 1)) > -item.base.thickness);
      const [l, r] = foot(plate);
      for (const x of [l + 12, r - 12]) {
        assert.ok(base.positions.some((v, j) => j % 3 === 0 && Math.abs(v - x) < .001 &&
          base.positions[j + 1] === 0 && base.positions[j + 2] === -plate.z + item.thickness / 2 + 4));
      }
    }
  });
}

for (const count of [0, 1, 5]) {
  test(`rejects ${count} plates before opening a WebGL context`, () => {
    assert.throws(() => orderedPlates(Array(count).fill(disc)), new RegExp(`2 to 4 plates, received ${count}`));
  });
}

test("both rocker cuts roll on the table without lifting the bridge", () => {
  const rocker = LAYERED_STANDEE_CATEGORY.items[1];
  const [rear, middle, front] = rocker.plates;
  assert.equal(rocker.baseType, "rocker");
  assert.deepEqual(rear.outline.slice(0, 73), front.outline.slice(0, 73));
  const bridge = bridgeGeometry();
  assert.ok(bridge.positions.every(Number.isFinite));
  const [half, low, high] = rocker.slot;
  assert.ok(rocker.bridge.tenon < half && rocker.bridge.y < high);
  assert.ok(rocker.bridge.y - rocker.bridge.thickness > low);
  assert.ok(Math.min(...middle.outline.map(([, y]) => y)) < rocker.bridge.y);
  for (const plate of [rear, front]) {
    const { positions } = runnerGeometry(plate);
    for (let step = -120; step <= 120; step++) {
      const angle = step * Math.PI / 1800;
      const { y } = rollingOffset(angle);
      let bottom = Infinity;
      for (let i = 0; i < positions.length; i += 3) {
        bottom = Math.min(bottom, positions[i] * Math.sin(angle) + positions[i + 1] * Math.cos(angle) + y);
      }
      assert.ok(Math.abs(bottom) < 1);
    }
  }
});

for (const side of ["left", "right"]) {
  for (const count of [1, 10]) {
    test(`rocker settles at rest after ${count} pushes on the ${side}`, () => {
      const motion = new RockerMotion();
      for (let i = 0; i < count; i++) motion.push(side, count === 1 ? .72 : 1);
      motion.advance(1 / 60);
      assert.equal(Math.sign(motion.angle), side === "left" ? 1 : -1);
      let peak = 0;
      for (let i = 0; i < 7 * 480; i++) {
        motion.advance(1 / 480);
        peak = Math.max(peak, Math.abs(motion.angle) * 180 / Math.PI);
      }
      assert.ok(peak <= 12.5 && (count === 1 ? peak > 6 && peak < 7 : peak > 10));
      assert.equal(motion.angle, 0);
      motion.advance(1);
      assert.equal(motion.angle, 0);
    });
  }
}
