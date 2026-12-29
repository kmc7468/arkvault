let taskCount = 0;
let wakeLock: WakeLockSentinel | undefined;

// Released automatically when the page is hidden
const acquire = async () => {
  if (document.visibilityState !== "visible") return;

  const sentinel = await navigator.wakeLock.request("screen").catch(() => undefined);
  if (taskCount > 0 && (!wakeLock || wakeLock.released)) {
    wakeLock = sentinel;
  } else {
    await sentinel?.release(); // The tasks may have finished in the meantime
  }
};

// Keeps the screen on, as browsers suspend pages when it is turned off
export const withWakeLock = async <T>(task: () => Promise<T>) => {
  if (taskCount++ === 0) {
    document.addEventListener("visibilitychange", acquire);
    void acquire();
  }

  try {
    return await task();
  } finally {
    if (--taskCount === 0) {
      document.removeEventListener("visibilitychange", acquire);
      void wakeLock?.release();
      wakeLock = undefined;
    }
  }
};
