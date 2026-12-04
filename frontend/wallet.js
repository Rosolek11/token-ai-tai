const walletMessage = document.getElementById('wallet-message');
const walletStage = document.getElementById('wallet-stage');
const walletRetry = document.getElementById('wallet-retry');
const walletCopy = document.getElementById('wallet-copy');
const walletRefresh = document.getElementById('wallet-refresh');
const walletSolscanLink = document.getElementById('wallet-solscan-link');
const walletMoreTransactions = document.getElementById('wallet-more-transactions');

let walletAiRequestId = 0;
const initialTransactionCount = 10;
let walletTransactionRows = [];
let walletTransactionsExpanded = false;

function updateTransactionVisibility() {
  walletTransactionRows.forEach((row,index) => {
    row.hidden = !walletTransactionsExpanded && index >= initialTransactionCount;
  });
  walletMoreTransactions.hidden = walletTransactionRows.length <= initialTransactionCount;
  walletMoreTransactions.setAttribute('aria-expanded', String(walletTransactionsExpanded));
  walletMoreTransactions.textContent = walletTransactionsExpanded
    ? 'Show fewer transactions'
    : 'Show more transactions';
}
walletMoreTransactions.addEventListener('click', () => {
  walletTransactionsExpanded = !walletTransactionsExpanded;
  updateTransactionVisibility();
  if (walletTransactionsExpanded) walletTransactionRows[initialTransactionCount]?.querySelector('a')?.focus();
});

function showMessage(text, state) {
  walletMessage.textContent = text;
  walletMessage.dataset.state = state;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function formatSol(value, maxDecimals = 4) {
  const num = TokenAI.parseMarketNumber(value);
  if (num === null) return 'No data';
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: num === 0 ? 2 : 0,
    maximumFractionDigits: num > 0 && num < 0.01 ? 6 : maxDecimals,
  }).format(num)} SOL`;
}

function formatTokenAmount(value) {
  const num = TokenAI.parseMarketNumber(value);
  if (num === null) return 'No data';
  return new Intl.NumberFormat('en-US', {
    notation: num >= 1000000 ? 'compact' : 'standard',
    maximumFractionDigits: num < 1 ? 6 : 2,
  }).format(num);
}

function formatPlainPct(value) {
  const num = TokenAI.parseMarketNumber(value);
  if (num === null) return 'No data';
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(num)}%`;
}

