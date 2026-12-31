import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout } from 'node:timers/promises';
import { categories, cities, deals, findOffers, readSearch } from './catalogue.mjs';

const portOption = process.argv.find((arg) => arg.startsWith('--port='));
const port = Number(portOption?.slice(7) ?? '43240');
if (!Number.isInteger(port) || port < 1024 || port > 65535 || [43236, 43237].includes(port)) {
  throw new Error('Choose an unprivileged preview port outside the existing review ports.');
}
const address = `127.0.0.1:${port}`;
const app = process.argv.includes('--with-phase6') ? 'http://127.0.0.1:43237' : '';
const routes = { match: '/match', account: '/login', list: '/post-listing' };
const assets = new Map([
  ['/design.css', 'design.css'], ['/interaction.mjs', 'interaction.mjs'],
  ['/logo.webp', '../../public/corridor/plotss.webp'], ['/site.webp', 'site.webp'],
  ['/site-mobile.webp', 'site-mobile.webp'], ['/site-tablet.webp', 'site-tablet.webp'],
  ['/fonts/manrope.woff2', '../../public/corridor/manrope.woff2'],
  ...['fraunces', 'hankengrotesk', 'instrumentserif'].map((name) => [`/fonts/${name}.woff2`, `fonts/${name}.woff2`]),
]);
const mime = { css: 'text/css; charset=utf-8', mjs: 'text/javascript; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2' };
const icon = (path) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${path}"/></svg>`;
const arrow = icon('M4 12h15m-6-6 6 6-6 6');
const down = icon('M12 4v15m-6-6 6 6 6-6');
const chevron = icon('m6 9 6 6 6-6');
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const dealLabel = (type) => type ? deals[type] : 'Any deal';
const propertyLabel = (category) => categories.find(([key]) => key === category)?.[1].label ?? 'All properties';

function experience(params, pathname) {
  const c2 = params.get('typeface') === 'c2';
  const night = params.get('theme') === 'night';
  const account = params.get('account') === 'review';
  const variant = new URLSearchParams();
  if (c2) variant.set('typeface', 'c2');
  if (night) variant.set('theme', 'night');
  if (account) variant.set('account', 'review');
  const link = (path, query = {}) => {
    const next = new URLSearchParams(variant);
    for (const [name, value] of Object.entries(query)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    return escape(`${path}${next.size ? `?${next}` : ''}`);
  };
  const home = link('/');
  const destination = (feature) => app && routes[feature] ? `${app}${routes[feature]}` : link(`/${feature}`);
  const accountLink = account ? link('/account') : destination('account');
  const nav = `<header class="masthead"><div class="wrap header-inner" id="navigation">
    <a class="brand" href="${home}" aria-label="Plotss home"><img src="/logo.webp" width="104" height="40" alt="Plotss"></a>
    <button class="menu-trigger" type="button" aria-expanded="false" aria-controls="main-nav" data-menu>Menu ${icon('M3 8h18M3 16h18')}</button>
    <nav id="main-nav" aria-label="Main navigation"><div class="nav-main">
      <details class="discover"><summary>Discover ${chevron}</summary><div class="nav-panel"><div class="nav-panel-inner">
        <div><p>Property type</p><a href="${link('/search', { category: 'Warehousing' })}">Warehouses</a><a href="${link('/search', { category: 'Industrial' })}">Industrial land</a></div>
        <div><p>Buyer tools</p><a href="${link('/compare')}">Compare properties</a><a href="${destination('match')}">Find my match</a></div>
      </div></div></details>
      <a href="${destination('match')}">Smart Match</a><a href="${link('/studio')}">Studio</a><a href="${link('/business')}">For Business</a>
    </div><div class="nav-account"><a href="${accountLink}">${account ? 'Review account' : 'Sign in'}</a><a class="outline" href="${destination('list')}">List property ${arrow}</a></div></nav>
  </div></header>`;

  const footer = `<footer class="wrap footer"><p>Plotss · Local design preview</p><nav aria-label="Preview controls">
    <a href="${link(pathname, { ...filterQuery(readSearch(params)), typeface: c2 ? '' : 'c2' })}">${c2 ? 'C1 · Fraunces' : 'C2 · Instrument Serif'}</a>
    <a href="${link(pathname, { ...filterQuery(readSearch(params)), theme: night ? '' : 'night' })}">${night ? 'Day mode' : 'Night mode'}</a>
  </nav></footer>`;
  return { c2, night, account, nav, footer, link, home, destination, hidden: [...variant].map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`).join('') };
}

function filterQuery({ category, city, type }) {
  return { category, city, type };
}

async function readOffers(filters) {
  const allowed = findOffers(filters);
  if (!app || !filters.valid) return allowed;
  const groups = filters.category ? [filters.category] : categories.map(([key]) => key);
  const pages = await Promise.all(groups.map(async (category) => {
    // Fixed loopback URL, public search only. Never forward headers, cookies or private inputs.
    const response = await fetch(`${app}/api/marketplace-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { ...filterQuery(filters), category } }),
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('Local marketplace search failed');
    const data = await response.json();
    if (!Array.isArray(data.listings)) throw new Error('Local marketplace returned an invalid catalogue');
    return data.listings;
  }));
  const slugs = new Set(pages.flat().map((listing) => listing.slug));
  return allowed.filter((offer) => slugs.has(offer.slug));
}

