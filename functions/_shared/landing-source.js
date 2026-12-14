import { parseUA } from './user-agent.js';

export const SOURCE_HOSTS = {
  fb: 'framebridge.cc',
  uamax: 'uamax.pages.dev',
  studio: 'studio-uamax.pages.dev',
};

const tagAliases = { tg: 'Telegram (link)', yt: 'YouTube (link)', tt: 'TikTok (link)', x: 'X (link)', ig: 'Instagram (link)' };

const sameHost = (a, b) => a.replace(/^www\./, '') === b.replace(/^www\./, '');
const tag = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value) ? value : '';
export const validEntryId = (id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
export const pagePath = (path) => path.replace(/\/index(?:\.html)?$/, '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';

export function publicAnalyticsUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    const query = new URLSearchParams();
    if (['kvraudio.com', 'gearspace.com'].some((name) => sameHost(url.hostname, name))) {
      for (const key of ['t', 'p']) {
        const value = url.searchParams.get(key);
        if (value && /^\d{1,15}$/.test(value)) query.set(key, value);
      }
    }
    if (url.pathname === '/' || /\/(?:index|viewtopic|showthread|article|story)\.(?:php|aspx|html?)$/i.test(url.pathname)) {
      for (const key of ['p', 't', 'article', 'topic', 'thread', 'story']) {
        const value = url.searchParams.get(key);
        if (value && /^\d{1,15}$/.test(value)) query.set(key, value);
      }
    }
    if (sameHost(url.hostname, 'youtube.com') && url.pathname === '/watch') {
      const video = url.searchParams.get('v');
      if (video && /^[\w-]{11}$/.test(video)) query.set('v', video);
    }
    return (url.origin + url.pathname + (query.size ? '?' + query : '')).slice(0, 500);
  } catch { return ''; }
}

export function sourceInfo(host, raw) {
  let referrer_url = '', ref = '';
  if (typeof raw.url === 'string' && raw.url.length <= 4096) {
    try {
      const url = new URL(raw.url);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && !sameHost(url.hostname, host)) {
        ref = url.host;
        referrer_url = publicAnalyticsUrl(raw.url);
      }
    } catch {}
  }

  const source_tag = tag(raw.source);
  const legacy = tag(raw.legacy);
  const campaign = tag(raw.campaign);
  const placement = tag(raw.placement);
  if (source_tag || legacy) ref = source_tag || (Object.hasOwn(tagAliases, legacy.toLowerCase()) ? tagAliases[legacy.toLowerCase()] : 'link: ' + legacy);
  return { ref, referrer_url, source_tag: source_tag || legacy, campaign, placement };
}

export async function serveWithSource(context, site, db) {
  const response = await context.next();
  const { request } = context;
  if (!db || request.method !== 'GET' || (response.status !== 200 && response.status !== 304)) return response;

  try {
    const url = new URL(request.url);
    const dest = request.headers.get('Sec-Fetch-Dest');
    const html = response.headers.get('content-type')?.includes('text/html') ||
      (response.status === 304 && (dest === 'document' || /\btext\/html\b/i.test(request.headers.get('Accept') || '')));
    if (url.hostname !== SOURCE_HOSTS[site] || url.searchParams.get('fb-notrack') === '1' ||
        url.pathname.startsWith('/api/') || url.pathname.startsWith('/download/') || (dest && dest !== 'document') || !html ||
        /prefetch|prerender/i.test((request.headers.get('Sec-Purpose') || '') + ' ' + (request.headers.get('Purpose') || ''))) return response;

    const source = sourceInfo(url.hostname, {
      url: request.headers.get('Referer'),
      source: url.searchParams.get('utm_source'),
      legacy: url.searchParams.get('s'),
      campaign: url.searchParams.get('utm_campaign'),
      placement: url.searchParams.get('utm_content'),
    });
    if (!source.ref) return response;
    const { os, br, dev, bot } = parseUA(request.headers.get('User-Agent') || '');
    if (bot === 1) return response;

    const id = crypto.randomUUID().replace(/-/g, '');
    const headers = new Headers(response.headers);
    headers.append('Server-Timing', 'fb-source;desc="' + id + '"');
    const enriched = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    const entry = db.prepare(
      'INSERT OR IGNORE INTO landing_sources (site,id,t,path,country,os,br,dev,ref,referrer_url,source_tag,campaign,placement) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(site, id, Date.now(), pagePath(url.pathname).slice(0, 255), request.cf?.country || '', os, br, dev,
      source.ref, source.referrer_url, source.source_tag, source.campaign, source.placement);
    context.waitUntil(Promise.resolve().then(() => entry.run()).catch(() => {}));
    return enriched;
  } catch {
    return response;
  }
}

export function pageSourceForPost(host, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = validEntryId(raw.id) ? raw.id : '';
  const info = sourceInfo(host, raw);
  return id || info.ref ? { id, ...info } : null;
}

export async function discardSource(db, site, id) {
  await db.prepare(
    `INSERT INTO landing_sources (site,id,t,excluded) VALUES (?,?,?,1)
     ON CONFLICT(site,id) DO UPDATE SET excluded=1, path='', country='', os='', br='', dev='',
       ref='', referrer_url='', source_tag='', campaign='', placement=''`
  ).bind(site, id, Date.now()).run();
}