function shortenAddr(addr) {
  if (typeof addr !== 'string' || addr.length < 12) return addr || 'No data';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function formatTxTypeLabel(rawType) {
  if (typeof rawType !== 'string' || !rawType || rawType === 'unknown') return null;
  const labels = {
    swap: 'Swap',
    sol_transfer: 'SOL transfer',
    token_transfer: 'Token transfer',
    transfer: 'Transfer',
    transfer_checked: 'Token transfer',
    stake: 'Stake',
    create_token_account: 'Create token account',
    close_account: 'Close account',
    mint_to: 'Mint',
    burn: 'Burn',
    memo: 'Memo',
  };
  if (Object.hasOwn(labels, rawType)) return labels[rawType];
  return rawType.replace(/_/g, ' ');
}

function walletTransactionRow(transaction) {
  const row = document.createElement('li');
  const date = document.createElement('time');
  const timestamp = transaction.timestamp || transaction.time;
  date.textContent = TokenAI.formatUpdatedAt(timestamp);
  if (date.textContent !== 'No data') date.dateTime = timestamp;

  const status = document.createElement('span');
  status.className = 'wallet-tx-status';
  if (status.dataset) status.dataset.status = transaction.status || 'unknown';
  const labels = { success: 'Successful', failed: 'Failed', unknown: 'Unknown status' };
  status.textContent = Object.hasOwn(labels, transaction.status) ? labels[transaction.status] : labels.unknown;
  row.append(date, status);

  const typeLabel = formatTxTypeLabel(transaction.type || transaction.tx_type);
  if (typeLabel) {
    const badge = document.createElement('span');
    badge.className = 'wallet-tx-type';
    badge.textContent = typeLabel;
    row.append(badge);
  }

  const metaParts = [];
  if (typeof transaction.primary_program === 'string' && transaction.primary_program.trim()) {
    metaParts.push(transaction.primary_program.trim());
  }
  if (TokenAI.parseMarketNumber(transaction.fee_sol) !== null) {
    metaParts.push(`Fee: ${formatSol(transaction.fee_sol, 6)}`);
  }
  if (metaParts.length > 0) {
    const meta = document.createElement('small');
    meta.className = 'wallet-tx-meta';
    meta.textContent = metaParts.join(' · ');
    row.append(meta);
  }

  if (typeof transaction.signature === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(transaction.signature)) {
    const link = document.createElement('a');
    link.href = `https://solscan.io/tx/${transaction.signature}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View on Solscan ↗';
    row.append(link);
  }
  return row;
}

function renderAssetsSection(assets) {
  const section = document.getElementById('wallet-assets-section');
  if (!section) return;
  section.hidden = !['ok', 'partial', 'no_data'].includes(assets?.status);
  const details = document.getElementById('wallet-assets-details');
  if (details) details.hidden = section.hidden;
  if (section.hidden) return;

  setText('wallet-total-usd', TokenAI.formatUsd(assets.total_portfolio_value_usd));
  setText(
    'wallet-valuation-scope',
    assets.valuation_complete
      ? 'All held assets priced'
      : assets.unpriced_token_count > 0
        ? `Excludes ${assets.unpriced_token_count} unpriced token(s)`
        : 'Market-priced holdings'
  );

  setText('wallet-sol-balance', formatSol(assets.sol_balance));
  setText(
    'wallet-sol-usd',
    TokenAI.parseMarketNumber(assets.sol_value_usd) !== null
      ? `${TokenAI.formatUsd(assets.sol_value_usd)}${TokenAI.parseMarketNumber(assets.sol_share_pct) !== null ? ` · ${formatPlainPct(assets.sol_share_pct)}` : ''}`
      : 'Native balance'
  );

  const fungibleCount = typeof assets.fungible_token_count === 'number' ? assets.fungible_token_count : 0;
  setText('wallet-token-count', String(fungibleCount));
  setText(
    'wallet-tokens-usd',
    TokenAI.parseMarketNumber(assets.tokens_value_usd) !== null
      ? `${TokenAI.formatUsd(assets.tokens_value_usd)} (${assets.priced_token_count ?? 0} priced)`
      : 'SPL & Token-2022'
  );

  setText(
    'wallet-dominant-asset',
    assets.top_holding_symbol && TokenAI.parseMarketNumber(assets.top_holding_share_pct) !== null
      ? `${assets.top_holding_symbol} (${formatPlainPct(assets.top_holding_share_pct)})`
      : 'No data'
  );
  const nftCount = typeof assets.nft_collectible_count === 'number' ? assets.nft_collectible_count : 0;
  setText('wallet-nft-count', `Collectibles / NFTs: ${nftCount}`);

  const valNote = document.getElementById('wallet-valuation-note');
  if (valNote) {
    valNote.textContent = '';
    if (assets.reason === 'price_feed_unavailable') {
      valNote.textContent = 'DEX Screener pricing was unavailable; token quantities are shown without USD valuation.';
    } else if (assets.reason === 'token_accounts_incomplete') {
      valNote.textContent = 'Some SPL token accounts could not be fetched from Solana RPC; portfolio view is partial.';
    } else if ((assets.unpriced_token_count || 0) > 0) {
      valNote.textContent = `${assets.unpriced_token_count} held token(s) have no active DEX Screener liquidity pair and are excluded from the USD total.`;
    }
    valNote.hidden = !valNote.textContent;
  }

  const holdingsList = document.getElementById('wallet-holdings-list');
  if (holdingsList && typeof holdingsList.replaceChildren === 'function') {
    const tokens = Array.isArray(assets.tokens) ? assets.tokens : [];
    if (tokens.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'security-flag-item';
      const badge = document.createElement('span');
      badge.textContent = 'EMPTY';
      const body = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = 'No fungible SPL tokens held';
      const small = document.createElement('small');
      small.textContent = 'Only native SOL or zero-balance token accounts were found on this address.';
      body.append(strong, small);
      emptyLi.append(badge, body);
      holdingsList.replaceChildren(emptyLi);
    } else {
      const items = tokens.map(token => {
        const li = document.createElement('li');
        li.className = 'security-flag-item wallet-holding-row';
        const badge = document.createElement('span');
        badge.textContent = token.token_standard === 'token_2022' ? 'TOKEN-2022' : 'SPL';
        const body = document.createElement('div');
        const strong = document.createElement('strong');
        const label = token.symbol ? `${token.symbol}${token.name && token.name !== token.symbol ? ` · ${token.name}` : ''}` : shortenAddr(token.mint);
        strong.textContent = `${label} — ${formatTokenAmount(token.ui_amount)}`;
        const small = document.createElement('small');
        const valText = TokenAI.parseMarketNumber(token.value_usd) !== null
          ? `${TokenAI.formatUsd(token.value_usd)} (${TokenAI.formatUsd(token.price_usd)} / unit${TokenAI.parseMarketNumber(token.share_of_valued_portfolio_pct) !== null ? ` · ${formatPlainPct(token.share_of_valued_portfolio_pct)}` : ''})`
          : 'Unpriced on DEX Screener';
        small.textContent = `${valText} · Mint: ${shortenAddr(token.mint)}`;
        body.append(strong, small);
        li.append(badge, body);

        if (typeof token.mint === 'string' && TokenAI.isSolanaAddress(token.mint)) {
          const link = document.createElement('a');
          link.className = 'wallet-holding-link';
          link.href = `https://solscan.io/token/${encodeURIComponent(token.mint)}`;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Solscan ↗';
          li.append(link);
        }
        return li;
      });
      holdingsList.replaceChildren(...items);
    }
  }
}

