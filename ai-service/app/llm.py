"""The only file that knows about OpenRouter, so the provider is easy to swap."""
import json
import os

import httpx

URL = "https://openrouter.ai/api/v1/chat/completions"

# Deterministic fake responses matching contracts/samples/ verbatim.
FAKE_EXTRACT_RESPONSE = {
    "items": [
        {
            "category": "deliverable",
            "label": "E-commerce website",
            "status": "confirmed",
            "value": "E-commerce website",
            "source_quote": "e-commerce website",
            "note": None,
        },
        {
            "category": "feature",
            "label": "Payment integration",
            "status": "confirmed",
            "value": "Payment integration",
            "source_quote": "payment integration",
            "note": None,
        },
        {
            "category": "feature",
            "label": "Blog",
            "status": "confirmed",
            "value": "Separate blog",
            "source_quote": "separate blog",
            "note": None,
        },
        {
            "category": "feature",
            "label": "Customer login",
            "status": "confirmed",
            "value": "Customer login",
            "source_quote": "customer login",
            "note": None,
        },
        {
            "category": "constraint",
            "label": "Visual style",
            "status": "unclear",
            "value": None,
            "source_quote": "modern",
            "note": "No reference design or style given.",
        },
        {
            "category": "constraint",
            "label": "Complexity and scope",
            "status": "unclear",
            "value": None,
            "source_quote": "simple",
            "note": "'Simple' is not measurable.",
        },
        {
            "category": "deadline",
            "label": "Delivery deadline",
            "status": "unclear",
            "value": None,
            "source_quote": "ASAP",
            "note": "No calendar date given.",
        },
        {
            "category": "feature",
            "label": "Payment gateway",
            "status": "missing",
            "value": None,
            "source_quote": None,
            "note": None,
        },
        {
            "category": "content",
            "label": "Content and image owner",
            "status": "missing",
            "value": None,
            "source_quote": None,
            "note": None,
        },
        {
            "category": "responsibility",
            "label": "Hosting, domain and admin dashboard",
            "status": "missing",
            "value": None,
            "source_quote": None,
            "note": None,
        },
        {
            "category": "other",
            "label": "Budget and definition of done",
            "status": "missing",
            "value": None,
            "source_quote": None,
            "note": None,
        },
    ]
}

FAKE_CONTRADICTIONS_RESPONSE = {
    "contradictions": [
        {
            "quote_a": "one-page site",
            "source_a": "original",
            "quote_b": "separate blog",
            "source_b": "original",
            "explanation": "A one-page site may not allow for a separate blog.",
        }
    ],
    "questions": [
        {
            "text": "Should this be a single page, or multiple pages with a separate blog and login?",
            "impact": "high",
            "rationale": "Changes the site architecture.",
            "item_ids": ["item_3", "item_4"],
            "contradiction_index": 0,
        },
        {
            "text": "What date do you mean by 'ASAP'?",
            "impact": "high",
            "rationale": "Sets the timeline.",
            "item_ids": ["item_7"],
            "contradiction_index": None,
        },
        {
            "text": "Which payment gateway do you want, and who owns the merchant account?",
            "impact": "high",
            "rationale": "Affects integration work and account setup.",
            "item_ids": ["item_8"],
            "contradiction_index": None,
        },
        {
            "text": "What is the budget, and what must be true for the project to count as done?",
            "impact": "high",
            "rationale": "Sets the limit of the scope.",
            "item_ids": ["item_11"],
            "contradiction_index": None,
        },
        {
            "text": "Who will provide product photos, descriptions and blog content?",
            "impact": "medium",
            "rationale": "Missing content can delay launch.",
            "item_ids": ["item_9"],
            "contradiction_index": None,
        },
        {
            "text": "Is there a website whose style you would like us to follow?",
            "impact": "medium",
            "rationale": "Reduces design rework.",
            "item_ids": ["item_5"],
            "contradiction_index": None,
        },
    ],
}

FAKE_REPLY_EXTRACT_RESPONSE = {
    "updates": [
        {
            "item_id": None,
            "category": "constraint",
            "field": "Page structure",
            "new_value": "Multi-page",
            "new_status": "confirmed",
            "reply_quote": "Multi-page is fine",
            "resolves_contradiction_ids": ["contra_1"],
        },
        {
            "item_id": "item_8",
            "category": "feature",
            "field": "Payment gateway",
            "new_value": "Razorpay",
            "new_status": "confirmed",
            "reply_quote": "use Razorpay",
            "resolves_contradiction_ids": [],
        },
        {
            "item_id": "item_7",
            "category": "deadline",
            "field": "Delivery deadline",
            "new_value": "20 February 2027",
            "new_status": "confirmed",
            "reply_quote": "launch by 20 February 2027",
            "resolves_contradiction_ids": [],
        },
        {
            "item_id": "item_9",
            "category": "content",
            "field": "Content and image owner",
            "new_value": "Client will share product photos; other content not stated",
            "new_status": "unclear",
            "reply_quote": "I will share product photos",
            "resolves_contradiction_ids": [],
        },
    ]
}


class AIError(Exception):
    def __init__(self, code: str, status: int, message: str):
        super().__init__(message)
        self.code, self.status, self.message = code, status, message


def get_provider() -> str:
    return os.getenv("LLM_PROVIDER", "openrouter").strip().lower()


def is_model_configured() -> bool:
    if get_provider() == "fake":
        return True
    api_key = os.getenv("LLM_API_KEY", "").strip()
    model = os.getenv("LLM_MODEL", "").strip()
    return bool(api_key and model)


def _fake_chat(schema: dict) -> str:
    props = schema.get("properties", {})
    if "items" in props:
        return json.dumps(FAKE_EXTRACT_RESPONSE)
    if "contradictions" in props:
        return json.dumps(FAKE_CONTRADICTIONS_RESPONSE)
    if "updates" in props:
        return json.dumps(FAKE_REPLY_EXTRACT_RESPONSE)
    raise AIError("AI_INVALID_OUTPUT", 502, "Fake provider does not recognize schema.")


def chat(messages: list[dict], schema: dict) -> str:
    if get_provider() == "fake":
        return _fake_chat(schema)

    model = os.getenv("LLM_MODEL", "").strip()
    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not model or not api_key:
        raise AIError("AI_UNAVAILABLE", 503, "The AI provider is not configured.")

    body = {
        "model": model,
        "messages": messages,
        "temperature": 0,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "extraction", "strict": True, "schema": schema},
        },
        # Only use providers that really support response_format
        "provider": {"require_parameters": True},
    }
    try:
        res = httpx.post(
            URL,
            json=body,
            headers={"Authorization": f"Bearer {api_key}"},
            timeout=float(os.getenv("LLM_TIMEOUT_SECONDS", "12")),
        )
        res.raise_for_status()
        return res.json()["choices"][0]["message"]["content"] or ""
    except httpx.TimeoutException:
        raise AIError("AI_TIMEOUT", 504, "The AI call timed out.")
    except httpx.HTTPStatusError as e:
        # Log ONLY status code — never the response body.
        print("OpenRouter error:", e.response.status_code)
        raise AIError("AI_UNAVAILABLE", 503, "The AI provider returned an error.")
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        print("OpenRouter failure:", type(e).__name__)
        raise AIError("AI_UNAVAILABLE", 503, "The AI provider is unreachable.")
