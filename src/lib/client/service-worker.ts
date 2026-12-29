import { LRUCache } from "lru-cache";
import { getFileCacheDeletionCount } from "#lib/client/cache/file-cache.ts";
import { handleDownloadProgress } from "#lib/client/transfer/download.svelte.ts";
import {
  MAX_PREPARED_FILES,
  getDecryptedFileUrl,
  type FileContentId,
  type FileMetadata,
  type ServiceWorkerMessage,
  type ServiceWorkerResponse,
} from "#lib/shared/service-worker.ts";

const PREPARE_TIMEOUT_MS = 5000;
const DOWNLOAD_FRAME_LIFETIME_MS = 60_000;

// The service worker loses its metadata when terminated
const preparedFiles = new LRUCache<string, FileMetadata>({ max: MAX_PREPARED_FILES });
let isListening = false;

export const listenForServiceWorkerMessages = () => {
  if (isListening) return;
  isListening = true;

  navigator.serviceWorker.addEventListener(
    "message",
    (event: MessageEvent<ServiceWorkerResponse>) => {
      switch (event.data.type) {
        case "decryption-metadata-request":
          event.ports[0]?.postMessage(preparedFiles.get(getDecryptedFileUrl(event.data)) ?? null);
          break;
        case "download-progress":
          handleDownloadProgress(event.data);
          break;
      }
    },
  );
};

const getServiceWorker = async () => {
  const registration = await navigator.serviceWorker.ready;
  const sw = registration.active;
  if (!sw) {
    throw new Error("Service worker not activated");
  }
  return sw;
};

// Browsers reuse images and videos loaded by the page from the same URL, even if they are `no-store`.
// The URL must change once the cache is deleted, or the file isn't requested and cached again.
const getStreamUrl = (url: string, fileId: number) => {
  const deletionCount = getFileCacheDeletionCount(fileId);
  return deletionCount > 0 ? `${url}?v=${deletionCount}` : url;
};

export const prepareFileDecryption = async (contentId: FileContentId, metadata: FileMetadata) => {
  const url = getDecryptedFileUrl(contentId);
  preparedFiles.set(url, metadata);
  listenForServiceWorkerMessages();

  const sw = await getServiceWorker();
  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Service worker timeout")),
      PREPARE_TIMEOUT_MS,
    );
    const handler = (event: MessageEvent<ServiceWorkerResponse>) => {
      if (event.data.type === "decryption-ready" && getDecryptedFileUrl(event.data) === url) {
        clearTimeout(timeout);
        navigator.serviceWorker.removeEventListener("message", handler);
        resolve(getStreamUrl(url, contentId.fileId));
      }
    };
    navigator.serviceWorker.addEventListener("message", handler);

    sw.postMessage({
      type: "decryption-prepare",
      ...contentId,
      ...metadata,
    } satisfies ServiceWorkerMessage);
  });
};

// Navigating the page itself fires `beforeunload`, and replaces the app if the download fails
export const saveDecryptedFile = (id: number, filename: string, onError: () => void) => {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = `${getDecryptedFileUrl({ fileId: id, variant: "original" })}?download=${encodeURIComponent(filename)}`;
  // Only error responses are loaded, as the others are downloaded
  frame.onload = () => {
    frame.remove();
    onError();
  };
  document.body.append(frame);
  // The download is canceled if removed before the response
  setTimeout(() => frame.remove(), DOWNLOAD_FRAME_LIFETIME_MS);
};
