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
const MIN_MAX_SCALE = 4;
const SWIPE_THRESHOLD = 50;

interface SlideGesturesOptions {
  // Zooming is disabled if there is no size
  getContentSize?: () => Size | undefined;
  onSwipeDown: () => void;
  onSwipeUp: () => void;
  onTap: () => void;
}

// Horizontal swipes are handled by the browser, as slides are in a scroll container
export class SlideGestures {
  transform: Transform = $state.raw(IDENTITY);
  isAnimated = $state(false);
  isZoomed = $derived(this.transform.scale > 1);

  private element: HTMLElement | undefined;
  private type: "swipe" | "horizontal-swipe" | "vertical-swipe" | "pan" | "pinch" = "swipe";
  private hasPinched = false;
  private startTransform = IDENTITY;
  private startPoint: Point = { x: 0, y: 0 };
  private startDistance = 0;
  private tapTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: SlideGesturesOptions) {}

  attach = (element: HTMLElement) => {
    const controller = new AbortController();
    const { signal } = controller;
    this.element = element;

    // Scrolling can't be prevented in passive listeners
    element.addEventListener("touchstart", this.handleTouchStart, { passive: false, signal });
    element.addEventListener("touchmove", this.handleTouchMove, { passive: false, signal });
    element.addEventListener("touchend", this.handleTouchEnd, { signal });
    element.addEventListener("click", this.handleClick, { signal });
    // Touching something else confirms that it isn't a double tap
    window.addEventListener("pointerdown", this.handleWindowPointerDown, { capture: true, signal });

    return () => {
      controller.abort();
      clearTimeout(this.tapTimeout);
      this.element = undefined;
    };
  };

  reset() {
    this.isAnimated = false;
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

  private begin(touches: TouchList) {
    const { point, distance } = this.measure(touches);
    this.type = distance > 0 ? "pinch" : this.isZoomed ? "pan" : "swipe";
    this.startTransform = this.transform;
    this.startPoint = point;
    this.startDistance = distance;
  }

  private decideDirection({ x, y }: Point) {
    if (this.type !== "swipe") return;

    const isVertical =
      !this.hasPinched && Math.abs(y - this.startPoint.y) > Math.abs(x - this.startPoint.x);
    this.type = isVertical ? "vertical-swipe" : "horizontal-swipe";
  }

  private handleTouchStart = (event: TouchEvent) => {
    this.isAnimated = false;
    if (event.touches.length === 1) {
      this.hasPinched = false;
    } else if (this.options.getContentSize?.()) {
      this.hasPinched = true;
      event.preventDefault();
    } else {
      return;
    }
    this.begin(event.touches);
  };

  private handleTouchMove = (event: TouchEvent) => {
    const { point, distance } = this.measure(event.touches);
    this.decideDirection(point);
    if (this.type === "horizontal-swipe") return;

    // Otherwise, the browser ignores the next tap as if it stopped scrolling
    if (event.cancelable) {
      event.preventDefault();
    }
    if (this.type === "vertical-swipe") return;

    const scale =
      this.type === "pinch"
        ? (this.startTransform.scale * distance) / this.startDistance
        : this.startTransform.scale;
    this.setTransform(zoomAt(this.startTransform, scale, this.startPoint, point));
  };

  private handleTouchEnd = (event: TouchEvent) => {
    if (event.touches.length > 0) {
      this.begin(event.touches);
      return;
    }
    // Moves may not be reported while the slides are still moving
    const { point } = this.measure(event.changedTouches);
    this.decideDirection(point);
    if (this.type !== "vertical-swipe") return;

    const y = point.y - this.startPoint.y;
    if (Math.abs(y) < SWIPE_THRESHOLD) return;
    if (y < 0) {
      this.options.onSwipeUp();
    } else {
      this.options.onSwipeDown();
    }
  };

  private handleWindowPointerDown = ({ target }: PointerEvent) => {
    if (this.tapTimeout !== undefined && !this.element?.contains(target as Node)) {
      clearTimeout(this.tapTimeout);
      this.tapTimeout = undefined;
    }
  };

  private handleClick = (event: MouseEvent) => {
    if (!this.options.getContentSize?.()) {
      this.options.onTap();
      return;
    }

    if (this.tapTimeout !== undefined) {
      clearTimeout(this.tapTimeout);
      this.tapTimeout = undefined;
      this.isAnimated = true;
      this.setTransform(
        this.isZoomed ? IDENTITY : zoomAt(IDENTITY, DOUBLE_TAP_SCALE, this.toPoint(event)),
      );
      return;
    }
    this.tapTimeout = setTimeout(() => {
      this.tapTimeout = undefined;
      this.options.onTap();
    }, DOUBLE_TAP_DELAY_MS);
  };
}
