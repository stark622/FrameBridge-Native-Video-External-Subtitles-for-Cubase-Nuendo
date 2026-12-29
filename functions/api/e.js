import { actionDestination, recordEvents } from '../_shared/event-delivery.js';
import { parseUA } from '../_shared/user-agent.js';
import { SOURCE_HOSTS, discardSource, pageSourceForPost, validEntryId } from '../_shared/landing-source.js';
export { parseUA, staleUA } from '../_shared/user-agent.js';

// Receives anonymous site events from /t.js and stores them in D1 (binding DB).
// Stored: time, random tab-session id, page, language, event, OS/browser/device family,
// country (from Cloudflare), referring host. Never stored: IP address, full user agent.

let ready = false;
export async function ensureTable(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS events (
    ts INTEGER, sid TEXT, path TEXT, lang TEXT, ev TEXT, val TEXT,
    os TEXT, br TEXT, dev TEXT, country TEXT, ref TEXT, bot INTEGER)`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS events_ts ON events (ts)').run();
  ready = true;
}

const clip = (v, n) => String(v == null ? '' : v).slice(0, n);

// The owner's other sites send their events here too (Cloudflare Pages, also preview deployments <hash>.<project>.pages.dev).
// Their rows are stored with the page path prefixed by the site name; framebridge.cc rows keep a plain "/path".
const OTHER_SITES = [[/^https:\/\/([a-z0-9-]+\.)?uamax\.pages\.dev$/, 'uamax'], [/^https:\/\/([a-z0-9-]+\.)?studio-uamax\.pages\.dev$/, 'studio']];
export function siteOf(origin) {
  for (const [re, name] of OTHER_SITES) if (re.test(origin)) return name;
  return '';
}
function cors(origin) {
  return siteOf(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin') || '';
  const site = siteOf(origin);
  // a browser on another site may post only from the owner's sites listed above
  if (origin && origin !== 'null' && !site && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const h = cors(origin);
  if (!env.DB) return new Response(null, { status: 204, headers: h });
  if (Number(request.headers.get('content-length') || 0) > 8192) return new Response(null, { status: 413 });
  let b;
  try { b = await request.json(); } catch (e) { return new Response(null, { status: 400 }); }
  if (validEntryId(b?.discard)) {
    await discardSource(env.DB, site || 'fb', b.discard);
    return new Response(null, { status: 204, headers: h });
  }
  const events = Array.isArray(b && b.e) ? b.e.slice(0, 20) : [];
  if (!events.length) return new Response(null, { status: 204 });

  const u = parseUA(request.headers.get('user-agent') || '');
  // 21.12 (owner): mail link checkers (Microsoft) and Meta's link previews open pages in a real browser from their own networks.
  // Stored as bot 3; the report drops such a visit when it is one page of a few seconds without clicks.
  const network = String(request.cf?.asOrganization || '');
  const country = (request.cf && request.cf.country) || '';
  const sid = clip(b.s, 16), path = site ? site + ':' + clip(b.p, 70) : clip(b.p, 80), lang = clip(b.l, 10);
  // 22.12.2026: a batch resent by the browser after a failed delivery keeps the time it was first sent (at most 3 days back)
  const t = Date.now(), at = Number(b.at);
  const now = b.retry === 1 && at > t - 3 * 86400000 && at < t ? Math.floor(at) : t;

  await ensureTable(env.DB);
  const source = pageSourceForPost(SOURCE_HOSTS[site || 'fb'], b.source);
  // 28.12: Facebook opens the same posted link from Amazon in the same second
  const linkCheck = /^(microsoft corporation|meta platforms|facebook)/i.test(network) || request.cf?.asn === 8075 /* Microsoft under other names, 29.12 */ || (/^amazon/i.test(network) && /(^|\.)(facebook|instagram)\.com$/i.test(source?.ref || ''));
  const rows = events.map((x) => {
    const ev = clip(x && x[0], 20), val = clip(x && x[1], 120);
    return [now, sid, path, lang, ev, ev === 'pv' ? (source ? JSON.stringify(source) : '') : val,
      u.os, u.br, u.dev, country, ev === 'pv' ? source?.ref || val : actionDestination(ev, x?.[2]), u.bot || (linkCheck ? 3 : 0)];
  });
  await recordEvents(env.DB, site || 'fb', b.delivery, rows);
  return new Response(null, { status: 204, headers: h });
}

export async function onRequestOptions({ request }) {
  const h = cors(request.headers.get('origin') || '');
  return new Response(null, { status: h['Access-Control-Allow-Origin'] ? 204 : 403, headers: h });
}

export async function onRequest() {
  return new Response(null, { status: 405 });
}
