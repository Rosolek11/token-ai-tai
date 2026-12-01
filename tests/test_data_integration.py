"""Data integration tests across RugCheck, DexScreener, GMGN, and Solscan (TAI-34).

Uses deterministic JSON fixtures and httpx.MockTransport exclusively so CI
never calls external networks and never relies on paid API keys.
"""

import json
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.market_data import (
    DexScreenerClient,
    MarketDataError,
    MarketDataTimeout,
    get_dexscreener_client,
)
from app.onchain_data import SolscanClient, get_solscan_client
from app.security_data import SecurityDataClient, get_security_client
from app.trading_activity import GmgnClient, get_gmgn_client
from app.wallet_data import SolanaWalletClient, summarize_wallet_activity

EXAMPLE_SOLANA_ADDRESS = "So11111111111111111111111111111111111111112"
SCENARIOS_DIR = Path(__file__).parent / "fixtures" / "provider_scenarios"
REQUIRED_SCENARIOS = ("success", "missing_field", "http_401", "http_429", "timeout")
TEST_PROVIDERS = ("rugcheck", "dexscreener", "gmgn", "solscan")
PAID_KEY_ENV_VARS = (
    "RUGCHECK_API_KEY",
    "GMGN_API_KEY",
    "SOLSCAN_API_KEY",
    "DEXTOOLS_API_KEY",
    "AI_API_KEY",
    "OPENROUTER_API_KEY",
    "BIRDEYE_API_KEY",
)


def _load_scenarios(provider: str) -> dict[str, Any]:
    path = SCENARIOS_DIR / f"{provider}_scenarios.json"
    return json.loads(path.read_text(encoding="utf-8"))


def _build_response_from_scenario(
    request: httpx.Request, scenario: dict[str, Any], *, body_key: str = "body"
) -> httpx.Response:
    if scenario.get("exception") == "timeout":
        raise httpx.ReadTimeout(scenario.get("detail", "timed out"), request=request)
    status_code = int(scenario["status_code"])
    headers = scenario.get("headers") or {}
    payload = scenario.get(body_key, scenario.get("body"))
    return httpx.Response(status_code, json=payload, headers=headers)


@pytest.fixture(autouse=True)
def ci_offline_and_no_paid_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    """Guarantee tests run without paid keys and without real retry delays."""
    monkeypatch.setattr("app.provider_http.sleep", lambda _: None)
    for env_var in PAID_KEY_ENV_VARS:
        monkeypatch.delenv(env_var, raising=False)


@pytest.mark.parametrize("provider", TEST_PROVIDERS)
def test_fixture_files_cover_all_five_scenarios_for_example_solana_address(
    provider: str,
) -> None:
    data = _load_scenarios(provider)
    assert data["provider"] == provider
    assert data["address"] == EXAMPLE_SOLANA_ADDRESS
    for scenario_name in REQUIRED_SCENARIOS:
        assert scenario_name in data["scenarios"]


# ---------------------------------------------------------------------------
# DexScreener integration scenarios
# ---------------------------------------------------------------------------


def test_dexscreener_success_scenario() -> None:
    scenario = _load_scenarios("dexscreener")["scenarios"]["success"]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        result = DexScreenerClient(http_client).fetch_token_market(
            EXAMPLE_SOLANA_ADDRESS
        )

    assert result.status == "ok"
    assert result.primary_pair_address == "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"
    assert result.price_usd == pytest.approx(106.65)
    assert result.liquidity_usd == pytest.approx(29632649.49)
    assert result.volume_24h_usd == pytest.approx(144375727.36)
    assert result.buys_24h == 1200
    assert result.sells_24h == 980
    assert result.transactions_24h == 2180


def test_dexscreener_missing_field_scenario_preserves_none() -> None:
    scenario = _load_scenarios("dexscreener")["scenarios"]["missing_field"]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        result = DexScreenerClient(http_client).fetch_token_market(
            EXAMPLE_SOLANA_ADDRESS
        )

    assert result.status == "ok"
    assert len(result.pairs) == 1
    assert result.price_usd is None
    assert result.liquidity_usd is None
    assert result.volume_24h_usd is None
    assert result.price_change_24h_percent is None
    assert result.transactions_24h is None


