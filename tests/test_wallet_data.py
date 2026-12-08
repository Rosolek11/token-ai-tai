from dataclasses import replace
from datetime import datetime, timezone
import json
from typing import Any, Iterator

import httpx
import pytest
from fastapi.testclient import TestClient

from app import copilot_analysis, github_auth, provider_http
from app.ai_analysis import AIAnalysisClient, AIAnalysisStore, get_ai_client
from app.main import app
from app.source_cache import SourceCache
from app.wallet_data import (
    ASSOCIATED_TOKEN_PROGRAM_ID,
    SPL_TOKEN_PROGRAM_ID,
    SYSTEM_PROGRAM_ID,
    TOKEN_2022_PROGRAM_ID,
    WRAPPED_SOL_MINT,
    SolanaWalletClient,
    get_wallet_client,
)

EXAMPLE_ADDRESS = "7xKXtg2CW87d8V6zXKBq7cM8Y2FPHwzaAkxqEqD7x4rH"
USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
MEME_MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
UNPRICED_MINT = "JEKNVnkbo3jma5nREBBJCDoXFVeKkD56V3xKrvRmWxFG"
JUPITER_V6 = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111"

SIG_SWAP = "5" * 87
SIG_SOL_TRANSFER = "4" * 87
SIG_FAILED_TOKEN = "3" * 87


