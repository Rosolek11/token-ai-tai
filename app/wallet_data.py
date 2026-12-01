"""Read-only wallet analysis via public Solana JSON-RPC and DEX Screener (keyless)."""

from collections import Counter
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import re
from typing import Any, Iterator, Literal

import httpx
from fastapi import Request
from pydantic import BaseModel, Field

from app.config import Settings
from app.market_data import (
    OptionalAmount,
    OptionalCount,
    get_dexscreener_client,
    normalize_optional_number,
)
from app.provider_http import request_read_only
from app.source_cache import SourceCache

WalletDataStatus = Literal[
    "ok",
    "partial",
    "no_data",
    "not_configured",
    "unauthorized",
    "rate_limited",
    "unavailable",
]

WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112"
SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
SYSTEM_PROGRAM_ID = "11111111111111111111111111111111"
STAKE_PROGRAM_ID = "Stake11111111111111111111111111111111111111"
VOTE_PROGRAM_ID = "Vote111111111111111111111111111111111111111"
ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
_COMPUTE_BUDGET_PROGRAM_ID = "ComputeBudget111111111111111111111111111111"
_MEMO_PROGRAM_IDS = {
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
    "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
}

_DEX_PROGRAMS: dict[str, str] = {
    "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4": "Jupiter",
    "JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB": "Jupiter",
    "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium",
    "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C": "Raydium CPMM",
    "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK": "Raydium CLMM",
    "routeUGWgWzqBWFcrCfv8tritsqukccJPu3q5GPP3xS": "Raydium Router",
    "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc": "Orca Whirlpool",
    "9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP": "Orca",
    "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo": "Meteora DLMM",
    "Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB": "Meteora",
    "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "Pump.fun",
    "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA": "PumpSwap",
    "PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY": "Phoenix",
    "opnb2LAfJYbRMAHHvqjCwQxanZn7ReEHp1k81EohpZb": "OpenBook",
}

_PROGRAM_LABELS: dict[str, str] = {
    **_DEX_PROGRAMS,
    SYSTEM_PROGRAM_ID: "System Program",
    SPL_TOKEN_PROGRAM_ID: "SPL Token",
    TOKEN_2022_PROGRAM_ID: "Token-2022",
    ASSOCIATED_TOKEN_PROGRAM_ID: "Associated Token",
    STAKE_PROGRAM_ID: "Stake Program",
    VOTE_PROGRAM_ID: "Vote Program",
    _COMPUTE_BUDGET_PROGRAM_ID: "Compute Budget",
}

# Canonical metadata (symbols/names only, never hardcoded prices).
_KNOWN_TOKEN_METADATA: dict[str, tuple[str, str]] = {
    WRAPPED_SOL_MINT: ("SOL", "Wrapped SOL"),
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v": ("USDC", "USD Coin"),
    "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB": ("USDT", "USDT"),
    "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": ("PYUSD", "PayPal USD"),
    "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN": ("JUP", "Jupiter"),
    "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263": ("BONK", "Bonk"),
    "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R": ("RAY", "Raydium"),
    "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn": ("JitoSOL", "Jito Staked SOL"),
    "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So": ("mSOL", "Marinade Staked SOL"),
}

_COMPUTE_BUDGET_TYPES = {
    "setcomputeunitlimit",
    "setcomputeunitprice",
    "requestunits",
    "requestheapframe",
}
_CAMEL_BOUNDARY = re.compile(r"(?<!^)(?=[A-Z])")
_LAMPORTS_PER_SOL = Decimal(1_000_000_000)


def _parse_optional_int(value: object) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value >= 0 else None
    if isinstance(value, float) and value.is_integer() and value >= 0:
        return int(value)
    if isinstance(value, str) and value.strip().isdigit():
        return int(value.strip())
    return None


def _parse_non_negative_decimal(value: object) -> Decimal | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        dec = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None
    return dec if dec.is_finite() and dec >= 0 else None


def _parse_optional_positive_float(value: object) -> float | None:
    try:
        normalized = normalize_optional_number(value)
        if normalized is None:
            return None
        result = float(normalized)
    except (TypeError, ValueError):
        return None
    if result != result or result in (float("inf"), float("-inf")) or result < 0:
        return None
    return result


def _normalize_type_name(raw: str) -> str:
    cleaned = raw.strip().replace("-", "_").replace(" ", "_")
    snake = _CAMEL_BOUNDARY.sub("_", cleaned).lower()
    snake = re.sub(r"_+", "_", snake).strip("_")
    return snake or "unknown"


def _parse_timestamp(block_time: int | None, raw_time: object = None) -> datetime | None:
    if block_time is not None and block_time > 0:
        return datetime.fromtimestamp(block_time, tz=timezone.utc)
    if isinstance(raw_time, str) and raw_time.strip():
        iso_candidate = raw_time.strip()
        if iso_candidate.endswith("Z"):
            iso_candidate = iso_candidate[:-1] + "+00:00"
        try:
            parsed = datetime.fromisoformat(iso_candidate)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except ValueError:
            return None
    return None


def _parse_tx_status(
    item: dict[str, Any],
) -> Literal["success", "failed", "unknown"]:
    if "err" in item:
        return "success" if item.get("err") is None else "failed"
    raw_status = item.get("status")
    if isinstance(raw_status, str):
        lowered = raw_status.strip().lower()
        if lowered in {"success", "ok", "succeeded", "finalized", "confirmed"}:
            return "success"
        if lowered in {"fail", "failed", "error"}:
            return "failed"
    elif isinstance(raw_status, dict):
        if "Ok" in raw_status or "ok" in raw_status:
            return "success"
        if "Err" in raw_status or "err" in raw_status:
            return "failed"
    elif isinstance(raw_status, int) and not isinstance(raw_status, bool):
        if raw_status == 1:
            return "success"
        if raw_status == 0:
            return "failed"
    return "unknown"


