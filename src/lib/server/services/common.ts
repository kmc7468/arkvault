import { FileRepo, HskRepo, MekRepo, type Tx } from "#lib/server/db/index.ts";
import { AppError } from "#lib/server/errors.ts";

const DEK_VERSION_TOLERANCE = 60 * 1000; // 1 minute

// DEK versions are creation timestamps
export const ensureFreshDekVersion = (dekVersion: Date) => {
  if (Math.abs(dekVersion.getTime() - Date.now()) >= DEK_VERSION_TOLERANCE) {
    throw new AppError("BAD_REQUEST", "Invalid DEK version");
  }
};

const invalidDekVersionError = () => new AppError("CONFLICT", "Invalid DEK version");

export const dekVersionMismatchOrNotFoundError = async (
  entry: Promise<unknown>,
  notFoundMessage: string,
) => {
  return (await entry) ? invalidDekVersionError() : new AppError("NOT_FOUND", notFoundMessage);
};

export const ensureFileDekVersion = async (
  trx: Tx,
  userId: number,
  fileId: number,
  dekVersion: Date,
  mode: "share" | "update" = "share",
) => {
  const currentDekVersion = await FileRepo.lockFileDekVersion(trx, userId, fileId, mode);
  if (!currentDekVersion) {
    throw new AppError("NOT_FOUND", "File not found");
  } else if (currentDekVersion.getTime() !== dekVersion.getTime()) {
    throw invalidDekVersionError();
  }
};

// New data must be encrypted with the active keys

export const ensureActiveMekVersion = async (trx: Tx, userId: number, mekVersion: number) => {
  if ((await MekRepo.lockActiveMekVersion(trx, userId)) !== mekVersion) {
    throw new AppError("BAD_REQUEST", "Inactive MEK version");
  }
};

export const ensureActiveHskVersion = async (trx: Tx, userId: number, hskVersion: number) => {
  if ((await HskRepo.lockActiveHskVersion(trx, userId)) !== hskVersion) {
    throw new AppError("BAD_REQUEST", "Inactive HSK version");
  }
};
