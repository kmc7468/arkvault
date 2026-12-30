import { MOVE, coastDistance, releaseMotion, toTransition, type Motion } from "../motion.ts";
import { VelocityTracker } from "./velocity.ts";
import {
  IDENTITY,
  clampPosition,
  containSize,
  zoomAt,
  type Point,
  type Size,
  type Transform,
} from "./zoom.ts";

const DOUBLE_TAP_DELAY_MS = 250;
const DOUBLE_TAP_SCALE = 2.5;
const FLING_DURATION_MS = 600;
const HOLD_DELAY_MS = 500;
const MIN_MOVE_DISTANCE = 3;
const MIN_MAX_SCALE = 4;
const REPEATED_TAP_DELAY_MS = 500;
const SWIPE_UP_THRESHOLD = 50;
const SWIPE_DOWN_THRESHOLD = 80;

type Side = "left" | "right";

interface SlideGesturesOptions {
  // Zooming is disabled if there is no size
  getContentSize?: () => Size | undefined;
  // Replaces zooming by double taps. Also called for each tap which follows closely on the same side
  onDoubleTap?: (side: Side) => void;
  onDragDown?: (offset: number) => void;
  onDragEnd?: (velocity: number) => void; // Called before `onSwipeDown`
  onHoldEnd?: () => void;
  onHoldStart?: () => boolean; // Returns whether it is handled
  onSwipeDown: (offset: number, velocity: number) => void;
  onSwipeUp: () => void;
  onTap: () => void;
}

// Horizontal swipes are handled by the browser, as slides are in a scroll container
export class SlideGestures {
  transform: Transform = $state.raw(IDENTITY);
  isZoomed = $derived(this.transform.scale > 1);
  private motion: Motion | undefined = $state.raw();
  transition = $derived(this.motion ? toTransition("transform", this.motion) : "none");

