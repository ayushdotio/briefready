import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createApp } from "../src/app.js";
import {
  validateAnalyzeResponse,
  validateErrorResponse,
} from "../src/config/validator.js";

const ALLOWED_ORIGIN = "http://localhost:5173";
const DISALLOWED_ORIGIN = "https://evil.example";
const TEST_SECRET = "test-internal-secret";

const sampleAnalyzeRequest = JSON.parse(
  readFileSync(
    new URL("../../contracts/samples/analyze-request.json", import.meta.url),
    "utf8"
  )
);
const sampleInternalExtractResponse = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/samples/internal-extract-response.json",
      import.meta.url
    ),
    "utf8"
  )
);
const sampleAnalyzeResponse = JSON.parse(
  readFileSync(
    new URL("../../contracts/samples/analyze-response.json", import.meta.url),
    "utf8"
  )
);

function startFakePythonServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      resolve({
        server,
        url: `http://127.0.0.1:${server.address().port}`,
        close: () =>
          new Promise((res, rej) => server.close((err) => (err ? rej(err) : res()))),
      });
    });
  });
}

describe("BriefReady server API", () => {
  let fakePython;
  let server;
  let baseUrl;
  let pythonRequests;
  let pythonResponder;

  const emptyContradictionsResponse = { contradictions: [], questions: [] };

  before(async () => {
    pythonRequests = [];
    pythonResponder = (req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (req.url === "/internal/contradictions") {
        res.end(JSON.stringify(emptyContradictionsResponse));
        return;
      }
      res.end(JSON.stringify(sampleInternalExtractResponse));
    };

    fakePython = await startFakePythonServer(async (req, res) => {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
      }
      const captured = {
        method: req.method,
        url: req.url,
        secret: req.headers["x-internal-secret"],
        body: raw ? JSON.parse(raw) : null,
      };
      pythonRequests.push(captured);
      pythonResponder(req, res, captured);
    });

    const app = createApp({
      frontendOrigin: ALLOWED_ORIGIN,
      modelConfigured: true,
      version: "0.1.0",
      aiServiceUrl: fakePython.url,
      internalApiSecret: TEST_SECRET,
      aiTimeoutMs: 500,
    });

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await fakePython.close();
  });

  describe("GET /api/health", () => {
    it("returns status, model_configured, and version", async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.deepEqual(body, {
        status: "ok",
        model_configured: true,
        version: "0.1.0",
      });
    });

    it("probes /internal/health when modelConfigured is not explicitly overridden", async () => {
      const probePython = await startFakePythonServer((req, res) => {
        if (req.url === "/internal/health" && req.headers["x-internal-secret"] === TEST_SECRET) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "ok", model_configured: true }));
          return;
        }
        res.writeHead(404);
        res.end();
      });

      const probeApp = createApp({
        frontendOrigin: ALLOWED_ORIGIN,
        version: "0.1.0",
        aiServiceUrl: probePython.url,
        internalApiSecret: TEST_SECRET,
      });

      const probeServer = await new Promise((resolve) => {
        const s = probeApp.listen(0, "127.0.0.1", () => resolve(s));
      });

      try {
        const res = await fetch(`http://127.0.0.1:${probeServer.address().port}/api/health`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.deepEqual(body, {
          status: "ok",
          model_configured: true,
          version: "0.1.0",
        });
      } finally {
        await new Promise((r, j) => probeServer.close((e) => (e ? j(e) : r())));
        await probePython.close();
      }
    });
  });

  describe("POST /api/analyze (real pipeline with fake Python server)", () => {
    it("masks, calls /internal/extract and /internal/contradictions with secret, verifies, computes readiness, and matches AnalyzeResponse", async () => {
      pythonRequests = [];
      const proposedContradictionsResponse = {
        contradictions: [
          {
            quote_a: "one-page site",
            source_a: "original",
            quote_b: "separate blog",
            source_b: "original",
            explanation: "A one-page site may not allow for a separate blog.",
          },
        ],
        questions: sampleAnalyzeResponse.questions.map((q) => ({
          text: q.text,
          impact: q.impact,
          rationale: q.rationale,
          item_ids: q.item_ids,
          contradiction_index: q.contradiction_id === "contra_1" ? 0 : null,
        })),
      };

      pythonResponder = (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/contradictions") {
          res.end(JSON.stringify(proposedContradictionsResponse));
          return;
        }
        res.end(JSON.stringify(sampleInternalExtractResponse));
      };

      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });

      assert.equal(res.status, 200);
      assert.equal(pythonRequests.length, 2);
      assert.equal(pythonRequests[0].method, "POST");
      assert.equal(pythonRequests[0].url, "/internal/extract");
      assert.equal(pythonRequests[0].secret, TEST_SECRET);
      assert.deepEqual(pythonRequests[0].body, {
        masked_text: sampleAnalyzeRequest.text,
      });
      assert.equal(pythonRequests[1].method, "POST");
      assert.equal(pythonRequests[1].url, "/internal/contradictions");
      assert.equal(pythonRequests[1].secret, TEST_SECRET);
      assert.equal(pythonRequests[1].body.masked_text, sampleAnalyzeRequest.text);
      assert.equal(pythonRequests[1].body.items.length, 11);

      const body = await res.json();
      assert.equal(
        validateAnalyzeResponse(body),
        true,
        JSON.stringify(validateAnalyzeResponse.errors)
      );
      assert.deepEqual(body, sampleAnalyzeResponse);
    });

    it("sends only masked PII to both Python endpoints, avoids false number-guard downgrade on placeholders, and restores before responding", async () => {
      const rawEmail = "client@example.com";
      const rawPhone = "9876543210";
      const text = `Email ${rawEmail} or call ${rawPhone} for a separate blog`;

      pythonResponder = (req, res, captured) => {
        // Confirm raw PII never reaches Python on either call
        const rawSent = JSON.stringify(captured.body);
        assert.equal(rawSent.includes(rawEmail), false);
        assert.equal(rawSent.includes(rawPhone), false);
        assert.equal(captured.body.masked_text.includes("[EMAIL_1]"), true);
        assert.equal(captured.body.masked_text.includes("[PHONE_1]"), true);

        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/contradictions") {
          res.end(
            JSON.stringify({
              contradictions: [],
              questions: [
                {
                  text: "Confirm contact [EMAIL_1]?",
                  impact: "high",
                  rationale: "Needed for updates to [PHONE_1].",
                  item_ids: ["item_1", "item_missing"],
                  contradiction_index: null,
                },
              ],
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            items: [
              {
                category: "responsibility",
                label: "Contact [PHONE_1]",
                status: "confirmed",
                value: "Send updates to [EMAIL_1]",
                source_quote: "Email [EMAIL_1] or call [PHONE_1]",
                note: null,
              },
              {
                category: "feature",
                label: "Blog",
                status: "confirmed",
                value: null,
                source_quote: "separate blog",
                note: null,
              },
            ],
          })
        );
      };

      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(
        validateAnalyzeResponse(body),
        true,
        JSON.stringify(validateAnalyzeResponse.errors)
      );
      assert.equal(body.items[0].status, "confirmed");
      assert.equal(body.items[0].verified_by_code, true);
      assert.equal(body.items[0].label, `Contact ${rawPhone}`);
      assert.equal(body.items[0].value, `Send updates to ${rawEmail}`);
      assert.equal(
        text.slice(body.items[0].start_idx, body.items[0].end_idx),
        body.items[0].source_quote
      );
      assert.equal(body.items[1].value, "Blog");
      assert.equal(
        text.slice(body.items[1].start_idx, body.items[1].end_idx),
        "separate blog"
      );
      assert.equal(body.questions[0].text, `Confirm contact ${rawEmail}?`);
      assert.equal(body.questions[0].rationale, `Needed for updates to ${rawPhone}.`);
      assert.deepEqual(body.questions[0].item_ids, ["item_1"]);
      assert.equal(body.readiness_confirmed, 2);
      assert.equal(body.readiness_total, 2);
      assert.equal(body.high_impact_blockers, 1);
    });

    it("counts high_impact_blockers after dropping invalid contradiction questions", async () => {
      pythonResponder = (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/contradictions") {
          res.end(
            JSON.stringify({
              contradictions: [
                {
                  quote_a: "one-page site",
                  source_a: "original",
                  quote_b: "separate blog",
                  source_b: "original",
                  explanation: "Conflict 0 passes.",
                },
                {
                  quote_a: "one-page site",
                  source_a: "original",
                  quote_b: "nonexistent quote",
                  source_b: "original",
                  explanation: "Conflict 1 fails.",
                },
                {
                  quote_a: "separate blog",
                  source_a: "original",
                  quote_b: "customer login",
                  source_b: "original",
                  explanation: "Conflict 2 passes.",
                },
              ],
              questions: [
                {
                  text: "High Q for surviving index 2",
                  impact: "high",
                  rationale: "Survives as contra_2.",
                  item_ids: ["item_3"],
                  contradiction_index: 2,
                },
                {
                  text: "High Q for dropped index 1",
                  impact: "high",
                  rationale: "Must be dropped.",
                  item_ids: ["item_1"],
                  contradiction_index: 1,
                },
                {
                  text: "High Q for out-of-range index 7",
                  impact: "high",
                  rationale: "Must be dropped.",
                  item_ids: ["item_1"],
                  contradiction_index: 7,
                },
              ],
            })
          );
          return;
        }
        res.end(JSON.stringify(sampleInternalExtractResponse));
      };

      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(validateAnalyzeResponse(body), true);
      assert.deepEqual(
        body.contradictions.map((c) => c.id),
        ["contra_1", "contra_2"]
      );
      assert.equal(body.questions.length, 1);
      assert.equal(body.questions[0].id, "q_1");
      assert.equal(body.questions[0].contradiction_id, "contra_2");
      assert.equal(body.high_impact_blockers, 1);
    });

    it("accepts text with exactly 5000 characters", async () => {
      pythonResponder = (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(
            req.url === "/internal/contradictions"
              ? emptyContradictionsResponse
              : { items: [] }
          )
        );
      };

      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(5000) }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(validateAnalyzeResponse(body), true);
    });

    it("maps Python 502 AI_INVALID_OUTPUT and schema-invalid JSON to 502 AI_INVALID_OUTPUT", async () => {
      pythonResponder = (_req, res) => {
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: { code: "AI_INVALID_OUTPUT", message: "Bad LLM JSON" },
          })
        );
      };
      let res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });
      assert.equal(res.status, 502);
      let body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "AI_INVALID_OUTPUT");

      // Schema-invalid response (extra property on ProposedItem)
      pythonResponder = (_req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ items: [{ category: "other", extra: true }] }));
      };
      res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });
      assert.equal(res.status, 502);
      body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "AI_INVALID_OUTPUT");
    });

    it("maps Python 5xx and timeout to AI_UNAVAILABLE (503) and AI_TIMEOUT (504)", async () => {
      pythonResponder = (_req, res) => {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "boom" }));
      };
      let res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });
      assert.equal(res.status, 503);
      let body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "AI_UNAVAILABLE");

      // Timeout (> 500ms configured for test app)
      pythonResponder = (_req, res) => {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ items: [] }));
          }
        }, 700);
      };
      res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleAnalyzeRequest),
      });
      assert.equal(res.status, 504);
      body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "AI_TIMEOUT");
    });

    it("rejects non-object JSON body with INVALID_REQUEST (400)", async () => {
      for (const rawBody of ["[]", '"hello"', "null", "123"]) {
        const res = await fetch(`${baseUrl}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: rawBody,
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");
      }
    });

    it("rejects missing or non-string text with INVALID_REQUEST (400)", async () => {
      for (const payload of [{}, { text: 123 }, { text: null }, { text: ["hi"] }]) {
        const res = await fetch(`${baseUrl}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");
      }
    });

    it("rejects empty or whitespace-only text with EMPTY_INPUT (400)", async () => {
      for (const text of ["", "   ", "\n\t  "]) {
        const res = await fetch(`${baseUrl}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "EMPTY_INPUT");
      }
    });

    it("checks EMPTY_INPUT before AnalyzeRequest schema validation", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "   ", extra: true }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "EMPTY_INPUT");
    });

    it("rejects text longer than 5000 characters with INPUT_TOO_LONG (413)", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(5001) }),
      });
      assert.equal(res.status, 413);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "INPUT_TOO_LONG");
      assert.match(body.error.message, /5,000 characters/);
    });

    it("checks INPUT_TOO_LONG before AnalyzeRequest schema validation", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(5001), extra: true }),
      });
      assert.equal(res.status, 413);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "INPUT_TOO_LONG");
    });

    it("rejects extra properties via AnalyzeRequest schema with INVALID_REQUEST (400)", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Build a website", extra: "not-allowed" }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "INVALID_REQUEST");
    });

    it("returns 400 ErrorResponse on malformed JSON", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"text": "unterminated',
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "INVALID_REQUEST");
    });

    it("returns 413 ErrorResponse on body larger than 200kb", async () => {
      const oversizedPayload = JSON.stringify({
        text: "short",
        padding: "x".repeat(210 * 1024),
      });
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversizedPayload,
      });
      assert.equal(res.status, 413);
      const body = await res.json();
      assert.equal(validateErrorResponse(body), true);
      assert.equal(body.error.code, "INPUT_TOO_LONG");
      assert.match(body.error.message, /200kb/);
    });
  });

  describe("CORS", () => {
    it("allows requests from FRONTEND_ORIGIN", async () => {
      const res = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: ALLOWED_ORIGIN },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
      assert.equal(res.headers.get("vary"), "Origin");
    });

    it("does not allow requests from other origins", async () => {
      const res = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: DISALLOWED_ORIGIN },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("access-control-allow-origin"), null);
    });

    it("handles OPTIONS preflight for allowed origin with 204", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "OPTIONS",
        headers: {
          Origin: ALLOWED_ORIGIN,
          "Access-Control-Request-Method": "POST",
        },
      });
      assert.equal(res.status, 204);
      assert.equal(res.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
      assert.equal(res.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
    });

    it("rejects OPTIONS preflight for disallowed origin with 403", async () => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "OPTIONS",
        headers: {
          Origin: DISALLOWED_ORIGIN,
          "Access-Control-Request-Method": "POST",
        },
      });
      assert.equal(res.status, 403);
      assert.equal(res.headers.get("access-control-allow-origin"), null);
    });
  });
});
