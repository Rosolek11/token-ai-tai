from dataclasses import replace

import pytest

from app.main import app


@pytest.fixture(autouse=True)
def existing_tool_contract(request, monkeypatch):
    """Keep provider/route fixtures independent of wallet login."""
    if request.node.get_closest_marker("wallet_login") is None:
        monkeypatch.setattr(app.state, "settings", replace(app.state.settings, wallet_auth_required=False))


def pytest_configure(config):
    config.addinivalue_line("markers", "wallet_login: exercise the required wallet login flow")
