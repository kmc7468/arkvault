import type { Generated } from "kysely";

export interface UserTable {
  id: Generated<Uuid>;
  email: string;
  nickname: string;
  password: string;
}

declare module "./index" {
  interface Database {
    user: UserTable;
  }
}
