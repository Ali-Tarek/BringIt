import { Router } from "express";
import { getHealth } from "./health.service.js";

export const healthRouter: Router = Router();

healthRouter.get("/health", async (_req, res) => {
  const health = await getHealth();
  res.status(health.db === "up" ? 200 : 503).json(health);
});