def _extract_tx_type_and_program(
    instructions: list[dict[str, Any]],
    program_ids: list[str],
    log_messages: list[str] | None = None,
    direct_hint: str | None = None,
) -> tuple[str, str | None]:
    primary_program: str | None = None
    for pid in program_ids:
        if pid in _DEX_PROGRAMS:
            primary_program = _DEX_PROGRAMS[pid]
            break
    if primary_program is None:
        for pid in program_ids:
            if pid not in (_COMPUTE_BUDGET_PROGRAM_ID, *_MEMO_PROGRAM_IDS) and pid in _PROGRAM_LABELS:
                primary_program = _PROGRAM_LABELS[pid]
                break

    if isinstance(direct_hint, str) and direct_hint.strip():
        return _normalize_type_name(direct_hint), primary_program

    # Check DEX programs first
    if any(pid in _DEX_PROGRAMS for pid in program_ids):
        return "swap", primary_program

    if log_messages:
        for line in log_messages:
            if not isinstance(line, str):
                continue
            lowered = line.lower()
            if (
                "instruction: swap" in lowered
                or "instruction: route" in lowered
                or "instruction: sharedaccountsroute" in lowered
            ):
                return "swap", primary_program

    meaningful_types: list[str] = []
    fallback_types: list[str] = []

    for inst in instructions:
        if not isinstance(inst, dict):
            continue
        program = str(inst.get("program") or "").strip().lower()
        program_id = str(inst.get("programId") or inst.get("program_id") or "").strip()

        parsed_field = inst.get("parsed")
        raw_type: str | None = None
        if isinstance(parsed_field, dict):
            val = parsed_field.get("type")
            if isinstance(val, str) and val.strip():
                raw_type = val
        if raw_type is None:
            for key in ("type", "instruction_type", "name"):
                val = inst.get(key)
                if isinstance(val, str) and val.strip():
                    raw_type = val
                    break

        if not raw_type:
            if program_id == STAKE_PROGRAM_ID or program == "stake":
                meaningful_types.append("stake")
            continue

        norm_type = _normalize_type_name(raw_type)
        is_compute_budget = (
            program in {"compute_budget", "computebudget"}
            or program_id == _COMPUTE_BUDGET_PROGRAM_ID
            or norm_type.replace("_", "") in _COMPUTE_BUDGET_TYPES
        )
        is_memo = program in {"spl_memo", "spl-memo", "memo"} or program_id in _MEMO_PROGRAM_IDS
        if is_compute_budget or is_memo:
            fallback_types.append("memo" if is_memo else norm_type)
            continue

        if (program in {"system"} or program_id == SYSTEM_PROGRAM_ID) and norm_type in {
            "transfer",
            "transfer_with_seed",
        }:
            meaningful_types.append("sol_transfer")
        elif (
            program in {"spl-token", "spl_token", "spl-token-2022", "spl_token_2022"}
            or program_id in {SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID}
        ) and norm_type == "transfer":
            meaningful_types.append("token_transfer")
        elif (
            program in {"spl-associated-token-account", "associated-token"}
            or program_id == ASSOCIATED_TOKEN_PROGRAM_ID
        ) and norm_type in {"create", "create_idempotent"}:
            meaningful_types.append("create_token_account")
        elif program == "stake" or program_id == STAKE_PROGRAM_ID:
            meaningful_types.append("stake")
        else:
            meaningful_types.append(norm_type)

    candidates = meaningful_types or fallback_types
    if not candidates:
        if STAKE_PROGRAM_ID in program_ids:
            return "stake", primary_program or "Stake Program"
        return "unknown", primary_program

    for candidate in candidates:
        if "swap" in candidate or candidate in {"route", "shared_accounts_route"}:
            return "swap", primary_program

    # Prefer actual transfer/burn/mint over auxiliary account setup in the same tx
    aux_setup = {
        "create_token_account",
        "get_account_data_size",
        "initialize_immutable_owner",
        "initialize_account",
        "initialize_account2",
        "initialize_account3",
        "sync_native",
    }
    non_aux = [c for c in candidates if c not in aux_setup]
    chosen = non_aux[0] if non_aux else candidates[0]
    return chosen, primary_program


class WalletTransaction(BaseModel):
    signature: str
    timestamp: datetime | None = None
    time: datetime | None = None
    block_time: OptionalCount = None
    type: str = "unknown"
    tx_type: str = "unknown"
    slot: OptionalCount = None
    fee_lamports: OptionalCount = None
    fee_sol: OptionalAmount = None
    status: Literal["success", "failed", "unknown"] = "unknown"
    signer: list[str] = Field(default_factory=list)
    program_ids: list[str] = Field(default_factory=list)
    primary_program: str | None = None
    solscan_url: str | None = None


class WalletHistoryLimit(BaseModel):
    max_transactions: int
    requested_limit: int
    returned_count: int = 0
    max_pages: int = 1
    pages_fetched: int = 0
    is_truncated: bool = False
    history_complete: bool | None = None
    limit_description: str


class WalletTransactionsData(BaseModel):
    source: Literal["solana_rpc", "solscan"] = "solana_rpc"
    source_url: str
    updated_at: datetime
    status: WalletDataStatus
    reason: str | None = None
    http_status: int | None = None
    read_only: Literal[True] = True
    address: str
    transactions: list[WalletTransaction] = Field(default_factory=list)
    transaction_count: int = 0
    history_limit: WalletHistoryLimit
    limit_description: str


class WalletTokenHolding(BaseModel):
    mint: str
    symbol: str | None = None
    name: str | None = None
    token_standard: Literal["spl_token", "token_2022"] = "spl_token"
    account_count: int = 1
    raw_amount: str
    decimals: int
    ui_amount: float
    price_usd: OptionalAmount = None
    value_usd: OptionalAmount = None
    share_of_valued_portfolio_pct: OptionalAmount = None
    solscan_url: str


class WalletAssetsData(BaseModel):
    source: Literal["solana_rpc"] = "solana_rpc"
    price_source: Literal["dexscreener"] = "dexscreener"
    source_url: str
    updated_at: datetime
    status: WalletDataStatus = "ok"
    reason: str | None = None
    read_only: Literal[True] = True
    address: str
    sol_balance_lamports: OptionalCount = None
    sol_balance: OptionalAmount = None
    sol_price_usd: OptionalAmount = None
    sol_value_usd: OptionalAmount = None
    tokens: list[WalletTokenHolding] = Field(default_factory=list)
    fungible_token_count: int = 0
    nft_collectible_count: int = 0
    priced_token_count: int = 0
    unpriced_token_count: int = 0
    tokens_value_usd: OptionalAmount = None
    total_portfolio_value_usd: OptionalAmount = None
    sol_share_pct: OptionalAmount = None
    top_holding_symbol: str | None = None
    top_holding_share_pct: OptionalAmount = None
    valuation_complete: bool = False


class WalletActivitySummary(BaseModel):
    max_transactions: int
    transaction_count: int
    by_type: dict[str, int]
    by_status: dict[str, int]
    oldest_transaction_at: datetime | None
    newest_transaction_at: datetime | None
    parsed_transaction_count: int = 0
    total_fees_lamports: OptionalCount = None
    total_fees_sol: OptionalAmount = None
    avg_fee_lamports: OptionalCount = None
    success_rate_pct: OptionalAmount = None
    failure_rate_pct: OptionalAmount = None
    swap_count: int = 0
    transfer_count: int = 0
    unique_programs_count: int = 0
    sample_span_seconds: OptionalCount = None
    estimated_txs_per_day: OptionalAmount = None


class WalletSignal(BaseModel):
    code: str
    severity: Literal["info", "ok", "warn", "high"] = "info"
    title: str
    description: str
    evidence: str | None = None


class WalletBehaviorProfile(BaseModel):
    style: Literal[
        "inactive",
        "hodler",
        "active_dex_trader",
        "high_frequency_automated",
        "transfer_oriented",
        "mixed_activity",
        "insufficient_data",
    ] = "insufficient_data"
    style_label: str = "Insufficient data"
    activity_pace: Literal["none", "low", "moderate", "high", "burst", "unknown"] = "unknown"
    summary: str
    swap_share_pct: OptionalAmount = None
    transfer_share_pct: OptionalAmount = None
    failure_rate_pct: OptionalAmount = None
    dominant_asset_share_pct: OptionalAmount = None
    signals: list[WalletSignal] = Field(default_factory=list)


