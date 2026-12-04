const views = {
  token: {
    title: 'Token anatomy',
    description: 'Market data, security signals and on-chain activity — brought together in context, beyond a single isolated metric.',
    badge: 'TOKEN VIEW',
    summary: 'Trading is concentrated in one pool. Holder data is missing, so we cannot tell whether a few wallets control most of the supply.',
    evidence: 'Evidence in this example: pool liquidity and holder coverage.',
    modules: [
      ['01', 'Market', 'Liquidity and volume'],
      ['02', 'Security', 'Risk signals'],
      ['03', 'On-chain', 'Holders and activity'],
    ],
  },
  wallet: {
    title: 'Wallet profile',
    description: 'Activity history, transaction patterns and token exposure — presented alongside the limits of the available data.',
    badge: 'WALLET VIEW',
    summary: 'Most recent transactions were swaps. The sample covers one day, so it only describes recent activity.',
    evidence: 'Evidence in this example: transaction types and dates.',
    modules: [
      ['01', 'Activity', 'Transaction history'],
      ['02', 'Exposure', 'Token holdings'],
      ['03', 'Patterns', 'Behavior in context'],
    ],
  },
};

const tabs = [...document.querySelectorAll('.mode-tab')];
const panel = document.getElementById('mode-panel');
const modules = document.getElementById('preview-modules');

function renderMode(mode) {
  const view = views[mode];
  if (!view) return;
  tabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  panel.setAttribute('aria-labelledby', `tab-${mode}`);
  document.getElementById('preview-title').replaceChildren(document.createTextNode(view.title), Object.assign(document.createElement('span'), { textContent: '.' }));
  document.getElementById('preview-description').textContent = view.description;
  document.getElementById('preview-ai-summary').textContent = view.summary;
  document.getElementById('preview-ai-evidence').textContent = view.evidence;
  document.querySelector('.preview-badge').lastChild.textContent = ` ${view.badge}`;
  modules.replaceChildren(...view.modules.map(([number, label, detail]) => {
    const card = document.createElement('div');
    card.className = 'preview-module';
    const numberEl = document.createElement('span');
    numberEl.className = 'preview-module__number';
    numberEl.textContent = number;
    const title = document.createElement('strong');
    title.textContent = label;
    const subtitle = document.createElement('small');
    subtitle.textContent = detail;
    card.append(numberEl, title, subtitle);
    return card;
  }));
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => renderMode(tab.dataset.mode));
  tab.addEventListener('keydown', (event) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    renderMode(tabs[next].dataset.mode);
    tabs[next].focus();
  });
});
renderMode('token');

const statusEl = document.getElementById('connection-status');
const detailEl = document.getElementById('connection-detail');
const lightEl = document.getElementById('connection-light');

async function checkApi() {
  try {
    const configResponse = await fetch('/api/client-config', { cache: 'no-store' });
    if (!configResponse.ok) throw new Error('API configuration is unavailable');
    const config = await configResponse.json();
    const base = config.apiBaseUrl || window.location.origin;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let response;
    try {
      response = await fetch(`${base.replace(/\/$/, '')}/health`, { signal: controller.signal, cache: 'no-store' });
    } finally {
      window.clearTimeout(timeout);
    }
    if (!response.ok) throw new Error('API response failed');
    const health = await response.json();
    if (health.status !== 'ok') throw new Error('API health check failed');
    statusEl.textContent = 'API connected';
    detailEl.textContent = 'Report service is reachable';
    lightEl.classList.add('is-online');
  } catch {
    statusEl.textContent = 'API unavailable';
    detailEl.textContent = 'Check the server or API address';
    lightEl.classList.add('is-offline');
  }
}
checkApi();

document.getElementById('year').textContent = String(new Date().getFullYear());

const motionToggle = document.getElementById('home-motion-toggle');
const motionKey = 'tai-home-motion';
function setHomeMotion(mode) {
  const paused = mode === 'calm';
  document.body.dataset.homeMotion = mode;
  motionToggle.setAttribute('aria-pressed', String(paused));
  motionToggle.textContent = paused ? 'Resume animations' : 'Pause animations';
  if (paused) {
    const visual = document.querySelector('.hero-visual');
    visual.style.removeProperty('--tilt-x');
    visual.style.removeProperty('--tilt-y');
  }
}
function loadHomeMotion() {
  let mode = 'full';
  try { if (window.localStorage.getItem(motionKey) === 'calm') mode = 'calm'; } catch { /* Storage is optional. */ }
  setHomeMotion(mode);
}
loadHomeMotion();
motionToggle.hidden = false;
motionToggle.addEventListener('click', () => {
  const mode = document.body.dataset.homeMotion === 'full' ? 'calm' : 'full';
  setHomeMotion(mode);
  try { window.localStorage.setItem(motionKey, mode); } catch { /* Keep the current preference without storage. */ }
});
window.addEventListener('pageshow', event => { if (event.persisted) loadHomeMotion(); });

const heroItems = document.querySelectorAll('.hero .reveal');
window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
  heroItems.forEach(element => element.classList.add('is-visible'));
}));
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px 45px 0px' });
  document.querySelectorAll('.reveal:not(.hero .reveal)').forEach((element) => observer.observe(element));
} else {
  document.querySelectorAll('.reveal').forEach((element) => element.classList.add('is-visible'));
}

const orbit = document.getElementById('orbit-field');
if (orbit && window.matchMedia('(pointer: fine)').matches) {
  orbit.addEventListener('pointermove', (event) => {
    if (document.body.dataset.homeMotion === 'calm') return;
    const bounds = orbit.getBoundingClientRect();
    orbit.style.setProperty('--tilt-x', `${((event.clientX - bounds.left) / bounds.width - .5) * 13}px`);
    orbit.style.setProperty('--tilt-y', `${((event.clientY - bounds.top) / bounds.height - .5) * 13}px`);
  });
  orbit.addEventListener('pointerleave', () => {
    orbit.style.setProperty('--tilt-x', '0px');
    orbit.style.setProperty('--tilt-y', '0px');
  });
}