function searchForm(view, filters, results = false) {
  const { category, city, type } = filters;
  const fields = [
    ['01', 'Property', 'category', category, [['', 'All properties'], ...categories.map(([key, entry]) => [key, entry.label])]],
    ['02', 'Location', 'city', city, [['', 'All locations'], ...cities.map((name) => [name, name])]],
    ['03', 'Deal', 'type', type, [['', 'Any deal'], ...Object.entries(deals).map(([key, value]) => [key, value])]],
  ];
  return `<form class="property-search" id="property-search" method="get" action="/search" data-search>
    <div class="search-fields">${view.hidden}${fields.map(([number, label, name, selected, values]) => `
      <div class="search-field"><label for="search-${name}"><span aria-hidden="true">${number}</span> ${label}</label>
       <div class="select-wrap"><select id="search-${name}" name="${name}">${values.map(([value, text]) => `<option value="${value}"${selected === value ? ' selected' : ''}>${text}</option>`).join('')}</select>${chevron}</div></div>`).join('')}
    <button class="primary search-submit" type="submit" data-label="${results ? 'Apply filters' : 'Search properties'}"><span>${results ? 'Apply filters' : 'Search properties'}</span>${arrow}</button></div>
    ${results ? `<div class="filter-actions"><button type="reset">Cancel changes</button><a href="${view.link('/search')}">Clear filters</a>${app ? `<a href="${app}/search">Natural-language search in Plotss</a>` : ''}</div>` : ''}
    <p class="sr-only" role="status" data-search-status></p>
  </form>`;
}

const approachPlan = `<svg class="plan" viewBox="0 0 640 335" role="img" aria-label="Sample site plan. The approach narrows before it opens onto the loading court.">
 <defs><pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#3b5368" stroke-width=".7"/></pattern></defs>
 <path fill="url(#grid)" d="M0 0h640v335H0z"/>
 <g fill="none" stroke="#7a92a8" stroke-width="1.2"><path d="M59 42h373v188H283v58H59z" stroke-dasharray="5 5"/><path d="M305 72h208v119H305z" fill="#2a4560"/><path d="M324 87h169m-169 20h169m-169 20h169m-169 20h169m-169 20h169" opacity=".55"/><path d="M305 194h208v45H305z"/><path d="M58 265h167l73-45H545M58 209h157l82-53"/><path d="M502 262h78m-39-12v24" opacity=".5"/></g>
 <path class="route-line" d="M60 237h159l79-50h233" fill="none" stroke="#ee8d4d" stroke-width="2.5" stroke-dasharray="8 6"/>
 <path d="m195 203 0 66m-5-56 5-9 5 9m-10 47 5 9 5-9" stroke="#ffad73" stroke-width="2" fill="none"/>
 <g fill="#e8eff4" font-family="system-ui,sans-serif" font-size="15"><text x="64" y="189">Approach road</text><text x="329" y="63">Warehouse roof</text><text x="315" y="263">Loading court</text></g>
 <text x="205" y="293" fill="#ffad73" font-family="system-ui,sans-serif" font-size="17" font-weight="600">7.5 m</text>
 </svg>`;

