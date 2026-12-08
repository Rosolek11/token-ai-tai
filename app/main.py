from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from hmac import compare_digest
from pathlib import Path
from threading import Lock
from time import monotonic
from typing import Literal
from urllib.parse import urlencode, urlsplit
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from app.trading_activity import GmgnActivity, GmgnClient, get_gmgn_client
from app.config import Settings
from app.migrations import check_database_readiness
from app import github_auth, wallet_access
from app.ai_providers import ProviderManager, provider_keys
from app.event_log import correlate, protect_transport_logs
from app.ai_analysis import AIAnalysisClient, AIAnalysisResult, get_ai_client
from app.analysis_history import (
    AnalysisHistoryPage,
    AnalysisHistoryStore,
    SubjectType,
    get_history_store,
)
from app.local_research import LocalResearchClient, get_local_research_client
from app.listing_data import ListingClient, ListingStatus, get_listing_client
from app.market_data import (
    DexScreenerClient,
    MarketDataError,
    MarketDataTimeout,
    TokenMarketData,
    get_dexscreener_client,
)
from app.onchain_data import (
    SolscanClient,
    TokenOnChainData,
    get_solscan_client,
)
from app.security_data import (
    SecurityDataClient,
    TokenSecurityData,
    get_security_client,
)
from app.source_cache import SourceCache
from app.source_data import (
    DEFAULT_PROVIDER_TIMEOUT,
    SourceError,
    combine_token_sources,
)
from app.wallet_data import (
    SolanaWalletClient,
    SolscanWalletClient,
    WalletActivitySummary,
    WalletAssetsData,
    WalletBehaviorProfile,
    WalletDataStatus,
    WalletHistoryLimit,
    WalletTransaction,
    WalletTransactionsData,
    get_wallet_client,
    summarize_wallet_activity,
)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

app = FastAPI(
    title="Token AI API",
    version="0.1.0",
    description="API MVP do analizy adresow Solany. Wyniki sa przeslankami, nie porada inwestycyjna.",
)
app.state.settings = Settings.from_env()
app.state.history_store = AnalysisHistoryStore(app.state.settings.database_url)
app.state.source_cache = SourceCache()
app.state.github_sessions = github_auth.GitHubSessions(app.state.history_store.engine)
app.state.ai_providers = ProviderManager(
    retries=app.state.settings.ai_retries,
    requests_per_minute=app.state.settings.ai_requests_per_minute,
    allow_paid_fallback=app.state.settings.ai_allow_paid_fallback,
)
protect_transport_logs()
app.state.wallet_access = wallet_access.WalletAccess(app.state.history_store.engine)
app.include_router(github_auth.router)
app.include_router(wallet_access.router)
app.middleware("http")(wallet_access.protect_tools)
app.middleware("http")(correlate)
app.mount("/assets", StaticFiles(directory=FRONTEND_DIR), name="assets")
_recent_reports: OrderedDict = OrderedDict()
_report_lock = Lock()
REPORT_TTL_SECONDS = 300
REPORT_CACHE_SIZE = 64


def validate_solana_address(address: str) -> None:
    try:
        wallet_access.public_key(address)
    except ValueError as error:
        raise HTTPException(status_code=422, detail="INVALID_ADDRESS") from error


class AnalysisRequest(BaseModel):
    address: str = Field(
        min_length=32,
        max_length=44,
        description="Adres Solana w Base58, ktory po zdekodowaniu ma dokladnie 32 bajty.",
    )

    @field_validator("address")
    @classmethod
    def validate_address(cls, address: str) -> str:
        validate_solana_address(address)
        return address


class AnalysisResponse(BaseModel):
    id: str
    subject_type: str
    address: str
    created_at: datetime
    disclaimer: str


class WalletReportResponse(AnalysisResponse):
    status: WalletDataStatus = "ok"
    copilot_enabled: bool = False
    wallet_data: WalletTransactionsData
    assets: WalletAssetsData | None = None
    transactions: list[WalletTransaction] = Field(default_factory=list)
    history_limit: WalletHistoryLimit
    activity_summary: WalletActivitySummary | None = None
    behavior: WalletBehaviorProfile | None = None
    sources_status: dict[str, str] = Field(default_factory=dict)


