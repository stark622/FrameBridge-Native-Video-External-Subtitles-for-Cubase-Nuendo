// The visit report itself (29.12): built in the owner's browser, because Cloudflare's free plan gives a function 10 ms of processor time
// and this work needs 200-300 (error 1102). functions/api/stats.js only hands out the data; `server` below is the door to it.
// Also runs in node: the weekly export and the local check of the report.
const { pagePath, parseUA, staleUA, validEntryId } = await import('./shared.js' + new URL(import.meta.url).search); // the same key opens it

// A FAQ click is stored as the question's position on the page; the order changed over time (UTC, from site history).
// Reordering the FAQ again = add a row here.
const FAQ_ERAS = [
  [0, ['Changes video files?', 'How to remove', 'Steinberg files?', 'Antivirus warning', 'Plugin? Mac version?', 'Which subtitle file', 'Refund if it does not work', 'After a Cubase/Nuendo update']],
  [Date.UTC(2026, 10, 7, 1, 30), ['Invalid or not supported file', 'Changes video files?', 'How to remove', 'Steinberg files?', 'Antivirus warning', 'Plugin? Mac version?', 'Which subtitle file', 'Refund if it does not work', 'After a Cubase/Nuendo update']],
  [Date.UTC(2026, 10, 14, 8, 0), ['Invalid or not supported file', 'Second video window', 'Changes video files?', 'How to remove', 'Steinberg files?', 'Antivirus warning', 'Plugin? Mac version?', 'Which subtitle file', 'Refund if it does not work', 'After a Cubase/Nuendo update', 'Which dubbing scripts are read']],
  [Date.UTC(2026, 10, 16, 12, 37), ['Invalid or not supported file', 'Changes video files?', 'How to remove', 'Steinberg files?', 'Antivirus warning', 'Plugin? Mac version?', 'Which subtitle file', 'Refund if it does not work', 'After a Cubase/Nuendo update', 'Which dubbing scripts are read']],
  [Date.UTC(2026, 10, 16, 14, 58), ['Invalid or not supported file', 'Changes video files?', 'Safe? Antivirus warning', 'Plugin? Mac version?', 'After a Cubase/Nuendo update', 'Which dubbing scripts are read']],
];
function faqName(ts, val) {
  let list = FAQ_ERAS[0][1];
  for (const [t, l] of FAQ_ERAS) if (ts >= t) list = l;
  return list[+val - 1] || val;
}
const OWNER_COUNTRIES = ['UA'];
// single visits by the owner's friends (start time of the visit), left out like the owner's own
const FRIEND_VISITS = ['2026-11-14T08:41:11.360Z', '2026-11-14T08:53:55.705Z', '2026-11-14T18:45:23.236Z', '2026-11-14T20:01:06.090Z'].map(Date.parse);
const FRIEND_COUNTRY = 'CA'; // the same visits in the Cloudflare list: this country, from 10 min before to 2 h after
const REAL_PAGE = /^\/([a-z]{2}(-[a-z]{2})?\/)?$|^\/([a-z]{2}(-[a-z]{2})?\/)?(compatibility|terms|privacy|eula|notice|legal-notice)(\.html)?$|^\/de\/impressum(\.html)?$|^\/([a-z]{2}(-[a-z]{2})?\/)?(help|hilfe|aide|ayuda|guida|ajuda|pomoc|yardim)\/[a-z0-9-]*$/; // + help pages (3 Dec; 13 languages from 5 Dec)
const SECTIONS = ['features', 'how', 'formats', 'check', 'compatibility', 'pricing', 'faq', 'community', 'contact'];
const LEFT_AT = ['top', ...SECTIONS];
const SHORT_VISIT_ACTIONS = new Set([
  'buy', 'demo_dl', 'demo_phone', 'play', 'guide_video', 'faq', 'formats_all', 'to_formats', 'slider', 'lang', 'nav',
  'contact', 'order', 'support', 'release', 'watch', 'sheet', 'work', 'video', 'audio', 'mx', 'watch_start', 'download', 'M&E',
  'mate_click', 'mate_hide', 'mate_secret', 'mate_action', 'mate_sound', 'mate_mode', 'mate_actor', 'mate_look',
]);
// 27.12 (owner): visits with clicks proven one by one to be robots (Cloudflare log: the same cloud address or the same browser line
// signed itself HeadlessChrome a moment later, or a browser that cannot exist: Chrome 125 with Edge/12). A visit with a click goes here only after such a check, never by a guess.
const ROBOT_VISITS = new Set(['5lbupuv70w7', '81bnsdm2apm', 'xmodsg37ihl', 'jxjsvdivwp', 'lyj7xpbngtc', 'vas7zebaxzp', 'mte1keq5wo', '4wmnzveltlu', 'rrxmm1xily', 'zg2lgp37x2', '8kd6kki57ny', 'zcufqyj7tx', 'wren97rhmg']);
const GAP_MS = 30 * 60000, VIEW_CAP_S = 3600; // active time per page load (5 Dec): silence over 30 min not counted, at most 1 hour // section on screen when the page was closed or hidden (counter from 19.11)
// One report for the owner's three sites: ?site=uamax | studio (framebridge.cc is the default). The other sites send their
// events from https://uamax.pages.dev and https://studio-uamax.pages.dev; e.js stores their paths as "uamax:/…", "studio:/…".
// UA MAX counts its Ukrainian audience. The Studio and FrameBridge reports exclude the owner's Ukrainian visits.
const UAMAX_REPORT = 'https://uamaxdub.com/api/stats';
const SITES = {
  fb: { name: 'FrameBridge', url: 'https://framebridge.cc/', real: REAL_PAGE, sections: SECTIONS, ownerCountries: OWNER_COUNTRIES },
  uamax: { name: 'UA MAX', url: 'https://uamax.pages.dev/', real: /^\/((index|releases|support|orders|watch|video|team)(\.html)?)?$/, // + /watch (4 Dec), /video (5 Dec)
    sections: ['hero', 'latest', 'videos', 'head', 'games', 'catalog', 'collab', 'M&E', 'outlets', 'list', 'pay', 'services', 'prices', 'cta'], ownerCountries: [], key: 'release', keyName: 'opened a release' },
  studio: { name: 'Studio', url: 'https://studio-uamax.pages.dev/', real: /^\/((index|works|pricing|impressum)(\.html)?)?$/,
    sections: ['hero', 'works', 'minus', 'services', 'projects', 'head', 'reel', 'details', 'prices', 'steps', 'legal', 'contact'], ownerCountries: OWNER_COUNTRIES, key: 'contact', keyName: 'contact click' }, // + minus (M&E player, 5 Dec)
};

// Every visitor Cloudflare saw (it keeps request details for 31 days), including those before this counter existed.
// A stylesheet load is a browser signal. Known crawler signatures are excluded and ambiguous activity is kept as uncertain.
// Needs the Pages secret CF_API_TOKEN (read-only analytics server, stays on the server). IP addresses only group requests and are not shown.
const SITE_START = Date.UTC(2026, 9, 29);
const BOT_UA = /bot|spider|crawl|checker|validator|inspectiontool|google-|headless|lighthouse|preview|curl|wget|python|go-http/i;
const CLOUD = /google|amazon|aws|microsoft|azure|akamai|oracle|alibaba|tencent|huawei/i;
const VPN = /digitalocean|ovh|hetzner|linode|scaleway|vultr|choopa|contabo|leaseweb|ionos|hostinger|datacamp|m247|powerhouse|gsl networks|zenlayer|g-core|psychz|cdn77|packethub|tzulo|hostroyale|sondatech|clouvider|performive|quadranet|servers\.com|hosting|server|gthost|estnoc|custodian|datacent|logicweb|aviationai|mevspace/i;
const LINK_NET = /^(microsoft corporation|meta platforms|facebook)/i; // 21.12: mail link checkers and Meta link previews (with a real browser)
const SOCIAL = /(^|\.)(facebook|instagram)\.com$/i; // 28.12 (owner): Facebook checks a posted link with a real browser from its own network and from Amazon at once: up to 30 s, no touch, no scroll
const SCANNER_NET = /censys|sprious/i;
// 22.12 (owner): sites that wrote about FrameBridge — a reader who came from their article is a person when the rest agrees
const PRESS = /(^|\.)(pronews\.(com|jp)|multilingual\.com|kvraudio\.com|gearspace\.com|noizefield\.com|mediakwest\.com|soundchills\.de|tidningenmonitor\.se|redsharknews\.com)$/i; // internet scanners and proxy sellers for scrapers
const SECURITY = /fortinet|palo alto|zscaler|proofpoint|mimecast|barracuda|cisco|forcepoint|sophos|trend micro|kaspersky|\beset\b|bitdefender|check point|symantec|broadcom|mcafee|trellix|netskope|avast|gen digital|virustotal|cofense|abnormal security/i;

// rows of a query named in functions/api/stats.js; long answers come in pages
async function readPage(server, q, args, skip = 0) {
  const { columns, rows, more } = await (await server({ q, args, skip })).json();
  return { more, rows: rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]]))) };
}
async function read(server, q, ...args) {
  const all = [];
  for (;;) {
    const { rows, more } = await readPage(server, q, args, all.length);
    all.push(...rows);
    if (!more) return all;
  }
}

async function cfQuery(server, parts, account = false) {
  const j = await (await server({ cf: parts, account })).json();
  if (j.errors && j.errors.length) throw new Error(j.errors.map((e) => e.message).join('; '));
  const batches = Object.values(j.data.viewer[account ? 'accounts' : 'zones'][0]);
  if (account && batches.some((batch) => batch.length >= 10000)) throw new Error('Cloudflare HTTP rows reached the query limit');
  return batches.flat().filter(Boolean).sort((a, b) => (a.datetime < b.datetime ? -1 : 1));
}

// one alias per UTC day: on wider windows Cloudflare returns only a sample
function dayParts(days, filter, fields) {
  return days.map(([a, b], i) => `d${i}:httpRequestsAdaptive(limit:10000,filter:{datetime_geq:"${new Date(a).toISOString()}",datetime_lt:"${new Date(b).toISOString()}",${filter}}){${fields}}`);
}

function isRequestSweep(paths) {
  const distinct = new Set(paths.map((path) => {
    let decoded = path;
    try { decoded = decodeURIComponent(path); } catch {}
    return decoded.toLowerCase().replace(/\/+/g, '/').replace(/\/$/, '');
  }));
  const credentials = /(?:^|\/)(?:\.env(?:$|[.~_-])|\.git(?:\/|$)|\.aws(?:\/|$)|\.svn(?:\/|$)|\.kube(?:\/|$)|\.pypirc$|service-account\.json$)/;
  const wordpress = /(?:^|\/)(?:wp-(?:admin|content|includes)(?:\/|$)|wp-login\.php$|xmlrpc\.php$)/;
  const admin = /(?:^|\/)(?:admin|auth|login|register|forgot-password)(?:\/|$)/;
  let credentialProbes = 0, wordpressProbes = 0, adminProbes = 0;
  for (const path of distinct) {
    if (credentials.test(path)) credentialProbes++;
    if (wordpress.test(path)) wordpressProbes++;
    if (admin.test(path)) adminProbes++;
  }
  return credentialProbes >= 3 || wordpressProbes >= 3 || adminProbes >= 8;
}

const PAGES_ANALYTICS_START = Date.UTC(2026, 11, 14, 15, 56, 55);
const PAGE_VISIT_WINDOW = 2 * 3600000;

// 21.12 (owner): the owner's own traffic and his assistant's test runs must not show anywhere. Owner = an IP together with the
// same user agent that opened this report (status 200) while Cloudflare still keeps the request log (31 days): his PC and phone,
// his VPN, scripts on his PC. Not the IP alone: a mobile network shares one address between many people (CGNAT).
let ownerPairsCache = null;
function ownerPairs(server) {
  if (!ownerPairsCache) (ownerPairsCache = askOwnerPairs(server)).catch(() => { ownerPairsCache = null; });
  return ownerPairsCache;
}
async function askOwnerPairs(server) {
  const now = Date.now();
  const days = [];
  for (let t = now - 31 * 86400000 + 600000; t < now;) {
    const end = Math.min((Math.floor(t / 86400000) + 1) * 86400000, now);
    days.push([t, end]);
    t = end;
  }
  const pairs = new Set(), weeks = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7).map(([a, b], j) => `p${j}:httpRequestsAdaptiveGroups(limit:5000,filter:{datetime_geq:"${new Date(a).toISOString()}",datetime_lt:"${new Date(b).toISOString()}",clientRequestHTTPHost:"framebridge.cc",clientRequestPath:"/api/stats",edgeResponseStatus:200}){dimensions{clientIP userAgent}}`));
  }
  for (const rows of await Promise.all(weeks.map((parts) => cfQuery(server, parts, true)))) {
    for (const row of rows) {
      const d = row.dimensions || {};
      if (d.clientIP && d.userAgent) pairs.add(d.clientIP + '\n' + d.userAgent);
    }
  }
  return pairs;
}

