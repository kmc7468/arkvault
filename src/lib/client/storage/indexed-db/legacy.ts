import { Dexie } from "dexie";

// Replaced when IDs were changed from integers to UUIDs. Their data is fetched from the server again.
export const deleteLegacyDatabases = async () => {
  await Promise.all([Dexie.delete("filesystem"), Dexie.delete("cacheIndex")]);
};
