import type { RockerSide } from "../../runtime/viewerTypes";
import { radius } from "./rocker.json";

// A 10 cm stand, integrated at a fixed step independent of display refresh.
const W2 = (2 * Math.PI * 1.22) ** 2;
const MAX_ANGLE = .215;
const STEP = 1 / 480;
const FRICTION = .11;

export function rollingOffset(angle: number) {
  return { x: radius * (Math.sin(angle) - angle), y: radius * (1 - Math.cos(angle)) };
}

export class RockerMotion {
  angle = 0;
  private speed = 0;
  private remainder = 0;

  reset() {
    this.angle = this.speed = this.remainder = 0;
  }

  push(side: RockerSide, strength: number) {
    // Limit total energy, including the height gained before this push.
    const limit = Math.sqrt(Math.max(0, 2 * W2 * (Math.cos(this.angle) - Math.cos(MAX_ANGLE))));
    const impulse = (side === "left" ? 1 : -1) * Math.min(1, strength) * 1.26;
    this.speed = Math.max(-limit, Math.min(limit, this.speed + impulse));
  }

  advance(seconds: number) {
    if (!this.speed && !this.angle) return;
    this.remainder += seconds;
    while (this.remainder >= STEP) {
      this.remainder -= STEP;
      if (Math.abs(this.speed) < .004 && Math.abs(this.angle) * W2 < FRICTION * 1.4) {
        this.reset();
        break;
      }
      const pull = -W2 * Math.sin(this.angle) - .68 * this.speed;
      this.speed += STEP * (pull - FRICTION * Math.sign(this.speed));
      this.angle += STEP * this.speed;
    }
  }
}
