// يقرأ ملخّص المواعيد (تواريخ فقط — المحتوى نفسه مشفّر) ويرسل إشعاراً لو فيه حاجة النهارده
import webpush from 'web-push';

const FB = process.env.FB_URL || 'https://sohba-52557-default-rtdb.firebaseio.com';
const VAPID_PUB = 'BEX-R_TqwJf1dmgtfhwkQwCHCapAJ3wjjqDd3hD5_4zCtmEi39-exnp_9O3MCQUUjP80bphcVSYSxLA3spyqSBc';
const { MZ_CODE, VAPID_PRIVATE, TEST } = process.env;
if (!MZ_CODE || !VAPID_PRIVATE) { console.log('السر MZ_CODE أو VAPID_PRIVATE غير مضبوط'); process.exit(1); }

// انتظار لحد 11:00 بتوقيت الرياض (08:00 UTC) لو الجدولة بدأت بدري
if (!TEST) {
  const now = new Date();
  const target = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 0, 0);
  const wait = target - now.getTime();
  if (wait > 0 && wait < 30 * 60000) { console.log(`انتظار ${Math.round(wait / 1000)} ثانية`); await new Promise(r => setTimeout(r, wait)); }
}

const base = `${FB}/mz/${encodeURIComponent(MZ_CODE)}`;
const get = async p => { const r = await fetch(`${base}${p}.json`); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()); // YYYY-MM-DD
const ar = n => new Intl.NumberFormat('ar-SA').format(n);

const due = (await get('/due')) || {};
const tasks = due.tasks || [], goals = due.goals || [];
const todayN = tasks.filter(d => d.slice(0, 10) === today).length;
const lateN = tasks.filter(d => d.slice(0, 10) < today).length;
const goalN = goals.filter(d => d <= today).length;

const parts = [];
if (todayN) parts.push(`${ar(todayN)} ${todayN === 1 ? 'مهمة' : 'مهام'} النهارده`);
if (lateN) parts.push(`${ar(lateN)} ${lateN === 1 ? 'مهمة متأخرة' : 'مهام متأخرة'}`);
if (goalN) parts.push(`${ar(goalN)} ${goalN === 1 ? 'هدف موعده جه' : 'أهداف موعدها جه'}`);
console.log(today, { todayN, lateN, goalN });

let payload;
if (parts.length) payload = { title: '📌 مذكرتي — تذكير اليوم', body: 'عندك ' + parts.join(' و') + '. افتح المذكرة وشوفها.' };
else if (TEST) payload = { title: '🔔 مذكرتي — تجربة', body: 'التذكير اليومي شغّال ✓ (مفيش مهام مستحقة النهارده)' };
else { console.log('مفيش حاجة النهارده — مفيش إشعار'); process.exit(0); }

webpush.setVapidDetails('https://hassanshamaly.github.io/mudhakirati/', VAPID_PUB, VAPID_PRIVATE);
const subs = (await get('/push')) || {};
let sent = 0;
for (const [id, s] of Object.entries(subs)) {
  try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'high' }); sent++; console.log('أُرسل إلى', s.dev || id); }
  catch (e) {
    console.log('فشل', s.dev || id, e.statusCode);
    if (e.statusCode === 404 || e.statusCode === 410) await fetch(`${base}/push/${id}.json`, { method: 'DELETE' });
  }
}
console.log(`تم الإرسال لـ ${sent} جهاز`);
