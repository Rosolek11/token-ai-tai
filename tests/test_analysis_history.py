"""Tests for persistent analysis history storage and paginated GET endpoint (TAI-30)."""

from collections.abc import Iterator
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient

from app.analysis_history import AnalysisHistoryStore, get_history_store
from app.main import app
from app.market_data import DexScreenerClient, get_dexscreener_client
from app.onchain_data import SolscanClient, get_solscan_client
from app.security_data import SecurityDataClient, get_security_client
from app.trading_activity import GmgnClient, get_gmgn_client
from app.wallet_data import SolanaWalletClient, get_wallet_client

EXAMPLE_SOLANA_ADDRESS = "So11111111111111111111111111111111111111112"
SECOND_SOLANA_ADDRESS = "JEKNVnkbo3jma5nREBBJCDoXFVeKkD56V3xKrvRmWxFG"
FIXTURES_DIR = Path(__file__).parent / "fixtures"

client = TestClient(app)


def _load_fixture(name: str) -> object:
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


@pytest.fixture
def isolated_history_store(tmp_path: Path) -> Iterator[tuple[AnalysisHistoryStore, Path]]:
    db_file = tmp_path / "history.db"
    store = AnalysisHistoryStore(f"sqlite:///{db_file.as_posix()}")
    app.dependency_overrides[get_history_store] = lambda: store
    try:
        yield store, db_file
    finally:
        app.dependency_overrides.pop(get_history_store, None)
        store.close()


def _override_token_providers(
    *,
    market_payload: object,
    solscan_api_key: str | None = None,
    gmgn_api_key: str | None = None,
    rugcheck_api_key: str | None = None,
) -> list[httpx.Client]:
    dex_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json=market_payload))
    )
    gmgn_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"data": {}}))
    )
    sec_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={}))
    )
    solscan_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"data": {}}))
    )

    app.dependency_overrides[get_dexscreener_client] = lambda: DexScreenerClient(dex_client)
    app.dependency_overrides[get_gmgn_client] = lambda: GmgnClient(
        gmgn_client, api_key=gmgn_api_key
    )
    app.dependency_overrides[get_security_client] = lambda: SecurityDataClient(
        sec_client, rugcheck_api_key=rugcheck_api_key
    )
    app.dependency_overrides[get_solscan_client] = lambda: SolscanClient(
        solscan_client, api_key=solscan_api_key
    )
    return [dex_client, gmgn_client, sec_client, solscan_client]


def _clear_provider_overrides(clients: list[httpx.Client]) -> None:
    for dep in (
        get_dexscreener_client,
        get_gmgn_client,
        get_security_client,
        get_solscan_client,
        get_wallet_client,
    ):
        app.dependency_overrides.pop(dep, None)
    for http_client in clients:
        http_client.close()


def test_history_handles_empty_database(
    isolated_history_store: tuple[AnalysisHistoryStore, Path],
) -> None:
    response = client.get("/analyses/history")
    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 0,
        "page": 1,
        "page_size": 20,
        "total_pages": 0,
        "has_next": False,
        "has_prev": False,
    }


def _wallet_rpc_transport(
    signatures: list[dict[str, object]],
    *,
    lamports: int = 0,
) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if "dexscreener.com" in request.url.host:
            return httpx.Response(200, json=[])
        body = json.loads(request.content.decode("utf-8"))
        if isinstance(body, list):
            return httpx.Response(200, json=[])
        method = body.get("method")
        if method == "getSignaturesForAddress":
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": signatures})
        if method == "getBalance":
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {"value": lamports}})
        if method == "getTokenAccountsByOwner":
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {"value": []}})
        return httpx.Response(404, json={})

    return httpx.MockTransport(handler)


