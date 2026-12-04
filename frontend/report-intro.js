/* The introduction has its own clock; API requests continue independently. */
window.ReportIntro = (() => {
  const intro = document.getElementById('report-intro');
  const app = document.getElementById('report-app');
  const isReport = /^\/(token|wallet)\//.test(window.location.pathname);
  const continuationKey = 'tai-intro-continuation';
  let timer;
  let resolve;
  let completion = Promise.resolve();
  function finish() {
    window.clearTimeout(timer);
    if (!intro || !app) return;
    intro.hidden = true;
    intro.classList.remove('is-running');
    app.removeAttribute('inert');
    document.body.classList.remove('intro-active');
    resolve?.();
    resolve = null;
  }
  function start() {
    if (!intro || !app) return;
    window.clearTimeout(timer);
    if (!resolve) completion = new Promise(done => { resolve = done; });
    let address = '';
    try { address = decodeURIComponent(window.location.pathname.split('/')[2] || ''); }
    catch { /* The report handles invalid addresses after the introduction. */ }
    document.getElementById('intro-address').textContent = address || 'SOLANA NETWORK';
    intro.hidden = false;
    intro.classList.remove('is-running');
    app.setAttribute('inert', '');
    document.body.classList.add('intro-active');
    // Restart the CSS timeline when a report is restored from the browser cache.
    void intro.offsetWidth;
    intro.classList.add('is-running');
    timer = window.setTimeout(finish, 3000);
  }
  window.addEventListener('pagehide', finish);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (isReport) finish();
    else if (!document.getElementById('wallet-dialog')?.open) start();
  });
  function continueAt(path) {
    if (!intro) return;
    try { window.sessionStorage.setItem(continuationKey, path.split('#', 1)[0]); } catch { /* Storage is optional. */ }
  }
  function enter() {
    try {
      const location = window.location;
      if (window.sessionStorage.getItem(continuationKey) === location.pathname + (location.search || '')) {
        window.sessionStorage.removeItem(continuationKey);
        finish();
        return;
      }
    } catch { /* Run the introduction when storage is unavailable. */ }
    if (isReport && window.performance?.getEntriesByType?.('navigation')?.[0]?.type === 'back_forward') {
      finish();
      return;
    }
    start();
  }
  return { start, finish, enter, continueAt, whenFinished: () => completion };
})();
window.ReportIntro.enter();
