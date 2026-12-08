"""Run a single structured inference with the authenticated user's Copilot plan."""

import asyncio
import logging
from os import environ
from tempfile import TemporaryDirectory
from time import monotonic

from copilot import CopilotClient, JsonRpcError

from app.event_log import event
from copilot.session import PermissionDecisionUserNotAvailable

SESSION_TIMEOUT = 25
ANSWER_TIMEOUT = 150



class CopilotTimeout(TimeoutError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class CopilotAccessDenied(Exception):
    """The Copilot runtime rejected access for this GitHub token."""


def deny_permission(_request, _invocation):
    return PermissionDecisionUserNotAvailable()


def complete(token: str, messages: list[dict], schema: dict) -> str:
    return asyncio.run(_complete(token, messages, schema))


async def _complete(token: str, messages: list[dict], schema: dict) -> str:
    env = {key: value for key, value in environ.items() if key.upper() in {
        "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "COMSPEC", "PATHEXT", "LANG",
    }}
    with TemporaryDirectory(prefix="tai-copilot-") as directory:
        client = CopilotClient(github_token=token, use_logged_in_user=False, mode="empty",
                               env=env, working_directory=directory, base_directory=directory)
        started_at = monotonic()
        phase = "runtime"

        def track(sdk_event):
            nonlocal phase
            stage = {"user.message": "queued", "model.call_start": "generating",
                     "model.call_finished": "model_finished", "assistant.message": "answer_received",
                     "session.error": "upstream_error", "session.idle": "session_idle"}.get(sdk_event.type.value)
            if stage and not sdk_event.agent_id:
                phase = stage
                event("copilot.phase", logging.DEBUG, phase=phase, duration_ms=round((monotonic() - started_at) * 1000))

        try:
            try:
                async with asyncio.timeout(SESSION_TIMEOUT):
                    await client.start()
                    if not (await client.get_auth_status()).isAuthenticated:
                        raise CopilotAccessDenied()
                    phase = "session_setup"
                    session = await client.create_session(
                        model="auto", available_tools=[], on_permission_request=deny_permission,
                        system_message={"mode": "replace", "content": messages[0]["content"]},
                        working_directory=directory, enable_config_discovery=False,
                        enable_session_store=False, skip_custom_instructions=True,
                    )
            except TimeoutError as error:
                raise CopilotTimeout("copilot_session_timeout") from error

            phase = "dispatch"
            unsubscribe = session.on(track)
            try:
                answer = await session.send_and_wait(messages[1]["content"], response_schema=schema,
                                                    timeout=ANSWER_TIMEOUT)
            except TimeoutError as error:
                reason = ("copilot_completion_timeout" if phase in {"model_finished", "answer_received", "session_idle"}
                          else "copilot_answer_timeout")
                raise CopilotTimeout(reason) from error
            finally:
                unsubscribe()
        except JsonRpcError as error:
            details = error.data if isinstance(error.data, dict) else {}
            if details.get("statusCode") in (401, 403):
                raise CopilotAccessDenied() from None
            raise
        finally:
            await client.force_stop()
    return answer.data.content if answer is not None else ""