@pytest.mark.parametrize("scenario_name", ["http_401", "http_429"])
def test_dexscreener_http_error_scenarios(scenario_name: str) -> None:
    scenario = _load_scenarios("dexscreener")["scenarios"][scenario_name]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        with pytest.raises(MarketDataError):
            DexScreenerClient(http_client).fetch_token_market(
                EXAMPLE_SOLANA_ADDRESS
            )


def test_dexscreener_timeout_scenario() -> None:
    scenario = _load_scenarios("dexscreener")["scenarios"]["timeout"]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        with pytest.raises(MarketDataTimeout):
            DexScreenerClient(http_client).fetch_token_market(
                EXAMPLE_SOLANA_ADDRESS
            )


# ---------------------------------------------------------------------------
# RugCheck integration scenarios
# ---------------------------------------------------------------------------


def _rugcheck_only_transport(scenario: dict[str, Any]) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if "rugcheck.xyz" in request.url.host:
            return _build_response_from_scenario(request, scenario)
        return httpx.Response(200, json=[])

    return httpx.MockTransport(handler)


def test_rugcheck_success_scenario() -> None:
    scenario = _load_scenarios("rugcheck")["scenarios"]["success"]
    with httpx.Client(transport=_rugcheck_only_transport(scenario)) as http_client:
        report = SecurityDataClient(http_client).fetch_token_security(
            EXAMPLE_SOLANA_ADDRESS
        )

    rugcheck_source = report.sources["rugcheck"]
    assert rugcheck_source.status == "ok"
    assert report.holder_distribution.holder_count == 485210
    assert report.liquidity_security.total_market_liquidity_usd == pytest.approx(
        30632649.49
    )
    assert report.risk_summary.risk_score == pytest.approx(100.0)


def test_rugcheck_missing_field_scenario() -> None:
    scenario = _load_scenarios("rugcheck")["scenarios"]["missing_field"]
    with httpx.Client(transport=_rugcheck_only_transport(scenario)) as http_client:
        report = SecurityDataClient(http_client).fetch_token_security(
            EXAMPLE_SOLANA_ADDRESS
        )

    rugcheck_source = report.sources["rugcheck"]
    assert rugcheck_source.status in {"ok", "no_data"}
    assert report.holder_distribution.holder_count is None
    assert report.liquidity_security.total_market_liquidity_usd is None


@pytest.mark.parametrize(
    ("scenario_name", "expected_status", "expected_reason"),
    [
        ("http_401", 401, "access_denied"),
        ("http_429", 429, "rate_limited"),
        ("timeout", None, "timeout"),
    ],
)
def test_rugcheck_error_scenarios(
    scenario_name: str, expected_status: int | None, expected_reason: str
) -> None:
    scenario = _load_scenarios("rugcheck")["scenarios"][scenario_name]
    with httpx.Client(transport=_rugcheck_only_transport(scenario)) as http_client:
        report = SecurityDataClient(http_client).fetch_token_security(
            EXAMPLE_SOLANA_ADDRESS
        )

    rugcheck_source = report.sources["rugcheck"]
    assert rugcheck_source.status == "unavailable"
    assert rugcheck_source.http_status == expected_status
    assert rugcheck_source.reason == expected_reason


# ---------------------------------------------------------------------------
# GMGN integration scenarios
# ---------------------------------------------------------------------------


def test_gmgn_success_scenario() -> None:
    scenario = _load_scenarios("gmgn")["scenarios"]["success"]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        result = GmgnClient(http_client, api_key="ci-mock-gmgn-key").fetch_activity(
            EXAMPLE_SOLANA_ADDRESS
        )

    assert result.status == "ok"
    assert result.sniper_count == 3


def test_gmgn_missing_field_scenario() -> None:
    scenario = _load_scenarios("gmgn")["scenarios"]["missing_field"]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        result = GmgnClient(http_client, api_key="ci-mock-gmgn-key").fetch_activity(
            EXAMPLE_SOLANA_ADDRESS
        )

    assert result.status == "no_data"
    assert result.sniper_count is None


