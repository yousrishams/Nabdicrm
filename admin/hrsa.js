// وحدة الموارد البشرية — المملكة العربية السعودية
// تأمينات اجتماعية، نهاية الخدمة، إجازات نظامية، حماية الأجور، السعودة والامتثال.
// تنطبق على الموظفين الذين بلد عملهم «السعودية» فقط؛ بقية الموظفين لا تتأثر.
let N, esc, fmt, inp, $;

export const DEFS = { gosiCap: 45000, gosiMin: 1500, saned: 0.75, hazard: 2, oldAnn: 9, newStart: '2024-07-03', newBase: 9, newStep: 0.5, newMax: 11, minSaudiWage: 4000, targetPct: 0, payDay: 10 };
export const LEAVES = [
  ['annual', 'إجازة سنوية', 'مدفوعة الأجر — 21 يومًا، و30 يومًا بعد 5 سنوات متصلة'],
  ['sick', 'إجازة مرضية', '30 يومًا بأجر كامل، ثم 60 يومًا بثلاثة أرباع الأجر، ثم 30 يومًا بلا أجر'],
  ['marriage', 'إجازة زواج', '5 أيام بأجر كامل'],
  ['death', 'إجازة وفاة (زوج / أصل / فرع)', '5 أيام بأجر كامل'],
  ['death2', 'إجازة وفاة (أخ / أخت)', '3 أيام بأجر كامل'],
  ['paternity', 'إجازة مولود', '3 أيام بأجر كامل'],
  ['maternity', 'إجازة وضع', '12 أسبوعًا (84 يومًا) بأجر كامل'],
  ['hajj', 'إجازة حج', 'من 10 إلى 15 يومًا مرة واحدة بعد سنتين من الخدمة'],
  ['exam', 'إجازة اختبارات', 'بحسب الجدول الدراسي وتقديم ما يثبت ذلك'],
  ['unpaid', 'إجازة بدون أجر', 'باتفاق الطرفين']
];
export const TERM = [
  ['end', 'انتهاء مدة العقد أو اتفاق الطرفين', 'full'],
  ['employer', 'إنهاء العقد من صاحب العمل (غير محدد المدة / بلا سبب مشروع)', 'full'],
  ['resign', 'استقالة العامل', 'resign'],
  ['art81', 'ترك العامل العمل لسبب مشروع (المادة 81)', 'full'],
  ['force', 'القوة القاهرة أو إغلاق المنشأة', 'full'],
  ['marry', 'ترك العاملة للعمل بسبب الزواج أو الولادة ضمن المدة النظامية (المادة 87)', 'full'],
  ['art80', 'فسخ العقد من صاحب العمل لأحد أسباب المادة 80', 'none'],
  ['probation', 'إنهاء العقد خلال فترة التجربة', 'none']
];
const DAY = 864e5;
const num = v => { const x = +v; return isFinite(x) ? x : 0; };
const r2 = v => Math.round(num(v) * 100) / 100;
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const D = s => new Date(s + 'T00:00:00');
const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((D(b) - D(a)) / DAY);

// ---------- حسابات نظامية (دوال نقية قابلة للاختبار) ----------
export function annuityRate(nat, sys, onISO, S = DEFS) {
  if (nat !== 'SA') return 0;
  if (sys !== 'new') return S.oldAnn;
  const a = D(S.newStart), d = D(onISO);
  let y = d.getFullYear() - a.getFullYear(); if (d.getMonth() < a.getMonth() || (d.getMonth() === a.getMonth() && d.getDate() < a.getDate())) y--;
  return Math.min(S.newMax, S.newBase + S.newStep * Math.max(0, y));
}
export function gosi(p, onISO, S = DEFS) {
  const raw = num(p.basic) + num(p.housing);
  let wage = Math.min(S.gosiCap, raw); if (p.nat === 'SA' && wage > 0) wage = Math.max(wage, S.gosiMin);
  if (p.nat !== 'SA') return { wage, annuity: 0, empPct: 0, erPct: S.hazard, emp: 0, er: r2(wage * S.hazard / 100), raw };
  const ann = annuityRate('SA', p.sys, onISO, S), empPct = ann + S.saned, erPct = ann + S.saned + S.hazard;
  return { wage, annuity: ann, empPct, erPct, emp: r2(wage * empPct / 100), er: r2(wage * erPct / 100), raw };
}
export function serviceOf(startISO, endISO) {
  const days = Math.max(0, diffDays(startISO, endISO));
  let y = D(endISO).getFullYear() - D(startISO).getFullYear(), m = D(endISO).getMonth() - D(startISO).getMonth(), d = D(endISO).getDate() - D(startISO).getDate();
  if (d < 0) { m--; d += new Date(D(endISO).getFullYear(), D(endISO).getMonth(), 0).getDate(); } if (m < 0) { y--; m += 12; }
  y = Math.max(0, y); return { days, years: y + m / 12 + d / 365, y, m, d };
}
export function eosAward(wage, startISO, endISO, mode) {
  const sv = serviceOf(startISO, endISO), first = Math.min(sv.years, 5), rest = Math.max(0, sv.years - 5);
  const full = num(wage) * (0.5 * first + rest);
  let f = 1; if (mode === 'none') f = 0; else if (mode === 'resign') f = sv.years < 2 ? 0 : sv.years < 5 ? 1 / 3 : sv.years < 10 ? 2 / 3 : 1;
  return { ...sv, full: r2(full), factor: f, due: r2(full * f), firstPart: r2(num(wage) * 0.5 * first), restPart: r2(num(wage) * rest) };
}
export const annualDays = (startISO, onISO) => serviceOf(startISO, onISO).years >= 5 ? 30 : 21;
export function annualAccrued(startISO, onISO) {
  const sv = serviceOf(startISO, onISO); if (!startISO) return 0;
  const a = Math.min(sv.years, 5) * 21, b = Math.max(0, sv.years - 5) * 30; return r2(a + b);
}
export function sickTiers(days) { const d = num(days), a = Math.min(d, 30), b = Math.min(Math.max(0, d - 30), 60), c = Math.min(Math.max(0, d - 90), 30); return { full: a, three: b, none: c, over: Math.max(0, d - 120) }; }
export const hourly = wage => num(wage) / 30 / 8;
export const overtimePay = (total, basic, hours) => r2(num(hours) * (hourly(total) + 0.5 * hourly(basic)));
export const validIban = s => /^SA\d{22}$/.test(String(s || '').replace(/\s/g, '').toUpperCase());
export function probationEnd(r) { return r.contractStart && r.probDays ? addDays(r.contractStart, Math.min(180, num(r.probDays)) - 1) : ''; }

