import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createApp } from "../src/app.js";
import {
  validateErrorResponse,
  validateReplyUpdateResponse,
} from "../src/config/validator.js";

const sampleReplyRequest = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/samples/reply-update-request.json",
      import.meta.url
    ),
    "utf8"
  )
);

async function withTestServers(pythonHandler, fn) {
  const pythonRequests = [];
  const fakePython = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const captured = {
      url: req.url,
      secret: req.headers["x-internal-secret"],
      raw,
      body: raw ? JSON.parse(raw) : null,
    };
    pythonRequests.push(captured);
    pythonHandler(req, res, captured);
  });
  await new Promise((r) => fakePython.listen(0, "127.0.0.1", r));

  const app = createApp({
    frontendOrigin: "http://localhost:5173",
    aiServiceUrl: `http://127.0.0.1:${fakePython.address().port}`,
    internalApiSecret: "reply-secret",
    aiTimeoutMs: 5000,
  });
  const apiServer = app.listen(0, "127.0.0.1");
  await new Promise((r) => apiServer.once("listening", r));
  const apiUrl = `http://127.0.0.1:${apiServer.address().port}`;

  try {
    await fn({ apiUrl, pythonRequests });
  } finally {
    await Promise.all([
      new Promise((r, j) => apiServer.close((e) => (e ? j(e) : r()))),
      new Promise((r, j) => fakePython.close((e) => (e ? j(e) : r()))),
    ]);
  }
}

