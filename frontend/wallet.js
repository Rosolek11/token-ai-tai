const walletMessage = document.getElementById('wallet-message');
const walletStage = document.getElementById('wallet-stage');
const walletRetry = document.getElementById('wallet-retry');

function showMessage(text, state) {
  walletMessage.textContent = text;
  walletMessage.dataset.state = state;
}
function walletTransactionRow(transaction) {
  const row = document.createElement('li');
  const date = document.createElement('time');
  const timestamp = transaction.timestamp || transaction.time;
  date.textContent = TokenAI.formatUpdatedAt(timestamp);
  if (date.textContent !== 'No data') date.dateTime = timestamp;

  const status = document.createElement('span');
  const labels = { success: 'Successful', failed: 'Failed', unknown: 'Unknown status' };
  status.textContent = Object.hasOwn(labels, transaction.status) ? labels[transaction.status] : labels.unknown;
  row.append(date, status);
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
function showWalletReport(report) {
  const summary = report?.activity_summary;
  if (!summary || !['ok', 'no_data'].includes(report.status) || !Array.isArray(report.transactions)) {
    const data = report?.wallet_data;
    const issue = TokenAI.sourceIssue({ ...data, status: report?.status ?? data?.status });
    const unavailable = 'Wallet activity is unavailable from Solscan.';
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
  list.replaceChildren(...transactions.map(walletTransactionRow));
  list.hidden = transactions.length === 0;

  note.textContent = '';
  if (history?.is_truncated || history?.history_complete === false) {
    note.textContent = 'Incomplete history. Older transactions were not fetched.';
  } else if (transactions.length && history?.history_complete !== true) {
    note.textContent = 'Showing recent transactions. Full history could not be confirmed.';
  }
  note.hidden = !note.textContent;

  document.getElementById('wallet-report').hidden = false;
  showMessage(transactions.length ? 'Wallet report loaded.' : 'No transactions found in the checked history.', 'success');
  return true;
}

let walletAddress = '';
try { walletAddress = decodeURIComponent(window.location.pathname.split('/')[2] || ''); }
catch { /* The same validation applies to malformed URLs. */ }
document.getElementById('wallet-report-address').textContent = walletAddress;
walletRetry.href = `/wallet/${encodeURIComponent(walletAddress)}`;

async function loadWalletReport() {
  walletRetry.hidden = true;
  document.getElementById('wallet-report').hidden = true;
  try {
    if (!TokenAI.isSolanaAddress(walletAddress)) {
      showMessage('Enter a valid Solana address: 32–44 Base58 characters that decode to 32 bytes.', 'error');
      return;
    }
    const storedId = new URLSearchParams(window.location.search).get('report');
    if (storedId !== null) {
      const saved = window.ReportHistory?.find(storedId, 'wallet', walletAddress);
      walletRetry.hidden = false;
      if (saved && showWalletReport(saved)) {
        showMessage('Showing saved report.', 'success');
      } else {
        showMessage('This saved report is unavailable in this browser.', 'error');
      }
      return;
    }
    const base = await TokenAI.apiBase();
    const report = await TokenAI.requestJson(`${base}/analyses/wallet`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({address:walletAddress}),
    }, 30000);
    if (report?.address !== walletAddress || report?.subject_type !== 'wallet') {
      throw new Error('The source returned an incomplete report. Please try again.');
    }
    if (showWalletReport(report)) window.ReportHistory?.save(report);
    else walletRetry.hidden = false;
  } catch (error) {
    showMessage(error.message || 'The analysis service is unavailable. Please try again.', 'error');
    walletRetry.hidden = error.code === 'INVALID_ADDRESS';
  } finally {
    walletStage.setAttribute('aria-busy', 'false');
  }
}
var walletRequest = loadWalletReport();
