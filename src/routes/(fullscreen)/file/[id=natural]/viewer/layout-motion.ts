import type { Motion } from "#lib/ui/index.ts";

type Layout = Map<Element, DOMRect>;

export const captureLayout = (root: Element): Layout => {
  const elements = root.querySelectorAll("[data-viewer-moving]");
  return new Map([...elements].map((element) => [element, element.getBoundingClientRect()]));
};

// The size isn't animated by the compositor. Instead, the layout is changed at once,
// and the elements are moved from their previous positions
export const animateLayout = (previous: Layout, { duration, cssEasing }: Motion) => {
  const elements = [...previous.keys()].filter(({ isConnected }) => isConnected);
  for (const element of elements) {
    element.getAnimations().forEach((animation) => animation.cancel());
  }

  const rects = elements.map((element) => element.getBoundingClientRect());
  elements.forEach((element, i) => {
    const from = previous.get(element)!;
    const to = rects[i]!;
    if (to.width === 0) return;

    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    element.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` },
        { transform: "translate(0, 0) scale(1)" },
      ],
      { duration, easing: cssEasing },
    );
  });
};
