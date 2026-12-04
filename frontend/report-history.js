/* Local snapshots for the report history. Provider and Copilot credentials stay on the server. */
window.ReportHistory = (() => {
  const legacyKey = 'token-ai-report-history-v1';
  let key = null;
  const ready = TokenAI.requestJson('/api/auth/wallet/session').then(session => {
    key = session.required ? (session.address ? legacyKey + ':' + session.address : null) : legacyKey;
  }).catch(() => { /* Keep history closed when session status is unknown. */ });
  const maxEntries = 50;
  const maxCharacters = 1500000;
  const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  function reportMatches(report, type, address) {
    if (report?.subject_type !== type || report.address !== address) return false;
    if (type === 'token') {
      const market = report.market_data;
      return ['ok', 'no_data', 'unavailable'].includes(market?.status) && Array.isArray(market.pairs)
        && market.pairs.every(pair => pair && typeof pair === 'object');
    }
    return type === 'wallet' && ['ok', 'partial', 'no_data'].includes(report.status) && Boolean(report.activity_summary)
      && Array.isArray(report.transactions) && report.transactions.every(tx => tx && typeof tx === 'object');
  }

  function entries() {
    if (!key) return [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(item => item && typeof item.id === 'string' && idPattern.test(item.id) && typeof item.createdAt === 'string'
        && Number.isFinite(Date.parse(item.createdAt)) && TokenAI.isSolanaAddress(item.address)
        && reportMatches(item.report, item.type, item.address));
    } catch { return []; }
  }

  function save(report) {
    if (!key) return;
    const {id, created_at: createdAt, subject_type: type, address} = report;
    if (typeof id !== 'string' || !idPattern.test(id) || typeof createdAt !== 'string'
        || !Number.isFinite(Date.parse(createdAt)) || !TokenAI.isSolanaAddress(address)
        || !reportMatches(report, type, address)) return;
    const snapshot = {...report};
    delete snapshot.ai_analysis;
    const next = [{id, createdAt, type, address, report:snapshot}, ...entries().filter(item => item.id !== id)]
      .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, maxEntries);
    for (let size = next.length; size > 0; size = size > 1 ? Math.floor(size / 2) : 0) {
      const serialized = JSON.stringify(next.slice(0, size));
      if (serialized.length > maxCharacters) continue;
      try {
        window.localStorage.setItem(key, serialized);
        return;
      } catch { /* Continue with fewer entries if browser storage is full. */ }
    }
  }

  function find(id, type, address) {
    return entries().find(item => item.id === id && item.type === type && item.address === address)?.report;
  }

  function reportUrl({id, type, address}) {
    return `/${type}/${encodeURIComponent(address)}?report=${encodeURIComponent(id)}`;
  }

  return { ready, entries, save, find, reportUrl };
})();
