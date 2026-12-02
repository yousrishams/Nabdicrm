// اختبار تقرير التحويل: العميل المهتم يفضل محسوب حتى لو اتعمل بعده إجراء
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../v2/app.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, 'missing ' + a); return src.slice(i, j); };
const code = [
  cut('const STAGES =', 'const CHANNELS'), cut('const normStage =', 'const digits'),
  cut('const addDays =', 'function dashPeriod'), cut('const ccat =', 'function dashEmployees'),
  cut('const fmtDate =', 'const fmtTime'), cut('const rk =', 'function kpiBlock'),
  cut('// ---------- تقرير التحويل والمبيعات', 'function repSupport(')
].join('\n');
const ctx = { esc: s => String(s ?? ''), RP: {} };
vm.createContext(ctx); vm.runInContext(code + '\nthis.convCompute=convCompute;this.repConv=repConv;this.convFunnelSec=convFunnelSec;', ctx);
const t = (id, client, cat, date, agent = 'أماني', extra = {}) => ({ id, clientId: client, customer: client, phone: '05', city: 'الرياض', entityType: 'عيادة', agent, category: cat, date, createdAt: Date.parse(date + 'T10:00:00Z') + id, ...extra });
const T = [
  t(1, 'A', 'مكالمة هاتفية', '2026-11-01'), t(2, 'A', 'عميل مهتم', '2026-11-01'), t(3, 'A', 'الاتفاق على الاجتماع', '2026-11-03'),
  t(4, 'B', 'مكالمة هاتفية', '2026-11-02', 'ملك'), t(5, 'B', 'عميل مهتم', '2026-11-02', 'ملك'),
  t(6, 'C', 'مكالمة لم يتم الرد عليها', '2026-11-02'),
  t(7, 'D', 'عقد اجتماع', '2026-11-04'), // قفز للاجتماع من غير إجراء «مهتم»
  t(8, 'E', 'إرسال واتساب', '2026-11-05', 'أماني', { affectsFunnel: false })
];
const cv = ctx.convCompute(T);
assert.equal(cv.cnt.touched, 5);
assert.equal(cv.cnt.interested, 3, 'A (اتعمله اجتماع بعد الاهتمام) + B + D');
assert.equal(cv.cnt.meetSet, 2); assert.equal(cv.cnt.meet, 1); assert.equal(cv.cnt.signed, 0);
// الفترة لحد اليوم: B وقّع بعد نهاية الفترة
const Tall = [...T, t(9, 'B', 'توقيع العقد', '2026-11-20', 'ملك')];
const html = ctx.repConv({ T, to: '2026-11-10' }, { T: Tall, to: '2026-12-02' }, null);
assert(html.includes('تحوّل إلى تعاقد')); assert(html.includes('مهتم فقط'));
assert(/مهتم فقط<\/b><\/td><td>0<\/td>/.test(html), 'مفيش حد مهتم فقط: A و D في الاجتماعات و B وقّع');
assert(/تحوّل إلى تعاقد<\/b><\/td><td>1<\/td>/.test(html));
assert(html.includes('18 يوم'), 'متوسط مدة التحويل من 2 إلى 20 نوفمبر');
fs.writeFileSync(process.argv[2] || '/tmp/conv.html', html);
console.log('PASS: interested stays counted after later actions; outcomes tracked to today; avg conversion days.');
