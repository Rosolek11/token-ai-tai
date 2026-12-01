from collections import Counter, OrderedDict
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main, provider_http
from app.ai_analysis import AIAnalysisClient, get_ai_client
from app.ai_report import METRICS
from app.listing_data import ListingClient, get_listing_client
from app.local_research import LocalResearchClient, get_local_research_client
from app.market_data import DexScreenerClient, get_dexscreener_client
from app.onchain_data import SolscanClient, get_solscan_client
from app.security_data import SecurityDataClient, get_security_client
from app.trading_activity import GmgnClient, get_gmgn_client

ADDRESS = "So11111111111111111111111111111111111111112"
AI_PATH = f"/api/tokens/{ADDRESS}/ai-analysis"
FIXTURES = Path(__file__).parent / "fixtures"
PRICE_FACT = "market_data.price_usd"


@pytest.mark.parametrize("valid_model_json", [True, False], ids=["report", "invalid-model-json"])
def test_token_analysis_from_address_to_ai_report(valid_model_json, monkeypatch):
    pairs = json.loads((FIXTURES / "dexscreener_solana.json").read_text())
    rugcheck = json.loads((FIXTURES / "rugcheck_solana.json").read_text())
    calls = Counter()
    monkeypatch.setattr(main, "_recent_reports", OrderedDict())
    monkeypatch.setattr(provider_http, "sleep", lambda delay: None)

    def upstream(request: httpx.Request) -> httpx.Response:
        host, path = request.url.host, request.url.path
        calls[host, path] += 1
        if host == "api.dexscreener.com":
            assert path.endswith(f"/solana/{ADDRESS}")
            return httpx.Response(200, json=[] if path.startswith("/orders/") else pairs)
        if host == "api.rugcheck.xyz":
            assert path == f"/v1/tokens/{ADDRESS}/report"
            return httpx.Response(200, json=rugcheck)
        if host == "public-api.dextools.io":
            return httpx.Response(404)
        if host == "openapi.gmgn.ai":
            assert request.url.params["address"] == ADDRESS
            return httpx.Response(200, json={"code": 0, "data": None})
        if host == "pro-api.solscan.io":
            assert path == "/v2.0/token/meta"
            assert request.url.params["address"] == ADDRESS
            return httpx.Response(503)
        if host == "rpc.example.test":
            assert json.loads(request.content)["params"][0] == ADDRESS
            return httpx.Response(200, json={"result": {"value": None}})
        if host == "api.openai.com":
            return mock_model(request)
        pytest.fail(f"Unexpected upstream request to {host}{path}")

    def mock_model(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        facts = json.loads(body["messages"][1]["content"])["facts"]
        assert facts[PRICE_FACT] == {"value": 106.65, "source": "dexscreener"}
        assert facts["sources_status.rugcheck"] == "ok"
        assert facts["sources_status.solscan"] == "unavailable"
        assert facts["sources_status.gmgn"] == "no_data"
        assert facts["source_errors.0.http_status"] == {"value": 503, "source": "solscan"}
        assert "gmgn_activity.sniper_count" not in facts
        assert "onchain_data.supply.ui_amount" not in facts
        assert facts["listing.dex_paid"] == {"value": False, "source": "dexscreener"}

        model_report = {
            "score": 60,
            "summary": "DEX Screener zwrócił cenę. Dane Solscan są niedostępne.",
            "fact_ids": [PRICE_FACT, "sources_status.solscan"],
            "metrics": [
                {
                    "key": key,
                    "score": 60 if key == "price_stability" else None,
                    "rationale": "Odczyt rynkowy." if key == "price_stability" else "Brak danych.",
                    "fact_ids": [PRICE_FACT] if key == "price_stability" else [],
                }
                for key in METRICS
            ],
        }
        content = json.dumps(model_report) if valid_model_json else '{"score":'
        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})

    with httpx.Client(transport=httpx.MockTransport(upstream)) as http_client:
        overrides = {
            get_dexscreener_client: lambda: DexScreenerClient(http_client),
            get_gmgn_client: lambda: GmgnClient(http_client, "test-key"),
            get_solscan_client: lambda: SolscanClient(http_client, "test-key"),
            get_security_client: lambda: SecurityDataClient(http_client),
            get_listing_client: lambda: ListingClient(http_client),
            get_local_research_client: lambda: LocalResearchClient(http_client, "https://rpc.example.test"),
        }
        ai = AIAnalysisClient(http_client, "test-key")
        overrides[get_ai_client] = lambda: ai
        for dependency, override in overrides.items():
            monkeypatch.setitem(main.app.dependency_overrides, dependency, override)

        with TestClient(main.app) as client:
            response = client.post("/analyses/token?allow_partial=true", json={"address": ADDRESS})
            assert response.status_code == 201
            snapshot = response.json()
            assert snapshot["address"] == ADDRESS
            assert snapshot["status"] == "partial"
            assert snapshot["partial"] is True
            assert snapshot["sources_status"] == {
                "dexscreener": "ok",
                "gmgn": "no_data",
                "solscan": "unavailable",
                "rugcheck": "ok",
                "dextools": "no_data",
            }
            assert [
                (error["source"], error["http_status"]) for error in snapshot["source_errors"]
            ] == [("solscan", 503)]
            assert snapshot["gmgn_activity"]["sniper_count"] is None
            assert snapshot["onchain_data"]["supply"]["ui_amount"] is None
            assert snapshot["onchain_data"]["holders"] == []

            response = client.post(AI_PATH, json={"report_id": snapshot["id"]})
            assert response.status_code == 200
            report = response.json()
            saved = client.get(AI_PATH).json()

    assert calls["pro-api.solscan.io", "/v2.0/token/meta"] == 3
    assert calls["api.openai.com", "/v1/chat/completions"] == 1
    if valid_model_json:
        assert report["status"] == "completed"
        assert report["address"] == ADDRESS
        assert report["fact_ids"] == [PRICE_FACT, "sources_status.solscan"]
        assert [metric["key"] for metric in report["metrics"]] == list(METRICS)
        assert saved == report
    else:
        assert report["status"] == "unavailable"
        assert report["rejected"] is True
        assert report["reason"] == "invalid_json"
        assert report["summary"] is None
        assert report["score"] is None
        assert report["metrics"] == []
        assert saved["status"] == "no_data"
