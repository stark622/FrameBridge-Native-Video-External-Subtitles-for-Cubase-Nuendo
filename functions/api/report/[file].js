// The program of the report (api/report/*.js) is given only with the key of the report. next() = the file itself.
export async function onRequestGet({ request, env, next }) {
  const statsKey = String(env.STATS_KEY || '').trim();
  if (!statsKey || new URL(request.url).searchParams.get('key') !== statsKey) return new Response('Not found', { status: 404 });
  const file = await next();
  return new Response(file.body, { status: file.status, headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
