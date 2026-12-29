import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withWakeLock } from "#lib/client/wake-lock.ts";

class FakeSentinel {
  released = false;

  release = async () => {
    this.released = true;
  };
}

let sentinels: FakeSentinel[];
let page: EventTarget & { visibilityState: DocumentVisibilityState };

const request = vi.fn();

const countHeld = () => sentinels.filter(({ released }) => !released).length;

const changeVisibility = (visibilityState: DocumentVisibilityState) => {
  page.visibilityState = visibilityState;
  if (visibilityState === "hidden") {
    sentinels.forEach((sentinel) => (sentinel.released = true)); // As browsers do
  }
  page.dispatchEvent(new Event("visibilitychange"));
};

const flush = () => new Promise((resolve) => setTimeout(resolve));

const startTask = () => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  return { result: withWakeLock(() => promise), resolve, reject };
};

beforeEach(() => {
  sentinels = [];
  page = Object.assign(new EventTarget(), { visibilityState: "visible" as const });
  request.mockReset().mockImplementation(async () => {
    const sentinel = new FakeSentinel();
    sentinels.push(sentinel);
    return sentinel;
  });
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { wakeLock: { request } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("withWakeLock", () => {
  it("shares a wake lock until the last task finishes", async () => {
    const [first, second] = [startTask(), startTask()];
    await flush();
    expect(request).toHaveBeenCalledTimes(1);

    first.resolve();
    await first.result;
    expect(countHeld()).toBe(1);

    second.reject(new Error("Failed"));
    await expect(second.result).rejects.toThrow("Failed");
    expect(countHeld()).toBe(0);
  });

  it("acquires the wake lock again when the page becomes visible", async () => {
    const task = startTask();
    await flush();

    changeVisibility("hidden");
    await flush();
    expect(countHeld()).toBe(0);

    changeVisibility("visible");
    await flush();
    expect(countHeld()).toBe(1);

    task.resolve();
    await task.result;
    expect(countHeld()).toBe(0);

    changeVisibility("hidden");
    changeVisibility("visible");
    await flush();
    expect(countHeld()).toBe(0);
  });

  it("releases wake locks acquired after the tasks finish", async () => {
    const task = startTask();
    await flush();
    changeVisibility("hidden");

    const { promise, resolve } = Promise.withResolvers<FakeSentinel>();
    request.mockReturnValueOnce(promise);
    changeVisibility("visible");
    task.resolve();
    await task.result;

    const sentinel = new FakeSentinel();
    resolve(sentinel);
    await flush();
    expect(sentinel.released).toBe(true);
  });

  it("holds only one wake lock if tasks start again while acquiring it", async () => {
    const { promise, resolve } = Promise.withResolvers<FakeSentinel>();
    request.mockReturnValueOnce(promise);
    const first = startTask();
    first.resolve();
    await first.result;

    const second = startTask();
    await flush();
    const sentinel = new FakeSentinel();
    sentinels.push(sentinel);
    resolve(sentinel);
    await flush();
    expect(countHeld()).toBe(1);

    second.resolve();
    await second.result;
    expect(countHeld()).toBe(0);
  });

  it("runs tasks even if the wake lock is denied", async () => {
    request.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));

    await expect(withWakeLock(async () => "result")).resolves.toBe("result");
  });
});