  private element: HTMLElement | undefined;
  private content: HTMLElement | undefined;
  private readonly velocity = new VelocityTracker();
  private isFlung = false;
  private type: "swipe" | "horizontal-swipe" | "vertical-swipe" | "hold" | "pan" | "pinch" =
    "swipe";
  private hasPinched = false;
  private isLongPress = false;
  private startTransform = IDENTITY;
  private startPoint: Point = { x: 0, y: 0 };
  private swipeStart: Point = { x: 0, y: 0 }; // Relative to the screen, as the element may move
  private startDistance = 0;
  private tapTimeout: ReturnType<typeof setTimeout> | undefined;
  private tapSide: Side | undefined;
  private doubleTapTime = -Infinity;
  private holdTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: SlideGesturesOptions) {}

  attach = (element: HTMLElement) => {
    const controller = new AbortController();
    const { signal } = controller;
    this.element = element;

    // Scrolling can't be prevented in passive listeners
    element.addEventListener("touchstart", this.handleTouchStart, { passive: false, signal });
    element.addEventListener("touchmove", this.handleTouchMove, { passive: false, signal });
    element.addEventListener("touchend", this.handleTouchEnd, { signal });
    element.addEventListener("touchcancel", this.handleTouchCancel, { signal });
    element.addEventListener("contextmenu", this.handleContextMenu, { signal });
    element.addEventListener("click", this.handleClick, { signal });
    // Touching something else confirms that it isn't a double tap
    window.addEventListener("pointerdown", this.handleWindowPointerDown, { capture: true, signal });

    return () => {
      controller.abort();
      clearTimeout(this.tapTimeout);
      this.cancelHold();
      this.element = undefined;
    };
  };

  // To which `transform` and `transition` are applied
  attachContent = (element: HTMLElement) => {
    this.content = element;
    return () => (this.content = undefined);
  };

  reset() {
    this.motion = undefined;
    this.transform = IDENTITY;
  }

  // Relative to the center of the element
  private toPoint({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const { left, top, width, height } = this.element!.getBoundingClientRect();
    return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
  }

  private measure(touches: TouchList) {
    const points = Array.from(touches)
      .slice(0, 2)
      .map((touch) => this.toPoint(touch));
    const [a, b = a] = points as [Point, Point?];
    return {
      point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  private setTransform(transform: Transform) {
    const contentSize = this.options.getContentSize?.();
    if (!contentSize || !this.element) return;

    const { clientWidth: width, clientHeight: height } = this.element;
    const fittedSize = containSize(contentSize, { width, height });
    const maxScale = Math.max(
      MIN_MAX_SCALE,
      (contentSize.width / (fittedSize.width * devicePixelRatio)) * 2,
    );
    if (transform.scale <= 1) {
      this.transform = IDENTITY;
    } else if (transform.scale <= maxScale) {
      this.transform = clampPosition(transform, fittedSize, { width, height });
    }
  }

  private fling({ x, y }: Point) {
    const from = this.transform;
    this.setTransform({
      scale: from.scale,
      x: from.x + coastDistance(x, FLING_DURATION_MS),
      y: from.y + coastDistance(y, FLING_DURATION_MS),
    });
    const distanceX = this.transform.x - from.x;
    const distanceY = this.transform.y - from.y;
    const distance = Math.hypot(distanceX, distanceY);
    if (distance === 0) return;

    const speed = (x * distanceX + y * distanceY) / distance;
    this.motion = releaseMotion(distance, speed, FLING_DURATION_MS);
    this.isFlung = true;
  }

  private stopMoving() {
    if (this.motion && this.isFlung && this.content) {
      const { a, e, f } = new DOMMatrix(getComputedStyle(this.content).transform);
      this.transform = { scale: a, x: e, y: f };
    }
    this.motion = undefined;
    this.isFlung = false;
  }

  private begin(touches: TouchList) {
    const { point, distance } = this.measure(touches);
    this.type = distance > 0 ? "pinch" : this.isZoomed ? "pan" : "swipe";
    this.startTransform = this.transform;
    this.startPoint = point;
    this.startDistance = distance;
    this.velocity.reset();
    this.swipeStart = { x: touches[0]!.clientX, y: touches[0]!.clientY };
  }

  private decideDirection({ clientX, clientY }: Touch) {
    if (this.type !== "swipe") return;

    const distanceX = Math.abs(clientX - this.swipeStart.x);
    const distanceY = Math.abs(clientY - this.swipeStart.y);
    if (Math.hypot(distanceX, distanceY) < MIN_MOVE_DISTANCE) return;

    this.cancelHold();
    this.type = !this.hasPinched && distanceY > distanceX ? "vertical-swipe" : "horizontal-swipe";
  }

  private scheduleHold() {
    const { onHoldStart } = this.options;
    if (!onHoldStart || this.type !== "swipe") return;

    this.holdTimeout = setTimeout(() => {
      this.isLongPress = true;
      if (onHoldStart()) {
        this.type = "hold";
      }
    }, HOLD_DELAY_MS);
  }

  private cancelHold() {
    clearTimeout(this.holdTimeout);
    if (this.type === "hold") {
      this.type = "horizontal-swipe"; // Ignore the rest
      this.options.onHoldEnd?.();
    }
  }

  private handleTouchCancel = () => {
    this.cancelHold();
    if (this.type === "vertical-swipe") {
      this.type = "horizontal-swipe"; // Ignore the rest
      this.options.onDragEnd?.(0);
    }
  };

  private handleTouchStart = (event: TouchEvent) => {
    this.stopMoving();
    this.handleTouchCancel(); // Another finger
    if (event.touches.length === 1) {
      this.hasPinched = false;
      this.isLongPress = false;
    } else if (this.options.getContentSize?.()) {
      this.hasPinched = true;
      event.preventDefault();
    } else {
      return;
    }
    this.begin(event.touches);
    if (event.touches.length === 1) {
      this.scheduleHold();
    }
  };

  private handleTouchMove = (event: TouchEvent) => {
    const { clientX: x, clientY: y } = event.touches[0]!;
    this.velocity.add(event.timeStamp, { x, y });
    this.decideDirection(event.touches[0]!);
    if (this.type === "swipe" || this.type === "horizontal-swipe") return;

    // Otherwise, the browser ignores the next tap as if it stopped scrolling
    if (event.cancelable) {
      event.preventDefault();
    }
    if (this.type === "vertical-swipe") {
      this.options.onDragDown?.(Math.max(0, event.touches[0]!.clientY - this.swipeStart.y));
    }
    if (this.type === "vertical-swipe" || this.type === "hold") return;

    const { point, distance } = this.measure(event.touches);
    const scale =
      this.type === "pinch"
        ? (this.startTransform.scale * distance) / this.startDistance
        : this.startTransform.scale;
    this.setTransform(zoomAt(this.startTransform, scale, this.startPoint, point));
  };

  private handleTouchEnd = (event: TouchEvent) => {
    if (this.isLongPress && event.cancelable) {
      event.preventDefault(); // Not a tap
    }
    this.cancelHold();
    if (event.touches.length > 0) {
      this.begin(event.touches);
      return;
    }
    // Moves may not be reported while the slides are still moving
    const touch = event.changedTouches[0]!;
    this.decideDirection(touch);
    const velocity = this.velocity.get(event.timeStamp);
    if (this.type === "pan") {
      this.fling(velocity);
    }
    if (this.type !== "vertical-swipe") return;

    const y = touch.clientY - this.swipeStart.y;
    this.options.onDragEnd?.(velocity.y);
    if (y <= -SWIPE_UP_THRESHOLD) {
      this.options.onSwipeUp();
    } else if (y >= SWIPE_DOWN_THRESHOLD) {
      this.options.onSwipeDown(y, velocity.y);
    }
  };

  private handleContextMenu = (event: MouseEvent) => {
    if (this.options.onHoldStart) {
      event.preventDefault();
    }
  };

  private handleWindowPointerDown = ({ target }: PointerEvent) => {
    if (!this.element?.contains(target as Node)) {
      this.cancelTap();
      this.doubleTapTime = -Infinity;
    }
  };

  private scheduleTap() {
    this.tapTimeout = setTimeout(() => {
      this.tapTimeout = undefined;
      this.options.onTap();
    }, DOUBLE_TAP_DELAY_MS);
  }

  // Returns whether there was a pending tap
  private cancelTap() {
    const isPending = this.tapTimeout !== undefined;
    clearTimeout(this.tapTimeout);
    this.tapTimeout = undefined;
    return isPending;
  }

  private handleSideTap(event: MouseEvent) {
    const side = this.toPoint(event).x < 0 ? "left" : "right";
    const isRepeated = event.timeStamp - this.doubleTapTime < REPEATED_TAP_DELAY_MS;
    const isFollowing = (this.cancelTap() || isRepeated) && side === this.tapSide;
    this.tapSide = side;
    if (isFollowing) {
      this.doubleTapTime = event.timeStamp;
      this.options.onDoubleTap!(side);
    } else {
      this.doubleTapTime = -Infinity;
      this.scheduleTap();
    }
  }

  private handleClick = (event: MouseEvent) => {
    if (this.options.onDoubleTap) {
      this.handleSideTap(event);
      return;
    }
    if (!this.options.getContentSize?.()) {
      this.options.onTap();
      return;
    }

    if (this.cancelTap()) {
      this.motion = MOVE;
      this.isFlung = false;
      this.setTransform(
        this.isZoomed ? IDENTITY : zoomAt(IDENTITY, DOUBLE_TAP_SCALE, this.toPoint(event)),
      );
      return;
    }
    this.scheduleTap();
  };
}
