import {
  getCachedChunkIndexes,
  holdFileCache,
  readCachedChunk,
  scheduleFileCacheEviction,
  storeCachedChunk,
  touchFileCache,
  type FileCacheLayout,
} from "#lib/client/cache/file-cache.ts";
import { getFileCacheIndexOf } from "#lib/client/storage/indexed-db/cache-index.ts";
import {
  CHUNK_SIZE,
  createDecryptionStream,
  getChunkCount,
  getDecryptedSize,
  getEncryptedRange,
} from "#lib/shared/format/index.ts";
import {
  getContentRangeHeader,
  parseRangeHeader,
  resolveRange,
  type ByteRange,
  type RangeRequest,
} from "#lib/shared/http.ts";
import {
  parseDecryptedFileUrl,
  type FileContentId,
  type FileMetadata,
} from "#lib/shared/service-worker.ts";
import { getFileMetadata } from "../modules/metadata.ts";
import { trackDownloadProgress } from "../modules/progress.ts";

interface StreamRequest {
  contentId: FileContentId;
  clientId: string;
  rangeRequest?: RangeRequest;
  downloadFilename?: string;
}

interface Segment {
  isCached: boolean;
  firstChunkIndex: number;
  lastChunkIndex: number;
}

const createResponse = (
  stream: ReadableStream<Uint8Array>,
  { rangeRequest, downloadFilename }: StreamRequest,
  range: ByteRange,
  contentType?: string,
) => {
  const headers: Record<string, string> = {
    "Accept-Ranges": "bytes",
    "Content-Length": String(range.end - range.start + 1),
    // Uploaded HTML must not run scripts in the origin of the app
    "Content-Security-Policy": "sandbox",
    "X-Content-Type-Options": "nosniff",
    ...(rangeRequest ? getContentRangeHeader(range) : {}),
  };

  if (contentType) {
    headers["Content-Type"] = contentType;
  }

  if (downloadFilename) {
    headers["Content-Disposition"] =
      `attachment; filename*=UTF-8''${encodeURIComponent(downloadFilename)}`;
  }

  return new Response(stream, {
    status: rangeRequest ? 206 : 200,
    headers,
  });
};

const createRangeNotSatisfiableResponse = (total: number) => {
  return new Response("Invalid range", {
    status: 416,
    headers: { "Content-Range": `bytes */${total}` },
  });
};

const splitIntoSegments = (
  firstChunkIndex: number,
  lastChunkIndex: number,
  cached: Set<number>,
) => {
  const segments: Segment[] = [];
  for (let chunkIndex = firstChunkIndex; chunkIndex <= lastChunkIndex; chunkIndex++) {
    const isCached = cached.has(chunkIndex);
    const last = segments.at(-1);
    if (last?.isCached === isCached) {
      last.lastChunkIndex = chunkIndex;
    } else {
      segments.push({ isCached, firstChunkIndex: chunkIndex, lastChunkIndex: chunkIndex });
    }
  }
  return segments;
};

const getSegmentRange = (
  range: ByteRange,
  { firstChunkIndex, lastChunkIndex }: Segment,
  { chunkCount }: FileCacheLayout,
) => {
  if (chunkCount === 1) return range;
  return {
    start: Math.max(range.start, firstChunkIndex * CHUNK_SIZE),
    end: Math.min(range.end, (lastChunkIndex + 1) * CHUNK_SIZE - 1),
    total: range.total,
  };
};

async function* readCachedSegment(
  contentId: FileContentId,
  layout: FileCacheLayout,
  segment: Segment,
  range: ByteRange,
) {
  const { start, end } = getSegmentRange(range, segment, layout);
  for (
    let chunkIndex = segment.firstChunkIndex;
    chunkIndex <= segment.lastChunkIndex;
    chunkIndex++
  ) {
    const chunk = await readCachedChunk(contentId, chunkIndex);
    if (!chunk) {
      throw new Error("Cached chunk not found");
    }

    const chunkStart = chunkIndex * CHUNK_SIZE;
    yield* chunk
      .slice(Math.max(start - chunkStart, 0), Math.min(end - chunkStart + 1, chunk.size))
      .stream();
  }
}

const getDownloadUrl = ({ fileId, variant }: FileContentId) => {
  return `/api/file/${fileId}/${variant === "rendition" ? "rendition/" : ""}download`;
};

const getEncContentSize = async (contentId: FileContentId, metadata: FileMetadata) => {
  if (metadata.encContentSize === undefined) {
    const res = await fetch(getDownloadUrl(contentId), { method: "HEAD" });
    const encContentSize = parseInt(res.headers.get("Content-Length") ?? "", 10);
    if (!res.ok || isNaN(encContentSize)) {
      throw new Error("Failed to get the file size");
    }
    metadata.encContentSize = encContentSize;
  }
  return metadata.encContentSize;
};

