export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

// `x` and `y` are the offsets from the center of the container
export interface Transform extends Point {
  scale: number;
}

export const IDENTITY: Transform = { scale: 1, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// Same as `object-fit: contain`
export const containSize = (content: Size, container: Size): Size => {
  const scale = Math.min(container.width / content.width, container.height / content.height);
  return { width: content.width * scale, height: content.height * scale };
};

// Keeps `from` of the content under `to`, both of which are relative to the center
export const zoomAt = (
  transform: Transform,
  scale: number,
  from: Point,
  to: Point = from,
): Transform => {
  const ratio = scale / transform.scale;
  return {
    scale,
    x: to.x - (from.x - transform.x) * ratio,
    y: to.y - (from.y - transform.y) * ratio,
  };
};

// Prevents the content from leaving the container
export const clampPosition = (
  { scale, x, y }: Transform,
  content: Size,
  container: Size,
): Transform => {
  const maxX = Math.max(0, (content.width * scale - container.width) / 2);
  const maxY = Math.max(0, (content.height * scale - container.height) / 2);
  return { scale, x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
};
