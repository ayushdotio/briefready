import express from "express";
import { getConfig } from "./config/env.js";
import { createCorsMiddleware } from "./middleware/cors.js";
import { errorHandler } from "./middleware/errors.js";
import { createApiRouter } from "./routes/api.js";

export function createApp(overrides = {}) {
  const config = getConfig(overrides);
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use(createCorsMiddleware(config.frontendOrigin));
  app.use(express.json({ limit: config.jsonBodyLimit }));
  app.use("/api", createApiRouter(config));
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
