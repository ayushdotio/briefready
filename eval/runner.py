
#!/usr/bin/env python3
"""Evaluate BriefReady's public POST /api/analyze endpoint.

Install: pip install requests jsonschema
Run:     BRIEFREADY_API_URL=http://localhost:3000 python eval/runner.py
Optional: BRIEFREADY_TIMEOUT=20
Results are written to eval/results/YYYY-MM-DD_HH-MM-SS.json.
"""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = ROOT / "eval" / "golden_dataset.json"
SCHEMA_PATH = ROOT / "contracts" / "extraction.schema.json"
RESULTS_DIR = ROOT / "eval" / "results"
API_URL = os.getenv("BRIEFREADY_API_URL", "http://localhost:3000").rstrip("/") + "/api/analyze"
TIMEOUT = float(os.getenv("BRIEFREADY_TIMEOUT", "20"))


def utf16_slice(text: str, start: int, end: int) -> str:
    """Slice using JS UTF-16 code-unit offsets (end exclusive)."""
    raw = text.encode("utf-16-le")
    return raw[start * 2:end * 2].decode("utf-16-le", errors="replace")


def validate_schema(response: dict[str, Any], schema: dict[str, Any]) -> list[str]:
    validator = Draft202012Validator(schema)
    return [
        f"{'.'.join(map(str, e.absolute_path)) or '<root>'}: {e.message}"
        for e in validator.iter_errors(response)
    ]


def quote_is_grounded(text: str, item: dict[str, Any]) -> tuple[bool, str]:
    quote = item.get("source_quote")
    start, end = item.get("start_idx"), item.get("end_idx")

    if not isinstance(quote, str) or not quote:
        return False, "confirmed item has no source_quote"
    if quote not in text:
        return False, "source_quote is not an exact substring of original input"
    if not isinstance(start, int) or isinstance(start, bool):
        return False, "confirmed item has no integer start_idx"
    if not isinstance(end, int) or isinstance(end, bool):
        return False, "confirmed item has no integer end_idx"
    if start < 0 or end < start:
        return False, "source offsets are out of range"

    if utf16_slice(text, start, end) != quote:
        return False, "UTF-16 offsets do not select source_quote"

    return True, "ok"


def pair_was_detected(
    expected: dict[str, str],
    actual: list[dict[str, Any]]
) -> bool:
    wanted = {expected["quote_a"], expected["quote_b"]}

    for contradiction in actual:
        if not isinstance(contradiction, dict):
            continue
        got = {
            contradiction.get("quote_a"),
            contradiction.get("quote_b")
        }
        if wanted.issubset(got):
            return True

    return False


