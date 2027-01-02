import { rateLimit } from "express-rate-limit";
import { createErrorBody } from "./errors.js";

/**
 * Per-IP rate limiter for POST routes using express-rate-limit.
 * Returns contract ErrorResponse with HTTP 429 RATE_LIMITED.
 * Never logs request bodies, client text, or personal data.
 */
export function createPostRateLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler(_req, res) {
      res
        .status(429)
        .json(
          createErrorBody(
            "RATE_LIMITED",
            "Too many requests. Please try again later."
          )
        );
    },
  });
}