class TokenReportResponse(AnalysisResponse):
    status: Literal["ok", "partial", "no_data", "unavailable"] = "ok"
    partial: bool = False
    copilot_enabled: bool = False
    market_data: TokenMarketData
    gmgn_activity: GmgnActivity
    security_data: TokenSecurityData | None = None
    onchain_data: TokenOnChainData | None = None
    sources_status: dict[str, str] = Field(default_factory=dict)
    source_errors: list[SourceError] = Field(default_factory=list)
    errors: list[SourceError] = Field(default_factory=list)


class AIReportRequest(BaseModel):
    report_id: str | None = Field(default=None, min_length=36, max_length=36)


@app.exception_handler(RequestValidationError)
async def handle_request_validation_error(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    if request.method == "POST" and request.url.path in {
        "/analyses/wallet",
        "/analyses/token",
    }:
        return JSONResponse(status_code=422, content={"detail": "INVALID_ADDRESS"})
    return await request_validation_exception_handler(request, error)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready")
def health_ready(request: Request) -> JSONResponse:
    """Readiness probe verifying database connectivity and migration state."""
    settings: Settings = request.app.state.settings
    try:
        db_state = check_database_readiness(settings.database_url)
    except Exception:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unavailable",
                "database": "unavailable",
                "environment": settings.app_env,
            },
        )
    return JSONResponse(
        status_code=200,
        content={
            "status": "ok",
            "environment": settings.app_env,
            **db_state,
        },
    )


@app.get("/api/client-config")
def client_config() -> dict[str, str]:
    """Expose only browser-safe configuration, never provider credentials."""
    settings = app.state.settings
    return {"apiBaseUrl": "" if settings.wallet_auth_required else settings.public_api_base_url}


@app.get("/", include_in_schema=False)
def home() -> HTMLResponse:
    page = (FRONTEND_DIR / "index.html").read_text(encoding="utf-8")
    page = version_page_assets(page, ("styles.css", "translations.js", "i18n.js", "main.js"))
    return HTMLResponse(add_account_menu(page), headers={"Cache-Control": "no-cache"})


def version_page_assets(page: str, names: tuple[str, ...]) -> str:
    for name in names:
        version = sha256((FRONTEND_DIR / name).read_bytes()).hexdigest()[:16]
        page = page.replace(f'"/assets/{name}"', f'"/assets/{name}?v={version}"')
    return page


def add_account_menu(page: str) -> str:
    page = page.replace("</head>", '  <link rel="stylesheet" href="/assets/account-menu.css" />\n'
                        '    <script src="/assets/account-menu.js" defer></script>\n  </head>', 1)
    return version_page_assets(page, ("account-menu.css", "account-menu.js"))


@app.get("/analysis", include_in_schema=False)
def analysis_page() -> HTMLResponse:
    return report_page("analysis.html")


@app.get("/access", include_in_schema=False)
def wallet_access_page(request: Request, next: str = "/analysis") -> Response:
    origin = app.state.settings.public_origin
    if app.state.settings.wallet_auth_required and request.url.netloc != urlsplit(origin).netloc:
        query = "?" + urlencode({"next": next}) if "next" in request.query_params else ""
        return RedirectResponse(origin + "/access" + query, status_code=303,
                                headers=wallet_access.PRIVATE)
    destination = next.split("?", 1)[0].split("#", 1)[0].rstrip("/")
    show_intro = "next" in request.query_params and wallet_access.tool_page(destination)
    return report_page("access.html", show_intro=show_intro, headers=wallet_access.PRIVATE)


@app.get("/token/{address}", include_in_schema=False)
def token_report_page(address: str) -> HTMLResponse:
    # Keep the address in the URL for direct visits and reloads.
    return report_page("token.html")


@app.get("/wallet/{address}", include_in_schema=False)
def wallet_report_page(address: str) -> HTMLResponse:
    return report_page("wallet.html")


def report_page(filename: str, *, show_intro: bool = True, headers: dict | None = None) -> HTMLResponse:
    page = (FRONTEND_DIR / filename).read_text(encoding="utf-8")
    intro = (FRONTEND_DIR / "report-intro.html").read_text(encoding="utf-8").strip() if show_intro else ""
    page = page.replace("<!-- report-intro -->", intro, 1)
    page = version_page_assets(page, ("styles.css", "translations.js", "report-intro.css", "report-intro.js", "access.js"))
    return HTMLResponse(add_account_menu(page), headers=headers or {"Cache-Control": "no-cache"})


