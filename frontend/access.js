(() => {
  const api = '/api/auth/wallet';
  const providers = document.getElementById('wallet-providers');
  const actions = document.getElementById('wallet-session-actions');
  const status = document.getElementById('wallet-access-status');
  const dialog = document.getElementById('wallet-dialog');
  const dialogStatus = document.getElementById('wallet-dialog-status');
  const connectButton = document.getElementById('wallet-connect');
  const openButton = document.getElementById('wallet-open-dialog');
  const continueLink = document.getElementById('wallet-continue');
  const wallets = new Set();
  const known = [
    ['Phantom', 'https://phantom.com/download', () => window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null)],
    ['Trust Wallet', 'https://trustwallet.com/browser-extension', () => window.trustwallet?.solana],
    ['Solflare', 'https://solflare.com/', () => window.solflare],
    ['Backpack', 'https://backpack.app/', () => window.backpack?.solana || window.backpack],
  ];
  let busy = false;
  let choosing = false;
  let session;

  function destination() {
    const raw = new URLSearchParams(location.search).get('next') || '/analysis';
    try {
      const target = new URL(raw, location.origin);
      if (target.origin === location.origin && (/^\/(analysis|history)\/?$/.test(target.pathname)
          || /^\/(token|wallet)\/[1-9A-HJ-NP-Za-km-z]{32,44}\/?$/.test(target.pathname))) {
        return target.pathname + target.search + target.hash;
      }
    } catch { /* Use the analysis entry point. */ }
    return '/analysis';
  }

  function notify(message, error = false) {
    const target = dialog.open ? dialogStatus : status;
    target.textContent = message;
    target.dataset.error = String(error);
  }

  const post = (path, body) => TokenAI.requestJson(api + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  });

  function standardConnector(wallet) {
    const connect = wallet.features?.['standard:connect'];
    const signer = wallet.features?.['solana:signMessage'];
    if (!wallet.chains?.includes('solana:mainnet') || !connect?.connect || !signer?.signMessage) return null;
    return async () => {
      const { accounts } = await connect.connect();
      const account = accounts.find(item => item.chains.includes('solana:mainnet') && item.features.includes('solana:signMessage'));
      if (!account) throw new Error('Select a Solana mainnet account that supports message signing.');
      return {address:account.address, sign:async message => (await signer.signMessage({account, message}))[0]?.signature};
    };
  }

  function injectedConnector(provider) {
    if (!provider?.connect || !provider?.signMessage) return null;
    return async () => {
      const account = await provider.connect();
      const address = (account?.publicKey || provider.publicKey)?.toString();
      return {address, sign:async message => {
        const signed = await provider.signMessage(message);
        return signed?.signature || signed;
      }};
    };
  }

  function connectors() {
    const available = new Map(known.map(([name, install, detect]) => [name, {install, connect:injectedConnector(detect())}]));
    for (const wallet of wallets) {
      const connect = standardConnector(wallet);
      if (!connect) continue;
      const name = [...available.keys()].find(item => item.toLowerCase() === wallet.name.toLowerCase()) || wallet.name;
      available.set(name, {...available.get(name), connect});
    }
    return available;
  }

  function draw() {
    if (!session) return;
    actions.hidden = !session.address && session.required;
    openButton.hidden = !actions.hidden || dialog.open;
    connectButton.hidden = choosing;
    connectButton.disabled = busy;
    providers.hidden = !choosing || !dialog.open;
    if (providers.hidden) return;
    const available = [...connectors()];
    const installed = available.filter(([, wallet]) => wallet.connect);
    providers.replaceChildren(...(installed.length ? installed : available).map(([name, {install, connect}]) => {
      const item = document.createElement(connect ? 'button' : 'a');
      item.textContent = connect ? name : 'Get ' + name;
      if (connect) {
        item.type = 'button';
        item.disabled = busy;
        item.addEventListener('click', () => signIn(connect));
      } else {
        item.href = install;
        item.target = '_blank';
        item.rel = 'noopener noreferrer';
      }
      return item;
    }));
  }

  function showSignIn() {
    choosing = false;
    if (!dialog.open) dialog.showModal();
    notify('');
    draw();
  }

  openButton.addEventListener('click', showSignIn);
  connectButton.addEventListener('click', () => {
    const installed = [...connectors().values()].filter(wallet => wallet.connect);
    if (installed.length === 1) {
      void signIn(installed[0].connect);
      return;
    }
    choosing = true;
    notify(installed.length ? 'Choose your Solana wallet.' : 'Install a Solana wallet extension, then return to connect.');
    draw();
    providers.firstElementChild?.focus();
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    choosing = false;
    draw();
    if (!openButton.hidden) openButton.focus();
  });

  async function signIn(connect) {
    if (busy) return;
    busy = true;
    draw();
    try {
      notify('Connect your wallet and select a Solana account.');
      const {address, sign} = await connect();
      if (!TokenAI.isSolanaAddress(address)) throw new Error('Select a valid Solana address in your wallet.');
      const {nonce, message} = await post('/challenge', {address});
      notify('Approve the sign-in message in your wallet.');
      const signature = await sign(new TextEncoder().encode(message));
      if (!(signature instanceof Uint8Array) || signature.length !== 64) throw new Error('The wallet returned an invalid signature.');
      await post('/verify', {address, nonce, signature:btoa(String.fromCharCode(...signature))});
      const target = destination();
      window.ReportIntro?.continueAt(target);
      location.assign(target);
    } catch (error) {
      notify(error.code === 4001 ? 'The wallet request was cancelled.' : error.message || 'Wallet sign-in failed. Try again.', true);
    } finally { busy = false; draw(); }
  }

  function register(...items) {
    items.forEach(item => wallets.add(item));
    draw();
    return () => { items.forEach(item => wallets.delete(item)); draw(); };
  }
  const registration = {register};
  window.addEventListener('wallet-standard:register-wallet', event => event.detail(registration));
  window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', {detail:registration}));
  window.addEventListener('load', draw);
  window.addEventListener('focus', draw);
  continueLink.href = destination();
  continueLink.addEventListener('click', () => window.ReportIntro?.continueAt(destination()));
  document.getElementById('wallet-logout').addEventListener('click', async () => {
    try {
      const response = await fetch(api + '/logout', {method:'POST'});
      if (!response.ok) throw new Error();
      location.replace('/access');
    } catch { notify('Could not disconnect the wallet. Try again.', true); }
  });

  async function initialize() {
    try {
      session = await TokenAI.requestJson(api + '/session');
      const rows = session.membership.tiers.map(tier => {
        const row = document.createElement('tr');
        row.insertCell().textContent = '$' + tier.minUsd;
        row.insertCell().textContent = String(tier.usesPerWeek);
        return row;
      });
      document.getElementById('wallet-plans').replaceChildren(...rows);
      document.getElementById('wallet-logout').hidden = !session.address;
      if (session.address) {
        const walletAddress = document.createElement('code');
        walletAddress.textContent = session.address;
        status.replaceChildren(walletAddress);
      } else notify(session.required ? '' : 'Analysis is available.');
      if (session.required && !session.address) {
        await window.ReportIntro?.whenFinished();
        showSignIn();
      }
      else draw();
    } catch { notify('Could not check wallet access. Reload the page to try again.', true); }
  }
  void initialize();
})();
