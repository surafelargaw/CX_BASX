import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { config } from "./config.js";
import { aiRoutes } from "./ai/routes.js";
import { analyticsRoutes } from "./analytics/routes.js";
import { sqlRoutes } from "./sql/routes.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

app.get("/health", (_request, response) => {
  response.json({ ok: true });
});

app.use("/api/analytics", analyticsRoutes);
app.use("/api/sql", sqlRoutes);
app.use("/api/ai", aiRoutes);

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : "Unexpected server error";
  response.status(500).json({ error: message });
});

app.listen(config.port, config.host, () => {
  console.log(`Commissioning analytics API listening on http://${config.host}:${config.port}`);
});
