import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createAiClient } from "../src/services/aiClient.js";
import { AppError } from "../src/middleware/errors.js";

const sampleExtract = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/samples/internal-extract-response.json",
      import.meta.url
    ),
    "utf8"
  )
);

async function withFakeServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(url);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

describe("aiClient", () => {
  it("sends X-Internal-Secret and returns validated internal extract response", async () => {
    let seenSecret;
    let seenBody;

    await withFakeServer(
      async (req, res) => {
        seenSecret = req.headers["x-internal-secret"];
        let raw = "";
        for await (const chunk of req) raw += chunk;
        seenBody = JSON.parse(raw);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(sampleExtract));
      },
      async (url) => {
        const client = createAiClient({
          baseUrl: url,
          secret: "my-secret",
          timeoutMs: 2000,
        });
        const result = await client.extract("Build an e-commerce website");
        assert.equal(seenSecret, "my-secret");
        assert.deepEqual(seenBody, { masked_text: "Build an e-commerce website" });
        assert.deepEqual(result, sampleExtract);
      }
    );
  });

  it("maps timeout to AI_TIMEOUT (504)", async () => {
    await withFakeServer(
      (_req, res) => {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(sampleExtract));
          }
        }, 300);
      },
      async (url) => {
        const client = createAiClient({
          baseUrl: url,
          secret: "s",
          timeoutMs: 50,
        });
        await assert.rejects(
          () => client.extract("hi"),
          (err) =>
            err instanceof AppError &&
            err.status === 504 &&
            err.code === "AI_TIMEOUT"
        );
      }
    );
  });

  it("maps connection error to AI_UNAVAILABLE (503)", async () => {
    const server = http.createServer();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const deadPort = server.address().port;
    await new Promise((resolve) => server.close(resolve));

    const client = createAiClient({
      baseUrl: `http://127.0.0.1:${deadPort}`,
      secret: "s",
      timeoutMs: 1000,
    });
    await assert.rejects(
      () => client.extract("hi"),
      (err) =>
        err instanceof AppError &&
        err.status === 503 &&
        err.code === "AI_UNAVAILABLE"
    );
  });

  it("maps 5xx (non-502) to AI_UNAVAILABLE (503)", async () => {
    for (const status of [500, 503, 504]) {
      await withFakeServer(
        (_req, res) => {
          res.writeHead(status, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "server error" }));
        },
        async (url) => {
          const client = createAiClient({ baseUrl: url, secret: "s" });
          await assert.rejects(
            () => client.extract("hi"),
            (err) =>
              err instanceof AppError &&
              err.status === 503 &&
              err.code === "AI_UNAVAILABLE"
          );
        }
      );
    }
  });

  it("maps 502, invalid JSON, and schema mismatch to AI_INVALID_OUTPUT (502)", async () => {
    const cases = [
      { status: 502, body: JSON.stringify({ error: { code: "AI_INVALID_OUTPUT" } }) },
      { status: 200, body: "not-json" },
      { status: 200, body: JSON.stringify({ wrong: [] }) },
    ];

    for (const c of cases) {
      await withFakeServer(
        (_req, res) => {
          res.writeHead(c.status, { "Content-Type": "application/json" });
          res.end(c.body);
        },
        async (url) => {
          const client = createAiClient({ baseUrl: url, secret: "s" });
          await assert.rejects(
            () => client.extract("hi"),
            (err) =>
              err instanceof AppError &&
              err.status === 502 &&
              err.code === "AI_INVALID_OUTPUT"
          );
        }
      );
    }
  });

  it("calls /internal/contradictions and enforces ProposedQuestion schema", async () => {
    const validResponse = {
      contradictions: [
        {
          quote_a: "one-page site",
          source_a: "original",
          quote_b: "separate blog",
          source_b: "original",
          explanation: "Conflict",
        },
      ],
      questions: [
        {
          text: "Single or multi-page?",
          impact: "high",
          rationale: "Architecture",
          item_ids: ["item_1"],
          contradiction_index: 0,
        },
      ],
    };

    await withFakeServer(
      async (req, res) => {
        assert.equal(req.url, "/internal/contradictions");
        assert.equal(req.headers["x-internal-secret"], "my-secret");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(validResponse));
      },
      async (url) => {
        const client = createAiClient({ baseUrl: url, secret: "my-secret" });
        const result = await client.contradictions({
          masked_text: "one-page site with separate blog",
          items: [],
        });
        assert.deepEqual(result, validResponse);
      }
    );

    // Reject public Question shape (id / contradiction_id instead of contradiction_index)
    await withFakeServer(
      (_req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            contradictions: [],
            questions: [
              {
                id: "q_1",
                text: "Single or multi-page?",
                impact: "high",
                rationale: "Architecture",
                item_ids: ["item_1"],
                contradiction_id: "contra_1",
              },
            ],
          })
        );
      },
      async (url) => {
        const client = createAiClient({ baseUrl: url, secret: "my-secret" });
        await assert.rejects(
          () => client.contradictions({ masked_text: "hi", items: [] }),
          (err) =>
            err instanceof AppError &&
            err.status === 502 &&
            err.code === "AI_INVALID_OUTPUT"
        );
      }
    );
  });

  it("checks /internal/health with secret and degrades gracefully on error", async () => {
    await withFakeServer(
      (req, res) => {
        assert.equal(req.method, "GET");
        assert.equal(req.url, "/internal/health");
        assert.equal(req.headers["x-internal-secret"], "my-secret");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", model_configured: true }));
      },
      async (url) => {
        const client = createAiClient({ baseUrl: url, secret: "my-secret" });
        const result = await client.health();
        assert.deepEqual(result, { reachable: true, model_configured: true });
      }
    );

    await withFakeServer(
      (_req, res) => {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { code: "INVALID_REQUEST" } }));
      },
      async (url) => {
        const client = createAiClient({ baseUrl: url, secret: "wrong" });
        const result = await client.health();
        assert.deepEqual(result, { reachable: false, model_configured: false });
      }
    );
  });

  it("forwards optional contradictions to /internal/reply-extract", async () => {
    let seenBody;
    await withFakeServer(
      async (req, res) => {
        assert.equal(req.url, "/internal/reply-extract");
        let raw = "";
        for await (const chunk of req) raw += chunk;
        seenBody = JSON.parse(raw);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ updates: [] }));
      },
      async (url) => {
        const client = createAiClient({ baseUrl: url, secret: "s" });
        await client.replyExtract({
          masked_reply: "Multi-page is fine",
          items: [],
          contradictions: [{ id: "contra_1" }],
        });
        assert.deepEqual(seenBody, {
          masked_reply: "Multi-page is fine",
          items: [],
          contradictions: [{ id: "contra_1" }],
        });
      }
    );
  });
});
