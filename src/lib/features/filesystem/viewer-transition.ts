import { onNavigate } from "$app/navigation";

// Thumbnails grow into the viewer, and shrink back when it is closed

const TRANSITION_NAME = "viewer-media";
const PREPARE_TIMEOUT_MS = 300;
const VIEWER_ROUTE = "/(fullscreen)/file/[id=natural]";
const THUMBNAIL_ROUTES = ["/(main)/home", "/(fullscreen)/gallery"];

let cancelTransition: (() => void) | undefined;

const isThumbnailRoute = (routeId: string | null | undefined) => {
  return THUMBNAIL_ROUTES.includes(routeId ?? "");
};

const findThumbnail = (fileId: string | number) => {
  const thumbnail = document.querySelector<HTMLImageElement>(`img[data-thumbnail="${fileId}"]`);
  if (!thumbnail) return null;

  const { top, bottom } = thumbnail.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight ? thumbnail : null;
};

// Set only on the current file once its size is known
const findViewerMedia = () => document.querySelector<HTMLElement>("[data-viewer-media]");

// Animation frames aren't available while the page is being updated
const waitFor = async (condition: () => boolean) => {
  const deadline = performance.now() + PREPARE_TIMEOUT_MS;
  while (!condition() && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const startTransition = (
  type: "viewer-open" | "viewer-close",
  source: HTMLElement,
  navigate: () => Promise<void>,
  findTarget: () => Promise<HTMLElement | null>,
) => {
  let isCanceled = false;
  const canceled = new Promise<null>((resolve) => {
    cancelTransition = () => {
      isCanceled = true;
      resolve(null);
    };
  });
  let target: HTMLElement | null = null;
  source.style.viewTransitionName = TRANSITION_NAME;

  const transition = document.startViewTransition({
    types: [type],
    async update() {
      // SvelteKit applies aborted navigations as well if they are continued here
      if (!isCanceled) {
        await Promise.race([navigate(), canceled]);
      }
      source.style.viewTransitionName = "";
      target = await Promise.race([findTarget(), canceled]);
      if (target) {
        target.style.viewTransitionName = TRANSITION_NAME;
      }
    },
  });
  transition.ready.catch(() => {}); // Skipped (e.g. in the background)
  transition.finished
    .finally(() => {
      if (target) {
        target.style.viewTransitionName = "";
      }
    })
    .catch(() => {});
};

export const useViewerTransition = () => {
  onNavigate(({ from, to, complete }) => {
    cancelTransition?.();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let source: HTMLElement | null;
    let findTarget: () => Promise<HTMLElement | null>;

    const isOpening = isThumbnailRoute(from?.route.id) && to?.route.id === VIEWER_ROUTE;
    if (isOpening) {
      source = findThumbnail(to.params!.id!);
      findTarget = async () => {
        await waitFor(() => !!findViewerMedia());
        return findViewerMedia();
      };
    } else if (from?.route.id === VIEWER_ROUTE && isThumbnailRoute(to?.route.id)) {
      const media = (source = findViewerMedia());
      findTarget = async () => {
        await waitFor(() => !!document.querySelector("img[data-thumbnail]"));
        const thumbnail = findThumbnail(media!.dataset.viewerMedia!);
        await thumbnail?.decode().catch(() => {});
        return thumbnail;
      };
    } else {
      return;
    }
    if (!source) return;

    return new Promise<void>((resolve) => {
      startTransition(
        isOpening ? "viewer-open" : "viewer-close",
        source,
        () => {
          resolve();
          return complete.catch(() => {});
        },
        findTarget,
      );
    });
  });
};
