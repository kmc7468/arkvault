export const DECRYPTED_FILE_URL_PREFIX = "/_internal/decrypted-file/";

// Renditions are playable copies of videos
export type FileVariant = "original" | "rendition";

export interface FileContentId {
  fileId: number;
  variant: FileVariant;
}

export const getDecryptedFileUrl = ({ fileId, variant }: FileContentId) => {
  return `${DECRYPTED_FILE_URL_PREFIX}${fileId}${variant === "rendition" ? "/rendition" : ""}`;
};

export const parseDecryptedFileUrl = (pathname: string): FileContentId | null => {
  const match = pathname.slice(DECRYPTED_FILE_URL_PREFIX.length).match(/^(\d+)(\/rendition)?$/);
  return match && { fileId: Number(match[1]), variant: match[2] ? "rendition" : "original" };
};

export const MAX_PREPARED_FILES = 32;

export interface FileMetadata {
  isLegacy: boolean;
  dataKey: CryptoKey;
  // Fetched by the worker when needed
  encContentSize?: number;
  contentType: string;
}

export interface DecryptionPrepareMessage extends FileMetadata, FileContentId {
  type: "decryption-prepare";
}

export interface DecryptionReadyMessage extends FileContentId {
  type: "decryption-ready";
}

// The client replies with `FileMetadata | null` through the port
export interface DecryptionMetadataRequestMessage extends FileContentId {
  type: "decryption-metadata-request";
}

export interface DownloadProgressMessage {
  type: "download-progress";
  fileId: number;
  status: "downloading" | "completed" | "canceled" | "error";
  loaded: number;
  total: number;
}

export type ServiceWorkerMessage = DecryptionPrepareMessage;
export type ServiceWorkerResponse =
  DecryptionReadyMessage | DecryptionMetadataRequestMessage | DownloadProgressMessage;
