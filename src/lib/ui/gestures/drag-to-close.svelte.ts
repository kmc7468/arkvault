const CLOSE_DISTANCE = 80;
const CLOSE_SPEED = 0.5; // px/ms

// Moves an element at the bottom of the screen along with the finger
export class DragToClose {
  offset = $state(0);
  isDragging = $state(false);

  private isDecided = false;
  private startX = 0;
  private startY = 0;
  private startTime = 0;

  constructor(private readonly onClose: () => void) {}

  attach = (element: HTMLElement) => {
    const controller = new AbortController();
    const { signal } = controller;

    // Scrolling can't be prevented in passive listeners
    element.addEventListener("touchstart", this.handleTouchStart, { passive: true, signal });
    element.addEventListener("touchmove", this.handleTouchMove, { passive: false, signal });
    element.addEventListener("touchend", this.handleTouchEnd, { signal });
    element.addEventListener("touchcancel", () => this.reset(), { signal });
    return () => controller.abort();
  };

  reset() {
    this.isDragging = false;
    this.offset = 0;
  }

  private handleTouchStart = ({ touches, timeStamp }: TouchEvent) => {
    this.isDecided = false;
    this.startX = touches[0]!.clientX;
    this.startY = touches[0]!.clientY;
    this.startTime = timeStamp;
  };

  private handleTouchMove = (event: TouchEvent) => {
    const x = event.touches[0]!.clientX - this.startX;
    const y = event.touches[0]!.clientY - this.startY;
    if (!this.isDecided) {
      this.isDecided = true;
      this.isDragging =
        event.cancelable &&
        y > Math.abs(x) &&
        !this.isScrolled(event.target as Element, event.currentTarget as Element);
    }
    if (!this.isDragging) return;

    event.preventDefault();
    this.offset = Math.max(0, y);
  };

  private handleTouchEnd = ({ timeStamp }: TouchEvent) => {
    if (!this.isDragging) return;
    this.isDragging = false;

    if (this.offset > CLOSE_DISTANCE || this.offset / (timeStamp - this.startTime) > CLOSE_SPEED) {
      this.onClose();
    } else {
      this.offset = 0;
    }
  };

  private isScrolled(target: Element, root: Element) {
    for (let element: Element | null = target; element; element = element.parentElement) {
      if (element.scrollTop > 0) return true;
      if (element === root) break;
    }
    return false;
  }
}
