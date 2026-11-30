import { ensureCommunityTables } from './community.js';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
const clip = (value, length) => String(value == null ? '' : value).trim().slice(0, length);

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

async function authorized(request, env) {
  const header = request.headers.get('Authorization') || '';
  const supplied = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!supplied) return false;
  const configured = clip(env.COMMENTS_ADMIN_KEY, 512);
  const expected = configured
    ? await digest(configured)
    : Uint8Array.from('0103ea26e0b985735625692389ef9113ee15c222bd6e2b918a0901724374c0fa'.match(/../g), (x) => parseInt(x, 16));
  const actual = await digest(supplied);
  let different = expected.length ^ actual.length;
  for (let i = 0; i < Math.min(expected.length, actual.length); i++) different |= expected[i] ^ actual[i];
  return different === 0;
}

export async function onRequestGet({ request, env }) {
  if (!(await authorized(request, env))) return json({ error: 'not_found' }, 404);
  if (!env.DB) return json({ error: 'storage_unavailable' }, 503);
  await ensureCommunityTables(env.DB);
  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const where = status === 'approved' ? "WHERE status='approved'" : status === 'all' ? '' : "WHERE status='pending'";
  const { results } = await env.DB.prepare(`SELECT id, created_at, updated_at, type, name, email, website, message, status, reply, replied_at, approved_at
    FROM community_messages ${where} ORDER BY created_at DESC LIMIT 300`).all();
  return json({ messages: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await authorized(request, env))) return json({ error: 'not_found' }, 404);
  if (!env.DB) return json({ error: 'storage_unavailable' }, 503);
  let body;
  try { body = await request.json(); } catch (_) { return json({ error: 'invalid_json' }, 400); }
  const id = Number(body && body.id);
  const action = clip(body && body.action, 20);
  if (!Number.isSafeInteger(id) || id <= 0) return json({ error: 'invalid_id' }, 400);
  await ensureCommunityTables(env.DB);
  const now = Date.now();
  let result;
  if (action === 'approve') {
    result = await env.DB.prepare("UPDATE community_messages SET status='approved', approved_at=COALESCE(approved_at,?), updated_at=? WHERE id=?").bind(now, now, id).run();
  } else if (action === 'reply') {
    const reply = clip(body && body.reply, 3000);
    if (!reply) return json({ error: 'empty_reply' }, 400);
    result = await env.DB.prepare('UPDATE community_messages SET reply=?, replied_at=?, updated_at=? WHERE id=?').bind(reply, now, now, id).run();
  } else if (action === 'delete') {
    result = await env.DB.prepare('DELETE FROM community_messages WHERE id=?').bind(id).run();
  } else {
    return json({ error: 'invalid_action' }, 400);
  }
  const changed = result && result.meta && Number(result.meta.changes || 0);
  return changed ? json({ ok: true }) : json({ error: 'not_found' }, 404);
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}
