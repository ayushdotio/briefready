from contextlib import asynccontextmanager
import os
import secrets

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import ai_extractor, ambiguity_contradiction, llm, reply_extractor
from app.llm import AIError
from app.schemas import (
    ContradictionRequest,
    ContradictionResponse,
    ExtractRequest,
    ExtractResponse,
    ReplyExtractRequest,
    ReplyExtractResponse,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not os.getenv("INTERNAL_API_SECRET", "").strip():
        raise RuntimeError("INTERNAL_API_SECRET must be set and non-blank.")
    yield


app = FastAPI(title="BriefReady AI service", lifespan=lifespan)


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
    # Never echo request body or validation input back to caller.
    return error("INVALID_REQUEST", 400, "Body does not match the schema.")


@app.exception_handler(StarletteHTTPException)
def on_http_error(_: Request, e: StarletteHTTPException):
    code = "INTERNAL_ERROR" if e.status_code >= 500 else "INVALID_REQUEST"
    message = e.detail if isinstance(e.detail, str) else "Request failed."
    return error(code, e.status_code, message)


@app.exception_handler(Exception)
def on_unexpected_error(_: Request, __: Exception):
    # Never echo exception details or request body.
    return error("INTERNAL_ERROR", 500, "Internal server error.")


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


@app.get(
    "/internal/health",
    dependencies=[Depends(require_secret)],
)
def health():
    return {
        "status": "ok",
        "model_configured": llm.is_model_configured(),
    }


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

    items = [item.model_dump() for item in body.items]

    return ambiguity_contradiction.analyze(
        masked_text=body.masked_text,
        items=items,
        masked_reply=body.masked_reply,
    )


@app.post(
    "/internal/reply-extract",
    response_model=ReplyExtractResponse,
    dependencies=[Depends(require_secret)],
)
def extract_reply(body: ReplyExtractRequest):
    if not body.masked_reply.strip():
        raise AIError("EMPTY_INPUT", 400, "Reply text is empty.")

    items = [item.model_dump() for item in body.items]
    contradictions = [c.model_dump() for c in body.contradictions]

    return reply_extractor.extract_reply_updates(
        masked_reply=body.masked_reply,
        items=items,
        contradictions=contradictions,
    )
