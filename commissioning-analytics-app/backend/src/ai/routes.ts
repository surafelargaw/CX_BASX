import { Router } from "express";
import { summarize } from "./summary.js";
import type { Filters } from "../types.js";

export const aiRoutes = Router();

aiRoutes.post("/summarize", async (request, response, next) => {
  try {
    const rows = Array.isArray(request.body?.rows) ? request.body.rows : [];
    const filters = (request.body?.filters || {}) as Filters;

    response.json(await summarize({ filters, rows }));
  } catch (error) {
    next(error);
  }
});

