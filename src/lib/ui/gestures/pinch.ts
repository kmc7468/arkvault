// `touch-action` isn't enough, as browsers may be set to zoom the page regardless of it
export const preventPageZoom = (element: HTMLElement) => {
  const controller = new AbortController();
  const handleTouch = (event: TouchEvent) => {
    if (event.touches.length > 1 && event.cancelable) {
      event.preventDefault();
    }
  };

  // Scrolling can't be prevented in passive listeners
  const options = { passive: false, signal: controller.signal };
  element.addEventListener("touchstart", handleTouch, options);
  element.addEventListener("touchmove", handleTouch, options);
  return () => controller.abort();
};