function renderBehaviorSection(behavior, summary) {
  const section = document.getElementById('wallet-behavior-section');
  if (!section) return;
  section.hidden = !behavior;
  const details = document.getElementById('wallet-behavior-details');
  if (details) details.hidden = section.hidden;
  if (section.hidden) return;

  const paceLabels = {
    none: 'NO RECENT TXS',
    low: 'LOW PACE',
    moderate: 'MODERATE PACE',
    high: 'HIGH PACE',
    burst: 'BURST PACE',
    unknown: 'SAMPLE WINDOW',
  };
  setText('wallet-pace-badge', paceLabels[behavior.activity_pace] || 'SAMPLE WINDOW');
  setText('wallet-style-label', behavior.style_label || 'Insufficient data');
  setText('wallet-behavior-summary', behavior.summary || '');
  setText('wallet-swap-share', formatPlainPct(behavior.swap_share_pct));
  setText('wallet-transfer-share', formatPlainPct(behavior.transfer_share_pct));
  setText('wallet-failure-rate', formatPlainPct(behavior.failure_rate_pct));
  setText(
    'wallet-total-fees',
    summary && TokenAI.parseMarketNumber(summary.total_fees_sol) !== null
      ? formatSol(summary.total_fees_sol, 6)
      : 'No data'
  );
  setText(
    'wallet-cadence-note',
    summary && TokenAI.parseMarketNumber(summary.estimated_txs_per_day) !== null
      ? `~${summary.estimated_txs_per_day} tx/day in sample · ${summary.unique_programs_count || 0} programs`
      : 'Network fees in decoded txs'
  );

  const signalsList = document.getElementById('wallet-signals-list');
  if (signalsList && typeof signalsList.replaceChildren === 'function') {
    const signals = Array.isArray(behavior.signals) ? behavior.signals : [];
    const items = (signals.length
      ? signals
      : [{ severity: 'info', title: 'No notable anomalies in sample', description: 'Observed activity falls within standard wallet usage.', evidence: null }]
    ).map(sig => {
      const li = document.createElement('li');
      li.className = 'security-flag-item';
      if (li.dataset) li.dataset.severity = sig.severity || 'info';
      const badge = document.createElement('span');
      badge.textContent = (sig.severity || 'info').toUpperCase();
      const body = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = sig.evidence ? `${sig.title} (${sig.evidence})` : sig.title;
      const small = document.createElement('small');
      small.textContent = sig.description || '';
      body.append(strong, small);
      li.append(badge, body);
      return li;
    });
    signalsList.replaceChildren(...items);
  }
}

