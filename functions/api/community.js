import { notifyNew, notifyUnsaved } from './tg.js';

// 22.12.2026 (owner): the last good list, kept in this data centre's cache, is shown when D1 is unavailable
const COPY = 'https://framebridge.cc/__copy/community';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { ...JSON_HEADERS, ...extra },
});

const clip = (value, length) => String(value == null ? '' : value).trim().slice(0, length);

let ready = false;
export async function ensureCommunityTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS community_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('review','question')),
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved')),
    reply TEXT NOT NULL DEFAULT '',
    replied_at INTEGER,
    approved_at INTEGER,
    fingerprint TEXT NOT NULL
  )`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS community_status_time ON community_messages(status, approved_at DESC, created_at DESC)').run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS community_rate (
    fingerprint TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
  )`).run();
  ready = true;
}

function validEmail(email) {
  return !email || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160);
}

function cleanWebsite(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.href.length <= 240 ? url.href : '';
  } catch (_) {
    return '';
  }
}

async function fingerprint(request, secret) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const ua = clip(request.headers.get('User-Agent'), 240);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ip}\n${ua}`));
  return [...new Uint8Array(signed)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function limited(db, fp, now) {
  const hour = 60 * 60 * 1000;
  const row = await db.prepare('SELECT window_start, count FROM community_rate WHERE fingerprint = ?').bind(fp).first();
  if (row && now - row.window_start < hour && row.count >= 3) return true;
  if (!row || now - row.window_start >= hour) {
    await db.prepare(`INSERT INTO community_rate(fingerprint, window_start, count) VALUES(?,?,1)
      ON CONFLICT(fingerprint) DO UPDATE SET window_start=excluded.window_start, count=1`).bind(fp, now).run();
  } else {
    await db.prepare('UPDATE community_rate SET count = count + 1 WHERE fingerprint = ?').bind(fp).run();
  }
  await db.prepare('DELETE FROM community_rate WHERE window_start < ?').bind(now - 48 * hour).run();
  return false;
}

async function verifyTurnstile(token, request, env) {
  const secret = clip(env.TURNSTILE_SECRET_KEY, 256);
  if (!secret) return { configured: false, success: false };
  if (!token || token.length > 2048) return { configured: true, success: false };
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.append('remoteip', ip);
  form.append('idempotency_key', crypto.randomUUID());
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const result = await response.json();
    return { configured: true, success: response.ok && result.success === true };
  } catch (_) {
    return { configured: true, success: false };
  }
}

export async function onRequestGet({ env, waitUntil }) {
  if (!env.DB) return json({ error: 'storage_unavailable' }, 503);
  const turnstileSiteKey = clip(env.TURNSTILE_SITE_KEY, 128);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  try {
    await ensureCommunityTables(env.DB);
    const { results } = await env.DB.prepare(`SELECT id, type, name, website, message, reply, created_at, replied_at
      FROM community_messages WHERE status = 'approved' ORDER BY approved_at DESC, id DESC LIMIT 100`).all();
    const messages = results || [];
    if (cache) {
      const kept = cache.put(COPY, new Response(JSON.stringify(messages), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=2592000' } }));
      if (typeof waitUntil === 'function') waitUntil(kept.catch(() => {})); else await kept.catch(() => {});
    }
    return json({ messages, turnstileSiteKey }, 200, { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' });
  } catch (error) {
    const hit = cache ? await cache.match(COPY).catch(() => null) : null;
    const messages = hit ? await hit.json().catch(() => []) : [];
    return json({ messages, turnstileSiteKey }, 200);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'storage_unavailable' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 16384) return json({ error: 'too_large' }, 413);
  let body;
  try { body = await request.json(); } catch (_) { return json({ error: 'invalid_json' }, 400); }
  if (clip(body && body.company, 200)) return json({ ok: true, status: 'pending' }, 202);

  const type = body && (body.type === 'question' ? 'question' : body.type === 'review' ? 'review' : '');
  const name = clip(body && body.name, 80);
  const email = clip(body && body.email, 160);
  const rawWebsite = clip(body && body.website, 240);
  const website = cleanWebsite(rawWebsite);
  const message = clip(body && body.message, 3000);
  if (!type || name.length < 2 || message.length < 10 || !validEmail(email) || (rawWebsite && !website)) {
    return json({ error: 'invalid_fields' }, 400);
  }

  const rateSecret = clip(env.COMMENTS_RATE_SALT || env.COMMENTS_ADMIN_KEY, 256);
  if (!rateSecret) return json({ error: 'configuration_required' }, 503);
  const turnstile = await verifyTurnstile(clip(body && body.turnstile, 2048), request, env);
  if (!turnstile.configured) return json({ error: 'configuration_required' }, 503);
  if (!turnstile.success) return json({ error: 'antispam_failed' }, 400);

  const fp = await fingerprint(request, rateSecret);
  const now = Date.now();
  let inserted;
  try {
    await ensureCommunityTables(env.DB);
    if (await limited(env.DB, fp, now)) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '3600' });
    inserted = await env.DB.prepare(`INSERT INTO community_messages
      (created_at, updated_at, type, name, email, website, message, status, reply, fingerprint)
      VALUES(?,?,?,?,?,?,?,'pending','',?)`).bind(now, now, type, name, email, website, message, fp).run();
  } catch (error) {
    // D1 unavailable: the owner gets the whole text in Telegram, the visitor sees "sent, waiting for approval" as usual
    if (await notifyUnsaved(env, { type, name, email, website, message }).catch(() => false)) return json({ ok: true, status: 'pending' }, 202);
    throw error;
  }
  // the owner gets it in Telegram with publish / reply / delete buttons (functions/api/tg.js); never delays the visitor
  const id = inserted && inserted.meta && inserted.meta.last_row_id;
  if (id && typeof waitUntil === 'function') waitUntil(notifyNew(env, id).catch(() => {}));
  return json({ ok: true, status: 'pending' }, 202);
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
}
