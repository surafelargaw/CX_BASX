import { Router } from "express";
import { computeAnalytics } from "./engine.js";

export const analyticsRoutes = Router();

analyticsRoutes.post("/compute", (request, response, next) => {
  try {
    const rows = Array.isArray(request.body?.rows) ? request.body.rows : [];
    response.json(computeAnalytics(rows));
  } catch (error) {
    next(error);
  }
});

