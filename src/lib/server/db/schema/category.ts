import type { Generated } from "kysely";
import type { Ciphertext } from "./utils.ts";

export interface CategoryTable {
  id: Generated<Uuid>;
  parent_id: Uuid | null;
  user_id: number;
  master_encryption_key_version: number;
  encrypted_data_encryption_key: string; // Base64
  data_encryption_key_version: Date;
  encrypted_name: Ciphertext;
}

export interface CategoryLogTable {
  id: Generated<number>;
  category_id: Uuid;
  timestamp: Date;
  action: "create" | "rename";
  new_name: Ciphertext | null;
}

declare module "./index" {
  interface Database {
    category: CategoryTable;
    category_log: CategoryLogTable;
  }
}
