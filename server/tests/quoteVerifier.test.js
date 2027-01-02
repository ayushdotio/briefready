import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPiiMasker } from "../src/services/piiMasker.js";
import {
  normalizeWithMap,
  verifyContradictions,
  verifyContradictionsAndQuestions,
  verifyItem,
  verifyItems,
  verifyQuote,
} from "../src/services/quoteVerifier.js";

describe("quoteVerifier", () => {
  it("normalizes case, double spaces, and curly quotes with accurate UTF-16 offsets", () => {
    const originalText = "Build a  “Modern”\twebsite  with   don’t-miss blog";
    const result = verifyQuote('build a "modern" website with don\'t-miss blog', {
      originalText,
    });

    assert.ok(result);
    assert.equal(result.source_quote, originalText);
    assert.equal(result.start_idx, 0);
    assert.equal(result.end_idx, originalText.length);
    assert.equal(
      originalText.slice(result.start_idx, result.end_idx),
      result.source_quote
    );
  });

  it("handles emoji surrogate pairs using UTF-16 offsets", () => {
    const originalText = "🚀🔥 Need a payment integration today!";
    const result = verifyQuote("payment integration", { originalText });

    assert.ok(result);
    assert.equal(result.source_quote, "payment integration");
    assert.equal(
      originalText.slice(result.start_idx, result.end_idx),
      "payment integration"
    );
    // "🚀🔥 " is 2 + 2 + 1 = 5 UTF-16 units; "Need a " is 7 -> start at 12
    assert.equal(result.start_idx, 12);
    assert.equal(result.end_idx, 31);
  });

  it("keeps exact offsets when lowercasing changes string length (Turkish İ)", () => {
    const originalText = "İstanbul launch for payment integration";
    const { normalized, starts, ends } = normalizeWithMap(originalText);
    assert.ok(normalized.length > originalText.length);
    assert.equal(starts.length, normalized.length);
    assert.equal(ends.length, normalized.length);

    const result = verifyQuote("payment integration", { originalText });
    assert.ok(result);
    assert.equal(
      originalText.slice(result.start_idx, result.end_idx),
      "payment integration"
    );
  });

  it("enforces word boundaries so 'app' does not match 'happy'", () => {
    assert.equal(
      verifyQuote("app", { originalText: "I am happy with this site" }),
      null
    );

    const matched = verifyQuote("app", {
      originalText: "I am happy to build an app soon",
    });
    assert.ok(matched);
    assert.equal(matched.source_quote, "app");
    assert.equal(matched.start_idx, 23);
    assert.equal(matched.end_idx, 26);
  });

  it("maps masked offsets back to original offsets with a phone number before the quote", () => {
    const originalText = "Call +91 98765 43210 for a separate blog please";
    const masker = createPiiMasker();
    const { maskedText, replacements } = masker.mask(originalText);

    const item = verifyItem(
      {
        category: "feature",
        label: "Blog",
        status: "confirmed",
        value: null, // confirmed with null value must take its label
        source_quote: "separate blog",
        note: null,
      },
      { id: "item_1", originalText, maskedText, replacements }
    );

    assert.equal(item.status, "confirmed");
    assert.equal(item.value, "Blog");
    assert.equal(item.verified_by_code, true);
    assert.equal(item.downgrade_reason, null);
    assert.equal(item.source_quote, "separate blog");
    assert.equal(
      originalText.slice(item.start_idx, item.end_idx),
      "separate blog"
    );
  });

  it("expands to the full original value when a match touches a placeholder", () => {
    const originalText = "Reach me at +91 98765 43210 anytime";
    const masker = createPiiMasker();
    const { maskedText, replacements } = masker.mask(originalText);

    const fullMatch = verifyQuote("at [PHONE_1] anytime", {
      originalText,
      maskedText,
      replacements,
    });
    assert.ok(fullMatch);
    assert.equal(fullMatch.source_quote, "at +91 98765 43210 anytime");
    assert.equal(
      originalText.slice(fullMatch.start_idx, fullMatch.end_idx),
      fullMatch.source_quote
    );

    const partialPlaceholder = verifyQuote("PHONE_1", {
      originalText,
      maskedText,
      replacements,
    });
    assert.ok(partialPlaceholder);
    assert.equal(partialPlaceholder.source_quote, "+91 98765 43210");
  });

  it("downgrades confirmed item with an altered quote", () => {
    const originalText = "Build an e-commerce website with blog";
    const item = verifyItem(
      {
        category: "feature",
        label: "Mobile app",
        status: "confirmed",
        value: "iOS and Android app",
        source_quote: "mobile app included",
        note: null,
      },
      { id: "item_1", originalText }
    );

    assert.equal(item.status, "unclear");
    assert.equal(item.value, null);
    assert.equal(item.start_idx, null);
    assert.equal(item.end_idx, null);
    assert.equal(item.verified_by_code, false);
    assert.equal(typeof item.downgrade_reason, "string");
    assert.ok(item.downgrade_reason.length > 0);
  });

  it("downgrades confirmed item with an empty or missing quote", () => {
    const originalText = "Build a website quickly";
    for (const quote of ["", "   ", null]) {
      const item = verifyItem(
        {
          category: "deadline",
          label: "Deadline",
          status: "confirmed",
          value: "Next Friday",
          source_quote: quote,
          note: null,
        },
        { id: "item_1", originalText }
      );

      assert.equal(item.status, "unclear");
      assert.equal(item.value, null);
      assert.equal(item.start_idx, null);
      assert.equal(item.end_idx, null);
      assert.equal(item.verified_by_code, false);
      assert.ok(item.downgrade_reason);
    }
  });

  it("downgrades confirmed item if label or value contains a number not in the quote", () => {
    const originalText = "Need several pages and a budget around Rs 50,000";

    const ungroundedLabel = verifyItem(
      {
        category: "deliverable",
        label: "5 pages website",
        status: "confirmed",
        value: "5 pages",
        source_quote: "several pages",
        note: null,
      },
      { id: "item_1", originalText }
    );
    assert.equal(ungroundedLabel.status, "unclear");
    assert.equal(ungroundedLabel.value, null);
    assert.equal(ungroundedLabel.start_idx, null);
    assert.equal(ungroundedLabel.end_idx, null);
    assert.equal(ungroundedLabel.verified_by_code, false);
    assert.match(ungroundedLabel.downgrade_reason, /5/);

    const groundedCommaNumber = verifyItem(
      {
        category: "constraint",
        label: "Budget",
        status: "confirmed",
        value: "Rs 50000",
        source_quote: "budget around Rs 50,000",
        note: null,
      },
      { id: "item_2", originalText }
    );
    assert.equal(groundedCommaNumber.status, "confirmed");
    assert.equal(groundedCommaNumber.verified_by_code, true);
  });

  it("sets value, source_quote, and offsets to null for missing items", () => {
    const item = verifyItem(
      {
        category: "deadline",
        label: "Launch date",
        status: "missing",
        value: "invented",
        source_quote: "invented",
        note: null,
      },
      { id: "item_1", originalText: "Build a website" }
    );

    assert.equal(item.status, "missing");
    assert.equal(item.value, null);
    assert.equal(item.source_quote, null);
    assert.equal(item.start_idx, null);
    assert.equal(item.end_idx, null);
    assert.equal(item.verified_by_code, false);
    assert.equal(item.downgrade_reason, null);
  });

  it("drops contradictions when either quote fails verification", () => {
    const originalText = "Keep it a one-page site with a separate blog";
    const contradictions = verifyContradictions(
      [
        {
          quote_a: "one-page site",
          source_a: "original",
          quote_b: "separate blog",
          source_b: "original",
          explanation: "One-page conflicts with separate blog.",
        },
        {
          quote_a: "one-page site",
          source_a: "original",
          quote_b: "mobile app",
          source_b: "original",
          explanation: "Invented conflict.",
        },
      ],
      { original: { originalText } }
    );

    assert.equal(contradictions.length, 1);
    assert.equal(contradictions[0].id, "contra_1");
    assert.equal(contradictions[0].verified_both_quotes, true);
    assert.equal(contradictions[0].user_decision, "pending");
  });

  it("assigns sequential item ids via verifyItems", () => {
    const items = verifyItems(
      [
        {
          category: "deliverable",
          label: "Website",
          status: "confirmed",
          value: "Website",
          source_quote: "website",
          note: null,
        },
        {
          category: "deadline",
          label: "Deadline",
          status: "missing",
          value: null,
          source_quote: null,
          note: null,
        },
      ],
      { originalText: "Build a website" }
    );

    assert.deepEqual(
      items.map((i) => i.id),
      ["item_1", "item_2"]
    );
  });

  it("maps original 0-based contradiction indexes to surviving IDs and drops invalid questions", () => {
    const originalText =
      "Build a one-page site with a separate blog and customer login, no backend, launch ASAP.";

    const proposedContradictions = [
      // index 0 -> PASSES -> contra_1
      {
        quote_a: "one-page site",
        source_a: "original",
        quote_b: "separate blog",
        source_b: "original",
        explanation: "One-page conflicts with separate blog.",
      },
      // index 1 -> FAILS (quote_b missing) -> DROPPED
      {
        quote_a: "one-page site",
        source_a: "original",
        quote_b: "mobile app only",
        source_b: "original",
        explanation: "Unverified conflict.",
      },
      // index 2 -> PASSES -> contra_2
      {
        quote_a: "no backend",
        source_a: "original",
        quote_b: "customer login",
        source_b: "original",
        explanation: "Login requires a backend.",
      },
    ];

    const proposedQuestions = [
      // index 2 -> maps to contra_2 (NOT recalculated!)
      {
        text: "Should customer login use a backend?",
        impact: "high",
        rationale: "Affects architecture.",
        item_ids: ["item_2", "item_999"],
        contradiction_index: 2,
      },
      // index 1 -> dropped contradiction -> DROPPED
      {
        text: "Should this be a mobile app?",
        impact: "high",
        rationale: "Dropped conflict.",
        item_ids: ["item_1"],
        contradiction_index: 1,
      },
      // index 7 -> out of range -> DROPPED
      {
        text: "Out of range question?",
        impact: "high",
        rationale: "Out of range.",
        item_ids: ["item_1"],
        contradiction_index: 7,
      },
      // null index -> KEPT with contradiction_id: null
      {
        text: "What date do you mean by ASAP?",
        impact: "medium",
        rationale: "Sets schedule.",
        item_ids: ["item_3", "unknown_item"],
        contradiction_index: null,
      },
    ];

    const { contradictions, questions, indexToContradictionId } =
      verifyContradictionsAndQuestions({
        proposedContradictions,
        proposedQuestions,
        sources: { original: { originalText } },
        validItemIds: new Set(["item_1", "item_2", "item_3"]),
      });

    assert.equal(contradictions.length, 2);
    assert.deepEqual(
      contradictions.map((c) => c.id),
      ["contra_1", "contra_2"]
    );
    assert.equal(contradictions[0].user_decision, "pending");
    assert.equal(contradictions[1].user_decision, "pending");
    assert.equal(contradictions[0].verified_both_quotes, true);
    assert.equal(contradictions[1].verified_both_quotes, true);

    assert.equal(indexToContradictionId.get(0), "contra_1");
    assert.equal(indexToContradictionId.has(1), false);
    assert.equal(indexToContradictionId.get(2), "contra_2");

    assert.equal(questions.length, 2);
    assert.deepEqual(questions[0], {
      id: "q_1",
      text: "Should customer login use a backend?",
      impact: "high",
      rationale: "Affects architecture.",
      item_ids: ["item_2"],
      contradiction_id: "contra_2",
    });
    assert.deepEqual(questions[1], {
      id: "q_2",
      text: "What date do you mean by ASAP?",
      impact: "medium",
      rationale: "Sets schedule.",
      item_ids: ["item_3"],
      contradiction_id: null,
    });
    assert.equal("contradiction_index" in questions[0], false);
    assert.equal("contradiction_index" in questions[1], false);
  });

  it("documents known limit: 'need a blog' still matches inside 'I do not need a blog'", () => {
    const originalText = "I do not need a blog";
    const result = verifyQuote("need a blog", { originalText });

    assert.ok(result);
    assert.equal(result.source_quote, "need a blog");
    assert.equal(result.start_idx, 9);
    assert.equal(result.end_idx, 20);
  });
});