def test_token_and_wallet_analyses_saved_for_example_solana_address(
    isolated_history_store: tuple[AnalysisHistoryStore, Path],
) -> None:
    market_payload = _load_fixture("dexscreener_solana.json")

    http_clients = _override_token_providers(market_payload=market_payload)
    wallet_http = httpx.Client(
        transport=_wallet_rpc_transport(
            [{"signature": "5" * 87, "blockTime": 1731870000, "err": None}],
            lamports=1_000_000_000,
        )
    )
    http_clients.append(wallet_http)
    app.dependency_overrides[get_wallet_client] = lambda: SolanaWalletClient(wallet_http)

    try:
        token_resp = client.post("/analyses/token", json={"address": EXAMPLE_SOLANA_ADDRESS})
        assert token_resp.status_code == 201
        token_body = token_resp.json()

        wallet_resp = client.post("/analyses/wallet", json={"address": EXAMPLE_SOLANA_ADDRESS})
        assert wallet_resp.status_code == 201
        wallet_body = wallet_resp.json()

        history_resp = client.get("/analyses/history")
        assert history_resp.status_code == 200
        history = history_resp.json()

        assert history["total"] == 2
        assert history["page"] == 1
        assert history["total_pages"] == 1
        assert history["has_next"] is False
        assert history["has_prev"] is False
        assert len(history["items"]) == 2

        # Newest entry first (wallet analysis ran after token analysis).
        first, second = history["items"]
        assert first["report_id"] == wallet_body["id"]
        assert first["address"] == EXAMPLE_SOLANA_ADDRESS
        assert first["subject_type"] == "wallet"
        assert first["status"] == wallet_body["status"]
        assert datetime.fromisoformat(first["created_at"]) == datetime.fromisoformat(
            wallet_body["created_at"]
        )

        assert second["report_id"] == token_body["id"]
        assert second["address"] == EXAMPLE_SOLANA_ADDRESS
        assert second["subject_type"] == "token"
        assert second["status"] == token_body["status"]
        assert datetime.fromisoformat(second["created_at"]) == datetime.fromisoformat(
            token_body["created_at"]
        )
    finally:
        _clear_provider_overrides(http_clients)


def test_history_records_no_data_status(
    isolated_history_store: tuple[AnalysisHistoryStore, Path],
) -> None:
    http_clients = _override_token_providers(market_payload=[])
    wallet_http = httpx.Client(transport=_wallet_rpc_transport([], lamports=0))
    http_clients.append(wallet_http)
    app.dependency_overrides[get_wallet_client] = lambda: SolanaWalletClient(wallet_http)

    try:
        token_resp = client.post("/analyses/token", json={"address": EXAMPLE_SOLANA_ADDRESS})
        assert token_resp.status_code == 201
        assert token_resp.json()["status"] == "no_data"

        wallet_resp = client.post("/analyses/wallet", json={"address": EXAMPLE_SOLANA_ADDRESS})
        assert wallet_resp.status_code == 201
        assert wallet_resp.json()["status"] == "no_data"

        history = client.get("/analyses/history").json()
        assert history["total"] == 2
        assert {item["status"] for item in history["items"]} == {"no_data"}
    finally:
        _clear_provider_overrides(http_clients)


def test_history_pagination_and_filters(
    isolated_history_store: tuple[AnalysisHistoryStore, Path],
) -> None:
    store, _ = isolated_history_store
    for index in range(5):
        store.save(
            report_id=f"00000000-0000-0000-0000-00000000000{index}",
            address=EXAMPLE_SOLANA_ADDRESS if index % 2 == 0 else SECOND_SOLANA_ADDRESS,
            subject_type="token" if index % 2 == 0 else "wallet",
            created_at=datetime(2026, 12, 1, 10, index, 0, tzinfo=timezone.utc),
            status="ok" if index != 3 else "no_data",
        )

    page1 = client.get("/analyses/history", params={"page": 1, "page_size": 2})
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 5
    assert body1["page"] == 1
    assert body1["page_size"] == 2
    assert body1["total_pages"] == 3
    assert body1["has_prev"] is False
    assert body1["has_next"] is True
    assert [item["report_id"] for item in body1["items"]] == [
        "00000000-0000-0000-0000-000000000004",
        "00000000-0000-0000-0000-000000000003",
    ]

    page2 = client.get("/analyses/history", params={"page": 2, "page_size": 2}).json()
    assert page2["has_prev"] is True
    assert page2["has_next"] is True
    assert [item["report_id"] for item in page2["items"]] == [
        "00000000-0000-0000-0000-000000000002",
        "00000000-0000-0000-0000-000000000001",
    ]

    page3 = client.get("/analyses/history", params={"page": 3, "page_size": 2}).json()
    assert page3["has_prev"] is True
    assert page3["has_next"] is False
    assert [item["report_id"] for item in page3["items"]] == [
        "00000000-0000-0000-0000-000000000000",
    ]

    beyond = client.get("/analyses/history", params={"page": 4, "page_size": 2}).json()
    assert beyond["items"] == []
    assert beyond["has_next"] is False
    assert beyond["has_prev"] is True

    only_wallets = client.get(
        "/analyses/history", params={"subject_type": "wallet", "address": SECOND_SOLANA_ADDRESS}
    ).json()
    assert only_wallets["total"] == 2
    assert all(item["subject_type"] == "wallet" for item in only_wallets["items"])
    assert all(item["address"] == SECOND_SOLANA_ADDRESS for item in only_wallets["items"])

    bad_page = client.get("/analyses/history", params={"page": 0})
    assert bad_page.status_code == 422
    bad_size = client.get("/analyses/history", params={"page_size": 101})
    assert bad_size.status_code == 422
    bad_address = client.get("/analyses/history", params={"address": "not-a-solana-address"})
    assert bad_address.status_code == 422


