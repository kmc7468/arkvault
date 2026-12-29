import type { TransitionConfig } from "svelte/transition";
import { MOVE, coastVelocity, fallMotion } from "#lib/ui/index.ts";

// Thumbnails grow into the viewer, and shrink back when it is closed.
// View transitions aren't used, as Samsung Internet distorts the page while its toolbar is visible

const KEYFRAMES = 30;
const PREPARE_TIMEOUT_MS = 300;
const REMOVE_DELAY_MS = 50;

const OPTIONS: KeyframeAnimationOptions = { duration: MOVE.duration, fill: "both" };

let release = { velocity: 0, time: 0 };

// `velocity` is that of the file being dragged down
export const closeViewer = (velocity: number) => {
  release = { velocity: Math.max(0, velocity), time: performance.now() };
  history.back();
};

const isMotionReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Set only on the current file once its size is known
const findMedia = (root: Element) => root.querySelector<HTMLElement>("[data-viewer-media]");

const findThumbnail = (fileId: string | number) => {
  const thumbnail = document.querySelector<HTMLElement>(`img[data-thumbnail="${fileId}"]`);
  if (!thumbnail) return null;

  const { top, bottom } = thumbnail.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight ? thumbnail : null;
};

const waitForMedia = async (root: Element) => {
  const deadline = performance.now() + PREPARE_TIMEOUT_MS;
  while (!findMedia(root) && performance.now() < deadline) {
    await new Promise(requestAnimationFrame);
  }

  const media = findMedia(root);
  await media
    ?.querySelector("img")
    ?.decode()
    .catch(() => {});
  return media;
};

const fade = (root: Element, excluded: (Element | null)[], from: number, to: number) => {
  return [...root.querySelectorAll("[data-viewer-fading], [data-viewer-slide]")]
    .filter((element) => !excluded.some((child) => element.contains(child)))
    .map((element) =>
      element.animate({ opacity: [from, to] }, { ...OPTIONS, easing: MOVE.cssEasing }),
    );
};

const moveMedia = (media: HTMLElement, from: DOMRect, to: DOMRect, velocity = 0) => {
  const base = media.getBoundingClientRect();
  const mediaKeyframes: Keyframe[] = [];
  const contentKeyframes: Keyframe[] = [];
  for (let i = 0; i <= KEYFRAMES; i++) {
    const time = i / KEYFRAMES;
    const progress = MOVE.easing(time);
    const mix = (from: number, to: number) => from + (to - from) * progress;

    const scaleX = mix(from.width, to.width) / base.width;
    const scaleY = mix(from.height, to.height) / base.height;
    const x = mix(from.left + from.width / 2, to.left + to.width / 2);
    const y =
      mix(from.top + from.height / 2, to.top + to.height / 2) +
      velocity * MOVE.duration * time * (1 - time) ** 2;
    mediaKeyframes.push({
      transform: `translate(${x - base.left - base.width / 2}px, ${y - base.top - base.height / 2}px) scale(${scaleX}, ${scaleY})`,
    });

    // Crops the file instead of stretching it
    const scale = Math.max(scaleX, scaleY);
    contentKeyframes.push({ transform: `scale(${scale / scaleX}, ${scale / scaleY})` });
  }
  return [
    media.animate(mediaKeyframes, OPTIONS),
    media.firstElementChild!.animate(contentKeyframes, OPTIONS),
  ];
};

const waitForAnimations = (animations: Animation[]) => {
  return Promise.allSettled(animations.map(({ finished }) => finished));
};

export const expandViewer = async (root: HTMLElement, fileId: number) => {
  if (isMotionReduced()) return;

  root.style.opacity = "0";
  const media = await waitForMedia(root);
  root.style.opacity = "";
  if (root.inert) return; // Already being closed

  const thumbnail = media && findThumbnail(fileId);
  const animations = fade(root, [thumbnail && media], 0, 1);
  if (thumbnail) {
    animations.push(
      ...moveMedia(media, thumbnail.getBoundingClientRect(), media.getBoundingClientRect()),
    );
    thumbnail.style.visibility = "hidden";
  }
  await waitForAnimations(animations);
  if (thumbnail && !root.inert) {
    thumbnail.style.visibility = "";
  }
  animations.forEach((animation) => animation.cancel());
};

// Svelte removes the viewer after the duration
export const shrinkViewer = (root: HTMLElement): TransitionConfig => {
  const velocity = coastVelocity(release.velocity, performance.now() - release.time);
  release = { velocity: 0, time: 0 };
  if (isMotionReduced()) return { duration: 0 };

  const media = findMedia(root);
  const from = media?.getBoundingClientRect(); // May still be moving
  const thumbnail = media && findThumbnail(media.dataset.viewerMedia!);
  if (thumbnail) {
    root.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  }

  const animations = fade(root, [thumbnail && media], 1, 0);
  if (thumbnail) {
    // Dragged or zoomed
    for (let element = media.parentElement!; element !== root; element = element.parentElement!) {
      element.style.transition = "none";
      element.style.translate = "none";
      element.style.transform = "none";
    }
    animations.push(...moveMedia(media, from!, thumbnail.getBoundingClientRect(), velocity));
    thumbnail.style.visibility = "hidden";
  }

  void waitForAnimations(animations).then(() => {
    if (thumbnail) {
      thumbnail.style.visibility = "";
    }
    // Opened again by the browser
    setTimeout(() => {
      if (root.isConnected && !root.inert) {
        animations.forEach((animation) => animation.cancel());
      }
    }, REMOVE_DELAY_MS * 2);
  });
  return { duration: MOVE.duration + REMOVE_DELAY_MS };
};

// Used if there is no page behind the viewer (e.g. after a reload).
// Returns a function to be called when the viewer is replaced by the previous page
export const dropViewer = (root: HTMLElement, offset: number, velocity: number) => {
  if (isMotionReduced()) return () => {};

  const { duration, cssEasing } = fallMotion(window.innerHeight - offset, velocity);
  const backdrop = root.querySelector("[data-viewer-backdrop]")!;
  const animations = [
    ...fade(root, [backdrop, findMedia(root)], 1, 0),
    root
      .querySelector("[data-viewer-pager]")!
      .animate(
        { translate: [`0 ${offset}px`, `0 ${window.innerHeight}px`] },
        { duration, easing: cssEasing, fill: "both" },
      ),
  ];

  // Reset when the viewer is removed
  const scrollPositions = [...root.querySelectorAll("*")]
    .filter(({ scrollLeft }) => scrollLeft > 0)
    .map((element) => [element, element.scrollLeft] as const);

  return () => {
    // Svelte is still removing it
    queueMicrotask(() => {
      root.inert = true;
      root.style.zIndex = "20";
      document.body.append(root);
      scrollPositions.forEach(([element, scrollLeft]) => (element.scrollLeft = scrollLeft));
      animations.push(backdrop.animate({ opacity: [1, 0] }, { ...OPTIONS, easing: "ease" }));
      void waitForAnimations(animations).then(() => root.remove());
    });
  };
};
