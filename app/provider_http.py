"""Bounded retries for read-only provider requests."""

import logging
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from time import sleep

import httpx

logger = logging.getLogger(__name__)
MAX_ATTEMPTS = 3
REQUEST_TIMEOUT_SECONDS = 2.0
BACKOFF_SECONDS = 0.15
MAX_RETRY_DELAY_SECONDS = 1.0


def _retry_after_seconds(header: str | None) -> float:
    if not header:
        return 0
    header = header.strip()
    if header.isascii() and header.isdecimal():
        return float(header)
    try:
        retry_at = parsedate_to_datetime(header)
    except (ValueError, OverflowError):
        return 0
    if retry_at.tzinfo is None:
        retry_at = retry_at.replace(tzinfo=timezone.utc)
    return max(0, (retry_at - datetime.now(timezone.utc)).total_seconds())


def request_read_only(
    client: httpx.Client, source: str, url: str, *, method: str = "GET", **kwargs
) -> httpx.Response:
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = client.request(
                method, url, timeout=REQUEST_TIMEOUT_SECONDS, **kwargs
            )
        except httpx.RequestError as error:
            code = "timeout" if isinstance(error, httpx.TimeoutException) else "network_error"
            logger.warning(
                "Provider request failed source=%s code=%s attempts=%d", source, code, attempt
            )
            raise

        code = response.status_code
        if attempt < MAX_ATTEMPTS and (code == 429 or 500 <= code < 600):
            delay = max(
                BACKOFF_SECONDS * 2 ** (attempt - 1),
                _retry_after_seconds(response.headers.get("Retry-After")),
            )
            if delay <= MAX_RETRY_DELAY_SECONDS:
                sleep(delay)
                continue
        if code >= 400:
            logger.log(
                logging.INFO if code == 404 else logging.WARNING,
                "Provider request failed source=%s code=%s attempts=%d", source, code, attempt,
            )
        return response