class WalletFullSnapshot(BaseModel):
    status: WalletDataStatus
    wallet_data: WalletTransactionsData
    assets: WalletAssetsData
    activity_summary: WalletActivitySummary | None = None
    behavior: WalletBehaviorProfile | None = None
    sources_status: dict[str, str] = Field(default_factory=dict)


_TRANSFER_TYPES = {
    "sol_transfer",
    "token_transfer",
    "transfer",
    "transfer_checked",
    "transfer_with_seed",
}


def summarize_wallet_activity(
    wallet: WalletTransactionsData,
) -> WalletActivitySummary | None:
    if wallet.status not in ("ok", "partial", "no_data"):
        return None

    transactions = wallet.transactions
    tx_count = len(transactions)
    dated = [tx.timestamp for tx in transactions if tx.timestamp is not None]
    oldest = min(dated, default=None)
    newest = max(dated, default=None)

    by_type = dict(Counter(tx.type for tx in transactions))
    by_status = dict(Counter(tx.status for tx in transactions))

    parsed_count = sum(
        1
        for tx in transactions
        if tx.type != "unknown" or tx.fee_lamports is not None or bool(tx.program_ids)
    )
    fees = [tx.fee_lamports for tx in transactions if tx.fee_lamports is not None]
    total_fees_lamports = sum(fees) if fees else None
    total_fees_sol = (
        float(round(Decimal(total_fees_lamports) / _LAMPORTS_PER_SOL, 9))
        if total_fees_lamports is not None
        else None
    )
    avg_fee = round(total_fees_lamports / len(fees)) if fees else None

    success_count = by_status.get("success", 0)
    failed_count = by_status.get("failed", 0)
    known_status_total = success_count + failed_count
    success_rate_pct = (
        round((success_count / known_status_total) * 100.0, 2)
        if known_status_total > 0
        else None
    )
    failure_rate_pct = (
        round((failed_count / known_status_total) * 100.0, 2)
        if known_status_total > 0
        else None
    )

    swap_count = sum(cnt for t, cnt in by_type.items() if "swap" in t)
    transfer_count = sum(cnt for t, cnt in by_type.items() if t in _TRANSFER_TYPES)

    unique_programs = {
        pid
        for tx in transactions
        for pid in tx.program_ids
        if pid not in (_COMPUTE_BUDGET_PROGRAM_ID, *_MEMO_PROGRAM_IDS)
    }

    span_seconds: int | None = None
    est_per_day: float | None = None
    if oldest is not None and newest is not None and len(dated) >= 2:
        delta = int(max(0.0, (newest - oldest).total_seconds()))
        span_seconds = delta
        if delta >= 60:
            est_per_day = round((len(dated) - 1) / (delta / 86400.0), 2)

    return WalletActivitySummary(
        max_transactions=wallet.history_limit.max_transactions,
        transaction_count=tx_count,
        by_type=by_type,
        by_status=by_status,
        oldest_transaction_at=oldest,
        newest_transaction_at=newest,
        parsed_transaction_count=parsed_count,
        total_fees_lamports=total_fees_lamports,
        total_fees_sol=total_fees_sol,
        avg_fee_lamports=avg_fee,
        success_rate_pct=success_rate_pct,
        failure_rate_pct=failure_rate_pct,
        swap_count=swap_count,
        transfer_count=transfer_count,
        unique_programs_count=len(unique_programs),
        sample_span_seconds=span_seconds,
        estimated_txs_per_day=est_per_day,
    )