function renderActivityBreakdown(summary) {
  const typeWrap = document.getElementById('wallet-type-breakdown');
  if (typeWrap && typeof typeWrap.replaceChildren === 'function') {
    const entries = Object.entries(summary?.by_type || {}).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      typeWrap.hidden = true;
      typeWrap.replaceChildren();
    } else {
      typeWrap.hidden = false;
      typeWrap.replaceChildren(
        ...entries.map(([rawType, count]) => {
          const chip = document.createElement('span');
          chip.className = 'wallet-chip';
          chip.textContent = `${formatTxTypeLabel(rawType) || 'Unknown'}: ${count}`;
          return chip;
        })
      );
    }
  }

  const windowEl = document.getElementById('wallet-activity-window');
  if (windowEl) {
    if (summary?.oldest_transaction_at && summary?.newest_transaction_at) {
      windowEl.textContent = `Sample window: ${TokenAI.formatUpdatedAt(summary.oldest_transaction_at)} → ${TokenAI.formatUpdatedAt(summary.newest_transaction_at)}`;
      windowEl.hidden = false;
    } else {
      windowEl.textContent = '';
      windowEl.hidden = true;
    }
  }
}

function aiErrorText(aiResult) {
  if (!aiResult) return 'AI analysis is currently unavailable.';
  if (aiResult.message) return aiResult.message;
  const byReason = {
    rate_limited: 'OpenRouter rate limit reached. Try again later.',
    invalid_api_key: 'OpenRouter rejected the configured API key.',
    bazaarlink_rate_limited: 'BazaarLink rate limit reached. Try again later.',
    bazaarlink_invalid_api_key: 'BazaarLink rejected the configured API key.',
    bazaarlink_insufficient_credits: 'BazaarLink reports no available credits.',
    report_expired: 'This report expired. Refresh its data to run the AI analysis.',
    copilot_unavailable: 'Copilot could not complete the analysis. Check your Copilot access or try again later.',
    copilot_session_timeout: 'Copilot took too long to open the session. Try again.',
    copilot_answer_timeout: 'Copilot took too long to generate the report. Try again.',
    copilot_completion_timeout: 'Copilot started returning a result, but the session did not finish. Try again.',
    github_login_failed: 'GitHub did not complete sign-in. Try again.',
    github_setup_failed: 'GitHub did not complete the first-time setup. Try signing in again.',
  };
  if (aiResult.reason && Object.hasOwn(byReason, aiResult.reason)) return byReason[aiResult.reason];
  if (aiResult.rejected) return 'The AI result failed validation.';
  const byStatus = {
    not_configured: 'AI analysis is not configured.',
    timeout: 'AI analysis timed out.',
    no_data: 'AI analysis has no usable input facts.',
    copilot_idle: '',
  };
  if (Object.hasOwn(byStatus, aiResult.status)) return byStatus[aiResult.status];
  return 'AI analysis is currently unavailable.';
}

