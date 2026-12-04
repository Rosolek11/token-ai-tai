const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const address = 'So11111111111111111111111111111111111111112';
const read = name => fs.readFileSync(path.join(__dirname, '../frontend', name), 'utf8');
function element() {
  return {
    hidden: false, disabled: false, textContent: '', value: '', className: '',
    dataset: {}, listeners: {}, attributes: {}, children: {},
    addEventListener(event, handler) { this.listeners[event] = handler; },
    append(...nodes) { this.appended = [...(this.appended || []), ...nodes]; },
    replaceChildren(...nodes) { this.appended = nodes; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    focus() { this.focused = true; },
    querySelector(selector) { return this.children[selector]; },
  };
}
function page(fetchHandler = async () => { throw new Error('Unexpected request'); }, pathname = '/analysis') {
  const names = ['analysis-form', 'address', 'analysis-submit', 'analysis-message', 'use-example', 'analysis-scope', 'example-label', 'paste-address',
    'wallet-stage', 'wallet-message', 'wallet-retry', 'wallet-copy', 'wallet-refresh', 'wallet-solscan-link',
    'wallet-report', 'wallet-report-address', 'wallet-count', 'wallet-success', 'wallet-failed',
    'wallet-unknown', 'wallet-transactions', 'wallet-history-note',
    'wallet-assets-section', 'wallet-total-usd', 'wallet-valuation-scope', 'wallet-sol-balance', 'wallet-sol-usd',
    'wallet-token-count', 'wallet-tokens-usd', 'wallet-dominant-asset', 'wallet-nft-count', 'wallet-valuation-note', 'wallet-holdings-list',
    'wallet-behavior-section', 'wallet-pace-badge', 'wallet-style-label', 'wallet-behavior-summary',
    'wallet-swap-share', 'wallet-transfer-share', 'wallet-failure-rate', 'wallet-total-fees', 'wallet-cadence-note', 'wallet-signals-list',
    'wallet-ai-section', 'wallet-ai-score', 'wallet-copilot-account', 'wallet-copilot-label', 'wallet-copilot-login', 'wallet-copilot-actions',
    'wallet-ai-summary', 'wallet-ai-facts-wrap', 'wallet-ai-facts', 'wallet-type-breakdown', 'wallet-activity-window',
    'wallet-more-transactions', 'wallet-empty-transactions',
    'market-report', 'loading-state', 'error-state', 'report-content', 'refresh-report', 'refresh-label', 'report-last-updated',
    'retry-analysis', 'copy-address', 'report-address', 'report-stage', 'report-state-badge',
    'report-state-label', 'report-status', 'source-state', 'source-led', 'error-title',
    'error-detail', 'empty-market', 'market-unavailable', 'partial-market', 'report-token-name', 'pair-summary', 'copy-feedback',
    'security-report', 'security-verdict', 'security-flags-count', 'security-flags-list',
    'top-holders-list', 'security-overall-status', 'security-source-state', 'security-source-led'];
  const elements = Object.fromEntries(names.map(name => [name, element()]));
  elements.address.value = address;
  elements['analysis-form'].elements = { 'subject-type': { value: 'token' } };
  elements['analysis-submit'].children.span = element();
  for (const key of ['price_usd', 'liquidity_usd', 'volume_24h_usd', 'price_change_24h_percent', 'updated_at']) {
    elements['market-report'].children[`[data-market-value="${key}"]`] = element();
  }
  elements['market-report'].children['[data-market-source]'] = element();
  for (const src of ['rugcheck', 'dexscreener', 'dextools', 'gmgn']) {
    elements['security-report'].children[`[data-security-source="${src}"]`] = element();
    elements['security-report'].children[`[data-source-status="${src}"]`] = element();
  }
  for (const key of [
    'risk_level', 'safety_score', 'normalized_score', 'risk_score', 'is_honeypot', 'rugged',
    'dextools_score', 'flags_counts', 'mint_authority_active', 'mint_authority',
    'freeze_authority_active', 'freeze_authority', 'mutable_metadata', 'update_authority',
    'token_program', 'transfer_fee_pct', 'buy_sell_tax', 'contract_verification',
    'blacklist_scam_check', 'holder_count', 'top_holder_pct', 'top_holder_address',
    'top_5_holders_pct', 'top_10_holders_pct', 'creator_balance_pct', 'creator_address',
    'insider_summary', 'bundled_supply_pct', 'snipers_and_rugs', 'total_market_liquidity_usd',
    'lp_locked_pct', 'lp_burned_pct', 'lp_locked_usd', 'lp_providers_count', 'fdv_mcap',
    'short_term_volume', 'short_term_price_change', 'txns_buys_sells_24h', 'buy_sell_ratio_24h',
    'txns_short_term', 'pair_age_boosts', 'dex_list', 'supply_decimals', 'verification_status', 'social_links'
  ]) {
    elements['security-report'].children[`[data-security-value="${key}"]`] = element();
  }
  elements['security-report'].children['[data-rugcheck-source]'] = element();
  const navigations = [];
  const listeners = {};
  const context = {
    document: { getElementById: name => elements[name], createElement: tagName => ({ ...element(), tagName }) },
    location: { origin: 'https://token.example.test', pathname, assign: url => navigations.push(url) },
    addEventListener: (name, handler) => { listeners[name] = handler; },
    setTimeout, clearTimeout, AbortController, TypeError, URL, URLSearchParams, Intl, Date, fetch: fetchHandler,
    navigator: { clipboard: { writeText: async () => {} } },
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(read('analysis-common.js'), context);
  return { context, elements, navigations, listeners,
    common: context.TokenAI,
    form() { vm.runInContext(read('analysis.js'), context); },
    wallet() { vm.runInContext(read('wallet.js'), context); return context.walletRequest; },
    report() { vm.runInContext(read('token.js'), context); return context.reportRequest; },
    submit() { return elements['analysis-form'].listeners.submit({ preventDefault() {} }); },
    metric: key => elements['market-report'].children[`[data-market-value="${key}"]`].textContent,
  };
}

function mountWorkspace({ context, elements }) {
  function addTree(parent, tagName) {
    parent.tagName = tagName;
    parent.nodes = [];
    parent.children[Symbol.iterator] = () => parent.nodes.values();
    parent.append = (...nodes) => parent.nodes.push(...nodes);
    parent.prepend = (...nodes) => parent.nodes.unshift(...nodes);
    parent.replaceChildren = (...nodes) => { parent.nodes = nodes; };
    parent.before = () => {};
    parent.querySelectorAll = () => [];
    parent.classList = {
      add: name => { parent.className = name; },
      contains: name => parent.className.split(' ').includes(name),
    };
    const query = parent.querySelector.bind(parent);
    parent.querySelector = selector => query(selector) || parent.nodes.find(node => node.tagName === selector);
    return parent;
  }
  Object.values(elements).forEach(el => addTree(el));
  const body = addTree(element(), 'body');
  body.style = { setProperty() {} };
  Object.assign(context.document, {
    body,
    createElement: tag => addTree(element(), tag),
    querySelector: () => undefined,
  });
  context.location.hash = '';
  context.history = { replaceState(_state, _unused, hash) { context.location.hash = hash; } };
  vm.runInContext(read('report-workspace.js'), context);
  return id => elements['security-report'].nodes.find(node => node.id === 'screen-' + id);
}
const config = () => ({ ok: true, json: async () => ({ apiBaseUrl: '' }) });
const data = (market = {}) => ({
  subject_type: 'token', address, market_data: {
    status: 'ok', pairs: [{ pair_address: 'pair', dex_id: 'raydium', base_token: { symbol: 'SOL' } }],
    primary_pair_address: 'pair', price_usd: 106.65, liquidity_usd: 0,
    volume_24h_usd: 100, price_change_24h_percent: -2.22,
    updated_at: '2026-10-21T07:57:07Z', ...market,
  },
});
const ok = value => ({ ok: true, json: async () => value });
test('the first visit offers GitHub sign-in before local registration', async () => {
  const current = page(async url => {
    if (url === '/api/client-config') return config();
    if (url === '/api/auth/github/session') return ok({configured:false, setupAvailable:true, login:null});
    return ok({...data(), copilot_enabled:true});
  }, '/token/' + address);
  const screen = mountWorkspace(current);
  await current.report();
  await new Promise(resolve => setImmediate(resolve));
  const account = screen('ai').nodes.find(node => node.className === 'ai-summary')
    .nodes.find(node => node.className === 'copilot-account');
  const link = account.nodes[1].nodes[0];
  assert.equal(link.textContent, 'Sign in with GitHub');
  assert.equal(link.href, `/api/auth/github/login?address=${address}`);
});
test('Copilot report signs in separately and generates only after a click', async () => {
  const requests = [];
  const current = page(async (url, options) => {
    requests.push([url, options?.method]);
    if (url === '/api/client-config') return config();
    if (url === '/api/auth/github/session') return ok({configured:true, login:'alice'});
    if (url === '/api/auth/github/logout') return {ok:true};
    if (url.endsWith('/ai-analysis')) return ok(options.method === 'POST' ?
      {status:'completed', score:41, summary:'Report from Alice’s Copilot.'} : {status:'no_data'});
    return ok({...data(), copilot_enabled:true});
  }, '/token/' + address);
  const screen = mountWorkspace(current);
  await current.report();
  await new Promise(resolve => setImmediate(resolve));
  const ai = screen('ai').nodes.find(node => node.className === 'ai-summary');
  const account = ai.nodes.find(node => node.className === 'copilot-account');
  assert.equal(account.hidden, false);
  const [details, actions] = account.nodes;
  assert.equal(details.nodes[1].textContent, '@alice');
  assert.equal(requests.filter(([url,method]) => url.endsWith('/ai-analysis') && method === 'POST').length, 0);
  await actions.nodes[0].listeners.click();
  assert.equal(requests.filter(([url,method]) => url.endsWith('/ai-analysis') && method === 'POST').length, 1);
  const summary = ai.nodes.find(node => node.id === 'ai-summary-text');
  assert.equal(summary.textContent, 'Report from Alice’s Copilot.');
  await account.nodes[1].nodes[1].listeners.click();
  assert.equal(summary.textContent, '');
  assert.equal(account.nodes[1].nodes[0].href, `/api/auth/github/login?address=${address}`);
});
for (const value of [undefined, null, '', ' ', '\t\n', false, true, [], {}, 'NaN', 'Infinity', 'invalid']) {
  test(`missing or invalid metric stays unavailable: ${JSON.stringify(value)}`, () => {
    const current = page();
    assert.equal(current.common.formatUsd(value), 'No data');
    assert.equal(current.common.formatPercent(value), 'No data');
  });
}
test('zero, tiny prices and negative changes remain distinct from missing data', () => {
  const current = page();
  assert.equal(current.common.formatUsd(0), '$0.00');
  assert.equal(current.common.formatUsd('0.00000001'), '$0.00000001');
  assert.equal(current.common.formatPercent(0), '+0%');
  assert.equal(current.common.formatPercent(-2.22), '-2.22%');
});
test('report renders metrics, exact source and clears stale values on empty response', () => {
  const current = page();
  const source_url = 'https://api.dexscreener.com/token-pairs/v1/solana/' + address;
  current.common.updateMarketReport(data({ source_url }), address);
  assert.equal(current.metric('price_usd'), '$106.65');
  assert.equal(current.metric('liquidity_usd'), '$0.00');
  assert.equal(current.metric('price_change_24h_percent'), '-2.22%');
  assert.notEqual(current.metric('updated_at'), 'No data');
  assert.equal(current.elements['market-report'].children['[data-market-source]'].href, source_url);
  current.common.updateMarketReport({ market_data: {} }, address);
  for (const metric of ['price_usd','liquidity_usd','volume_24h_usd','price_change_24h_percent','updated_at']) assert.equal(current.metric(metric), 'No data');
});
test('market metrics name their source and share a timestamp for the section', () => {
  const current = page();
  const card = element(); card.children.dd = element();
  card.querySelector = selector => card.children[selector] || (selector === '[data-metric-provenance]' ? card.appended?.find(node => node.dataset.metricProvenance) : undefined);
  current.elements['market-report'].querySelectorAll = () => [card];
  current.context.document.createElement = () => element();
  current.common.updateMarketReport(data(), address);
  const provenance = card.appended[0];
  assert.equal(provenance.textContent, 'DEX Screener');
  assert.notEqual(current.metric('updated_at'), 'No data');
  assert.equal(current.elements['market-report'].children['[data-market-value="updated_at"]'].attributes.datetime, data().market_data.updated_at);
});
for (const source_url of ['javascript:alert(1)', 'http://example.test', 'malformed']) {
  test(`unsafe source falls back to DEX Screener: ${source_url}`, () => {
    const current = page();
    current.common.updateMarketReport(data({ source_url }), address);
    assert.equal(current.elements['market-report'].children['[data-market-source]'].href, 'https://dexscreener.com/solana/' + address);
  });
}
for (const value of [address, '1'.repeat(32), '1'.repeat(31) + '2', '1' + 'z'.repeat(42), 'JEKNVnkbo3jma5nREBBJCDoXFVeKkD56V3xKrvRmWxFG']) {
  test(`accepts a 32-byte Solana address: ${value}`, () => assert.equal(page().common.isSolanaAddress(value), true));
}
for (const value of ['', 'invalid-address-!', '1'.repeat(31), '1'.repeat(33), 'z'.repeat(32), 'z'.repeat(44), '1'.repeat(64)]) {
  test(`invalid input makes no request or navigation: ${value}`, async () => {
    const current = page();
    current.form();
    current.elements.address.value = value;
    await current.submit();
    assert.equal(current.elements.address.attributes['aria-invalid'], 'true');
    assert.equal(current.elements['analysis-message'].dataset.state, 'error');
    assert.equal(current.navigations.length, 0);
  });
}
test('token submit navigates to address URL, blocks duplicate navigation and resets on back', async () => {
  const current = page();
  current.form();
  current.elements.address.value = ' ' + address + ' ';
  await current.submit();
  await current.submit();
  assert.deepEqual(current.navigations, ['/token/' + address]);
  assert.equal(current.elements['analysis-submit'].disabled, true);
  current.listeners.pageshow();
  assert.equal(current.elements['analysis-submit'].disabled, false);
});
test('example fills the address and clears validation errors', () => {
  const current = page();
  current.form();
  current.elements.address.value = 'invalid';
  current.elements['use-example'].listeners.click();
  assert.equal(current.elements.address.value, address);
  assert.equal(current.elements.address.focused, true);
});
test('wallet mode explains the scope, has its own example and routes to the wallet report', async () => {
  const current = page();
  current.form();
  current.elements['analysis-form'].elements['subject-type'].value = 'wallet';
  current.elements['analysis-form'].listeners.change({target:{name:'subject-type'}});
  assert.match(current.elements['analysis-scope'].textContent, /recent sample/);
  current.elements['use-example'].listeners.click();
  const wallet = current.elements.address.value;
  assert.ok(current.common.isSolanaAddress(wallet));
  assert.notEqual(wallet, address);
  await current.submit();
  assert.deepEqual(current.navigations, ['/wallet/' + wallet]);
});

function walletPage(report, aiReport = { status: 'not_configured' }) {
  const calls = [];
  const current = page(async (url, options) => {
    calls.push({url, options});
    if (url === '/api/client-config') return ok({apiBaseUrl:'https://api.example.test/'});
    if (url.endsWith('/ai-analysis')) return ok(aiReport);
    return ok({subject_type:'wallet', address, ...report});
  }, '/wallet/' + address);
  return {...current, calls};
}
const signature = '5'.repeat(87);
const timestamp = '2026-01-02T03:04:05Z';
const walletReport = {
  status: 'ok',
  activity_summary: { transaction_count: 2, by_status: { success: 1, failed: 1 } },
  history_limit: { is_truncated: true, history_complete: false },
  transactions: [{ signature, timestamp, status: 'success' }, { signature: '6'.repeat(87), status: 'failed' }],
};
test('wallet report renders summary, dated Solscan links and a notice for truncated history', async () => {
  const { calls, elements, wallet, common } = walletPage(walletReport);
  await wallet();
  assert.equal(calls[1].url, 'https://api.example.test/analyses/wallet');
  assert.equal(calls[1].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[1].options.body), {address});
  assert.equal(elements['wallet-stage'].attributes['aria-busy'], 'false');
  assert.equal(elements['wallet-report'].hidden, false);
  assert.equal(elements['wallet-report-address'].textContent, address);
  assert.deepEqual(['count', 'success', 'failed', 'unknown'].map(key => elements[`wallet-${key}`].textContent), [2, 1, 1, 0]);
  assert.equal(elements['wallet-transactions'].hidden, false);
  const [first, second] = elements['wallet-transactions'].appended;
  const [date, status, link] = first.appended;
  assert.equal(date.tagName, 'time');
  assert.equal(date.dateTime, timestamp);
  assert.equal(date.textContent, common.formatUpdatedAt(timestamp));
  assert.equal(status.textContent, 'Successful');
  assert.equal(link.href, 'https://solscan.io/tx/' + signature);
  assert.equal(second.appended[0].textContent, 'No data');
  assert.equal(elements['wallet-history-note'].hidden, false);
  assert.match(elements['wallet-history-note'].textContent, /Incomplete history/);
});
test('wallet report reports an empty checked window separately', async () => {
  const { elements, wallet } = walletPage({
    status: 'no_data',
    activity_summary: { transaction_count: 0, by_status: {} },
    history_limit: { is_truncated: false, history_complete: null },
    transactions: [],
  });
  await wallet();
  assert.equal(elements['wallet-report'].hidden, false);
  assert.equal(elements['wallet-count'].textContent, 0);
  assert.equal(elements['wallet-transactions'].hidden, true);
  assert.equal(elements['wallet-history-note'].hidden, true);
  assert.match(elements['wallet-message'].textContent, /No transactions found in the checked history/);
});
test('wallet report does not show zero counts when Solscan is unavailable', async () => {
  const { elements, wallet } = walletPage({ status: 'not_configured', activity_summary: null, transactions: [] });
  await wallet();
  assert.equal(elements['wallet-report'].hidden, true);
  assert.equal(elements['wallet-message'].dataset.state, 'error');
  assert.match(elements['wallet-message'].textContent, /activity is unavailable from Solscan/);
  assert.match(elements['wallet-message'].textContent, /not configured/);
});
for (const [status, reason, message] of [
  ['rate_limited', 'rate_limited', /API rate limit reached. Try again later/],
  ['unavailable', 'timeout', /did not respond in time. Try again/],
]) {
  test(`wallet report explains provider failure and allows resubmission: ${reason}`, async () => {
    const report = { status, wallet_data: { reason }, activity_summary: null, transactions: [] };
    const { elements, wallet, calls } = walletPage(report);
    await wallet();
    assert.equal(elements['wallet-report'].hidden, true);
    assert.match(elements['wallet-message'].textContent, message);
    assert.equal(elements['wallet-stage'].attributes['aria-busy'], 'false');
    assert.equal(elements['wallet-retry'].hidden, false);
    assert.equal(elements['wallet-retry'].href, '/wallet/' + address);
    assert.deepEqual(calls.filter(call => call.options?.method === 'POST').map(call => JSON.parse(call.options.body)), [{ address }]);
  });
}
test('wallet report marks unknown coverage and skips links for malformed signatures', async () => {
  const { elements, wallet } = walletPage({
    ...walletReport,
    history_limit: { is_truncated: false, history_complete: null },
    transactions: [{ signature: '../account', timestamp, status: 'unknown' }],
  });
  await wallet();
  assert.match(elements['wallet-history-note'].textContent, /Full history could not be confirmed/);
  assert.equal(elements['wallet-transactions'].appended[0].appended.length, 2);
});
test('wallet report renders keyless RPC assets, behavioral signals and AI summary', async () => {
  const { elements, wallet } = walletPage({
    id: 'c0ffee00-0000-4000-8000-000000000011',
    status: 'ok',
    assets: {
      status: 'ok',
      sol_balance: 2.5,
      sol_value_usd: 250,
      sol_share_pct: 55.6,
      fungible_token_count: 1,
      priced_token_count: 1,
      unpriced_token_count: 0,
      nft_collectible_count: 2,
      tokens_value_usd: 200,
      total_portfolio_value_usd: 450,
      top_holding_symbol: 'SOL',
      top_holding_share_pct: 55.6,
      valuation_complete: true,
      tokens: [{
        mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USD Coin',
        token_standard: 'spl_token',
        ui_amount: 200,
        price_usd: 1,
        value_usd: 200,
        share_of_valued_portfolio_pct: 44.4,
      }],
    },
    activity_summary: {
      transaction_count: 1,
      by_status: { success: 1 },
      by_type: { swap: 1 },
      total_fees_sol: 0.000015,
    },
    behavior: {
      style: 'active_dex_trader',
      style_label: 'Active DEX trader',
      activity_pace: 'moderate',
      summary: 'DEX swaps dominate recent activity.',
      swap_share_pct: 100,
      transfer_share_pct: 0,
      failure_rate_pct: 0,
      signals: [{ code: 'dex_exposure', severity: 'info', title: 'Direct DEX swap activity', description: 'AMM swaps observed.', evidence: '1 swap(s)' }],
    },
    history_limit: { is_truncated: false, history_complete: null },
    transactions: [{ signature, timestamp, status: 'success', type: 'swap', primary_program: 'Jupiter', fee_sol: 0.000015 }],
  }, {
    status: 'completed',
    score: 82,
    summary: 'Portfel wykazuje przejrzystą strukturę SOL i USDC.',
    fact_ids: ['assets.sol_balance'],
  });
  await wallet();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements['wallet-assets-section'].hidden, false);
  assert.equal(elements['wallet-total-usd'].textContent, '$450.00');
  assert.equal(elements['wallet-sol-balance'].textContent, '2.5 SOL');
  assert.equal(elements['wallet-behavior-section'].hidden, false);
  assert.equal(elements['wallet-style-label'].textContent, 'Active DEX trader');
  assert.equal(elements['wallet-ai-score'].textContent, 'AI score: 82 / 100');
  assert.equal(elements['wallet-ai-summary'].textContent, 'Portfel wykazuje przejrzystą strukturę SOL i USDC.');
});
test('report waits with spinner, hides old content and prevents parallel requests', async () => {
  let resolveConfig;
  let calls = 0;
  const current = page(async () => {
    calls += 1;
    return calls === 1 ? new Promise(resolve => { resolveConfig = resolve; }) : ok(data());
  }, '/token/' + address);
  const pending = current.report();
  assert.equal(current.elements['loading-state'].hidden, false);
  assert.equal(current.elements['report-content'].hidden, true);
  assert.equal(current.elements['report-stage'].attributes['aria-busy'], 'true');
  assert.equal(current.elements['refresh-report'].disabled, true);
  await current.context.loadReport();
  assert.equal(calls, 1);
  resolveConfig(config());
  await pending;
  assert.equal(current.elements['loading-state'].hidden, true);
  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.elements['refresh-report'].disabled, false);
  assert.equal(current.elements['report-state-badge'].dataset.state, 'ready');
});
test('refresh keeps the report visible, updates its time and ignores duplicate requests', async () => {
  let reports = 0;
  let finishRefresh;
  const current = page(async url => {
    if (url === '/api/client-config') return config();
    if (url.includes('/ai-analysis')) return ok({status:'not_configured'});
    if (!url.includes('/analyses/token')) throw new Error(`Unexpected request: ${url}`);
    reports += 1;
    if (reports === 1) return ok(data());
    return new Promise(resolve => { finishRefresh = () => resolve(ok({...data({price_usd:201}),created_at:new Date().toISOString()})); });
  }, '/token/' + address);

  await current.report();
  assert.equal(current.elements['report-last-updated'].dataset.state, 'current');
  const pending = current.elements['refresh-report'].listeners.click();
  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.elements['loading-state'].hidden, true);
  assert.equal(current.elements['report-state-badge'].dataset.state, 'refreshing');
  assert.equal(current.elements['refresh-label'].textContent, 'Refreshing…');
  assert.equal(current.elements['refresh-report'].disabled, true);

  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reports, 2);
  await current.context.loadReport();
  assert.equal(reports, 2);
  finishRefresh();
  await pending;

  assert.equal(current.metric('price_usd'), '$201.00');
  assert.match(current.elements['report-status'].textContent, /^Report refreshed · Market data retrieved at \d{2}:\d{2}:\d{2}$/);
  assert.equal(current.elements['report-state-badge'].dataset.state, 'ready');
  assert.equal(current.elements['refresh-report'].disabled, false);
  assert.equal(current.elements['report-last-updated'].dataset.state, 'current');
});
test('failed refresh preserves the previous report and marks its age as stale', async () => {
  let reports = 0;
  const current = page(async url => {
    if (url === '/api/client-config') return config();
    if (url.includes('/ai-analysis')) return ok({status:'not_configured'});
    if (!url.includes('/analyses/token')) throw new Error(`Unexpected request: ${url}`);
    reports += 1;
    if (reports === 1) return ok(data());
    throw new TypeError('Failed to fetch');
  }, '/token/' + address);

  await current.report();
  const previousPrice = current.metric('price_usd');
  const previousTimestamp = current.elements['report-last-updated'].attributes.datetime;
  await current.elements['refresh-report'].listeners.click();

  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.elements['error-state'].hidden, true);
  assert.equal(current.metric('price_usd'), previousPrice);
  assert.equal(current.elements['report-state-badge'].dataset.state, 'stale');
  assert.match(current.elements['report-status'].textContent, /Refresh failed.*last updated/);
  assert.match(current.elements['report-status'].textContent, /Cannot reach the analysis service/);
  assert.equal(current.elements['report-last-updated'].dataset.state, 'stale');
  assert.match(current.elements['report-last-updated'].textContent, /Showing previous data/);
  assert.equal(current.elements['report-last-updated'].attributes.datetime, previousTimestamp);
  assert.equal(current.elements['refresh-report'].disabled, false);
});
test('direct report visit and page reload use the address in the URL', async () => {
  for (let reload = 0; reload < 2; reload++) {
    const calls = [];
    const current = page(async (url, options) => {
      calls.push({url, options});
      return calls.length === 1 ? config() : ok(data());
    }, '/token/' + address);
    await current.report();
    assert.equal(current.elements['report-address'].textContent, address);
    assert.equal(calls[1].url, 'https://token.example.test/analyses/token?allow_partial=true');
    assert.equal(calls[1].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].options.body), {address});
    assert.equal(current.metric('price_usd'), '$106.65');
    assert.equal(current.elements['report-token-name'].textContent, 'SOL / Market snapshot');
  }
});
test('no pairs show a distinct empty state with no invented zeros', async () => {
  let calls = 0;
  const market = { status:'no_data', pairs:[], primary_pair_address:null, price_usd:null, liquidity_usd:null, volume_24h_usd:null, price_change_24h_percent:null };
  const current = page(async () => ++calls === 1 ? config() : ok(data(market)), '/token/' + address);
  await current.report();
  assert.equal(current.elements['report-state-badge'].dataset.state, 'no_data');
  assert.equal(current.elements['empty-market'].hidden, false);
  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.elements['partial-market'].hidden, true);
  assert.equal(current.metric('price_usd'), 'No data');
});

