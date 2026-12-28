export const DECRYPTED_FILE_URL_PREFIX = "/_internal/decrypted-file/";

export const MAX_PREPARED_FILES = 32;

export interface FileMetadata {
  isLegacy: boolean;
  dataKey: CryptoKey;
  // Fetched by the worker when needed
  encContentSize?: number;
  contentType: string;
}

export interface DecryptionPrepareMessage extends FileMetadata {
  type: "decryption-prepare";
  fileId: number;
}

export interface DecryptionReadyMessage {
  type: "decryption-ready";
  fileId: number;
}

// The client replies with `FileMetadata | null` through the port
export interface DecryptionMetadataRequestMessage {
  type: "decryption-metadata-request";
  fileId: number;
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