function homePage(view, filters) {
  return `<section class="hero wrap" aria-labelledby="hero-title">
    <div class="hero-copy"><p class="eyebrow">Industrial real estate</p>
    <h1 id="hero-title">Space that works<br class="wide-break"> for your business.</h1>
    <p class="hero-lead">Compare warehouse costs, usable space and road access before you plan a visit.</p></div>
    ${searchForm(view, filters)}
    <div class="hero-actions"><a href="${view.destination('match')}">Find my match ${arrow}</a><a href="#access">Explore the inspection ${down}</a></div>
    <figure class="hero-image"><picture><source media="(max-width: 610px)" srcset="/site-mobile.webp"><source media="(max-width: 1024px)" srcset="/site-tablet.webp"><img src="/site.webp" width="1440" height="900" fetchpriority="high" alt="Elevated view of industrial warehouses, their loading court and the approach road"></picture><figcaption>Illustrative industrial site</figcaption></figure>
  </section>
  <section class="inspection" id="access" aria-labelledby="access-title"><div class="wrap inspection-grid">
    <div class="inspection-copy"><p class="eyebrow">Site inspection · Sample</p><h2 id="access-title">Can a truck reach the loading bay?</h2><p>Check the narrowest point from the public road to the loading court. A wider frontage won’t tell you whether the entire approach fits your vehicle.</p><a href="#access-facts" class="inspection-link">Skip to measurements ${down}</a></div>
    <figure class="inspection-plan" data-reveal>${approachPlan}<figcaption>Illustrative plan · Not to scale</figcaption></figure>
    <dl class="measurements" id="access-facts" tabindex="-1"><div><dt>Approach bottleneck</dt><dd>7.5 m</dd></div><div><dt>Vehicle route needs</dt><dd>9 m</dd></div><div><dt>Shortfall</dt><dd>1.5 m</dd></div></dl>
    <a class="inspection-link" href="${app ? `${app}/#site-inspection` : view.link('/inspection')}">${app ? 'Open sample inspection in Plotss' : 'Open the inspection brief'} ${arrow}</a>
  </div></section>`;
}

function searchPage(view, filters, matches, unavailable) {
  const allowed = filters.valid ? filters : readSearch(new URLSearchParams());
  return `<section class="wrap subpage"><a class="back" href="${view.link('/', { ...filterQuery(allowed), filters: '1' })}">← Back to search brief</a>
    <p class="eyebrow">Marketplace · Sample catalogue</p><h1>Find industrial property.</h1>
    <p class="hero-lead">${app ? 'Explore synthetic listings from the local Plotss marketplace.' : 'Explore synthetic review listings in Delhi NCR.'}</p>
    ${searchForm(view, allowed, true)}
    ${!filters.valid ? '<section class="result-message" role="status"><h2>Unsupported search</h2><p>Choose a property, location and deal from the available options above.</p></section>' : unavailable
      ? `<section class="result-message" role="alert"><h2>Inventory is temporarily unavailable.</h2><p>Your filters are ready. Try the same search again.</p><a class="primary" href="${view.link('/search', filterQuery(filters))}">Retry search ${arrow}</a></section>`
      : matches.length ? `<section class="search-results" aria-label="Results"><div class="results-top"><p><strong>${matches.length}</strong> ${matches.length === 1 ? 'property' : 'properties'}</p><a href="${view.link('/compare', filterQuery(filters))}">Compare results ${arrow}</a></div>${matches.map((offer) => `<article class="result">
      ${offer.photo ? '<img src="/site-mobile.webp" width="162" height="108" alt="Illustrative warehouse loading court" loading="lazy">' : '<div class="no-photo">Photo unavailable</div>'}
      <div><p class="result-meta">${offer.city} · ${propertyLabel(offer.category)}</p><h2>${app ? `<a href="${app}/listing/${offer.slug}">${offer.title}</a>` : offer.title}</h2><p>${dealLabel(offer.type)} · ${offer.area}</p></div></article>`).join('')}</section>`
      : `<section class="result-message" role="status"><h2>No properties match these filters.</h2><p>Try another location or deal, or search the full sample catalogue.</p><a class="primary" href="${view.link('/search')}">Show all properties ${arrow}</a></section>`}
    ${app && filters.valid && !unavailable ? `<p><a href="${app}/search?${escape(new URLSearchParams(Object.entries(filterQuery(filters)).filter(([, value]) => value)))}">Use these filters in the Phase 6 marketplace ${arrow}</a></p>` : ''}
  </section>`;
}

function infoPage(view, path, sampleRows, unavailable) {
  const compare = sampleRows.length ? `<table><thead><tr><th scope="col">Sample property</th><th scope="col">Location</th><th scope="col">Deal</th><th scope="col">Reported area</th></tr></thead><tbody>${sampleRows.map((offer) => `<tr><th scope="row">${offer.title}</th><td>${offer.city}</td><td>${dealLabel(offer.type)}</td><td>${offer.area}</td></tr>`).join('')}</tbody></table>` : '<p>No sample offers match the selected filters.</p>';
  const content = {
    '/studio': ['Plotss Studio', 'Property storytelling for every category.', 'Studio is a planned service for property films, floor plans and project presentations. A Studio project is independent of a marketplace listing. Dubai is the first planned expansion market, followed by the USA and India.'],
    '/business': ['Plotss for business', 'Find space for the way you operate.', 'Search warehouse and industrial land options by location and deal. Use the inspection brief to prepare your access questions before a visit.'],
    '/match': ['Smart Match', 'Find property around your requirements.', 'Smart Match is available in the Plotss application. Use the local sample catalogue to review search controls here.'],
    '/list': ['List property', 'Manage a property listing in Plotss.', 'Listing creation and seller permissions are managed in the Plotss application. This design preview uses a read-only sample catalogue.'],
    '/account': ['Plotss account', view.account ? 'Signed-in navigation study.' : 'Sign in to your Plotss account.', view.account ? 'This account state is an illustration for design review and carries no Plotss access.' : 'The real sign-in is available through the Plotss application and its configured provider.'],
    '/inspection': ['Site inspection · Sample', 'Measure the route before the visit.', 'The 7.5 m bottleneck leaves a 1.5 m shortfall for a 9 m vehicle route. Confirm the narrowest point, turning space and gate clearance with the owner before travelling.'],
    '/compare': ['Marketplace · Sample catalogue', 'Compare industrial properties.', 'Area is displayed in the reported unit. Compare measurements on the same basis before drawing a conclusion.'],
  }[path];
  if (!content) return '';
  const [label, title, description] = content;
  return `<section class="subpage wrap"><a class="back" href="${view.home}">← Back to overview</a><p class="eyebrow">${label}</p><h1>${title}</h1><p class="hero-lead">${description}</p>
    ${path === '/compare' ? unavailable ? '<p class="result-message" role="alert">Inventory is temporarily unavailable. Search again to retry.</p>' : `<div class="table-wrap">${compare}</div>` : ''}
    ${path === '/account' && view.account ? `<a href="${view.link('/', { account: '' })}">Exit account review ${arrow}</a>` : `<a class="primary" href="${view.link('/search')}">Browse sample properties ${arrow}</a>`}
  </section>`;
}

createServer(async (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'");
  if (req.headers.host !== address && req.headers.host !== `localhost:${port}`) return res.writeHead(421).end();
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  if (!req.url?.startsWith('/') || req.url.startsWith('//')) return res.writeHead(400).end();
  const { pathname, searchParams } = new URL(req.url, `http://${address}`);
  const asset = assets.get(pathname);
  if (asset) {
    const file = new URL(asset, import.meta.url);
    try {
      const { size } = statSync(file);
      res.writeHead(200, { 'Content-Type': mime[asset.split('.').at(-1)], 'Content-Length': size, 'Cache-Control': 'public, max-age=600' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch { return res.writeHead(404).end(); }
  }
  const view = experience(searchParams, pathname);
  const filters = readSearch(searchParams);
  let unavailable = pathname === '/search' && searchParams.get('scenario') === 'unavailable';
  let matches = [];
  if (pathname === '/search' && searchParams.get('scenario') === 'slow') await setTimeout(800);
  const isCatalogue = pathname === '/search' || pathname === '/compare';
  if (isCatalogue && !unavailable) {
    try { matches = await readOffers(filters); }
    catch { unavailable = true; }
  }
  const body = pathname === '/' ? homePage(view, filters.valid && !['category', 'city', 'type', 'filters'].some((key) => searchParams.has(key)) ? { category: 'Warehousing', city: '', type: 'rent' } : filters)
    : pathname === '/search' ? searchPage(view, filters, matches, unavailable) : infoPage(view, pathname, matches, unavailable);
  const status = !body ? 404 : unavailable ? 503 : isCatalogue && !filters.valid ? 400 : 200;
  const family = view.c2 ? 'instrumentserif' : 'fraunces';
  const textFamily = view.c2 ? 'manrope' : 'hankengrotesk';
  const title = pathname === '/' ? 'Plotss · Industrial real estate' : 'Plotss · Architectural Hybrid preview';
  const html = `<!doctype html><html lang="en" data-type="${view.c2 ? 'c2' : 'c1'}" data-theme="${view.night ? 'night' : 'day'}"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title}</title>
    <link rel="preload" href="/fonts/${family}.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/${textFamily}.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/design.css"><script src="/interaction.mjs" type="module"></script>
    <noscript><style>.menu-trigger{display:none!important}@media(max-width:900px){#main-nav{display:flex!important;position:static!important;padding:0 0 1rem!important}}</style></noscript></head>
    <body><a class="skip" href="#main" tabindex="0">Skip to content</a>${view.nav}<main id="main" tabindex="-1">${body || '<section class="wrap subpage"><h1>Preview page unavailable</h1><p><a href="/">Return to the homepage</a></p></section>'}</main>${view.footer}</body></html>`;
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': Buffer.byteLength(html) });
  res.end(req.method === 'HEAD' ? undefined : html);
}).listen(port, '127.0.0.1', () => console.log(`Plotss Phase 7A preview http://${address}`));
