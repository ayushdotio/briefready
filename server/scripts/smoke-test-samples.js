// Smoke-test script: sends every file in contracts/samples/*-request.json
// to a running BriefReady API server and validates each response against
// contracts/extraction.schema.json (Ajv 2020-12 + ajv-formats).
//
// Usage:
//   node server/scripts/smoke-test-samples.js
//   API_BASE_URL=https://your-server.onrender.com node server/scripts/smoke-test-samples.js
//   node server/scripts/smoke-test-samples.js http://localhost:3001

import { readdirSync, readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const SAMPLES_DIR = new URL("../../contracts/samples/", import.meta.url);
const SCHEMA_URL = new URL("../../contracts/extraction.schema.json", import.meta.url);

const ROUTE_BY_SAMPLE = {
  "analyze-request.json": {
    method: "POST",
    path: "/api/analyze",
    schemaDef: "AnalyzeResponse",
  },
  "reply-update-request.json": {
    method: "POST",
    path: "/api/reply-update",
    schemaDef: "ReplyUpdateResponse",
  },
};

const baseUrl = (
  process.argv[2] ||
  process.env.API_BASE_URL ||
  "http://localhost:3001"
).replace(/\/+$/, "");

const schema = JSON.parse(readFileSync(SCHEMA_URL, "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(schema, "briefready");

let failures = 0;

async function checkHealth() {
  const start = performance.now();
  const res = await fetch(`${baseUrl}/api/health`);
  const elapsed = Math.round(performance.now() - start);
  const body = await res.json();

  const ok =
    res.status === 200 &&
    body.status === "ok" &&
    typeof body.model_configured === "boolean" &&
    typeof body.version === "string";

  if (ok) {
    console.log(
      `PASS GET /api/health -> ${res.status} (${elapsed}ms) model_configured=${body.model_configured} version=${body.version}`
    );
  } else {
    failures += 1;
    console.error(`FAIL GET /api/health -> ${res.status} (${elapsed}ms)`, body);
  }
}

async function runSample(fileName) {
  const spec = ROUTE_BY_SAMPLE[fileName];
  if (!spec) {
    failures += 1;
    console.error(
      `FAIL ${fileName} -> no route/schema mapping configured in smoke-test-samples.js`
    );
    return;
  }

  const validate = ajv.getSchema(`briefready#/$defs/${spec.schemaDef}`);
  if (!validate) {
    failures += 1;
    console.error(`FAIL ${fileName} -> missing schema def ${spec.schemaDef}`);
    return;
  }

  const payload = JSON.parse(
    readFileSync(new URL(fileName, SAMPLES_DIR), "utf8")
  );
  const url = `${baseUrl}${spec.path}`;

  const start = performance.now();
  const res = await fetch(url, {
    method: spec.method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const elapsed = Math.round(performance.now() - start);

  let body;
  try {
    body = await res.json();
  } catch {
    failures += 1;
    console.error(`FAIL ${fileName} (${spec.path}) -> ${res.status} non-JSON response`);
    return;
  }

  if (res.status !== 200) {
    failures += 1;
    console.error(
      `FAIL ${fileName} (${spec.path}) -> HTTP ${res.status} (${elapsed}ms)`,
      JSON.stringify(body)
    );
    return;
  }

  const valid = validate(body);
  if (!valid) {
    failures += 1;
    console.error(
      `FAIL ${fileName} (${spec.path}) -> schema ${spec.schemaDef} invalid (${elapsed}ms):`,
      JSON.stringify(validate.errors, null, 2)
    );
    return;
  }

  console.log(
    `PASS ${fileName} -> ${spec.method} ${spec.path} (${res.status}, ${elapsed}ms, valid ${spec.schemaDef})`
  );
}

async function main() {
  console.log(`Testing BriefReady API at ${baseUrl}`);

  await checkHealth();

  const sampleFiles = readdirSync(SAMPLES_DIR)
    .filter((name) => name.endsWith("-request.json"))
    .sort();

  if (sampleFiles.length === 0) {
    console.error("No *-request.json files found in contracts/samples/");
    process.exit(1);
  }

  for (const fileName of sampleFiles) {
    await runSample(fileName);
  }

  if (failures > 0) {
    console.error(`\nSmoke test finished with ${failures} failure(s).`);
    process.exit(1);
  }

  console.log(`\nAll ${sampleFiles.length} sample request(s) + health check passed.`);
}

main().catch((err) => {
  console.error("Smoke test error:", err.message);
  process.exit(1);
});
