const LONG_PRESS_MS = 500;
const MAX_MOVEMENT = 10;

// Takes a getter, as the attachment must not be recreated before the pointer is released
export const longPress = (getHandler: () => (() => void) | undefined) => (element: HTMLElement) => {
  const controller = new AbortController();
  const { signal } = controller;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let isPressed = false;
  let startX = 0;
  let startY = 0;

  const cancel = () => clearTimeout(timeout);
  const press = () => {
    cancel();
    const handler = getHandler();
    if (!handler || isPressed) return;

    isPressed = true;
    navigator.vibrate(10);
    handler();
  };

  element.addEventListener(
    "pointerdown",
    (e) => {
      isPressed = false;
      startX = e.clientX;
      startY = e.clientY;
      cancel();
      timeout = setTimeout(press, LONG_PRESS_MS);
    },
    { signal },
  );
  element.addEventListener(
    "pointermove",
    (e) => {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > MAX_MOVEMENT) {
        cancel();
      }
    },
    { signal },
  );
  element.addEventListener("pointerup", cancel, { signal });
  element.addEventListener("pointercancel", cancel, { signal });
  // Browsers also detect long presses, and may do it earlier
  element.addEventListener(
    "contextmenu",
    (e) => {
      if (getHandler()) {
        e.preventDefault();
        press();
      }
    },
    { signal },
  );
  element.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
  // Released after the long press
  element.addEventListener(
    "click",
    (e) => {
      if (isPressed) {
        isPressed = false;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    { capture: true, signal },
  );
  return () => {
    cancel();
    controller.abort();
  };
};