test('complete report renders Solscan fixture and keeps other sections visible through provider outages', async () => {
  const security = {
    overall_status: 'partial',
    sources: { rugcheck: { status: 'ok' } },
    risk_summary: { risk_level: 'high' },
    authorities: { mint_authority_active: false },
    market_activity: { total_supply: 5000 },
    holder_distribution: { holder_count: 52, top_10_holders_pct: 23 },
  };
  const snapshots = [
    {
      ...data(),
      security_data: security,
      onchain_data: {
        status: 'partial',
        supply: { ui_amount: 4200, decimals: 9 },
        metadata: { mint_authority: null, freeze_authority: address },
        holder_count: 50,
        holder_sample: { sample_size: 1, top_10_count: 1, top_10_share_percent: 25, calculation_basis: 'total_supply' },
        holders: [{ owner: address, ui_amount: 1050, share_percent: 25 }],
      },
    },
    {
      ...data({ status:'unavailable', reason:'timeout', pairs:[], price_usd:null, updated_at:null }),
      security_data: security,
      onchain_data: { status:'not_configured', reason:'missing_api_key' },
    },
  ];
  const current = page(async url => url === '/api/client-config' ? config() : url.includes('/ai-analysis') ? ok({status:'not_configured'}) : ok(snapshots.shift()), '/token/' + address);
  const screen = mountWorkspace(current);
  const contents = node => [node.textContent, ...(node.nodes || []).flatMap(contents)].join(' ');

  await current.report();
  const overview = contents(screen('intelligence'));
  assert.match(overview, /Price \/ USD \$106\.65/);
  assert.match(overview, /Observed risk · HIGH/);
  assert.match(overview, /Incomplete data coverage/);
  assert.match(contents(screen('ai')), /Evidence confidence Limited/);
  assert.doesNotMatch(contents(screen('ai')), /Missing or incomplete sources|Conflicting readings/);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(contents(screen('ai')), /AI analysis is not configured\./);
  assert.match(contents(screen('ai')), /Price \/ USD · \$106\.65 · DEX Screener/);
  assert.equal(screen('ai').nodes.find(node => node.className === 'ai-summary').nodes.find(node => node.id === 'ai-rating').hidden,true);
  current.context.ReportWorkspace.renderAI({}, {
    status:'completed', score:41, summary:'Ocena danych.',
    metrics:[
      {key:'liquidity_depth',score:0,rationale:'Brak płynności.',fact_ids:['market_data.liquidity_usd']},
      {key:'ownership_integrity',score:null,rationale:'Brak pokrycia.',fact_ids:[]},
    ],
  });
  assert.match(contents(screen('ai')), /Liquidity depth 0\/100.*market data › liquidity usd/);
  assert.match(contents(screen('ai')), /Ownership integrity Not scored/);
  const holders = contents(screen('holders'));
  assert.match(holders, /Total supply 4,200 Solscan/);
  const risk = contents(screen('warnings'));
  assert.match(risk, /Mint authority Renounced/);
  assert.match(risk, /Freeze authority Active Solscan/);
  assert.match(risk, /Top 10 concentration 25% Solscan holder sample/);
  assert.match(risk, /1 sampled · 50 reported holders.*Holders included in Top 10: 1/);
  assert.match(holders, new RegExp(address + '\\s+1,050 25%'));

  await current.context.loadReport();
  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.elements['error-state'].hidden, true);
  assert.equal(current.elements['market-unavailable'].hidden, false);
  assert.equal(current.elements['empty-market'].hidden, true);
  assert.equal(current.elements['report-state-badge'].dataset.state, 'partial');
  assert.match(contents(screen('intelligence')), /Price \/ USD No data.*Observed risk · HIGH/);
  assert.match(contents(screen('holders')), /Total supply 5,000 Security aggregation/);
  assert.match(contents(screen('warnings')), /Reported holder count 52.*Top 10 concentration 23%/);
  assert.match(contents(screen('warnings')), /Freeze authority No data/);
  assert.match(contents(screen('sources')), /DEX Screener \/ Timed out.*Solscan \/ Not configured/);
  assert.doesNotMatch(contents(screen('holders')), /4,200|1,050|25%/);
});
test('partial metrics retain real zero and disclose missing metrics', async () => {
  let calls = 0;
  const current = page(async () => ++calls === 1 ? config() : ok(data({price_usd:null})), '/token/' + address);
  await current.report();
  assert.equal(current.elements['partial-market'].hidden, false);
  assert.equal(current.metric('liquidity_usd'), '$0.00');
  assert.equal(current.metric('price_usd'), 'No data');
});
for (const [status, code, message] of [
  [504, 'MARKET_DATA_TIMEOUT', /took too long/],
  [502, 'MARKET_DATA_UNAVAILABLE', /temporarily unavailable/],
  [429, null, /API rate limit reached. Try again later/],
]) {
  test(`HTTP ${status} has a specific message and can be retried`, async () => {
    let calls = 0;
    const current = page(async () => {
      calls += 1;
      if (calls % 2 === 1) return config();
      if (calls !== 2) return ok(data());
      return {ok:false,status,json:async()=>{
        if (!code) throw new SyntaxError('Not JSON');
        return {detail:code};
      }};
    }, '/token/' + address);
    await current.report();
    assert.equal(current.elements['error-state'].hidden, false);
    assert.equal(current.elements['report-content'].hidden, true);
    assert.equal(current.elements['loading-state'].hidden, true);
    assert.equal(current.elements['retry-analysis'].disabled, false);
    assert.match(current.elements['error-detail'].textContent, message);
    await current.elements['retry-analysis'].listeners.click();
    assert.equal(current.elements['error-state'].hidden, true);
    assert.equal(current.elements['report-state-badge'].dataset.state, 'ready');
  });
}
test('a report address rejected by the backend can be corrected instead of retried', async () => {
  const current = page(async url => url === '/api/client-config' ? config() :
    {ok:false,status:422,json:async()=>({detail:'INVALID_ADDRESS'})}, '/token/' + address);
  await current.report();
  assert.equal(current.elements['error-state'].hidden, false);
  assert.equal(current.elements['error-title'].textContent, 'This address is not valid.');
  assert.equal(current.elements['retry-analysis'].hidden, true);
  assert.equal(current.elements['refresh-report'].disabled, true);
});
test('a missing Solscan response leaves the rest of the token report available', async () => {
  let requests = 0;
  const current = page(async url => {
    if (url === '/api/client-config') return config();
    if (url.includes('/ai-analysis')) return ok({status:'not_configured'});
    const onchain_data = ++requests === 1 ? {status:'no_data'} : {status:'rate_limited', http_status:429};
    return ok({...data(), onchain_data});
  }, '/token/' + address);
  const screen = mountWorkspace(current);
  const contents = node => [node.textContent, ...(node.nodes || []).flatMap(contents)].join(' ');
  await current.report();
  assert.match(contents(screen('sources')), /Solscan \/ No data.*This source returned no data for this address/);
  assert.equal(current.elements['report-content'].hidden, false);
  assert.equal(current.metric('price_usd'), '$106.65');
  await current.elements['refresh-report'].listeners.click();
  assert.match(contents(screen('sources')), /Solscan \/ API limit reached.*Try again later/);
  assert.equal(current.elements['report-content'].hidden, false);
});
for (const failure of ['network','json','wrong-address','missing-market']) {
  test(`failed report hides all previous data: ${failure}`, async () => {
    let calls = 0;
    const current = page(async () => {
      if (++calls === 1) return config();
      if (failure === 'network') throw new TypeError('Failed to fetch');
      if (failure === 'json') return {ok:true,json:async()=>{throw new Error('bad json');}};
      return ok(failure === 'wrong-address' ? {...data(),address:'1'.repeat(32)} : {address,subject_type:'token'});
    }, '/token/' + address);
    await current.report();
    assert.equal(current.elements['report-content'].hidden, true);
    assert.equal(current.elements['error-state'].hidden, false);
    assert.equal(current.elements['refresh-report'].disabled, false);
    assert.equal(current.elements['report-stage'].attributes['aria-busy'], 'false');
  });
}
for (const invalid of ['invalid', '%E0%A4', '1'.repeat(64)]) {
  test(`invalid report URL avoids API requests: ${invalid}`, async () => {
    const current = page(undefined, '/token/' + invalid);
    await current.report();
    assert.equal(current.elements['error-state'].hidden, false);
    assert.equal(current.elements['retry-analysis'].disabled, true);
  });
}
test('a browser request timeout restores an actionable error', async () => {
  const current = page(async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), {name:'AbortError'})));
  }), '/token/' + address);
  current.context.setTimeout = callback => { queueMicrotask(callback); return 1; };
  current.context.clearTimeout = () => {};
  await current.report();
  assert.equal(current.elements['error-state'].hidden, false);
  assert.match(current.elements['error-detail'].textContent, /timed out/);
  assert.equal(current.elements['retry-analysis'].disabled, false);
});
test('security report renders normalized flags, parameters and unavailable sources', () => {
  const current = page();
  current.common.updateMarketReport({
    ...data(),
    security_data: {
      overall_status: 'partial',
      risk_summary: { risk_level: 'low', safety_score: 87.5, normalized_score: 12.5, risk_score: 100, is_honeypot: false, rugged: false, total_flags_count: 2, critical_flags_count: 0, warning_flags_count: 0, safe_flags_count: 2, verdict_summary: 'Aggregated from rugcheck, dexscreener.' },
      authorities: { mint_authority_active: false, freeze_authority_active: false, mutable_metadata: false, is_token_2022: false, transfer_fee_pct: 0, is_open_source: true, is_proxy: false },
      holder_distribution: { holder_count: 485210, top_holder_pct: 12.5, top_5_holders_pct: 18.0, top_10_holders_pct: 21.0, creator_balance_pct: 2.5, bundled_supply_pct: 4.2, sniper_holders_count: 3, dev_rug_history_count: 0, top_holders: [{ address, pct: 12.5, ui_amount: 1000, is_insider: false }] },
      liquidity_security: { total_market_liquidity_usd: 30632649.49, lp_locked_pct: 94.5, lp_burned_pct: 91.5, lp_locked_usd: 28000000 },
      market_activity: { fdv_usd: 61200000000, market_cap_usd: 50100000000, buys_24h: 12400, sells_24h: 10000, total_txns_24h: 22400, buy_sell_ratio_24h: 1.24, pair_age_hours: 48, active_boosts: 2, total_supply: 1000000000, token_decimals: 9 },
      verification_and_metadata: { jupiter_verified: true, dextools_score: 92, buy_tax_pct: 0, sell_tax_pct: 0, is_blacklisted: false, is_potentially_scam: false },
      flags: [{ code: 'mint_authority', title: 'Mint authority', severity: 'ok', source: 'rugcheck', description: 'Mint authority is renounced.' }],
      sources: {
        rugcheck: { status: 'ok' },
        dexscreener: { status: 'ok' },
        dextools: { status: 'unavailable', reason: 'rate_limited' },
        gmgn: { status: 'unavailable', reason: 'missing_api_key' },
      },
    },
  }, address);
  assert.equal(current.elements['security-report'].children['[data-security-value="risk_level"]'].textContent, 'LOW');
  assert.equal(current.elements['security-report'].children['[data-security-value="mint_authority_active"]'].textContent, 'Renounced');
  assert.equal(current.elements['security-report'].children['[data-security-value="lp_locked_pct"]'].textContent, '94.5%');
  assert.equal(current.elements['security-report'].children['[data-source-status="rugcheck"]'].textContent, 'OK');
  assert.match(current.elements['security-report'].children['[data-source-status="dextools"]'].textContent, /UNAVAILABLE/);
  assert.match(current.elements['security-report'].children['[data-source-status="gmgn"]'].textContent, /UNAVAILABLE/);
});
