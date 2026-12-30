import { openFilesystem } from "#lib/client/storage/indexed-db/index.ts";

const STORAGE_KEY = "activeUserId";

// Kept in memory, as another tab may activate another user
let activeUserId: Uuid | undefined;

export const activateUser = (userId: Uuid) => {
  localStorage.setItem(STORAGE_KEY, userId);
  if (userId === activeUserId) return;

  activeUserId = userId;
  openFilesystem(userId);
};

export const restoreActiveUser = () => {
  if (activeUserId) return true;

  const userId = localStorage.getItem(STORAGE_KEY) as Uuid | null;
  if (!userId) return false;

  activateUser(userId);
  return true;
};

export const getActiveUserId = () => {
  if (!activeUserId) {
    throw new Error("No active user");
  }
  return activeUserId;
};
