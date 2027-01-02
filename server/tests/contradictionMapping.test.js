import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createApp } from "../src/app.js";
import { validateAnalyzeResponse } from "../src/config/validator.js";

const analyzeRequest = JSON.parse(
  readFileSync(
    new URL("../../contracts/samples/analyze-request.json", import.meta.url),
    "utf8"
  )
);
const internalExtractResponse = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/samples/internal-extract-response.json",
      import.meta.url
    ),
    "utf8"
  )
);

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("POST /api/analyze contradiction mapping", () => {
  it("keeps surviving contradictions in order, remaps question indexes, drops invalid ones, and counts high_impact_blockers", async () => {
    const fakeAiServer = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (req.url === "/internal/extract") {
        res.end(JSON.stringify(internalExtractResponse));
        return;
      }
      if (req.url === "/internal/contradictions") {
        res.end(
          JSON.stringify({
            contradictions: [
              {
                quote_a: "one-page site",
                source_a: "original",
                quote_b: "separate blog",
                source_b: "original",
                explanation: "A",
              },
              {
                quote_a: "one-page site",
                source_a: "original",
                quote_b: "no login needed",
                source_b: "original",
                explanation: "B",
              },
              {
                quote_a: "one-page site",
                source_a: "original",
                quote_b: "customer login",
                source_b: "original",
                explanation: "C",
              },
            ],
            questions: [
              {
                text: "Q-A",
                impact: "high",
                rationale: "r",
                item_ids: [],
                contradiction_index: 0,
              },
              {
                text: "Q-B",
                impact: "high",
                rationale: "r",
                item_ids: [],
                contradiction_index: 1,
              },
              {
                text: "Q-C",
                impact: "high",
                rationale: "r",
                item_ids: [],
                contradiction_index: 2,
              },
              {
                text: "Q-D",
                impact: "high",
                rationale: "r",
                item_ids: [],
                contradiction_index: 7,
              },
              {
                text: "Q-E",
                impact: "low",
                rationale: "r",
                item_ids: [],
                contradiction_index: null,
              },
            ],
          })
        );
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
    });

    await new Promise((resolve) => fakeAiServer.listen(0, "127.0.0.1", resolve));
    const fakeAiUrl = `http://127.0.0.1:${fakeAiServer.address().port}`;

    const app = createApp({
      frontendOrigin: "http://localhost:5173",
      aiServiceUrl: fakeAiUrl,
      internalApiSecret: "test-secret",
      aiTimeoutMs: 5000,
    });
    const apiServer = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => apiServer.once("listening", resolve));
    const apiUrl = `http://127.0.0.1:${apiServer.address().port}`;

    try {
      const res = await fetch(`${apiUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(analyzeRequest),
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(
        validateAnalyzeResponse(body),
        true,
        JSON.stringify(validateAnalyzeResponse.errors)
      );

      assert.deepEqual(
        body.contradictions.map((c) => ({ id: c.id, explanation: c.explanation })),
        [
          { id: "contra_1", explanation: "A" },
          { id: "contra_2", explanation: "C" },
        ]
      );

      assert.deepEqual(
        body.questions.map((q) => ({
          id: q.id,
          text: q.text,
          contradiction_id: q.contradiction_id,
        })),
        [
          { id: "q_1", text: "Q-A", contradiction_id: "contra_1" },
          { id: "q_2", text: "Q-C", contradiction_id: "contra_2" },
          { id: "q_3", text: "Q-E", contradiction_id: null },
        ]
      );

      for (const q of body.questions) {
        assert.equal("contradiction_index" in q, false);
      }

      assert.equal(body.high_impact_blockers, 2);
    } finally {
      await Promise.all([closeServer(apiServer), closeServer(fakeAiServer)]);
    }
  });
});
