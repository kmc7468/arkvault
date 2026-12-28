import { CHUNK_SIZE } from "#lib/shared/format/index.ts";

export interface ByteSource {
  size: number;
  read: (start: number, end: number) => Promise<Uint8Array>;
}

export const createBlobSource = (blob: Blob): ByteSource => ({
  size: blob.size,
  read: async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer()),
});

const MAX_LOADED_CHUNKS = 4;

const fetchRange = async (url: string, start: number, end: number) => {
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` } });
  if (res.status !== 206) {
    throw new Error("Failed to read the file");
  }
  return res;
};

// Reads whole chunks, as the service worker decrypts and caches files per chunk
export const createUrlSource = async (url: string): Promise<ByteSource> => {
  const res = await fetchRange(url, 0, 1);
  await res.body?.cancel();
  const size = Number(res.headers.get("Content-Range")?.split("/")[1]);
  if (!size) {
    throw new Error("Failed to get the file size");
  }

  const chunks = new Map<number, Promise<Uint8Array>>();
  const loadChunk = (chunkIndex: number) => {
    let chunk = chunks.get(chunkIndex);
    if (!chunk) {
      const start = chunkIndex * CHUNK_SIZE;
      chunk = fetchRange(url, start, Math.min(start + CHUNK_SIZE, size)).then((res) => res.bytes());
      chunk.catch(() => chunks.delete(chunkIndex));
    }

    // Move to the end (LRU)
    chunks.delete(chunkIndex);
    chunks.set(chunkIndex, chunk);
    if (chunks.size > MAX_LOADED_CHUNKS) {
      chunks.delete(chunks.keys().next().value!);
    }
    return chunk;
  };

  return {
    size,
    async read(start, end) {
      const result = new Uint8Array(end - start);
      let position = start;
      while (position < end) {
        const chunkIndex = Math.floor(position / CHUNK_SIZE);
        const offset = position - chunkIndex * CHUNK_SIZE;
        const piece = (await loadChunk(chunkIndex)).subarray(offset, offset + end - position);
        result.set(piece, position - start);
        position += piece.byteLength;
      }
      return result;
    },
  };
};