def analyze_wallet_behavior(
    wallet: WalletTransactionsData,
    summary: WalletActivitySummary | None,
    assets: WalletAssetsData | None,
) -> WalletBehaviorProfile | None:
    if summary is None:
        return None

    signals: list[WalletSignal] = []
    tx_count = summary.transaction_count
    classified_count = sum(
        cnt for tx_type, cnt in summary.by_type.items() if tx_type != "unknown"
    )
    swap_share = (
        round((summary.swap_count / classified_count) * 100.0, 2)
        if classified_count > 0
        else None
    )
    transfer_share = (
        round((summary.transfer_count / classified_count) * 100.0, 2)
        if classified_count > 0
        else None
    )
    failure_rate = summary.failure_rate_pct
    dominant_share = assets.top_holding_share_pct if assets is not None else None

    # 1. Determine activity pace
    pace: Literal["none", "low", "moderate", "high", "burst", "unknown"] = "unknown"
    if tx_count == 0:
        pace = "none"
    elif (
        tx_count >= 10
        and summary.sample_span_seconds is not None
        and summary.sample_span_seconds <= 3600
    ):
        pace = "burst"
    elif summary.estimated_txs_per_day is not None:
        if summary.estimated_txs_per_day >= 25:
            pace = "high"
        elif summary.estimated_txs_per_day >= 3:
            pace = "moderate"
        else:
            pace = "low"

    # 2. Determine behavioral style
    has_holdings = bool(
        assets is not None
        and (
            (assets.sol_balance is not None and assets.sol_balance > 0)
            or assets.fungible_token_count > 0
            or assets.nft_collectible_count > 0
        )
    )

    if tx_count == 0:
        if has_holdings:
            style: Literal[
                "inactive",
                "hodler",
                "active_dex_trader",
                "high_frequency_automated",
                "transfer_oriented",
                "mixed_activity",
                "insufficient_data",
            ] = "hodler"
            style_label = "Passive holder"
            summary_text = (
                "No recent transactions in the checked window, while on-chain balances remain on the account."
            )
        else:
            style = "inactive"
            style_label = "Inactive wallet"
            summary_text = (
                "No recent transactions or active balances were observed on this address."
            )
    elif pace == "burst" or (
        summary.estimated_txs_per_day is not None and summary.estimated_txs_per_day >= 100
    ):
        style = "high_frequency_automated"
        style_label = "High-frequency / automated activity"
        summary_text = (
            f"Observed {tx_count} transactions in a narrow time window, consistent with rapid execution or automated tooling."
        )
    elif swap_share is not None and swap_share >= 45.0 and summary.swap_count >= 2:
        style = "active_dex_trader"
        style_label = "Active DEX trader"
        summary_text = (
            f"DEX swaps represent {swap_share:.1f}% of classified operations in the recent sample ({summary.swap_count} swap(s))."
        )
    elif (
        pace == "low"
        and has_holdings
        and (summary.estimated_txs_per_day is not None and summary.estimated_txs_per_day < 0.5)
    ):
        style = "hodler"
        style_label = "Low-turnover holder"
        summary_text = (
            f"Infrequent on-chain movement ({tx_count} sampled transaction(s)) paired with held assets."
        )
    elif transfer_share is not None and transfer_share >= 60.0:
        style = "transfer_oriented"
        style_label = "Transfer-oriented wallet"
        summary_text = (
            f"Direct SOL and SPL transfers account for {transfer_share:.1f}% of classified recent operations."
        )
    elif classified_count == 0:
        style = "insufficient_data"
        style_label = "Unclassified recent activity"
        summary_text = (
            f"Found {tx_count} recent transaction signature(s), without decoded instruction breakdown."
        )
    else:
        style = "mixed_activity"
        style_label = "Mixed on-chain activity"
        summary_text = (
            f"Sample combines {summary.swap_count} swap(s), {summary.transfer_count} transfer(s) and other program interactions across {tx_count} transaction(s)."
        )

    # 3. Generate verifiable research signals
    if pace == "burst":
        minutes = max(1, round((summary.sample_span_seconds or 0) / 60))
        signals.append(
            WalletSignal(
                code="burst_execution",
                severity="warn",
                title="Burst transaction cadence",
                description="Multiple transactions occurred within minutes, typical for trading bots, scripts or active DEX sessions.",
                evidence=f"{tx_count} tx in ~{minutes} min",
            )
        )

    if failure_rate is not None and tx_count >= 3:
        if failure_rate >= 35.0:
            signals.append(
                WalletSignal(
                    code="high_failure_rate",
                    severity="high",
                    title="High failed transaction rate",
                    description="Over a third of sampled transactions failed on-chain (often tight slippage, contested pools or automated retries).",
                    evidence=f"{failure_rate:.1f}% failed ({summary.by_status.get('failed', 0)}/{tx_count})",
                )
            )
        elif failure_rate >= 15.0:
            signals.append(
                WalletSignal(
                    code="moderate_failure_rate",
                    severity="warn",
                    title="Elevated transaction failures",
                    description="Noticeable share of reverted transactions in the recent sample.",
                    evidence=f"{failure_rate:.1f}% failed ({summary.by_status.get('failed', 0)}/{tx_count})",
                )
            )
        elif failure_rate == 0.0:
            signals.append(
                WalletSignal(
                    code="clean_execution",
                    severity="ok",
                    title="Clean execution in sample",
                    description="All sampled recent transactions finalized without execution errors.",
                    evidence=f"{tx_count}/{tx_count} succeeded",
                )
            )

    if summary.swap_count > 0 and classified_count > 0 and swap_share is not None:
        signals.append(
            WalletSignal(
                code="dex_exposure",
                severity="info",
                title="Direct DEX swap activity",
                description="Wallet interacts directly with Solana AMMs or aggregators in the sampled window.",
                evidence=f"{summary.swap_count} swap(s) ({swap_share:.1f}%)",
            )
        )

    if assets is not None and assets.status in ("ok", "partial"):
        if (
            assets.fungible_token_count > 0
            and assets.sol_balance is not None
            and assets.sol_balance < 0.005
        ):
            signals.append(
                WalletSignal(
                    code="low_sol_fee_reserve",
                    severity="warn",
                    title="Low native SOL fee reserve",
                    description="Wallet holds SPL tokens while native SOL balance is below 0.005 SOL needed for sustained network fees.",
                    evidence=f"{assets.sol_balance:.6f} SOL",
                )
            )

        if (
            dominant_share is not None
            and dominant_share >= 85.0
            and (assets.total_portfolio_value_usd or 0.0) >= 10.0
            and (assets.fungible_token_count + (1 if (assets.sol_balance or 0) > 0 else 0)) >= 2
        ):
            signals.append(
                WalletSignal(
                    code="asset_concentration",
                    severity="info",
                    title="Concentrated valued exposure",
                    description="A single asset dominates the market-priced portion of this wallet.",
                    evidence=f"{assets.top_holding_symbol or 'Top asset'}: {dominant_share:.1f}%",
                )
            )

        if assets.unpriced_token_count >= 5:
            signals.append(
                WalletSignal(
                    code="unpriced_tokens_present",
                    severity="info",
                    title="Unpriced or illiquid token accounts",
                    description="Several held SPL mints have no active Solana liquidity pair on DEX Screener (possible dust, airdrops or inactive tokens).",
                    evidence=f"{assets.unpriced_token_count} unpriced token(s)",
                )
            )

    if wallet.history_limit.is_truncated:
        signals.append(
            WalletSignal(
                code="bounded_sample_window",
                severity="info",
                title="Bounded transaction sample",
                description="Metrics reflect only the most recent sampled transactions, not the wallet's full historical ledger.",
                evidence=f"Latest {tx_count} tx",
            )
        )

    return WalletBehaviorProfile(
        style=style,
        style_label=style_label,
        activity_pace=pace,
        summary=summary_text,
        swap_share_pct=swap_share,
        transfer_share_pct=transfer_share,
        failure_rate_pct=failure_rate,
        dominant_asset_share_pct=dominant_share,
        signals=signals,
    )