function renderWalletAI(aiResult, loading = false) {
  const section = document.getElementById('wallet-ai-section');
  if (!section) return;
  const scoreEl = document.getElementById('wallet-ai-score');
  const summaryEl = document.getElementById('wallet-ai-summary');
  const factsWrap = document.getElementById('wallet-ai-facts-wrap');
  const factsEl = document.getElementById('wallet-ai-facts');

  if (loading) {
    if (scoreEl) scoreEl.hidden = true;
    if (factsWrap) factsWrap.hidden = true;
    if (summaryEl) summaryEl.textContent = aiResult?.message || 'AI analysis is loading…';
    return;
  }

  if (aiResult?.status === 'completed' && typeof aiResult.summary === 'string') {
    if (scoreEl) {
      const score = TokenAI.parseMarketNumber(aiResult.score);
      scoreEl.textContent = score !== null ? `AI score: ${Math.round(score)} / 100` : 'COMPLETED';
      scoreEl.hidden = false;
    }
    if (summaryEl) summaryEl.textContent = aiResult.summary;
    if (factsWrap && factsEl && typeof factsEl.replaceChildren === 'function') {
      const ids = Array.isArray(aiResult.fact_ids) ? aiResult.fact_ids : [];
      factsWrap.hidden = ids.length === 0;
      factsEl.replaceChildren(
        ...ids.map(fid => {
          const chip = document.createElement('span');
          chip.className = 'wallet-chip';
          chip.textContent = String(fid).replace(/\./g, ' › ').replace(/_/g, ' ');
          return chip;
        })
      );
    }
    return;
  }

  if (scoreEl) scoreEl.hidden = true;
  if (factsWrap) factsWrap.hidden = true;
  if (summaryEl) summaryEl.textContent = aiErrorText(aiResult);
}

function walletAiPath() {
  return `/api/wallets/${encodeURIComponent(walletAddress)}/ai-analysis`;
}

