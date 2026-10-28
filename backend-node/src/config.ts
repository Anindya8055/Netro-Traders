import "dotenv/config";

const env = process.env.NODE_ENV_STAGE || process.env.FLASK_ENV || "production";

function requireEnvInProduction(name: string): string | undefined {
  const value = process.env[name];
  if (env === "production" && !value) {
    throw new Error(`${name} environment variable must be set in production`);
  }
  return value;
}

export const API_PREFIX = "/api/v1";

export const config = {
  env,
  isProduction: env === "production",
  isTesting: env === "testing",
  port: Number(process.env.PORT || 5000),
  secretKey: env === "production" ? requireEnvInProduction("SECRET_KEY") : (process.env.SECRET_KEY || "dev-only-secret-key"),
  databaseUrl: env === "production" ? requireEnvInProduction("DATABASE_URL") : process.env.DATABASE_URL,
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000").split(","),
  cookieSecure: (process.env.COOKIE_SECURE ?? "true").toLowerCase() === "true",
  sessionCookieName: "ims_session",
  sessionLifetimeMs: 8 * 60 * 60 * 1000, // 8 hours, matches PERMANENT_SESSION_LIFETIME
  pageSizeDefault: 20,
  pageSizeMax: 100,
  rateLimitDefaultPerMinute: 200,
  rateLimitLoginPerMinute: 10,
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL,
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD,
};
