/* eslint-disable svelte/prefer-svelte-reactivity -- Lookup tables of reactive entries */
import { LRUCache } from "lru-cache";
import { getActiveUserId } from "#lib/client/active-user.ts";
import {
  deleteDirectory,
  deleteFile,
  listFileNames,
  readFile,
  writeFile,
} from "#lib/client/storage/opfs.ts";
import { decryptChunk, encodeToBase64 } from "#lib/shared/crypto/index.ts";

export interface Thumbnail {
  url?: string;
}

const getDirectoryPath = () => `/thumbnail/${getActiveUserId()}`;
const getThumbnailPath = (fileId: Uuid) => `${getDirectoryPath()}/${fileId}`;

const getThumbnailUrl = (thumbnailBuffer: ArrayBuffer) => {
  return `data:image/webp;base64,${encodeToBase64(thumbnailBuffer)}`;
};

const loadedThumbnails = new LRUCache<Uuid, Thumbnail>({ max: 100 });
const loadingThumbnails = new Map<Uuid, { thumbnail: Thumbnail; dataKey?: CryptoKey }>();

const fetchFromOpfs = async (fileId: Uuid) => {
  const thumbnailBuffer = await readFile(getThumbnailPath(fileId));
  if (thumbnailBuffer) {
    return getThumbnailUrl(thumbnailBuffer);
  }
};

const fetchFromServer = async (fileId: Uuid, dataKey: CryptoKey) => {
  const res = await fetch(`/api/file/${fileId}/thumbnail/download`);
  if (!res.ok) return null;

  const thumbnailBuffer = await decryptChunk(await res.arrayBuffer(), dataKey);

  void writeFile(getThumbnailPath(fileId), thumbnailBuffer);
  return getThumbnailUrl(thumbnailBuffer);
};

export const getFileThumbnail = (file: {
  id: Uuid;
  contentType: string;
  dataKey?: { key: CryptoKey };
}) => {
  if (!(file.contentType.startsWith("image/") || file.contentType.startsWith("video/"))) {
    return undefined;
  }

  const loadedThumbnail = loadedThumbnails.get(file.id);
  if (loadedThumbnail) return loadedThumbnail;

  const existingLoading = loadingThumbnails.get(file.id);
  if (existingLoading) {
    existingLoading.dataKey ??= file.dataKey?.key;
    return existingLoading.thumbnail;
  }

  const loadingThumbnail: Thumbnail = $state({});
  const loading = { thumbnail: loadingThumbnail, dataKey: file.dataKey?.key };
  loadingThumbnails.set(file.id, loading);

  fetchFromOpfs(file.id)
    // The key may have been loaded in the meantime
    .then((url) => url ?? (loading.dataKey && fetchFromServer(file.id, loading.dataKey)))
    .then((url) => {
      if (url) {
        loadingThumbnail.url = url;
        loadedThumbnails.set(file.id, loadingThumbnail);
      }
    })
    .catch(console.error)
    .finally(() => {
      loadingThumbnails.delete(file.id);
    });
  return loadingThumbnail;
};

export const storeFileThumbnailCache = async (fileId: Uuid, thumbnailBuffer: ArrayBuffer) => {
  await writeFile(getThumbnailPath(fileId), thumbnailBuffer);

  const url = getThumbnailUrl(thumbnailBuffer);
  const thumbnail = loadedThumbnails.get(fileId) ?? loadingThumbnails.get(fileId)?.thumbnail;
  if (thumbnail) {
    thumbnail.url = url;
  } else {
    const newThumbnail: Thumbnail = $state({ url });
    loadedThumbnails.set(fileId, newThumbnail);
  }
};

export const deleteFileThumbnailCache = async (fileId: Uuid) => {
  loadedThumbnails.delete(fileId);
  await deleteFile(getThumbnailPath(fileId));
};

export const deleteAllFileThumbnailCaches = async () => {
  loadedThumbnails.clear();
  await deleteDirectory(getDirectoryPath());
};

export const getCachedThumbnailFileIds = async () => {
  return (await listFileNames(getDirectoryPath())) as Uuid[];
};

export const cleanupFileThumbnailCaches = async () => {
  // Caches from when they were not split by users
  await deleteDirectory("/thumbnail/file");
};
