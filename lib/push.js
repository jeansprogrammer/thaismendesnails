import { neon } from '@neondatabase/serverless';
import webpush from 'web-push';

const sql = neon(process.env.DATABASE_URL);
const TZ = 'America/Recife';

export const publicKey = () => ({ key: process.env.VAPID_PUBLIC_KEY || '' });

export async function subscribe(s) {
  const { endpoint, keys } = s || {};
  if (!String(endpoint || '').startsWith('https://') || !keys?.p256dh || !keys?.auth) return false;
  await sql`INSERT INTO push_subscriptions (endpoint, p256dh, auth)
            VALUES (${endpoint}, ${keys.p256dh}, ${keys.auth})
            ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`;
  return true;
}

async function send(payload) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  const subs = await sql`SELECT endpoint, p256dh, auth FROM push_subscriptions`;
  let sent = 0;
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload), { TTL: 3600 * 12, urgency: 'high', timeout: 5000 });
      sent++;
    } catch (e) {
      // 404/410 = aparelho cancelou a inscrição
      if (e.statusCode === 404 || e.statusCode === 410)
        await sql`DELETE FROM push_subscriptions WHERE endpoint = ${s.endpoint}`;
      else console.error('push', e.statusCode, e.body);
    }
  }));
  return sent;
}

export async function notifyNew(id) {
  try {
    const [a] = await sql`
      SELECT c.name, to_char(a.starts_at AT TIME ZONE ${TZ}, 'DD/MM') d,
             to_char(a.starts_at AT TIME ZONE ${TZ}, 'HH24:MI') h
      FROM appointments a JOIN customers c ON c.id = a.customer_id WHERE a.id = ${id}`;
    await send({
      title: 'Novo agendamento 💅',
      body: `${a.name.split(' ')[0]} marcou para ${a.d} às ${a.h}`,
      url: `/admin.html?msg=${id}`,
      tag: `ag-${id}`,
    });
  } catch (e) { console.error('notifyNew', e); } // nunca derruba o agendamento
}

export async function dailySummary() {
  const rows = await sql`
    SELECT to_char(starts_at AT TIME ZONE ${TZ}, 'HH24:MI') h FROM appointments
    WHERE status IN ('confirmed','done')
      AND (starts_at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date
    ORDER BY starts_at`;
  const n = rows.length;
  const sent = await send({
    title: 'Bom dia, Thaís! ☀️',
    body: n
      ? `Hoje você tem ${n} atendimento${n > 1 ? 's' : ''}. Primeiro às ${rows[0].h}.`
      : 'Você não tem atendimentos hoje.',
    url: '/admin.html?hoje=1',
    tag: 'resumo',
  });
  return { ok: true, sent };
}