async function recoverPagesVisits(server, site, since, sessions, showOwner) {
  const now = Date.now();
  const earliest = Math.max(PAGES_ANALYTICS_START, since - PAGE_VISIT_WINDOW, now - 31 * 86400000 + 600000);
  const days = [];
  for (let t = earliest; t < now;) {
    const end = Math.min((Math.floor(t / 86400000) + 1) * 86400000, now);
    days.push([t, end]);
    t = end;
  }
  const host = new URL(site.url).host;
  const fields = 'datetime clientIP userAgent clientRequestPath clientCountryName clientASNDescription edgeResponseStatus';
  const visits = [];
  const groups = new Map();
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  for (const hits of await Promise.all(weeks.map((week) => cfQuery(server, dayParts(week,
      "clientRequestHTTPHost:" + JSON.stringify(host) + ',requestSource:"eyeball",edgeResponseContentTypeName:"html"', fields), true)))) {
    for (const hit of hits) {
      if (!hit.clientIP || !hit.userAgent || BOT_UA.test(hit.userAgent)) continue;
      if (!showOwner && site.ownerCountries.includes(hit.clientCountryName)) continue;
      const at = Date.parse(hit.datetime);
      const identity = JSON.stringify([hit.clientIP, hit.userAgent]);
      let group = groups.get(identity);
      if (!group || at - group.start >= PAGE_VISIT_WINDOW) {
        group = { start: at, hits: [] };
        groups.set(identity, group);
        visits.push(group);
      }
      group.hits.push(hit);
    }
  }

  const candidates = [];
  for (const group of visits) {
    if (isRequestSweep(group.hits.map((hit) => hit.clientRequestPath))) continue;
    const pages = group.hits.filter((hit) => (hit.edgeResponseStatus === 200 || hit.edgeResponseStatus === 304) &&
      site.real.test(hit.clientRequestPath));
    if (pages.length < 2) continue;
    const first = pages[0], t = Date.parse(first.datetime);
    const interval = Math.round((Date.parse(pages.at(-1).datetime) - t) / 1000);
    if (t < since || interval <= 0) continue;
    const { os, br } = parseUA(first.userAgent);
    const country = first.clientCountryName, network = first.clientASNDescription || '';
    const paths = [...new Set(pages.map((hit) => hit.clientRequestPath))];
    if (sessions.some((s) => !s.bot && s.country === country && s.os === os && s.br === br &&
        Math.abs(s.t0 - t) <= 30000 && paths.some((path) => s.pages.has(path)))) continue;
    if (LINK_NET.test(network) && paths.length <= 1 && interval <= 15) continue; // a link check, not a reader (21.12)
    const system = os + ' / ' + br;
    const id = JSON.stringify([t, country, network, system, paths[0]]);
    const agent = first.userAgent;
    const fakeChrome = /Chrome\//.test(agent) && (!/KHTML, like Gecko/.test(agent) || /Chrome\/\d+(\.\d+)? /.test(agent) || (/Windows NT/.test(agent) && !/Win64|WOW64/.test(agent)));
    const record = { id, t, country, network, system, from: '', interval, requests: pages.length, pages: paths, ua_ok: !fakeChrome && !staleUA(agent) };
    candidates.push({ record, ip: first.clientIP, agent: first.userAgent });
  }
  const withClient = ({ record, ip, agent }) => Object.defineProperty(record, 'client', { value: JSON.stringify([ip, agent]) });
  if (!candidates.length || showOwner) return candidates.map(withClient);

  // the owner's browsers (an IP + user agent that opened this report) are left out (21.12)
  const owner = await ownerPairs(server);
  return candidates.filter((c) => !owner.has(c.ip + '\n' + c.agent)).map(withClient);
}

