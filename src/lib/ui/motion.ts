export const FADE_DURATION = 150;
const MOVE_DURATION = 300;
const MIN_DURATION = 100;

// Relative to the average speed. The end is overshot if it's faster than the maximum
const MAX_START_SPEED = 3;
const MIN_START_SPEED = 1.5;

export interface Motion {
  duration: number;
  easing: (time: number) => number;
  cssEasing: string; // Same as `easing`
}

const createMotion = (duration: number, startSpeed: number): Motion => ({
  duration,
  easing: (t) => startSpeed * t * (1 - t) ** 2 + t ** 2 * (3 - 2 * t),
  cssEasing: `cubic-bezier(${1 / 3}, ${startSpeed / 3}, ${2 / 3}, 1)`,
});

export const MOVE: Motion = createMotion(MOVE_DURATION, MAX_START_SPEED);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// Continues at the speed of the finger. `velocity` is in px/ms
export const releaseMotion = (
  distance: number,
  velocity: number,
  maxDuration = MOVE_DURATION,
): Motion => {
  if (distance === 0) return MOVE;

  const speed = velocity / distance; // Negative if it's moving away
  const duration =
    speed > 0 ? clamp(MAX_START_SPEED / speed, MIN_DURATION, maxDuration) : maxDuration;
  const startSpeed = speed * duration;
  return createMotion(
    duration,
    speed < 0
      ? Math.max(startSpeed, -MIN_START_SPEED)
      : clamp(startSpeed, MIN_START_SPEED, MAX_START_SPEED),
  );
};

// Leaves the screen without slowing down
export const fallMotion = (distance: number, velocity: number): Motion => {
  const speed = Math.max(0, velocity) / distance;
  const duration = Math.max(MIN_DURATION, Math.min(MOVE_DURATION, 1 / speed));
  const startSpeed = Math.min(speed * duration, 1);
  return {
    duration,
    easing: (t) => startSpeed * t + (1 - startSpeed) * t ** 2,
    cssEasing: `cubic-bezier(${1 / 3}, ${startSpeed / 3}, ${2 / 3}, ${(1 + startSpeed) / 3})`,
  };
};

// How far it moves until it stops by itself
export const coastDistance = (velocity: number, duration = MOVE_DURATION) => {
  return (velocity * duration) / MAX_START_SPEED;
};

export const coastVelocity = (velocity: number, elapsed: number, duration = MOVE_DURATION) => {
  return velocity * (1 - Math.min(elapsed / duration, 1)) ** 2;
};

export const toTransition = (property: string, { duration, cssEasing }: Motion) => {
  return `${property} ${duration}ms ${cssEasing}`;
};