class SolanaWalletClient:
    """Fetches public wallet transactions and token holdings via free Solana JSON-RPC + DEX Screener."""

    DEXSCREENER_TOKENS_URL = "https://api.dexscreener.com/tokens/v1/solana"
    DEFAULT_TX_LIMIT = 20
    MAX_TX_LIMIT = 40
    MAX_PARSED_TX_DETAILS = 10
    MAX_REPORTED_TOKENS = 25
    MAX_PRICED_MINTS_PER_BATCH = 29
    MAX_PAGES = 1
    CACHE_TTL_SECONDS = 60

    def __init__(
        self,
        client: httpx.Client,
        rpc_url: str = "https://api.mainnet-beta.solana.com",
        *,
        limit: int = DEFAULT_TX_LIMIT,
        max_pages: int = MAX_PAGES,
        parse_details: bool = True,
        cache: SourceCache | None = None,
    ) -> None:
        self.client = client
        self.rpc_url = (
            rpc_url.strip()
            if isinstance(rpc_url, str) and rpc_url.strip()
            else "https://api.mainnet-beta.solana.com"
        )
        self.limit = max(1, min(int(limit), self.MAX_TX_LIMIT))
        self.max_pages = max(1, min(int(max_pages), self.MAX_PAGES))
        self.parse_details = parse_details
        self.cache = cache if self.limit == self.DEFAULT_TX_LIMIT else None

    @staticmethod
    def _solscan_account_url(address: str) -> str:
        return f"https://solscan.io/account/{address}"

    def _rpc_call(
        self, method: str, params: list[Any]
    ) -> tuple[WalletDataStatus, str | None, int | None, Any]:
        payload = {
            "jsonrpc": "2.0",
            "id": method,
            "method": method,
            "params": params,
        }
        try:
            response = request_read_only(
                self.client,
                "solana_rpc",
                self.rpc_url,
                method="POST",
                json=payload,
                headers={"Accept": "application/json"},
            )
        except httpx.TimeoutException:
            return "unavailable", "timeout", None, None
        except httpx.HTTPError:
            return "unavailable", "http_error", None, None

        code = response.status_code
        if code in (401, 403):
            return "unauthorized", "access_denied", code, None
        if code == 429:
            return "rate_limited", "rate_limited", code, None
        if code == 404:
            return "unavailable", "http_error", code, None
        if code != 200:
            return "unavailable", "http_error", code, None

        try:
            body = response.json()
        except ValueError:
            return "unavailable", "invalid_payload", code, None

        if not isinstance(body, dict):
            return "unavailable", "invalid_payload", code, None

        if body.get("error") is not None:
            err = body.get("error")
            err_code = err.get("code") if isinstance(err, dict) else None
            err_msg = str(err.get("message") or "").lower() if isinstance(err, dict) else ""
            if err_code in (429, -32005) or "rate limit" in err_msg or "too many" in err_msg:
                return "rate_limited", "rate_limited", 429, None
            if err_code in (401, 403) or "unauthorized" in err_msg or "forbidden" in err_msg:
                return "unauthorized", "access_denied", 403, None
            return "unavailable", "rpc_error", code, None

        if "result" not in body:
            return "unavailable", "invalid_payload", code, None

        return "ok", None, code, body["result"]

    def _fetch_parsed_tx_details(self, signatures: list[str]) -> dict[str, dict[str, Any]]:
        if not signatures or not self.parse_details:
            return {}

        target_sigs = signatures[: self.MAX_PARSED_TX_DETAILS]
        batch_payload = [
            {
                "jsonrpc": "2.0",
                "id": idx,
                "method": "getTransaction",
                "params": [
                    sig,
                    {
                        "encoding": "jsonParsed",
                        "maxSupportedTransactionVersion": 0,
                        "commitment": "confirmed",
                    },
                ],
            }
            for idx, sig in enumerate(target_sigs)
        ]

        try:
            response = request_read_only(
                self.client,
                "solana_rpc",
                self.rpc_url,
                method="POST",
                json=batch_payload,
                headers={"Accept": "application/json"},
            )
        except httpx.HTTPError:
            return {}

        if response.status_code != 200:
            return {}

        try:
            raw_batch = response.json()
        except ValueError:
            return {}

        if not isinstance(raw_batch, list):
            return {}

        details_by_sig: dict[str, dict[str, Any]] = {}
        for entry in raw_batch:
            if not isinstance(entry, dict):
                continue
            idx = entry.get("id")
            result = entry.get("result")
            if isinstance(idx, int) and not isinstance(idx, bool) and 0 <= idx < len(target_sigs):
                if isinstance(result, dict):
                    details_by_sig[target_sigs[idx]] = result
        return details_by_sig

    def fetch_wallet_transactions(self, address: str) -> WalletTransactionsData:
        cache_key = ("solana", address, "solana_rpc_wallet_transactions")
        if self.cache is not None:
            cached = self.cache.get(cache_key, WalletTransactionsData)
            if cached is not None:
                return cached

        now = datetime.now(timezone.utc)
        source_url = self._solscan_account_url(address)

        status, reason, http_status, raw_result = self._rpc_call(
            "getSignaturesForAddress",
            [address, {"limit": self.limit, "commitment": "confirmed"}],
        )

        if status in ("unauthorized", "rate_limited", "unavailable"):
            desc = (
                f"Solana RPC wallet transaction request failed ({reason or status}); "
                f"history is unavailable (bounded to max_transactions={self.limit}, max_pages={self.max_pages})."
            )
            limit_info = WalletHistoryLimit(
                max_transactions=self.limit,
                requested_limit=self.limit,
                returned_count=0,
                max_pages=self.max_pages,
                pages_fetched=0,
                is_truncated=False,
                history_complete=None,
                limit_description=desc,
            )
            return WalletTransactionsData(
                source="solana_rpc",
                source_url=source_url,
                updated_at=now,
                status=status,
                reason=reason,
                http_status=http_status,
                address=address,
                transactions=[],
                transaction_count=0,
                history_limit=limit_info,
                limit_description=desc,
            )

        if raw_result is None or raw_result == []:
            desc = (
                f"No recent transactions returned by Solana RPC for this wallet "
                f"(checked latest up to max_transactions={self.limit}, max_pages={self.max_pages})."
            )
            limit_info = WalletHistoryLimit(
                max_transactions=self.limit,
                requested_limit=self.limit,
                returned_count=0,
                max_pages=self.max_pages,
                pages_fetched=1,
                is_truncated=False,
                history_complete=None,
                limit_description=desc,
            )
            empty_res = WalletTransactionsData(
                source="solana_rpc",
                source_url=source_url,
                updated_at=now,
                status="no_data",
                reason="not_found",
                http_status=http_status,
                address=address,
                transactions=[],
                transaction_count=0,
                history_limit=limit_info,
                limit_description=desc,
            )
            if self.cache is not None:
                self.cache.store(cache_key, empty_res, ttl=self.CACHE_TTL_SECONDS)
            return empty_res

        if not isinstance(raw_result, list):
            desc = (
                f"Solana RPC returned an invalid signatures payload "
                f"(bounded to max_transactions={self.limit}, max_pages={self.max_pages})."
            )
            limit_info = WalletHistoryLimit(
                max_transactions=self.limit,
                requested_limit=self.limit,
                returned_count=0,
                max_pages=self.max_pages,
                pages_fetched=0,
                is_truncated=False,
                history_complete=None,
                limit_description=desc,
            )
            return WalletTransactionsData(
                source="solana_rpc",
                source_url=source_url,
                updated_at=now,
                status="unavailable",
                reason="invalid_payload",
                http_status=http_status,
                address=address,
                transactions=[],
                transaction_count=0,
                history_limit=limit_info,
                limit_description=desc,
            )

        valid_sigs = [
            item.get("signature", "").strip()
            for item in raw_result
            if isinstance(item, dict)
            and isinstance(item.get("signature"), str)
            and item.get("signature", "").strip()
        ]
        details_by_sig = self._fetch_parsed_tx_details(valid_sigs[: self.limit])

        parsed_txs, had_malformed = self._parse_rpc_transactions(raw_result, details_by_sig)
        if raw_result and not parsed_txs and had_malformed:
            desc = (
                f"Solana RPC returned malformed transaction entries without valid signatures "
                f"(bounded to max_transactions={self.limit}, max_pages={self.max_pages})."
            )
            limit_info = WalletHistoryLimit(
                max_transactions=self.limit,
                requested_limit=self.limit,
                returned_count=0,
                max_pages=self.max_pages,
                pages_fetched=1,
                is_truncated=False,
                history_complete=None,
                limit_description=desc,
            )
            return WalletTransactionsData(
                source="solana_rpc",
                source_url=source_url,
                updated_at=now,
                status="unavailable",
                reason="invalid_payload",
                http_status=http_status,
                address=address,
                transactions=[],
                transaction_count=0,
                history_limit=limit_info,
                limit_description=desc,
            )

        bounded_txs = parsed_txs[: self.limit]
        returned_count = len(bounded_txs)

        is_truncated = len(raw_result) >= self.limit or len(parsed_txs) > self.limit
        if is_truncated:
            desc = (
                f"Returned {returned_count} most recent transaction(s) from Solana RPC "
                f"(history bounded to max_transactions={self.limit}, max_pages={self.max_pages}; "
                f"older wallet transactions were not fetched)."
            )
        else:
            desc = (
                f"Returned {returned_count} recent transaction(s) from Solana RPC "
                f"within bounded window (max_transactions={self.limit}, max_pages={self.max_pages}; "
                f"fewer than limit returned)."
            )

        limit_info = WalletHistoryLimit(
            max_transactions=self.limit,
            requested_limit=self.limit,
            returned_count=returned_count,
            max_pages=self.max_pages,
            pages_fetched=1,
            is_truncated=is_truncated,
            history_complete=False if is_truncated else None,
            limit_description=desc,
        )

        result = WalletTransactionsData(
            source="solana_rpc",
            source_url=source_url,
            updated_at=now,
            status="ok",
            reason=None,
            http_status=http_status,
            address=address,
            transactions=bounded_txs,
            transaction_count=returned_count,
            history_limit=limit_info,
            limit_description=desc,
        )

        if self.cache is not None and bounded_txs:
            self.cache.store(cache_key, result, ttl=self.CACHE_TTL_SECONDS)

        return result

    def _parse_rpc_transactions(
        self,
        raw_items: list[Any],
        details_by_sig: dict[str, dict[str, Any]],
    ) -> tuple[list[WalletTransaction], bool]:
        parsed: list[WalletTransaction] = []
        had_malformed = False

        for item in raw_items:
            if not isinstance(item, dict):
                had_malformed = True
                continue

            raw_sig = item.get("signature") or item.get("tx_hash") or item.get("txHash")
            if not isinstance(raw_sig, str) or not raw_sig.strip():
                had_malformed = True
                continue
            signature = raw_sig.strip()

            detail = details_by_sig.get(signature)
            meta = detail.get("meta") if isinstance(detail, dict) and isinstance(detail.get("meta"), dict) else {}
            tx_obj = (
                detail.get("transaction")
                if isinstance(detail, dict) and isinstance(detail.get("transaction"), dict)
                else {}
            )
            message = (
                tx_obj.get("message")
                if isinstance(tx_obj.get("message"), dict)
                else {}
            )

            block_time = _parse_optional_int(
                item.get("blockTime")
                if "blockTime" in item
                else item.get("block_time")
                if "block_time" in item
                else detail.get("blockTime") if isinstance(detail, dict) else None
            )
            timestamp = _parse_timestamp(block_time, item.get("time"))
            slot = _parse_optional_int(
                item.get("slot") if "slot" in item else detail.get("slot") if isinstance(detail, dict) else None
            )
            fee_lamports = _parse_optional_int(
                meta.get("fee") if "fee" in meta else item.get("fee")
            )
            fee_sol = (
                float(round(Decimal(fee_lamports) / _LAMPORTS_PER_SOL, 9))
                if fee_lamports is not None
                else None
            )
            tx_status = _parse_tx_status(meta if "err" in meta and "err" not in item else item)

            # Extract signers
            signers: list[str] = []
            account_keys = message.get("accountKeys")
            if isinstance(account_keys, list):
                for key_entry in account_keys:
                    if isinstance(key_entry, dict) and key_entry.get("signer") is True:
                        pk = key_entry.get("pubkey")
                        if isinstance(pk, str) and pk.strip():
                            signers.append(pk.strip())
                if not signers and all(isinstance(k, str) for k in account_keys):
                    num_req = _parse_optional_int(
                        (message.get("header") or {}).get("numRequiredSignatures")
                        if isinstance(message.get("header"), dict)
                        else None
                    ) or 1
                    signers = [k.strip() for k in account_keys[:num_req] if k.strip()]
            elif isinstance(item.get("signer"), list):
                signers = [
                    s.strip() for s in item["signer"] if isinstance(s, str) and s.strip()
                ]
            elif isinstance(item.get("signer"), str) and item["signer"].strip():
                signers = [item["signer"].strip()]

            # Extract instructions & invoked program IDs
            all_instructions: list[dict[str, Any]] = []
            outer_insts = message.get("instructions")
            if isinstance(outer_insts, list):
                all_instructions.extend(i for i in outer_insts if isinstance(i, dict))
            elif isinstance(item.get("parsed_instructions"), list):
                all_instructions.extend(
                    i for i in item["parsed_instructions"] if isinstance(i, dict)
                )

            inner_groups = meta.get("innerInstructions")
            if isinstance(inner_groups, list):
                for group in inner_groups:
                    if isinstance(group, dict) and isinstance(group.get("instructions"), list):
                        all_instructions.extend(
                            i for i in group["instructions"] if isinstance(i, dict)
                        )

            program_ids: list[str] = []
            seen_programs: set[str] = set()
            for inst in all_instructions:
                pid = inst.get("programId") or inst.get("program_id")
                if isinstance(pid, str) and pid.strip() and pid.strip() not in seen_programs:
                    seen_programs.add(pid.strip())
                    program_ids.append(pid.strip())
            if not program_ids and isinstance(item.get("program_ids"), list):
                for pid in item["program_ids"]:
                    if isinstance(pid, str) and pid.strip() and pid.strip() not in seen_programs:
                        seen_programs.add(pid.strip())
                        program_ids.append(pid.strip())

            log_messages = (
                meta.get("logMessages")
                if isinstance(meta.get("logMessages"), list)
                else None
            )
            direct_hint = (
                item.get("tx_type") or item.get("activity_type") or item.get("type")
            )
            tx_type, primary_program = _extract_tx_type_and_program(
                all_instructions,
                program_ids,
                log_messages=log_messages,
                direct_hint=direct_hint if isinstance(direct_hint, str) else None,
            )
            if tx_type == "unknown" and isinstance(item.get("memo"), str) and item["memo"].strip():
                tx_type = "memo"

            parsed.append(
                WalletTransaction(
                    signature=signature,
                    timestamp=timestamp,
                    time=timestamp,
                    block_time=block_time if block_time is not None and block_time > 0 else None,
                    type=tx_type,
                    tx_type=tx_type,
                    slot=slot,
                    fee_lamports=fee_lamports,
                    fee_sol=fee_sol,
                    status=tx_status,
                    signer=signers,
                    program_ids=program_ids,
                    primary_program=primary_program,
                    solscan_url=f"https://solscan.io/tx/{signature}",
                )
            )

        return parsed, had_malformed

    def _fetch_dexscreener_prices(
        self, mints: list[str]
    ) -> tuple[bool, dict[str, tuple[float | None, str | None, str | None]]]:
        """Return (succeeded, {mint: (price_usd, symbol, name)}) using free DEX Screener batch API."""
        if not mints:
            return True, {}

        unique_mints: list[str] = []
        seen: set[str] = set()
        for mint in mints:
            if mint and mint not in seen:
                seen.add(mint)
                unique_mints.append(mint)
            if len(unique_mints) >= 30:
                break

        url = f"{self.DEXSCREENER_TOKENS_URL}/{','.join(unique_mints)}"
        try:
            response = request_read_only(
                self.client,
                "dexscreener",
                url,
                headers={"Accept": "application/json"},
            )
        except httpx.HTTPError:
            return False, {}

        if response.status_code != 200:
            return False, {}

        try:
            pairs = response.json()
        except ValueError:
            return False, {}

        if not isinstance(pairs, list):
            return False, {}

        # Select the highest-liquidity Solana pair where the queried mint is baseToken.
        best_by_mint: dict[str, tuple[float, float | None, str | None, str | None]] = {}
        for pair in pairs:
            if not isinstance(pair, dict):
                continue
            if pair.get("chainId") not in (None, "solana"):
                continue
            base = pair.get("baseToken")
            if not isinstance(base, dict):
                continue
            mint = str(base.get("address") or "").strip()
            if not mint or mint not in seen:
                continue

            liq_obj = pair.get("liquidity")
            liq_usd = (
                _parse_optional_positive_float(liq_obj.get("usd"))
                if isinstance(liq_obj, dict)
                else None
            )
            liq_rank = liq_usd if liq_usd is not None else -1.0
            price_usd = _parse_optional_positive_float(pair.get("priceUsd"))
            symbol = (
                base.get("symbol").strip()
                if isinstance(base.get("symbol"), str) and base.get("symbol").strip()
                else None
            )
            name = (
                base.get("name").strip()
                if isinstance(base.get("name"), str) and base.get("name").strip()
                else None
            )

            existing = best_by_mint.get(mint)
            if existing is None or liq_rank > existing[0]:
                best_by_mint[mint] = (liq_rank, price_usd, symbol, name)

        resolved: dict[str, tuple[float | None, str | None, str | None]] = {
            mint: (entry[1], entry[2], entry[3]) for mint, entry in best_by_mint.items()
        }
        return True, resolved

    def fetch_wallet_assets(self, address: str) -> WalletAssetsData:
        cache_key = ("solana", address, "solana_rpc_wallet_assets")
        if self.cache is not None:
            cached = self.cache.get(cache_key, WalletAssetsData)
            if cached is not None:
                return cached

        now = datetime.now(timezone.utc)
        source_url = self._solscan_account_url(address)

        bal_status, bal_reason, _, bal_result = self._rpc_call(
            "getBalance", [address, {"commitment": "confirmed"}]
        )
        if bal_status != "ok":
            return WalletAssetsData(
                source_url=source_url,
                updated_at=now,
                status=bal_status,
                reason=bal_reason,
                address=address,
            )

        lamports = _parse_optional_int(
            bal_result.get("value") if isinstance(bal_result, dict) else bal_result
        )
        if lamports is None:
            return WalletAssetsData(
                source_url=source_url,
                updated_at=now,
                status="unavailable",
                reason="invalid_payload",
                address=address,
            )

        sol_dec = Decimal(lamports) / _LAMPORTS_PER_SOL
        sol_balance = float(round(sol_dec, 9))

        aggregated_mints: dict[str, dict[str, Any]] = {}
        nft_count = 0
        token_accounts_partial = False

        for program_id, standard in (
            (SPL_TOKEN_PROGRAM_ID, "spl_token"),
            (TOKEN_2022_PROGRAM_ID, "token_2022"),
        ):
            tok_status, _, _, tok_result = self._rpc_call(
                "getTokenAccountsByOwner",
                [
                    address,
                    {"programId": program_id},
                    {"encoding": "jsonParsed", "commitment": "confirmed"},
                ],
            )
            if tok_status != "ok" or not isinstance(tok_result, dict):
                token_accounts_partial = True
                continue
            rows = tok_result.get("value")
            if not isinstance(rows, list):
                token_accounts_partial = True
                continue

            for row in rows:
                if not isinstance(row, dict):
                    continue
                info = (
                    ((row.get("account") or {}).get("data") or {}).get("parsed") or {}
                )
                if not isinstance(info, dict):
                    continue
                parsed_info = info.get("info")
                if not isinstance(parsed_info, dict):
                    continue
                mint = str(parsed_info.get("mint") or "").strip()
                tok_amt = parsed_info.get("tokenAmount")
                if not mint or not isinstance(tok_amt, dict):
                    continue
                raw_str = str(tok_amt.get("amount") or "").strip()
                decimals = _parse_optional_int(tok_amt.get("decimals"))
                raw_int = _parse_optional_int(raw_str)
                if raw_int is None or raw_int == 0 or decimals is None:
                    continue

                if decimals == 0 and raw_int == 1:
                    nft_count += 1
                    continue

                bucket = aggregated_mints.get(mint)
                if bucket is None:
                    aggregated_mints[mint] = {
                        "mint": mint,
                        "raw_int": raw_int,
                        "decimals": decimals,
                        "standard": standard,
                        "account_count": 1,
                    }
                else:
                    bucket["raw_int"] += raw_int
                    bucket["account_count"] += 1

        # Rank candidate mints for DEX Screener valuation (known tokens first, then UI balance)
        sorted_buckets = sorted(
            aggregated_mints.values(),
            key=lambda b: (
                b["mint"] in _KNOWN_TOKEN_METADATA,
                Decimal(b["raw_int"]) / (Decimal(10) ** b["decimals"]),
            ),
            reverse=True,
        )

        mints_to_price: list[str] = []
        if lamports > 0 or sorted_buckets:
            mints_to_price.append(WRAPPED_SOL_MINT)
        for bucket in sorted_buckets[: self.MAX_PRICED_MINTS_PER_BATCH]:
            if bucket["mint"] != WRAPPED_SOL_MINT:
                mints_to_price.append(bucket["mint"])

        dex_ok, market_quotes = self._fetch_dexscreener_prices(mints_to_price)

        sol_quote = market_quotes.get(WRAPPED_SOL_MINT)
        sol_price_usd = sol_quote[0] if sol_quote is not None else None
        sol_value_usd: float | None = None
        if lamports == 0:
            sol_value_usd = 0.0
        elif sol_price_usd is not None:
            sol_value_usd = round(sol_balance * sol_price_usd, 2)

        holdings: list[WalletTokenHolding] = []
        priced_count = 0
        unpriced_count = 0
        tokens_usd_sum = 0.0
        any_priced_token = False

        for bucket in sorted_buckets:
            mint = bucket["mint"]
            decimals = bucket["decimals"]
            raw_int = bucket["raw_int"]
            ui_dec = Decimal(raw_int) / (Decimal(10) ** decimals)
            ui_amount = float(round(ui_dec, min(decimals, 9)))

            quote = market_quotes.get(mint)
            known_meta = _KNOWN_TOKEN_METADATA.get(mint)
            price_usd = quote[0] if quote is not None else None
            symbol = (
                (quote[1] if quote and quote[1] else None)
                or (known_meta[0] if known_meta else None)
            )
            name = (
                (quote[2] if quote and quote[2] else None)
                or (known_meta[1] if known_meta else None)
            )

            value_usd: float | None = None
            if price_usd is not None:
                value_usd = round(ui_amount * price_usd, 2)
                tokens_usd_sum += ui_amount * price_usd
                priced_count += 1
                any_priced_token = True
            else:
                unpriced_count += 1

            holdings.append(
                WalletTokenHolding(
                    mint=mint,
                    symbol=symbol,
                    name=name,
                    token_standard=bucket["standard"],
                    account_count=bucket["account_count"],
                    raw_amount=str(raw_int),
                    decimals=decimals,
                    ui_amount=ui_amount,
                    price_usd=price_usd,
                    value_usd=value_usd,
                    solscan_url=f"https://solscan.io/token/{mint}",
                )
            )

        holdings.sort(
            key=lambda h: (
                h.value_usd is not None,
                h.value_usd if h.value_usd is not None else 0.0,
                h.ui_amount,
            ),
            reverse=True,
        )

        tokens_value_usd: float | None = None
        if not holdings:
            tokens_value_usd = 0.0 if not token_accounts_partial else None
        elif any_priced_token:
            tokens_value_usd = round(tokens_usd_sum, 2)

        total_value_usd: float | None = None
        raw_total_usd = 0.0
        has_valued_component = False
        if sol_value_usd is not None:
            raw_total_usd += sol_balance * (sol_price_usd or 0.0)
            has_valued_component = True
        if any_priced_token:
            raw_total_usd += tokens_usd_sum
            has_valued_component = True
        if has_valued_component:
            total_value_usd = round(raw_total_usd, 2)

        sol_share_pct: float | None = None
        top_symbol: str | None = None
        top_share_pct: float | None = None

        if raw_total_usd > 0:
            if sol_price_usd is not None and lamports > 0:
                sol_usd_exact = sol_balance * sol_price_usd
                sol_share_pct = round((sol_usd_exact / raw_total_usd) * 100.0, 2)
                top_symbol = "SOL"
                top_share_pct = sol_share_pct
            elif lamports == 0:
                sol_share_pct = 0.0

            for holding in holdings:
                if holding.price_usd is not None:
                    exact_val = holding.ui_amount * holding.price_usd
                    share = round((exact_val / raw_total_usd) * 100.0, 2)
                    holding.share_of_valued_portfolio_pct = share
                    if top_share_pct is None or share > top_share_pct:
                        top_share_pct = share
                        top_symbol = holding.symbol or holding.mint[:6]

        valuation_complete = (
            not token_accounts_partial
            and (lamports == 0 or sol_price_usd is not None)
            and unpriced_count == 0
        )

        is_empty_wallet = (
            lamports == 0
            and len(holdings) == 0
            and nft_count == 0
            and not token_accounts_partial
        )
        assets_status: WalletDataStatus = (
            "partial"
            if (token_accounts_partial or (not dex_ok and (lamports > 0 or len(holdings) > 0)))
            else "no_data"
            if is_empty_wallet
            else "ok"
        )
        assets_reason = (
            "token_accounts_incomplete"
            if token_accounts_partial
            else "price_feed_unavailable"
            if not dex_ok and (lamports > 0 or len(holdings) > 0)
            else None
        )

        result = WalletAssetsData(
            source_url=source_url,
            updated_at=now,
            status=assets_status,
            reason=assets_reason,
            address=address,
            sol_balance_lamports=lamports,
            sol_balance=sol_balance,
            sol_price_usd=sol_price_usd,
            sol_value_usd=sol_value_usd,
            tokens=holdings[: self.MAX_REPORTED_TOKENS],
            fungible_token_count=len(holdings),
            nft_collectible_count=nft_count,
            priced_token_count=priced_count,
            unpriced_token_count=unpriced_count,
            tokens_value_usd=tokens_value_usd,
            total_portfolio_value_usd=total_value_usd,
            sol_share_pct=sol_share_pct,
            top_holding_symbol=top_symbol,
            top_holding_share_pct=top_share_pct,
            valuation_complete=valuation_complete,
        )

        if self.cache is not None and assets_status in ("ok", "no_data"):
            self.cache.store(cache_key, result, ttl=self.CACHE_TTL_SECONDS)

        return result

    def fetch_wallet_report(self, address: str) -> WalletFullSnapshot:
        tx_data = self.fetch_wallet_transactions(address)
        if tx_data.status in ("unauthorized", "rate_limited", "unavailable", "not_configured"):
            unavailable_assets = WalletAssetsData(
                source_url=self._solscan_account_url(address),
                updated_at=tx_data.updated_at,
                status=tx_data.status,
                reason=tx_data.reason,
                address=address,
            )
            return WalletFullSnapshot(
                status=tx_data.status,
                wallet_data=tx_data,
                assets=unavailable_assets,
                activity_summary=None,
                behavior=None,
                sources_status={
                    "solana_rpc_transactions": tx_data.status,
                    "solana_rpc_assets": tx_data.status,
                    "dexscreener_prices": "unavailable",
                },
            )

        assets = self.fetch_wallet_assets(address)
        summary = summarize_wallet_activity(tx_data)
        behavior = analyze_wallet_behavior(tx_data, summary, assets)

        has_assets = bool(
            (assets.sol_balance is not None and assets.sol_balance > 0)
            or assets.fungible_token_count > 0
            or assets.nft_collectible_count > 0
        )
        overall_status: WalletDataStatus = (
            "ok" if (tx_data.status == "ok" or has_assets) else "no_data"
        )
        dex_status = (
            "unavailable"
            if assets.reason == "price_feed_unavailable"
            else "ok"
            if (assets.sol_price_usd is not None or assets.priced_token_count > 0)
            else "no_data"
        )

        return WalletFullSnapshot(
            status=overall_status,
            wallet_data=tx_data,
            assets=assets,
            activity_summary=summary,
            behavior=behavior,
            sources_status={
                "solana_rpc_transactions": tx_data.status,
                "solana_rpc_assets": assets.status,
                "dexscreener_prices": dex_status,
            },
        )


# Backward-compatible alias for imports expecting SolscanWalletClient
SolscanWalletClient = SolanaWalletClient


def get_wallet_client(request: Request) -> Iterator[SolanaWalletClient]:
    settings: Settings = getattr(request.app.state, "settings", Settings.from_env())
    if (
        get_dexscreener_client in request.app.dependency_overrides
        and get_wallet_client not in request.app.dependency_overrides
    ):
        transport = httpx.MockTransport(
            lambda req: httpx.Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "error": {"code": -32000, "message": "offline_test_transport"},
                },
            )
        )
        with httpx.Client(transport=transport, timeout=10.0) as offline_client:
            yield SolanaWalletClient(offline_client, settings.solana_rpc_url)
        return

    with httpx.Client(timeout=10.0) as client:
        yield SolanaWalletClient(
            client,
            settings.solana_rpc_url,
            cache=getattr(request.app.state, "source_cache", None),
        )