async function* fetchSegment(
  request: StreamRequest,
  metadata: FileMetadata,
  layout: FileCacheLayout,
  segment: Segment,
  range: ByteRange,
  signal: AbortSignal,
) {
  const segmentRange = getSegmentRange(range, segment, layout);
  const encryptedRange = getEncryptedRange(
    segmentRange.start,
    segmentRange.end,
    await getEncContentSize(request.contentId, metadata),
    metadata.isLegacy,
  );
  const res = await fetch(getDownloadUrl(request.contentId), {
    headers: { Range: `bytes=${encryptedRange.start}-${encryptedRange.end}` },
    signal,
  });
  if (res.status !== 206 || !res.body) {
    throw new Error("Failed to fetch encrypted file");
  }

  let lastWrite: Promise<void> | undefined;
  try {
    yield* res.body.pipeThrough(
      createDecryptionStream({
        range: segmentRange,
        firstChunkIndex: segment.firstChunkIndex,
        chunkCount: segment.lastChunkIndex - segment.firstChunkIndex + 1,
        dataKey: metadata.dataKey,
        isLegacy: metadata.isLegacy,
        // Await to apply backpressure. Caching errors shouldn't fail the download.
        onChunk: async (chunkIndex, chunk) => {
          if (signal.aborted) return;
          lastWrite = storeCachedChunk(
            metadata.userId,
            request.contentId,
            chunkIndex,
            chunk,
            layout,
          ).catch(console.error);
          await lastWrite;
        },
      }),
    );
  } finally {
    await lastWrite; // Not waited for by the stream if canceled
  }
}

const toStream = (iterable: AsyncIterable<Uint8Array>, abortController: AbortController) => {
  const iterator = iterable[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await iterator.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      abortController.abort(); // Or the iterator doesn't return until the next chunk
      await iterator.return?.();
    },
  });
};

const streamDecryptedFile = async (request: StreamRequest, metadata?: FileMetadata) => {
  const { contentId, clientId, rangeRequest } = request;
  // Completely cached files don't need the metadata
  const cacheIndex = await getFileCacheIndexOf(contentId);
  let layout: FileCacheLayout;
  if (cacheIndex?.isComplete) {
    layout = { totalSize: cacheIndex.totalSize, chunkCount: cacheIndex.chunkCount };
  } else if (metadata) {
    try {
      const encContentSize = await getEncContentSize(contentId, metadata);
      const totalSize = getDecryptedSize(encContentSize, metadata.isLegacy);
      layout = { totalSize, chunkCount: metadata.isLegacy ? 1 : getChunkCount(totalSize) };
    } catch {
      return new Response("Failed to get the file size", { status: 502 });
    }
  } else {
    return new Response("Decryption not prepared", { status: 400 });
  }

  const { totalSize } = layout;
  const range = resolveRange(rangeRequest, totalSize);
  if (!range) {
    return createRangeNotSatisfiableResponse(totalSize);
  }

  // Cached segments must not be evicted before they are read
  const releaseCache = await holdFileCache(contentId);
  try {
    // Legacy files consist of a single chunk
    const getChunkIndex = (offset: number) =>
      layout.chunkCount === 1 ? 0 : Math.floor(offset / CHUNK_SIZE);
    const segments = splitIntoSegments(
      getChunkIndex(range.start),
      getChunkIndex(range.end),
      await getCachedChunkIndexes(contentId),
    );
    const isFullyCached = segments.every(({ isCached }) => isCached);
    if (!metadata && !isFullyCached) {
      releaseCache();
      return new Response("Decryption not prepared", { status: 400 });
    } else if (segments.some(({ isCached }) => isCached)) {
      void touchFileCache(contentId);
    }

    // Segments are read lazily
    const abortController = new AbortController();
    let stream = toStream(
      (async function* () {
        try {
          for (const segment of segments) {
            yield* segment.isCached
              ? readCachedSegment(contentId, layout, segment, range)
              : fetchSegment(request, metadata!, layout, segment, range, abortController.signal);
          }
        } finally {
          releaseCache();
          if (!isFullyCached) {
            scheduleFileCacheEviction(); // Might have been skipped because of this
          }
        }
      })(),
      abortController,
    );

    // Report only when the whole content is fetched or saved by the user
    if (
      contentId.variant === "original" &&
      !rangeRequest &&
      (!isFullyCached || request.downloadFilename)
    ) {
      stream = trackDownloadProgress(stream, contentId.fileId, totalSize, clientId);
    }

    return createResponse(stream, request, range, metadata?.contentType);
  } catch (e) {
    releaseCache();
    throw e;
  }
};

const decryptFileHandler = async (request: Request, clientId: string) => {
  const url = new URL(request.url);
  const contentId = parseDecryptedFileUrl(url.pathname);
  if (!contentId) {
    return new Response("Invalid file id", { status: 400 });
  }

  const streamRequest: StreamRequest = {
    contentId,
    clientId,
    rangeRequest: parseRangeHeader(request.headers.get("Range")),
    downloadFilename: url.searchParams.get("download") ?? undefined,
  };
  return streamDecryptedFile(streamRequest, await getFileMetadata(contentId, clientId));
};

export default decryptFileHandler;