@pytest.mark.parametrize(
    ("scenario_name", "expected_status", "expected_http", "expected_reason"),
    [
        ("http_401", "unauthorized", 401, None),
        ("http_429", "rate_limited", 429, None),
        ("timeout", "unavailable", None, "timeout"),
    ],
)
def test_gmgn_error_scenarios(
    scenario_name: str,
    expected_status: str,
    expected_http: int | None,
    expected_reason: str | None,
) -> None:
    scenario = _load_scenarios("gmgn")["scenarios"][scenario_name]
    transport = httpx.MockTransport(
        lambda req: _build_response_from_scenario(req, scenario)
    )
    with httpx.Client(transport=transport) as http_client:
        result = GmgnClient(http_client, api_key="ci-mock-gmgn-key").fetch_activity(
            EXAMPLE_SOLANA_ADDRESS
        )

    assert result.status == expected_status
    if expected_http is not None:
        assert result.http_status == expected_http
    if expected_reason is not None:
        assert result.reason == expected_reason


# ---------------------------------------------------------------------------
# Solscan integration scenarios (token on-chain + wallet transactions)
# ---------------------------------------------------------------------------


def _solscan_transport(scenario: dict[str, Any]) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if scenario.get("exception") == "timeout":
            raise httpx.ReadTimeout(scenario.get("detail", "timed out"), request=request)
        if int(scenario["status_code"]) != 200:
            return _build_response_from_scenario(request, scenario)
        path = request.url.path
        if "token/meta" in path:
            return _build_response_from_scenario(request, scenario, body_key="meta")
        if "token/holders" in path:
            return _build_response_from_scenario(request, scenario, body_key="holders")
        if "account/transactions" in path:
            return _build_response_from_scenario(
                request, scenario, body_key="wallet_transactions"
            )
        return httpx.Response(404, json={"success": False})

    return httpx.MockTransport(handler)


def test_solscan_token_and_wallet_success_scenario() -> None:
    scenario = _load_scenarios("solscan")["scenarios"]["success"]
    with httpx.Client(transport=_solscan_transport(scenario)) as http_client:
        onchain = SolscanClient(
            http_client, api_key="ci-mock-solscan-key"
        ).fetch_token_onchain(EXAMPLE_SOLANA_ADDRESS)

    rpc_transport = httpx.MockTransport(
        lambda req: httpx.Response(
            200,
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "result": [
                    {
                        "signature": "5" * 87,
                        "slot": 300000001,
                        "blockTime": 1731870000,
                        "err": None,
                        "type": "transfer",
                    }
                ],
            },
        )
    )
    with httpx.Client(transport=rpc_transport) as wallet_http:
        wallet = SolanaWalletClient(
            wallet_http, parse_details=False
        ).fetch_wallet_transactions(EXAMPLE_SOLANA_ADDRESS)

    assert onchain.status == "ok"
    assert onchain.metadata.symbol == "SOL"
    assert onchain.holder_count == 485210
    assert len(onchain.holders) == 1

    assert wallet.status == "ok"
    assert len(wallet.transactions) == 1
    assert wallet.transactions[0].type == "transfer"
    summary = summarize_wallet_activity(wallet)
    assert summary is not None
    assert summary.transaction_count == 1


def test_solscan_token_and_wallet_missing_field_scenario() -> None:
    scenario = _load_scenarios("solscan")["scenarios"]["missing_field"]
    with httpx.Client(transport=_solscan_transport(scenario)) as http_client:
        onchain = SolscanClient(
            http_client, api_key="ci-mock-solscan-key"
        ).fetch_token_onchain(EXAMPLE_SOLANA_ADDRESS)

    rpc_sparse = httpx.MockTransport(
        lambda req: httpx.Response(
            200,
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "result": [{"signature": "5" * 87, "blockTime": None}],
            },
        )
    )
    with httpx.Client(transport=rpc_sparse) as wallet_http:
        wallet = SolanaWalletClient(
            wallet_http, parse_details=False
        ).fetch_wallet_transactions(EXAMPLE_SOLANA_ADDRESS)

    assert onchain.status in {"ok", "partial", "no_data"}
    assert onchain.metadata.symbol is None
    assert onchain.holder_count is None
    assert onchain.holders == []

    assert wallet.status == "ok"
    assert len(wallet.transactions) == 1
    assert wallet.transactions[0].timestamp is None
    assert wallet.transactions[0].type == "unknown"


