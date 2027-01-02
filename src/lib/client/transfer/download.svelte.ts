import type { DownloadProgressMessage } from "#lib/shared/service-worker.ts";
import { createSpeedMeter } from "#lib/utils/speed-meter.ts";

// Progress is reported by the service worker

export interface FileDownloadState {
  id: Uuid;
  status: "downloading" | "completed" | "error";
  progress?: number;
  rate?: number;
}

const STALLED_TIMEOUT_MS = 10_000;

let downloadingFiles: FileDownloadState[] = $state([]);
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- Not used by components
const listeners = new Set<(message: DownloadProgressMessage) => void>();
const speedMeters = new WeakMap<FileDownloadState, ReturnType<typeof createSpeedMeter>>();

export const isFileDownloading = (status: DownloadProgressMessage["status"]) => {
  return status === "downloading";
};

export const getFileDownloadState = (fileId: Uuid) => {
  return downloadingFiles.find((file) => file.id === fileId && isFileDownloading(file.status));
};

export const getDownloadingFiles = () => {
  return downloadingFiles.filter((file) => isFileDownloading(file.status));
};

// Includes finished ones until they are cleared
export const getFileDownloadStates = () => downloadingFiles;

export const clearDownloadedFiles = () => {
  downloadingFiles = downloadingFiles.filter((file) => isFileDownloading(file.status));
};

// Also resolves if nothing is reported for a while, as the browser may have blocked the download
export const waitForDownload = (fileId: Uuid) => {
  return new Promise<void>((resolve) => {
    let timeout: ReturnType<typeof setTimeout>;
    const finish = () => {
      clearTimeout(timeout);
      listeners.delete(listener);
      resolve();
    };
    const waitForNext = () => {
      clearTimeout(timeout);
      timeout = setTimeout(finish, STALLED_TIMEOUT_MS);
    };
    const listener = (message: DownloadProgressMessage) => {
      if (message.fileId !== fileId) return;
      if (isFileDownloading(message.status)) {
        waitForNext();
      } else {
        finish();
      }
    };
    listeners.add(listener);
    waitForNext();
  });
};

export const handleDownloadProgress = (message: DownloadProgressMessage) => {
  listeners.forEach((listener) => listener(message));

  const { fileId, status, loaded, total } = message;
  let state = getFileDownloadState(fileId);
  if (!state) {
    if (status !== "downloading") return;

    downloadingFiles.push({ id: fileId, status });
    state = downloadingFiles.at(-1)!;
    speedMeters.set(state, createSpeedMeter());
  }

  if (status === "canceled") {
    downloadingFiles = downloadingFiles.filter((file) => file !== state);
    return;
  }

  state.status = status;
  state.progress = total > 0 ? loaded / total : 1;
  state.rate = speedMeters.get(state)?.(loaded);
};
