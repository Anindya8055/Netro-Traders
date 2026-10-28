import { Router } from "express";
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeSettings } from "../serializers";
import { wrapAsync } from "../utils/wrapAsync";
import { config } from "../config";
import { getSettingsOrDefault } from "../utils/settings";

export const settingsRouter = Router();
const upload = multer({ dest: os.tmpdir() });

function parseMysqlUrl(databaseUrl: string) {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname || "localhost",
    port: url.port || "3306",
    user: decodeURIComponent(url.username || "root"),
    password: decodeURIComponent(url.password || ""),
    database: url.pathname.replace(/^\//, ""),
  };
}

function runCommand(cmd: string, args: string[], env: NodeJS.ProcessEnv, timeoutMs: number): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("timeout"));
    }, timeoutMs);
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stderr });
    });
  });
}

settingsRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    res.json({ item: serializeSettings(await getSettingsOrDefault()) });
  })
);

// ISO-4217 is three letters; this is deliberately permissive about which
// three-letter code (not a fixed list) so a currency this shop needs but this
// file doesn't know about isn't blocked — it only rejects shapes that can
// never be a real code, like an empty string or something the VarChar(10)
// column would truncate.
const CURRENCY_CODE_RE = /^[A-Z]{3}$/;

settingsRouter.put(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    await getSettingsOrDefault();
    const data = req.body || {};

    if ("currency" in data) {
      const raw = data.currency;
      if (typeof raw !== "string" || !CURRENCY_CODE_RE.test(raw.trim().toUpperCase())) {
        return res.status(400).json({ error: "currency must be a 3-letter ISO-4217 code, e.g. BDT" });
      }
      data.currency = raw.trim().toUpperCase();
    }

    const update: Record<string, unknown> = {};
    const fields = ["shop_name", "logo_url", "address", "phone", "email", "tax_rate", "currency", "invoice_footer"];
    const fieldMap: Record<string, string> = {
      shop_name: "shopName",
      logo_url: "logoUrl",
      address: "address",
      phone: "phone",
      email: "email",
      tax_rate: "taxRate",
      currency: "currency",
      invoice_footer: "invoiceFooter",
    };
    for (const field of fields) {
      if (field in data) update[fieldMap[field]] = data[field];
    }
    const settings = await prisma.settings.update({ where: { id: 1 }, data: update });
    await logActivity(req, "update_settings");
    res.json({ item: serializeSettings(settings) });
  })
);

settingsRouter.get(
  "/backup",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const conn = parseMysqlUrl(config.databaseUrl!);
    const timestamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15);
    const tmpPath = path.join(os.tmpdir(), `backup_${Date.now()}.sql`);
    const env = { ...process.env, MYSQL_PWD: conn.password };
    try {
      const result = await runCommand(
        "mysqldump",
        ["-h", conn.host, "-P", conn.port, "-u", conn.user, conn.database, "-r", tmpPath],
        env,
        120_000
      );
      if (result.code !== 0) {
        // eslint-disable-next-line no-console
        console.error("mysqldump failed:", result.stderr);
        return res.status(500).json({ error: "Backup failed" });
      }
      await logActivity(req, "backup_database");
      res.download(tmpPath, `backup_${timestamp}.sql`, () => {
        fs.unlink(tmpPath, () => {});
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("mysqldump error:", err);
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        /* ignore */
      }
      res.status(500).json({ error: "Backup failed" });
    }
  })
);

settingsRouter.post(
  "/restore",
  rolesRequired("ADMIN"),
  upload.single("file"),
  wrapAsync(async (req, res) => {
    const file = req.file;
    if (!file || !file.originalname.endsWith(".sql")) {
      return res.status(400).json({ error: "A .sql backup file is required" });
    }
    if (req.body.confirm !== "RESTORE") {
      return res.status(400).json({ error: "Type RESTORE to confirm this destructive action" });
    }

    const conn = parseMysqlUrl(config.databaseUrl!);
    const env = { ...process.env, MYSQL_PWD: conn.password };
    try {
      const sql = fs.readFileSync(file.path);
      const result = await new Promise<{ code: number; stderr: string }>((resolve, reject) => {
        const child = spawn("mysql", ["-h", conn.host, "-P", conn.port, "-u", conn.user, conn.database], { env });
        let stderr = "";
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error("timeout"));
        }, 180_000);
        child.stderr.on("data", (d) => (stderr += d.toString()));
        child.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ code: code ?? 1, stderr });
        });
        child.stdin.write(sql);
        child.stdin.end();
      });
      if (result.code !== 0) {
        // eslint-disable-next-line no-console
        console.error("mysql restore failed:", result.stderr);
        return res.status(500).json({ error: "Restore failed" });
      }
      await logActivity(req, "restore_database");
      res.json({ message: "Database restored successfully" });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("mysql restore error:", err);
      res.status(500).json({ error: "Restore failed" });
    } finally {
      fs.unlink(file.path, () => {});
    }
  })
);