@app.get("/history", include_in_schema=False)
def report_history_page() -> HTMLResponse:
    return report_page("history.html")


@app.post("/analyses/wallet", response_model=WalletReportResponse, status_code=201)
def analyse_wallet(
    payload: AnalysisRequest,
    wallet_provider: SolanaWalletClient = Depends(get_wallet_client),
    history_store: AnalysisHistoryStore = Depends(get_history_store),
    owner: str | None = Depends(github_auth.history_owner),
) -> WalletReportResponse:
    if hasattr(wallet_provider, "fetch_wallet_report"):
        snapshot = wallet_provider.fetch_wallet_report(payload.address)
        wallet_data = snapshot.wallet_data
        assets = snapshot.assets
        summary = snapshot.activity_summary
        behavior = snapshot.behavior
        overall_status = snapshot.status
        sources_status = snapshot.sources_status
    else:
        wallet_data = wallet_provider.fetch_wallet_transactions(payload.address)
        assets = None
        summary = summarize_wallet_activity(wallet_data)
        behavior = None
        overall_status = wallet_data.status
        sources_status = {"solana_rpc_transactions": wallet_data.status}

    report = WalletReportResponse(
        id=str(uuid4()),
        subject_type="wallet",
        address=payload.address,
        created_at=datetime.now(timezone.utc),
        disclaimer="Analiza ma charakter informacyjny i wymaga wlasnej weryfikacji.",
        status=overall_status,
        copilot_enabled=github_auth.enabled(app.state.settings),
        wallet_data=wallet_data,
        assets=assets,
        transactions=wallet_data.transactions,
        history_limit=wallet_data.history_limit,
        activity_summary=summary,
        behavior=behavior,
        sources_status=sources_status,
    )
    history_store.save(
        report_id=report.id,
        address=report.address,
        subject_type="wallet",
        created_at=report.created_at,
        status=report.status,
        github_user_id=owner,
    )
    with _report_lock:
        _recent_reports[report.id] = (monotonic(), report, owner)
        if len(_recent_reports) > REPORT_CACHE_SIZE:
            _recent_reports.popitem(last=False)
    return report


@app.post("/analyses/token", response_model=TokenReportResponse, status_code=201)
def analyse_token(
    payload: AnalysisRequest,
    provider: DexScreenerClient = Depends(get_dexscreener_client),
    gmgn: GmgnClient = Depends(get_gmgn_client),
    security_provider: SecurityDataClient = Depends(get_security_client),
    solscan: SolscanClient = Depends(get_solscan_client),
    history_store: AnalysisHistoryStore = Depends(get_history_store),
    owner: str | None = Depends(github_auth.history_owner),
    allow_partial: bool = False,
    provider_timeout: float | None = None,
) -> TokenReportResponse:
    effective_timeout = (
        provider_timeout
        if provider_timeout is not None
        else getattr(app.state.settings, "provider_timeout_seconds", DEFAULT_PROVIDER_TIMEOUT)
    )
    try:
        combined = combine_token_sources(
            payload.address,
            market_provider=provider,
            gmgn_provider=gmgn,
            security_provider=security_provider,
            solscan_provider=solscan,
            provider_timeout=effective_timeout,
            allow_partial=allow_partial,
        )
    except MarketDataError as error:
        timed_out = isinstance(error, MarketDataTimeout)
        raise HTTPException(
            status_code=504 if timed_out else 502,
            detail="MARKET_DATA_TIMEOUT" if timed_out else "MARKET_DATA_UNAVAILABLE",
        ) from error

    report = TokenReportResponse(
        id=str(uuid4()),
        subject_type="token",
        address=payload.address,
        created_at=datetime.now(timezone.utc),
        disclaimer="Analiza ma charakter informacyjny i wymaga wlasnej weryfikacji.",
        status=combined.status,
        partial=combined.partial,
        copilot_enabled=github_auth.enabled(app.state.settings),
        market_data=combined.market_data,
        gmgn_activity=combined.gmgn_activity,
        security_data=combined.security_data,
        onchain_data=combined.onchain_data,
        sources_status=combined.sources_status,
        source_errors=combined.source_errors,
        errors=combined.source_errors,
    )
    history_store.save(
        report_id=report.id,
        address=report.address,
        subject_type="token",
        created_at=report.created_at,
        status=report.status,
        github_user_id=owner,
    )
    with _report_lock:
        _recent_reports[report.id] = (monotonic(), report, owner)
        if len(_recent_reports) > REPORT_CACHE_SIZE:
            _recent_reports.popitem(last=False)
    return report


