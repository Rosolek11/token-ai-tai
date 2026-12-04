from hashlib import sha256
import re

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
ADDRESS = "So11111111111111111111111111111111111111112"


def test_home_serves_web_application() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert "Token AI" in response.text
    assert 'href="/analysis"' in response.text


def test_home_revalidates_and_uses_content_versioned_assets() -> None:
    response = client.get("/")
    assert response.headers["cache-control"] == "no-cache"
    for name in ("styles.css", "translations.js", "i18n.js", "main.js"):
        versioned = re.search(rf'"(/assets/{re.escape(name)}\?v=([a-f0-9]{{16}}))"', response.text)
        assert versioned is not None
        asset = client.get(versioned[1])
        assert asset.status_code == 200
        assert sha256(asset.content).hexdigest().startswith(versioned[2])


def test_analysis_page_serves_address_form() -> None:
    response = client.get("/analysis")
    assert response.status_code == 200
    assert 'id="analysis-form"' in response.text
    assert 'name="subject-type" value="token"' in response.text
    assert 'name="subject-type" value="wallet"' in response.text
    assert 'required minlength="32" maxlength="44"' in response.text
    assert "/assets/analysis-common.js" in response.text
    assert "/assets/analysis.js" in response.text
    assert 'id="report-intro"' in response.text
    assert "/assets/report-intro.js?v=" in response.text


def test_token_report_supports_direct_visits_and_reload() -> None:
    for _ in range(2):
        response = client.get(f"/token/{ADDRESS}")
        assert response.status_code == 200
        assert 'id="loading-state"' in response.text
        assert 'id="error-state"' in response.text
        assert 'id="report-content"' in response.text
        assert 'data-market-value="price_usd"' in response.text
        assert "/assets/token.js" in response.text


def test_invalid_token_route_still_serves_error_capable_interface() -> None:
    response = client.get("/token/not-a-solana-address")
    assert response.status_code == 200
    assert 'id="error-detail"' in response.text


def test_wallet_and_history_pages_have_direct_navigation() -> None:
    wallet = client.get(f"/wallet/{ADDRESS}")
    assert wallet.status_code == 200
    assert 'id="wallet-report"' in wallet.text
    assert 'id="report-intro"' in wallet.text
    assert '/assets/report-intro.js' in wallet.text
    assert 'href="/history"' in wallet.text
    history = client.get("/history")
    assert history.status_code == 200
    assert 'id="report-history-list"' in history.text
    assert 'id="report-intro"' in history.text
    assert 'href="/analysis"' in history.text


def test_wallet_access_only_plays_intro_when_entering_the_tool() -> None:
    assert 'id="report-intro"' not in client.get("/access").text
    assert 'id="report-intro"' in client.get("/access", params={"next": "/analysis"}).text


def test_frontend_assets_are_available() -> None:
    for asset in ("styles.css", "token.css", "report-intro.css", "main.js", "analysis-common.js", "analysis.js", "report-intro.js", "token.js", "logo.png"):
        response = client.get(f"/assets/{asset}")
        assert response.status_code == 200
        assert response.content


def test_client_config_does_not_expose_secrets() -> None:
    response = client.get("/api/client-config")
    assert response.status_code == 200
    assert response.json() == {"apiBaseUrl": app.state.settings.public_api_base_url}
    assert "api_key" not in response.text.lower()


def test_workspace_assets_are_served_and_linked() -> None:
    page = client.get(f"/token/{ADDRESS}").text
    for asset in ("report-workspace.js", "report-workspace.css", "token-lens.js", "token-lens.css", "observatory.css", "screen-motion.js", "screen-motion.css"):
        assert f"/assets/{asset}" in page
        assert client.get(f"/assets/{asset}").status_code == 200


def test_token_report_page_includes_security_and_deep_telemetry_sections() -> None:
    response = client.get(f"/token/{ADDRESS}")
    assert response.status_code == 200
    assert 'id="security-report"' in response.text
    for source in ("rugcheck", "dexscreener", "dextools", "gmgn"):
        assert f'data-security-source="{source}"' in response.text
    for metric in (
        "risk_level",
        "safety_score",
        "normalized_score",
        "mint_authority_active",
        "freeze_authority_active",
        "mutable_metadata",
        "holder_count",
        "top_10_holders_pct",
        "lp_locked_pct",
        "bundled_supply_pct",
    ):
        assert f'data-security-value="{metric}"' in response.text