async function setUpWalletCopilot(report, requestId) {
  const bar = document.getElementById('wallet-copilot-account');
  const labelEl = document.getElementById('wallet-copilot-label');
  const loginEl = document.getElementById('wallet-copilot-login');
  const actionsEl = document.getElementById('wallet-copilot-actions');
  if (!bar || !actionsEl || typeof actionsEl.replaceChildren !== 'function') return;

  let account;
  try {
    account = await TokenAI.requestJson('/api/auth/github/session');
  } catch {
    account = { statusUnavailable: true };
  }
  if (requestId !== walletAiRequestId) return;

  const loginHref = `/api/auth/github/login?address=${encodeURIComponent(walletAddress)}&subject=wallet`;
  const callbackStatus = new URLSearchParams(window.location.search || '').get('github');
  const callbackFailed = ['login_failed', 'setup_failed'].includes(callbackStatus);
  if (callbackFailed && window.history?.replaceState) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash || ''}`);
  }

  let running = false;
  let ran = false;

  function renderAccount(busy = false) {
    bar.hidden = false;
    actionsEl.replaceChildren();
    if (account.statusUnavailable) {
      if (labelEl) labelEl.textContent = 'GitHub account status is unavailable. Refresh the report to try again.';
      if (loginEl) loginEl.textContent = '';
      return;
    }
    if (!account.configured && !account.setupAvailable) {
      if (labelEl) labelEl.textContent = 'GitHub sign-in is not configured on this server.';
      if (loginEl) loginEl.textContent = '';
      return;
    }
    if (!account.login) {
      if (labelEl) {
        labelEl.textContent = account.setupAvailable
          ? 'On first use, GitHub asks the owner to confirm Token AI. Then each user can sign in to their own account.'
          : 'Sign in to run the analysis with your own Copilot account.';
      }
      if (loginEl) loginEl.textContent = '';
      const signIn = document.createElement('a');
      signIn.className = 'button button--primary';
      signIn.href = loginHref;
      signIn.textContent = 'Sign in with GitHub';
      actionsEl.append(signIn);
      return;
    }

    if (labelEl) labelEl.textContent = 'Analysis uses your Copilot allowance.';
    if (loginEl) loginEl.textContent = `@${account.login}`;

    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'button button--primary';
    runBtn.disabled = busy;
    runBtn.textContent = busy ? 'Working…' : 'Run with Copilot';
    runBtn.addEventListener('click', run);

    const outBtn = document.createElement('button');
    outBtn.type = 'button';
    outBtn.className = 'report-copy';
    outBtn.disabled = busy;
    outBtn.textContent = 'Sign out';
    outBtn.addEventListener('click', logout);

    actionsEl.append(runBtn, outBtn);
  }

  async function run() {
    if (running || requestId !== walletAiRequestId) return;
    running = true;
    ran = true;
    renderAccount(true);
    renderWalletAI({ message: 'Copilot is analysing the report. This may take a few minutes.' }, true);
    try {
      const output = await TokenAI.requestJson(
        walletAiPath(),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(report.id ? { report_id: report.id } : {}),
        },
        200000
      );
      if (requestId === walletAiRequestId) renderWalletAI(output);
    } catch (error) {
      if (requestId === walletAiRequestId) renderWalletAI({ message: error.message });
    } finally {
      running = false;
      if (requestId === walletAiRequestId) renderAccount(false);
    }
  }

  async function logout() {
    renderAccount(true);
    try {
      const response = await fetch('/api/auth/github/logout', { method: 'POST', cache: 'no-store' });
      if (!response.ok) throw new Error();
      if (requestId !== walletAiRequestId) return;
      account = { ...account, login: null };
      renderAccount(false);
      renderWalletAI({ status: 'copilot_idle' });
    } catch {
      if (requestId !== walletAiRequestId) return;
      renderAccount(false);
      renderWalletAI({ message: 'Could not sign out of GitHub. Try again.' });
    }
  }

  renderAccount(false);
  renderWalletAI({ status: 'copilot_idle', reason: callbackFailed ? `github_${callbackStatus}` : null });

  if (account.login && !callbackFailed) {
    try {
      const saved = await TokenAI.requestJson(walletAiPath());
      if (!ran && account.login && requestId === walletAiRequestId && saved.status === 'completed') {
        renderWalletAI(saved);
      }
    } catch { /* Saved AI lookup is optional. */ }
  }
}

function showWalletReport(report) {
  const summary = report?.activity_summary;
  if (!summary || !['ok', 'partial', 'no_data'].includes(report.status) || !Array.isArray(report.transactions)) {
    const data = report?.wallet_data;
    const issue = TokenAI.sourceIssue({ ...data, status: report?.status ?? data?.status });
    const sourceLabel = data?.source === 'solscan' || report?.status === 'not_configured' ? 'Solscan' : 'Solana RPC';
    const unavailable = `Wallet activity is unavailable from ${sourceLabel}.`;
    showMessage(issue && issue.label !== 'No data' ? `${unavailable} · ${issue.message}` : unavailable, 'error');
    return false;
  }

  const transactions = report.transactions;
  const history = report.history_limit;
  const list = document.getElementById('wallet-transactions');
  const note = document.getElementById('wallet-history-note');
  document.getElementById('wallet-count').textContent = summary.transaction_count ?? 'No data';
  for (const status of ['success', 'failed', 'unknown']) {
    document.getElementById(`wallet-${status}`).textContent = summary.by_status
      ? summary.by_status[status] ?? 0
      : 'No data';
  }
  walletTransactionRows = transactions.map(walletTransactionRow);
  walletTransactionsExpanded = false;
  list.replaceChildren(...walletTransactionRows);
  updateTransactionVisibility();
  list.hidden = transactions.length === 0;
  document.getElementById('wallet-empty-transactions').hidden = !list.hidden;

  note.textContent = '';
  if (history?.is_truncated || history?.history_complete === false) {
    note.textContent = 'Incomplete history. Older transactions were not fetched.';
  } else if (transactions.length && history?.history_complete !== true) {
    note.textContent = 'Showing recent transactions. Full history could not be confirmed.';
  }
  note.hidden = !note.textContent;

  renderAssetsSection(report.assets);
  renderBehaviorSection(report.behavior, summary);
  renderActivityBreakdown(summary);

  document.getElementById('wallet-report').hidden = false;
  const hasHoldings = Boolean(
    report.assets && ((report.assets.sol_balance || 0) > 0 || (report.assets.fungible_token_count || 0) > 0)
  );
  showMessage(
    transactions.length || hasHoldings
      ? 'Wallet report loaded.'
      : 'No transactions found in the checked history.',
    'success'
  );
  return true;
}

let walletAddress = '';
try { walletAddress = decodeURIComponent(window.location.pathname.split('/')[2] || ''); }
catch { /* The same validation applies to malformed URLs. */ }
document.getElementById('wallet-report-address').textContent = walletAddress;
walletRetry.href = `/wallet/${encodeURIComponent(walletAddress)}`;
if (walletSolscanLink && TokenAI.isSolanaAddress(walletAddress)) {
  walletSolscanLink.href = `https://solscan.io/account/${encodeURIComponent(walletAddress)}`;
}

