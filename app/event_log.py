"""Structured application events with server-generated request correlation."""

from contextvars import ContextVar
from datetime import datetime, timezone
import json
import logging
from uuid import uuid4

from fastapi.responses import JSONResponse

request_id = ContextVar("request_id", default=None)
logger = logging.getLogger("uvicorn.error")


def event(name: str, level: int = logging.INFO, **fields) -> None:
    logger.log(level, json.dumps({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "level": logging.getLevelName(level),
        "event": name,
        "request_id": request_id.get(),
        **fields,
    }))


class PrivateAccessFilter(logging.Filter):
    def filter(self, record):
        # Uvicorn's access message includes the full query string.
        return "/api/auth/github" not in record.getMessage()


def protect_transport_logs() -> None:
    logging.getLogger("uvicorn.access").addFilter(PrivateAccessFilter())
    for name in ("httpx", "httpcore", "copilot"):
        logging.getLogger(name).addHandler(logging.NullHandler())
        logging.getLogger(name).propagate = False


async def correlate(request, call_next):
    identifier = uuid4().hex
    marker = request_id.set(identifier)
    try:
        try:
            response = await call_next(request)
        except Exception:
            route = request.url.path
            if not (route.startswith(("/api/auth/github/", "/api/auth/wallet/")) or route.endswith("/ai-analysis")
                    or route.startswith("/analyses/") or route == "/api/ai/status"):
                raise
            event("backend.request.failed", logging.ERROR)
            response = JSONResponse({"detail": "INTERNAL_SERVER_ERROR"}, status_code=500,
                                    headers={"Cache-Control": "no-store"})
        response.headers["X-Request-ID"] = identifier
        return response
    finally:
        request_id.reset(marker)
