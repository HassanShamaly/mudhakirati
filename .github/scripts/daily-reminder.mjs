// يقرأ ملخّص المواعيد (تواريخ فقط — المحتوى نفسه مشفّر) ويرسل إشعاراً لو فيه حاجة النهارده
import { appendFileSync } from 'node:fs';

const FB = process.env.FB_URL || 'https://sohba-52557-default-rtdb.firebaseio.com';
const VAPID_PUB = 'BEX-R_TqwJf1dmgtfhwkQwCHCapAJ3wjjqDd3hD5_4zCtmEi39-exnp_9O3MCQUUjP80bphcVSYSxLA3spyqSBc';
const { MZ_CODE, VAPID_PRIVATE, TEST } = process.env;
if (!MZ_CODE || !VAPID_PRIVATE) { console.log('السر MZ_CODE أو VAPID_PRIVATE غير مضبوط'); process.exit(1); }

const base = `${FB}/mz/${encodeURIComponent(MZ_CODE)}`;
const get = async p => { const r = await fetch(`${base}${p}.json`); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
const put = async (p, v) => { const r = await fetch(`${base}${p}.json`, { method: 'PUT', body: JSON.stringify(v) }); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); };

// GitHub بيأخّر الجدولة ساعات، فبنشيّك كل ساعة ونبعت مرة واحدة بس في اليوم، من 11 الصبح بتوقيت الرياض
if (process.argv[2] === 'gate') {
  let go = true;
  if (!TEST) {
    const now = new Date(), at = (h, m = 0) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m);
    const wait = at(8) - now.getTime(); // 08:00 UTC = 11:00 الرياض
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(now);
    if (wait > 75 * 60000 || now.getTime() > at(19)) go = false; // بدري قوي، أو بعد 10 بالليل
    else if (((await get('/rem')) || {}).day === day) go = false; // اتبعت النهارده خلاص
    else if (wait > 0) { console.log(`انتظار ${Math.round(wait / 60000)} دقيقة لحد 11`); await new Promise(r => setTimeout(r, wait)); }
  }
  console.log(go ? 'هنشيّك دلوقتي' : 'مش وقته');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `go=${go ? 1 : ''}\n`);
  process.exit(0);
}
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()); // YYYY-MM-DD
const ar = n => new Intl.NumberFormat('ar-SA').format(n);

const due = (await get('/due')) || {};
const tasks = due.tasks || [], goals = due.goals || [];
const todayN = tasks.filter(d => d.slice(0, 10) === today).length;
const lateN = tasks.filter(d => d.slice(0, 10) < today).length;
const goalN = goals.filter(d => d <= today).length;

// المستندات: تنبيه مرة واحدة عند كل علامة (90، 60، 30، 14، 7، 3، 1، يوم الانتهاء) من آخر تشييك
const day = 864e5, D = s => Date.parse(s + 'T00:00:00Z'), last = D(((await get('/rem')) || {}).day || new Date(D(today) - 90 * day).toISOString().slice(0, 10));
const docs = (due.docs || []).map(d => Math.round((D(d) - D(today)) / day)).filter(left => left >= 0
  && [90, 60, 30, 14, 7, 3, 1, 0].some(m => { const at = D(today) + (left - m) * day; return at > last && at <= D(today); })).sort((a, b) => a - b);

const parts = [];
if (todayN) parts.push(`${ar(todayN)} ${todayN === 1 ? 'مهمة' : 'مهام'} النهارده`);
if (lateN) parts.push(`${ar(lateN)} ${lateN === 1 ? 'مهمة متأخرة' : 'مهام متأخرة'}`);
if (goalN) parts.push(`${ar(goalN)} ${goalN === 1 ? 'هدف موعده جه' : 'أهداف موعدها جه'}`);
if (docs.length) parts.push(`${docs.length === 1 ? 'مستند' : ar(docs.length) + ' مستندات'} ${docs[0] === 0 ? 'بينتهي النهارده' : (docs.length === 1 ? 'هينتهي' : 'أقربهم هينتهي') + ' خلال ' + ar(docs[0]) + ' يوم'}`);
console.log(today, { todayN, lateN, goalN, docsN: docs.length });
if (!TEST) await put('/rem', { day: today });

let payload;
if (parts.length) payload = { title: '📌 مذكرتي — تذكير اليوم', body: 'عندك ' + parts.join(' و') + '. افتح المذكرة وشوفها.' };
else if (TEST) payload = { title: '🔔 مذكرتي — تجربة', body: 'التذكير اليومي شغّال ✓ (مفيش مهام مستحقة النهارده)' };
else { console.log('مفيش حاجة النهارده — مفيش إشعار'); process.exit(0); }

const { default: webpush } = await import('web-push');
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