@app.get("/api/ai/status")
def ai_status(request: Request, response: Response) -> dict:
    settings = request.app.state.settings
    expected = settings.ai_status_token
    scheme, _, supplied = request.headers.get("authorization", "").partition(" ")
    headers = {"Cache-Control": "no-store"}
    if not expected or scheme.lower() != "bearer" or not compare_digest(supplied.encode(), expected.encode()):
        raise HTTPException(401, "AI_STATUS_AUTH_REQUIRED", headers={**headers, "WWW-Authenticate": "Bearer"})
    response.headers.update(headers)
    return {"providers": request.app.state.ai_providers.snapshot(provider_keys(settings))}


@app.get("/analyses/history", response_model=AnalysisHistoryPage)
def get_analysis_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    subject_type: SubjectType | None = Query(default=None),
    address: str | None = Query(default=None),
    history_store: AnalysisHistoryStore = Depends(get_history_store),
    owner: str | None = Depends(github_auth.history_owner),
) -> AnalysisHistoryPage:
    if address is not None:
        validate_solana_address(address)
    return history_store.list_entries(
        page=page,
        page_size=page_size,
        github_user_id=owner,
        subject_type=subject_type,
        address=address,
    )


@app.get("/api/tokens/{address}/security", response_model=TokenSecurityData)
def get_token_security_report(
    address: str,
    security_provider: SecurityDataClient = Depends(get_security_client),
) -> TokenSecurityData:
    validate_solana_address(address)
    return security_provider.fetch_token_security(address)


@app.post("/api/tokens/{address}/ai-analysis", response_model=AIAnalysisResult)
def analyse_token_facts(
    address: str,
    security_provider: SecurityDataClient = Depends(get_security_client),
    ai: AIAnalysisClient = Depends(get_ai_client),
    listing: ListingClient = Depends(get_listing_client),
    local: LocalResearchClient = Depends(get_local_research_client),
    request: AIReportRequest | None = None,
) -> AIAnalysisResult:
    validate_solana_address(address)
    if request is not None and request.report_id is not None:
        with _report_lock:
            cached = _recent_reports.get(request.report_id)
        if (cached is None or cached[1].address != address or monotonic() - cached[0] > REPORT_TTL_SECONDS
                or cached[2] is not None and cached[2] != ai.user_id):
            return AIAnalysisResult(status="unavailable", reason="report_expired")
        snapshot = cached[1].model_dump(mode="json", exclude_none=True,
                                       include={"market_data","security_data","onchain_data",
                                                "gmgn_activity","sources_status","source_errors"})
        with ThreadPoolExecutor(max_workers=2) as worker:
            listing_read = worker.submit(listing.fetch, address)
            rpc_read = worker.submit(local.fetch, address)
            snapshot["listing"] = listing_read.result().model_dump(mode="json", exclude_none=True)
            snapshot["local_research"] = rpc_read.result()
        return ai.analyse_report(snapshot, address=address)
    report = security_provider.fetch_token_security(address)
    try:
        return ai.analyse(report.normalized_data, address=address)
    except TypeError:
        return ai.analyse(report.normalized_data)


@app.get("/api/tokens/{address}/ai-analysis", response_model=AIAnalysisResult)
def get_saved_token_ai_analysis(
    address: str,
    ai: AIAnalysisClient = Depends(get_ai_client),
) -> AIAnalysisResult:
    validate_solana_address(address)
    saved = ai.store.get_latest(address)
    if saved is None:
        return AIAnalysisResult(address=address, status="no_data")
    return saved


@app.get('/api/tokens/{address}/listing', response_model=ListingStatus)
def get_listing_status(address: str, provider: ListingClient = Depends(get_listing_client)) -> ListingStatus:
    validate_solana_address(address)
    return provider.fetch(address)


@app.get('/api/research-config')
def get_research_config() -> dict[str, str]:
    # Partner IDs are public domain identifiers, not API secrets.
    from os import environ
    return {'bubblemapsPartnerId': environ.get('BUBBLEMAPS_PARTNER_ID', 'demo').strip() or 'demo'}


