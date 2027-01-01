
import json

from app import llm
from app.ambiguity_contradiction import analyze

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

ITEMS = [
    {
        "id": "item_1",
        "category": "deliverable",
        "label": "Website",
        "status": "confirmed",
        "value": "Website",
        "source_quote": "Build a website",
        "note": None,
    }
]


GOOD = json.dumps({
    "contradictions": [
        {
            "quote_a": "one-page site",
            "source_a": "original",
            "quote_b": "separate blog",
            "source_b": "original",
            "explanation": "A separate blog may require additional pages."
        }
    ],
    "questions": [
        {
            "text": "Should the blog be on a separate page?",
            "impact": "high",
            "rationale": "This affects website architecture.",
            "item_ids": ["item_1"],
            "contradiction_index": 0
        }
    ]
})


def test_analysis_valid_response(monkeypatch):
    monkeypatch.setattr(llm, "chat", lambda *_: GOOD)

    result = analyze(
        masked_text="Build a one-page site with a separate blog.",
        items=ITEMS,
    )

    assert len(result.contradictions) == 1
    assert len(result.questions) == 1
    assert result.questions[0].item_ids == ["item_1"]


def test_invalid_contradiction_index(monkeypatch):
    invalid_response = json.dumps({
        "contradictions": [],
        "questions": [
            {
                "text": "Should the blog be separate?",
                "impact": "high",
                "rationale": "This affects architecture.",
                "item_ids": ["item_1"],
                "contradiction_index": 0
            }
        ]
    })

    monkeypatch.setattr(
        llm,
        "chat",
        lambda *_: invalid_response
    )

    import pytest

    with pytest.raises(llm.AIError) as error:
        analyze(
            masked_text="Build a website.",
            items=ITEMS
        )

    assert error.value.code == "AI_INVALID_OUTPUT"


def test_unknown_item_id(monkeypatch):
    invalid_response = json.dumps({
        "contradictions": [],
        "questions": [
            {
                "text": "What is the budget?",
                "impact": "high",
                "rationale": "Budget is missing.",
                "item_ids": ["item_999"],
                "contradiction_index": None
            }
        ]
    })

    monkeypatch.setattr(
        llm,
        "chat",
        lambda *_: invalid_response
    )

    import pytest

    with pytest.raises(llm.AIError) as error:
        analyze(
            masked_text="Build a website.",
            items=ITEMS
        )

    assert error.value.code == "AI_INVALID_OUTPUT"



def test_contradictions_endpoint(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_SECRET", "s3cret")
    monkeypatch.setattr(llm, "chat", lambda *_: GOOD)

    response = client.post(
        "/internal/contradictions",
        headers={"X-Internal-Secret": "s3cret"},
        json={
            "masked_text": "Build a one-page site with a separate blog.",
            "items": ITEMS,
        },
    )

    assert response.status_code == 200
    assert len(response.json()["contradictions"]) == 1
    assert response.json()["questions"][0]["contradiction_index"] == 0


def test_contradictions_endpoint_wrong_secret(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_SECRET", "s3cret")

    response = client.post(
        "/internal/contradictions",
        headers={"X-Internal-Secret": "wrong"},
        json={
            "masked_text": "Build a website.",
            "items": ITEMS,
        },
    )

    assert response.status_code == 401
