import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import { createApp } from "../src/app.js";
import { validateRequiredEnv } from "../src/config/env.js";
import { validateErrorResponse } from "../src/config/validator.js";

describe("Server hardening", () => {
  it("validateRequiredEnv throws with variable names when required env is missing or invalid", () => {
    assert.throws(
      () => validateRequiredEnv({}),
      (err) =>
        err.message.includes("FRONTEND_ORIGIN") &&
        err.message.includes("AI_SERVICE_URL") &&
        err.message.includes("INTERNAL_API_SECRET")
    );

    assert.throws(
      () =>
        validateRequiredEnv({
          FRONTEND_ORIGIN: "not-a-url",
          AI_SERVICE_URL: "ftp://bad",
          INTERNAL_API_SECRET: "super-secret-value-do-not-leak",
        }),
      (err) =>
        err.message.includes("FRONTEND_ORIGIN") &&
        err.message.includes("AI_SERVICE_URL") &&
        !err.message.includes("super-secret-value-do-not-leak")
    );

    assert.doesNotThrow(() =>
      validateRequiredEnv({
        FRONTEND_ORIGIN: "https://briefready.example",
        AI_SERVICE_URL: "http://ai-service:8000",
        INTERNAL_API_SECRET: "a-secret",
      })
    );

    // NODE_ENV=production requires INTERNAL_API_SECRET >= 32 characters
    assert.throws(
      () =>
        validateRequiredEnv({
          NODE_ENV: "production",
          FRONTEND_ORIGIN: "https://briefready.example",
          AI_SERVICE_URL: "https://ai.briefready.example",
          INTERNAL_API_SECRET: "short-secret-value",
        }),
      (err) =>
        err.message.includes("INTERNAL_API_SECRET") &&
        err.message.includes("32") &&
        !err.message.includes("short-secret-value")
    );

    assert.doesNotThrow(() =>
      validateRequiredEnv({
        NODE_ENV: "production",
        FRONTEND_ORIGIN: "https://briefready.example",
        AI_SERVICE_URL: "https://ai.briefready.example",
        INTERNAL_API_SECRET: "a".repeat(32),
      })
    );
  });

  it("fails at startup (non-zero exit) when required environment variables are missing", () => {
    const result = spawnSync(
      process.execPath,
      [new URL("../server.js", import.meta.url).pathname],
      {
        env: { PATH: process.env.PATH },
        encoding: "utf8",
      }
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /FRONTEND_ORIGIN/);
    assert.match(result.stderr, /AI_SERVICE_URL/);
    assert.match(result.stderr, /INTERNAL_API_SECRET/);
  });

  it("rate limits POST routes with 429 RATE_LIMITED while leaving GET /api/health open", async () => {
    const fakePython = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (req.url === "/internal/extract") {
        res.end(JSON.stringify({ items: [] }));
        return;
      }
      if (req.url === "/internal/reply-extract") {
        res.end(JSON.stringify({ updates: [] }));
        return;
      }
      res.end(JSON.stringify({ contradictions: [], questions: [] }));
    });
    await new Promise((r) => fakePython.listen(0, "127.0.0.1", r));

    const app = createApp({
      frontendOrigin: "http://localhost:5173",
      aiServiceUrl: `http://127.0.0.1:${fakePython.address().port}`,
      internalApiSecret: "s",
      trustProxy: 1,
      rateLimitWindowMs: 60000,
      rateLimitMax: 2,
    });
    assert.equal(app.get("trust proxy"), 1);

    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
      // Client IP 203.0.113.10: 2 allowed POSTs across POST routes, 3rd gets 429
      const headersA = {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      };

      const r1 = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: headersA,
        body: JSON.stringify({ text: "Build a website" }),
      });
      assert.equal(r1.status, 200);

      const r2 = await fetch(`${baseUrl}/api/reply-update`, {
        method: "POST",
        headers: headersA,
        body: JSON.stringify({
          original_text: "Build a website",
          current_brief: { items: [], contradictions: [] },
          reply_text: "Launch soon",
        }),
      });
      assert.equal(r2.status, 200);

      const r3 = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: headersA,
        body: JSON.stringify({ text: "Build another website" }),
      });
      assert.equal(r3.status, 429);
      const errBody = await r3.json();
      assert.equal(validateErrorResponse(errBody), true);
      assert.equal(errBody.error.code, "RATE_LIMITED");

      // Different forwarded IP is NOT blocked (proves trust proxy works)
      const otherIp = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.20",
        },
        body: JSON.stringify({ text: "Build a website" }),
      });
      assert.equal(otherIp.status, 200);

      // GET /api/health is NOT rate limited even for the blocked IP
      const health = await fetch(`${baseUrl}/api/health`, {
        headers: { "X-Forwarded-For": "203.0.113.10" },
      });
      assert.equal(health.status, 200);
      assert.equal(health.headers.get("x-content-type-options"), "nosniff");
      assert.equal(r1.headers.get("x-content-type-options"), "nosniff");
    } finally {
      await Promise.all([
        new Promise((r, j) => server.close((e) => (e ? j(e) : r()))),
        new Promise((r, j) => fakePython.close((e) => (e ? j(e) : r()))),
      ]);
    }
  });
});
