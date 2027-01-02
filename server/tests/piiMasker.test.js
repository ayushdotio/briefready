import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPiiMasker } from "../src/services/piiMasker.js";

describe("piiMasker", () => {
  it("masks URLs, emails, and trims trailing punctuation", () => {
    const masker = createPiiMasker();
    const input =
      "Visit https://example.com/shop?ref=1, www.demo.in/about. Email alice.smith+work@example.co.in!";

    const { maskedText, replacements } = masker.mask(input);

    assert.equal(
      maskedText,
      "Visit [URL_1], [URL_2]. Email [EMAIL_1]!"
    );
    assert.equal(replacements.length, 3);

    for (const r of replacements) {
      assert.equal(input.slice(r.originalStart, r.originalEnd), r.original);
      assert.equal(maskedText.slice(r.maskedStart, r.maskedEnd), r.placeholder);
    }
  });

  it("masks Indian 10-digit numbers with optional +91, spaces or hyphens", () => {
    const masker = createPiiMasker();
    const cases = [
      "9876543210",
      "98765 43210",
      "98765-43210",
      "+91 98765 43210",
      "+91-98765-43210",
      "+919876543210",
    ];

    for (const phone of cases) {
      const m = createPiiMasker();
      const input = `Call me at ${phone}.`;
      const { maskedText, replacements } = m.mask(input);
      assert.equal(maskedText, "Call me at [PHONE_1].", `failed for ${phone}`);
      assert.equal(replacements.length, 1);
      assert.equal(replacements[0].type, "PHONE");
      assert.equal(replacements[0].original, phone);
      assert.equal(
        input.slice(replacements[0].originalStart, replacements[0].originalEnd),
        phone
      );
      assert.equal(
        maskedText.slice(replacements[0].maskedStart, replacements[0].maskedEnd),
        "[PHONE_1]"
      );
    }

    assert.equal(masker.getReplacements().length, 0);
  });

  it("masks international phone numbers starting with +", () => {
    const masker = createPiiMasker();
    const input =
      "US: +1 415 555 2671, UK: +44 20 7946 0958, UAE: +971-50-123-4567";
    const { maskedText, replacements } = masker.mask(input);

    assert.equal(
      maskedText,
      "US: [PHONE_1], UK: [PHONE_2], UAE: [PHONE_3]"
    );
    assert.deepEqual(
      replacements.map((r) => r.original),
      ["+1 415 555 2671", "+44 20 7946 0958", "+971-50-123-4567"]
    );
  });

  it("does NOT mask dates, prices, versions, or non-phone numbers", () => {
    const masker = createPiiMasker();
    const input =
      "Launch on 20-02-2027 (20 February 2027). Budget Rs 50,000 for version 1.2.3. Ref ID 12345678901.";
    const { maskedText, replacements } = masker.mask(input);

    assert.equal(maskedText, input);
    assert.deepEqual(replacements, []);
  });

  it("continues numbering across multiple strings on the same instance", () => {
    const masker = createPiiMasker();

    const first = masker.mask("Email first@example.com or visit https://one.example");
    const second = masker.mask("Reply from second@example.com and https://two.example");

    assert.equal(first.maskedText, "Email [EMAIL_1] or visit [URL_1]");
    assert.equal(second.maskedText, "Reply from [EMAIL_2] and [URL_2]");
    assert.equal(masker.getReplacements().length, 4);
  });

  it("reuses the same placeholder for identical values across strings", () => {
    const masker = createPiiMasker();
    const first = masker.mask("Contact sam@example.com");
    const second = masker.mask("Also cc sam@example.com and lee@example.com");

    assert.equal(first.maskedText, "Contact [EMAIL_1]");
    assert.equal(second.maskedText, "Also cc [EMAIL_1] and [EMAIL_2]");
    assert.equal(second.replacements.length, 2);
  });

  it("does not collide with placeholder-like text typed by the user", () => {
    const masker = createPiiMasker();
    const input = "Use literal [EMAIL_1] and [PHONE_1]; real: real@example.com and 9876543210";
    const { maskedText, replacements } = masker.mask(input);

    assert.equal(
      maskedText,
      "Use literal [EMAIL_1] and [PHONE_1]; real: [EMAIL_2] and [PHONE_2]"
    );
    assert.deepEqual(
      replacements.map((r) => r.placeholder),
      ["[EMAIL_2]", "[PHONE_2]"]
    );

    // Restoring must preserve the user's literal [EMAIL_1] and [PHONE_1]
    assert.equal(masker.restore(maskedText), input);
  });

  it("avoids collision across sequential calls when user typed [EMAIL_1] first", () => {
    const masker = createPiiMasker();
    const first = masker.mask("Example format is [EMAIL_1]");
    const second = masker.mask("Real email is user@example.com");

    assert.equal(first.maskedText, "Example format is [EMAIL_1]");
    assert.equal(second.maskedText, "Real email is [EMAIL_2]");
    assert.equal(masker.restore("Example format is [EMAIL_1]"), "Example format is [EMAIL_1]");
    assert.equal(masker.restore("Real email is [EMAIL_2]"), "Real email is user@example.com");
  });

  it("supports reserve() across multiple strings when literal [EMAIL_1] appears in a later string", () => {
    const masker = createPiiMasker();
    const original = "Email user@example.com";
    const reply = "Please keep the literal token [EMAIL_1]";

    masker.reserve(original);
    masker.reserve(reply);

    const maskedOriginal = masker.mask(original);
    const maskedReply = masker.mask(reply);

    assert.equal(maskedOriginal.maskedText, "Email [EMAIL_2]");
    assert.equal(maskedReply.maskedText, "Please keep the literal token [EMAIL_1]");
    assert.equal(masker.restore(maskedReply.maskedText), reply);
  });

  it("restore(anyObject) replaces placeholders recursively without mutating input", () => {
    const masker = createPiiMasker();
    masker.mask("Call +91 98765 43210, email dev@site.in, see https://site.in");

    const inputObj = {
      label: "Contact [EMAIL_1]",
      nested: {
        quote: "Call [PHONE_1] or check [URL_1]",
        count: 3,
        empty: null,
        flag: true,
      },
      list: ["[EMAIL_1]", "unchanged [EMAIL_99]", { url: "[URL_1]" }],
    };

    const restored = masker.restore(inputObj);

    assert.deepEqual(restored, {
      label: "Contact dev@site.in",
      nested: {
        quote: "Call +91 98765 43210 or check https://site.in",
        count: 3,
        empty: null,
        flag: true,
      },
      list: ["dev@site.in", "unchanged [EMAIL_99]", { url: "https://site.in" }],
    });

    // Original object must remain untouched
    assert.equal(inputObj.label, "Contact [EMAIL_1]");
    assert.equal(inputObj.list[0], "[EMAIL_1]");
  });

  it("does not double-restore if an original URL contains a placeholder string", () => {
    const masker = createPiiMasker();
    const input = "See https://example.com/?tag=[EMAIL_1] and email me@example.com";
    const { maskedText } = masker.mask(input);

    assert.equal(maskedText, "See [URL_1] and email [EMAIL_2]");
    assert.equal(masker.restore(maskedText), input);
  });

  it("tracks exact UTF-16 offsets when text contains emoji", () => {
    const masker = createPiiMasker();
    const input = "🚀 Launch info: test@example.com and 98765-43210";
    const { maskedText, replacements } = masker.mask(input);

    assert.equal(maskedText, "🚀 Launch info: [EMAIL_1] and [PHONE_1]");
    for (const r of replacements) {
      assert.equal(input.slice(r.originalStart, r.originalEnd), r.original);
      assert.equal(maskedText.slice(r.maskedStart, r.maskedEnd), r.placeholder);
    }
  });

  it("does not partially mask digits inside an email or URL", () => {
    const masker = createPiiMasker();
    const input = "Email 9876543210@example.com and open https://example.com/9876543210";
    const { maskedText, replacements } = masker.mask(input);

    assert.equal(maskedText, "Email [EMAIL_1] and open [URL_1]");
    assert.deepEqual(
      replacements.map((r) => r.type),
      ["EMAIL", "URL"]
    );
  });
});
