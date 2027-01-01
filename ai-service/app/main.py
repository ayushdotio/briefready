
import os
import secrets

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import ai_extractor, ambiguity_contradiction
from app.llm import AIError
from app.schemas import (
    ContradictionRequest,
    ContradictionResponse,
    ExtractRequest,
    ExtractResponse,
)

app = FastAPI(title="BriefReady AI service")


def error(code: str, status: int, message: str) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message}},
        status_code=status,
    )


@app.exception_handler(AIError)
def on_ai_error(_: Request, e: AIError):
    return error(e.code, e.status, e.message)


@app.exception_handler(RequestValidationError)
def on_bad_request(_: Request, __: RequestValidationError):
    return error("INVALID_REQUEST", 400, "Body does not match the schema.")


def require_secret(x_internal_secret: str = Header(default="")):
    expected = os.getenv("INTERNAL_API_SECRET", "")

    if not expected or not secrets.compare_digest(
        x_internal_secret.encode(),
        expected.encode(),
    ):
        raise AIError(
            "INVALID_REQUEST",
            401,
            "Missing or wrong internal secret.",
        )


@app.post(
    "/internal/extract",
    response_model=ExtractResponse,
    dependencies=[Depends(require_secret)],
)
def extract(body: ExtractRequest):
    if not body.masked_text.strip():
        raise AIError("EMPTY_INPUT", 400, "Text is empty.")

    return ai_extractor.extract(body.masked_text)


@app.post(
    "/internal/contradictions",
    response_model=ContradictionResponse,
    dependencies=[Depends(require_secret)],
)
def analyze_contradictions(body: ContradictionRequest):
    if not body.masked_text.strip():
        raise AIError("EMPTY_INPUT", 400, "Text is empty.")

    items = [
        item.model_dump()
        for item in body.items
    ]

    return ambiguity_contradiction.analyze(
        masked_text=body.masked_text,
        items=items,
        masked_reply=body.masked_reply,
    )