// ---------- الحالة والتحميل ----------
const HS = { map: null, set: null, pays: {}, sel: '', month: '', lvEmp: '', eos: { emp: '', end: '', mode: 'end', wage: '', start: '', pend: '' }, loading: false, err: '' };
const blank = () => ({ nat: 'SA', sys: 'old', basic: 0, housing: 0, other: 0, contractType: 'fixed', contractStart: '', contractEnd: '', probDays: 90, nid: '', bank: '', iban: '', muslim: true, leaveOpen: 0, leaves: [], penalties: [] });
const today = () => N.cairoDate();
async function load() {
  if (HS.loading) return; HS.loading = true;
  try {
    const s = await N.getDocs(N.col('adm_hrsa')); HS.map = {}; HS.pays = {}; let st = null;
    s.forEach(d => { const v = d.data(); if (d.id === '__settings') st = v; else if (d.id.startsWith('pay_')) HS.pays[d.id.slice(4)] = v; else HS.map[d.id] = v; });
    HS.set = { ...DEFS, ...(st || {}) };
  } catch (e) { HS.err = 'تعذّر تحميل بيانات الموارد البشرية السعودية: ' + (e?.code || ''); HS.map = HS.map || {}; HS.pays = HS.pays || {}; HS.set = HS.set || { ...DEFS }; }
  HS.loading = false; N.render();
}
const ready = () => HS.map && HS.set && N.HR.map;
const loadingPage = t => head(t, '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>';
function ensure(t) { if (!N.HR.map) { N.loadHr(); return loadingPage(t); } if (!HS.map) { load(); return loadingPage(t); } return ''; }
const head = (t, p) => `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`;
const canEdit = () => N.lv('hr') >= 2;
const rec = k => ({ ...blank(), ...(HS.map[k] || {}) });
const sa = () => N.people().filter(p => (N.HR.map[p.key] || {}).country === 'SA');
const nonSa = () => N.people().filter(p => (N.HR.map[p.key] || {}).country !== 'SA');
const tot = r => num(r.basic) + num(r.housing) + num(r.other);
const joinOf = (p, r) => r.contractStart || (N.HR.map[p.key] || {}).joinDate || '';
const sarf = v => fmt(r2(v)) + ' ر.س';
const lab = (t, inner) => `<label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">${t}${inner}</label>`;
const sel = (id, opts, v, extra = '') => `<select id="${id}" style="${inp}" ${extra}>${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const field = (id, v, type = 'text', extra = '') => `<input id="${id}" type="${type}" value="${esc(v ?? '')}" style="${inp}" ${extra}>`;
const dl = d => d === null ? '' : d < 0 ? `<span class="tag" style="background:#fee2e2;color:#991b1b">منتهٍ منذ ${-d} يوم</span>` : d <= 30 ? `<span class="tag" style="background:#fee2e2;color:#991b1b">بعد ${d} يوم</span>` : d <= 90 ? `<span class="tag warn">بعد ${d} يوم</span>` : `<span class="tag ok">بعد ${d} يوم</span>`;
const daysTo = d => d ? diffDays(today(), d) : null;

async function saveRec(k, r) { await N.setDoc(N.doc(N.col('adm_hrsa'), k), { ...r, updatedAt: Date.now(), updatedBy: N.ME.name }); HS.map[k] = r; }
function printDoc(title, body) {
  const w = window.open('', '_blank'); if (!w) { N.alertMsg('اسمح بالنوافذ المنبثقة للطباعة'); return; }
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:28px;color:#111;direction:rtl;text-align:right}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px}table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:right}th{background:#eee}.f{margin-top:40px;display:flex;justify-content:space-between;font-size:13px}.m{color:#555;font-size:12px}@media print{button{display:none}}</style></head><body>${body}<p class="m">أُعدّ هذا المستند آليًا من نظام الإدارة. القيم استرشادية وتخضع لمراجعة المختص قبل الاعتماد.</p><button onclick="print()">طباعة</button></body></html>`);
  w.document.close();
}

