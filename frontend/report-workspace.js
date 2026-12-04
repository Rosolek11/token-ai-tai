/* Provider observations, never an AI prediction or a guarantee of safety. */
(function (root) {
  const providers = ['rugcheck', 'dexscreener', 'dextools', 'gmgn'];
  const weights = {critical: 6, high: 5, warn: 4, low: 3, info: 2, ok: 1};
  function flagValue(value) {
    if (typeof value === 'boolean') return value ? 'Enabled' : 'Disabled';
    if (typeof value === 'number') return Number.isFinite(value) ? new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(value) : '';
    // Some provider values contain serialized account dumps; the explanation is
    // useful, the multi-kilobyte raw payload is not a readable warning title.
    if (typeof value === 'string' && value.length <= 80) return value;
    return '';
  }
  function warningModel(result) {
    const security = result?.security_data || {};
    const sources = security.sources || {};
    const missing = providers.filter(name => sources[name]?.status !== 'ok');
    const flags = (Array.isArray(security.flags) ? security.flags : []).map(flag => ({
      ...flag, severity: weights[flag.severity] ? flag.severity : 'info',
      source: providers.includes(flag.source) || flag.source === 'aggregated' ? flag.source : 'unknown',
    })).sort((a, b) => weights[b.severity] - weights[a.severity]);
    const observed = security.risk_summary?.risk_level;
    const hasAudit = ['rugcheck', 'dextools', 'gmgn'].some(name => sources[name]?.status === 'ok');
    const level = hasAudit && ['low','medium','high','critical'].includes(observed) ? observed : 'unknown';
    return {flags, missing, sources, level, complete: missing.length === 0,
      explanation: level === 'unknown' ? 'Insufficient audit evidence. Missing data is not evidence of safety.' :
        (security.risk_summary?.verdict_summary || 'Provider-reported risk classification. Review individual observations and coverage below.')};
  }
  function activityWindowRows(activity = {}, formatUsd = value => String(value)) {
    const value = key => {
      const amount = activity[key];
      return typeof amount === 'number' && Number.isFinite(amount) ? String(amount) : 'No data';
    };
    return [
      ['5m','buys_5m','sells_5m','volume_5m_usd'], ['1h','buys_1h','sells_1h','volume_1h_usd'],
      ['6h','buys_6h','sells_6h','volume_6h_usd'], ['24h','buys_24h','sells_24h','volume_24h_usd'],
    ].map(([window,buy,sell,volume]) => ({window,buys:value(buy),sells:value(sell),volume:activity[volume] === null || activity[volume] === undefined ? 'No data' : formatUsd(activity[volume])}));
  }
  function analysisFactLinks(normalized = {}) {
    const facts = [];
    for (const group of ['price','liquidity','holders','flags']) for (const [field,item] of Object.entries(normalized[group] || {})) {
      if (item?.value === null || item?.value === undefined || !item.sourceId) continue;
      let url = null;
      try { const parsed = new URL(item.url); if (parsed.protocol === 'https:') url = parsed.href; } catch { /* No verified source link. */ }
      facts.push({group,field,sourceId:item.sourceId,timestamp:item.timestamp,url,value:item.value,unit:item.unit});
    }
    return facts;
  }
  function nonNegative(value, max = Infinity) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 && number <= max ? number : null;
  }
  const sourceNames = {rugcheck:'RugCheck', dexscreener:'DEX Screener', dextools:'DEXTools', gmgn:'GMGN', solscan:'Solscan'};
  function uncertaintyModel(result) {
    const security = result?.security_data;
    const sources = security?.sources;
    const normalized = security?.normalized_data || {};
    const status = result?.sources_status;
    const market = result?.market_data;
    const chain = result?.onchain_data;
    const gaps = [
      ['DEX Screener',status?.dexscreener ?? market?.status],
      ['RugCheck',status?.rugcheck ?? sources?.rugcheck?.status],
      ['DEXTools',status?.dextools ?? sources?.dextools?.status],
      ['GMGN security',sources?.gmgn?.status],
      ['GMGN activity',status?.gmgn ?? result?.gmgn_activity?.status],
      ['Solscan',status?.solscan ?? chain?.status],
    ].filter(([, state]) => state !== 'ok');
    const conflicts = [];
    const compare = (label, left, right) => {
      if (left.value !== null && right.value !== null && left.value !== right.value) {
        conflicts.push({label, readings:[left,right]});
      }
    };
    const bool = value => typeof value === 'boolean' ? value : null;
    const flagReading = (source, code) => normalized.flags?.[`${source}:${code}`]?.value ??
      security?.flags?.find(flag => flag.source === source && flag.code === code)?.value;
    const auditFlag = (source, code) => ({source:sourceNames[source],value:bool(flagReading(source,code))});
    compare('Honeypot status', auditFlag('dextools','dextools_honeypot'), auditFlag('gmgn','gmgn_honeypot'));
    for (const [key,label] of [['mint','Mint authority'],['freeze','Freeze authority']]) {
      const authority = chain?.metadata?.[key+'_authority'];
      const reportedActive = typeof authority === 'string' && authority.trim() ? true : null;
      const rugcheck = flagReading('rugcheck',key+'_authority');
      // RugCheck sends the authority address or the literal "Renounced".
      const rugcheckActive = rugcheck === 'Renounced' ? false : bool(rugcheck);
      compare(label,{source:'RugCheck',value:rugcheckActive},{source:'Solscan',value:reportedActive});
    }
    const solscanSupply = nonNegative(chain?.supply?.ui_amount ?? chain?.total_supply);
    const rugcheckSupply = nonNegative(security?.market_activity?.total_supply);
    if (solscanSupply !== null && rugcheckSupply !== null &&
        solscanSupply.toPrecision(8) !== rugcheckSupply.toPrecision(8)) {
      compare('Total supply',{source:'RugCheck',value:rugcheckSupply},{source:'Solscan',value:solscanSupply});
    }
    const facts = analysisFactLinks(normalized).filter(({value}) => typeof value === 'boolean' || Number.isFinite(value));
    const marketFacts = [
      ['Price / USD','price_usd'], ['Liquidity','liquidity_usd'], ['24h volume','volume_24h_usd'],
    ].flatMap(([field,key]) => {
      const value = nonNegative(market?.[key]);
      return market?.status === 'ok' && value !== null ? [{field,value,unit:'USD',sourceId:'dexscreener',url:market.source_url}] : [];
    });
    if (solscanSupply !== null) marketFacts.push({field:'Total supply',value:solscanSupply,sourceId:'solscan',url:chain.meta_source_url});
    const available = marketFacts.concat(facts);
    return {gaps, conflicts, facts:available, confidence:!available.length ? 'unknown' : gaps.length || conflicts.length ? 'limited' : 'higher'};
  }
  function aiSummary(response) {
    const analysis = [response?.summary,response?.analysis].find(text => typeof text === 'string' && text.trim())?.trim();
    const score = response?.score;
    if (response?.status === 'completed' && !response.rejected && analysis && Number.isFinite(score) && score >= 0 && score <= 100) {
      return {analysis,score};
    }
    return null;
  }
  function holderModel(result) {
    const chain = result?.onchain_data;
    const security = result?.security_data;
    const distribution = security?.holder_distribution;
    const sample = chain?.holder_sample;
    const rows = Array.isArray(chain?.holders) ? chain.holders : [];
    const measurement = (value, source) => ({value, source: value === null ? null : source});
    const fallbackSource = key => sourceNames[security?.normalized_data?.holders?.[key]?.sourceId] || 'Security aggregation';
    const authority = kind => {
      const active = security?.authorities?.[kind + '_authority_active'];
      if (typeof active === 'boolean') return measurement(active, 'Security aggregation');
      const address = chain?.metadata?.[kind + '_authority'];
      // Solscan also serializes missing fields as null.
      if (typeof address === 'string' && address.trim()) return measurement(true, 'Solscan');
      return measurement(null);
    };
    const chainTotal = nonNegative(chain?.supply?.ui_amount) ?? nonNegative(chain?.total_supply);
    const chainCount = nonNegative(chain?.holder_count) ?? nonNegative(sample?.total_holders);
    const chainShare = nonNegative(sample?.top_10_share_percent, 100) ?? nonNegative(chain?.top_10_share_percent, 100);
    const decimals = nonNegative(chain?.supply?.decimals) ?? nonNegative(chain?.decimals);
    return {
      supply: chainTotal !== null ? measurement(chainTotal, 'Solscan') : measurement(nonNegative(security?.market_activity?.total_supply), 'Security aggregation'),
      count: chainCount !== null ? measurement(chainCount, 'Solscan') : measurement(nonNegative(distribution?.holder_count), fallbackSource('holder_count')),
      top10: chainShare !== null ? measurement(chainShare, 'Solscan holder sample') : measurement(nonNegative(distribution?.top_10_holders_pct, 100), fallbackSource('top_10_holders_pct')),
      mint: authority('mint'),
      freeze: authority('freeze'),
      decimals: decimals !== null ? measurement(decimals, 'Solscan') : measurement(nonNegative(security?.market_activity?.token_decimals), 'Security aggregation'),
      sampleSize: nonNegative(sample?.sample_size) ?? (rows.length || null),
      rankedCount: nonNegative(sample?.top_10_count, 10),
      totalHolders: nonNegative(sample?.total_holders) ?? chainCount,
      sampleBasis: sample?.calculation_basis,
      sampleDescription: chain?.sample_description || sample?.sample_description,
      rows: rows.slice(0, 10),
      fallbackRows: Array.isArray(distribution?.top_holders) && distribution.top_holders.length > 0,
    };
  }
  if (typeof module !== 'undefined') module.exports = {warningModel,flagValue,activityWindowRows,analysisFactLinks,holderModel,uncertaintyModel,aiSummary};
  if (!root.document) return;
  const doc = root.document;
  const content = doc.getElementById('report-content');
  const security = doc.getElementById('security-report');
  if (!content || !security) return;
  const create = (tag, cls, text) => {
    const el = doc.createElement(tag); if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const views = [['intelligence','Overview'], ['market','Market & activity'], ['warnings','Risk & holders'], ['sources','Sources']];
  const grouped = {
    ai: ['intelligence','AI summary'],
    metrics: ['intelligence','All signals'],
    activity: ['market','Activity'],
    liquidity: ['market','Liquidity'],
    holders: ['warnings','Holders'],
    contract: ['warnings','Contract'],
    audit: ['warnings','Audit scores'],
    map: ['warnings','Bubble map'],
    local: ['warnings','Local engine'],
  };
  const nav = create('div','workspace-nav'); nav.setAttribute('role','tablist'); nav.setAttribute('aria-label','Report screens');
  const panes = {};
  const market = doc.getElementById('market-report');
  market.classList.add('workspace-pane'); panes.market = market;
  const grids = [...security.querySelectorAll('.security-metrics-grid')];
  const headings = [...security.querySelectorAll('.security-subheading')];
  const sections = [...views, ...Object.entries(grouped).map(([key,[,label]]) => [key,label])];
  sections.filter(([key]) => key !== 'market').forEach(([key,label]) => {
    const pane = create('section','workspace-pane');
    pane.id = 'screen-'+key;
    if (!grouped[key]) pane.append(create('h2','workspace-title',label));
    security.append(pane); panes[key] = pane;
  });
  const summary = create('div','warning-summary');
  const dial = create('div','warning-dial'); const level = create('strong',null,'UNKNOWN');
  dial.append(create('span',null,'OBSERVED RISK'),level,create('small',null,'NOT A SAFETY GUARANTEE'));
  const summaryText = create('div'); const coverage = create('p','coverage-note');
  const explanation = create('p','warning-explanation');
  summaryText.append(create('p','section-kicker','PROVIDER OBSERVATIONS'),explanation,coverage);
  summary.append(dial,summaryText); panes.warnings.append(summary);
  const filters = create('div','warning-filters'); filters.setAttribute('role','group'); filters.setAttribute('aria-label','Filter observations');
  const list = doc.getElementById('security-flags-list'); list.setAttribute('aria-live','polite');
  const count = create('p','warning-count'); count.setAttribute('role','status');
  if (grids[0]) panes.audit.append(grids[0]);
  panes.audit.append(create('p','coverage-note','Scores are provider observations, not an AI assessment. A high safety score does not certify a token as safe. Missing checks remain unknown.'));
  function moveMetric(grid, key, destination) {
    const row = grid?.querySelector(`[data-security-value="${key}"]`)?.parentElement;
    if (row) destination.append(row);
  }
  const riskMetrics = create('dl','market-metrics security-metrics-grid');
  moveMetric(grids[0], 'is_honeypot', riskMetrics);
  moveMetric(grids[2], 'creator_balance_pct', riskMetrics);
  moveMetric(grids[3], 'lp_locked_pct', riskMetrics);
  panes.warnings.append(riskMetrics);
  if (grids[1]) panes.contract.append(grids[1]);
  const holderFacts = create('dl','holder-facts');
  const holderDetails = create('dl','holder-facts');
  const onchainNote = create('p','coverage-note holder-method');
  const holderListTitle = create('h3','holder-list-title','Ranked holder sample');
  const sampleTable = create('table','holder-sample');
  const sampleHead = create('thead');
  const sampleHeaders = create('tr');
  for (const label of ['Owner or token account','Token balance','Share']) {
    const heading = create('th',null,label);
    heading.scope = 'col';
    sampleHeaders.append(heading);
  }
  sampleHead.append(sampleHeaders);
  const sampleList = create('tbody');
  sampleTable.append(sampleHead,sampleList);
  const holdersList = doc.getElementById('top-holders-list');
  panes.warnings.append(holderFacts,onchainNote,filters,count,list);
  panes.holders.append(holderDetails,holderListTitle,sampleTable);
  if (holdersList) panes.holders.append(holdersList);
  if (grids[2]) {
    ['holder_count','top_10_holders_pct'].forEach(key => {
      const row = grids[2].querySelector(`[data-security-value="${key}"]`)?.parentElement;
      if (row) row.hidden = true;
    });
    panes.holders.append(grids[2]);
  }
  if (grids[3]) {
    const activity = create('dl','market-metrics security-metrics-grid');
    for (const key of ['short_term_volume','short_term_price_change','txns_buys_sells_24h','txns_short_term']) {
      const row = grids[3].querySelector(`[data-security-value="${key}"]`)?.parentElement;
      if (row && key === 'short_term_price_change') activity.append(row);
      else if (row) row.hidden = true;
    }
    const supply = grids[3].querySelector('[data-security-value="supply_decimals"]')?.parentElement;
    if (supply) supply.hidden = true;
    panes.liquidity.append(grids[3]); panes.activity.append(activity);
  }
  const reportSources = create('ul','source-notes report-source-notes');
  panes.sources.append(reportSources);
  const badges = doc.getElementById('security-source-badges'); if (badges) panes.sources.append(badges);
  const sourceNotes = create('ul','source-notes'); panes.sources.append(sourceNotes);
  const context = doc.querySelector('.report-context');
  if (context) {
    const sourceDetails = create('details','report-disclosure');
    sourceDetails.append(create('summary',null,'Report context'),context);
    panes.sources.append(sourceDetails);
  }
  // Retain compatibility with the existing shared data renderer without displaying its long layout.
  [...security.children].filter(el => !el.classList.contains('workspace-pane')).forEach(el => el.hidden = true);
  headings.forEach(el => el.hidden = true);
  doc.getElementById('report-stage').before(nav);
  doc.body.classList.add('workspace-ready');
  const disclosures = {};
  function placeSection(key, expanded = false) {
    const [parent,label] = grouped[key];
    panes[key].className = 'report-subsection';
    if (expanded) {
      panes[key].prepend(create('h2','workspace-title',label));
      panes[parent].append(panes[key]);
    } else {
      const details = create('details','report-disclosure');
      details.append(create('summary',null,label),panes[key]);
      panes[parent].append(details);
      disclosures[key] = details;
    }
  }
  placeSection('ai', true);
  placeSection('activity', true);
  placeSection('liquidity');
  for (const key of ['holders','contract','audit','map','local']) placeSection(key);
  let selected = 'intelligence'; let initialized = false; let filter = 'all'; let model = warningModel(null); let pending = true;
  const buttons = [];
  function select(key, focus = false) {
    const section = key;
    if (Object.hasOwn(grouped,key)) key = grouped[key][0];
    if (!views.some(([id]) => id === key)) key = 'intelligence';
    if (Object.hasOwn(disclosures,section)) disclosures[section].open = true;
    const previous = selected;
    const commit = () => {
      selected = key;
      doc.body.dataset.view = key;
      doc.body.style.setProperty('--chapter', '"'+String(views.findIndex(([id]) => id === key)+1).padStart(2,'0')+'"');
      content.scrollTop = 0;
      const panelLabel = doc.querySelector('.report-panel__bar > span:first-child');
      if (panelLabel) panelLabel.textContent = 'TAI / '+views.find(([id]) => id === key)[1].toUpperCase();
      views.forEach(([id], i) => {
        panes[id].hidden = id !== key;
        buttons[i].setAttribute('aria-selected',String(id === key)); buttons[i].tabIndex = id === key ? 0 : -1;
        if (id === key && focus) buttons[i].focus();
      });
      root.history.replaceState(null,'','#'+key);
    };
    if (focus) buttons[views.findIndex(view=>view[0]===key)]?.focus();
    if (initialized && root.ScreenMotion && previous !== key) {
      const direction = views.findIndex(view=>view[0]===key) >= views.findIndex(view=>view[0]===previous) ? 1 : -1;
      root.ScreenMotion.transition(panes[previous],panes[key],commit,direction);
    } else commit();
    initialized = true;
  }
  views.forEach(([key,label], i) => {
    const button = create('button','workspace-tab'); button.type = 'button'; button.id = 'tab-'+key;
    button.setAttribute('role','tab'); button.setAttribute('aria-controls','screen-'+key);
    button.append(create('strong',null,label));
    panes[key].id = key === 'market' ? 'market-report' : 'screen-'+key;
    button.setAttribute('aria-controls',panes[key].id); panes[key].setAttribute('role','tabpanel');
    panes[key].setAttribute('aria-labelledby',button.id); panes[key].tabIndex = 0;
    button.addEventListener('click',() => select(key));
    button.addEventListener('keydown',event => {
      let next;
      if (event.key === 'ArrowRight') next = (i+1)%views.length;
      if (event.key === 'ArrowLeft') next = (i+views.length-1)%views.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = views.length-1;
      if (next !== undefined) { event.preventDefault(); select(views[next][0],true); }
    }); buttons.push(button); nav.append(button);
  });
  const filterButtons = [];
  ['all','critical','warnings','coverage'].forEach(key => {
    const button = create('button',null,{all:'All observations',critical:'Critical / high',warnings:'Warnings',coverage:'Data gaps'}[key]);
    button.type = 'button'; button.addEventListener('click',() => { filter = key; draw(); });
    filterButtons.push([key,button]); filters.append(button);
  });
  function sourceLink(source) {
    const address = encodeURIComponent(root.location.pathname.split('/')[2] || '');
    return {rugcheck:'https://rugcheck.xyz/tokens/'+address,dexscreener:'https://dexscreener.com/solana/'+address,
      dextools:'https://www.dextools.io/',gmgn:'https://gmgn.ai/sol/token/'+address,
      solscan:'https://solscan.io/token/'+address}[source];
  }
  function observation(item) {
    const li = create('li','security-flag-item'); li.dataset.severity = item.severity;
    li.append(create('span',null,item.severity.toUpperCase()));
    const value = flagValue(item.value);
    const body = create('div'); body.append(create('strong',null,item.title+(value ? ' · '+value : '')),create('small',null,item.description || 'No explanation supplied. Verify the observation at its source.'));
    const url = sourceLink(item.source);
    if (url) { const link = create('a','flag-source',item.source.toUpperCase()+' ↗'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; body.append(link); }
    else body.append(create('small','flag-source',item.source === 'aggregated' ? 'AGGREGATED / CROSS-SOURCE RULE' : 'SOURCE NOT PROVIDED'));
    li.append(body); return li;
  }
  function draw() {
    level.textContent = pending ? 'READING' : model.level.toUpperCase(); summary.dataset.risk = pending ? 'unknown' : model.level;
    explanation.textContent = pending ? 'Collecting source-backed observations…' : model.explanation;
    coverage.textContent = pending ? 'Provider coverage is being checked.' : model.complete ? '4 / 4 providers responded. Coverage does not guarantee safety.' : `${4-model.missing.length} / 4 providers responded. Incomplete coverage — never interpret missing checks as safe.`;
    const gaps = model.missing.map(name => ({severity:'warn',source:name,title:name.toUpperCase()+' · Data unavailable',description:'This check could not be completed. '+(model.sources[name]?.reason || 'The provider supplied no usable response.').replace(/_/g,' ')}));
    let items = filter === 'coverage' ? gaps : filter === 'critical' ? model.flags.filter(f => ['critical','high'].includes(f.severity)) : filter === 'warnings' ? model.flags.filter(f => ['warn','low'].includes(f.severity)).concat(gaps) : model.flags.concat(gaps);
    filterButtons.forEach(([key,button]) => button.setAttribute('aria-pressed',String(key === filter)));
    count.textContent = pending ? 'Waiting for provider responses' : `${items.length} observations · ${model.flags.length} provider flags · ${model.missing.length} data gaps`;
    list.replaceChildren(...(pending ? [] : items.map(observation)));
    if (!pending && !items.length) list.append(observation({severity:'info',title:'No matching observations',description:'No flags match this view. This is not a safety certification.',source:'aggregated'}));
    sourceNotes.replaceChildren(...providers.map(name => sourceRow(name, model.sources[name], 'Security checks')));
  }
  function sourceRow(name, data, purpose) {
    const status = data?.status || 'unavailable';
    const issue = pending ? null : root.TokenAI.sourceIssue(data);
    const notes = [];
    if (purpose) notes.push(purpose);
    if (pending) notes.push('Waiting for response.');
    else {
      if (issue) notes.push(issue.message);
      else if (data?.reason) notes.push(data.reason);
      if (data?.updated_at && ['ok','partial','no_data'].includes(status)) {
        notes.push('Retrieved: '+root.TokenAI.formatUpdatedAt(data.updated_at));
      }
    }
    return observation({
      severity: status === 'ok' ? 'info' : 'warn',
      source: name,
      title: sourceNames[name]+' / '+(pending ? 'Checking' : issue?.label || status),
      description: notes.join(' · ') || 'Provider status',
    });
  }
  const overview = create('dl','market-metrics report-overview');
  const overviewMeta = create('p','market-snapshot-meta');
  overviewMeta.id = 'overview-market-time';
  const overviewTime = create('time');
  overviewMeta.append(create('span',null,'DEX Screener'),create('span',null,'·'),
    create('span',null,'Retrieved'),overviewTime);
  overview.setAttribute('aria-describedby',overviewMeta.id);
  const overviewValues = ['Price / USD','24h price change','Liquidity','24h volume'].map(label => {
    const metric = create('div','market-metric');
    const value = create('dd',null,'No data');
    metric.append(create('dt',null,label),value);
    overview.append(metric);
    return value;
  });
  const overviewRisk = create('p','overview-risk');
  const overviewFlags = create('ul','overview-flags');
  const overviewCoverage = create('p','coverage-note');
  const overviewSection = create('div','overview-readings');
  overviewSection.append(overviewMeta,overview,overviewRisk,overviewFlags,overviewCoverage);
  panes.intelligence.append(overviewSection);
  placeSection('metrics');
  const formatAmount = new Intl.NumberFormat('en-US',{maximumSignificantDigits: 12});
  const formatShare = new Intl.NumberFormat('en-US',{maximumFractionDigits: 4});
  function holderValue(value, suffix = '') {
    if (value === null) return 'No data';
    if (typeof value === 'boolean') return value ? 'Active' : 'Renounced';
    return (suffix === '%' ? formatShare : formatAmount).format(value) + suffix;
  }
  function renderHolders(holders) {
    function fact([label,reading,suffix = '']) {
      const item = create('div','holder-fact');
      item.append(create('dt',null,label),create('dd',null,holderValue(reading.value,suffix)));
      if (reading.source) item.append(create('small',null,reading.source));
      return item;
    }
    holderFacts.replaceChildren(...[
      ['Reported holder count',holders.count],
      ['Top 10 concentration',holders.top10,'%'],
      ['Mint authority',holders.mint],
      ['Freeze authority',holders.freeze],
    ].map(fact));
    holderDetails.replaceChildren(...[
      ['Total supply',holders.supply],
      ['Token decimals',holders.decimals],
    ].map(fact));
    const mode = holders.sampleBasis === 'total_supply' ? 'Share of total token supply.' :
      holders.sampleBasis === 'provider_percentage' ? 'Uses percentages reported by Solscan.' : '';
    if (pending) onchainNote.textContent = 'Checking on-chain coverage…';
    else if (holders.sampleSize > 0) {
      const count = `${holderValue(holders.sampleSize)} sampled`;
      const total = holders.totalHolders === null ? 'Total holder count unavailable.' : `${holderValue(holders.totalHolders)} reported holders.`;
      onchainNote.textContent = [count+' · '+total, 'Only the first page was checked.', mode, holders.rankedCount > 0 && holders.rankedCount < 10 ? `Holders included in Top 10: ${holders.rankedCount}.` : ''].filter(Boolean).join(' ');
    } else {
      onchainNote.textContent = holders.sampleDescription || 'No Solscan holder sample available. Holder counts and concentration may still be available from security sources.';
    }
    holderListTitle.hidden = !holders.rows.length && !holders.fallbackRows;
    holderListTitle.textContent = holders.rows.length ? 'Solscan holder sample' : 'Security provider holder breakdown';
    sampleTable.hidden = !holders.rows.length;
    sampleList.replaceChildren(...holders.rows.map(row => {
      const item = create('tr');
      const identity = create('td');
      identity.append(create('code',null,row.owner || row.address || 'No data'));
      const amount = create('td',null,holderValue(nonNegative(row.ui_amount)));
      const share = create('td',null,holderValue(nonNegative(row.share_percent,100),'%'));
      item.append(identity,amount,share);
      return item;
    }));
    if (holdersList) holdersList.hidden = !!holders.rows.length || !holders.fallbackRows;
  }
  function renderOverview(result) {
    const market = result?.market_data;
    overviewMeta.hidden = pending;
    overviewTime.textContent = root.TokenAI.formatUpdatedAt(market?.updated_at);
    if (overviewTime.textContent === 'No data') overviewTime.removeAttribute('datetime');
    else overviewTime.setAttribute('datetime', market.updated_at);
    const readings = [
      root.TokenAI.formatUsd(market?.price_usd),
      root.TokenAI.formatPercent(market?.price_change_24h_percent),
      root.TokenAI.formatUsd(market?.liquidity_usd),
      root.TokenAI.formatUsd(market?.volume_24h_usd),
    ];
    overviewValues.forEach((value,index) => { value.textContent = pending ? '—' : readings[index]; });
    overviewRisk.textContent = `Observed risk · ${model.level.toUpperCase()}`;
    overviewFlags.replaceChildren(...model.flags.filter(flag => weights[flag.severity] >= weights.warn)
      .slice(0,3).map(flag => create('li',null,flag.title || 'Provider observation')));
    const issues = [['dexscreener',market],['solscan',result?.onchain_data],
      ...providers.filter(key => key !== 'dexscreener').map(key => [key,model.sources[key]])]
      .filter(([,data]) => data?.status !== 'ok');
    overviewCoverage.replaceChildren();
    overviewCoverage.hidden = pending || !issues.length;
    if (!overviewCoverage.hidden) {
      const link = create('a',null,'View source status ↗');
      link.href = '#sources';
      overviewCoverage.append(create('span',null,`Incomplete data coverage · ${issues.map(([key]) => sourceNames[key]).join(', ')} · `),link);
    }
  }
  const activityNote = create('p','coverage-note');
  const activitySourceLinks = create('p','coverage-note');
  const activityWindow = create('select');
  for (const window of ['24h','6h','1h','5m']) {
    const option = create('option',null,window); option.value = window; activityWindow.append(option);
  }
  const windowLabel = create('label','activity-period','Time window');
  windowLabel.append(activityWindow);
  const activityTable = create('table','activity-windows activity-table');
  const activityHead = create('thead');
  const activityHeader = create('tr');
  for (const label of ['Time window','Buys','Sells','Volume / USD']) {
    const heading = create('th',null,label); heading.scope = 'col'; activityHeader.append(heading);
  }
  const activityBody = create('tbody');
  activityHead.append(activityHeader); activityTable.append(activityHead,activityBody);
  panes.activity.append(windowLabel,activityTable,activityNote,activitySourceLinks);
  let activityRows = [];
  function showActivityWindow() {
    const reading = activityRows.find(row => row.window === (activityWindow.value || '24h'));
    if (!reading) return;
    const row = create('tr');
    const window = create('th',null,reading.window); window.scope = 'row';
    row.append(window,...[reading.buys,reading.sells,reading.volume].map(value => create('td',null,value)));
    activityBody.replaceChildren(row);
  }
  activityWindow.addEventListener('change',showActivityWindow);
  const aiPanel = create('section','ai-summary'); aiPanel.setAttribute('aria-live','polite');
  const copilotPanel = create('div','copilot-account'); copilotPanel.hidden = true;
  const confidencePanel = create('div','ai-confidence');
  const confidence = create('strong');
  const confidenceNote = create('p');
  confidencePanel.append(create('span',null,'Evidence confidence'),confidence,confidenceNote);
  const aiRating = create('p','ai-rating'); aiRating.id = 'ai-rating';
  const aiMetrics = create('details','ai-disclosure ai-metrics'); aiMetrics.hidden = true;
  const metricRows = create('div','ai-metric-grid');
  aiMetrics.append(create('summary',null,'Scores by dimension'),create('p','ai-scale','0 is weakest · 100 is strongest'),metricRows);
  const metricLabels = {
    liquidity_depth:'Liquidity depth',liquidity_durability:'Liquidity durability',
    trading_activity:'Trading activity',price_stability:'Price stability',
    valuation_consistency:'Valuation consistency',holder_distribution:'Holder distribution',
    ownership_integrity:'Ownership integrity',contract_controls:'Contract controls',
    trade_safety:'Trade safety',market_verification:'Market verification',
    onchain_consistency:'On-chain consistency',evidence_quality:'Evidence quality',
  };
  const aiText = create('p','ai-summary-text','AI analysis is loading…'); aiText.id = 'ai-summary-text';
  const aiFullText = create('p');
  const aiFull = create('details','ai-disclosure');
  aiFull.append(create('summary',null,'Full AI summary'),aiFullText);
  aiFull.hidden = true;
  const aiReasons = create('ul','ai-reasons'); aiReasons.id = 'ai-reasons';
  const aiCitations = create('ul','ai-citations'); aiCitations.id = 'ai-citations';
  const aiEvidence = create('details','ai-disclosure');
  aiEvidence.append(create('summary',null,'Available report facts'),create('h3',null,'Provider observations'),aiReasons,aiCitations);
  panes.ai.append(aiPanel);
  aiPanel.append(copilotPanel, aiRating, aiText, aiFull, confidencePanel, aiEvidence, aiMetrics,
    create('p','coverage-note','Informational only. This is not investment advice.'));
  function renderActivity(result, loading) {
    const activity = result?.security_data?.market_activity || {};
    const sourceInfo = result?.security_data?.sources?.dexscreener || {};
    const sourceTime = root.TokenAI?.formatUpdatedAt(sourceInfo.updated_at || result?.market_data?.updated_at) || 'No data';
    activityNote.textContent = loading ? 'Checking trading activity…' : `DEX SCREENER · ${sourceInfo.status === 'ok' ? 'Available' : 'Source unavailable'} · Retrieved ${sourceTime}`;
    const gmgn = result?.gmgn_activity || {};
    activitySourceLinks.replaceChildren();
    activitySourceLinks.append(create('span',null,`GMGN · ${(gmgn.status || 'unavailable').replace(/_/g,' ')} · Retrieved ${root.TokenAI?.formatUpdatedAt(gmgn.updated_at) || 'No data'} · Sniper count: ${root.TokenAI.parseMarketNumber(gmgn.sniper_count) ?? 'No data'} · `));
    const tokenAddress = encodeURIComponent(root.location.pathname.split('/')[2] || '');
    const dexLink = create('a',null,'Verify DEX Screener ↗'); dexLink.href = `https://dexscreener.com/solana/${tokenAddress}`; dexLink.target = '_blank'; dexLink.rel = 'noopener noreferrer';
    const gmgnLink = create('a',null,'Verify GMGN ↗'); gmgnLink.href = `https://gmgn.ai/sol/token/${tokenAddress}`; gmgnLink.target = '_blank'; gmgnLink.rel = 'noopener noreferrer';
    activitySourceLinks.append(dexLink,create('span',null,' · '),gmgnLink);
    activityRows = activityWindowRows(activity, value => root.TokenAI.formatUsd(value));
    showActivityWindow();
  }
  function safeSourceUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; } catch { return null; } }
  function renderUncertainty(evidence, loading) {
    const level = loading ? 'pending' : evidence.confidence;
    confidencePanel.dataset.confidence = level;
    confidence.textContent = {pending:'Checking sources…',unknown:'Undetermined',limited:'Limited',higher:'Higher'}[level];
    confidenceNote.textContent = {
      pending:'',
      unknown:'The report has no usable source facts for this assessment.',
      limited:'The available data supports only a partial assessment.',
      higher:'The available data supports a broader assessment.',
    }[level];
  }
  function renderAI(result, response, loading) {
    const securityData = result?.security_data || {};
    const evidence = uncertaintyModel(result);
    renderUncertainty(evidence, !result);
    const summary = loading ? null : aiSummary(response);
    aiRating.hidden = !summary;
    aiRating.textContent = summary ? `AI score · ${summary.score}/100` : '';
    const rejection = {
      invalid_fact_id:'The AI cited data outside this report. Run the analysis again to generate new evidence references.',
      invalid_metrics:'The AI returned missing or unsupported scores. Run the analysis again to generate all assessments.',
      invalid_score_range:'The AI returned an invalid score. Run the analysis again.',
      invalid_json:'The AI returned an unreadable response. Run the analysis again.',
      invalid_schema:'The AI returned an incomplete report. Run the analysis again.',
    }[response?.reason];
    const failure = response?.message || (response?.rejected ? rejection || 'The AI result failed validation.' :
      ({rate_limited:'OpenRouter rate limit reached. Try again later.',invalid_api_key:'OpenRouter rejected the configured API key.',report_expired:'This report expired. Refresh its data to run the AI analysis.'})[response?.reason] ||
      ({
        bazaarlink_rate_limited:'BazaarLink rate limit reached. Try again later.',
        bazaarlink_invalid_api_key:'BazaarLink rejected the configured API key.',
        bazaarlink_insufficient_credits:'BazaarLink reports no available credits.',
        copilot_unavailable:'Copilot could not complete the analysis. Check your Copilot access or try again later.',
        copilot_session_timeout:'Copilot took too long to open the session. Try again.',
        copilot_answer_timeout:'Copilot took too long to generate the report. Try again.',
        copilot_completion_timeout:'Copilot started returning a result, but the session did not finish. Try again.',
        github_login_failed:'GitHub did not complete sign-in. Try again.',
        github_setup_failed:'GitHub did not complete the first-time setup. Try signing in again.',
      })[response?.reason] ||
      ({no_data:'AI analysis has no usable input facts.',timeout:'AI analysis timed out.',not_configured:'AI analysis is not configured.'})[response?.status] ||
      'AI analysis is currently unavailable.');
    const text = loading ? response?.message || 'AI analysis is loading…' : summary?.analysis ||
      (response?.status === 'copilot_idle' && !response.reason ? '' : `${failure} Available facts are shown below.`);
    const hasFullText = Boolean(summary && text.length > 420);
    aiText.textContent = hasFullText ? text.slice(0,420).replace(/\s+\S*$/,'')+'…' : text;
    if (aiFullText.textContent !== (hasFullText ? text : '')) aiFull.open = false;
    aiFullText.textContent = hasFullText ? text : '';
    aiFull.hidden = !hasFullText;
    aiText.hidden = !aiText.textContent;
    const metrics = summary && Array.isArray(response.metrics) ? response.metrics : [];
    const rows = metrics.filter(metric => metric && Object.hasOwn(metricLabels,metric.key)).map(metric => {
      const scored = Number.isFinite(metric.score) && metric.score >= 0 && metric.score <= 100;
      const row = create('article','ai-metric');
      row.dataset.band = !scored ? 'unknown' : metric.score < 50 ? 'weak' : metric.score < 75 ? 'mixed' : 'strong';
      const header = create('div','ai-metric-heading');
      const label = metricLabels[metric.key];
      header.append(create('h4',null,label),create('strong',null,scored ? `${formatShare.format(metric.score)}/100` : 'Not scored'));
      row.append(header);
      if (scored) {
        const meter = create('meter');
        meter.min = 0;
        meter.max = 100;
        meter.value = metric.score;
        meter.setAttribute('aria-label',label);
        row.append(meter);
      }
      row.append(create('p',null,metric.rationale));
      if (metric.fact_ids?.length) {
        const evidence = create('details');
        const references = create('ul');
        references.append(...metric.fact_ids.map(id => create('li',null,id.replace(/_/g,' ').replaceAll('.',' › '))));
        evidence.append(create('summary',null,'Evidence references'),references);
        row.append(evidence);
      }
      return row;
    });
    aiMetrics.hidden = !rows.length;
    metricRows.replaceChildren(...rows);
    const flags = Array.isArray(securityData.flags) ? securityData.flags : [];
    aiReasons.replaceChildren(...flags.slice(0,5).map(flag => {
      const li = create('li'); const a = create('a',null,`${String(flag.severity || 'info').toUpperCase()} · ${flag.title || 'Provider observation'}`);
      a.href = '#warnings'; li.append(a); return li;
    }));
    if (!flags.length) aiReasons.append(create('li',null,'No provider reasons available. Missing checks are unknown, not evidence of safety.'));
    const citations = evidence.facts.map(item => {
      const li = create('li'); const url = safeSourceUrl(item.url);
      const value = item.unit === 'USD' ? root.TokenAI.formatUsd(item.value) : flagValue(item.value) + (item.unit === 'percent' ? '%' : item.unit === 'SOL' ? ' SOL' : '');
      const label = `${item.field.replace(/_/g,' ')} · ${value} · ${sourceNames[item.sourceId] || item.sourceId}`;
      if (url) { const link = create('a',null,label); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; li.append(link); }
      else li.textContent = label;
      if (item.timestamp) li.append(create('small',null,' · '+root.TokenAI.formatUpdatedAt(item.timestamp)));
      return li;
    });
    aiCitations.replaceChildren(...citations);
    if (!citations.length) aiCitations.append(create('li',null,'No source-backed facts are available.'));
  }
  root.ReportWorkspace = {render(result, loading = false, saved = false) {
    copilotPanel.hidden = true;
    copilotPanel.replaceChildren();
    model = warningModel(result); pending = loading; draw();
    root.TokenLens?.render(result, loading, saved);
    const holders = holderModel(result);
    renderHolders(holders);
    renderOverview(result);
    reportSources.replaceChildren(
      sourceRow('dexscreener',result?.market_data,'Market snapshot'),
      sourceRow('solscan',result?.onchain_data,'Supply and holder sample')
    );
    renderActivity(result, loading);
    renderAI(result, result?.ai_analysis, loading);
  }, renderAI(result, response, loading = false) {
    renderAI(result, response, loading);
  }, renderCopilotAccount(account, {loginHref, run, logout, busy}) {
    const details = create('div','copilot-account-details');
    details.append(create('strong',null,'GitHub Copilot'));
    const actions = create('div','copilot-account-actions');
    if (account.login) {
      const login = create('span','copilot-login',`@${account.login}`);
      login.setAttribute('translate','no');
      details.append(login, create('p',null,'Analysis uses your Copilot allowance.'));
      const runButton = create('button','copilot-primary',busy ? 'Working…' : 'Run with Copilot');
      const logoutButton = create('button',null,'Sign out');
      for (const [button, handler] of [[runButton,run],[logoutButton,logout]]) {
        button.type = 'button'; button.disabled = busy; button.addEventListener('click',handler); actions.append(button);
      }
    } else if (account.configured || account.setupAvailable) {
      details.append(create('p',null,account.setupAvailable ? 'On first use, GitHub asks the owner to confirm Token AI. Then each user can sign in to their own account.' : 'Sign in to run the analysis with your own Copilot account.'));
      const link = create('a','copilot-primary','Sign in with GitHub'); link.href = loginHref; actions.append(link);
    } else {
      details.append(create('p',null,account.statusUnavailable ? 'GitHub account status is unavailable. Refresh the report to try again.' : 'GitHub sign-in is not configured on this server.'));
    }
    copilotPanel.replaceChildren(details,actions);
    copilotPanel.hidden = false;
  }, holderModel};
  select(root.location.hash.slice(1)); draw();
  root.addEventListener('hashchange',() => { const key = root.location.hash.slice(1); if (panes[key]) select(key); });
})(typeof window === 'undefined' ? {} : window);
