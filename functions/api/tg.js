// Telegram bot for reviews and questions: a new message from the site arrives in the owner's Telegram chat with buttons
// (publish / delete / reply); a reply typed in the chat is published under the review.
// Pages secrets: TG_BOT_TOKEN (from @BotFather), TG_CHAT_ID (the owner's chat; only it is obeyed),
// TG_WEBHOOK_SECRET (Telegram sends it back in a header, so nobody else can call this endpoint).
import { ensureCommunityTables } from './community.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const KIND = { review: 'Отзыв', question: 'Вопрос' };

export async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

function card(m, note) {
  const lines = [
    `<b>Комментарий FrameBridge</b> · ${KIND[m.type] || 'Сообщение'} #${m.id} — ${m.status === 'approved' ? 'опубликован' : 'ждёт одобрения'}`, // 22.12: which site (owner)
    `<b>${esc(m.name)}</b>${m.email ? ' · ' + esc(m.email) : ''}${m.website ? '\n' + esc(m.website) : ''}`,
    '',
    esc(m.message),
  ];
  if (m.reply) lines.push('', `<i>Ваш ответ:</i> ${esc(m.reply)}`);
  if (note) lines.push('', note);
  return lines.join('\n');
}

function buttons(m) {
  const row = [];
  if (m.status !== 'approved') row.push({ text: '✅ Опубликовать', callback_data: `approve:${m.id}` });
  row.push({ text: '✍️ Ответить', callback_data: `reply:${m.id}` });
  row.push({ text: '🗑 Удалить', callback_data: `delete:${m.id}` });
  return { inline_keyboard: [row] };
}

// 22.12.2026: D1 was unavailable (daily free limit), so the message is not in the database: the whole text goes to the owner
export async function notifyUnsaved(env, m) {
  if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID) return false;
  const r = await tg(env, 'sendMessage', { chat_id: env.TG_CHAT_ID, parse_mode: 'HTML', disable_web_page_preview: true,
    text: card({ ...m, id: '—', status: 'pending' }, 'База сайта была недоступна (дневной лимит D1): на сайте это НЕ сохранено — текст целиком здесь.') });
  return Boolean(r && r.ok);
}

// called by community.js after a visitor sends a review or question
export async function notifyNew(env, id) {
  if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID || !env.DB) return;
  const m = await env.DB.prepare('SELECT * FROM community_messages WHERE id=?').bind(id).first();
  if (m) await tg(env, 'sendMessage', { chat_id: env.TG_CHAT_ID, text: card(m, 'Новое на сайте framebridge.cc'), parse_mode: 'HTML', reply_markup: buttons(m), disable_web_page_preview: true });
}

async function getMsg(env, id) {
  return env.DB.prepare('SELECT * FROM community_messages WHERE id=?').bind(id).first();
}

export async function onRequestPost({ request, env }) {
  if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID || !env.TG_WEBHOOK_SECRET) return new Response('not configured', { status: 404 });
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TG_WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  let u;
  try { u = await request.json(); } catch (_) { return new Response('ok'); }
  if (!env.DB) return new Response('ok');
  await ensureCommunityTables(env.DB);
  const owner = String(env.TG_CHAT_ID);
  const now = Date.now();

  // buttons under a message
  if (u.callback_query) {
    const q = u.callback_query;
    if (String(q.message && q.message.chat && q.message.chat.id) !== owner) return new Response('ok');
    const [action, rawId] = String(q.data || '').split(':');
    const id = Number(rawId);
    let m = await getMsg(env, id);
    let note = '';
    if (!m) note = 'Уже удалено.';
    else if (action === 'approve') {
      await env.DB.prepare("UPDATE community_messages SET status='approved', approved_at=COALESCE(approved_at,?), updated_at=? WHERE id=?").bind(now, now, id).run();
      m = await getMsg(env, id); note = '✅ Опубликовано на сайте.';
    } else if (action === 'delete') {
      await env.DB.prepare('DELETE FROM community_messages WHERE id=?').bind(id).run();
      note = '🗑 Удалено.';
    } else if (action === 'reply') {
      await tg(env, 'sendMessage', { chat_id: owner, text: `Ответ на #${id}: напишите текст ответом на это сообщение (свайп влево → «Ответить»). Он появится на сайте под отзывом.`, reply_markup: { force_reply: true, input_field_placeholder: 'Ваш ответ' } });
      await tg(env, 'answerCallbackQuery', { callback_query_id: q.id });
      return new Response('ok');
    }
    await tg(env, 'answerCallbackQuery', { callback_query_id: q.id, text: note.replace(/<[^>]+>/g, '') });
    if (q.message) {
      await tg(env, 'editMessageText', { chat_id: owner, message_id: q.message.message_id, text: m && action !== 'delete' ? card(m, note) : `#${id}: ${note}`,
        parse_mode: 'HTML', reply_markup: m && action !== 'delete' ? buttons(m) : undefined, disable_web_page_preview: true });
    }
    return new Response('ok');
  }

  const msg = u.message;
  if (!msg || String(msg.chat && msg.chat.id) !== owner) return new Response('ok');
  const text = String(msg.text || '').trim();

  // a reply to the "Ответ на #N" prompt
  const prompt = msg.reply_to_message && /Ответ на #(\d+)/.exec(msg.reply_to_message.text || '');
  if (prompt && text) {
    const id = Number(prompt[1]);
    const r = await env.DB.prepare('UPDATE community_messages SET reply=?, replied_at=?, updated_at=? WHERE id=?').bind(text.slice(0, 3000), now, now, id).run();
    const m = r.meta && r.meta.changes ? await getMsg(env, id) : null;
    await tg(env, 'sendMessage', { chat_id: owner, text: m ? card(m, m.status === 'approved' ? '✍️ Ответ опубликован на сайте.' : '✍️ Ответ сохранён — появится на сайте после «Опубликовать».') : `#${id} не найден.`,
      parse_mode: 'HTML', reply_markup: m ? buttons(m) : undefined, disable_web_page_preview: true });
    return new Response('ok');
  }

  if (text === '/pending' || text === '/start' || text === '/list') {
    const { results } = await env.DB.prepare("SELECT * FROM community_messages WHERE status='pending' ORDER BY created_at LIMIT 20").all();
    if (!results || !results.length) {
      await tg(env, 'sendMessage', { chat_id: owner, text: 'Неодобренных отзывов и вопросов нет. Новые придут сюда сами.\n/pending — показать неодобренные, /all — последние 10 опубликованных.' });
    } else {
      for (const m of results) await tg(env, 'sendMessage', { chat_id: owner, text: card(m), parse_mode: 'HTML', reply_markup: buttons(m), disable_web_page_preview: true });
    }
    return new Response('ok');
  }
  if (text === '/all') {
    const { results } = await env.DB.prepare("SELECT * FROM community_messages WHERE status='approved' ORDER BY approved_at DESC LIMIT 10").all();
    if (!results || !results.length) await tg(env, 'sendMessage', { chat_id: owner, text: 'Опубликованных пока нет.' });
    for (const m of results || []) await tg(env, 'sendMessage', { chat_id: owner, text: card(m), parse_mode: 'HTML', reply_markup: buttons(m), disable_web_page_preview: true });
    return new Response('ok');
  }
  await tg(env, 'sendMessage', { chat_id: owner, text: '/pending — неодобренные отзывы и вопросы\n/all — последние опубликованные' });
  return new Response('ok');
}

export function onRequest() {
  return new Response('not found', { status: 404 });
}
