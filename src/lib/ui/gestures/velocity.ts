import type { Point } from "./zoom.ts";

const WINDOW_MS = 100;

export class VelocityTracker {
  private samples: (Point & { time: number })[] = [];

  reset() {
    this.samples = [];
  }

  add(time: number, { x, y }: Point) {
    this.samples = this.samples.filter((sample) => time - sample.time <= WINDOW_MS);
    this.samples.push({ time, x, y });
  }

  // In px/ms. Becomes slower while the finger is still
  get(time: number): Point {
    const samples = this.samples.filter((sample) => time - sample.time <= WINDOW_MS);
    const first = samples[0];
    const last = samples.at(-1);
    if (!first || !last || first === last) return { x: 0, y: 0 };

    const elapsed = time - first.time;
    return { x: (last.x - first.x) / elapsed, y: (last.y - first.y) / elapsed };
  }
}