describe("POST /api/reply-update", () => {
  it("verifies diffs, sets old_value, applies to copy, calls /internal/contradictions, and computes readiness", async () => {
    const requestClone = structuredClone(sampleReplyRequest);

    await withTestServers(
      (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/reply-extract") {
          res.end(
            JSON.stringify({
              updates: [
                {
                  item_id: null,
                  category: "constraint",
                  field: "Page structure",
                  new_value: "Multi-page",
                  new_status: "confirmed",
                  reply_quote: "Multi-page is fine",
                  resolves_contradiction_ids: ["contra_1", "contra_fake"],
                },
                {
                  item_id: "item_8",
                  category: "feature",
                  field: "Payment gateway",
                  new_value: "Razorpay",
                  new_status: "confirmed",
                  reply_quote: "use Razorpay",
                },
                {
                  item_id: "item_7",
                  category: "deadline",
                  field: "Delivery deadline",
                  new_value: "20 February 2027",
                  new_status: "confirmed",
                  reply_quote: "launch by 20 February 2027",
                },
                {
                  item_id: "item_9",
                  category: "content",
                  field: "Content and image owner",
                  new_value: "Client will share product photos; other content not stated",
                  new_status: "unclear",
                  reply_quote: "I will share product photos",
                },
              ],
            })
          );
          return;
        }
        if (req.url === "/internal/contradictions") {
          res.end(
            JSON.stringify({
              contradictions: [],
              questions: [
                {
                  text: "What is the budget and definition of done?",
                  impact: "high",
                  rationale: "Sets scope.",
                  item_ids: ["item_11"],
                  contradiction_index: null,
                },
              ],
            })
          );
          return;
        }
        res.writeHead(404);
        res.end();
      },
      async ({ apiUrl, pythonRequests }) => {
        const res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestClone),
        });

        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(
          validateReplyUpdateResponse(body),
          true,
          JSON.stringify(validateReplyUpdateResponse.errors)
        );

        assert.equal(pythonRequests.length, 2);
        assert.equal(pythonRequests[0].url, "/internal/reply-extract");
        assert.equal(pythonRequests[1].url, "/internal/contradictions");
        assert.equal(pythonRequests[0].secret, "reply-secret");
        assert.equal(pythonRequests[1].secret, "reply-secret");
        // /internal/reply-extract received existing contradictions for resolves_contradiction_ids
        assert.equal(pythonRequests[0].body.contradictions.length, 1);
        assert.equal(pythonRequests[0].body.contradictions[0].id, "contra_1");
        // /internal/contradictions received COPY (12 items) + masked_reply
        assert.equal(pythonRequests[1].body.items.length, 12);
        assert.equal(pythonRequests[1].body.masked_reply, sampleReplyRequest.reply_text);

        // resolves_contradiction_ids keeps only existing IDs
        assert.deepEqual(body.proposed_diffs[0].resolves_contradiction_ids, ["contra_1"]);
        assert.equal(body.proposed_diffs[0].user_decision, "pending");
        assert.equal(body.proposed_diffs[1].item_id, "item_8");
        assert.equal(body.proposed_diffs[1].verified_by_code, true);
        assert.equal(body.proposed_diffs[2].item_id, "item_7");
        assert.equal(body.proposed_diffs[3].new_status, "unclear");

        // Exact UTF-16 slice matches reply_text
        for (const diff of body.proposed_diffs) {
          assert.equal(
            sampleReplyRequest.reply_text.slice(diff.start_idx, diff.end_idx),
            diff.reply_quote
          );
        }

        assert.deepEqual(body.new_contradictions, []);
        assert.deepEqual(body.readiness_if_all_accepted, {
          readiness_confirmed: 7,
          readiness_total: 12,
          high_impact_blockers: 1,
        });
      }
    );
  });

  it("forces unverified reply_quote to unclear, clears unknown item_id, and sets old_value from current_brief", async () => {
    const reqPayload = {
      original_text: "Build a website",
      current_brief: {
        items: [
          {
            id: "item_1",
            category: "deadline",
            label: "Deadline",
            status: "confirmed",
            value: "1 March 2027",
            source_quote: "Build a website",
            note: null,
            start_idx: 0,
            end_idx: 15,
            verified_by_code: true,
            downgrade_reason: null,
            edited_by_user: false,
          },
        ],
        contradictions: [],
      },
      reply_text: "Actually let us aim for mid March",
    };

    await withTestServers(
      (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/reply-extract") {
          res.end(
            JSON.stringify({
              updates: [
                {
                  item_id: "item_1",
                  category: "deadline",
                  field: "Deadline",
                  new_value: "15 March 2027",
                  new_status: "confirmed",
                  reply_quote: "confirmed 15 March 2027", // NOT in reply_text
                },
                {
                  item_id: "item_999", // unknown -> null
                  category: "feature",
                  field: "Chat widget",
                  new_value: "Mid March chat",
                  new_status: "confirmed",
                  reply_quote: "mid March",
                },
              ],
            })
          );
          return;
        }
        res.end(JSON.stringify({ contradictions: [], questions: [] }));
      },
      async ({ apiUrl }) => {
        const res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqPayload),
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(validateReplyUpdateResponse(body), true);

        const [unverifiedDiff, unknownItemDiff] = body.proposed_diffs;
        assert.equal(unverifiedDiff.item_id, "item_1");
        assert.equal(unverifiedDiff.old_value, "1 March 2027");
        assert.equal(unverifiedDiff.new_status, "unclear");
        assert.equal(unverifiedDiff.verified_by_code, false);
        assert.equal(unverifiedDiff.start_idx, null);
        assert.equal(unverifiedDiff.end_idx, null);

        assert.equal(unknownItemDiff.item_id, null);
        assert.equal(unknownItemDiff.old_value, null);
        assert.equal(unknownItemDiff.verified_by_code, true);
        assert.equal(unknownItemDiff.new_status, "confirmed");
      }
    );
  });

  it("deduplicates existing quote pairs (incl. swapped & PII) and numbers new contradictions after highest existing ID", async () => {
    const email = "ops@example.org";
    const phone = "9876543210";
    const reqPayload = {
      original_text: `One-page site with separate blog, email ${email}`,
      current_brief: {
        items: [
          {
            id: "item_1",
            category: "responsibility",
            label: `Contact ${email}`,
            status: "confirmed",
            value: `Reach ${email}`,
            source_quote: `email ${email}`,
            note: null,
            start_idx: 33,
            end_idx: 39 + email.length,
            verified_by_code: true,
            downgrade_reason: null,
            edited_by_user: false,
          },
        ],
        contradictions: [
          {
            id: "contra_5",
            quote_a: "one-page site",
            source_a: "original",
            start_a: 0,
            end_a: 13,
            quote_b: `email ${email}`,
            source_b: "original",
            start_b: 33,
            end_b: 39 + email.length,
            explanation: "Existing conflict with PII.",
            verified_both_quotes: true,
            user_decision: "pending",
          },
        ],
      },
      reply_text: `Keep it no backend, call ${phone} for login`,
    };

    await withTestServers(
      (req, res, captured) => {
        // Zero raw PII may leave Node on EITHER internal endpoint
        assert.equal(captured.raw.includes(email), false);
        assert.equal(captured.raw.includes(phone), false);

        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/reply-extract") {
          res.end(JSON.stringify({ updates: [] }));
          return;
        }
        res.end(
          JSON.stringify({
            contradictions: [
              // index 0: repeats contra_5 with swapped sides -> NOT returned as new
              {
                quote_a: "email [EMAIL_1]",
                source_a: "original",
                quote_b: "One-page site",
                source_b: "original",
                explanation: "Duplicate of contra_5.",
              },
              // index 1: fails verification -> dropped
              {
                quote_a: "no backend",
                source_a: "reply",
                quote_b: "nonexistent phrase",
                source_b: "original",
                explanation: "Invalid.",
              },
              // index 2: genuinely new -> numbered contra_6 (after contra_5!)
              {
                quote_a: "no backend",
                source_a: "reply",
                quote_b: "separate blog",
                source_b: "original",
                explanation: "Blog needs backend.",
              },
            ],
            questions: [
              // Points to duplicate index 0 (existing contra_5) -> KEPT
              {
                text: "Resolve existing [EMAIL_1] conflict?",
                impact: "high",
                rationale: "Existing blocker.",
                item_ids: ["item_1"],
                contradiction_index: 0,
              },
              // Points to dropped index 1 -> DROPPED
              {
                text: "Dropped Q?",
                impact: "high",
                rationale: "Should be dropped.",
                item_ids: [],
                contradiction_index: 1,
              },
              // Points to new index 2 (contra_6) -> KEPT
              {
                text: "Should blog use backend?",
                impact: "high",
                rationale: "Affects [PHONE_1].",
                item_ids: ["item_1"],
                contradiction_index: 2,
              },
            ],
          })
        );
      },
      async ({ apiUrl }) => {
        const res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqPayload),
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(validateReplyUpdateResponse(body), true);

        // Only contra_6 is returned as new; contra_5 duplicate is NOT returned
        assert.equal(body.new_contradictions.length, 1);
        assert.equal(body.new_contradictions[0].id, "contra_6");
        assert.equal(body.new_contradictions[0].user_decision, "pending");
        assert.equal(body.new_contradictions[0].verified_both_quotes, true);
        assert.equal(body.new_contradictions[0].source_a, "reply");
        assert.equal(body.new_contradictions[0].source_b, "original");
        assert.equal(
          reqPayload.reply_text.slice(
            body.new_contradictions[0].start_a,
            body.new_contradictions[0].end_a
          ),
          "no backend"
        );
        assert.equal(
          reqPayload.original_text.slice(
            body.new_contradictions[0].start_b,
            body.new_contradictions[0].end_b
          ),
          "separate blog"
        );

        // 2 surviving high-impact questions (index 0 -> contra_5, index 2 -> contra_6)
        assert.equal(body.readiness_if_all_accepted.high_impact_blockers, 2);
      }
    );
  });

  it("validates both texts in order (INVALID_REQUEST -> EMPTY_INPUT -> INPUT_TOO_LONG -> schema)", async () => {
    await withTestServers(
      (_req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ updates: [] }));
      },
      async ({ apiUrl }) => {
        // Missing reply_text
        let res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "hi",
            current_brief: { items: [], contradictions: [] },
          }),
        });
        assert.equal(res.status, 400);
        let body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");

        // Blank reply_text
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "hi",
            current_brief: { items: [], contradictions: [] },
            reply_text: "   ",
          }),
        });
        assert.equal(res.status, 400);
        body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "EMPTY_INPUT");

        // Over-limit reply_text
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "hi",
            current_brief: { items: [], contradictions: [] },
            reply_text: "x".repeat(5001),
          }),
        });
        assert.equal(res.status, 413);
        body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INPUT_TOO_LONG");

        // Schema error (extra property)
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "hi",
            current_brief: { items: [], contradictions: [] },
            reply_text: "ok",
            extra: true,
          }),
        });
        assert.equal(res.status, 400);
        body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");
      }
    );
  });

  it("downgrades new_value with an ungrounded number to unclear and keeps grounded numbers confirmed", async () => {
    const reqPayload = {
      original_text: "Build a website",
      current_brief: {
        items: [
          {
            id: "item_1",
            category: "deadline",
            label: "Deadline",
            status: "missing",
            value: null,
            source_quote: null,
            note: null,
            start_idx: null,
            end_idx: null,
            verified_by_code: false,
            downgrade_reason: null,
            edited_by_user: false,
          },
          {
            id: "item_2",
            category: "deadline",
            label: "Beta deadline",
            status: "missing",
            value: null,
            source_quote: null,
            note: null,
            start_idx: null,
            end_idx: null,
            verified_by_code: false,
            downgrade_reason: null,
            edited_by_user: false,
          },
        ],
        contradictions: [],
      },
      reply_text: "We can launch by March, and beta launch by 20 February 2027",
    };

    await withTestServers(
      (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/reply-extract") {
          res.end(
            JSON.stringify({
              updates: [
                {
                  item_id: "item_1",
                  category: "deadline",
                  field: "Deadline",
                  new_value: "20 March 2027",
                  new_status: "confirmed",
                  reply_quote: "launch by March",
                },
                {
                  item_id: "item_2",
                  category: "deadline",
                  field: "Beta deadline",
                  new_value: "20 February 2027",
                  new_status: "confirmed",
                  reply_quote: "launch by 20 February 2027",
                },
              ],
            })
          );
          return;
        }
        res.end(JSON.stringify({ contradictions: [], questions: [] }));
      },
      async ({ apiUrl }) => {
        const res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqPayload),
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(validateReplyUpdateResponse(body), true);

        const [ungroundedDiff, groundedDiff] = body.proposed_diffs;
        assert.equal(ungroundedDiff.new_status, "unclear");
        assert.equal(ungroundedDiff.reply_quote, "launch by March");

        assert.equal(groundedDiff.new_status, "confirmed");
        assert.equal(groundedDiff.verified_by_code, true);
        assert.equal(groundedDiff.reply_quote, "launch by 20 February 2027");
        assert.equal(body.readiness_if_all_accepted.readiness_confirmed, 1);
      }
    );
  });

  it("rejects current_brief over 50 items, over 20 contradictions, or with any string over 1000 chars", async () => {
    const makeItem = (n, label = `Item ${n}`) => ({
      id: `item_${n}`,
      category: "other",
      label,
      status: "missing",
      value: null,
      source_quote: null,
      note: null,
      start_idx: null,
      end_idx: null,
      verified_by_code: false,
      downgrade_reason: null,
      edited_by_user: false,
    });

    const makeContra = (n) => ({
      id: `contra_${n}`,
      quote_a: "a",
      source_a: "original",
      start_a: 0,
      end_a: 1,
      quote_b: "b",
      source_b: "original",
      start_b: 2,
      end_b: 3,
      explanation: "conflict",
      verified_both_quotes: true,
      user_decision: "pending",
    });

    await withTestServers(
      (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/internal/reply-extract") {
          res.end(JSON.stringify({ updates: [] }));
          return;
        }
        res.end(JSON.stringify({ contradictions: [], questions: [] }));
      },
      async ({ apiUrl }) => {
        // 51 items -> INVALID_REQUEST
        let res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "a b",
            current_brief: {
              items: Array.from({ length: 51 }, (_, i) => makeItem(i + 1)),
              contradictions: [],
            },
            reply_text: "ok",
          }),
        });
        assert.equal(res.status, 400);
        let body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");

        // 21 contradictions -> INVALID_REQUEST
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "a b",
            current_brief: {
              items: [],
              contradictions: Array.from({ length: 21 }, (_, i) => makeContra(i + 1)),
            },
            reply_text: "ok",
          }),
        });
        assert.equal(res.status, 400);
        body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");

        // String of 1001 chars inside current_brief -> INVALID_REQUEST
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "a b",
            current_brief: {
              items: [makeItem(1, "x".repeat(1001))],
              contradictions: [],
            },
            reply_text: "ok",
          }),
        });
        assert.equal(res.status, 400);
        body = await res.json();
        assert.equal(validateErrorResponse(body), true);
        assert.equal(body.error.code, "INVALID_REQUEST");

        // Exact boundary: 50 items, 20 contradictions, 1000-char string -> 200
        res = await fetch(`${apiUrl}/api/reply-update`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            original_text: "a b",
            current_brief: {
              items: Array.from({ length: 50 }, (_, i) =>
                makeItem(i + 1, i === 0 ? "x".repeat(1000) : `Item ${i + 1}`)
              ),
              contradictions: Array.from({ length: 20 }, (_, i) => makeContra(i + 1)),
            },
            reply_text: "ok",
          }),
        });
        assert.equal(res.status, 200);
      }
    );
  });
});
