// Keeps the screen on, as browsers suspend pages when it is turned off
export const withWakeLock = async <T>(task: () => Promise<T>) => {
  let wakeLock: WakeLockSentinel | undefined;

  // Released automatically when the page is hidden
  const acquire = async () => {
    if (document.visibilityState !== "visible") return;
    wakeLock = await navigator.wakeLock.request("screen").catch(() => undefined);
  };

  document.addEventListener("visibilitychange", acquire);
  try {
    await acquire();
    return await task();
  } finally {
    document.removeEventListener("visibilitychange", acquire);
    await wakeLock?.release();
  }
};
