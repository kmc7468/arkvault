import { randomUUID } from "crypto";
import { createReadStream } from "fs";
import { open } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import type { Readable } from "stream";
import { AppError } from "#lib/server/errors.ts";
import { ENCRYPTION_OVERHEAD, ENCRYPTED_CHUNK_SIZE } from "#lib/shared/format/index.ts";
import { deleteFile } from "./files.ts";

const invalidChunkSizeError = () => new AppError("BAD_REQUEST", "Invalid chunk size");

// Validate the chunk before copying it into the file being uploaded
export const withTemporaryChunk = async <T>(
  encChunkStream: Readable,
  isLastChunk: boolean,
  callback: (readChunk: () => Readable) => Promise<T>,
) => {
  const path = join(tmpdir(), `arkvault-chunk-${randomUUID()}`);
  // `writeChunkAtOffset` requires an existing file
  const file = await open(path, "wx", 0o600);
  try {
    await file.close();
    await writeChunkAtOffset(path, encChunkStream, 1, isLastChunk);
    // May be read several times if the transaction is retried
    return await callback(() => createReadStream(path));
  } finally {
    await deleteFile(path).catch(console.error);
  }
};

export const writeChunkAtOffset = async (
  path: string,
  encChunkStream: Readable,
  chunkIndex: number,
  isLastChunk: boolean,
) => {
  const offset = (chunkIndex - 1) * ENCRYPTED_CHUNK_SIZE;
  const file = await open(path, "r+");
  let written = 0;

  try {
    for await (const chunk of encChunkStream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      written += buffer.length;
      if (written > ENCRYPTED_CHUNK_SIZE) {
        throw invalidChunkSizeError();
      }

      let chunkOffset = 0;
      while (chunkOffset < buffer.length) {
        const { bytesWritten } = await file.write(
          buffer,
          chunkOffset,
          buffer.length - chunkOffset,
          offset + written - buffer.length + chunkOffset,
        );
        if (bytesWritten <= 0) {
          throw new Error("Failed to write chunk");
        }
        chunkOffset += bytesWritten;
      }
    }

    if (
      (!isLastChunk && written !== ENCRYPTED_CHUNK_SIZE) ||
      (isLastChunk && (written <= ENCRYPTION_OVERHEAD || written > ENCRYPTED_CHUNK_SIZE))
    ) {
      throw invalidChunkSizeError();
    }

    if (isLastChunk) {
      await file.truncate(offset + written);
    }

    return written;
  } finally {
    await file.close();
  }
};
