import { untrack } from "svelte";

// Cached values are available synchronously to prevent flickering
export const useResource = <K, V>(getKey: () => K, load: (key: K) => V | Promise<V>) => {
  let current: V | undefined = $state();
  const key = $derived(getKey()); // Not loaded again unless it is actually changed

  $effect.pre(() => {
    const currentKey = key;
    let isStale = false;

    const result = untrack(() => load(currentKey));
    if (result instanceof Promise) {
      result
        .then((value) => {
          if (!isStale) current = value;
        })
        .catch(() => {}); // Logged by the cache
    } else {
      current = result;
    }

    return () => {
      isStale = true;
    };
  });

  return {
    get current() {
      return current;
    },
  };
};
