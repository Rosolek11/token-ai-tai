const form = document.getElementById('analysis-form');
const addressInput = document.getElementById('address');
const submitButton = document.getElementById('analysis-submit');
const message = document.getElementById('analysis-message');

function showMessage(text, state) {
  message.textContent = text;
  message.dataset.state = state;
}
function resetSubmit() {
  submitButton.disabled = false;
  submitButton.querySelector('span').textContent = 'Analyze address';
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
function showWalletReport(report, address) {
  const summary = report?.activity_summary;
  if (!summary || !['ok', 'no_data'].includes(report.status) || !Array.isArray(report.transactions)) {
    const data = report?.wallet_data;
    const issue = TokenAI.sourceIssue({ ...data, status: report?.status ?? data?.status });
    const unavailable = 'Wallet activity is unavailable from Solscan.';
    showMessage(issue && issue.label !== 'No data' ? `${unavailable} · ${issue.message}` : unavailable, 'error');
    return;
  }

  const transactions = report.transactions;
  const history = report.history_limit;
  const list = document.getElementById('wallet-transactions');
  const note = document.getElementById('wallet-history-note');
  document.getElementById('wallet-report-address').textContent = address;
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
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitButton.disabled) return;
  const address = addressInput.value.trim();
  if (!TokenAI.isSolanaAddress(address)) {
    addressInput.setAttribute('aria-invalid', 'true');
    showMessage(address ? 'Enter a valid Solana address: 32–44 Base58 characters that decode to 32 bytes.' : 'Enter a Solana address to continue.', 'error');
    addressInput.focus();
    return;
  }
  addressInput.removeAttribute('aria-invalid');
  submitButton.disabled = true;
  const subjectType = form.elements['subject-type'].value;
  if (subjectType === 'token') {
    submitButton.querySelector('span').textContent = 'Opening report…';
    window.location.assign(`/token/${encodeURIComponent(address)}`);
    return;
  }
  document.getElementById('wallet-report').hidden = true;
  submitButton.querySelector('span').textContent = 'Submitting…';
  showMessage('Submitting wallet address…', 'pending');
  try {
    const base = await TokenAI.apiBase();
    const report = await TokenAI.requestJson(`${base}/analyses/wallet`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address }),
    });
    showWalletReport(report, address);
  } catch (error) {
    if (error.code === 'INVALID_ADDRESS') {
      addressInput.setAttribute('aria-invalid', 'true');
      addressInput.focus();
    }
    showMessage(error.message || 'The analysis service is unavailable. Please try again.', 'error');
  }
  finally { resetSubmit(); }
});
addressInput.addEventListener('input', () => {
  addressInput.removeAttribute('aria-invalid');
  showMessage('', '');
});
document.getElementById('use-example').addEventListener('click', () => {
  addressInput.value = 'So11111111111111111111111111111111111111112';
  addressInput.removeAttribute('aria-invalid');
  showMessage('', '');
  addressInput.focus();
});
// A form restored from the back/forward cache must be usable again.
window.addEventListener('pageshow', resetSubmit);