def test_history_never_persists_api_keys_or_private_wallet_data(
    isolated_history_store: tuple[AnalysisHistoryStore, Path],
) -> None:
    _, db_file = isolated_history_store
    secret_solscan_key = "SUPER_SECRET_SOLSCAN_API_KEY_987654"
    secret_gmgn_key = "SUPER_SECRET_GMGN_API_KEY_123456"
    secret_rugcheck_key = "SUPER_SECRET_RUGCHECK_KEY_654321"
    private_wallet_marker = "PRIVATE_SEED_PHRASE_DO_NOT_STORE"

    http_clients = _override_token_providers(
        market_payload=_load_fixture("dexscreener_solana.json"),
        solscan_api_key=secret_solscan_key,
        gmgn_api_key=secret_gmgn_key,
        rugcheck_api_key=secret_rugcheck_key,
    )
    wallet_http = httpx.Client(
        transport=_wallet_rpc_transport(
            [
                {
                    "signature": "5fakeSignature1111111111111111111111111111111111111",
                    "blockTime": 1730000000,
                    "err": None,
                    "memo": private_wallet_marker,
                }
            ],
            lamports=500_000_000,
        )
    )
    http_clients.append(wallet_http)
    app.dependency_overrides[get_wallet_client] = lambda: SolanaWalletClient(
        wallet_http, rpc_url=f"https://rpc.example.test/?api-key={secret_solscan_key}"
    )

    try:
        assert (
            client.post("/analyses/token", json={"address": EXAMPLE_SOLANA_ADDRESS}).status_code
            == 201
        )
        assert (
            client.post("/analyses/wallet", json={"address": EXAMPLE_SOLANA_ADDRESS}).status_code
            == 201
        )

        # Verify schema columns strictly contain only public metadata fields.
        with sqlite3.connect(db_file) as conn:
            columns = {row[1] for row in conn.execute("PRAGMA table_info(analysis_history)")}
        assert columns == {"id", "report_id", "address", "subject_type", "created_at", "status", "github_user_id"}

        # Scan raw database bytes to guarantee no secret or private wallet payload leaked.
        raw_db_bytes = db_file.read_bytes()
        for forbidden in (
            secret_solscan_key,
            secret_gmgn_key,
            secret_rugcheck_key,
            private_wallet_marker,
            "5fakeSignature1111111111111111111111111111111111111",
        ):
            assert forbidden.encode("utf-8") not in raw_db_bytes
    finally:
        _clear_provider_overrides(http_clients)


def test_history_persists_across_store_restart(tmp_path: Path) -> None:
    db_file = tmp_path / "restart_persistence.db"
    database_url = f"sqlite:///{db_file.as_posix()}"

    http_clients = _override_token_providers(
        market_payload=_load_fixture("dexscreener_solana.json")
    )
    wallet_http = httpx.Client(
        transport=_wallet_rpc_transport(
            [{"signature": "5" * 87, "blockTime": 1731870000, "err": None}],
            lamports=1_000_000_000,
        )
    )
    http_clients.append(wallet_http)
    app.dependency_overrides[get_wallet_client] = lambda: SolanaWalletClient(wallet_http)

    store_before_restart = AnalysisHistoryStore(database_url)
    app.dependency_overrides[get_history_store] = lambda: store_before_restart

    try:
        token_resp = client.post("/analyses/token", json={"address": EXAMPLE_SOLANA_ADDRESS})
        wallet_resp = client.post("/analyses/wallet", json={"address": EXAMPLE_SOLANA_ADDRESS})
        assert token_resp.status_code == 201
        assert wallet_resp.status_code == 201
        token_id = token_resp.json()["id"]
        wallet_id = wallet_resp.json()["id"]
    finally:
        _clear_provider_overrides(http_clients)
        app.dependency_overrides.pop(get_history_store, None)
        store_before_restart.close()

    # Simulate application restart by creating a brand-new store pointing to the same DB file.
    store_after_restart = AnalysisHistoryStore(database_url)
    app.dependency_overrides[get_history_store] = lambda: store_after_restart
    try:
        response = client.get("/analyses/history", params={"page": 1, "page_size": 10})
        assert response.status_code == 200
        body = response.json()
        assert body["total"] == 2
        assert [item["report_id"] for item in body["items"]] == [wallet_id, token_id]
        assert body["items"][0]["subject_type"] == "wallet"
        assert body["items"][1]["subject_type"] == "token"
        assert all(item["address"] == EXAMPLE_SOLANA_ADDRESS for item in body["items"])
    finally:
        app.dependency_overrides.pop(get_history_store, None)
        store_after_restart.close()