def build_rpc_and_dex_handler(
    *,
    signatures: list[dict[str, Any]] | None = None,
    tx_details: dict[str, dict[str, Any]] | None = None,
    lamports: int = 2_500_000_000,
    spl_accounts: list[dict[str, Any]] | None = None,
    token2022_accounts: list[dict[str, Any]] | None = None,
    dex_pairs: list[dict[str, Any]] | None = None,
    dex_status: int = 200,
) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    requests_made: list[httpx.Request] = []

    default_sigs = [
        {
            "signature": SIG_SWAP,
            "slot": 301000100,
            "blockTime": 1731870000,
            "err": None,
            "confirmationStatus": "finalized",
        },
        {
            "signature": SIG_SOL_TRANSFER,
            "slot": 301000050,
            "blockTime": 1731866400,
            "err": None,
            "confirmationStatus": "finalized",
        },
        {
            "signature": SIG_FAILED_TOKEN,
            "slot": 301000010,
            "blockTime": 1731862800,
            "err": {"InstructionError": [0, "Custom"]},
            "confirmationStatus": "finalized",
        },
    ]
    default_details = {
        SIG_SWAP: {
            "slot": 301000100,
            "blockTime": 1731870000,
            "meta": {
                "err": None,
                "fee": 15000,
                "innerInstructions": [],
                "logMessages": ["Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 invoke [1]", "Program log: Instruction: Route"],
            },
            "transaction": {
                "message": {
                    "accountKeys": [{"pubkey": EXAMPLE_ADDRESS, "signer": True}],
                    "instructions": [
                        {"programId": COMPUTE_BUDGET, "program": "compute-budget", "parsed": {"type": "setComputeUnitLimit"}},
                        {"programId": JUPITER_V6, "data": "route"},
                    ],
                }
            },
        },
        SIG_SOL_TRANSFER: {
            "slot": 301000050,
            "blockTime": 1731866400,
            "meta": {"err": None, "fee": 5000, "innerInstructions": []},
            "transaction": {
                "message": {
                    "accountKeys": [{"pubkey": EXAMPLE_ADDRESS, "signer": True}],
                    "instructions": [
                        {"programId": SYSTEM_PROGRAM_ID, "program": "system", "parsed": {"type": "transfer"}},
                    ],
                }
            },
        },
        SIG_FAILED_TOKEN: {
            "slot": 301000010,
            "blockTime": 1731862800,
            "meta": {"err": {"InstructionError": [0, "Custom"]}, "fee": 5000, "innerInstructions": []},
            "transaction": {
                "message": {
                    "accountKeys": [{"pubkey": EXAMPLE_ADDRESS, "signer": True}],
                    "instructions": [
                        {"programId": ASSOCIATED_TOKEN_PROGRAM_ID, "program": "spl-associated-token-account", "parsed": {"type": "create"}},
                        {"programId": SPL_TOKEN_PROGRAM_ID, "program": "spl-token", "parsed": {"type": "transferChecked"}},
                    ],
                }
            },
        },
    }
    default_spl = [
        {
            "pubkey": "TokenAcc1",
            "account": {
                "data": {
                    "parsed": {
                        "info": {
                            "mint": USDC_MINT,
                            "tokenAmount": {"amount": "150000000", "decimals": 6, "uiAmount": 150.0},
                        }
                    }
                }
            },
        },
        {
            "pubkey": "TokenAcc2SameMint",
            "account": {
                "data": {
                    "parsed": {
                        "info": {
                            "mint": USDC_MINT,
                            "tokenAmount": {"amount": "50000000", "decimals": 6, "uiAmount": 50.0},
                        }
                    }
                }
            },
        },
        {
            "pubkey": "NftAcc1",
            "account": {
                "data": {
                    "parsed": {
                        "info": {
                            "mint": "1" * 32,
                            "tokenAmount": {"amount": "1", "decimals": 0, "uiAmount": 1.0},
                        }
                    }
                }
            },
        },
        {
            "pubkey": "UnpricedAcc",
            "account": {
                "data": {
                    "parsed": {
                        "info": {
                            "mint": UNPRICED_MINT,
                            "tokenAmount": {"amount": "42000000000", "decimals": 9, "uiAmount": 42.0},
                        }
                    }
                }
            },
        },
    ]
    default_t22 = [
        {
            "pubkey": "T22Acc1",
            "account": {
                "data": {
                    "parsed": {
                        "info": {
                            "mint": MEME_MINT,
                            "tokenAmount": {"amount": "100000000000", "decimals": 5, "uiAmount": 1_000_000.0},
                        }
                    }
                }
            },
        }
    ]
    default_dex = [
        {
            "chainId": "solana",
            "baseToken": {"address": WRAPPED_SOL_MINT, "symbol": "SOL", "name": "Wrapped SOL"},
            "priceUsd": "100.00",
            "liquidity": {"usd": 25000000},
        },
        {
            "chainId": "solana",
            "baseToken": {"address": USDC_MINT, "symbol": "USDC", "name": "USD Coin"},
            "priceUsd": "1.00",
            "liquidity": {"usd": 10000000},
        },
        {
            "chainId": "solana",
            "baseToken": {"address": MEME_MINT, "symbol": "BONK", "name": "Bonk"},
            "priceUsd": "0.00002",
            "liquidity": {"usd": 5000000},
        },
    ]

    sigs_to_use = default_sigs if signatures is None else signatures
    details_to_use = default_details if tx_details is None else tx_details
    spl_to_use = default_spl if spl_accounts is None else spl_accounts
    t22_to_use = default_t22 if token2022_accounts is None else token2022_accounts
    dex_to_use = default_dex if dex_pairs is None else dex_pairs

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        if "dexscreener.com" in request.url.host:
            return httpx.Response(dex_status, json=dex_to_use)

        body = json.loads(request.content.decode("utf-8"))
        if isinstance(body, list):
            out = []
            for entry in body:
                sig = entry["params"][0]
                out.append({"jsonrpc": "2.0", "id": entry["id"], "result": details_to_use.get(sig)})
            return httpx.Response(200, json=out)

        method = body.get("method")
        if method == "getSignaturesForAddress":
            limit = body["params"][1].get("limit", 20)
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": method, "result": sigs_to_use[:limit]})
        if method == "getBalance":
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": method, "result": {"context": {"slot": 301000100}, "value": lamports}},
            )
        if method == "getTokenAccountsByOwner":
            prog = body["params"][1].get("programId")
            rows = spl_to_use if prog == SPL_TOKEN_PROGRAM_ID else t22_to_use if prog == TOKEN_2022_PROGRAM_ID else []
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": method, "result": {"context": {"slot": 301000100}, "value": rows}},
            )
        return httpx.Response(404, json={"error": "unexpected_method"})

    return httpx.MockTransport(handler), requests_made


