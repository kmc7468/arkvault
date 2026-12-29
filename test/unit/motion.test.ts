import { describe, expect, test } from "vitest";
import { VelocityTracker } from "#lib/ui/gestures/velocity.ts";
import { MOVE, coastDistance, coastVelocity, fallMotion, releaseMotion } from "#lib/ui/motion.ts";

// In px/ms, right after the motion is started
const getStartVelocity = ({ duration, easing }: typeof MOVE, distance: number) => {
  return (easing(0.001) * distance) / (0.001 * duration);
};

describe("releaseMotion", () => {
  test("starts at the speed of the finger", () => {
    for (const [distance, velocity] of [
      [400, 3],
      [-400, -3],
      [100, 2],
      [100, -0.3],
    ] as const) {
      const motion = releaseMotion(distance, velocity);
      expect(getStartVelocity(motion, distance)).toBeCloseTo(velocity, 1);
      expect(motion.easing(1)).toBe(1);
    }
  });

  test("becomes shorter instead of overshooting", () => {
    const motion = releaseMotion(100, 2);
    expect(motion.duration).toBeCloseTo(150);
    for (let time = 0; time <= 1; time += 0.05) {
      expect(motion.easing(time)).toBeLessThanOrEqual(1);
    }
    expect(releaseMotion(100, 100).duration).toBe(100);
  });

  test("moves immediately even if the finger was still", () => {
    expect(releaseMotion(100, 0).duration).toBe(MOVE.duration);
    expect(releaseMotion(100, 0).easing(0.3)).toBeGreaterThan(0.4);
    expect(releaseMotion(0, 1)).toBe(MOVE);
  });
});

describe("fallMotion", () => {
  test("starts at the speed of the finger", () => {
    for (const velocity of [0, 0.5, 2, 4]) {
      expect(getStartVelocity(fallMotion(600, velocity), 600)).toBeCloseTo(velocity, 1);
    }
    expect(getStartVelocity(fallMotion(600, -1), 600)).toBeCloseTo(0, 1);
  });

  test("never slows down", () => {
    for (const velocity of [0, 1, 4]) {
      const { easing } = fallMotion(600, velocity);
      expect(easing(1)).toBe(1);
      expect(easing(1) - easing(0.9)).toBeGreaterThanOrEqual(easing(0.1) - easing(0) - 1e-9);
    }
  });
});

test("coasts at the speed of the finger", () => {
  const distance = coastDistance(2);
  expect(getStartVelocity(MOVE, distance)).toBeCloseTo(2, 1);
  expect(coastVelocity(2, 0)).toBe(2);
  expect(coastVelocity(2, 150)).toBeCloseTo(0.5);
  expect(coastVelocity(2, 1000)).toBe(0);
});

describe("VelocityTracker", () => {
  test("measures the recent velocity", () => {
    const velocity = new VelocityTracker();
    for (let time = 0; time <= 200; time += 10) {
      velocity.add(time, { x: 0, y: time <= 100 ? 0 : (time - 100) * 2 });
    }
    expect(velocity.get(200)).toEqual({ x: 0, y: 2 });
  });

  test("is still if the finger has stopped", () => {
    const velocity = new VelocityTracker();
    velocity.add(0, { x: 0, y: 0 });
    velocity.add(10, { x: 0, y: 30 });
    expect(velocity.get(150)).toEqual({ x: 0, y: 0 });
    velocity.reset();
    expect(velocity.get(10)).toEqual({ x: 0, y: 0 });
  });
});