async function loadWalletReport() {
  walletRetry.hidden = true;
  document.getElementById('wallet-report').hidden = true;
  walletStage.setAttribute('aria-busy', 'true');
  if (walletRefresh) walletRefresh.disabled = true;
  const currentAiReq = ++walletAiRequestId;
  const copilotBar = document.getElementById('wallet-copilot-account');
  if (copilotBar) copilotBar.hidden = true;

  try {
    if (!TokenAI.isSolanaAddress(walletAddress)) {
      showMessage('Enter a valid Solana address: 32–44 Base58 characters that decode to 32 bytes.', 'error');
      return;
    }
    const storedId = new URLSearchParams(window.location.search || '').get('report');
    if (storedId !== null) {
      const saved = window.ReportHistory?.find(storedId, 'wallet', walletAddress);
      walletRetry.hidden = false;
      if (saved && showWalletReport(saved)) {
        showMessage('Showing saved report.', 'success');
        renderWalletAI({ message: 'Run a new wallet analysis to generate an AI report.' });
      } else {
        showMessage('This saved report is unavailable in this browser.', 'error');
      }
      return;
    }
    showMessage('Loading wallet activity…', '');
    const base = await TokenAI.apiBase();
    const report = await TokenAI.requestJson(`${base}/analyses/wallet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: walletAddress }),
    }, 30000);
    if (report?.address !== walletAddress || report?.subject_type !== 'wallet') {
      throw new Error('The source returned an incomplete report. Please try again.');
    }
    if (showWalletReport(report)) {
      window.ReportHistory?.save(report);
      if (report.copilot_enabled) {
        renderWalletAI({ status: 'copilot_idle' });
        void setUpWalletCopilot(report, currentAiReq);
      } else if (document.getElementById('wallet-ai-section') && report.id) {
        renderWalletAI(null, true);
        TokenAI.requestJson(
          `${base}${walletAiPath()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ report_id: report.id }),
          },
          90000
        )
          .then(aiRes => {
            if (currentAiReq === walletAiRequestId) renderWalletAI(aiRes);
          })
          .catch(() => {
            if (currentAiReq === walletAiRequestId) renderWalletAI({ status: 'unavailable' });
          });
      }
    } else {
      walletRetry.hidden = false;
    }
  } catch (error) {
    showMessage(error.message || 'The analysis service is unavailable. Please try again.', 'error');
    walletRetry.hidden = error.code === 'INVALID_ADDRESS';
  } finally {
    walletStage.setAttribute('aria-busy', 'false');
    if (walletRefresh) walletRefresh.disabled = !TokenAI.isSolanaAddress(walletAddress);
  }
}

if (walletRefresh) {
  walletRefresh.addEventListener('click', () => {
    if (window.location.search && window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    void loadWalletReport();
  });
}
if (walletCopy) {
  walletCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(walletAddress);
      walletCopy.textContent = 'Copied';
    } catch {
      walletCopy.textContent = 'Copy';
    }
  });
}

var walletRequest = window.ReportHistory?.ready?.then(loadWalletReport) || loadWalletReport();