def test_solana_rpc_wallet_fetches_transactions_assets_valuation_and_behavior_keylessly() -> None:
    transport, requests_made = build_rpc_and_dex_handler()
    private_rpc = "https://rpc.example.internal/?api-key=never-expose-secret"

    with httpx.Client(transport=transport) as http_client:
        wallet_client = SolanaWalletClient(http_client, rpc_url=private_rpc)
        snapshot = wallet_client.fetch_wallet_report(EXAMPLE_ADDRESS)

    assert snapshot.status == "ok"
    assert "never-expose-secret" not in snapshot.model_dump_json()
    assert snapshot.wallet_data.source == "solana_rpc"
    assert snapshot.wallet_data.source_url == f"https://solscan.io/account/{EXAMPLE_ADDRESS}"

    # Transactions & parsed types
    txs = snapshot.wallet_data.transactions
    assert len(txs) == 3
    assert txs[0].signature == SIG_SWAP
    assert txs[0].type == "swap"
    assert txs[0].primary_program == "Jupiter"
    assert txs[0].status == "success"
    assert txs[0].fee_lamports == 15000
    assert txs[0].fee_sol == pytest.approx(0.000015)
    assert txs[0].timestamp == datetime(2024, 11, 17, 19, 0, 0, tzinfo=timezone.utc)

    assert txs[1].type == "sol_transfer"
    assert txs[1].status == "success"

    assert txs[2].type == "transfer_checked"
    assert txs[2].status == "failed"

    # Assets & USD valuation (2.5 SOL @ $100 = $250, 200 USDC @ $1 = $200, 1M BONK @ $0.00002 = $20, 1 NFT, 1 unpriced)
    assets = snapshot.assets
    assert assets.status == "ok"
    assert assets.sol_balance == pytest.approx(2.5)
    assert assets.sol_price_usd == pytest.approx(100.0)
    assert assets.sol_value_usd == pytest.approx(250.0)
    assert assets.fungible_token_count == 3
    assert assets.nft_collectible_count == 1
    assert assets.priced_token_count == 2
    assert assets.unpriced_token_count == 1
    assert assets.tokens_value_usd == pytest.approx(220.0)
    assert assets.total_portfolio_value_usd == pytest.approx(470.0)
    assert assets.valuation_complete is False
    assert assets.top_holding_symbol == "SOL"
    assert assets.tokens[0].symbol == "USDC"
    assert assets.tokens[0].ui_amount == pytest.approx(200.0)
    assert assets.tokens[0].account_count == 2
    assert assets.tokens[1].token_standard == "token_2022"
    assert assets.tokens[2].mint == UNPRICED_MINT
    assert assets.tokens[2].value_usd is None

    # Summary & behavior profile
    summary = snapshot.activity_summary
    assert summary is not None
    assert summary.transaction_count == 3
    assert summary.swap_count == 1
    assert summary.transfer_count == 2
    assert summary.total_fees_lamports == 25000
    assert summary.failure_rate_pct == pytest.approx(33.33)

    behavior = snapshot.behavior
    assert behavior is not None
    assert behavior.transfer_share_pct == pytest.approx(66.67)
    assert behavior.style == "transfer_oriented"
    signal_codes = {sig.code for sig in behavior.signals}
    assert "moderate_failure_rate" in signal_codes
    assert "dex_exposure" in signal_codes
    assert len(requests_made) >= 5


def test_wallet_bounds_limit_and_reports_truncation_explicitly() -> None:
    transport, _ = build_rpc_and_dex_handler()
    with httpx.Client(transport=transport) as http_client:
        oversized = SolanaWalletClient(http_client, limit=500, max_pages=15)
        assert oversized.limit == SolanaWalletClient.MAX_TX_LIMIT
        assert oversized.max_pages == 1

        bounded = SolanaWalletClient(http_client, limit=2)
        report = bounded.fetch_wallet_transactions(EXAMPLE_ADDRESS)

    assert len(report.transactions) == 2
    assert report.transaction_count == 2
    assert report.history_limit.max_transactions == 2
    assert report.history_limit.returned_count == 2
    assert report.history_limit.is_truncated is True
    assert report.history_limit.history_complete is False
    assert "older wallet transactions were not fetched" in report.limit_description


def test_wallet_handles_empty_wallet_and_sparse_transactions_gracefully() -> None:
    transport, _ = build_rpc_and_dex_handler(
        signatures=[],
        tx_details={},
        lamports=0,
        spl_accounts=[],
        token2022_accounts=[],
        dex_pairs=[],
    )
    with httpx.Client(transport=transport) as http_client:
        snapshot = SolanaWalletClient(http_client).fetch_wallet_report(EXAMPLE_ADDRESS)

    assert snapshot.status == "no_data"
    assert snapshot.wallet_data.status == "no_data"
    assert snapshot.wallet_data.transactions == []
    assert snapshot.assets.sol_balance == 0.0
    assert snapshot.assets.fungible_token_count == 0
    assert snapshot.behavior is not None
    assert snapshot.behavior.style == "inactive"

    # Sparse signature when getTransaction batch fails does not invent epoch 0 or fake type
    sparse_transport, _ = build_rpc_and_dex_handler(
        signatures=[{"signature": SIG_SWAP, "blockTime": None}],
        tx_details={},
    )
    with httpx.Client(transport=sparse_transport) as http_client:
        sparse_report = SolanaWalletClient(
            http_client, parse_details=False
        ).fetch_wallet_transactions(EXAMPLE_ADDRESS)

    assert sparse_report.status == "ok"
    assert len(sparse_report.transactions) == 1
    assert sparse_report.transactions[0].timestamp is None
    assert sparse_report.transactions[0].type == "unknown"


