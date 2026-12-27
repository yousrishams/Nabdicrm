// اختبار تقرير التحويل: العميل المهتم يفضل محسوب حتى لو اتعمل بعده إجراء
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../v2/app.js'), 'utf8');
{ const f = require('os').tmpdir() + '/nabdi-app-check.mjs'; fs.writeFileSync(f, src); require('child_process').execFileSync('node', ['--check', f]); }
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, 'missing ' + a); return src.slice(i, j); };
const code = [
  cut('const STAGES =', 'const CHANNELS'), cut('const normStage =', 'const digits'),
  cut('const addDays =', 'function dashPeriod'), cut('const ccat =', 'function dashEmployees'),
  cut('const fmtDate =', 'const fmtTime'), cut('const rk =', 'function kpiBlock'),
  cut('// ---------- تقرير التحويل والمبيعات', '// ---------- تقرير خط المبيعات الحالي')
].join('\n');
const ctx = { esc: s => String(s ?? ''), RP: {}, isLost: c => !!(c && c.closedAt), LOST_CAT: 'عميل غير مهتم' };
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

// ---- خط المبيعات + المقارنة الشهرية ----
const code2 = [cut('// ---------- تقرير خط المبيعات الحالي', 'function repSupport(')].join('\n');
const emps = [{ id: 'e1', name: 'أماني' }, { id: 'e2', name: 'ملك' }];
Object.assign(ctx, { dashEmployees: () => emps, empMatcher: () => (id, n) => emps.find(e => e.id === id || e.name === n) || null, cairoDate: d => (d || new Date()).toISOString().slice(0, 10), D: { cache: new Map() } });
ctx.monthName = m => m;
vm.runInContext(code2 + '\nthis.repPipe=repPipe;this.repMonthly=repMonthly;', ctx);
const now = Date.now(), day = 864e5;
const clients = [
  { name: 'A', addedById: 'e1', stage: 'عميل مهتم', updatedAt: now - 10 * day },
  { name: 'B', addedById: 'e1', stage: 'الاتفاق على الاجتماع', updatedAt: now - 1 * day },
  { name: 'C', addedById: 'e2', stage: 'توقيع العقد', updatedAt: now - 30 * day },
  { name: 'D', addedById: 'e2', stage: 'مكالمة هاتفية', updatedAt: now - 40 * day },
  { name: 'X', addedById: 'e2', stage: 'إرسال العقد', updatedAt: now - 9 * day }
];
const ph = ctx.repPipe(clients, '', '', 7);
assert(/#dc2626">2<\/em>/.test(ph), 'A و X راكدين، B لأ، C متعاقد و D أولي');
assert(ph.indexOf('>X<') < ph.indexOf('>A<'), 'الأقرب للتعاقد الأول');
const mk = (from, to, T, interested, signed) => ({ from, to, T, rows: [{ e: emps[0], n: T.length, interested, signed, daysP: 20 }], k: { n: T.length, calls: 3, na: 1, rate: 75, wa: 2, touched: 4, newC: 1, interested, meetSet: 1, meet: 1, sent: 1, signed } });
const mh = ctx.repMonthly([mk('2026-10-01', '2026-10-31', T, 3, 0), mk('2026-11-01', '2026-11-30', Tall, 3, 1)]);
assert(mh.includes('جدول المقارنة') && mh.includes('<svg') && mh.includes('العقود الموقّعة حسب الموظف'));
fs.writeFileSync('/tmp/claude-0/t/b3.html', ph + mh);
console.log('PASS: pipeline stale detection + ordering; monthly comparison renders.');