async function cfVisitors(server, sinceMs, showOwner) {
  const now = Date.now();
  const from = Math.max(sinceMs, now - 31 * 86400000 + 600000, SITE_START);
  const days = [];
  for (let t = from; t < now; t = Math.floor(t / 86400000) * 86400000 + 86400000) days.push([t, Math.min(Math.floor(t / 86400000) * 86400000 + 86400000, now)]);
  if (!days.length) return { visits: [], bots: 0, farm: 0, owner: 0 };

  const weeks = [];
  for (let i = 0; i < days.length; i += 8) weeks.push(days.slice(i, i + 8));
  const rows = (await Promise.all(weeks.map((week) => cfQuery(server, dayParts(week, 'clientRequestPath:"/style.css"',
    'datetime clientIP clientCountryName clientASNDescription userAgentOS userAgentBrowser userAgent'))))).flat();
  for (const r of rows) {
    const ua = r.userAgent || '', net = r.clientASNDescription || '';
    const fakeChrome = /Chrome\//.test(ua) && (!/KHTML, like Gecko/.test(ua) || /Chrome\/\d+(\.\d+)? /.test(ua) || (/Windows NT/.test(ua) && !/Win64|WOW64/.test(ua)));
    r.k = BOT_UA.test(ua) || BOT_UA.test(r.userAgentBrowser || '') || SCANNER_NET.test(net) ? 'bot'
      : !showOwner && OWNER_COUNTRIES.includes(r.clientCountryName) ? 'owner'
      : CLOUD.test(net) || VPN.test(net) ? 'vpn' : fakeChrome || staleUA(ua) ? 'uncertain' : 'human';
  }
  const visits = [], last = {};
  for (const r of rows) {
    if (r.k === 'bot' || r.k === 'owner') continue;
    const t = Date.parse(r.datetime);
    if (last[r.clientIP] && t - last[r.clientIP] < 7200000) continue; // same visit
    last[r.clientIP] = t;
    visits.push({ t, ip: r.clientIP, ua: r.userAgent, k: r.k, country: r.clientCountryName, net: r.clientASNDescription, sys: `${r.userAgentOS} / ${r.userAgentBrowser}` });
  }
  const result = { visits, bots: rows.filter((r) => r.k === 'bot').length, owner: rows.filter((r) => r.k === 'owner').length };
  if (!visits.length) return result;

  // pages of those visitors: only the days they came on, only their addresses
  const byDay = {};
  for (const v of visits) for (const t of [v.t, v.t + 7200000]) {
    const d = Math.floor(t / 86400000) * 86400000;
    if (d < now) (byDay[d] ||= new Set()).add(v.ip);
  }
  const parts = Object.entries(byDay).map(([d, ips], i) => `p${i}:httpRequestsAdaptive(limit:10000,filter:{datetime_geq:"${new Date(Math.max(+d, from)).toISOString()}",datetime_lt:"${new Date(Math.min(+d + 86400000, now)).toISOString()}",clientIP_in:${JSON.stringify([...ips])},OR:[{edgeResponseContentTypeName:"html"},{clientRequestPath:"/api/e"},{clientRequestPath:"/t.js"},{clientRequestPath_like:"/img/clip/%.mp4"},{clientRequestPath_like:"/vendor/%"}]}){datetime clientIP clientRequestPath edgeResponseStatus edgeResponseContentTypeName userAgent}`);
  const req = await cfQuery(server, parts);
  const ownerSet = showOwner ? new Set() : await ownerPairs(server);
  for (const v of visits) {
    const mine = req.filter((q) => q.clientIP === v.ip && Date.parse(q.datetime) >= v.t - 600000 && Date.parse(q.datetime) < v.t + 7200000);
    const pages = [];
    for (const q of mine) {
      if (q.edgeResponseContentTypeName !== 'html' || (q.edgeResponseStatus !== 200 && q.edgeResponseStatus !== 304) || q.clientRequestPath === '/api/stats') continue;
      if (pages[pages.length - 1] !== q.clientRequestPath) pages.push(q.clientRequestPath);
    }
    const counter = mine.some((q) => q.clientRequestPath === '/api/e');
    const timed = mine.filter((q) => q.edgeResponseContentTypeName === 'html' || q.clientRequestPath === '/api/e' || /\.mp4$|^\/vendor\//.test(q.clientRequestPath));
    const sec = timed.length ? Math.round((Date.parse(timed[timed.length - 1].datetime) - Date.parse(timed[0].datetime)) / 1000) : 0;
    // reading time is visible only when the visitor moved between pages or this counter was running (from 4 Nov)
    v.time = pages.length <= 1 && !counter && sec < 60 ? 'unknown' : sec < 60 ? `${sec} s` : `${Math.round(sec / 60)} min`;
    v.pages = pages;
    const langs = new Set(pages.filter((x) => /^\/[a-z]{2}(-[a-z]{2})?\/$/.test(x) || x === '/'));
    v.crawler = isRequestSweep(pages) || (LINK_NET.test(v.net || '') && new Set(pages).size <= 1 && sec <= 15); // + link checks (21.12)
    if (v.k === 'human' && (langs.size >= 5 || pages.length > 12)) v.k = 'uncertain';
    v.counter = counter;
    v.owner = !showOwner && Boolean(v.ua) && (ownerSet.has(v.ip + '\n' + v.ua) || mine.some((q) => q.clientRequestPath === '/api/stats' &&
      q.edgeResponseStatus === 200 && q.userAgent === v.ua && Math.abs(Date.parse(q.datetime) - v.t) <= 10000));
    // 06.12: the counter can be blocked by browser settings or extensions;
    // such a visit is still a reader when the page script loaded (real browser, home network) and 15 s+ later the visitor
    // played a demo clip (it loads only when scrolled to), used the file check or opened a page again
    const steps = [], t0 = mine.length ? Date.parse(mine[0].datetime) : v.t;
    const fmt = (ms) => (ms < 60000 ? Math.round(ms / 1000) + ' s' : Math.round(ms / 60000) + ' min');
    // A shared IP can include another browser's traffic. Use only this browser for corroboration.
    const browserActivity = { pageLoads: [], counterPosts: [], demoLoads: [] };
    let read = false, clip = false, check = false;
    for (const q of mine) {
      const ts = Date.parse(q.datetime), at = ts - t0, late = at >= 15000, path = q.clientRequestPath;
      const pageLoad = q.edgeResponseContentTypeName === 'html' && (q.edgeResponseStatus === 200 || q.edgeResponseStatus === 304);
      const demo = /^\/img\/clip\/.*\.mp4$/.test(path);
      if (v.ua && q.userAgent === v.ua) {
        if (pageLoad) browserActivity.pageLoads.push([path, ts]);
        if (path === '/api/e' && q.edgeResponseStatus === 204) browserActivity.counterPosts.push(ts);
        if (demo && (q.edgeResponseStatus === 200 || q.edgeResponseStatus === 206)) browserActivity.demoLoads.push(ts);
      }
      if (pageLoad) {
        if (late) read = true;
        const step = 'open ' + path + (late ? ' +' + fmt(at) : '');
        if (steps[steps.length - 1] !== step && !(!late && steps.includes(step))) steps.push(step);
      } else if (demo && !clip) { clip = true; if (late) read = true; steps.push('demo clip played +' + fmt(at)); }
      else if (/^\/vendor\//.test(path) && !check) { check = true; if (late) read = true; steps.push('file check +' + fmt(at)); }
    }
    v.reader = !counter && v.k === 'human' && mine.some((q) => q.clientRequestPath === '/t.js') && read;
    v.steps = steps;
    if (v.reader && v.time === 'unknown') v.time = `${sec} s`;
    if (browserActivity.demoLoads.length) Object.defineProperty(v, 'browserActivity', { value: browserActivity });
    Object.defineProperty(v, 'client', { value: JSON.stringify([v.ip, v.ua]) });
    delete v.ip;
    delete v.ua;
  }
  result.bots += visits.filter((v) => v.crawler).length;
  result.ownerVisits = new Set(visits.filter((v) => v.owner).map((v) => `${v.t}|${v.country}|${v.net}`));
  result.owner += result.ownerVisits.size;
  result.visits = visits.filter((v) => !v.crawler && !v.owner);
  return result;
}

function hasConfirmedDemo(s, activity) {
  // Edge request times have one-second precision; counter events use the server's receipt time.
  const sawPost = (ts) => activity.counterPosts.some((at) => Math.abs(at - ts) < 1000);
  return s.views.some((view) => view.path && view.sections.size >= 2 && view.scrollAt > view.firstSeen &&
    sawPost(view.t0) && sawPost(view.firstSeen) && sawPost(view.scrollAt) &&
    activity.pageLoads.some(([path, at]) => path === view.path && at <= view.t0 && at >= view.t0 - 15000) &&
    activity.demoLoads.some((at) => at > view.t0 && at >= view.firstSeen - 1000 && at <= view.scrollAt + 1000));
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
// the report shows the owner's clock (Kyiv, summer/winter time handled by Intl): 'YYYY-MM-DD HH:MM'
const KYIV = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function kyiv(ms) { const p = Object.fromEntries(KYIV.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; }
function inc(m, k, n = 1) { m[k] = (m[k] || 0) + n; }
function sorted(m) { return Object.entries(m).sort((a, b) => b[1] - a[1]); }

const UAMAX_MATE = {
  mate_view: 'Saw character', mate_click: 'Clicked character', mate_hide: 'Dismissed character',
  mate_secret: 'Secret room', mate_action: 'Animation button', mate_sound: 'Sound',
  mate_mode: 'Cast selected', mate_actor: 'Character selected', mate_look: 'Outfit selected',
};

const MATE_AUDIT = { all: 'All visits', room: 'Secret room', controls: 'Audit buttons', frieren: 'Frieren', punch: 'Punch', konosuba: 'KONOSUBA' };
const KONOSUBA_ACTIONS = {
  water: 'Water magic', 'drag-away': 'Kazuma drags Aqua away', pleased: 'Pleased', pout: 'Embarrassed',
  dance: 'Dance', walk: 'Happy walk', bump: 'Head bump', 'staff-fire': 'Cast at the poster',
  'staff-tap': 'Accidentally break the poster', steal: 'Steal', pat: 'Pat Kazuma', nap: 'Nap on Aqua’s lap',
  rezero: 'The Re:Zero switch', point: 'Point', wave: 'Wrap around', glance: 'Look around',
  peek: 'Look down at the poster', brace: 'Keep balance',
};

function mateGroup(ev, value) {
  if (ev === 'mate_secret') return 'room';
  if (ev === 'mate_look') return 'frieren';
  const actor = String(value || '').split(' / ', 1)[0];
  if (actor === 'aqua' || actor === 'kazuma' || actor === 'konosuba') return 'konosuba';
  if (actor === 'gogo' || actor === 'nono' || actor === 'punch') return 'punch';
  return actor === 'frieren' ? 'frieren' : 'room';
}

function mateMatches(filter, ev, group) {
  if (filter === 'all') return true;
  if (filter === 'controls') return ['mate_action', 'mate_sound', 'mate_mode', 'mate_actor', 'mate_look'].includes(ev);
  return group === filter;
}

function mateDescription(ev, value) {
  if (ev === 'mate_action') {
    const [actor, key] = String(value || '').split(' / ');
    if ((actor === 'aqua' || actor === 'kazuma') && Object.hasOwn(KONOSUBA_ACTIONS, key)) {
      return UAMAX_MATE[ev] + ': ' + (actor === 'aqua' ? 'Aqua' : 'Kazuma') + ' · ' + KONOSUBA_ACTIONS[key];
    }
  }
  return UAMAX_MATE[ev] + ': ' + value;
}

function browserKey({ country, os, br, dev }) {
  return JSON.stringify([country, os, br, dev]);
}

async function getVisitPins(server) { // 21.12: pins of every site are used on every site
  const results = await read(server, 'pins');
  return results.map((r) => ({ ...r, postSeconds: r.seconds.split(',').map(Number) }));
}

function corroboratedClients(visit, posts) {
  const bySecond = posts.get(browserKey(visit));
  const counts = new Map();
  for (const second of visit.postSeconds) {
    const clients = bySecond?.get(second);
    if (clients?.size !== 1) continue;
    const [client] = clients;
    counts.set(client, (counts.get(client) || 0) + 1);
  }
  const need = Math.min(2, visit.postSeconds.size ?? visit.postSeconds.length);
  return [...counts].filter(([, count]) => count >= need).map(([client]) => client);
}

// 28.12 (owner): one person's visits are shown as one person: "№417 · ×5 · visits …" in both visit tables; the count = the rows of the table. No cookies, nothing is stored:
// the address and the browser of each counter post are read from Cloudflare's log (31 days) and matched to the visits by the second.
const AGAIN_SITES = { fb: 'FrameBridge', studio: 'портфолио', uamax: 'UA MAX' };
function personOf(row) {
  const net = row.clientASNDescription || '';
  if (/cloudflare|fastly/i.test(net) || CLOUD.test(net) || VPN.test(net)) return ''; // VPN and private relay: many people behind one address
  const { os, br, dev } = parseUA(row.userAgent);
  if (!row.clientIP.includes(':')) return dev === 'desktop' ? [row.clientIP, os, br].join('|') : ''; // phones of one operator share an IPv4 address
  const [head, tail] = row.clientIP.split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return [full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':'), os, br, dev].join('|'); // a home or a phone keeps the first half
}

// a person's number comes from the address and the browser, so it stays the same tomorrow and on the neighbouring site
function personNumber(who, taken) {
  let h = 2166136261;
  for (const ch of who) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  let n = 100 + (h % 900);
  while (taken.has(n)) n = n === 999 ? 100 : n + 1;
  taken.add(n);
  return n;
}

const siteOf = (path) => { const at = path.indexOf(':'); return at < 0 ? 'fb' : path.slice(0, at); };
function visitsOf(events, from) {
  const visits = new Map();
  for (const r of events) {
    if (r.ts < from || r.ev === 'dl' || !r.sid) continue;
    let v = visits.get(r.sid);
    if (!v) visits.set(r.sid, v = { sid: r.sid, a: r.ts, bot: 0, country: r.country, os: r.os, br: r.br, dev: r.dev, site: siteOf(r.path), seconds: new Set() });
    if (r.bot === 1) v.bot = 1;
    v.seconds.add(Math.floor(r.ts / 1000));
  }
  return visits.values();
}

async function repeatVisits(server, siteKey, countries, events) {
  const now = Date.now(), from = now - 31 * 86400000 + 600000, days = [];
  for (let b = now; b > from; b -= 86400000) days.push([Math.max(from, b - 86400000), b]);
  const rows = await cfQuery(server, dayParts(days, `clientRequestPath:"/api/e",clientRequestHTTPMethodName:"POST",edgeResponseStatus:204,clientCountryName_in:${JSON.stringify(countries)}`,
    'datetime clientIP clientCountryName userAgent clientASNDescription'), true);
  const posts = new Map();
  for (const row of rows) {
    if (!row.clientIP || !row.userAgent) continue;
    const key = browserKey({ country: row.clientCountryName, ...parseUA(row.userAgent) }) + Date.parse(row.datetime) / 1000;
    if (!posts.has(key)) posts.set(key, new Set());
    posts.get(key).add(personOf(row));
  }
  const people = new Map();
  for (const v of visitsOf(events, from)) {
    if (v.bot || ROBOT_VISITS.has(v.sid)) continue;
    const seconds = [...v.seconds].filter((x) => x * 1000 < v.a + 60000), counts = new Map();
    for (const second of seconds) { // the log has the second a post arrived, the database the second it was written
      const seen = new Set([second, second - 1].flatMap((x) => [...(posts.get(browserKey(v) + x) || [])]));
      if (seen.size === 1) for (const who of seen) inc(counts, who);
    }
    const best = sorted(counts);
    if (best.length !== 1 || !best[0][0] || best[0][1] < Math.min(2, seconds.length)) continue;
    if (!people.has(best[0][0])) people.set(best[0][0], []);
    people.get(best[0][0]).push(v);
  }
  const again = new Map(), taken = new Set();
  for (const [who, list] of [...people].sort((x, y) => x[1][0].a - y[1][0].a)) {
    list.sort((x, y) => x.a - y.a);
    const other = {}, own = list.filter((v) => v.site === siteKey), times = own.map((v) => v.a);
    for (const v of list) if (v.site !== siteKey && AGAIN_SITES[v.site]) other[v.site] ||= v.a;
    if (own.length < 2 && !(own.length && Object.keys(other).length)) continue;
    const number = personNumber(who, taken);
    for (const v of own) again.set(v.sid, { number, times, other, sids: own.map((x) => x.sid) });
  }
  return again;
}

async function markReturns(server, pins, human, marks) {
  // Confirm a visit by its timed posts. Saved addresses (visit_mark_clients) also work after the logs expire.
  // 21.12 (owner): pins of every site work on every site. A later visit from the same address and browser = likely return;
  // a visit within 2 h of a marked one from the same address with another browser = same address. Returns the pins' addresses.
  const now = Date.now();
  const oldest = Math.ceil((now - 31 * 86400000 + 600000) / 1000);
  const recent = (visit) => [...visit.postSeconds].filter((second) => second >= oldest);
  const active = pins.filter((p) => p.client || recent(p).length);
  if (!active.length) return [];
  const pinCountries = [...new Set(active.map((p) => p.country))];
  // only visits that can match: the same browser as a pin, or within 2 h of one (a wider set overflows Cloudflare's 10000-row answer)
  const candidates = human.filter((s) => !marks.has(s) && recent(s).length && active.some((p) => p.country === s.country &&
    (browserKey(p) === browserKey(s) || Math.abs(p.start_ts - s.t0) <= 7200000)));

  const windows = new Map();
  for (const visit of [...active.filter((p) => !p.client), ...candidates]) for (const second of recent(visit)) {
    const at = second * 1000;
    const day = Math.floor(at / 86400000);
    const [start, end] = windows.get(day) || [at, at + 1000];
    windows.set(day, [Math.min(start, at), Math.min(now, Math.max(end, at + 1000))]);
  }
  const spans = [...windows.values()];
  const filter = `clientRequestPath:"/api/e",clientRequestHTTPMethodName:"POST",edgeResponseStatus:204,clientCountryName_in:${JSON.stringify(pinCountries)}`;
  const fields = 'datetime clientIP clientCountryName userAgent';
  const rows = spans.length ? (await Promise.all([
    cfQuery(server, dayParts(spans, filter, fields)), // framebridge.cc: FrameBridge, the studio, UA MAX before 14 Dec
    cfQuery(server, dayParts(spans, 'clientRequestHTTPHost:"uamax.pages.dev",' + filter, fields), true), // UA MAX since 14 Dec
  ])).flat() : [];
  const posts = new Map();
  for (const row of rows) {
    if (!row.clientIP || !row.userAgent) continue;
    const key = browserKey({ country: row.clientCountryName, ...parseUA(row.userAgent) });
    if (!posts.has(key)) posts.set(key, new Map());
    const bySecond = posts.get(key);
    const second = Date.parse(row.datetime) / 1000;
    if (!bySecond.has(second)) bySecond.set(second, new Set());
    bySecond.get(second).add(JSON.stringify([row.clientIP, row.userAgent]));
  }

  const known = [];
  for (const pin of active) {
    const clients = pin.client ? [pin.client] : corroboratedClients(pin, posts);
    if (clients.length === 1) known.push({ pin, client: clients[0], ip: JSON.parse(clients[0])[0] });
  }
  // keep every pin's address, so its returns are recognised after Cloudflare forgets the logs (31 days)
  const fresh = known.filter(({ pin }) => !pin.client);
  if (fresh.length) await server({ write: 'mark_client', rows: fresh.map(({ pin, client }) => [pin.start_ts, client]) });
  const found = [];
  for (const s of candidates) {
    const clients = corroboratedClients(s, posts);
    if (clients.length !== 1) continue;
    const mark = pinMarkFor(known, clients[0], s.t0);
    if (!mark) continue;
    marks.set(s, mark);
    found.push([s.sid, mark.pin, +mark.same]);
  }
  if (found.length) await server({ write: 'mark_return', rows: found });
  return known;
}

// the mark of a visit from a marked visitor's address (counter visits and visits only Cloudflare saw)
function pinMarkFor(known, client, t) {
  if (!client) return null;
  const ip = JSON.parse(client)[0];
  const same = known.filter((k) => k.client === client && k.pin.start_ts < t);
  const near = known.filter((k) => k.ip === ip && Math.abs(k.pin.start_ts - t) <= 7200000);
  const hit = same.length ? same : near;
  if (!hit.length || new Set(hit.map(({ pin }) => pin.label)).size !== 1) return null;
  return returnMark(hit[0].pin, same.length > 0);
}
function returnMark(pin, same) {
  return { tone: pin.tone, label: pin.label + (same ? ' · likely return' : ' · same address'), returning: true, pin: pin.start_ts, same };
}

// Every event since `from`, in order. Five-day spans are read side by side; inside a span a full answer (2000 rows) leads to the next one.
async function loadEvents(server, from) {
  const now = Date.now(), edges = [from];
  for (let t = now - 65 * 86400000; t < now; t += 5 * 86400000) if (t > from) edges.push(t);
  const spans = await Promise.all(edges.map(async (start, i) => {
    const events = [], end = edges[i + 1] || Number.MAX_SAFE_INTEGER;
    for (let cursor = { ts: start, rowid: 0 };;) { // the row id breaks timestamp ties
      const { rows, more } = await readPage(server, 'events', [cursor.ts, cursor.rowid, end]);
      events.push(...rows);
      if (!more) return events;
      cursor = rows[rows.length - 1];
    }
  }));
  return spans.flat();
}

// 31.12 (owner): the database keeps every visit of this month and of the last one, and the marked people for good. Of the older
// months it keeps the numbers only (month_totals), written by the owner's PC with this same program: CUB\tools\stats_archive.py.
// a, b = the same tree of numbers; the names of `a` go first
function addUp(a, b) {
  if (typeof a === 'number') return a + b;
  if (Array.isArray(a)) return a.map((n, i) => n + b[i]);
  const sum = { ...a };
  for (const k of Object.keys(b)) sum[k] = Object.hasOwn(a, k) ? addUp(a[k], b[k]) : b[k];
  return sum;
}

// page = the address of the report with its settings, server = the door to the data (see remote below)
export async function report(page, server) {
  const url = new URL(page);
  const allTime = url.searchParams.get('days') === 'all';
  const days = allTime ? 'all' : Math.min(Math.max(parseInt(url.searchParams.get('days') || '7', 10) || 7, 1), 365);
  const since = allTime ? 0 : Date.now() - days * 86400000;
  const siteKey = SITES[url.searchParams.get('site')] ? url.searchParams.get('site') : 'fb';
  const SITE = SITES[siteKey];
  const mateLabels = siteKey === 'uamax' ? UAMAX_MATE : {};
  const requestedAudit = url.searchParams.get('mate_audit');
  const mateAudit = siteKey === 'uamax' && Object.hasOwn(MATE_AUDIT, requestedAudit) ? requestedAudit : 'all';
  const auditVisitors = new Set();
  // what does not depend on the events is asked for at the same time
  const soon = (promise) => { promise.catch(() => {}); return promise; };
  const cfSoon = siteKey === 'fb' ? soon(cfVisitors(server, since, url.searchParams.get('owner') === '1')) : null;
  if (url.searchParams.get('owner') !== '1') soon(ownerPairs(server));
  const totalsSoon = allTime ? soon(read(server, 'totals', siteKey)) : [];
  const returnsSoon = soon(read(server, 'returns'));
  const landingsSoon = soon(read(server, 'landings', siteKey, since - 180000));
  const pinsSoon = soon(getVisitPins(server));
  const archiveSoon = soon(read(server, 'archive', siteKey, 'referrer', since));
  const events = await loadEvents(server, Math.min(since, Date.now() - 31 * 86400000)); // of every site: a repeat may come from the neighbour
  const results = events.filter((r) => r.ts >= since && siteOf(r.path) === siteKey)
    .map((r) => (siteKey === 'fb' ? r : { ...r, path: r.path.slice(siteKey.length + 1) }));

  const landings = await landingsSoon;
  const landingsById = new Map(landings.map((source) => [source.id, source]));
  const linkedLandings = new Set();
  const sourceDetails = (source, label = '') => [
    source?.referrer_url || source?.ref || label, source?.source_tag, source?.campaign, source?.placement,
  ].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(' · ');

  // build sessions (file downloads from functions/download are not page visits: listed separately)
  const S = new Map();
  for (const r of results) {
    if (r.ev === 'dl') continue;
    let s = S.get(r.sid);
    if (!s) {
      s = { sid: r.sid, t0: r.ts, t1: r.ts, os: r.os, br: r.br, dev: r.dev, country: r.country, ref: '', lang: r.lang,
            bot: r.bot, input: '', pages: new Set(), trail: [], acts: 0, sees: new Set(), time: 0, scroll: 0, buy: 0, play: 0, views: [], at: '', evs: new Set(), postSeconds: new Set() };
      S.set(r.sid, s);
    }
    s.t1 = r.ts;
    if (r.bot === 1) s.bot = 1; // 27.12: a robot may pose as Windows or a phone at first and name itself (HeadlessChrome) only in a later event
    if (r.ts < s.t0 + 60000) s.postSeconds.add(Math.floor(r.ts / 1000));
    s.pages.add(r.path);
    // one entry per page load; 'leave' values are cumulative within a page load, so keep the largest
    if (r.ev === 'pv' || !s.views.length) s.views.push({ t0: r.ts, t1: r.ts, leave: 0, span: 0,
      path: r.ev === 'pv' ? r.path : '', sections: new Set(), firstSeen: 0, scrollAt: 0 });
    const v = s.views[s.views.length - 1];
    if (r.ts - v.t1 <= GAP_MS) v.span += r.ts - v.t1; // a tab left open for hours: the long silence is not reading time (5 Dec)
    v.t1 = r.ts;
    if (r.ev === 'pv') {
      let source = null;
      if (r.val) {
        try { source = JSON.parse(r.val); } catch {}
      }
      const landing = validEntryId(source?.id) ? landingsById.get(source.id) : null;
      if (landing && landing.path === pagePath(r.path) && Math.abs(landing.t - r.ts) <= 180000) {
        linkedLandings.add(landing.id);
        source = landing;
      }
      if (!s.ref) s.ref = source?.ref || r.ref || '';
      if (!s.source && s.ref && source?.ref === s.ref) s.source = source;
      s.trail.push('open ' + r.path);
      continue;
    }
    if (r.ev === 'see') {
      s.sees.add(r.val);
      if (r.path === v.path) { v.sections.add(r.val); v.firstSeen ||= r.ts; }
      continue;
    }
    if (r.ev === 'hi') { if (!s.input) s.input = r.val || 'yes'; continue; } // mouse / touch / keys / wheel: a person (from 03.12)
    if (r.ev === 'leave') {
      const m = /^(\d+)s\/(\d+)%(?:\/([a-z]+))?$/.exec(r.val || '');
      if (m) {
        v.leave = Math.max(v.leave, +m[1]);
        s.scroll = Math.min(100, Math.max(s.scroll, +m[2]));
        if (+m[2] > 0 && r.path === v.path) v.scrollAt = r.ts;
        if (m[3]) s.at = m[3];
      }
      continue;
    }
    if (Object.hasOwn(mateLabels, r.ev)) {
      s.trail.push(mateDescription(r.ev, r.val));
      if (mateAudit !== 'all' && mateMatches(mateAudit, r.ev, mateGroup(r.ev, r.val))) auditVisitors.add(r.sid);
      if (r.ev === 'mate_view') continue; // a passive view is not a click
    } else {
      const action = r.ev === 'faq' ? 'faq: ' + faqName(r.ts, r.val) : (r.val ? r.ev + ':' + r.val : r.ev);
      s.trail.push(r.ref ? action + ' [link: ' + r.ref + ']' : action);
    }
    s.acts++;
    s.evs.add(r.ev);
    if (r.ev === 'buy') s.buy++;
    if (r.ev === 'play') s.play++;
  }
  // active time: measured value per page load; when the browser sent none (tab killed), the span of its events without
  // gaps over 30 min; one page load counts at most 1 hour (a forgotten tab on screen keeps its 'leave' growing) (5 Dec)
  for (const s of S.values()) s.time = s.views.reduce((a, v) => a + Math.min(VIEW_CAP_S, v.leave || Math.round(v.span / 1000)), 0);
  const sessions = [...S.values()];
  for (const s of sessions) {
    if (ROBOT_VISITS.has(s.sid)) s.bot = 1;
    const realPage = [...s.pages].some((path) => SITE.real.test(path));
    const weakAgent = s.bot === 2;
    const linkNet = s.bot === 3; // Microsoft / Meta network (e.js, 21.12): a one-page visit of a few seconds without clicks is a link check, also when the mouse moved: Microsoft's checker moves it (29.12)
    s.bot = s.bot === 1 || isRequestSweep([...s.pages]) || (linkNet && s.pages.size <= 1 && !s.acts && (!s.input || s.input === 'mouse') && (s.time <= 15 || (SOCIAL.test(s.ref || '') && !s.scroll)));
    s.robot = ROBOT_VISITS.has(s.sid) || (linkNet && s.bot); // proven, not only suspected
    s.nonPage = !realPage && !s.input && !s.acts && !s.ref;
    s.uncertain = !realPage || (!s.input && (weakAgent || (!s.acts &&
      (s.time < 4 || (s.time <= 6 && s.sees.size >= 5)))));
  }
  // the owner tests the site from Ukraine, so those visits are left out of the report (rows stay stored; &owner=1 shows them)
  const showOwner = url.searchParams.get('owner') === '1';
  const owner = sessions.filter((s) => !s.bot && !showOwner && (SITE.ownerCountries.includes(s.country) || (siteKey === 'fb' && FRIEND_VISITS.includes(s.t0))));
  const human = sessions.filter((s) => !s.bot && !s.nonPage && !owner.includes(s));
  const keep = new Set(human.map((s) => s.sid));
  const engaged = human.filter((s) => s.acts > 0 || s.sees.size >= 2 || s.time >= 15), engagedSet = new Set(engaged);
  // every number of the page; the lists of visits are not in it
  let count = {
    sessions: sessions.length, human: human.length, engaged: engaged.length, engagedSeconds: engaged.reduce((a, s) => a + s.time, 0),
    bots: sessions.filter((s) => s.bot).length, owner: owner.length, buy: human.filter((s) => s.buy).length, play: human.filter((s) => s.play).length,
    input: human.filter((s) => s.input).length, demoClicks: human.filter((s) => s.trail.some((x) => /^demo_dl|^nav:\/download\//.test(x))).length,
    visitsWith: {}, perDay: {}, guides: {}, country: {}, lang: {}, ref: {}, os: {}, br: {}, dev: {},
    ev: {}, faq: {}, langSw: {}, out: {}, seen: {}, buyFrom: {}, checks: {}, clips: {}, demoFrom: {}, cards: {}, contacts: {}, community: {},
    pressLinks: {}, actions: {}, pagesOpened: {}, keyVals: {}, leftAt: {}, playback: {}, mate: {},
  };
  const { guides: guideStat, perDay } = count;
  for (const s of human) {
    const isEngaged = +engagedSet.has(s);
    for (const name of s.evs) inc(count.visitsWith, name);
    for (const key of ['country', 'lang', 'ref', 'os', 'br', 'dev']) {
      const n = (count[key][s[key] || '—'] ||= [0, 0]);
      n[0]++; n[1] += isEngaged;
    }
  }
  // help pages (/help/…, /de/hilfe/…): per page — visits, where the visitors came from, what they did next in that visit
  for (const s of human) for (const p of s.pages) {
    if (!/^\/([a-z]{2}(-[a-z]{2})?\/)?(help|hilfe|aide|ayuda|guida|ajuda|pomoc|yardim)\//.test(p)) continue;
    const g = (guideStat[p] ||= { n: 0, refs: {}, demo: 0, check: 0, video: 0, buy: 0 });
    g.n++; inc(g.refs, s.ref || 'direct');
    if (s.evs.has('demo_dl')) g.demo++; if (s.evs.has('to_check')) g.check++; if (s.evs.has('guide_video') || s.evs.has('play')) g.video++; if (s.buy) g.buy++;
  }
  for (const s of human) {
    const d = kyiv(s.t0).slice(0, 10);
    perDay[d] = perDay[d] || [0, 0, 0];
    perDay[d][0]++;
    if (engagedSet.has(s)) perDay[d][1]++;
    if (siteKey === 'fb' ? s.buy : s.evs.has(SITE.key)) perDay[d][2]++;
  }
  // demo file downloads (counted from 26.11, also from direct links such as e-mails); the owner's are left out like his visits
  // link scanners (mail/messenger previews, antivirus URL checks) fetch the file several times within seconds with
  // different browser strings, or come from cloud networks: such downloads are left out
  const dlAll = results.filter((r) => r.ev === 'dl');
  // UA MAX (25 Dec, game localizer): a request that came from a click on the site is a person, even through a VPN or many at once
  const fromSite = (r) => siteKey !== 'fb' && r.ref === new URL(SITE.url).host;
  const burst = new Set();
  for (let i = 0, j = 0; i < dlAll.length; i = j) {
    for (j = i + 1; j < dlAll.length && dlAll[j].ts - dlAll[j - 1].ts < 60000; j++);
    if (j - i >= 3) for (let k = i; k < j; k++) if (!fromSite(dlAll[k])) burst.add(dlAll[k]);
  }
  // security vendors' sandboxes (antivirus / mail gateways), Linux and phones/tablets (the demo installs only into
  // Cubase/Nuendo on Windows; on phones the site's demo buttons do not download) are scanners too
  const dlScanner = (r) => r.bot || burst.has(r) || CLOUD.test(r.val || '') || (VPN.test(r.val || '') && !fromSite(r)) || SECURITY.test(r.val || '') || LINK_NET.test(r.val || '')
    || (siteKey === 'fb' && (r.os === 'Linux' || r.os === 'iOS' || r.os === 'Android' || r.dev !== 'desktop'));
  const downloads = dlAll.filter((r) => !dlScanner(r) && (showOwner || !SITE.ownerCountries.includes(r.country)));
  const dlBots = dlAll.filter(dlScanner).length;
  // 21.12 (owner): a visit whose demo click really downloaded the file shows the word "demo" in colour; 27.12 (owner): UA MAX — the game exe too
  const gotEv = siteKey === 'fb' ? 'demo_dl' : 'download', gotWord = siteKey === 'fb' ? 'demo' : 'game exe';
  for (const r of downloads) {
    const s = sessions.find((x) => x.evs.has(gotEv) && x.country === r.country && x.os === r.os && x.br === r.br && r.ts >= x.t0 - 5000 && r.ts <= x.t1 + 600000);
    if (s) s.demoGot = true;
  }
  // 22.12 (owner): the site's main action (FrameBridge: buy, UA MAX: opening a release in Telegram, studio: contact) in colour too
  const keyEv = siteKey === 'fb' ? 'buy' : SITE.key;
  const keyRe = new RegExp('^' + keyEv + '(?=:|$| )');
  const trailText = (s) => s.trail.map((x) => (s.demoGot && x.startsWith(gotEv) ? x.replace(gotEv, '\u27e6demo\u27e7')
    : keyRe.test(x) ? x.replace(keyRe, '\u27e6key:' + keyEv + '\u27e7') : x)).join(' → ');
  const { ev, faq, langSw, out, seen, buyFrom, checks, clips, demoFrom, cards, contacts, community, pressLinks, actions, pagesOpened, keyVals } = count;
  let communitySubmissions = 0;
  const mateStats = new Map();
  const playback = new Map();
  for (const r of results) {
    if (!keep.has(r.sid)) continue;
    if (r.ev === 'watch_start' || r.ev === 'watch_time') {
      const timed = r.ev === 'watch_time' ? /^(\d{1,5})\|(.+)$/.exec(r.val || '') : null;
      const label = r.ev === 'watch_start' ? r.val : timed?.[2];
      if (label) {
        if (!playback.has(label)) playback.set(label, { title: label, starts: 0, seconds: 0, visits: new Set() });
        const tracked = playback.get(label);
        if (timed) tracked.seconds += Number(timed[1]);
        else tracked.starts++;
        tracked.visits.add(r.sid);
      }
    }
    if (r.ev === 'demo_dl') inc(demoFrom, r.val);
    else if (r.ev === 'demo_phone') inc(demoFrom, 'phone (card only): ' + r.val);
    else if (r.ev === 'nav' && /^\/download\//.test(r.val)) inc(demoFrom, 'button (before 26 Nov, place not recorded)');
    else if (r.ev === 'card') inc(cards, r.val);
    if (r.ev === 'faq') inc(faq, faqName(r.ts, r.val));
    else if (r.ev === 'lang') inc(langSw, r.val);
    else if (r.ev === 'out') inc(out, r.val);
    else if (r.ev === 'buy') inc(buyFrom, r.val);
    else if (r.ev === 'check') inc(checks, r.val);
    else if (r.ev === 'clip' || r.ev === 'zoom') inc(clips, r.ev + ': ' + r.val);
    else if (r.ev === 'contact') inc(contacts, r.val);
    else if (r.ev === 'press' || r.ev === 'social') inc(pressLinks, r.ev + ': ' + r.val);
    else if (r.ev === 'community_open') inc(community, 'form opened');
    else if (r.ev === 'community_submit' || r.ev === 'community_error') {
      inc(community, r.ev + ': ' + r.val);
      if (r.ev === 'community_submit') communitySubmissions++;
    }
    if (Object.hasOwn(mateLabels, r.ev)) {
      const action = mateDescription(r.ev, r.val);
      if (!mateStats.has(action)) mateStats.set(action, { count: 0, visits: new Set(), group: mateGroup(r.ev, r.val), ev: r.ev });
      const entry = mateStats.get(action);
      entry.count++;
      entry.visits.add(r.sid);
      if (r.ev === 'mate_view') continue;
    }
    if (r.ev === 'hi') continue; // real-input marker: shown as its own tile, not as an action
    if (r.ev !== 'see' && r.ev !== 'leave' && r.ev !== 'pv') inc(ev, r.ev);
    if (r.ev === 'pv') inc(pagesOpened, r.path);
    else if (r.ev !== 'see' && r.ev !== 'leave') inc(actions, r.val ? r.ev + ': ' + r.val : r.ev);
    if (siteKey !== 'fb' && r.ev === SITE.key) inc(keyVals, r.val || '—');
  }
  for (const [action, m] of mateStats) ((count.mate[m.ev] ||= {})[m.group] ||= {})[action] = [m.count, m.visits.size];
  for (const [title, v] of playback) count.playback[title] = [v.starts, v.seconds, v.visits.size];
  for (const s of human) for (const id of s.sees) inc(seen, id);
  for (const s of human) if (s.at) inc(count.leftAt, s.at);

  const recentSoon = siteKey === 'fb' ? null : soon(recoverPagesVisits(server, SITE, since, sessions, showOwner));
  const marks = new Map();
  let pins = [], markError = '', pinClients = [];
  const marksSoon = (async () => { try {
    pins = await pinsSoon;
    const byId = new Map(pins.map((p) => [p.sid, p]));
    for (const s of human) if (byId.has(s.sid)) marks.set(s, byId.get(s.sid));
    const byStart = new Map(pins.map((p) => [p.start_ts, p])), returnOf = new Map((await returnsSoon).map((v) => [v.id, v]));
    for (const s of human) { const back = returnOf.get(s.sid), pin = byStart.get(back?.start_ts); if (pin && !marks.has(s)) marks.set(s, returnMark(pin, back.same)); }
    if (pins.length) pinClients = await markReturns(server, pins, human, marks);
  } catch (e) { markError = String((e && e.message) || e); } })();
  let again = new Map(), againError = '';
  const againSoon = (async () => { if (human.length) {
    try { again = await repeatVisits(server, siteKey, [...new Set(human.map((s) => s.country).filter(Boolean))], events); }
    catch (e) { againError = String((e && e.message) || e); }
  } })();
  const confirmedDemos = new Set();
  let cf = null, cfError = '';
  if (cfSoon) {
    try { cf = await cfSoon; } catch (e) { cfError = String((e && e.message) || e); }
    if (cf && !showOwner) cf.visits = cf.visits.filter((v) => !(v.country === FRIEND_COUNTRY && FRIEND_VISITS.some((t) => v.t >= t - 600000 && v.t <= t + 7200000)));
    // Cloudflare's free plan gives no referrer: for a visit the counter also saw, take "from" of the counter visit
    // of the same country that started closest in time (within 5 minutes)
    if (cf) for (const v of cf.visits) {
      if (!v.counter) continue;
      let best = null;
      for (const s of sessions) if (s.country === v.country && Math.abs(s.t0 - v.t) < 300000 && (!best || Math.abs(s.t0 - v.t) < Math.abs(best.t0 - v.t))) best = s;
      if (v.browserActivity) {
        const candidates = human.filter((s) => s.country === v.country && s.time < 15 && hasConfirmedDemo(s, v.browserActivity));
        if (candidates.length === 1) {
          best = candidates[0];
          confirmedDemos.add(best);
        }
      }
      v.from = best ? best.ref || 'direct' : '';
      Object.defineProperty(v, 'match', { value: best, enumerable: false }); // the same visit in this counter (not in JSON)
    }
    // 28.12: a link check left out above does not come back here as a visit from a server
    if (cf) cf.visits = cf.visits.filter((v) => !(v.match?.robot && Math.abs(v.match.t0 - v.t) < 60000 && (CLOUD.test(v.net || '') || LINK_NET.test(v.net || ''))));
  }

  // 06.12 (owner): readers without the counter are kept for good in D1 (cf_readers) — Cloudflare forgets visits after 31 days,
  // this report runs at least weekly (owner's views + the Monday export), so every reader is stored while Cloudflare still has it.
  // No IP: the key is start time + country + network. The owner's view with &owner=1 is never stored.
  let readers = cf ? cf.visits.filter((v) => v.reader) : [];
  if (siteKey === 'fb') {
    try {
      if (readers.length && !showOwner) await server({ write: 'reader', rows: readers.map((v) => [`${v.t}|${v.country}|${v.net}`, v.t, v.country || '', v.net || '', v.sys || '', v.time || '',
        JSON.stringify(v.pages || []), JSON.stringify(v.steps || [])]) });
      const kept = await read(server, 'readers', since);
      const now = new Set(readers.map((v) => `${v.t}|${v.country}|${v.net}`));
      const pinOf = new Map((await pinsSoon).map((p) => [p.start_ts, p])), returnOf = new Map((await returnsSoon).map((v) => [v.id, v]));
      const older = kept.filter((r) => !now.has(r.id) && !cf?.ownerVisits?.has(r.id) && r.country !== 'UA').map((r) => ({ t: r.t, country: r.country, net: r.net, sys: r.sys, time: r.time,
        pages: JSON.parse(r.pages || '[]'), steps: JSON.parse(r.steps || '[]'), k: 'human', reader: true, stored: true }));
      for (const v of older) { const back = returnOf.get(`${v.t}|${v.country}|${v.net}`), pin = pinOf.get(back?.start_ts); if (pin) Object.defineProperty(v, 'pinMark', { value: returnMark(pin, back.same) }); }
      readers = [...older, ...readers].filter((v) => !isRequestSweep(v.pages)).sort((a, b) => a.t - b.t);
    } catch (e) { cfError = (cfError ? cfError + '; ' : '') + 'stored readers: ' + String((e && e.message) || e); }
  }

  await marksSoon;
  // 21.12: visits only Cloudflare saw get the mark of their address too
  if (cf) for (const v of cf.visits) { const m = pinMarkFor(pinClients, v.client, v.t); if (m) Object.defineProperty(v, 'pinMark', { value: m }); }
  const markedReaders = readers.filter((v) => v.pinMark && !v.stored).map((v) => [`${v.t}|${v.country}|${v.net}`, v.pinMark.pin, +v.pinMark.same]);
  if (markedReaders.length && !showOwner) await server({ write: 'mark_return', rows: markedReaders }).catch(() => {});
  await againSoon;
  const recMark = (v) => (v.mark_tone ? { tone: v.mark_tone, label: v.visit_mark } : null);

  // Time separates the two people lists. A short visit also needs evidence of interaction or a confirmed mark.
  // 22.12 (owner): a visit that came from a press article, whose network Cloudflare shows as a home or mobile provider (not a
  // cloud, hosting, VPN, scanner or security network) with an ordinary browser, is a person even when it is short
  if (cf) for (const s of human) {
    if (!PRESS.test(s.ref || '')) continue;
    s.pressReader = cf.visits.some((v) => v.country === s.country && Math.abs(v.t - s.t0) <= 600000 && v.k === 'human' &&
      !CLOUD.test(v.net || '') && !VPN.test(v.net || '') && !SCANNER_NET.test(v.net || '') && !SECURITY.test(v.net || ''));
  }
  const topPeople = human.filter((s) => (!s.uncertain || s.pressReader) && s.time >= 15);
  const shortPeople = human.filter((s) => {
    if (s.pressReader && s.time < 15) return true;
    if (s.time >= 15) return false;
    const mark = marks.get(s);
    return s.input || confirmedDemos.has(s) || (mark && !mark.returning && (mark.confirmed_human || engaged.includes(s))) ||
      (!s.uncertain && [...s.evs].some((ev) => SHORT_VISIT_ACTIONS.has(ev)));
  });
  const shortSet = new Set(shortPeople);
  const sure = new Set([...topPeople, ...shortPeople]);
  // only for people the report is sure of: at least one of the person's visits is in the upper lists
  const sureIds = new Set([...sure].map((s) => s.sid));
  const againText = (s) => {
    const p = s && again.get(s.sid);
    if (!p || !p.sids.some((sid) => sureIds.has(sid))) return '';
    const when = (t) => kyiv(t).slice(5);
    const shown = p.times.slice(-6).map(when).join(', ');
    return '\u27e6again:' + ['№' + p.number, p.times.length > 1 ? `×${p.times.length} · заходы: ${p.times.length > 6 ? '…, ' : ''}${shown}` : '',
      ...Object.entries(p.other).map(([site, t]) => `${AGAIN_SITES[site]}: ${when(t)}`)].filter(Boolean).join(' · ') + '\u27e7 ';
  };
  const visitGroup = (s) => shortSet.has(s) ? 'short' : sure.has(s) ? 'top' : 'bottom';
  const unsure = human.filter((s) => !sure.has(s));
  const cfRest = cf ? cf.visits.filter((v) => !v.reader && !sure.has(v.match)) : [];
  const shownByCf = new Set(cfRest.map((v) => v.match).filter(Boolean));
  const matchesAudit = (s) => mateAudit === 'all' || auditVisitors.has(s.sid);
  const archiveRows = await archiveSoon;
  const recoveredById = new Map(archiveRows.filter((r) => r.kind === 'visit' || r.kind === 'pages_visit' || (showOwner && r.kind === 'owner_visit'))
    .map((r) => [r.id, JSON.parse(r.payload)]));
  if (siteKey !== 'fb') {
    try {
      const recent = await recentSoon;
      for (const visit of recent) { const m = pinMarkFor(pinClients, visit.client, visit.t); if (m) { visit.visit_mark = m.label; visit.mark_tone = m.tone; } }
      const additions = [];
      for (const visit of recent) {
        if (!showOwner && !recoveredById.has(visit.id) && visit.t + PAGE_VISIT_WINDOW < Date.now()) additions.push(visit);
        recoveredById.set(visit.id, visit);
      }
      if (additions.length) await server({ write: 'pages_visit', rows: [[siteKey, JSON.stringify(additions)]] });
    } catch (e) { cfError = String((e && e.message) || e); }
  }
  const recovered = [...recoveredById.values()]
    .filter((v) => v.interval > 0 && !isRequestSweep(v.pages) && (showOwner || !SITE.ownerCountries.includes(v.country)))
    .sort((a, b) => b.t - a.t);
  // 18.12 (owner): on a site whose owner traffic is left out by country (the studio), a visit only Cloudflare saw counts as a
  // person on the evidence a FrameBridge reader without the counter needs: a normal browser, a home or mobile network
  // (not cloud, hosting, VPN, scanner or security), only the site's own pages, and a page opened 15 s+ after the first.
  // Everything else stays unsure. UA MAX counts the owner's own country, so there such a visit cannot be told from the
  // owner's own and stays unsure. FrameBridge has its own Cloudflare readers (cfVisitors above), so it is left as it was.
  const homeNetwork = (n) => !(CLOUD.test(n) || VPN.test(n) || SCANNER_NET.test(n) || SECURITY.test(n));
  const recoveredPerson = (v) => siteKey !== 'fb' && SITE.ownerCountries.length > 0 && v.interval >= 15 && v.ua_ok !== false &&
    v.pages.length > 0 && v.pages.every((p) => SITE.real.test(p)) && homeNetwork(v.network || '');
  const recoveredPeople = recovered.filter(recoveredPerson);
  const recoveredRest = recovered.filter((v) => !recoveredPerson(v));
  Object.assign(count, { top: topPeople.length, short: shortPeople.length, unsure: unsure.length, cfPeople: recoveredPeople.length, cfUnsure: recoveredRest.length,
    downloads: downloads.length, dlBots, communitySubmissions });
  if (url.searchParams.get('format') === 'totals') return Response.json(await withOlderMonths());
  async function withOlderMonths() { return (await totalsSoon).reduce((sum, { payload }) => addUp(JSON.parse(payload), sum), count); }
  count = await withOlderMonths();
  const by = (key) => Object.entries(count[key]).sort((a, b) => b[1][0] - a[1][0]).map(([name, n]) => [name, ...n]);
  const guideRows = Object.entries(count.guides).sort((a, b) => b[1].n - a[1].n)
    .map(([p, g]) => [p, g.n, sorted(g.refs).map(([k, n]) => `${k} ${n}`).join(', '), `${g.demo} · ${g.check} · ${g.video} · ${g.buy}`]);

  const mateRows = Object.entries(count.mate).flatMap(([name, groups]) => Object.entries(groups).flatMap(([group, list]) =>
    (mateMatches(mateAudit, name, group) ? Object.entries(list).map(([action, n]) => [action, ...n]) : []))).sort(([a], [b]) => a.localeCompare(b));
  const videoRows = Object.entries(count.playback).map(([title, [starts, seconds, visits]]) => ({ title, starts, seconds, visits }))
    .sort((a, b) => b.seconds - a.seconds || b.starts - a.starts || a.title.localeCompare(b.title));
  const avgTime = count.engaged ? Math.round(count.engagedSeconds / count.engaged) : 0;
  const visitsWith = (name) => count.visitsWith[name] || 0;
  const summary = {
    days, sessions_all: count.sessions, sessions_real_browser: count.human, sessions_engaged: count.engaged,
    sessions_flagged_bot: count.bots, sessions_owner_excluded: count.owner, buy_click_sessions: count.buy,
    video_play_sessions: count.play, avg_active_seconds_engaged: avgTime,
    demo_downloads: count.downloads, demo_download_bots: count.dlBots, community_submissions: count.communitySubmissions,
    demo_click_sessions: count.demoClicks, readers_without_counter: readers.length,
    people_surely: count.top + count.short + readers.length + count.cfPeople, people_surely_short: count.short,
    visits_unsure: count.unsure + count.cfUnsure + cfRest.filter((v) => !v.match || !unsure.includes(v.match)).length,
    people_seen_only_by_cloudflare: count.cfPeople, counter_people: count.top + count.short, counter_unsure: count.unsure,
  };
  const eligibleLandings = landings.filter((row) => row.t >= since && (showOwner || !SITE.ownerCountries.includes(row.country)));
  const landingsByPlace = new Map();
  for (const row of eligibleLandings) {
    if (linkedLandings.has(row.id)) continue;
    const key = [row.country, row.path, row.os, row.br].join('|');
    if (!landingsByPlace.has(key)) landingsByPlace.set(key, []);
    landingsByPlace.get(key).push(row);
  }
  for (const visit of [...recovered, ...(cf?.visits || [])]) {
    if (visit.match || !visit.pages.length) continue;
    const [os, br] = (visit.system || visit.sys || '').split(' / ');
    const key = [visit.country, pagePath(visit.pages[0]), os, br].join('|');
    const candidates = (landingsByPlace.get(key) || []).filter((row) =>
      !linkedLandings.has(row.id) && Math.abs(row.t - visit.t) <= 5000);
    if (candidates.length === 1) {
      visit.source = candidates[0];
      visit.from = candidates[0].ref;
      linkedLandings.add(candidates[0].id);
    }
  }
  const serverSources = eligibleLandings.filter((row) => !linkedLandings.has(row.id));
  // The original referral snapshot was aggregated without a country breakdown.
  const archivedReferrers = archiveRows.filter((r) => r.kind === 'referrer' && (showOwner || !SITE.ownerCountries.length))
    .map((r) => JSON.parse(r.payload))
    .sort((a, b) => b.visits - a.visits || b.pageviews - a.pageviews);
  const foldVisitActions = siteKey === 'fb' || siteKey === 'uamax';
  const markText = (s) => !foldVisitActions && marks.has(s) ? ' [' + marks.get(s).label + ']' : '';
  const bottomRows = [
    ...cfRest.map((v) => [v.t, [kyiv(v.t).slice(5), v.k === 'vpn' ? 'VPN/server?' : 'Cloudflare: browser',
      v.country, v.net, v.sys, v.time, againText(v.match) + (v.pages.length ? v.pages.join(' → ') : '—'),
      (v.counter ? (v.match ? (v.match.bot ? 'yes · the counter judged it a bot' : 'yes · unconfirmed · from ' + (v.match.ref || 'direct')) : 'yes') : v.from ? 'no · from ' + sourceDetails(v.source, v.from) : 'no') + markText(v.match),
    ], marks.get(v.match) || v.pinMark]),
    ...(mateAudit === 'all' ? recoveredRest.map((v) => [v.t, [kyiv(v.t).slice(5),
      VPN.test(v.network) ? 'Cloudflare: VPN/server?' : 'Cloudflare: no counter match',
      v.country, v.network || '\u2014', v.system, v.interval + ' s between requests', v.pages.join(' \u2192 '),
      v.from ? 'no · from ' + sourceDetails(v.source, v.from) : 'no',
    ], recMark(v)]) : []),
    ...unsure.filter((s) => !shownByCf.has(s) && matchesAudit(s)).map((s) => [s.t0, [kyiv(s.t0).slice(5), 'counter: unconfirmed',
      s.country || '—', '—', `${s.os} · ${s.br} · ${s.dev}`, `${s.time} s · ${s.scroll}%`,
      againText(s) + trailText(s) + (s.sees.size ? `  [saw: ${[...s.sees].join(', ')}]` : '') + markText(s), 'yes · from ' + sourceDetails(s.source, s.ref || 'direct'),
    ], marks.get(s)]),
  ].sort((a, b) => b[0] - a[0]);

  if (url.searchParams.get('format') === 'json') {
    const full = url.searchParams.get('full') === '1';
    const num = new Map(human.map((s, i) => [s.sid, i + 1]));
    return Response.json({
      ...(full ? {
        visits: human.map((s) => ({
          visit: num.get(s.sid), start: new Date(s.t0).toISOString(), end: new Date(s.t1).toISOString(), country: s.country,
          os: s.os, br: s.br, dev: s.dev, lang: s.lang, ref: s.ref, pages: [...s.pages], active_s: s.time, scroll: s.scroll,
          referrer_url: s.source?.referrer_url || '', source_tag: s.source?.source_tag || '', campaign: s.source?.campaign || '', placement: s.source?.placement || '',
          actions: s.acts, buy: s.buy, play: s.play, sections: [...s.sees], left_at: s.at, trail: s.trail,
          ...(marks.has(s) ? { visit_mark: marks.get(s).label } : {}),
          list: sure.has(s) ? 'top' : 'bottom', visit_group: visitGroup(s), real_input: s.input || '', // list is used by the export
        })),
        event_log: results.filter((r) => num.has(r.sid)).map((r) => ({
          visit: num.get(r.sid), time: new Date(r.ts).toISOString(), path: r.path, ev: r.ev, val: r.ev === 'pv' ? r.ref : r.val, target: r.ev === 'pv' || r.ev === 'dl' ? '' : r.ref,
        })),
      } : {}),
      cf_visitors: cf ? cf.visits.map((v) => ({ ...v, start: new Date(v.t).toISOString(),
        list: v.reader ? 'top (reader without the counter)' : sure.has(v.match) ? 'top (counter)' : 'bottom',
        visit_group: v.reader ? 'top' : visitGroup(v.match),
        counter_says: v.match ? (v.match.bot ? 'bot' : sure.has(v.match) ? 'surely a person' : 'short, unconfirmed') : '' })) : null, cf_error: cfError || undefined,
      ...(markError ? { visit_marks_error: markError } : {}),
      recovered_visits: recovered.map((v) => ({ ...v, list: recoveredPerson(v) ? 'top (seen only by Cloudflare)' : 'bottom' })), archived_web_referrers: archivedReferrers, server_sources: serverSources, playback: videoRows,
      site: siteKey, summary, per_day: count.perDay, pages: count.pagesOpened, actions: count.actions, os: by('os'), browser: by('br'), device: by('dev'), country: by('country'),
      language: by('lang'), referrer: by('ref'), events: count.ev, buy_from: count.buyFrom, faq: count.faq, lang_switch: count.langSw, outbound: count.out, sections_seen: count.seen,
      ...(siteKey === 'uamax' ? { mate: mateRows.map(([action, events, visits]) => ({ action, events, visits })) } : {}),
      left_at: count.leftAt, demo_button: count.demoFrom, hover_cards: count.cards, contacts: count.contacts, community: count.community, press_links: count.pressLinks,
      readers: readers.map((v) => ({ start: new Date(v.t).toISOString(), country: v.country, net: v.net, sys: v.sys, time: v.time, pages: v.pages, steps: v.steps })),
      guides: guideRows.map(([page, n, from, next]) => ({ page, visits: n, from, demo_check_video_buy: next })),
      demo_downloads: downloads.map((r) => ({ time: new Date(r.ts).toISOString(), file: r.path, country: r.country, os: r.os, br: r.br, dev: r.dev, net: r.val, ref: r.ref })),
      recent: human.slice(-200).reverse().map((s) => ({
        start: new Date(s.t0).toISOString(), country: s.country, os: s.os, br: s.br, dev: s.dev, lang: s.lang, ref: s.ref,
        active_s: s.time, scroll: s.scroll, sections: [...s.sees], left_at: s.at, trail: s.trail, visit_group: visitGroup(s),
        ...(marks.has(s) ? { visit_mark: marks.get(s).label } : {}),
      })),
    }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }

  let actionId = 0;
  // 18.12: short cells (dates, countries, numbers) never break; longer text wraps; headers wrap between words (see the CSS)
  const isShort = (cell) => { const s = String(cell ?? ''); return s.length <= 16 && !s.includes('://'); };
  const table = (title, rows, head, { rowMarks = [], previewRows = rows.length, actionsColumn = -1, wide = false, anchor = '' } = {}) => {
    const rowHtml = rows.map((row, i) => {
      const mark = rowMarks[i];
      const cells = row.map((cell, column) => {
        const html = (v) => esc(v).replace(/\u27e6demo\u27e7/g, `<span class="demo-got">${gotWord} ⬇ downloaded</span>`)
          .replace(/\u27e6key:([a-z_]+)\u27e7/g, '<span class="key-hit">$1</span>').replace(/\u27e6again:([^\u27e7]*)\u27e7/g, '<span class="again">$1</span>');
        if (column !== actionsColumn) return `<td${isShort(cell) ? ' class="nw"' : ''}>${html(cell)}</td>`;
        const id = `visit-actions-${++actionId}`;
        return `<td><div class="visit-action-controls">${mark ? `<strong>${esc(mark.label)}</strong>` : ''}<button type="button" class="visit-action-toggle" aria-controls="${id}" aria-expanded="false" hidden>Show all clicks</button></div>` +
          `<div id="${id}" class="visit-actions visit-actions-collapsed">${html(cell)}</div></td>`;
      }).join('');
      return `<tr${mark ? ' class="mark-' + esc(mark.tone) + '"' : ''}>${cells}</tr>`;
    });
    const extra = rowHtml.slice(previewRows);
    // 18.12: any table with a long cell (titles, links, trails) takes the full width of the summary grid by itself,
    // so long text never squeezes into a narrow card; every site and every future table, no per-table flag needed
    if (!wide && rows.some((row) => row.some((cell) => String(cell).length > 70))) wide = true;
    // ...and so does a table whose estimated narrowest width (short cells on one line, headers by their longest word,
    // long text about 14 characters) does not fit one summary card (min 300 px)
    if (!wide) {
      const chars = head.map((h, c) => Math.max(...String(h).split(/\s+/).map((w) => w.length),
        ...rows.map((row) => (isShort(row[c]) ? String(row[c]).length : Math.min(String(row[c] ?? '').length, 14)))));
      if (chars.reduce((sum, n) => sum + n * 6.5 + 24, 0) > 300) wide = true;
    }
    return `<div class="box${wide ? ' report-wide' : ''}"${anchor ? ` id="${anchor}"` : ''}><h2>${esc(title)}</h2><table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${
      rows.length ? rowHtml.slice(0, previewRows).join('') : `<tr><td colspan="${head.length}">—</td></tr>`}${
      extra.length ? `<tbody id="mate-audit-extra" hidden>${extra.join('')}</tbody>` : ''}</table>${
      extra.length ? `<button class="mate-audit-toggle" type="button" aria-expanded="false" aria-controls="mate-audit-extra">Show ${extra.length} more</button>` : ''}</div>`;
  };
  const visitOptions = (rows) => ({ rowMarks: rows.map((x) => x[2]), actionsColumn: foldVisitActions ? 6 : -1 });
  const peopleHead = ['Start', 'Country', 'System', 'Lang', 'From', 'Active · scroll', 'What they did'];
  const peopleRows = (visits) => visits.filter(matchesAudit).map((s) => [s.t0, [
    kyiv(s.t0).slice(5), s.country || '—', `${s.os} · ${s.br} · ${s.dev}`, s.lang, sourceDetails(s.source, s.ref || '—'),
    `${s.time} s · ${s.scroll}%`, againText(s) + trailText(s) + (s.sees.size ? `  [saw: ${[...s.sees].join(', ')}]` : '') + (s.at ? `  [left at: ${s.at}]` : '') + (confirmedDemos.has(s) ? '  [demo load confirmed by Cloudflare]' : '') + markText(s),
  ], marks.get(s)]);
  const shortRows = peopleRows(shortPeople).reverse();
  const topRows = [...peopleRows(topPeople), ...readers.map((v) => [v.t, [
    kyiv(v.t).slice(5), v.country || '—', v.sys, (v.pages.map((x) => (x.match(/^\/([a-z]{2}(-[a-z]{2})?)\//) || [])[1]).find(Boolean) || 'en'), sourceDetails(v.source, v.from || '—'),
    `${v.time} (Cloudflare)`, 'no click counter · Cloudflare saw: ' + v.steps.join(' → '),
  ], v.pinMark]), ...recoveredPeople.map((v) => [v.t, [
    kyiv(v.t).slice(5), v.country || '—', v.system, '—', sourceDetails(v.source, v.from || '—'),
    `${v.interval} s (Cloudflare)`, 'no click counter · Cloudflare saw: ' + v.pages.join(' → ') + (v.network ? ' · ' + v.network : ''),
  ], recMark(v)])].sort((a, b) => b[0] - a[0]);
  const auditLinks = siteKey === 'uamax' ? Object.entries(MATE_AUDIT).map(([filter, label]) => {
    const params = new URLSearchParams({ key: url.searchParams.get('key'), site: 'uamax', days });
    if (showOwner) params.set('owner', '1');
    if (filter !== 'all') params.set('mate_audit', filter);
    return `<a href="?${esc(params.toString())}#mate-audit"${filter === mateAudit ? ' class="on" aria-current="true"' : ''}>${esc(label)}</a>`;
  }).join('') : '';
  const pct = (n) => (count.human ? Math.round((100 * n) / count.human) + '%' : '—');

  const peopleBreakdown = `${count.top} active 15 s+${siteKey === 'fb' ? ` · ${readers.length} readers without the counter` : ''}${count.cfPeople ? ` · ${count.cfPeople} seen only by Cloudflare` : ''} · ${count.short} under 15 s`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(SITE.name)} stats</title><style>
.cards .report-wide{grid-column:1/-1}
.cards .box td{white-space:normal;overflow-wrap:anywhere}.cards .box th{white-space:normal;overflow-wrap:normal}
.box td.nw{white-space:nowrap;overflow-wrap:normal}.box{overflow-x:auto}
body{margin:0;padding:24px;background:#070c16;color:#e8eef8;font:15px/1.5 "Segoe UI",system-ui,sans-serif}
h1{margin:0 0 4px}h2{margin:28px 0 8px;font-size:18px}.muted{color:#9fb0c8}
.tiles{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px}.tile{background:#101a2e;border:1px solid #1d2a44;border-radius:12px;padding:12px 16px;min-width:150px}
.tile b{display:block;font-size:26px}table{border-collapse:collapse;background:#101a2e;border:1px solid #1d2a44;border-radius:10px;min-width:320px}
th,td{padding:6px 12px;border-bottom:1px solid #1d2a44;text-align:left;vertical-align:top}th{color:#9fb0c8;font-weight:600}
.mate-audit{grid-column:1/-1}.mate-audit .sites{flex-wrap:wrap;margin:4px 0 14px}.mate-audit .sites a{padding:5px 10px;font-size:13px}
.mate-audit-toggle,.visit-action-toggle{padding:5px 10px;border:1px solid #4d7fd1;border-radius:8px;background:#24406e;color:#fff;font:inherit;font-weight:600;cursor:pointer}.visit-action-toggle:hover{background:#2f5591;border-color:#7cc4ff}
.mate-audit-toggle{margin-top:8px}.visit-action-toggle{margin-bottom:4px}.visit-action-controls{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.visit-actions{overflow-wrap:anywhere}.visit-actions-collapsed{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;overflow:hidden}
.mark-editorial td{background:#352715;color:#ffe1a0}.mark-ireland td{background:#143329;color:#adf2d6}.mark-mediakwest td{background:#2c2144;color:#e0cbff}
.mark-emeri td{background:#1a2e4b;color:#b8dcff}
.mark-pronews td{background:#491d2b;color:#ffd2db}.mark-soundchills td{background:#2f3a12;color:#e2f59c}.mark-monitor td{background:#083f4d;color:#a5ecff}.mark-prodg td{background:#363a44;color:#e3e9f5}.mark-audiopraat td{background:#4a1746;color:#ffc4f3}
.again{display:inline-block;padding:0 9px;margin:0 4px 3px 0;border:1px solid #2ea8ff;border-radius:12px;color:#9fd6ff;font-weight:600}
.demo-got{color:#4ade80;font-weight:700}.key-hit{color:#fbbf24;font-weight:700}
.layout{display:flex;flex-direction:column;gap:8px}.col-visits,.col-summary{min-width:0}.col-visits{overflow-x:auto}@media(min-width:1500px){.layout{display:grid;grid-template-columns:minmax(560px,1fr) minmax(0,1.35fr);gap:32px;align-items:start}.col-summary{grid-column:1;grid-row:1}.col-visits{grid-column:2;grid-row:1}}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));grid-auto-flow:row dense;gap:4px 20px;align-items:start}.cards table{width:100%;min-width:0}.col-visits table{width:100%}td:first-child,td:nth-child(2){white-space:nowrap}.box{min-width:0}.trail{color:#9fb0c8;font-size:13px}a{color:#2ea8ff}.sites{display:flex;gap:8px;margin:0 0 18px}.sites a{padding:8px 16px;border-radius:999px;border:1px solid #1d2a44;background:#101a2e;color:#e8eef8;text-decoration:none;font-weight:600}.sites a.on{background:#2ea8ff;border-color:#2ea8ff;color:#05101f}
html{scroll-behavior:smooth}#people,#people-short,#unsure{scroll-margin-top:12px}
.jump{position:fixed;left:10px;bottom:16px;z-index:50}.jump summary{list-style:none;width:44px;height:44px;border-radius:50%;background:#2ea8ff;color:#05101f;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px #0009;user-select:none}.jump summary::-webkit-details-marker{display:none}
.jump-menu{position:absolute;left:0;bottom:52px;display:flex;flex-direction:column;gap:4px;padding:6px;background:#101a2e;border:1px solid #1d2a44;border-radius:12px;box-shadow:0 6px 20px #000a;white-space:nowrap}.jump-menu a{padding:8px 12px;border-radius:8px;color:#e8eef8;text-decoration:none;font-weight:600}.jump-menu a:hover{background:#1d2a44}.jump-menu b{color:#2ea8ff;margin-left:6px}</style></head><body${siteKey === 'fb' ? ' class="framebridge-report"' : ''}>
<details class="jump"><summary aria-label="Jump to the visit lists" title="Jump to the visit lists">≡</summary><div class="jump-menu"><a href="#people">People — surely<b>${topRows.length}</b></a><a href="#people-short">Short visits<b>${shortRows.length}</b></a><a href="#unsure">Unsure<b>${bottomRows.length}</b></a></div></details>
<script>document.querySelectorAll('.jump-menu a').forEach((a) => a.addEventListener('click', () => { a.closest('details').open = false; }));</script>
<nav class="sites">${Object.entries(SITES).map(([k, v]) => `<a class="${k === siteKey ? 'on' : ''}" href="${k === 'uamax' ? UAMAX_REPORT : ''}?key=${esc(url.searchParams.get('key'))}&days=${allTime ? 'all' : days}${k === 'studio' ? '&site=studio' : ''}${showOwner ? '&owner=1' : ''}">${esc(v.name)}</a>`).join('')}</nav>
<h1>${esc(SITE.name)} — visit statistics</h1>${SITE.url ? ` <div class="muted"><a href="${SITE.url}" target="_blank" rel="noopener">${SITE.url}</a>${siteKey === 'uamax' ? " · Ukrainian visits are counted here; the owner's own devices: open the site once with ?fb-notrack=1" : ''}</div>` : ''}
<div class="muted">${allTime ? 'All time' : `Last ${days} day(s)`} · counted only from real browsers that ran the page script ·
<a href="?key=${esc(url.searchParams.get('key'))}&days=1${siteKey === 'fb' ? '' : '&site=' + siteKey}">1 day</a> · <a href="?key=${esc(url.searchParams.get('key'))}&days=7${siteKey === 'fb' ? '' : '&site=' + siteKey}">7 days</a> ·
<a href="?key=${esc(url.searchParams.get('key'))}&days=30${siteKey === 'fb' ? '' : '&site=' + siteKey}">30 days</a> · <a href="?key=${esc(url.searchParams.get('key'))}&days=all${siteKey === 'fb' ? '' : '&site=' + siteKey}">all</a></div>
<div class="tiles">
<div class="tile"><b>${summary.people_surely}</b>people — surely<br><span class="muted">${peopleBreakdown}</span></div>
${siteKey === 'fb' ? `<div class="tile"><b>${summary.visits_unsure}</b>unsure visits<br><span class="muted">person or bot: the list at the bottom</span></div>
<div class="tile"><b>${summary.buy_click_sessions}</b>visits clicked Buy</div>
<div class="tile"><b>${summary.demo_click_sessions}</b>pressed "Download demo"<br><span class="muted">the button on the site</span></div>
<div class="tile"><b>${count.downloads}</b>demo actually downloaded<br><span class="muted">from the site or a direct link (e-mail)</span></div>
<div class="tile"><b>${summary.video_play_sessions}</b>visits played the video</div>
<div class="tile"><b>${avgTime} s</b>avg active time (engaged)</div>
<div class="tile"><b>${count.input}</b>visits with real input<br><span class="muted">mouse, touch or keys (from 3 Dec)</span></div>
<div class="tile"><b>${readers.length}</b>readers without the counter<br><span class="muted">counter was unavailable: seen only by Cloudflare,<br>read on 15 s+ (clip, file check, next page); kept for good from 6 Dec, in the list</span></div>
<div class="tile"><b>${summary.sessions_flagged_bot}</b>flagged as bots<br><span class="muted">excluded</span></div>
<div class="tile"><b>${summary.community_submissions}</b>comments<br><span class="muted">reviews and questions submitted</span></div>
` : `<div class="tile"><b>${summary.visits_unsure}</b>unsure visits<br><span class="muted">person or bot: the list at the bottom</span></div>
<div class="tile"><b>${visitsWith(SITE.key)}</b>visits: ${esc(SITE.keyName)}</div>
${siteKey === 'uamax' ? `<div class="tile"><b>${count.downloads}</b>game exe downloaded<br><span class="muted">real file requests from 25 Dec; Telegram is not included</span></div>
<div class="tile"><b>${visitsWith('support')}</b>visits clicked support<br><span class="muted">Monobank, Buy Me a Coffee, USDT</span></div>
<div class="tile"><b>${visitsWith('order')}</b>visits clicked order<br><span class="muted">Telegram @stark622</span></div>` : `<div class="tile"><b>${visitsWith('work')}</b>visits opened a work</div>
<div class="tile"><b>${visitsWith('audio')}</b>played the radio spot</div>`}
<div class="tile"><b>${avgTime} s</b>avg active time (engaged)</div>
<div class="tile"><b>${count.input}</b>visits with real input<br><span class="muted">mouse, touch or keys (from 3 Dec)</span></div>
<div class="tile"><b>${summary.sessions_flagged_bot}</b>flagged as bots<br><span class="muted">excluded</span></div>
`}
</div>
<div class="layout">
<div class="col-visits">
${table(`People — surely (newest first, Kyiv time) · 15 s+ active${siteKey === 'fb' ? ' · includes readers without the counter' : ''}${recoveredPeople.length ? ' · includes visits seen only by Cloudflare (home network, real browser, next page 15 s+ later)' : ''}`, topRows.map((x) => x[1]), peopleHead, { ...visitOptions(topRows), anchor: 'people' })}
${table('People — surely · short visits (under 15 s, Kyiv time)', shortRows.map((x) => x[1]), peopleHead, { ...visitOptions(shortRows), anchor: 'people-short' })}
${cfError ? `<p class="muted">Cloudflare error: ${esc(cfError)}</p>` : ''}
${markError ? `<p class="muted">Visit marks: ${esc(markError)}</p>` : ''}${againError ? `<p class="muted">Repeat visits: ${esc(againError)}</p>` : ''}
${table(`Unsure — a person or a bot (newest first, Kyiv time; nobody from either people list${siteKey === 'fb' ? '; Cloudflare keeps 31 days' : ''})`, bottomRows.map((x) => x[1]),
    ['Start', 'Seen by', 'Country', 'Network', 'System', 'On site', 'Pages / what they did', 'In this counter'], { ...visitOptions(bottomRows), anchor: 'unsure' })}
${cf ? `<div class="muted" style="margin-top:6px">"Cloudflare: browser" = a normal browser on a home or mobile network, nothing more is known · left out entirely: ${cf.bots} bot loads · "unknown" time = one page, reading time not recorded</div>` : ''}
</div>
<div class="col-summary">
<div class="cards">
${serverSources.length ? table('Server-recorded arrivals · no matched visit', serverSources.map((row) => [
  kyiv(row.t).slice(5), row.country || '—', row.path, sourceDetails(row),
]), ['Start (Kyiv)', 'Country', 'Landing page', 'Source']) : ''}
${table('Measured playback · time actually played (new events)', videoRows.map((v) => [v.title, v.starts, v.seconds, v.visits]), ['Title / player', 'Starts', 'Seconds played', 'Visits'])}
${allTime ? table('Archived Cloudflare Web Analytics · referral snapshot', archivedReferrers.map((v) => [
  v.from || 'unknown', v.visits, v.pageviews, kyiv(v.as_of).slice(5),
]), ['Referrer', 'Visits', 'Pageviews', 'Snapshot (Kyiv)']) : ''}
${siteKey === 'fb' ? `${table('Per day (Kyiv time)', sorted(count.perDay).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, v]) => [d, v[0], v[1], v[2]]), ['Day', 'Visits', 'Engaged', 'Clicked Buy'])}
${table(`Demo downloads (file requests, Kyiv time; from 26 Nov${count.dlBots ? `; ${count.dlBots} by bots and link scanners left out` : ''})`, downloads.slice().reverse().map((r) => [
    kyiv(r.ts).slice(5), r.country || '—', `${r.os} · ${r.br} · ${r.dev}`, r.val || '—', r.ref || 'direct']), ['Time', 'Country', 'System', 'Network', 'From'], { wide: true })}
${table('Guides — help pages (from 3 Dec): visits, where from, what next in the same visit', guideRows, ['Page', 'Visits', 'Came from', 'Demo · check · video · buy'], { wide: true })}
${table('Download demo clicked from', sorted(count.demoFrom), ['Button', 'Count'])}
${table('Hover cards opened (mouse 0.6 s+, from 26 Nov)', sorted(count.cards), ['Card', 'Count'])}
${table('Sections seen', SECTIONS.map((id) => [id, count.seen[id] || 0, pct(count.seen[id] || 0)]), ['Section', 'Visits', 'Share'])}
${table('Left the page at (section on screen, from 19 Nov)', LEFT_AT.filter((id) => count.leftAt[id]).map((id) => [id, count.leftAt[id]]), ['Section', 'Visits'])}
${table('Contact, legal and studio clicks (target:where)', sorted(count.contacts), ['Target', 'Count'])}
${table('Press and social links (KVR, Gearspace, MultiLingual, Noizefield, GitHub, YouTube)', sorted(count.pressLinks), ['Link', 'Count'])}
${table('Reviews and questions (form opened / submitted)', sorted(count.community), ['Action', 'Count'])}
${table('Clicks', sorted(count.ev), ['Action', 'Count'])}
${table('File checks (kind:result, no file names)', sorted(count.checks), ['Check', 'Count'])}
${table('Demo clips (tab / enlarge)', sorted(count.clips), ['Clip', 'Count'])}
${table('Buy clicked from', sorted(count.buyFrom), ['Button', 'Count'])}
${table('FAQ opened', sorted(count.faq), ['Question', 'Count'])}
${table('Country', by('country'), ['Country', 'Visits', 'Engaged'])}
${table('Site language', by('lang'), ['Language', 'Visits', 'Engaged'])}
${table('Came from', by('ref'), ['Referrer', 'Visits', 'Engaged'])}
${table('Operating system', by('os'), ['OS', 'Visits', 'Engaged'])}
${table('Browser', by('br'), ['Browser', 'Visits', 'Engaged'])}
${table('Device', by('dev'), ['Device', 'Visits', 'Engaged'])}
${table('Language switched to', sorted(count.langSw), ['Language', 'Count'])}
${table('Outbound links', sorted(count.out), ['Site', 'Count'])}
` : `${table('Per day (Kyiv time)', sorted(count.perDay).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, v]) => [d, v[0], v[1], v[2]]), ['Day', 'Visits', 'Engaged', SITE.keyName])}
${siteKey === 'uamax' ? table(`Game exe downloads (file requests, Kyiv time; from 25 Dec${count.dlBots ? `; ${count.dlBots} by bots and link scanners left out` : ''})`, downloads.slice().reverse().map((r) => [
    kyiv(r.ts).slice(5), r.country || '—', `${r.os} · ${r.br} · ${r.dev}`, r.val || '—', r.ref || 'direct']), ['Time', 'Country', 'System', 'Network', 'From'], { wide: true }) : ''}
${table(siteKey === 'uamax' ? 'Releases opened in Telegram' : 'Contact clicks', sorted(count.keyVals), [siteKey === 'uamax' ? 'Release' : 'Contact', 'Count'])}
${table('Pages opened', sorted(count.pagesOpened), ['Page', 'Count'])}
${table('Sections seen', SITE.sections.filter((id) => count.seen[id]).map((id) => [id, count.seen[id], pct(count.seen[id])]), ['Section', 'Visits', 'Share'])}
${table('Left the page at (section on screen)', ['top', ...SITE.sections].filter((id) => count.leftAt[id]).map((id) => [id, count.leftAt[id]]), ['Section', 'Visits'])}
${siteKey === 'uamax' ? `<div id="mate-audit" class="mate-audit">
  <nav class="sites" aria-label="Character audit">${auditLinks}</nav>
  ${table('Character and secret room', mateRows, ['Action', 'Events', 'Visits'], { previewRows: 5 })}
 </div>` : ''}
${table('All actions (event: value)', sorted(count.actions), ['Action', 'Count'])}
${table('Country', by('country'), ['Country', 'Visits', 'Engaged'])}
${table('Came from', by('ref'), ['Referrer', 'Visits', 'Engaged'])}
${table('Operating system', by('os'), ['OS', 'Visits', 'Engaged'])}
${table('Browser', by('br'), ['Browser', 'Visits', 'Engaged'])}
${table('Device', by('dev'), ['Device', 'Visits', 'Engaged'])}
${table('Site language at open', by('lang'), ['Language', 'Visits', 'Engaged'])}
`}
</div>
</div>
</div>
${foldVisitActions ? `<script>
const auditToggle = document.querySelector('.mate-audit-toggle');
if (auditToggle) {
  const extra = document.getElementById('mate-audit-extra');
  const more = auditToggle.textContent;
  auditToggle.addEventListener('click', () => {
    extra.hidden = !extra.hidden;
    auditToggle.setAttribute('aria-expanded', String(!extra.hidden));
    auditToggle.textContent = extra.hidden ? more : 'Show less';
  });
}
const visitActions = Array.from(document.querySelectorAll('.visit-action-toggle'), button => ({
  button, trail: document.getElementById(button.getAttribute('aria-controls')),
}));
function updateVisitButtons() {
  for (const { button, trail } of visitActions) {
    button.hidden = trail.classList.contains('visit-actions-collapsed') && trail.scrollHeight <= trail.clientHeight + 1;
  }
}
for (const { button, trail } of visitActions) {
  button.addEventListener('click', () => {
    const collapsed = trail.classList.toggle('visit-actions-collapsed');
    button.setAttribute('aria-expanded', String(!collapsed));
    button.textContent = collapsed ? 'Show all clicks' : 'Show less';
    updateVisitButtons();
  });
}
updateVisitButtons();
window.addEventListener('resize', updateVisitButtons);
</script>` : ''}
</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

// the door to the data: functions/api/stats.js of the same site, opened with the key of the page
export function remote(page) {
  const { origin, searchParams } = new URL(page);
  const door = origin + '/api/stats?key=' + encodeURIComponent(searchParams.get('key') || '');
  return async (question) => {
    for (let attempt = 1; ; attempt++) {
      const answer = await fetch(door, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question) }).catch((e) => e);
      if (answer.ok) return answer;
      if (attempt === 4 || (answer.status && answer.status < 500)) throw new Error(answer.status ? `HTTP ${answer.status}: ${(await answer.text()).slice(0, 200)}` : String(answer.message || answer));
      await new Promise((done) => setTimeout(done, 400 * 2 ** attempt));
    }
  };
}

// called by the empty page that /api/stats gives: builds the report in its place
export async function show() {
  const html = await (await report(location.href, remote(location.href))).text();
  const place = 'report-y ' + location.search, came = performance.getEntriesByType('navigation')[0]?.type;
  document.open();
  document.write(html);
  document.close();
  addEventListener('pagehide', () => sessionStorage.setItem(place, scrollY)); // a reload keeps the place on the page
  const y = came === 'navigate' ? null : sessionStorage.getItem(place);
  if (y !== null) scrollTo({ top: +y, behavior: 'instant' });
  else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
}