@pytest.mark.parametrize(
    ("mode", "expected_status", "expected_reason"),
    [
        ("401", "unauthorized", "access_denied"),
        ("403", "unauthorized", "access_denied"),
        ("429", "rate_limited", "rate_limited"),
        ("rpc_rate_limit", "rate_limited", "rate_limited"),
        ("500", "unavailable", "http_error"),
        ("timeout", "unavailable", "timeout"),
        ("invalid_json", "unavailable", "invalid_payload"),
    ],
)
def test_wallet_handles_rpc_auth_rate_limit_and_errors(
    mode: str, expected_status: str, expected_reason: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(provider_http, "sleep", lambda _: None)
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if mode in {"401", "403", "429", "500"}:
            return httpx.Response(int(mode), json={"error": "failed"})
        if mode == "rpc_rate_limit":
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": 1, "error": {"code": -32005, "message": "Node is behind / rate limit"}},
            )
        if mode == "timeout":
            raise httpx.ReadTimeout("timed out")
        return httpx.Response(200, content="not-json")

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        report = SolanaWalletClient(http_client).fetch_wallet_transactions(EXAMPLE_ADDRESS)

    if mode in ("429", "500"):
        assert calls == 3
    else:
        assert calls == 1
    assert report.status == expected_status
    assert report.reason == expected_reason
    assert report.transactions == []


@pytest.mark.parametrize(
    ("codes", "retry_after", "expected_status", "expected_delays"),
    [
        ([429, 503, 200], "1", "ok", [1.0, 0.3]),
        ([503, 503, 503], None, "unavailable", [0.15, 0.3]),
        ([429], "60", "rate_limited", []),
    ],
)
def test_wallet_retries_transient_http_errors_within_budget(
    codes, retry_after, expected_status, expected_delays, monkeypatch, caplog
) -> None:
    requested = []
    delays = []
    monkeypatch.setattr(provider_http, "sleep", delays.append)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.extensions["timeout"]["read"] == 2.0
        code = codes[len(requested)]
        requested.append(code)
        if code == 200:
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": 1, "result": [{"signature": SIG_SWAP, "blockTime": 1731870000, "err": None}]},
            )
        headers = {"Retry-After": retry_after} if code == 429 and retry_after else {}
        return httpx.Response(code, headers=headers)

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        client = SolanaWalletClient(http_client, parse_details=False)
        report = client.fetch_wallet_transactions(EXAMPLE_ADDRESS)

    assert report.status == expected_status
    assert report.http_status == codes[-1]
    assert requested == codes
    assert delays == expected_delays
    if expected_status != "ok":
        assert report.transactions == []
        assert f"source=solana_rpc code={codes[-1]} attempts={len(codes)}" in caplog.text


