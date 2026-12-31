import {
  getDownloadingFiles,
  getFileDownloadStates,
  getFileUploadStates,
  getUploadingFiles,
  type FileUploadState,
} from "#lib/client/transfer/index.ts";
import { getCachingFiles, getFileCachingStates } from "#lib/features/filesystem/index.ts";
import { formatNetworkSpeed } from "#lib/utils/index.ts";

export const getActiveTransferCount = () => {
  return getUploadingFiles().length + getDownloadingFiles().length + getCachingFiles().length;
};

// Includes finished ones until they are cleared
export const hasTransfers = () => {
  return (
    getFileUploadStates().length > 0 ||
    getFileDownloadStates().length > 0 ||
    getFileCachingStates().length > 0
  );
};

// `rate` is in bytes per second
export const formatTransferProgress = ({ progress = 0, rate = 0 }) => {
  return `${Math.floor(progress * 100)}% · ${formatNetworkSpeed(rate * 8)}`;
};

const uploadStatusTexts = {
  queued: "대기 중",
  "encryption-pending": "준비 중",
  encrypting: "암호화하는 중",
  "upload-pending": "업로드를 기다리는 중",
  uploaded: "업로드 완료",
  canceled: "",
  error: "업로드 실패",
} satisfies Record<Exclude<FileUploadState["status"], "uploading">, string>;

export const getUploadStatusText = (state: FileUploadState) => {
  return state.status === "uploading"
    ? formatTransferProgress(state)
    : uploadStatusTexts[state.status];
};
