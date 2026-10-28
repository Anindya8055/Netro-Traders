declare module "express-mysql-session" {
  import type { Store } from "express-session";
  function MySQLStoreFactory(session: unknown): new (options: Record<string, unknown>) => Store;
  export = MySQLStoreFactory;
}
