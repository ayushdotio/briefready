import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const SCHEMA_URL = new URL("../../../contracts/extraction.schema.json", import.meta.url);
const SCHEMA_ID = "briefready-extraction-schema";

const schema = JSON.parse(readFileSync(SCHEMA_URL, "utf8"));

const ajv = new Ajv2020({
  strict: false,
  allErrors: true,
});
addFormats(ajv);
ajv.addSchema(schema, SCHEMA_ID);

function getValidator(defName) {
  const validate = ajv.getSchema(`${SCHEMA_ID}#/$defs/${defName}`);
  if (!validate) {
    throw new Error(`Missing schema definition: #/$defs/${defName}`);
  }
  return validate;
}

export const validateAnalyzeRequest = getValidator("AnalyzeRequest");
export const validateAnalyzeResponse = getValidator("AnalyzeResponse");
export const validateReplyUpdateRequest = getValidator("ReplyUpdateRequest");
export const validateReplyUpdateResponse = getValidator("ReplyUpdateResponse");
export const validateErrorResponse = getValidator("ErrorResponse");
export const validateProposedItem = getValidator("ProposedItem");
export const validateProposedContradiction = getValidator("ProposedContradiction");
export const validateProposedQuestion = getValidator("ProposedQuestion");
export const validateCategory = getValidator("Category");

function isPlainObject(data) {
  return data !== null && typeof data === "object" && !Array.isArray(data);
}

const REPLY_UPDATE_REQUIRED_KEYS = [
  "item_id",
  "category",
  "field",
  "new_value",
  "new_status",
  "reply_quote",
];
const REPLY_UPDATE_ALLOWED_KEYS = new Set([
  ...REPLY_UPDATE_REQUIRED_KEYS,
  "resolves_contradiction_ids",
]);

function isValidInternalReplyUpdate(update) {
  if (!isPlainObject(update)) return false;
  const keys = Object.keys(update);
  for (const reqKey of REPLY_UPDATE_REQUIRED_KEYS) {
    if (!keys.includes(reqKey)) return false;
  }
  for (const key of keys) {
    if (!REPLY_UPDATE_ALLOWED_KEYS.has(key)) return false;
  }
  if (update.item_id !== null && typeof update.item_id !== "string") {
    return false;
  }
  if (!validateCategory(update.category)) return false;
  if (typeof update.field !== "string") return false;
  if (typeof update.new_value !== "string") return false;
  if (update.new_status !== "confirmed" && update.new_status !== "unclear") {
    return false;
  }
  if (typeof update.reply_quote !== "string") return false;
  if (update.resolves_contradiction_ids !== undefined) {
    if (
      !Array.isArray(update.resolves_contradiction_ids) ||
      !update.resolves_contradiction_ids.every((id) => typeof id === "string")
    ) {
      return false;
    }
  }
  return true;
}

export function validateInternalExtractResponse(data) {
  if (!isPlainObject(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== 1 || keys[0] !== "items") return false;
  if (!Array.isArray(data.items)) return false;
  return data.items.every((item) => validateProposedItem(item));
}

export function validateInternalContradictionsResponse(data) {
  if (!isPlainObject(data)) return false;
  const keys = Object.keys(data);
  if (
    keys.length !== 2 ||
    !keys.includes("contradictions") ||
    !keys.includes("questions")
  ) {
    return false;
  }
  if (!Array.isArray(data.contradictions) || !Array.isArray(data.questions)) {
    return false;
  }
  return (
    data.contradictions.every((c) => validateProposedContradiction(c)) &&
    data.questions.every((q) => validateProposedQuestion(q))
  );
}

export function validateInternalReplyExtractResponse(data) {
  if (!isPlainObject(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== 1 || keys[0] !== "updates") return false;
  if (!Array.isArray(data.updates)) return false;
  return data.updates.every((update) => isValidInternalReplyUpdate(update));
}
