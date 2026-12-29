// Private statistics report: /api/stats?key=<STATS_KEY>&days=7|all   (&format=json for aggregates, &full=1 adds every visit and event)
// 29.12: this function only hands out the data. The report is built by the browser (api/report/report.js): it needs 200-300 ms of
// processor time, the free plan of Cloudflare gives 10 and began to cut it off (error 1102). Nothing heavy may come back here.
const ZONE = 'd2f096ab8dda3ff2f77cab796160b463';
const ACCOUNT = 'f705cda0eee64ced1253711135eb032c';
const UAMAX_REPORT = 'https://uamaxdub.com/api/stats';
const PAGE_ROWS = 2000;

const EVENTS = ['rowid', 'ts', 'sid', 'path', 'lang', 'ev', 'val', 'os', 'br', 'dev', 'country', 'ref', 'bot'];
const events = (filter) => `SELECT ${EVENTS} FROM events WHERE (ts, rowid) > (?, ?) AND rowid <= ? AND ${filter} ORDER BY ts, rowid`;
const LANDINGS = ['id', 't', 'path', 'country', 'os', 'br', 'dev', 'ref', 'referrer_url', 'source_tag', 'campaign', 'placement'];
const QUERIES = { // name: [columns, SQL]
  last_event: [['last_id'], 'SELECT MAX(rowid) AS last_id FROM events'],
  events_fb: [EVENTS, events("instr(path, ':') = 0")],
  events_site: [EVENTS, events('path LIKE ?')],
  landings: [LANDINGS, `SELECT ${LANDINGS} FROM landing_sources WHERE site = ? AND t >= ? AND excluded = 0 ORDER BY t DESC`],
  readers: [['id', 't', 'country', 'net', 'sys', 'time', 'pages', 'steps'], 'SELECT * FROM cf_readers WHERE t >= ? ORDER BY t'],
  archive: [['kind', 'id', 'payload'], 'SELECT kind, id, payload FROM cf_traffic_archive WHERE site = ? AND (kind = ? OR t >= ?) ORDER BY t DESC'],
  // CROSS JOIN keeps the order: the few marks first, then their events by index (events_ts, events_sid_ts).
  // In the other order SQLite scanned every event: 260 000 rows read per report, the D1 free limit is 5 000 000 a day (21.12).
  pins: [['label', 'tone', 'confirmed_human', 'start_ts', 'client', 'sid', 'country', 'os', 'br', 'dev', 'seconds'], `SELECT m.label, m.tone, m.confirmed_human, m.start_ts, c.client, a.sid, a.country, a.os, a.br, a.dev,
      group_concat(DISTINCT CAST(e.ts / 1000 AS INTEGER)) AS seconds
    FROM visit_marks m
    CROSS JOIN events a ON a.ts = m.start_ts AND a.path = m.path AND a.country = m.country AND a.ev = 'pv' AND a.sid != ''
    LEFT JOIN visit_mark_clients c ON c.start_ts = m.start_ts
    JOIN events e ON e.sid = a.sid AND e.ts >= a.ts AND e.ts < a.ts + 60000
      AND (CASE WHEN instr(e.path, ':') = 0 THEN 'fb' ELSE substr(e.path, 1, instr(e.path, ':') - 1) END) = m.site
    GROUP BY m.start_ts, a.sid`],
  repeats: [['sid', 'a', 'bot', 'country', 'os', 'br', 'dev', 'path', 'seconds'], `SELECT sid, MIN(ts) AS a, MAX(CASE WHEN bot = 1 THEN 1 ELSE 0 END) AS bot, country, os, br, dev, MIN(path) AS path,
      group_concat(DISTINCT CAST(ts / 1000 AS INTEGER)) AS seconds FROM events WHERE ts >= ? AND ev != 'dl' AND sid != '' GROUP BY sid`],
};
const WRITES = {
  mark_client: 'INSERT OR IGNORE INTO visit_mark_clients (start_ts, client) VALUES (?, ?)',
  reader: 'INSERT OR REPLACE INTO cf_readers (id, t, country, net, sys, time, pages, steps) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  pages_visit: `INSERT OR IGNORE INTO cf_traffic_archive (site, kind, id, t, payload)
    SELECT ?, 'pages_visit', json_extract(value, '$.id'), json_extract(value, '$.t'), value FROM json_each(?)`,
};

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const json = (text, status = 200) => new Response(text, { status, headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' } });

function refusal(url, env) {
  const statsKey = String(env.STATS_KEY || '').trim(); // tolerate a space or newline pasted into the secret
  if (!statsKey || (url.searchParams.get('key') || '').trim() !== statsKey) {
    // says only why (no secret / different value and its length), never the key itself
    return new Response('Not found', { status: 404, headers: { 'X-Stats-Key': statsKey ? 'mismatch, length ' + statsKey.length : 'missing' } });
  }
  return env.DB ? null : new Response('D1 binding is not configured', { status: 500 });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const no = refusal(url, env);
  if (no) return no;
  if (url.searchParams.get('site') === 'uamax') { // 27 Dec: UA MAX has its own site, database and report
    url.searchParams.delete('site');
    return new Response(null, { status: 302, headers: { Location: UAMAX_REPORT + url.search, 'Cache-Control': 'no-store' } });
  }
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>FrameBridge stats</title><style>body{margin:0;padding:24px;background:#070c16;color:#9fb0c8;font:15px/1.5 "Segoe UI",system-ui,sans-serif}</style></head>
<body><p id="state">Building the report…</p><script type="module">
import('/api/report/report.js?key=' + encodeURIComponent(new URLSearchParams(location.search).get('key'))).then((m) => m.show())
  .catch((e) => { document.getElementById('state').textContent = 'The report was not built: ' + (e.message || e) + '. Reload the page.'; });
</script></body></html>`, { headers: { ...NO_STORE, 'Content-Type': 'text/html; charset=utf-8' } });
}

