import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { config, API_PREFIX } from "./config";
import { buildSessionMiddleware } from "./session";
import { csrfProtect } from "./middleware/csrf";
import { defaultLimiter } from "./middleware/rateLimit";
import { authRouter } from "./routes/auth";
import { categoriesRouter } from "./routes/categories";
import { unitsRouter } from "./routes/units";
import { productsRouter } from "./routes/products";
import { suppliersRouter } from "./routes/suppliers";
import { customersRouter } from "./routes/customers";
import { salesRouter } from "./routes/sales";
import { returnsRouter } from "./routes/returns";
import { purchasesRouter } from "./routes/purchases";
import { expensesRouter } from "./routes/expenses";
import { pettyCashRouter } from "./routes/pettyCash";
import { investmentsRouter } from "./routes/investments";
import { investorsRouter } from "./routes/investors";
import { inventoryRouter } from "./routes/inventory";
import { dashboardRouter } from "./routes/dashboard";
import { reportsRouter } from "./routes/reports";
import { usersRouter } from "./routes/users";
import { activityLogsRouter } from "./routes/activityLogs";
import { settingsRouter } from "./routes/settings";
import { ValidationError } from "./utils/money";

export function createApp() {
  const app = express();

  // Only the shared-hosting PHP proxy connects to this process, always from
  // loopback, so "loopback" is both correct and satisfies express-rate-limit's
  // rejection of the permissive `true` setting.
  app.set("trust proxy", "loopback");
  app.use(express.json({ limit: "10mb" }));
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
    })
  );
  app.use(buildSessionMiddleware());
  app.use(defaultLimiter);
  app.use(csrfProtect);

  app.use(`${API_PREFIX}/auth`, authRouter);
  app.use(`${API_PREFIX}/categories`, categoriesRouter);
  app.use(`${API_PREFIX}/units`, unitsRouter);
  app.use(`${API_PREFIX}/products`, productsRouter);
  app.use(`${API_PREFIX}/suppliers`, suppliersRouter);
  app.use(`${API_PREFIX}/customers`, customersRouter);
  app.use(`${API_PREFIX}/sales`, salesRouter);
  app.use(`${API_PREFIX}/returns`, returnsRouter);
  app.use(`${API_PREFIX}/purchases`, purchasesRouter);
  app.use(`${API_PREFIX}/expenses`, expensesRouter);
  app.use(`${API_PREFIX}/petty-cash`, pettyCashRouter);
  app.use(`${API_PREFIX}/investments`, investmentsRouter);
  app.use(`${API_PREFIX}/investors`, investorsRouter);
  app.use(`${API_PREFIX}/inventory`, inventoryRouter);
  app.use(`${API_PREFIX}/dashboard`, dashboardRouter);
  app.use(`${API_PREFIX}/reports`, reportsRouter);
  app.use(`${API_PREFIX}/users`, usersRouter);
  app.use(`${API_PREFIX}/activity-logs`, activityLogsRouter);
  app.use(`${API_PREFIX}/settings`, settingsRouter);

  app.get(`${API_PREFIX}/health`, (_req, res) => res.json({ status: "ok" }));

  // 404 for unmatched API routes.
  app.use(API_PREFIX, (_req, res) => {
    res.status(404).json({ error: "Resource not found" });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
