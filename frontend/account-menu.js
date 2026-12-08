(() => {
  const api = '/api/auth/wallet';
  const refreshAfter = 60_000;
  const decimal = new Intl.NumberFormat(undefined, {maximumFractionDigits: 8});
  const usd = new Intl.NumberFormat(undefined, {style:'currency', currency:'USD'});

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function shorten(address) { return `${address.slice(0, 5)}…${address.slice(-4)}`; }
  function number(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  async function get(path) {
    const response = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(15_000)});
    if (!response.ok) throw new Error('Account request failed');
    return response.json();
  }

  function init() {
    const header = document.querySelector('.site-header .header-actions');
    if (!header) return;
    const root = element('div', null, 'account-menu');
    const toggle = element('button', null, 'account-toggle');
    const key = element('code');
    const caret = element('span', '⌄');
    const panel = element('section', null, 'account-panel');
    const heading = element('h2', 'Connected wallet');
    const addressLine = element('div', null, 'account-address');
    const addressText = element('code');
    const copy = element('button', 'Copy');
    const github = element('span', 'Checking GitHub…');
    const holdings = element('div', 'Loading holdings…', 'account-holdings');
    const reportLink = element('a', 'View wallet report');
    const logout = element('button', 'Disconnect wallet');
    const feedback = element('p', null, 'account-feedback');
    let address = null;
    let pinned = false;
    let updated = 0;
    let loadingFor = null;
    let revision = 0;

    root.hidden = true;
    panel.hidden = true;
    panel.id = 'wallet-account-panel';
    heading.id = 'wallet-account-heading';
    panel.setAttribute('aria-labelledby', heading.id);
    toggle.type = copy.type = logout.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', panel.id);
    toggle.setAttribute('aria-label', 'Wallet account');
    caret.setAttribute('aria-hidden', 'true');
    feedback.setAttribute('role', 'status');
    const githubRow = element('div', null, 'account-github');
    githubRow.append(element('strong', 'GitHub'), github);
    const links = element('div', null, 'account-links');
    links.append(reportLink, logout);
    addressLine.append(addressText, copy);
    toggle.append(key, caret);
    panel.append(heading, addressLine, githubRow, holdings, links, feedback);
    root.append(toggle, panel);
    header.append(root);

    function renderAssets(assets) {
      if (!['ok', 'partial', 'no_data'].includes(assets.status)) {
        holdings.textContent = 'Wallet holdings unavailable';
        return;
      }
      const metrics = element('dl', null, 'account-metrics');
      const sol = number(assets.sol_balance);
      const count = number(assets.fungible_token_count);
      const value = number(assets.total_portfolio_value_usd);
      for (const [label, amount] of [
        ['SOL balance', sol === null ? 'No data' : `${decimal.format(sol)} SOL`],
        ['Token types', count === null ? 'No data' : decimal.format(count)],
        [assets.valuation_complete ? 'Estimated value' : 'Known value', value === null ? 'No data' : usd.format(value)],
      ]) {
        const row = element('div');
        row.append(element('dt', label), element('dd', amount));
        metrics.append(row);
      }
      holdings.replaceChildren(metrics);
      const tokens = (Array.isArray(assets.tokens) ? assets.tokens : []).slice(0, 4);
      if (!tokens.length) return;
      const list = element('ul', null, 'account-tokens');
      for (const token of tokens) {
        if (!token || typeof token.mint !== 'string') continue;
        const row = element('li');
        const label = element('span', token.symbol || shorten(token.mint));
        label.title = token.name || token.mint;
        label.setAttribute('translate', 'no');
        const quantity = number(token.ui_amount);
        row.append(label, element('span', quantity === null ? 'No data' : decimal.format(quantity)));
        list.append(row);
      }
      if (list.childElementCount) holdings.append(element('h3', 'Token balances'), list);
    }

    async function loadDetails() {
      if (!address || loadingFor === address || Date.now() - updated < refreshAfter) return;
      const active = address;
      loadingFor = active;
      const githubRead = get(api + '/github').then(data => {
        if (address === active) github.textContent = data.login ? '@' + data.login : 'Not signed in';
      }).catch(() => { if (address === active) github.textContent = 'GitHub status unavailable'; });
      const assetsRead = get(`/api/wallets/${encodeURIComponent(active)}/assets`).then(data => {
        if (address === active && data.address === active) renderAssets(data);
        else if (address === active) holdings.textContent = 'Wallet holdings unavailable';
      }).catch(() => { if (address === active) holdings.textContent = 'Wallet holdings unavailable'; });
      await Promise.all([githubRead, assetsRead]);
      if (address === active) { updated = Date.now(); loadingFor = null; }
    }

    function open() {
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      void loadDetails();
    }
    function close() {
      pinned = false;
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
    root.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') open(); });
    root.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && !pinned && !panel.contains(document.activeElement)) close();
    });
    toggle.addEventListener('click', () => {
      if (pinned) close();
      else { pinned = true; open(); }
    });
    document.addEventListener('pointerdown', event => { if (!root.contains(event.target)) close(); });
    root.addEventListener('focusout', event => { if (!root.contains(event.relatedTarget)) close(); });
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault();
        toggle.focus();
        close();
      }
    });
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(address); feedback.textContent = 'Wallet address copied'; }
      catch { feedback.textContent = 'Select the wallet address to copy it.'; }
    });
    logout.addEventListener('click', async () => {
      logout.disabled = true;
      try {
        const response = await fetch(api + '/logout', {method:'POST'});
        if (!response.ok) throw new Error();
        location.assign('/access');
      } catch { feedback.textContent = 'Could not disconnect the wallet. Try again.'; }
      finally { logout.disabled = false; }
    });

    async function refreshSession() {
      const request = ++revision;
      try {
        const session = await get(api + '/session');
        if (request !== revision || session.address === address) return;
        close();
        address = session.address;
        root.hidden = !address;
        updated = 0;
        loadingFor = null;
        if (address) {
          key.textContent = shorten(address);
          addressText.textContent = address;
          reportLink.href = `/wallet/${encodeURIComponent(address)}`;
          github.textContent = 'Checking GitHub…';
          holdings.textContent = 'Loading holdings…';
          feedback.textContent = '';
        }
      } catch { /* Leave the account control unchanged if the session cannot be checked. */ }
    }
    window.addEventListener('pageshow', event => { if (event.persisted) void refreshSession(); });
    window.addEventListener('focus', refreshSession);
    void refreshSession();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