// ---------- الصفحة 1: لوحة الامتثال والسعودة ----------
function pageCompliance() {
  const w = ensure('لوحة الامتثال والسعودة'); if (w) return w;
  const S = HS.set, P = sa(), edit = N.lv('hr') >= 3;
  const alerts = [];
  P.forEach(p => {
    const r = rec(p.key), hr = N.HR.map[p.key] || {};
    (hr.docs || []).forEach(d => { const x = daysTo(d.expiry); if (x !== null && x <= 90) alerts.push({ p, t: d.type, date: d.expiry, x }); });
    if (r.contractType === 'fixed' && r.contractEnd) { const x = daysTo(r.contractEnd); if (x !== null && x <= 90) alerts.push({ p, t: 'انتهاء العقد محدد المدة', date: r.contractEnd, x }); }
    const pe = probationEnd(r); if (pe) { const x = daysTo(pe); if (x !== null && x >= -0 && x <= 30) alerts.push({ p, t: 'انتهاء فترة التجربة', date: pe, x }); }
    if (!r.contractStart) alerts.push({ p, t: 'لم يُسجَّل تاريخ بداية العقد', date: '', x: 0, miss: 1 });
    if (!validIban(r.iban)) alerts.push({ p, t: 'الآيبان غير مكتمل أو غير صحيح (يلزم لحماية الأجور)', date: '', x: 0, miss: 1 });
    if (!r.nid) alerts.push({ p, t: 'رقم الهوية / الإقامة غير مسجَّل', date: '', x: 0, miss: 1 });
  });
  alerts.sort((a, b) => a.x - b.x);
  const by = {}; P.forEach(p => { (by[p.co] = by[p.co] || []).push(p); });
  const rows = Object.keys(by).map(c => {
    const L = by[c], s = L.filter(p => rec(p.key).nat === 'SA'), n = L.length, pct = n ? s.length / n * 100 : 0;
    const low = s.filter(p => tot(rec(p.key)) < S.minSaudiWage && tot(rec(p.key)) > 0);
    const msg = n < 6 ? (s.length >= 1 ? '<span class="tag ok">منشأة صغيرة — يوجد سعودي</span>' : '<span class="tag" style="background:#fee2e2;color:#991b1b">منشأة صغيرة — يلزم سعودي واحد على الأقل</span>') : (S.targetPct ? (pct >= S.targetPct ? '<span class="tag ok">تحقق النسبة المستهدفة</span>' : '<span class="tag warn">دون النسبة المستهدفة</span>') : '<span class="tag">لم تُحدَّد نسبة مستهدفة</span>');
    return `<tr><td data-l="المنشأة"><b>${esc(N.coName(c))}</b></td><td data-l="الإجمالي">${n}</td><td data-l="السعوديون">${s.length}</td><td data-l="النسبة">${pct.toFixed(1)}%</td><td data-l="دون الحد الأدنى للأجر">${low.length ? `<span class="tag warn">${low.length}</span>` : '0'}</td><td data-l="الحالة">${msg}</td></tr>`;
  }).join('');
  const cnt = P.filter(p => rec(p.key).nat === 'SA').length;
  const stg = edit ? `<div class="card" style="margin-top:16px"><h3>إعدادات النسب والحدود</h3><p class="m" style="color:var(--mute);font-size:13px">تُعدَّل عند صدور قرار جديد من المؤسسة العامة للتأمينات الاجتماعية أو وزارة الموارد البشرية. الأرقام هنا هي المعتمدة في الحسابات.</p>
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">${[['gosiCap', 'الحد الأعلى للأجر الخاضع للاشتراك (ر.س)'], ['gosiMin', 'الحد الأدنى للأجر الخاضع للاشتراك (ر.س)'], ['oldAnn', 'نسبة المعاش لكل طرف — النظام القديم %'], ['newBase', 'نسبة المعاش — النظام الجديد عند بدايته %'], ['newStep', 'الزيادة السنوية — النظام الجديد %'], ['newMax', 'سقف نسبة المعاش — النظام الجديد %'], ['saned', 'ساند (على السعودي) %'], ['hazard', 'الأخطار المهنية (على صاحب العمل) %'], ['minSaudiWage', 'الحد الأدنى لأجر السعودي المحتسب (ر.س)'], ['targetPct', 'نسبة السعودة المستهدفة %'], ['payDay', 'آخر يوم لإيداع الأجور من الشهر التالي']].map(f => lab(f[1], field('hsS_' + f[0], S[f[0]], 'number', 'step="any"'))).join('')}${lab('بداية النظام الجديد', field('hsS_newStart', S.newStart, 'date'))}</div>
   <div style="margin-top:12px"><button class="btn" data-hs="saveSet">حفظ الإعدادات</button></div></div>` : '';
  return head('لوحة الامتثال والسعودة', 'متابعة التزام المنشأة بأنظمة العمل والتأمينات في المملكة، وتنبيهات الوثائق والعقود.') + (HS.err ? `<div class="note">${esc(HS.err)}</div>` : '') + `
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="card kpi hero"><div class="l">موظفو المملكة</div><div class="v">${P.length}</div></div><div class="card kpi"><div class="l">السعوديون</div><div class="v">${cnt}</div></div><div class="card kpi"><div class="l">غير السعوديين</div><div class="v">${P.length - cnt}</div></div><div class="card kpi"><div class="l">تنبيهات تحتاج إجراءً</div><div class="v">${alerts.length}</div></div></div>
  ${P.length ? '' : '<div class="note" style="margin-top:16px">لا يوجد موظفون بلد عملهم «السعودية». أضفهم من صفحة «ملفات الموظفين (السعودية)».</div>'}
  <div class="card scroll" style="margin-top:16px"><h3>التنبيهات والوثائق المنتهية أو القريبة من الانتهاء</h3>${alerts.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>البند</th><th>التاريخ</th><th>المدة المتبقية</th></tr></thead><tbody>${alerts.map(a => `<tr><td data-l="الموظف"><b>${esc(a.p.name)}</b></td><td data-l="البند">${esc(a.t)}</td><td data-l="التاريخ">${esc(a.date || '—')}</td><td data-l="المدة">${a.miss ? '<span class="tag warn">نقص بيانات</span>' : dl(a.x)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد تنبيهات.</div>'}</div>
  <div class="card scroll" style="margin-top:16px"><h3>السعودة حسب المنشأة</h3>${rows ? `<table class="stack"><thead><tr><th>المنشأة</th><th>إجمالي الموظفين</th><th>السعوديون</th><th>النسبة</th><th>أجر دون الحد الأدنى</th><th>الحالة</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">لا بيانات.</div>'}
   <p style="font-size:12.5px;color:var(--mute);margin-top:10px">الفئة النطاقية الرسمية (برنامج نطاقات المطوّر) تُحدَّد من منصة قوى بحسب النشاط وحجم المنشأة والعقود الموثّقة. هذه اللوحة مؤشر داخلي للمتابعة ولا تغني عن شهادة النطاقات الرسمية.</p></div>${stg}`;
}

// ---------- الصفحة 2: ملفات الموظفين ----------
function pageFiles() {
  const w = ensure('ملفات الموظفين (السعودية)'); if (w) return w;
  const edit = canEdit(), P = sa(), today0 = today(), S = HS.set;
  const cur = P.find(p => p.key === HS.sel);
  const list = `<div class="card scroll"><h3>الموظفون في المملكة (${P.length})</h3>${P.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الجنسية</th><th>إجمالي الأجر</th><th>اشتراك الموظف</th><th>اشتراك صاحب العمل</th><th></th></tr></thead><tbody>${P.map(p => { const r = rec(p.key), g = gosi(r, today0, S); return `<tr><td data-l="الموظف"><b>${esc(p.name)}</b><br><small style="color:var(--mute)">${esc(N.coName(p.co))}</small></td><td data-l="الجنسية">${r.nat === 'SA' ? 'سعودي' : 'غير سعودي'}</td><td data-l="الأجر">${tot(r) ? sarf(tot(r)) : '<span class="tag warn">غير مسجّل</span>'}</td><td data-l="الموظف">${sarf(g.emp)}</td><td data-l="صاحب العمل">${sarf(g.er)}</td><td><button class="btn g" data-hs="sel" data-k="${esc(p.key)}">فتح الملف</button></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">لم يُدرج أي موظف بعد.</div>'}</div>`;
  const add = edit && nonSa().length ? `<div class="card" style="margin-top:16px"><h3>إدراج موظف ضمن موظفي المملكة</h3><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">${lab('الموظف', `<select id="hsAddK" style="${inp}">${nonSa().map(p => `<option value="${esc(p.key)}">${esc(p.name)} — ${esc(N.coName(p.co))}</option>`).join('')}</select>`)}<button class="btn" data-hs="addSa">إدراج</button></div><p style="font-size:12.5px;color:var(--mute)">يتحوّل بلد عمله إلى «السعودية» والعملة إلى الريال، ولا يتغير شيء لبقية الموظفين.</p></div>` : '';
  let ed = '';
  if (cur) {
    const r = rec(cur.key), g = gosi(r, today0, S), j = joinOf(cur, r), pe = probationEnd(r);
    ed = `<div class="card" style="margin-top:16px"><h3>ملف: ${esc(cur.name)}</h3>
    <fieldset class="cbx" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px"><legend>البيانات الأساسية</legend>
     ${lab('الجنسية', sel('hsNat', [['SA', 'سعودي'], ['EX', 'غير سعودي']], r.nat))}${lab('نظام التأمينات (للسعودي)', sel('hsSys', [['old', 'النظام القديم (مسجَّل قبل 3 يوليو 2024)'], ['new', 'النظام الجديد (مسجَّل في 3 يوليو 2024 أو بعده)']], r.sys))}
     ${lab('رقم الهوية / الإقامة', field('hsNid', r.nid, 'text', 'inputmode="numeric" maxlength="10"'))}${lab('الديانة', sel('hsMus', [['1', 'مسلم'], ['0', 'غير مسلم']], r.muslim ? '1' : '0'))}</fieldset>
    <fieldset class="cbx" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:12px"><legend>الأجر الشهري (ر.س)</legend>
     ${lab('الأجر الأساسي', field('hsBasic', r.basic || '', 'number', 'step="any" min="0"'))}${lab('بدل السكن', field('hsHouse', r.housing || '', 'number', 'step="any" min="0"'))}${lab('بدلات أخرى (نقل وغيره)', field('hsOther', r.other || '', 'number', 'step="any" min="0"'))}</fieldset>
    <fieldset class="cbx" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:12px"><legend>العقد</legend>
     ${lab('نوع العقد', sel('hsCt', [['fixed', 'محدد المدة'], ['indef', 'غير محدد المدة']], r.contractType))}${lab('بداية العقد / مباشرة العمل', field('hsCs', r.contractStart, 'date'))}${lab('نهاية العقد (للمحدد المدة)', field('hsCe', r.contractEnd, 'date'))}${lab('مدة التجربة (يوم) — حتى 180', field('hsPd', r.probDays, 'number', 'min="0" max="180"'))}${lab('رصيد الإجازة السنوية الافتتاحي (يوم)', field('hsLo', r.leaveOpen || '', 'number', 'step="any"'))}${lab('تاريخ الرصيد الافتتاحي (يبدأ الاحتساب منه)', field('hsLfrom', r.leaveFrom, 'date'))}</fieldset>
    <fieldset class="cbx" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:12px"><legend>بيانات الصرف (حماية الأجور)</legend>${lab('رمز البنك', field('hsBank', r.bank, 'text', 'placeholder="مثال: RJHI"'))}${lab('رقم الآيبان', field('hsIban', r.iban, 'text', 'placeholder="SA…" dir="ltr" style="text-align:left"'))}</fieldset>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">${edit ? '<button class="btn" data-hs="saveFile">حفظ الملف</button>' : ''}<button class="btn g" data-hs="sel" data-k="">إغلاق</button></div>
    <div class="grid two" style="margin-top:16px"><div class="card" style="background:var(--line2)"><h3>التأمينات الاجتماعية (الآن)</h3><table class="stack"><tbody><tr><td>الأجر الخاضع للاشتراك</td><td>${sarf(g.wage)}</td></tr><tr><td>نسبة الموظف</td><td>${g.empPct.toFixed(2)}% = ${sarf(g.emp)}</td></tr><tr><td>نسبة صاحب العمل</td><td>${g.erPct.toFixed(2)}% = ${sarf(g.er)}</td></tr></tbody></table><p style="font-size:12.5px;color:var(--mute)">${r.nat === 'SA' ? 'سعودي: معاش + ساند + أخطار مهنية.' : 'غير سعودي: أخطار مهنية فقط على صاحب العمل، ولا خصم من الموظف.'}</p></div>
    <div class="card" style="background:var(--line2)"><h3>التجربة والخدمة</h3><table class="stack"><tbody><tr><td>مباشرة العمل</td><td>${esc(j || '—')}</td></tr><tr><td>نهاية التجربة</td><td>${esc(pe || '—')} ${pe ? dl(daysTo(pe)) : ''}</td></tr><tr><td>مدة الخدمة</td><td>${j ? (() => { const s = serviceOf(j, today0); return `${s.y} سنة و${s.m} شهر و${s.d} يوم`; })() : '—'}</td></tr></tbody></table></div></div>
    <div class="card scroll" style="margin-top:16px"><h3>الإنذارات والجزاءات التأديبية</h3>${(r.penalties || []).length ? `<table class="stack"><thead><tr><th>التاريخ</th><th>النوع</th><th>التفاصيل</th><th>مبلغ الحسم</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>${r.penalties.map((x, i) => `<tr><td data-l="التاريخ">${esc(x.date)}</td><td data-l="النوع">${esc(x.type)}</td><td data-l="التفاصيل">${esc(x.note || '')}</td><td data-l="الحسم">${x.amt ? sarf(x.amt) : '—'}</td>${edit ? `<td><button class="btn g" data-hs="delPen" data-i="${i}">حذف</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد جزاءات.</div>'}
     ${edit ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px">${lab('التاريخ', field('hsPd1', today0, 'date'))}${lab('النوع', sel('hsPt', [['إنذار كتابي', 'إنذار كتابي'], ['غرامة', 'غرامة'], ['حسم أجر عن الغياب', 'حسم أجر عن الغياب'], ['إيقاف عن العمل', 'إيقاف عن العمل']], 'إنذار كتابي'))}${lab('مبلغ الحسم (ر.س)', field('hsPa', '', 'number', 'step="any"'))}${lab('التفاصيل', field('hsPn', ''))}</div><div style="margin-top:10px"><button class="btn" data-hs="addPen">إضافة</button></div><p style="font-size:12.5px;color:var(--mute)">يجب أن يستند الجزاء إلى لائحة تنظيم العمل المعتمدة وأن يُسمَع العامل قبل توقيعه، ويُراجَع مع المختص قبل الحسم من الأجر.</p>` : ''}</div></div>`;
  }
  return head('ملفات الموظفين (السعودية)', 'بيانات الأجور والعقد والتأمينات لموظفي المملكة، وأساس حساب نهاية الخدمة والرواتب.') + (HS.err ? `<div class="note">${esc(HS.err)}</div>` : '') + list + ed + add;
}

// ---------- الصفحة 3: الإجازات ----------
function leaveCalc(p) {
  const r = rec(p.key), j = joinOf(p, r), t0 = today();
  const lf = r.leaveFrom && r.leaveFrom > j ? r.leaveFrom : j, acc = j ? r2(annualAccrued(j, t0) - annualAccrued(j, lf)) : 0, taken = (r.leaves || []).filter(x => x.type === 'annual' && x.from >= (lf || '')).reduce((s, x) => s + num(x.days), 0);
  const bal = r2(acc + num(r.leaveOpen) - taken);
  let ys = j || t0; while (j && diffDays(ys, t0) >= 365) ys = addDays(ys, 365);
  const sick = (r.leaves || []).filter(x => x.type === 'sick' && x.from >= ys).reduce((s, x) => s + num(x.days), 0);
  return { r, j, acc, taken, bal, sick, st: sickTiers(sick), ent: j ? annualDays(j, t0) : 21, wage: tot(r) };
}
function pageLeave() {
  const w = ensure('الإجازات النظامية'); if (w) return w;
  const P = sa(), edit = canEdit(), t0 = today(); if (!HS.lvEmp && P[0]) HS.lvEmp = P[0].key;
  const tbl = P.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الاستحقاق السنوي</th><th>المتراكم</th><th>المستخدم</th><th>الرصيد</th><th>قيمة الرصيد</th><th>مرضية هذه السنة</th></tr></thead><tbody>${P.map(p => { const c = leaveCalc(p); return `<tr><td data-l="الموظف"><b>${esc(p.name)}</b></td><td data-l="الاستحقاق">${c.ent} يومًا</td><td data-l="المتراكم">${c.acc.toFixed(1)}</td><td data-l="المستخدم">${c.taken}</td><td data-l="الرصيد"><b>${c.bal.toFixed(1)}</b> ${c.bal < 0 ? '<span class="tag warn">سالب</span>' : ''}</td><td data-l="القيمة">${c.wage ? sarf(c.bal * c.wage / 30) : '—'}</td><td data-l="المرضية">${c.sick} يوم</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">لا يوجد موظفون سعوديون بعد.</div>';
  const cur = P.find(p => p.key === HS.lvEmp), c = cur ? leaveCalc(cur) : null;
  const form = edit && cur ? `<div class="card" style="margin-top:16px"><h3>تسجيل إجازة</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">${lab('الموظف', `<select id="hsLe" style="${inp}">${P.map(p => `<option value="${esc(p.key)}" ${p.key === HS.lvEmp ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`)}${lab('نوع الإجازة', sel('hsLt', LEAVES.map(x => [x[0], x[1]]), 'annual'))}${lab('من', field('hsLf', t0, 'date'))}${lab('إلى', field('hsLto', t0, 'date'))}${lab('عدد الأيام (يُحتسب تلقائيًا إن تُرك فارغًا)', field('hsLd', '', 'number', 'step="any"'))}${lab('ملاحظة', field('hsLn', ''))}</div><div style="margin-top:10px"><button class="btn" data-hs="addLeave">تسجيل</button></div></div>` : '';
  const hist = cur ? `<div class="card scroll" style="margin-top:16px"><h3>سجل إجازات ${esc(cur.name)}</h3>${(c.r.leaves || []).length ? `<table class="stack"><thead><tr><th>النوع</th><th>من</th><th>إلى</th><th>الأيام</th><th>الأجر</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>${c.r.leaves.map((x, i) => `<tr><td data-l="النوع">${esc((LEAVES.find(l => l[0] === x.type) || [0, x.type])[1])}</td><td data-l="من">${esc(x.from)}</td><td data-l="إلى">${esc(x.to)}</td><td data-l="الأيام">${x.days}</td><td data-l="الأجر">${x.type === 'unpaid' ? 'بلا أجر' : '—'}${x.note ? '<br><small>' + esc(x.note) + '</small>' : ''}</td>${edit ? `<td><button class="btn g" data-hs="delLeave" data-i="${i}">حذف</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد إجازات مسجّلة.</div>'}
   <p style="margin-top:10px;font-size:13px">المرضية في سنة الخدمة الحالية: ${c.st.full} يوم بأجر كامل، ${c.st.three} يوم بثلاثة أرباع الأجر، ${c.st.none} يوم بلا أجر${c.st.over ? `، <b style="color:#b91c1c">و${c.st.over} يوم تتجاوز الحد النظامي (120 يومًا)</b>` : ''}.</p></div>` : '';
  const ref = `<div class="card" style="margin-top:16px"><h3>الإجازات النظامية (نظام العمل)</h3><table class="stack"><thead><tr><th>الإجازة</th><th>الحكم</th></tr></thead><tbody>${LEAVES.map(l => `<tr><td data-l="الإجازة">${l[1]}</td><td data-l="الحكم">${l[2]}</td></tr>`).join('')}</tbody></table><p style="font-size:12.5px;color:var(--mute)">يُدفع أجر الإجازة السنوية مقدمًا، ويُصرف عن الرصيد غير المستخدم بدل نقدي عند انتهاء الخدمة. تُراجَع الشروط الدقيقة (مثل إجازة الحج ورمضان) مع المختص.</p></div>`;
  return head('الإجازات النظامية', 'أرصدة الإجازات السنوية والمرضية للموظفين في المملكة وفق نظام العمل.') + (HS.err ? `<div class="note">${esc(HS.err)}</div>` : '') + `<div class="card scroll">${tbl}</div>` + form + hist + ref;
}

// ---------- الصفحة 4: نهاية الخدمة ----------
function pageEos() {
  const w = ensure('نهاية الخدمة والتسوية'); if (w) return w;
  const P = sa(), E = HS.eos, t0 = today(); if (!E.end) E.end = t0;
  const p = P.find(x => x.key === E.emp), r = p ? rec(p.key) : null;
  const wage = E.wage !== '' ? num(E.wage) : (r ? tot(r) : 0), start = E.start || (p ? joinOf(p, r) : '');
  const mode = (TERM.find(t => t[0] === E.mode) || TERM[0])[2];
  let out = '';
  if (start && wage > 0 && E.end >= start) {
    const a = eosAward(wage, start, E.end, mode), lc = p ? leaveCalc(p) : null, leavePay = lc ? r2(Math.max(0, lc.bal) * wage / 30) : 0;
    const total = r2(a.due + leavePay), why = E.mode === 'probation' ? 'لا تُستحق مكافأة عند إنهاء العقد في فترة التجربة.' : E.mode === 'art80' ? 'لا تُستحق المكافأة عند الفسخ لأحد أسباب المادة 80.' : mode === 'resign' ? `الاستقالة: ${a.factor === 0 ? 'لا مكافأة لمن خدمته أقل من سنتين' : a.factor === 1 ? 'المكافأة كاملة (10 سنوات فأكثر)' : a.factor > 0.5 ? 'ثلثا المكافأة (من 5 إلى أقل من 10 سنوات)' : 'ثلث المكافأة (من سنتين إلى أقل من 5 سنوات)'}.` : 'تُستحق المكافأة كاملة.';
    out = `<div class="card" style="margin-top:16px"><h3>نتيجة الحساب</h3><table class="stack"><tbody>
     <tr><td>مدة الخدمة</td><td>${a.y} سنة و${a.m} شهر و${a.d} يوم (${a.years.toFixed(3)} سنة)</td></tr>
     <tr><td>الأجر المعتمد للحساب (شهريًا)</td><td>${sarf(wage)}</td></tr>
     <tr><td>نصف شهر عن كل سنة من أول 5 سنوات</td><td>${sarf(a.firstPart)}</td></tr>
     <tr><td>شهر كامل عن كل سنة بعد الخمس</td><td>${sarf(a.restPart)}</td></tr>
     <tr><td>المكافأة قبل أحكام السبب</td><td>${sarf(a.full)}</td></tr>
     <tr><td>المكافأة المستحقة</td><td><b>${sarf(a.due)}</b> <small style="color:var(--mute)">${esc(why)}</small></td></tr>
     ${p ? `<tr><td>بدل الإجازة السنوية المتبقية (${lc.bal.toFixed(1)} يومًا)</td><td>${sarf(leavePay)}</td></tr>` : ''}
     <tr><td><b>إجمالي المستحقات النهائية</b></td><td><b style="font-size:17px">${sarf(total)}</b></td></tr></tbody></table>
     <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-hs="printEos">طباعة مخالصة نهاية الخدمة</button></div>
     <p style="font-size:12.5px;color:var(--mute)">يُحتسب الأجر على آخر أجر للعامل شاملًا البدلات الثابتة. أي رواتب مستحقة أو سلف أو خصومات نظامية تُضاف أو تُخصم في المخالصة النهائية. يجب صرف المستحقات خلال 7 أيام من انتهاء العلاقة العمالية (أو 14 يومًا عند ترك العامل بلا إشعار)، وتُراجع الحالات الخاصة مع المختص.</p></div>`;
  }
  return head('نهاية الخدمة والتسوية', 'حساب مكافأة نهاية الخدمة وفق المادتين 84 و85 من نظام العمل، والمستحقات النهائية.') + `<div class="card"><h3>بيانات الحساب</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
   ${lab('الموظف', `<select id="hsEe" style="${inp}"><option value="">— إدخال يدوي —</option>${P.map(x => `<option value="${esc(x.key)}" ${x.key === E.emp ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
   ${lab('بداية الخدمة', field('hsEs', start, 'date'))}${lab('نهاية الخدمة', field('hsEd', E.end, 'date'))}${lab('الأجر الشهري الأخير (ر.س)', field('hsEw', wage || '', 'number', 'step="any"'))}
   ${lab('سبب انتهاء العلاقة', `<select id="hsEm" style="${inp}">${TERM.map(t => `<option value="${t[0]}" ${t[0] === E.mode ? 'selected' : ''}>${esc(t[1])}</option>`).join('')}</select>`)}</div>
   <div style="margin-top:12px"><button class="btn" data-hs="calcEos">احتساب</button></div></div>${out || '<div class="note" style="margin-top:16px">أدخل بداية الخدمة والأجر لعرض النتيجة.</div>'}`;
}

// ---------- الصفحة 5: الرواتب وحماية الأجور ----------
function payRows(m) {
  const S = HS.set, P0 = HS.pays[m] || { items: {} }, d1 = m + '-28';
  return sa().map(p => {
    const r = rec(p.key), it = (P0.items || {})[p.key] || {}, g = gosi(r, d1, S), total = tot(r);
    const ot = overtimePay(total, r.basic, it.ot), abs = r2(total / 30 * num(it.abs)), emp = r.nat === 'SA' ? g.emp : 0;
    const gross = r2(total + ot + num(it.bonus)), ded = r2(emp + abs + num(it.ded)), net = r2(gross - ded);
    const warn = []; if (!validIban(r.iban)) warn.push('آيبان غير صحيح'); if (!r.nid) warn.push('لا يوجد رقم هوية'); if (gross > 0 && ded / gross > 0.5) warn.push('الخصومات تتجاوز 50%'); if (!total) warn.push('لا يوجد أجر');
    return { p, r, it, g, total, ot, abs, emp, gross, ded, net, warn };
  });
}
function pageWps() {
  const w = ensure('مسير الرواتب وحماية الأجور'); if (w) return w;
  if (!HS.month) HS.month = today().slice(0, 7);
  const m = HS.month, S = HS.set, P0 = HS.pays[m] || { items: {} }, rows = payRows(m), edit = canEdit() && P0.status !== 'approved', ap = N.lv('hr') >= 3;
  const nx = (() => { const d = new Date(m + '-01T00:00:00'); d.setMonth(d.getMonth() + 1); return iso(d).slice(0, 7) + '-' + String(S.payDay).padStart(2, '0'); })();
  const sum = k => rows.reduce((s, x) => s + x[k], 0), er = rows.reduce((s, x) => s + x.g.er, 0), bad = rows.filter(x => x.warn.length);
  const cell = (k, f, v) => edit ? `<input class="pin" inputmode="decimal" data-hspay="${esc(k)}:${f}" value="${v ? esc(v) : ''}" placeholder="0" style="width:84px">` : (v ? fmt(v) : '—');
  return head('مسير الرواتب وحماية الأجور', 'مسير شهري لموظفي المملكة مع الاستقطاعات النظامية، وملف الصرف الجاهز لرفعه على منصة مدد.') + (HS.err ? `<div class="note">${esc(HS.err)}</div>` : '') + `
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px"><select id="hsM" style="${inp};width:auto;min-height:42px;font-weight:600">${N.lastMonths(24).reverse().map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${N.mLabel(x, 1)}</option>`).join('')}</select><span class="tag ${P0.status === 'approved' ? 'ok' : 'warn'}">${P0.status === 'approved' ? 'معتمد — ' + esc(P0.approvedBy || '') : 'مسودة'}</span><span class="tag">آخر موعد لإيداع الأجور: ${esc(nx)}</span></div>
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="card kpi hero"><div class="l">صافي الرواتب</div><div class="v">${fmt(sum('net'))}</div></div><div class="card kpi"><div class="l">إجمالي الاستحقاقات</div><div class="v">${fmt(sum('gross'))}</div></div><div class="card kpi"><div class="l">استقطاع التأمينات من الموظفين</div><div class="v">${fmt(sum('emp'))}</div></div><div class="card kpi"><div class="l">حصة صاحب العمل في التأمينات</div><div class="v">${fmt(er)}</div></div></div>
  ${bad.length ? `<div class="note" style="margin-top:16px"><b>ملاحظات تمنع أو تعرقل الرفع على مدد:</b><br>${bad.map(x => esc(x.p.name) + ': ' + x.warn.join('، ')).join('<br>')}</div>` : ''}
  <div class="card scroll" style="margin-top:16px">${rows.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الأساسي</th><th>السكن</th><th>أخرى</th><th>ساعات إضافية</th><th>مكافآت</th><th>أيام غياب</th><th>خصم آخر</th><th>التأمينات</th><th>الصافي</th><th></th></tr></thead><tbody>${rows.map(x => `<tr><td data-l="الموظف"><b>${esc(x.p.name)}</b>${x.warn.length ? '<br><span class="tag warn">' + x.warn.length + ' ملاحظة</span>' : ''}</td><td data-l="الأساسي">${fmt(num(x.r.basic))}</td><td data-l="السكن">${fmt(num(x.r.housing))}</td><td data-l="أخرى">${fmt(num(x.r.other))}</td><td data-l="ساعات إضافية">${cell(x.p.key, 'ot', x.it.ot)}${x.ot ? '<br><small>' + fmt(x.ot) + '</small>' : ''}</td><td data-l="مكافآت">${cell(x.p.key, 'bonus', x.it.bonus)}</td><td data-l="أيام غياب">${cell(x.p.key, 'abs', x.it.abs)}${x.abs ? '<br><small>' + fmt(x.abs) + '</small>' : ''}</td><td data-l="خصم آخر">${cell(x.p.key, 'ded', x.it.ded)}</td><td data-l="التأمينات">${fmt(x.emp)}</td><td data-l="الصافي"><b>${fmt(x.net)}</b></td><td><button class="btn g" data-hs="slip" data-k="${esc(x.p.key)}">قسيمة</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا يوجد موظفون سعوديون في المسير.</div>'}
   <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">${edit && rows.length ? '<button class="btn" data-hs="savePay">حفظ المسودة</button>' : ''}${ap && rows.length && P0.status !== 'approved' ? '<button class="btn g" data-hs="apprPay">اعتماد المسير</button>' : ''}${rows.length ? '<button class="btn g" data-hs="csvWps">تنزيل ملف الأجور (CSV)</button><button class="btn g" data-hs="slipAll">قسائم الجميع</button>' : ''}</div>
   <p style="font-size:12.5px;color:var(--mute);margin-top:10px">الساعة الإضافية = أجر الساعة + 50% من أجر الساعة الأساسي (أجر الساعة = الأجر الشهري ÷ 30 ÷ 8). الغياب بلا أجر يُخصم بنسبة الأجر ÷ 30 لكل يوم. يُرفع ملف الأجور على منصة مدد قبل موعد الصرف بيوم عمل على الأقل، ويؤكد العامل استلام الراتب عبر المنصة. يجب ألا تتجاوز الخصومات من الأجر الحدود النظامية.</p></div>`;
}
function slipHtml(x, m) {
  return `<h1>قسيمة راتب — ${esc(N.mLabel(m, 1))}</h1><p class="m">${esc(N.coName(x.p.co))}</p><table><tr><th>الموظف</th><td>${esc(x.p.name)}</td><th>رقم الهوية / الإقامة</th><td>${esc(x.r.nid || '—')}</td></tr></table>
  <h2>الاستحقاقات</h2><table><tr><td>الأجر الأساسي</td><td>${fmt(num(x.r.basic))}</td></tr><tr><td>بدل السكن</td><td>${fmt(num(x.r.housing))}</td></tr><tr><td>بدلات أخرى</td><td>${fmt(num(x.r.other))}</td></tr><tr><td>العمل الإضافي</td><td>${fmt(x.ot)}</td></tr><tr><td>مكافآت</td><td>${fmt(num(x.it.bonus))}</td></tr><tr><th>إجمالي الاستحقاقات</th><th>${fmt(x.gross)}</th></tr></table>
  <h2>الخصومات</h2><table><tr><td>اشتراك التأمينات الاجتماعية</td><td>${fmt(x.emp)}</td></tr><tr><td>خصم أيام الغياب</td><td>${fmt(x.abs)}</td></tr><tr><td>خصومات أخرى</td><td>${fmt(num(x.it.ded))}</td></tr><tr><th>إجمالي الخصومات</th><th>${fmt(x.ded)}</th></tr></table>
  <h2>صافي الراتب: ${fmt(x.net)} ريال سعودي</h2><div class="f"><span>توقيع الموظف: ____________</span><span>اعتماد الإدارة: ____________</span></div>`;
}

// ---------- الأحداث ----------
const val = id => { const e = $(id); return e ? e.value : ''; };
async function act(b) {
  const a = b.dataset.hs, S = HS.set;
  try {
    if (a === 'sel') { HS.sel = b.dataset.k; N.render(); return; }
    if (a === 'addSa') {
      const k = val('hsAddK'), p = N.people().find(x => x.key === k); if (!p) return; const old = N.HR.map[k] || {};
      const rc = { ...old, acc: k, empId: p.crm ? p.e.id : p.x.id, name: p.name, co: p.co, country: 'SA', cur: 'SAR', updatedAt: Date.now(), updatedBy: N.ME.name };
      await N.setDoc(N.doc(N.col('adm_hr'), k), rc); N.HR.map[k] = rc; N.audit('إدراج ' + p.name + ' ضمن موظفي المملكة'); HS.sel = k; N.alertMsg('أُدرج الموظف', true); N.render(); return;
    }
    if (a === 'saveFile') {
      const k = HS.sel, p = sa().find(x => x.key === k); if (!p) return; const o = rec(k);
      const iban = val('hsIban').replace(/\s/g, '').toUpperCase(), pd = Math.min(180, Math.max(0, num(val('hsPd'))));
      if (iban && !validIban(iban)) { N.alertMsg('رقم الآيبان يجب أن يبدأ بـ SA ويتكون من 24 خانة'); return; }
      const nid = val('hsNid').trim(); if (nid && !/^\d{10}$/.test(nid)) { N.alertMsg('رقم الهوية أو الإقامة يتكون من 10 أرقام'); return; }
      if (val('hsCt') === 'fixed' && val('hsCe') && val('hsCs') && val('hsCe') < val('hsCs')) { N.alertMsg('نهاية العقد قبل بدايته'); return; }
      const r = { ...o, nat: val('hsNat'), sys: val('hsSys'), nid, muslim: val('hsMus') === '1', basic: num(val('hsBasic')), housing: num(val('hsHouse')), other: num(val('hsOther')), contractType: val('hsCt'), contractStart: val('hsCs'), contractEnd: val('hsCt') === 'fixed' ? val('hsCe') : '', probDays: pd, leaveOpen: num(val('hsLo')), leaveFrom: val('hsLfrom'), bank: val('hsBank').trim().toUpperCase(), iban };
      await saveRec(k, r); N.audit('تحديث ملف الموظف السعودي ' + p.name); N.alertMsg('حُفظ الملف', true); N.render(); return;
    }
    if (a === 'addPen') { const k = HS.sel, o = rec(k); o.penalties = [...(o.penalties || []), { date: val('hsPd1'), type: val('hsPt'), amt: num(val('hsPa')), note: val('hsPn').trim() }]; await saveRec(k, o); N.render(); return; }
    if (a === 'delPen') { const k = HS.sel, o = rec(k); o.penalties = (o.penalties || []).filter((_, i) => i !== +b.dataset.i); await saveRec(k, o); N.render(); return; }
    if (a === 'addLeave') {
      const k = val('hsLe'), o = rec(k), f = val('hsLf'), t = val('hsLto'); if (!f || !t || t < f) { N.alertMsg('تحقق من تاريخي الإجازة'); return; }
      const days = val('hsLd') !== '' ? num(val('hsLd')) : diffDays(f, t) + 1, type = val('hsLt');
      if (type === 'annual') { const c = leaveCalc({ key: k }); if (days > c.bal + 0.001) { N.alertMsg(`الرصيد المتاح ${c.bal.toFixed(1)} يومًا فقط`); return; } }
      o.leaves = [...(o.leaves || []), { type, from: f, to: t, days, note: val('hsLn').trim() }].sort((x, y) => x.from < y.from ? -1 : 1); HS.lvEmp = k;
      await saveRec(k, o); N.audit('تسجيل إجازة لموظف'); N.alertMsg('سُجّلت الإجازة', true); N.render(); return;
    }
    if (a === 'delLeave') { const k = HS.lvEmp, o = rec(k); o.leaves = (o.leaves || []).filter((_, i) => i !== +b.dataset.i); await saveRec(k, o); N.render(); return; }
    if (a === 'calcEos') { readEos(); N.render(); return; }
    if (a === 'printEos') {
      readEos(); const E = HS.eos, p = sa().find(x => x.key === E.emp), r = p ? rec(p.key) : null, wage = E.wage !== '' ? num(E.wage) : (r ? tot(r) : 0), start = E.start || (p ? joinOf(p, r) : '');
      const t = TERM.find(x => x[0] === E.mode) || TERM[0], a1 = eosAward(wage, start, E.end, t[2]), lc = p ? leaveCalc(p) : null, lp = lc ? r2(Math.max(0, lc.bal) * wage / 30) : 0;
      printDoc('مخالصة نهاية الخدمة', `<h1>مخالصة مستحقات نهاية الخدمة</h1><table><tr><th>الموظف</th><td>${esc(p ? p.name : '—')}</td><th>تاريخ المباشرة</th><td>${esc(start)}</td></tr><tr><th>نهاية الخدمة</th><td>${esc(E.end)}</td><th>سبب الإنهاء</th><td>${esc(t[1])}</td></tr></table><table><tr><th>البند</th><th>المبلغ (ر.س)</th></tr><tr><td>مدة الخدمة: ${a1.y} سنة و${a1.m} شهر و${a1.d} يوم</td><td></td></tr><tr><td>الأجر الشهري المعتمد</td><td>${fmt(wage)}</td></tr><tr><td>مكافأة نهاية الخدمة المستحقة</td><td>${fmt(a1.due)}</td></tr><tr><td>بدل الإجازة السنوية المتبقية</td><td>${fmt(lp)}</td></tr><tr><th>الإجمالي</th><th>${fmt(r2(a1.due + lp))}</th></tr></table><p>أقرّ أنا الموقّع أدناه باستلام المبالغ المذكورة أعلاه، وأن ما عداها من الأجور المستحقة يُسوّى بحسب كشف الحساب النهائي.</p><div class="f"><span>توقيع الموظف: ____________</span><span>اعتماد الإدارة: ____________</span></div>`); return;
    }
    if (a === 'saveSet') {
      const n = { ...S }; Object.keys(DEFS).forEach(k => { const v = val('hsS_' + k); n[k] = k === 'newStart' ? (v || DEFS.newStart) : num(v); });
      await N.setDoc(N.doc(N.col('adm_hrsa'), '__settings'), { ...n, updatedAt: Date.now() }); HS.set = n; N.audit('تعديل إعدادات الموارد البشرية السعودية'); N.alertMsg('حُفظت الإعدادات', true); N.render(); return;
    }
    if (a === 'savePay' || a === 'apprPay') {
      const m = HS.month, P0 = HS.pays[m] || { items: {} }; const doc = { ...P0, month: m, items: readPay(P0), updatedAt: Date.now(), updatedBy: N.ME.name };
      if (a === 'apprPay') { const bad = payRows(m).filter(x => x.warn.some(w => !w.startsWith('الخصومات'))); if (bad.length) { N.alertMsg('لا يمكن الاعتماد قبل استكمال بيانات: ' + bad.map(x => x.p.name).join('، ')); return; } doc.status = 'approved'; doc.approvedBy = N.ME.name; }
      await N.setDoc(N.doc(N.col('adm_hrsa'), 'pay_' + m), doc); HS.pays[m] = doc; N.audit((a === 'apprPay' ? 'اعتماد' : 'حفظ') + ' مسير رواتب المملكة ' + m); N.alertMsg(a === 'apprPay' ? 'اعتُمد المسير' : 'حُفظت المسودة', true); N.render(); return;
    }
    if (a === 'csvWps') {
      const m = HS.month, rows = payRows(m), q = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
      const head1 = ['اسم الموظف', 'رقم الهوية / الإقامة', 'رمز البنك', 'رقم الآيبان', 'الراتب الأساسي', 'بدل السكن', 'دخل آخر', 'إجمالي الخصومات', 'صافي الراتب'];
      const csv = '﻿' + [head1, ...rows.map(x => [x.p.name, x.r.nid, x.r.bank, x.r.iban, r2(x.r.basic), r2(x.r.housing), r2(num(x.r.other) + x.ot + num(x.it.bonus)), x.ded, x.net])].map(l => l.map(q).join(',')).join('\r\n');
      const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), el = document.createElement('a'); el.href = u; el.download = 'wps-' + m + '.csv'; document.body.appendChild(el); el.click(); setTimeout(() => { URL.revokeObjectURL(u); el.remove(); }, 500); return;
    }
    if (a === 'slip') { const x = payRows(HS.month).find(y => y.p.key === b.dataset.k); if (x) printDoc('قسيمة راتب', slipHtml(x, HS.month)); return; }
    if (a === 'slipAll') { printDoc('قسائم الرواتب', payRows(HS.month).map(x => `<div style="page-break-after:always">${slipHtml(x, HS.month)}</div>`).join('')); return; }
  } catch (e) { N.alertMsg('تعذّر تنفيذ العملية: ' + (e?.code || e?.message || '')); }
}
function readEos() { const E = HS.eos; E.emp = val('hsEe'); E.start = val('hsEs'); E.end = val('hsEd'); E.mode = val('hsEm'); E.wage = val('hsEw'); }
function readPay(P0) {
  const items = JSON.parse(JSON.stringify(P0.items || {}));
  document.querySelectorAll('[data-hspay]').forEach(i => { const [k, f] = i.dataset.hspay.split(':'); (items[k] = items[k] || {})[f] = num(i.value); });
  return items;
}

export function init(NG) {
  N = NG; ({ esc, fmt, inp, $ } = N);
  const P = N.PAGES; P.push(['hr_sa', 'لوحة الامتثال والسعودة', 'perms'], ['hr_file', 'ملفات الموظفين (السعودية)', 'team'], ['hr_leave', 'الإجازات النظامية', 'req'], ['hr_eos', 'نهاية الخدمة والتسوية', 'money'], ['hr_wps', 'مسير الرواتب وحماية الأجور', 'pay']);
  N.V.hr_sa = pageCompliance; N.V.hr_file = pageFiles; N.V.hr_leave = pageLeave; N.V.hr_eos = pageEos; N.V.hr_wps = pageWps;
  N.onApproved = async r => {
    const ty = { 'إجازة سنوية': 'annual', 'إجازة طارئة': 'annual', 'إجازة مرضية': 'sick' }[r.type];
    if (!ty || !r.from || !r.to || r.to < r.from) return '';
    if (!N.HR.map) await N.loadHr(); if (!HS.map) await load();
    if ((N.HR.map[r.acc] || {}).country !== 'SA') return '';
    const o = rec(r.acc), days = diffDays(r.from, r.to) + 1;
    if ((o.leaves || []).some(x => x.reqId === r.id)) return '';
    const bal = ty === 'annual' ? leaveCalc({ key: r.acc }).bal : null;
    o.leaves = [...(o.leaves || []), { type: ty, from: r.from, to: r.to, days, note: 'من طلب معتمد', reqId: r.id }].sort((x, y) => x.from < y.from ? -1 : 1);
    await saveRec(r.acc, o);
    return 'وسُجّلت ' + days + ' يومًا في رصيد الإجازات' + (bal !== null && days > bal ? ' (تنبيه: تتجاوز الرصيد المتاح ' + bal.toFixed(1) + ')' : '');
  };
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-hs]'); if (b) act(b); });
  document.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'hsM') { HS.month = t.value; N.render(); }
    else if (t.id === 'hsLe') { HS.lvEmp = t.value; N.render(); }
    else if (t.id === 'hsEe') { readEos(); const p = sa().find(x => x.key === HS.eos.emp); HS.eos.wage = ''; HS.eos.start = ''; N.render(); }
  });
}
