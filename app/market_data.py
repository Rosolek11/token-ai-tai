from datetime import datetime, timezone
from typing import Annotated, Iterator, Literal

import httpx
from fastapi import Request
from pydantic import BaseModel, BeforeValidator, Field, TypeAdapter

from app.provider_http import request_read_only
from app.source_cache import SourceCache


def normalize_optional_number(value: object) -> object:
    if isinstance(value, str) and not value.strip():
        return None
    if isinstance(value, bool):
        raise ValueError("A market metric must be a number")
    return value


OptionalNumber = Annotated[
    Annotated[float, Field(allow_inf_nan=False)] | None,
    BeforeValidator(normalize_optional_number),
]
OptionalAmount = Annotated[
    Annotated[float, Field(ge=0, allow_inf_nan=False)] | None,
    BeforeValidator(normalize_optional_number),
]


class MarketToken(BaseModel):
    address: str
    name: str | None = None
    symbol: str | None = None


OptionalCount = Annotated[Annotated[int, Field(ge=0, strict=True)] | None, BeforeValidator(normalize_optional_number)]


class MarketMetrics(BaseModel):
    buys_24h: OptionalCount = None
    sells_24h: OptionalCount = None
    transactions_24h: OptionalCount = None
    price_usd: OptionalAmount = None
    liquidity_usd: OptionalAmount = None
    volume_24h_usd: OptionalAmount = None
    price_change_24h_percent: OptionalNumber = None


class MarketPair(MarketMetrics):
    chain_id: str
    dex_id: str
    pair_address: str
    url: str | None = None
    base_token: MarketToken
    quote_token: MarketToken


class TokenMarketData(MarketMetrics):
    source: Literal["dexscreener"] = "dexscreener"
    source_url: str
    updated_at: datetime | None
    status: Literal["ok", "no_data", "unavailable"]
    reason: Literal["timeout", "source_error"] | None = None
    http_status: int | None = None
    primary_pair_address: str | None = None
    pairs: list[MarketPair]


class _Liquidity(BaseModel):
    usd: OptionalAmount = None


class _Volume(BaseModel):
    h24: OptionalAmount = None


class _PriceChange(BaseModel):
    h24: OptionalNumber = None


class _Transactions(BaseModel):
    buys: OptionalCount = None
    sells: OptionalCount = None


class _TransactionWindows(BaseModel):
    h24: _Transactions | None = None


class _DexScreenerPair(BaseModel):
    txns: _TransactionWindows | None = None
    chain_id: str = Field(alias="chainId")
    dex_id: str = Field(alias="dexId")
    pair_address: str = Field(alias="pairAddress")
    url: str | None = None
    base_token: MarketToken = Field(alias="baseToken")
    quote_token: MarketToken = Field(alias="quoteToken")
    price_usd: OptionalAmount = Field(default=None, alias="priceUsd")
    liquidity: _Liquidity | None = None
    volume: _Volume | None = None
    price_change: _PriceChange | None = Field(default=None, alias="priceChange")


class MarketDataError(Exception):
    def __init__(self, message: str, *, http_status: int | None = None) -> None:
        super().__init__(message)
        self.http_status = http_status


class MarketDataTimeout(MarketDataError):
    pass


class DexScreenerClient:
    BASE_URL = "https://api.dexscreener.com/token-pairs/v1/solana"
    CACHE_TTL_SECONDS = 30

    def __init__(self, client: httpx.Client, *, cache: SourceCache | None = None) -> None:
        self.client = client
        self.cache = cache

    def fetch_token_market(self, address: str) -> TokenMarketData:
        cache_key = ("solana", address, "dexscreener")
        if self.cache is not None:
            cached = self.cache.get(cache_key, TokenMarketData)
            if cached is not None:
                return cached

        source_url = f"{self.BASE_URL}/{address}"
        try:
            response = request_read_only(self.client, "dexscreener", source_url)
            response.raise_for_status()
            source_pairs = TypeAdapter(list[_DexScreenerPair] | None).validate_python(
                response.json()
            )
        except httpx.TimeoutException as error:
            raise MarketDataTimeout("DexScreener request timed out") from error
        except httpx.HTTPStatusError as error:
            raise MarketDataError(
                "DexScreener data is unavailable", http_status=error.response.status_code
            ) from error
        except (httpx.HTTPError, ValueError) as error:
            raise MarketDataError("DexScreener data is unavailable or invalid") from error

        pairs = [
            MarketPair(
                chain_id=pair.chain_id,
                dex_id=pair.dex_id,
                pair_address=pair.pair_address,
                url=pair.url,
                base_token=pair.base_token,
                quote_token=pair.quote_token,
                buys_24h=pair.txns.h24.buys if pair.txns and pair.txns.h24 else None,
                sells_24h=pair.txns.h24.sells if pair.txns and pair.txns.h24 else None,
                transactions_24h=(
                    pair.txns.h24.buys + pair.txns.h24.sells
                    if pair.txns and pair.txns.h24
                    and pair.txns.h24.buys is not None and pair.txns.h24.sells is not None
                    else None
                ),
                price_usd=pair.price_usd,
                liquidity_usd=pair.liquidity.usd if pair.liquidity else None,
                volume_24h_usd=pair.volume.h24 if pair.volume else None,
                price_change_24h_percent=(
                    pair.price_change.h24 if pair.price_change else None
                ),
            )
            for pair in source_pairs or []
            if pair.chain_id == "solana"
            and address in {pair.base_token.address, pair.quote_token.address}
        ]
        primary_pair = max(
            (pair for pair in pairs if pair.base_token.address == address),
            key=lambda pair: (
                pair.liquidity_usd is not None,
                pair.liquidity_usd if pair.liquidity_usd is not None else 0,
            ),
            default=None,
        )
        metrics = (
            MarketMetrics.model_validate(primary_pair.model_dump())
            if primary_pair
            else MarketMetrics()
        )
        result = TokenMarketData(
            **metrics.model_dump(),
            source_url=source_url,
            updated_at=datetime.now(timezone.utc),
            status="ok" if pairs else "no_data",
            primary_pair_address=primary_pair.pair_address if primary_pair else None,
            pairs=pairs,
        )
        if self.cache is not None and result.status == "ok":
            self.cache.store(cache_key, result, ttl=self.CACHE_TTL_SECONDS)
        return result


def get_dexscreener_client(request: Request = None) -> Iterator[DexScreenerClient]:
    cache = getattr(request.app.state, "source_cache", None) if request is not None else None
    with httpx.Client(timeout=10.0) as client:
        yield DexScreenerClient(client, cache=cache)
