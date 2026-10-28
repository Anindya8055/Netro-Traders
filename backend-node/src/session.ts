import session, { Store } from "express-session";
import MySQLStoreFactory from "express-mysql-session";
import { config } from "./config";

// A dedicated pool config for the session store (separate from Prisma's own
// connection pool). Parses the same DATABASE_URL Prisma uses.
function parseDatabaseUrl(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
  };
}

export function buildSessionStore(): Store | undefined {
  if (config.isTesting || !config.databaseUrl) {
    // Filesystem/memory equivalent for tests — matches Flask's
    // SESSION_TYPE=filesystem in TestingConfig.
    return undefined;
  }
  const MySQLStore = MySQLStoreFactory(session as any);
  return new MySQLStore({
    ...parseDatabaseUrl(config.databaseUrl),
    createDatabaseTable: true,
    schema: {
      tableName: "sessions",
      columnNames: {
        session_id: "session_id",
        expires: "expires",
        data: "data",
      },
    },
  }) as unknown as Store;
}

export function buildSessionMiddleware() {
  return session({
    name: config.sessionCookieName,
    secret: config.secretKey!,
    resave: false,
    saveUninitialized: false,
    store: buildSessionStore(),
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: config.cookieSecure,
      maxAge: config.sessionLifetimeMs,
    },
  });
}