def main() -> int:
    dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    rows = []
    latencies = []
    valid_json_count = 0
    expected_contradiction_count = 0
    detected_contradiction_count = 0
    confirmed_count = 0
    grounded_confirmed_count = 0
    unverified_confirmation_leaks = 0
    transport_errors = 0

    for case in dataset["cases"]:
        started = time.perf_counter()

        try:
            response = requests.post(
                API_URL,
                json={"text": case["text"]},
                timeout=TIMEOUT
            )
            latency_ms = round(
                (time.perf_counter() - started) * 1000, 2
            )
            latencies.append(latency_ms)

            if case.get("expected_error"):
                try:
                    body = response.json()
                except ValueError:
                    body = None

                passed = (
                    response.status_code == 400
                    and isinstance(body, dict)
                    and isinstance(body.get("error"), dict)
                    and body["error"].get("code") == case["expected_error"]
                )

                rows.append({
                    "id": case["id"],
                    "category": case["category"],
                    "status_code": response.status_code,
                    "latency_ms": latency_ms,
                    "expected_error": case["expected_error"],
                    "passed": passed,
                    "errors": [] if passed else [
                        "Expected documented error response was not returned."
                    ]
                })
                continue

            try:
                body = response.json()
                valid_json_count += 1
            except ValueError:
                body = None

            errors = []

            if response.status_code != 200:
                errors.append(
                    f"Expected HTTP 200, got {response.status_code}"
                )

            if not isinstance(body, dict):
                errors.append("Response body is not a JSON object")
                rows.append({
                    "id": case["id"],
                    "category": case["category"],
                    "status_code": response.status_code,
                    "latency_ms": latency_ms,
                    "json_valid": False,
                    "schema_valid": False,
                    "passed": False,
                    "errors": errors
                })
                continue

            schema_errors = validate_schema(body, schema)
            errors.extend([f"Schema: {e}" for e in schema_errors])

            items = body.get("items", [])
            if not isinstance(items, list):
                items = []

            for item in items:
                if not isinstance(item, dict):
                    continue

                if item.get("status") == "confirmed":
                    confirmed_count += 1
                    grounded, reason = quote_is_grounded(
                        case["text"], item
                    )

                    if grounded and item.get("verified_by_code") is True:
                        grounded_confirmed_count += 1
                    else:
                        unverified_confirmation_leaks += 1
                        errors.append(
                            f"Confirmed item {item.get('id')}: {reason}; "
                            f"verified_by_code={item.get('verified_by_code')!r}"
                        )

            expected_pairs = case.get("expected_contradictions", [])
            actual_pairs = body.get("contradictions", [])

            if not isinstance(actual_pairs, list):
                actual_pairs = []

            expected_contradiction_count += len(expected_pairs)

            for pair in expected_pairs:
                if pair_was_detected(pair, actual_pairs):
                    detected_contradiction_count += 1
                else:
                    errors.append(
                        "Missed expected contradiction: "
                        + json.dumps(pair, ensure_ascii=False)
                    )

            rows.append({
                "id": case["id"],
                "category": case["category"],
                "status_code": response.status_code,
                "latency_ms": latency_ms,
                "json_valid": True,
                "schema_valid": not schema_errors,
                "confirmed_items": sum(
                    isinstance(i, dict) and i.get("status") == "confirmed"
                    for i in items
                ),
                "contradictions_expected": len(expected_pairs),
                "contradictions_detected": sum(
                    pair_was_detected(p, actual_pairs)
                    for p in expected_pairs
                ),
                "passed": not errors,
                "errors": errors
            })

        except requests.RequestException as exc:
            transport_errors += 1
            latency_ms = round(
                (time.perf_counter() - started) * 1000, 2
            )
            rows.append({
                "id": case["id"],
                "category": case["category"],
                "latency_ms": latency_ms,
                "json_valid": False,
                "schema_valid": False,
                "passed": False,
                "errors": [f"Request failed: {exc}"]
            })

    # Count normal cases so failures are included in metric denominators.
    normal_case_count = sum(
        not case.get("expected_error")
        for case in dataset["cases"]
    )

    schema_valid_count = sum(
        r.get("schema_valid", False)
        for r in rows
    )

    contradiction_recall = (
        detected_contradiction_count / expected_contradiction_count
        if expected_contradiction_count else None
    )

    summary = {
        "run_at_utc": datetime.now(timezone.utc).isoformat(),
        "api_url": API_URL,
        "dataset_cases": len(dataset["cases"]),
        "cases_passed": sum(r.get("passed", False) for r in rows),
        "cases_failed": sum(not r.get("passed", False) for r in rows),
        "transport_errors": transport_errors,
        "json_valid_rate": (
            valid_json_count / max(1, normal_case_count)
        ),
        "schema_valid_rate": (
            schema_valid_count / max(1, normal_case_count)
        ),
        "confirmed_items": confirmed_count,
        "grounded_confirmed_items": grounded_confirmed_count,
        "quote_grounding_rate": (
            grounded_confirmed_count / max(1, confirmed_count)
        ),
        "unverified_confirmation_leaks": unverified_confirmation_leaks,
        "contradictions_expected": expected_contradiction_count,
        "contradictions_detected": detected_contradiction_count,
        "contradiction_recall": contradiction_recall,
        "average_latency_ms": (
            round(sum(latencies) / len(latencies), 2)
            if latencies else None
        ),
        "targets": {
            "quote_grounding": "100%",
            "unverified_confirmation_leakage": "0",
            "json_schema_validity": ">=98%",
            "contradiction_recall": ">=80%",
            "average_latency": "<6000 ms"
        },
        "notes": [
            "This runner measures real HTTP responses only; it does not fabricate results.",
            "The public API response does not expose repair-retry counts. JSON/schema validity is measured, but the >=98% one-repair-retry behaviour requires server-side instrumentation or logs.",
            "The empty-input case is expected to return HTTP 400 with error.code EMPTY_INPUT."
        ],
        "cases": rows
    }

    output = RESULTS_DIR / (
        datetime.now().strftime("%Y-%m-%d_%H-%M-%S") + ".json"
    )

    output.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8"
    )

    print(json.dumps(
        {k: v for k, v in summary.items() if k != "cases"},
        indent=2
    ))
    print(f"\nDetailed results: {output}")

    return 1 if summary["cases_failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
