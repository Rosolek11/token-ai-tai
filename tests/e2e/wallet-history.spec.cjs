const { test, expect } = require('@playwright/test');

const address = '7xKXtg2CW87d8V6zXKBq7cM8Y2FPHwzaAkxqEqD7x4rH';
const token = 'So11111111111111111111111111111111111111112';
const createdAt = '2026-11-25T18:00:00Z';
const walletId = 'c0ffee00-0000-4000-8000-000000000001';
const walletReport = {
  id: walletId, address, subject_type:'wallet', created_at:createdAt, status:'ok',
  activity_summary:{transaction_count:1, by_status:{success:1, failed:0, unknown:0}},
  history_limit:{history_complete:false},
  transactions:[{signature:'5'.repeat(87), timestamp:createdAt, status:'success'}],
};

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== baseURL, route => route.abort());
  await page.route(/\/(?:analyses|api\/tokens)\//, route => route.abort());
});

test('wallet mode validates addresses, shows loading and opens saved activity without refetching', async ({page}) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const requests = [];
  await page.route('**/analyses/wallet', async route => {
    requests.push(route.request().postDataJSON());
    await pending;
    await route.fulfill({ json:walletReport });
  });
  try {
    await page.goto('/analysis');
    await page.getByRole('radio', {name:/Wallet/}).check();
    await expect(page.locator('#analysis-scope')).toContainText('recent sample');
    await page.locator('#address').fill('bad-address');
    await page.getByRole('button', {name:'Analyze wallet'}).click();
    await expect(page.locator('#address')).toHaveAttribute('aria-invalid','true');
    await expect(page.locator('#analysis-message')).toContainText('Enter a valid Solana address');
    expect(requests).toEqual([]);
    await page.getByRole('button', {name:/Try an example/}).click();
    await expect(page.locator('#address')).toHaveValue(address);
    await page.getByRole('button', {name:'Analyze wallet'}).click();
    await expect(page).toHaveURL(new RegExp(`/wallet/${address}$`));
    await expect(page.locator('#report-intro')).toBeVisible();
    await expect(page.locator('#report-app')).toHaveAttribute('inert','');
    await expect(page.locator('#report-intro')).toBeHidden();
    await expect(page.locator('#wallet-message')).toHaveText('Loading wallet activity…');
    await expect(page.locator('#wallet-stage')).toHaveAttribute('aria-busy','true');
  } finally { release(); }
  await expect(page.locator('#wallet-count')).toHaveText('1');
  await expect(page.locator('#wallet-success')).toHaveText('1');
  await expect(page.locator('#wallet-transactions a')).toHaveAttribute('href', `https://solscan.io/tx/${'5'.repeat(87)}`);
  await expect(page.locator('#wallet-history-note')).toContainText('Incomplete history');
  await page.getByRole('link', {name:/Report history/}).click();
  const saved = page.locator('#report-history-list a');
  await expect(saved).toContainText('Wallet');
  await expect(saved).toContainText(address);
  await expect(saved.locator('time')).toHaveAttribute('datetime', createdAt);
  await saved.click();
  await expect(page).toHaveURL(new RegExp(`/wallet/${address}\\?report=${walletId}$`));
  await expect(page.locator('#wallet-message')).toHaveText('Showing saved report.');
  await expect(page.locator('#wallet-count')).toHaveText('1');
  expect(requests).toEqual([{address}]);
});

test('wallet report distinguishes backend validation errors and an empty transaction sample', async ({page}) => {
  await page.route('**/analyses/wallet', route => route.fulfill({status:422, json:{detail:'INVALID_ADDRESS'}}));
  await page.goto(`/wallet/${address}`);
  await expect(page.locator('#wallet-message')).toContainText('Enter a valid Solana address');
  await expect(page.locator('#wallet-report')).toBeHidden();
  await page.unroute('**/analyses/wallet');
  await page.route('**/analyses/wallet', route => route.fulfill({json:{
    ...walletReport, status:'no_data', transactions:[], activity_summary:{transaction_count:0, by_status:{}},
  }}));
  await page.reload();
  await expect(page.locator('#wallet-message')).toHaveText('No transactions found in the checked history.');
  await expect(page.locator('#wallet-count')).toHaveText('0');
  await expect(page.locator('#wallet-transactions')).toBeHidden();
});

test('history handles empty, multiple pages and the original token snapshot', async ({page}) => {
  await page.goto('/history');
  await expect(page.getByRole('heading', {name:'No reports yet'})).toBeVisible();
  await expect(page.locator('#history-pagination')).toBeHidden();
  await page.evaluate(({walletReport, token}) => {
    for (let n = 0; n < 10; n += 1) window.ReportHistory.save({
      ...walletReport, id:`c0ffee00-0000-4000-8000-${String(n + 10).padStart(12, '0')}`,
      created_at:new Date(Date.UTC(2026, 10, 26 + n)).toISOString(),
    });
    window.ReportHistory.save({
      id:'c0ffee00-0000-4000-8000-000000000099', created_at:'2026-11-25T18:00:00Z',
      subject_type:'token', address:token, market_data:{status:'ok', pairs:[{pair_address:token}], price_usd:88.1},
    });
  }, {walletReport, token});
  await page.reload();
  const rows = page.locator('#report-history-list li');
  await expect(rows).toHaveCount(10);
  await expect(rows.first().locator('time')).toHaveAttribute('datetime','2026-12-05T00:00:00.000Z');
  await expect(page.locator('#history-page')).toHaveText('Page 1 of 2');
  await page.getByRole('button', {name:'Next page'}).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('button', {name:'Next page'})).toBeDisabled();
  await expect(page.locator('#history-page')).toHaveText('Page 2 of 2');
  await page.getByRole('button', {name:'Previous page'}).click();
  await expect(rows).toHaveCount(10);
  await page.getByRole('button', {name:'Next page'}).click();
  const snapshotRequests = [];
  page.on('request', request => {
    if (/\/(analyses|api\/tokens)\//.test(new URL(request.url()).pathname)) snapshotRequests.push(request.url());
  });
  await rows.first().getByRole('link', {name:/Token/}).click();
  await expect(page.locator('#report-status')).toHaveText('Showing saved report.');
  await page.locator('#tab-market').click();
  await expect(page.locator('[data-market-value="price_usd"]')).toHaveText('$88.10');
  await expect(page).toHaveURL(/\?report=c0ffee00-0000-4000-8000-000000000099#market$/);
  expect(snapshotRequests).toEqual([]);
});
