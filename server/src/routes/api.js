import express from "express";
import {
  validateAnalyzeRequest,
  validateAnalyzeResponse,
  validateReplyUpdateRequest,
  validateReplyUpdateResponse,
} from "../config/validator.js";
import { AppError } from "../middleware/errors.js";
import { createPostRateLimiter } from "../middleware/rateLimit.js";
import { createAiClient } from "../services/aiClient.js";
import { createPiiMasker } from "../services/piiMasker.js";
import {
  verifyContradictionsAndQuestions,
  verifyItems,
} from "../services/quoteVerifier.js";
import {
  buildProposedDiffsAndCopy,
  computeReadiness,
  maskStringsDeep,
  reserveStringsDeep,
  validateCurrentBriefBounds,
} from "../services/replyDiffEngine.js";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function createApiRouter(config) {
  const router = express.Router();
  const postRateLimiter = createPostRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
  });
  const aiClient = createAiClient({
    baseUrl: config.aiServiceUrl,
    secret: config.internalApiSecret,
    timeoutMs: config.aiTimeoutMs,
  });

  // GET /api/health
  // Probes the internal Python AI service unless modelConfigured was explicitly
  // overridden (e.g., in unit tests), keeping the exact 3-field public contract.
  router.get("/health", async (_req, res) => {
    let modelConfigured = config.modelConfigured;
    if (!config.modelConfiguredExplicit) {
      const aiHealth = await aiClient.health();
      modelConfigured = aiHealth.reachable
        ? aiHealth.model_configured
        : false;
    }

    res.status(200).json({
      status: "ok",
      model_configured: modelConfigured,
      version: config.version,
    });
  });

  // POST /api/analyze
  // Order: validate -> mask -> /internal/extract -> assign IDs & verify ->
  //        keep masked copy for later AI calls -> compute readiness ->
  //        restore placeholders just before responding -> validate AnalyzeResponse.
  router.post("/analyze", postRateLimiter, async (req, res, next) => {
    try {
      const body = req.body;

      // 1. Body is an object with a string `text`
      if (!isPlainObject(body) || typeof body.text !== "string") {
        throw new AppError(
          400,
          "INVALID_REQUEST",
          "Request body must be a JSON object with a string 'text' field."
        );
      }

      // 2. Trimmed text is not empty
      if (body.text.trim().length === 0) {
        throw new AppError(
          400,
          "EMPTY_INPUT",
          "Request text cannot be empty or whitespace only."
        );
      }

      // 3. text.length is at most maxInputChars (5000)
      if (body.text.length > config.maxInputChars) {
        throw new AppError(
          413,
          "INPUT_TOO_LONG",
          `Request must be ${config.maxInputChars.toLocaleString("en-US")} characters or fewer.`
        );
      }

      // 4. AnalyzeRequest JSON Schema validation (Ajv 2020-12)
      if (!validateAnalyzeRequest(body)) {
        const firstIssue = validateAnalyzeRequest.errors?.[0];
        const detail = firstIssue
          ? ` ${firstIssue.instancePath || "body"} ${firstIssue.message || "is invalid"}.`
          : "";
        throw new AppError(
          400,
          "INVALID_REQUEST",
          `Request body does not match AnalyzeRequest schema.${detail}`
        );
      }

      // 5. Mask PII (ephemeral per-request instance)
      const masker = createPiiMasker();
      const { maskedText, replacements } = masker.mask(body.text);

      // 6. Propose items via internal Python AI service (masked text only)
      const { items: proposedItems } = await aiClient.extract(maskedText);

      // 7. Assign IDs, verify quotes against masked text, map offsets to original,
      //    and set edited_by_user: false. Keep masked copies for later AI calls.
      const verifiedItems = verifyItems(proposedItems, {
        originalText: body.text,
        maskedText,
        replacements,
      });

      const maskedItemsForLaterAi = proposedItems.map((proposed, idx) => ({
        ...verifiedItems[idx],
        label: proposed.label,
        value:
          verifiedItems[idx].value === null
            ? null
            : (proposed.value ?? proposed.label),
        source_quote: proposed.source_quote,
        note: proposed.note,
      }));
      void maskedItemsForLaterAi; // Ready to pass to /internal/contradictions next

      // 8. Call /internal/contradictions with masked text and masked items only
      const {
        contradictions: proposedContradictions,
        questions: proposedQuestions,
      } = await aiClient.contradictions({
        masked_text: maskedText,
        items: maskedItemsForLaterAi,
      });

      // 9. Verify both quotes on each contradiction, map original 0-based
      //    contradiction_index -> contradiction_id, drop invalid questions,
      //    assign contra_N / q_N IDs, and strip unknown item_ids.
      const validItemIds = new Set(verifiedItems.map((item) => item.id));
      const { contradictions, questions } = verifyContradictionsAndQuestions({
        proposedContradictions,
        proposedQuestions,
        sources: {
          original: { originalText: body.text, maskedText, replacements },
        },
        validItemIds,
      });

      // 10. Compute readiness AFTER filtering (Contract Rule 9)
      const draftResponse = {
        items: verifiedItems,
        contradictions,
        questions,
        readiness_confirmed: verifiedItems.filter(
          (item) => item.status === "confirmed"
        ).length,
        readiness_total: verifiedItems.length,
        high_impact_blockers: questions.filter((q) => q.impact === "high").length,
      };

      // 11. Restore placeholders ONLY just before responding
      const finalResponse = masker.restore(draftResponse);

      // 12. Validate final response against AnalyzeResponse schema
      if (!validateAnalyzeResponse(finalResponse)) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Generated analyze response failed schema validation."
        );
      }

      return res.status(200).json(finalResponse);
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/reply-update
  // Order: validate both texts & schema -> mask original, reply & current_brief
  //        with the same masker -> /internal/reply-extract -> verify reply quotes
  //        & apply diffs to a COPY -> /internal/contradictions (reuse mapping,
  //        dedup existing quote pairs) -> compute readiness -> restore -> validate.
  // Server stores and mutates nothing.
  router.post("/reply-update", postRateLimiter, async (req, res, next) => {
    try {
      const body = req.body;

      // 1. Body is a plain object with string original_text and reply_text
      if (
        !isPlainObject(body) ||
        typeof body.original_text !== "string" ||
        typeof body.reply_text !== "string"
      ) {
        throw new AppError(
          400,
          "INVALID_REQUEST",
          "Request body must be a JSON object with string 'original_text' and 'reply_text' fields."
        );
      }

      // 2. Neither trimmed text is empty
      if (
        body.original_text.trim().length === 0 ||
        body.reply_text.trim().length === 0
      ) {
        throw new AppError(
          400,
          "EMPTY_INPUT",
          "Both 'original_text' and 'reply_text' cannot be empty or whitespace only."
        );
      }

      // 3. Both texts at most maxInputChars (5000)
      if (
        body.original_text.length > config.maxInputChars ||
        body.reply_text.length > config.maxInputChars
      ) {
        throw new AppError(
          413,
          "INPUT_TOO_LONG",
          `Each text field must be ${config.maxInputChars.toLocaleString("en-US")} characters or fewer.`
        );
      }

      // 4. ReplyUpdateRequest JSON Schema validation (Ajv 2020-12)
      if (!validateReplyUpdateRequest(body)) {
        const firstIssue = validateReplyUpdateRequest.errors?.[0];
        const detail = firstIssue
          ? ` ${firstIssue.instancePath || "body"} ${firstIssue.message || "is invalid"}.`
          : "";
        throw new AppError(
          400,
          "INVALID_REQUEST",
          `Request body does not match ReplyUpdateRequest schema.${detail}`
        );
      }

      // 4b. Bound current_brief item/contradiction counts and string lengths
      const boundsError = validateCurrentBriefBounds(body.current_brief);
      if (boundsError) {
        throw new AppError(400, "INVALID_REQUEST", boundsError);
      }

      // 5. Mask original_text, reply_text, AND every string in current_brief
      //    with the same per-request masker (pre-reserving user-typed tokens).
      const masker = createPiiMasker();
      masker.reserve(body.original_text);
      masker.reserve(body.reply_text);
      reserveStringsDeep(body.current_brief, masker);

      const {
        maskedText: maskedOriginal,
        replacements: originalReplacements,
      } = masker.mask(body.original_text);
      const { maskedText: maskedReply, replacements: replyReplacements } =
        masker.mask(body.reply_text);
      const maskedCurrentBrief = maskStringsDeep(body.current_brief, masker);

      // 6. Extract candidate reply updates (masked data only, including
      //    existing contradictions so AI can populate resolves_contradiction_ids)
      const { updates } = await aiClient.replyExtract({
        masked_reply: maskedReply,
        items: maskedCurrentBrief.items,
        contradictions: maskedCurrentBrief.contradictions,
      });

      // 7. Verify each reply_quote against masked reply, resolve old_value /
      //    item_id / contradiction IDs, and apply diffs to a COPY of items.
      const replySource = {
        originalText: body.reply_text,
        maskedText: maskedReply,
        replacements: replyReplacements,
      };
      const originalSource = {
        originalText: body.original_text,
        maskedText: maskedOriginal,
        replacements: originalReplacements,
      };

      const { proposedDiffs, itemsCopy } = buildProposedDiffsAndCopy({
        updates,
        maskedCurrentBrief,
        replySource,
      });

      // 8. Check contradictions & questions against COPY + masked reply
      const {
        contradictions: proposedContradictions,
        questions: proposedQuestions,
      } = await aiClient.contradictions({
        masked_text: maskedOriginal,
        items: itemsCopy,
        masked_reply: maskedReply,
      });

      // 9. Reuse Step 6 mapping; dedup against existing quote pairs and number
      //    new contradictions after the highest existing contra_N ID.
      const validItemIds = new Set(itemsCopy.map((item) => item.id));
      const { contradictions: newContradictions, questions } =
        verifyContradictionsAndQuestions({
          proposedContradictions,
          proposedQuestions,
          sources: {
            original: originalSource,
            reply: replySource,
          },
          validItemIds,
          existingContradictions: body.current_brief.contradictions,
        });

      // 10. Compute readiness_if_all_accepted from the copy and filtered questions
      const draftResponse = {
        proposed_diffs: proposedDiffs,
        new_contradictions: newContradictions,
        readiness_if_all_accepted: computeReadiness(itemsCopy, questions),
      };

      // 11. Restore placeholders ONLY just before responding
      const finalResponse = masker.restore(draftResponse);

      // 12. Validate final response against ReplyUpdateResponse schema
      if (!validateReplyUpdateResponse(finalResponse)) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Generated reply update response failed schema validation."
        );
      }

      return res.status(200).json(finalResponse);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
