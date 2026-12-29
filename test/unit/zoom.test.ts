import { describe, expect, it } from "vitest";
import { IDENTITY, clampPosition, containSize, zoomAt } from "#lib/ui/gestures/zoom.ts";

const container = { width: 400, height: 800 };

describe("containSize", () => {
  it("fits landscape and portrait contents", () => {
    expect(containSize({ width: 4000, height: 3000 }, container)).toEqual({
      width: 400,
      height: 300,
    });
    expect(containSize({ width: 1000, height: 4000 }, container)).toEqual({
      width: 200,
      height: 800,
    });
  });
});

describe("zoomAt", () => {
  it("keeps the touched content under the fingers", () => {
    const point = { x: 100, y: -50 };
    const zoomed = zoomAt(IDENTITY, 2, point);
    expect(zoomed).toEqual({ scale: 2, x: -100, y: 50 });

    // The same content follows the fingers while zooming further
    const moved = zoomAt(zoomed, 4, point, { x: 120, y: -40 });
    expect(moved.x + point.x * 4).toBe(120);
    expect(moved.y + point.y * 4).toBe(-40);
  });
});

describe("clampPosition", () => {
  const content = { width: 400, height: 300 };

  it("doesn't move contents smaller than the container", () => {
    expect(clampPosition({ scale: 2, x: 50, y: 50 }, content, container)).toEqual({
      scale: 2,
      x: 50,
      y: 0,
    });
  });

  it("keeps the edges of the content at the edges of the container", () => {
    expect(clampPosition({ scale: 4, x: 1000, y: -1000 }, content, container)).toEqual({
      scale: 4,
      x: 600,
      y: -200,
    });
  });
});