@app.get('/api/tokens/{address}/local-research')
def get_local_research(address: str, provider: LocalResearchClient = Depends(get_local_research_client)) -> dict:
    validate_solana_address(address)
    return provider.fetch(address)


@app.get("/api/tokens/{address}/onchain", response_model=TokenOnChainData)
def get_token_onchain_report(
    address: str,
    solscan: SolscanClient = Depends(get_solscan_client),
) -> TokenOnChainData:
    validate_solana_address(address)
    return solscan.fetch_token_onchain(address)


@app.get("/api/wallets/{address}/transactions", response_model=WalletTransactionsData)
def get_wallet_transactions_report(
    address: str,
    wallet_provider: SolanaWalletClient = Depends(get_wallet_client),
) -> WalletTransactionsData:
    validate_solana_address(address)
    return wallet_provider.fetch_wallet_transactions(address)


@app.get("/api/wallets/{address}/assets", response_model=WalletAssetsData)
def get_wallet_assets_report(
    address: str,
    wallet_provider: SolanaWalletClient = Depends(get_wallet_client),
) -> WalletAssetsData:
    validate_solana_address(address)
    return wallet_provider.fetch_wallet_assets(address)


@app.post("/api/wallets/{address}/ai-analysis", response_model=AIAnalysisResult)
def analyse_wallet_facts(
    address: str,
    wallet_provider: SolanaWalletClient = Depends(get_wallet_client),
    ai: AIAnalysisClient = Depends(get_ai_client),
    request: AIReportRequest | None = None,
) -> AIAnalysisResult:
    validate_solana_address(address)
    if request is not None and request.report_id is not None:
        with _report_lock:
            cached = _recent_reports.get(request.report_id)
        if (
            cached is None
            or cached[2] is not None and cached[2] != ai.user_id
            or cached[1].subject_type != "wallet"
            or cached[1].address != address
            or monotonic() - cached[0] > REPORT_TTL_SECONDS
        ):
            return AIAnalysisResult(
                address=address, status="unavailable", reason="report_expired"
            )
        snapshot = cached[1].model_dump(
            mode="json",
            exclude_none=True,
            include={"assets", "activity_summary", "behavior", "history_limit"},
        )
        return ai.analyse_wallet(snapshot, address=address)

    live = wallet_provider.fetch_wallet_report(address)
    if live.status not in ("ok", "partial", "no_data"):
        return AIAnalysisResult(address=address, status="no_data")
    snapshot = {
        "assets": live.assets.model_dump(mode="json", exclude_none=True),
        "activity_summary": (
            live.activity_summary.model_dump(mode="json", exclude_none=True)
            if live.activity_summary is not None
            else {}
        ),
        "behavior": (
            live.behavior.model_dump(mode="json", exclude_none=True)
            if live.behavior is not None
            else {}
        ),
        "history_limit": live.wallet_data.history_limit.model_dump(
            mode="json", exclude_none=True
        ),
    }
    return ai.analyse_wallet(snapshot, address=address)


@app.get("/api/wallets/{address}/ai-analysis", response_model=AIAnalysisResult)
def get_saved_wallet_ai_analysis(
    address: str,
    ai: AIAnalysisClient = Depends(get_ai_client),
) -> AIAnalysisResult:
    validate_solana_address(address)
    saved = ai.store.get_latest(f"wallet:{address}")
    if saved is None:
        return AIAnalysisResult(address=address, status="no_data")
    return saved.model_copy(update={"address": address})


class TokenAnalysisResponse(BaseModel):
    id: str
    status: str
    subject_type: str
    address: str
    created_at: datetime
    disclaimer: str


@app.exception_handler(RequestValidationError)
async def handle_token_analyses_validation_error(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    if request.method == "POST" and request.url.path == "/api/token-analyses":
        return JSONResponse(status_code=422, content={"detail": "INVALID_ADDRESS"})
    return await handle_request_validation_error(request, error)


@app.post("/api/token-analyses", response_model=TokenAnalysisResponse, status_code=202)
def start_token_analysis(payload: AnalysisRequest) -> TokenAnalysisResponse:
    return TokenAnalysisResponse(
        id=str(uuid4()),
        status="pending",
        subject_type="token",
        address=payload.address,
        created_at=datetime.now(timezone.utc),
        disclaimer="Analiza ma charakter informacyjny i wymaga wlasnej weryfikacji.",
    )
