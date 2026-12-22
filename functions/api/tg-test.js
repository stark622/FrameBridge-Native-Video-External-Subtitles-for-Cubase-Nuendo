// 22.12.2026 TEMPORARY (the owner asked for a test message): /api/tg-test?key=<STATS_KEY> sends a fake review to the owner's
// Telegram exactly the way community.js does when D1 is unavailable (notifyUnsaved). To be removed right after the test.
import { notifyUnsaved } from './tg.js';

export async function onRequestGet({ request, env }) {
  const key = (new URL(request.url).searchParams.get('key') || '').trim();
  if (!env.STATS_KEY || key !== String(env.STATS_KEY).trim()) return new Response('Not found', { status: 404 });
  const sent = await notifyUnsaved(env, {
    type: 'question', name: 'ТЕСТ — липовый вопрос', email: 'test@example.com', website: '',
    message: 'Проверка: так придёт отзыв или вопрос с сайта framebridge.cc, если база сайта будет недоступна. Ничего делать не нужно.',
  }).catch((e) => 'error: ' + String(e && e.message || e));
  return new Response(JSON.stringify({ sent, configured: Boolean(env.TG_BOT_TOKEN && env.TG_CHAT_ID) }),
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
