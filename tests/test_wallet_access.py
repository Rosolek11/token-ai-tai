from base64 import b64encode
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from nacl.signing import SigningKey

from app import wallet_access
from app.analysis_history import AnalysisHistoryStore
from app.main import app
from scripts.smoke_test import sign_in, wallet_address

pytestmark = pytest.mark.wallet_login
ORIGIN = "https://token-ai.example"
HEADERS = {"Origin": ORIGIN}
AUTH = "/api/auth/wallet"
ADDRESS = "So11111111111111111111111111111111111111112"


@pytest.fixture
def browser(monkeypatch, tmp_path):
    database_url = f"sqlite:///{(tmp_path / 'wallet.db').as_posix()}"
    store = AnalysisHistoryStore(database_url)
    monkeypatch.setattr(app.state, "settings", replace(app.state.settings, public_origin=ORIGIN, wallet_auth_required=True))
    monkeypatch.setattr(app.state, "wallet_access", wallet_access.WalletAccess(store.engine))
    with TestClient(app, base_url=ORIGIN) as client:
        yield client


def test_login_gates_tool_pages_and_api_but_xyz_is_only_a_preview(browser):
    for path in ("/analysis", "/history", f"/token/{ADDRESS}", f"/wallet/{ADDRESS}"):
        assert browser.get(path, follow_redirects=False).headers["location"].startswith(ORIGIN + "/access?next=")
    for path in ("/analyses/history", f"/api/tokens/{ADDRESS}/security", f"/api/wallets/{ADDRESS}/assets"):
        assert browser.get(path).status_code == 401
    assert browser.get("/access").status_code == 200
    membership = browser.get(AUTH + "/session").json()["membership"]
    assert membership["status"] == "planned" and membership["token"] == "XYZ"
    assert [(tier["minUsd"], tier["usesPerWeek"]) for tier in membership["tiers"]] == [(25,5),(40,10),(80,30),(150,60),(300,100)]
    sign_in(browser, HEADERS)
    assert browser.get("/analysis").headers["cache-control"] == "no-store"
    assert browser.get("/history").status_code == 200
    assert browser.post("/analyses/token", json={"address":"invalid"}, headers=HEADERS).status_code == 422
    assert browser.post("/analyses/token", json={"address":"invalid"}).status_code == 403
    assert browser.post(AUTH + "/logout", headers=HEADERS).status_code == 204
    assert browser.get("/analyses/history").status_code == 401


def test_nonce_is_browser_bound_single_use_and_requires_exact_signature(browser):
    signer = SigningKey.generate()
    address = wallet_address(bytes(signer.verify_key))
    assert browser.post(AUTH + "/challenge", json={"address":address}).status_code == 403

    def new_challenge():
        return browser.post(AUTH + "/challenge", json={"address":address}, headers=HEADERS).json()

    def proof(challenge, message):
        return {"address":address, "nonce":challenge["nonce"],
                "signature":b64encode(signer.sign(message.encode()).signature).decode()}

    challenge = new_challenge()
    assert ORIGIN in challenge["message"] and address in challenge["message"]
    with TestClient(app, base_url=ORIGIN) as other:
        assert other.post(AUTH + "/verify", json=proof(challenge, challenge["message"]), headers=HEADERS).status_code == 401
    assert browser.post(AUTH + "/verify", json=proof(challenge, "wrong message"), headers=HEADERS).json()["detail"] == "WALLET_SIGNATURE_INVALID"
    assert browser.post(AUTH + "/verify", json=proof(challenge, challenge["message"]), headers=HEADERS).status_code == 401
    challenge = new_challenge()
    payload = proof(challenge, challenge["message"])
    response = browser.post(AUTH + "/verify", json=payload, headers=HEADERS)
    assert response.json() == {"address":address}
    assert any("Secure" in cookie and "HttpOnly" in cookie and cookie.startswith(wallet_access.SESSION + "=")
               for cookie in response.headers.get_list("set-cookie"))
    assert browser.post(AUTH + "/verify", json=payload, headers=HEADERS).status_code == 401


def test_wallet_session_survives_restart_until_expiration_and_logout(browser, monkeypatch):
    clock = [1_800_000_000]
    monkeypatch.setattr(wallet_access, "time", lambda: clock[0])
    assert browser.get(AUTH + "/github").status_code == 401
    sign_in(browser, HEADERS)
    key = browser.cookies.get(wallet_access.SESSION)
    address = browser.get(AUTH + "/session").json()["address"]
    engine = app.state.wallet_access.engine
    engine.dispose()
    reopened = AnalysisHistoryStore(str(engine.url))
    monkeypatch.setattr(app.state, "wallet_access", wallet_access.WalletAccess(reopened.engine))
    clock[0] += 9 * 60 * 60
    assert browser.get(AUTH + "/session").json()["address"] == address
    assert browser.get(AUTH + "/github").json() == {"login": None}
    assert browser.post(AUTH + "/logout", headers=HEADERS).status_code == 204
    assert app.state.wallet_access.session_address(key) is None
    sign_in(browser, HEADERS)
    clock[0] += wallet_access.SESSION_TTL
    assert browser.get(AUTH + "/session").json()["address"] is None
