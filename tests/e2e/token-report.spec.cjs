const { test, expect } = require('@playwright/test');

const address = 'So11111111111111111111111111111111111111112';
const updatedAt = '2026-10-21T07:57:07Z';
const analysisRoute = /\/analyses\/token\?allow_partial=true$/;

function tokenReport({ price = 106.65, onchain = { status: 'ok', updated_at: updatedAt } } = {}) {
  return {
    address,
    subject_type: 'token',
    market_data: {
      status: 'ok',
      pairs: [{ pair_address: address, dex_id: 'raydium', base_token: { symbol: 'SOL' } }],
      primary_pair_address: address,
      price_usd: price,
      liquidity_usd: 250000,
      volume_24h_usd: 10000,
      price_change_24h_percent: -2.22,
      updated_at: updatedAt,
    },
    onchain_data: onchain,
    gmgn_activity: { status: 'ok', updated_at: updatedAt },
    security_data: {
      overall_status: 'ok',
      sources: Object.fromEntries(['rugcheck', 'dexscreener', 'dextools', 'gmgn']
        .map(source => [source, { status: 'ok', updated_at: updatedAt }])),
    },
  };
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== baseURL, route => route.abort());
  await page.route(`**/api/tokens/${address}/listing`, route =>
    route.fulfill({ json: { status:'ok', dex_paid:false, updated_at:updatedAt } }));
  await page.route(`**/api/tokens/${address}/local-research`, route =>
    route.fulfill({ json: { status:'unavailable', methodology:'Fixture for unavailable RPC data.' } }));
  await page.route(`**/api/tokens/${address}/ai-analysis`, route =>
    route.fulfill({ json: { status: 'not_configured' } }));
});

async function submitAddress(page) {
  await page.goto('/analysis');
  await page.locator('#address').fill(address);
  await page.getByRole('button', { name: 'Analyze address' }).click();
  await expect(page).toHaveURL(new RegExp(`/token/${address}(?:#.*)?$`));
}

async function expectMarket(page, price) {
  await page.locator('#tab-market').click();
  const priceCell = page.locator('[data-market-value="price_usd"]');
  const liquidityCell = page.locator('[data-market-value="liquidity_usd"]');
  await expect(priceCell).toBeVisible();
  await expect(priceCell).toHaveText(price);
  await expect(liquidityCell).toBeVisible();
  await expect(liquidityCell).toHaveText('$250,000.00');
}

test('opens a token report from the form and fetches fresh data on page reload', async ({ page }) => {
  let releaseFirstResponse;
  const firstResponse = new Promise(resolve => { releaseFirstResponse = resolve; });
  const requests = [];
  await page.route(analysisRoute, async route => {
    const request = route.request();
    requests.push({ method: request.method(), body: request.postDataJSON() });
    const first = requests.length === 1;
    if (first) await firstResponse;
    await route.fulfill({ json: tokenReport({ price: first ? 106.65 : 107.75 }) });
  });

  try {
    await submitAddress(page);
    await expect(page.locator('#report-intro')).toBeHidden();
    await expect(page.locator('#loading-state')).toBeVisible();
    await expect(page.locator('#report-stage')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#report-content')).toBeHidden();
  } finally {
    releaseFirstResponse();
  }
  await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#report-stage')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#report-address')).toHaveText(address);
  await expectMarket(page, '$106.65');

  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/token/${address}#market$`));
  await expectMarket(page, '$107.75');
  expect(requests).toEqual([
    { method: 'POST', body: { address } },
    { method: 'POST', body: { address } },
  ]);
});

test('keeps market metrics visible when Solscan is unavailable', async ({ page }) => {
  await page.route(analysisRoute, route => route.fulfill({
    json: tokenReport({ onchain: { status: 'unavailable' } }),
  }));
  await submitAddress(page);
  await expectMarket(page, '$106.65');
  await expect(page.locator('#error-state')).toBeHidden();

  await page.locator('#tab-sources').click();
  const sources = page.locator('#screen-sources .report-source-notes');
  await expect(sources.getByText('Solscan / Unavailable')).toBeVisible();
  await expect(sources.getByText(/This data source is unavailable/)).toBeVisible();
  await expect(sources.getByText('DEX Screener / ok')).toBeVisible();
  await expectMarket(page, '$106.65');
});

test('shows observed risk, validated AI scores and missing metrics from fixtures', async ({ page }) => {
  const report = tokenReport();
  report.security_data.risk_summary = {risk_level:'high', verdict_summary:'Mint authority remains active.'};
  report.security_data.flags = [{source:'rugcheck', severity:'high', title:'Mint authority active', value:true}];
  await page.route(analysisRoute, route => route.fulfill({json:report}));
  await page.route(`**/api/tokens/${address}/ai-analysis`, route => route.fulfill({json:{
    status:'completed', score:39, summary:'The mint authority is still active.', metrics:[
      {key:'contract_controls', score:13, rationale:'An active authority can mint more tokens.', fact_ids:['security_data.authorities.mint_authority']},
      {key:'holder_distribution', score:null, rationale:'Holder concentration was unavailable.', fact_ids:[]},
    ],
  }}));

  await submitAddress(page);
  await page.locator('#tab-warnings').click();
  await expect(page.locator('.warning-dial strong')).toHaveText('HIGH');
  await expect(page.locator('#screen-warnings').getByText('Mint authority active', {exact:false})).toBeVisible();
  await page.locator('#tab-intelligence').click();
  await expect(page.locator('#ai-rating')).toHaveText('AI score · 39/100');
  await expect(page.locator('#ai-summary-text')).toHaveText('The mint authority is still active.');
  await page.getByText('Scores by dimension', {exact:true}).click();
  await expect(page.getByRole('heading', {name:'Contract controls'})).toBeVisible();
  await expect(page.locator('.ai-metric').filter({hasText:'Holder distribution'})).toContainText('Not scored');
});

test('allows retry after an upstream report error and hides a rejected AI score', async ({page}) => {
  let requests = 0;
  await page.route(analysisRoute, route => {
    requests += 1;
    return requests === 1 ? route.fulfill({status:504, json:{detail:'MARKET_DATA_TIMEOUT'}})
      : route.fulfill({json:tokenReport()});
  });
  await page.route(`**/api/tokens/${address}/ai-analysis`, route => route.fulfill({json:{
    status:'unavailable', rejected:true, reason:'invalid_fact_id', score:90, summary:'Unsupported assessment.',
  }}));

  await submitAddress(page);
  await expect(page.locator('#error-detail')).toContainText('took too long to respond');
  await expect(page.locator('#report-content')).toBeHidden();
  await page.locator('#retry-analysis').click();
  await expectMarket(page, '$106.65');
  await page.locator('#tab-intelligence').click();
  await expect(page.locator('#ai-summary-text')).toContainText('The AI cited data outside this report');
  await expect(page.locator('#ai-rating')).toBeHidden();
  expect(requests).toBe(2);
});
