"""Uses a fake model, so it needs no API key and spends no quota."""
import json

from fastapi.testclient import TestClient

from app import llm
from app.main import app

client = TestClient(app)
GOOD = json.dumps({"items": [{"category": "deadline", "label": "Delivery deadline",
                              "status": "unclear", "value": None,
                              "source_quote": "ASAP", "note": "No date."}]})


def call(monkeypatch, replies, secret="s3cret"):
    monkeypatch.setenv("INTERNAL_API_SECRET", "s3cret")
    it = iter(replies)
    monkeypatch.setattr(llm, "chat", lambda *_: next(it))
    return client.post("/internal/extract", json={"masked_text": "Finish it ASAP"},
                       headers={"X-Internal-Secret": secret})


def test_ok(monkeypatch):
    assert call(monkeypatch, [GOOD]).json() == json.loads(GOOD)


def test_repairs_once(monkeypatch):
    assert call(monkeypatch, ["nonsense", GOOD]).status_code == 200


def test_gives_up_after_one_retry(monkeypatch):
    res = call(monkeypatch, ["bad", "bad"])
    assert res.status_code == 502
    assert res.json()["error"]["code"] == "AI_INVALID_OUTPUT"


def test_wrong_secret(monkeypatch):
    assert call(monkeypatch, [GOOD], secret="nope").status_code == 401
