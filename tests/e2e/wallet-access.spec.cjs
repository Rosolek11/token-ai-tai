const { generateKeyPairSync, sign } = require('node:crypto');
const { test, expect } = require('@playwright/test');

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function addressOf(key) {
  const raw = key.export({type:'spki', format:'der'}).subarray(-32);
  let number = BigInt('0x' + raw.toString('hex'));
  let address = '';
  while (number) {
    address = alphabet[Number(number % 58n)] + address;
    number /= 58n;
  }
  for (const byte of raw) {
    if (byte !== 0) break;
    address = '1' + address;
  }
  return address;
}

test.use({baseURL:'http://127.0.0.1:8011'});

for (const provider of ['Phantom', 'Trust Wallet']) {
  test(`signs in with a simulated ${provider} extension and logs out`, async ({page, baseURL}) => {
    const {publicKey, privateKey} = generateKeyPairSync('ed25519');
    const address = addressOf(publicKey);
    await page.route(url => url.origin !== baseURL, route => route.abort());
    await page.route('**/api/auth/wallet/github', route => route.fulfill({json:{login:'test-analyst'}}));
    await page.route(`**/api/wallets/${address}/assets`, route => route.fulfill({json:{
      address, status:'ok', sol_balance:2.5, fungible_token_count:1, total_portfolio_value_usd:300,
      valuation_complete:true, tokens:[{mint:'sample', symbol:'USDC', ui_amount:25}],
    }}));
    await page.exposeFunction('signTestMessage', bytes => {
      expect(Buffer.from(bytes).toString()).toContain(`Wallet: ${address}`);
      return [...sign(null, Buffer.from(bytes), privateKey)];
    });
    await page.addInitScript(({provider, address}) => {
      const signature = async message => new Uint8Array(await window.signTestMessage([...message]));
      if (provider === 'Trust Wallet') {
        window.trustwallet = {solana:{
          connect:async () => ({ publicKey: address }), signMessage:async message => ({signature:await signature(message)}),
        }};
        return;
      }
      const account = {address, chains:['solana:mainnet'], features:['solana:signMessage']};
      window.addEventListener('wallet-standard:app-ready', ({detail}) => detail.register({
        name:provider, chains:['solana:mainnet'], features:{
          'standard:connect':{connect:async () => ({accounts:[account]})},
          'solana:signMessage':{signMessage:async ({message}) => [{signature:await signature(message)}]},
        },
      }));
    }, {provider, address});
    await page.goto('/');
    await page.locator('.hero-actions').getByRole('link', {name:'Start an analysis'}).click();
    await expect(page).toHaveURL(/\/access\?next=%2Fanalysis$/);
    await expect(page.locator('#report-intro')).toBeVisible();
    await expect(page.locator('#wallet-dialog')).toBeHidden();
    await expect(page.locator('#wallet-plans tr')).toHaveCount(5);
    await expect(page.locator('#wallet-plans tr').last()).toContainText('$300');
    const popup = page.getByRole('dialog', {name:'Wallet sign-in required'});
    await expect(popup).toBeVisible();
    await expect(page.locator('#report-intro')).toBeHidden();
    await expect(popup.getByText('No XYZ tokens required.')).toBeVisible();
    await expect(popup.getByRole('button')).toHaveCount(1);
    await expect(popup.getByRole('button', {name:provider, exact:true})).toHaveCount(0);
    await popup.getByRole('button', {name:'Connect wallet'}).click();
    await expect(page).toHaveURL(/\/analysis$/);
    await expect(page.locator('#analysis-form')).toBeVisible();
    await expect(page.locator('#report-intro')).toBeHidden();
    const account = page.getByRole('button', {name:'Wallet account'});
    await expect(account).toHaveText(new RegExp(address.slice(0, 5) + '…' + address.slice(-4)));
    await account.hover();
    const accountPanel = page.getByRole('region', {name:'Connected wallet'});
    await expect(accountPanel).toContainText(address);
    await expect(accountPanel).toContainText('@test-analyst');
    await expect(accountPanel).toContainText('2.5 SOL');
    await expect(accountPanel).toContainText('USDC');
    await account.click();
    await page.locator('#analysis-title').hover();
    await expect(accountPanel).toBeVisible();
    await page.locator('#analysis-title').click();
    await expect(accountPanel).toBeHidden();
    await page.getByRole('link', {name:/Wallet access/}).click();
    await expect(page.locator('#wallet-access-status')).toHaveText(address);
    await page.getByRole('button', {name:'Disconnect wallet'}).click();
    await expect(popup.getByRole('button', {name:'Connect wallet'})).toBeVisible();
    await page.goto('/history');
    await expect(page).toHaveURL(/\/access\?next=%2Fhistory$/);
  });
}

test('only reveals the installed wallets after opening the chooser', async ({page, baseURL}) => {
  await page.route(url => url.origin !== baseURL, route => route.abort());
  await page.addInitScript(() => {
    const wallet = {connect:async () => ({}), signMessage:async () => new Uint8Array(64)};
    window.phantom = {solana:wallet};
    window.trustwallet = {solana:wallet};
  });
  await page.goto('/analysis');
  const popup = page.getByRole('dialog');
  await expect(popup.getByRole('button')).toHaveCount(1);
  await popup.getByRole('button', {name:'Connect wallet'}).click();
  await expect(popup.getByRole('button')).toHaveText(['Phantom', 'Trust Wallet']);
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await page.getByRole('button', {name:'Connect wallet'}).click();
  await expect(popup.getByRole('button')).toHaveCount(1);
});

test('offers extension installation after clicking connect without a detected wallet', async ({page, baseURL}) => {
  await page.route(url => url.origin !== baseURL, route => route.abort());
  await page.goto('/analysis');
  const popup = page.getByRole('dialog');
  await expect(popup.getByRole('link')).toHaveCount(0);
  await popup.getByRole('button', {name:'Connect wallet'}).click();
  await expect(popup.getByRole('link', {name:'Get Phantom'})).toBeVisible();
  await expect(popup.getByRole('link', {name:'Get Trust Wallet'})).toBeVisible();
});
