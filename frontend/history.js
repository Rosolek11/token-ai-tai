const list = document.getElementById('report-history-list');
const empty = document.getElementById('report-history-empty');
const pagination = document.getElementById('history-pagination');
const previous = document.getElementById('history-prev');
const next = document.getElementById('history-next');
const pageLabel = document.getElementById('history-page');
const pageSize = 10;
let page = 1;

function renderRow(entry) {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href = ReportHistory.reportUrl(entry);
  const kind = document.createElement('span');
  kind.className = 'history-kind';
  kind.dataset.kind = entry.type;
  kind.textContent = entry.type === 'wallet' ? 'Wallet' : 'Token';
  const address = document.createElement('code');
  address.textContent = entry.address;
  const date = document.createElement('time');
  date.dateTime = entry.createdAt;
  date.textContent = TokenAI.formatUpdatedAt(entry.createdAt);
  const arrow = document.createElement('span');
  arrow.className = 'history-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '↗';
  link.append(kind, address, date, arrow);
  row.append(link);
  return row;
}

function renderHistory() {
  const entries = ReportHistory.entries().sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  page = Math.max(1, Math.min(page, pageCount));
  list.replaceChildren(...entries.slice((page - 1) * pageSize, page * pageSize).map(renderRow));
  list.hidden = entries.length === 0;
  empty.hidden = entries.length > 0;
  pagination.hidden = pageCount === 1;
  previous.disabled = page === 1;
  next.disabled = page === pageCount;
  pageLabel.textContent = `Page ${page} of ${pageCount}`;
}

previous.addEventListener('click', () => { page -= 1; renderHistory(); if (previous.disabled) next.focus(); });
next.addEventListener('click', () => { page += 1; renderHistory(); if (next.disabled) previous.focus(); });
window.addEventListener('pageshow', () => { void ReportHistory.ready.then(renderHistory); });
void ReportHistory.ready.then(renderHistory);