export async function onRequestPost({ request, env }) {
  const no = refusal(new URL(request.url), env);
  if (no) return no;
  const ask = await request.json().catch(() => ({}));

  if (Array.isArray(ask.cf)) { // a question to Cloudflare Analytics: the token stays here, the answer goes through unread
    if (!env.CF_API_TOKEN) return json('{"error":"CF_API_TOKEN is not set"}', 400);
    if (!ask.cf.every((part) => /^[a-z]\d+:httpRequestsAdaptive(Groups)?\(/.test(part))) return json('{"error":"unknown question"}', 400);
    const [scope, tag, id] = ask.account ? ['accounts', 'accountTag', ACCOUNT] : ['zones', 'zoneTag', ZONE];
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${String(env.CF_API_TOKEN).trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: `query($id:String!){viewer{${scope}(filter:{${tag}:$id}){${ask.cf.join(' ')}}}}`, variables: { id } }),
    });
    return json(r.body, r.status);
  }

  const db = env.DB;
  if (Object.hasOwn(QUERIES, ask.q)) { // SQLite writes the JSON itself, so a page of rows costs this function almost nothing
    const [columns, sql] = QUERIES[ask.q];
    const row = await db.prepare(`SELECT json_group_array(json_array(${columns})) AS rows, COUNT(*) AS n FROM (${sql} LIMIT ${PAGE_ROWS} OFFSET ?)`)
      .bind(...(ask.args || []), ask.skip || 0).first();
    return json(`{"columns":${JSON.stringify(columns)},"more":${row.n === PAGE_ROWS},"rows":${row.rows}}`);
  }
  if (Object.hasOwn(WRITES, ask.write) && Array.isArray(ask.rows)) {
    await db.batch(ask.rows.map((values) => db.prepare(WRITES[ask.write]).bind(...values)));
    return json('{"ok":true}');
  }
  return json('{"error":"unknown question"}', 400);
}
