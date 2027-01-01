"""The only file that knows about OpenRouter, so the provider is easy to swap."""
import os

import httpx

URL = "https://openrouter.ai/api/v1/chat/completions"


class AIError(Exception):
    def __init__(self, code: str, status: int, message: str):
        super().__init__(message)
        self.code, self.status, self.message = code, status, message


def chat(messages: list[dict], schema: dict) -> str:
    body = {
        "model": os.environ["LLM_MODEL"],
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
            headers={"Authorization": f"Bearer {os.environ['LLM_API_KEY']}"},
            timeout=float(os.getenv("LLM_TIMEOUT_SECONDS", "12")),
        )
        res.raise_for_status()
        return res.json()["choices"][0]["message"]["content"] or ""
    except httpx.TimeoutException:
        raise AIError("AI_TIMEOUT", 504, "The AI call timed out.")
    except httpx.HTTPStatusError as e:
        print("OpenRouter error:", e.response.status_code, e.response.text[:500])
        raise AIError("AI_UNAVAILABLE", 503, "The AI provider returned an error.")
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        print("OpenRouter failure:", type(e).__name__)
        raise AIError("AI_UNAVAILABLE", 503, "The AI provider is unreachable.")