def test_wallet_endpoints_cache_and_ai_analysis_integration(monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [0.0]
    cache = SourceCache(clock=lambda: clock[0])
    transport, requests_made = build_rpc_and_dex_handler()

    def override_wallet() -> Iterator[SolanaWalletClient]:
        with httpx.Client(transport=transport) as http_client:
            yield SolanaWalletClient(http_client, cache=cache)

    ai_store = AIAnalysisStore()

    def ai_handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content.decode("utf-8"))
        user_facts = json.loads(payload["messages"][1]["content"])["facts"]
        fact_fields = [f["field"] for f in user_facts]
        assert "assets.sol_balance" in fact_fields
        assert "assets.total_portfolio_value_usd" in fact_fields
        assert "activity_summary.transaction_count" in fact_fields
        content = json.dumps(
            {
                "score": 78,
                "summary": "Portfel posiada wycenioną ekspozycję w SOL i USDC oraz aktywność DEX.",
                "fact_ids": ["assets.sol_balance", "assets.total_portfolio_value_usd"],
            },
            ensure_ascii=False,
        )
        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})

    def override_ai() -> Iterator[AIAnalysisClient]:
        with httpx.Client(transport=httpx.MockTransport(ai_handler)) as ai_http:
            yield AIAnalysisClient(ai_http, None, store=ai_store, openrouter_api_key="test-or-key")

    app.dependency_overrides[get_wallet_client] = override_wallet
    app.dependency_overrides[get_ai_client] = override_ai
    try:
        with TestClient(app) as client:
            # 1. POST /analyses/wallet returns full keyless report (assets + transactions + behavior)
            post_res = client.post("/analyses/wallet", json={"address": EXAMPLE_ADDRESS})
            assert post_res.status_code == 201
            body = post_res.json()
            report_id = body["id"]
            assert body["subject_type"] == "wallet"
            assert body["status"] == "ok"
            assert body["assets"]["sol_balance"] == pytest.approx(2.5)
            assert body["assets"]["total_portfolio_value_usd"] == pytest.approx(470.0)
            assert len(body["transactions"]) == 3
            assert body["behavior"]["style"] == "transfer_oriented"
            initial_calls = len(requests_made)

            # 2. Cached GET endpoints do not trigger extra RPC calls within TTL
            clock[0] = 20.0
            tx_res = client.get(f"/api/wallets/{EXAMPLE_ADDRESS}/transactions")
            assets_res = client.get(f"/api/wallets/{EXAMPLE_ADDRESS}/assets")
            assert tx_res.status_code == 200
            assert assets_res.status_code == 200
            assert assets_res.json()["fungible_token_count"] == 3
            assert len(requests_made) == initial_calls

            # 3. POST /api/wallets/{address}/ai-analysis uses cached report snapshot
            ai_res = client.post(
                f"/api/wallets/{EXAMPLE_ADDRESS}/ai-analysis",
                json={"report_id": report_id},
            )
            assert ai_res.status_code == 200
            ai_body = ai_res.json()
            assert ai_body["status"] == "completed"
            assert ai_body["score"] == 78
            assert ai_body["prompt_version"] == "wallet-v1"
            assert ai_body["address"] == EXAMPLE_ADDRESS
            assert len(requests_made) == initial_calls

            # 4. GET /api/wallets/{address}/ai-analysis returns saved wallet AI result
            saved_ai = client.get(f"/api/wallets/{EXAMPLE_ADDRESS}/ai-analysis")
            assert saved_ai.status_code == 200
            assert saved_ai.json()["score"] == 78

            # 5. Invalid addresses are rejected with 422 INVALID_ADDRESS
            for bad_url in (
                "/api/wallets/invalid-wallet/transactions",
                "/api/wallets/invalid-wallet/assets",
                "/api/wallets/invalid-wallet/ai-analysis",
            ):
                assert client.get(bad_url).status_code == 422
    finally:
        app.dependency_overrides.pop(get_wallet_client, None)
        app.dependency_overrides.pop(get_ai_client, None)


def test_wallet_copilot_oauth_flow_redirects_back_to_wallet(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:
    origin = "http://localhost:8000"
    settings = replace(
        app.state.settings,
        ai_provider="github_copilot",
        public_origin=origin,
        github_oauth_client_id="test-id",
        github_oauth_client_secret="test-secret",
    )
    monkeypatch.setattr(app.state, "settings", settings)
    from app.analysis_history import AnalysisHistoryStore

    store = AnalysisHistoryStore(f"sqlite:///{tmp_path / 'github.db'}")
    monkeypatch.setattr(app.state, "github_sessions", github_auth.GitHubSessions(store.engine))
    monkeypatch.setattr(github_auth, "fetch_profile", lambda token: ("1", "alice"))

    transport, _ = build_rpc_and_dex_handler()
    monkeypatch.setitem(
        app.dependency_overrides,
        get_wallet_client,
        lambda: SolanaWalletClient(httpx.Client(transport=transport)),
    )

    from urllib.parse import parse_qs, urlsplit

    with TestClient(app, base_url=origin) as client:
        login_res = client.get(
            "/api/auth/github/login",
            params={"address": EXAMPLE_ADDRESS, "subject": "wallet"},
            follow_redirects=False,
        )
        state = parse_qs(urlsplit(login_res.headers["location"]).query)["state"][0]
        monkeypatch.setattr(github_auth, "exchange_code", lambda s, c, v: github_auth.GitHubSession(
            "1", "alice", github_auth.GitHubTokens("gho_alice", int(github_auth.time()) + 60),
            int(github_auth.time()) + 60))
        cb_res = client.get(
            "/api/auth/github/callback",
            params={"state": state, "code": "code1"},
            follow_redirects=False,
        )
        assert cb_res.headers["location"] == f"/wallet/{EXAMPLE_ADDRESS}#ai"

        monkeypatch.setattr(
            copilot_analysis,
            "complete",
            lambda token, messages, schema: json.dumps(
                {"score": 85, "summary": "Raport Copilota dla portfela.", "fact_ids": ["assets.sol_balance"]}
            ),
        )
        ai_res = client.post(
            f"/api/wallets/{EXAMPLE_ADDRESS}/ai-analysis",
            headers={"Origin": origin},
        )
        assert ai_res.status_code == 200
        assert ai_res.json()["score"] == 85
