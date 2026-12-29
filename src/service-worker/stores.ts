import {
  MAX_PREPARED_FILES,
  getDecryptedFileUrl,
  type FileContentId,
  type FileMetadata,
} from "#lib/shared/service-worker.ts";

const fileMetadata = new Map<string, FileMetadata>();

export const fileMetadataStore = {
  get(contentId: FileContentId) {
    const url = getDecryptedFileUrl(contentId);
    const metadata = fileMetadata.get(url);
    if (metadata) {
      // Move to the end (LRU)
      fileMetadata.delete(url);
      fileMetadata.set(url, metadata);
    }
    return metadata;
  },
  set(contentId: FileContentId, metadata: FileMetadata) {
    const url = getDecryptedFileUrl(contentId);
    fileMetadata.delete(url);
    fileMetadata.set(url, metadata);

    while (fileMetadata.size > MAX_PREPARED_FILES) {
      fileMetadata.delete(fileMetadata.keys().next().value!);
    }
  },
};