@pytest.mark.parametrize(
    ("scenario_name", "expected_status", "expected_http", "expected_reason"),
    [
        ("http_401", "unauthorized", 401, None),
        ("http_429", "rate_limited", 429, None),
        ("timeout", "unavailable", None, "timeout"),
    ],
)
def test_solscan_token_and_wallet_error_scenarios(
    scenario_name: str,
    expected_status: str,
    expected_http: int | None,
    expected_reason: str | None,
) -> None:
    scenario = _load_scenarios("solscan")["scenarios"][scenario_name]
    with httpx.Client(transport=_solscan_transport(scenario)) as http_client:
        onchain = SolscanClient(
            http_client, api_key="ci-mock-solscan-key"
        ).fetch_token_onchain(EXAMPLE_SOLANA_ADDRESS)
        wallet = SolanaWalletClient(
            http_client, parse_details=False
        ).fetch_wallet_transactions(EXAMPLE_SOLANA_ADDRESS)

    for result in (onchain, wallet):
        assert result.status == expected_status
        if expected_http is not None:
            assert result.http_status == expected_http
        if expected_reason is not None:
            assert result.reason == expected_reason


# ---------------------------------------------------------------------------
# End-to-end combined API integration without paid keys
# ---------------------------------------------------------------------------


def test_combined_token_endpoint_degrades_gracefully_on_provider_failures() -> None:
    dex_success = _load_scenarios("dexscreener")["scenarios"]["success"]
    rugcheck_timeout = _load_scenarios("rugcheck")["scenarios"]["timeout"]
    gmgn_429 = _load_scenarios("gmgn")["scenarios"]["http_429"]
    solscan_401 = _load_scenarios("solscan")["scenarios"]["http_401"]

    dex_http = httpx.Client(
        transport=httpx.MockTransport(
            lambda req: _build_response_from_scenario(req, dex_success)
        )
    )
    sec_http = httpx.Client(transport=_rugcheck_only_transport(rugcheck_timeout))
    gmgn_http = httpx.Client(
        transport=httpx.MockTransport(
            lambda req: _build_response_from_scenario(req, gmgn_429)
        )
    )
    solscan_http = httpx.Client(transport=_solscan_transport(solscan_401))

    app.dependency_overrides[get_dexscreener_client] = lambda: DexScreenerClient(dex_http)
    app.dependency_overrides[get_security_client] = lambda: SecurityDataClient(sec_http)
    app.dependency_overrides[get_gmgn_client] = lambda: GmgnClient(
        gmgn_http, api_key="ci-mock-gmgn-key"
    )
    app.dependency_overrides[get_solscan_client] = lambda: SolscanClient(
        solscan_http, api_key="ci-mock-solscan-key"
    )

    try:
        client = TestClient(app)
        response = client.post(
            "/analyses/token",
            json={"address": EXAMPLE_SOLANA_ADDRESS},
            params={"allow_partial": "true"},
        )
        assert response.status_code == 201
        body = response.json()
        assert body["address"] == EXAMPLE_SOLANA_ADDRESS
        assert body["market_data"]["status"] == "ok"
        assert body["gmgn_activity"]["status"] == "rate_limited"
        assert body["onchain_data"]["status"] == "unauthorized"
        assert body["partial"] is True
    finally:
        for dep in (
            get_dexscreener_client,
            get_security_client,
            get_gmgn_client,
            get_solscan_client,
        ):
            app.dependency_overrides.pop(dep, None)
        for http_client in (dex_http, sec_http, gmgn_http, solscan_http):
            http_client.close()
