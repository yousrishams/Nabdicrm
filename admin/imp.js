// وحدة الاستيراد والتخليص الجمركي — ملف شحنة موحّد يسير على المراحل الثماني لدليل الإجراءات: المتطلبات، والمستندات، والنماذج، والتكلفة، والتنبيهات.
// تخزَّن السجلات في مجموعة adm_docs بالحقل erp = imp_ship أو imp_set، وتبقى خارج أرشيف المستندات الذكية.
// القواعد في imp-rules.js، والنماذج في imp-forms.js.
import { query, where, getStorage, storageRef, uploadBytesResumable, getDownloadURL } from '../firebase-11.6.1-b3.bundle.js';
import { STG, STG_DONE, STEPS, mig, LINES, SRC, DUTY_HINT, FACTS, PARAMS, SETUP, SETST, RULES, setRules, param, lineName, reqFor, formsOf, setupFor, storageCost, OLD_CHK, howOf } from './imp-rules.js?v=20261226b';
import * as F from './imp-forms.js?v=20261226b';
import * as G from './imp-guide.js?v=20261226b';
export { STG, LINES, SETUP, SETST, mig, setRules, RULES, storageCost, F, G };
let N, esc, $, inp, fmt, sar;
const head = (t, p) => `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`;

// ---------- ثوابت ----------
export const MODES = { sea: 'بحري', air: 'جوي', land: 'بري' };
export const CURS = ['SAR', 'USD', 'EUR', 'AED', 'GBP', 'CNY', 'JPY', 'KRW', 'EGP'];
export const FEES = [['cust', 'مقابل الخدمات الجمركية الفعلي (إن اختلف عن المحسوب)'], ['clear', 'أتعاب المخلص'], ['reg', 'الشهادات والمنصات'], ['port', 'الميناء والمناولة'], ['insp', 'المعاينة وسحب العينات'], ['do', 'إذن التسليم ورسوم شركة الشحن'], ['inland', 'النقل إلى المستودع'], ['stor', 'التخزين والتأخير'], ['bank', 'الرسوم البنكية والتحويل']];
export const DOCK = ['فاتورة تجارية', 'بوليصة شحن', 'قائمة تعبئة', 'شهادة منشأ', 'شهادة مطابقة', 'تفويض من العلامة التجارية', 'شهادة التصنيع الجيد', 'إذن التسويق', 'إقرار مطابقة', 'بطاقة اقتصاد الوقود', 'وثيقة تأمين', 'تقرير تحليل', 'إقرار جمركي', 'فاتورة جمركية', 'إيصال سداد', 'إذن تسليم', 'أخرى'];
const READ_KINDS = ['فاتورة تجارية', 'بوليصة شحن', 'شهادة منشأ', 'قائمة تعبئة', 'وثيقة تأمين', 'شهادة مطابقة', 'تقرير تحليل', 'تفويض من العلامة التجارية', 'إقرار جمركي', 'فاتورة جمركية', 'إيصال سداد'];
const DOCN = { 'تفويض من العلامة التجارية': 'خطاب التفويض', 'إقرار جمركي': 'البيان الجمركي' };
const docN = k => DOCN[k] || k;
export const PAYMODES = ['سداد عند الإفراج', 'تأجيل 30 يومًا بضمان بنكي', 'تأجيل 30 يومًا بعد تقديم البيان'];
const PAYN = { 'سداد عند الإفراج': 'سداد إلكتروني قبل الفسح', 'تأجيل 30 يومًا بضمان بنكي': 'تأجيل بموافقة الهيئة (بضمان بنكي)', 'تأجيل 30 يومًا بعد تقديم البيان': 'تأجيل بموافقة الهيئة (بعد تقديم البيان)' };
export const VATMODES = [['border', 'تُسدَّد مع الجمارك قبل الفسح'], ['return', 'يُبلَّغ عنها في الإقرار الضريبي (بموافقة الهيئة)']];

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const DAY = 864e5;
const dd = s => (s ? new Date(s + 'T00:00:00') : null);
const diff = (a, b) => Math.round((dd(a) - dd(b)) / DAY);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (s, n) => { const [y, m, d] = s.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1, 12)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(d, last)); return t.toISOString().slice(0, 10); };
const nDays = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n >= 3 && n <= 10 ? n + ' أيام' : n + ' يومًا';
// ما تحتاجه الدوال النقية من خارج الشحنة: تأسيس الشركة، وصفقة السيارات المرتبطة
export const ENV = { setup: () => null, deal: () => null };
const facts = x => x.facts || {};
export const vinList = x => String(x.vins || '').split(/[\s,،]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
export const paysOf = x => { const d = x.deal && ENV.deal(x.deal); return d ? (d.x.pays || []).map(p => ({ t: p.kind === 'adv' ? 'دفعة مقدمة' : 'دفعة نهائية', amt: p.amt, date: p.date, st: 'مدفوع' })) : x.pays || []; };

// ---------- الحسابات (دوال نقية) ----------
export function calcShip(x) {
  const L = x.lines || [], rate = x.cur === 'SAR' ? 1 : num(x.fx);
  const goods = L.reduce((a, l) => a + num(l.q) * num(l.up), 0), goodsS = goods * rate;
  const pre = num(x.freight) + num(x.insurance) + num(x.otherPre), cif = goodsS + pre;
  let duty = 0, missDuty = 0;
  const rows = L.map(l => {
    const g = num(l.q) * num(l.up) * rate, share = goodsS > 0 ? g / goodsS : 0, lc = g + pre * share, d = lc * num(l.duty) / 100;
    if (!has(l.duty) && num(l.q) * num(l.up) > 0) missDuty++;
    duty += d; return { g, share, cif: lc, duty: d, q: num(l.q), sp: num(l.sp) };
  });
  const rt = x.rt || {}, P = k => has(rt[k]) ? num(rt[k]) : param(k);
  const svcCalc = cif > 0 ? Math.min(Math.max(cif * P('svcPct') / 100, P('svcMin')), P('svcMax')) : 0, svc = has((x.fees || {}).cust) ? num(x.fees.cust) : svcCalc;
  const other = FEES.reduce((a, f) => a + (f[0] === 'cust' ? 0 : num((x.fees || {})[f[0]])), 0) + (x.ex || []).reduce((a, e) => a + num(e.a), 0), fees = svc + other;
  const vatRate = has(x.vatRate) ? num(x.vatRate) : P('vat'), vat = (cif + duty) * vatRate / 100, landed = cif + duty + fees;
  rows.forEach(r => { r.land = r.cif + r.duty + fees * r.share; r.unit = r.q ? r.land / r.q : 0; r.rev = r.q * r.sp; });
  const rev = rows.reduce((a, r) => a + r.rev, 0), profit = rev - landed;
  const supPaid = paysOf(x).filter(p => p.st === 'مدفوع').reduce((a, p) => a + num(p.amt), 0);
  // ما ينقص لتكتمل الأرقام؛ لا يُعرض مستحق ناقص كأنه نهائي
  const miss = []; if (!goods) miss.push('الأصناف بالكمية والسعر'); if (goods && !x.cur) miss.push('عملة الفاتورة'); if (goods && x.cur && x.cur !== 'SAR' && !num(x.fx)) miss.push('سعر الصرف'); if (missDuty) miss.push('نسبة الجمارك' + (L.length > 1 ? ` لعدد ${missDuty} من الأصناف` : ''));
  const due = duty + svc + (x.vatMode === 'return' ? 0 : vat);
  return { rate, goods, goodsS, pre, cif, duty, missDuty, dutyOk: !missDuty && goodsS > 0, ok: !miss.length, miss, svc, svcCalc, svcPct: P('svcPct'), svcMin: P('svcMin'), svcMax: P('svcMax'), due, other, fees, vatRate, vat, landed, cashClear: due + other, vatDeferred: x.vatMode === 'return', rows, rev, hasSp: rows.some(r => r.sp > 0), profit, margin: rev ? profit / rev : 0, supPaid, supDue: goods - supPaid, qty: rows.reduce((a, r) => a + r.q, 0) };
}

// ---------- المتطلبات (دوال نقية) ----------
const PRODN = { care: 'رقم الإدراج', med: 'رقم إذن التسويق', cars: 'رقم الشهادة الخليجية' };
// متى تُقاس صلاحية الشهادة: يوم الشحن أو تقديم البيان إن سُجّل، وإلا اليوم
const lineGap = (x, ok, what) => { const L = x.lines || [], B = L.map((l, i) => ok(l) ? 0 : i + 1).filter(Boolean); return !L.length ? { ok: false, why: 'أضف الأصناف أولًا' } : B.length ? { ok: false, why: `${what}: الصنف ${B.slice(0, 4).join('، ')}${B.length > 4 ? '…' : ''}` } : { ok: true, why: '' }; };
export function lifeGap(l, arr) { // الصلاحية المتبقية للجهاز الطبي عند الوصول
  if (!l.ex) return ''; if (!arr) return 'سجّل موعد الوصول لحساب الصلاحية'; if (l.ex <= arr) return 'ينتهي قبل الوصول أو معه';
  const life = l.mf ? diff(l.ex, l.mf) : null;
  if (life !== null && life < 365) return diff(l.ex, arr) / life * 100 >= param('devPct') ? '' : `المتبقي أقل من ${param('devPct')}% من العمر`;
  return l.ex >= addMonths(arr, param('devMonths')) ? '' : `المتبقي أقل من ${param('devMonths')} أشهر` + (life === null ? '؛ اكتب تاريخ الإنتاج إن كان العمر أقل من سنة' : '');
}
const AUTO = {
  a_lines: x => lineGap(x, l => has(l.n) && num(l.q) > 0 && num(l.up) > 0, 'أكمل الاسم والكمية والسعر'),
  a_hs: x => lineGap(x, l => String(l.hs || '').replace(/\D/g, '').length === 12, 'رقم البند ليس 12 خانة'),
  a_duty: x => lineGap(x, l => has(l.duty), 'أدخل النسبة'),
  a_class: x => lineGap(x, l => has(l.rc), 'اختر الفئة'),
  a_list: x => lineGap(x, l => has(l.reg), 'اكتب رقم الإدراج'),
  a_mdma: x => lineGap(x, l => has(l.reg) && has(l.md), 'اكتب الطراز ورقم الإذن'),
  a_trace: x => lineGap(x, l => x.line === 'care' ? has(l.bt) || has(l.mf) : has(l.bt) || has(l.sn), x.line === 'care' ? 'اكتب التشغيلة أو تاريخ الإنتاج' : 'اكتب الرقم التسلسلي أو التشغيلة'),
  a_life: x => { const arr = (x.clr || {}).arrDate || x.eta, G = (x.lines || []).map((l, i) => { const g = lifeGap(l, arr); return g ? `الصنف ${i + 1}: ${g}` : ''; }).filter(Boolean); return { ok: !G.length, why: G.slice(0, 2).join('، ') }; },
  a_vin: x => { const V = vinList(x), q = calcShip(x).qty, bad = V.filter(v => !/^[A-HJ-NPR-Z0-9]{17}$/.test(v)), dup = V.length - new Set(V).size; return { ok: V.length > 0 && V.length === q && !bad.length && !dup, why: !V.length ? 'اكتب أرقام الهياكل' : bad.length ? `رقم غير صحيح: ${bad[0]}` : dup ? 'رقم هيكل مكرر' : V.length !== q ? `${V.length} رقمًا مقابل ${q} سيارة` : '' }; },
  a_auth: (x, today) => { const f = facts(x), at = (x.clr || {}).declDate || today, M = []; if (!has(f.broker_name)) M.push('اسم المخلص'); if (!has(f.broker_license_no)) M.push('رقم رخصته'); if (!has(f.appointment_to)) M.push('تاريخ انتهاء التفويض'); if (M.length) return { ok: false, why: 'اكتب ' + M.join(' و') }; if (f.appointment_to < at) return { ok: false, why: `انتهى التفويض في ${f.appointment_to}` }; return f.appointment_from && f.appointment_from > at ? { ok: false, why: `يبدأ التفويض في ${f.appointment_from}` } : { ok: true, why: '' }; }
};
// حالة بند واحد: ok مكتمل، why سبب النقص، bad خطأ لا مجرد نقص، na لا ينطبق
export function itemState(x, i, today) {
  if (i.auto && AUTO[i.id]) return AUTO[i.id](x, today);
  const c = (x.checks || {})[i.id] || {}, cl = x.clr || {}, ship = cl.shipDate, up = i.doc && (x.docs || []).some(z => z.kind === i.doc);
  if (c.na && i.cond) return { ok: true, na: true, why: '' };
  const at = ship && ship <= today ? ship : today, decl = cl.declDate && cl.declDate <= today ? cl.declDate : today;
  if (i.pre && c.date && ship && c.date > ship) return { ok: false, bad: true, why: `صدرت في ${c.date} بعد الشحن في ${ship}، فلا تُقبل` };
  if (i.exp && c.exp && c.exp < at) return { ok: false, bad: true, why: `انتهت في ${c.exp}` };
  if (i.id === 'g_scoc' && c.date) { if (cl.declDate && c.date > cl.declDate) return { ok: false, bad: true, why: 'صدرت بعد تقديم البيان' }; const e = addDays(c.date, param('scocDays')); if (e < decl) return { ok: false, bad: true, why: `انتهت مدتها في ${e}` }; }
  if (i.id === 'g_pcoc' && c.date) { const e = addMonths(c.date, param('pcocMonths')); if (e < decl) return { ok: false, bad: true, why: `انتهت مدتها في ${e}` }; }
  if (!c.done && !(up && !i.rq && !i.dt && !i.exp)) return { ok: false, why: up ? 'المستند مرفوع؛ أكمل البيانات وعلّم البند' : '' };
  const M = []; if (i.rq && !has(c.ref)) M.push('الرقم'); if (i.dt && !c.date) M.push(i.id === 'v_ban' ? 'تاريخ المراجعة' : 'تاريخ الإصدار'); if (i.exp && !c.exp) M.push('تاريخ الانتهاء');
  return M.length ? { ok: false, why: 'اكتب ' + M.join(' و') } : { ok: true, why: '' };
}
export const itemsOf = (x, today) => reqFor(x.line).map(i => ({ ...i, st: itemState(x, i, today) }));
const TODAY = () => N ? N.cairoDate() : new Date().toISOString().slice(0, 10);
export function readiness(x, today = TODAY()) {
  const it = itemsOf(x, today).filter(i => i.stop && i.s < 8), done = it.filter(i => i.st.ok).length;
  return { done, total: it.length, pct: it.length ? Math.round(done / it.length * 100) : 0, preMiss: it.filter(i => i.s <= 2 && !i.st.ok) };
}
// تأسيس الشركة المطلوب لهذا الصنف: الناقص والمنتهي
export function setupGaps(x, today = TODAY()) {
  const s = ENV.setup(x.co) || {}, I = s.items || {};
  return setupFor(x.line).filter(i => !i.opt).map(i => { const v = I[i.id] || {}, late = v.exp && v.exp < today && v.st !== 'لا ينطبق'; return { t: i.t, ok: ['مكتمل', 'لا ينطبق'].includes(v.st) && !late, why: late ? `انتهى في ${v.exp}` : '', go: 'setup' }; });
}
export function invoiceGap(x) {
  const c = calcShip(x), d = (x.docs || []).find(z => z.kind === 'فاتورة تجارية' && z.read && num(z.read.total) > 0); if (!d) return null;
  const t = num(d.read.total), gap = c.goods - t; return { read: t, goods: c.goods, gap, bad: c.goods > 0 && Math.abs(gap) / t > 0.005 };
}
// العينة والتعهد: البضاعة محجوزة حتى تظهر النتيجة أو يُرفع الحجز
export function holdOf(x) { const f = facts(x), on = !!(x.clr || {}).sample; return { on, fail: on && f.lab_result === 'fail', held: on && f.lab_result !== 'pass' && !f.hold_release_date }; }
// التخزين بعد الوصول: من يوم بدء الاحتساب حتى الخروج أو اليوم
export function storageOf(x, today = TODAY()) {
  const cl = x.clr || {}, s = x.sto || {}, from = s.from || cl.arrDate; if (!from || from > today) return null;
  const end = cl.exitDate && cl.exitDate <= today ? cl.exitDate : today, days = Math.max(diff(end, from) + 1, 1), known = has(s.free), left = known ? num(s.free) - days : null, kg = x.mode === 'air' && num(s.kg) > 0 && num(s.kr) > 0;
  return { from, end, days, out: end === cl.exitDate, known, left, tiers: kg || (s.tiers || []).length > 0, cost: !known ? 0 : kg ? Math.max(days - num(s.free), 0) * num(s.kg) * num(s.kr) : storageCost(days, s.free, s.tiers) };
}
// تأخر إعادة الحاوية الفارغة، ومعه الأجرة التقديرية إن سُجّلت أجرة اليوم
export function cntLate(x, today = TODAY()) {
  const cl = x.clr || {}, end = cl.cntRet || today, n = cl.cntDue ? diff(end, cl.cntDue) : 0; if (n <= 0) return '';
  return `تأخرت إعادة الحاوية الفارغة ${nDays(n)}` + (num(cl.cntRate) ? `، والأجرة التقديرية ${fmtN(n * num(cl.cntRate))} ريال` : '');
}
export function alerts(recs, today) {
  const out = [], ships = recs.filter(r => r.erp === 'imp_ship' && !r.void), sea = x => x.mode === 'sea';
  ships.forEach(r => {
    const x = r.x, si = STG.indexOf(x.stage), name = x.no || r.id, cl = x.clr || {}, f = facts(x), put = (cls, m) => out.push({ cls, id: r.id, m: `الشحنة ${name}: ${m}` });
    if (STG_DONE.includes(x.stage)) return;
    const it = itemsOf(x, today), c = calcShip(x), pre = it.filter(i => i.stop && i.s <= 2 && !i.st.ok);
    it.filter(i => i.st.bad).forEach(i => put('bad', `«${i.t}»: ${i.st.why}`));
    if (cl.shipDate && cl.shipDate <= today && si < 4 && pre.length) put('bad', `شُحنت قبل اكتمال الموافقات (${pre.length} ناقصة، أولها: ${pre[0].t})`);
    else if (si >= 0 && si < 3 && pre.length && x.etd && diff(x.etd, today) <= 14) put('warn', `${x.etd < today ? 'تجاوزت موعد الشحن المتوقع (' + x.etd + ')' : x.etd === today ? 'موعد شحنها اليوم' : 'موعد شحنها بعد ' + nDays(diff(x.etd, today))}، وينقصها ${pre.length} من متطلبات ما قبل الشحن`);
    else if (si > 2 && si < 8 && pre.length) put('warn', `متطلبات سابقة لم تكتمل: ${pre.slice(0, 3).map(i => i.t).join('، ')}${pre.length > 3 ? '…' : ''}`);
    if (si === 0 && paysOf(x).some(p => p.st === 'مدفوع') && it.some(i => i.stop && i.s === 0 && !i.st.ok)) put('bad', 'دُفع للمورد قبل اكتمال متطلبات «قبل الشراء»');
    if (x.eta && !cl.arrDate && x.eta < today && si < 6) put('bad', `تجاوزت موعد الوصول المتوقع (${x.eta}) ولم يُسجَّل وصولها`);
    if (!cl.decl && si >= 3 && si < 6) {
      const n = x.eta ? diff(x.eta, today) : null;
      if (cl.arrDate && cl.arrDate <= today) put('bad', 'وصلت ولم يُقدَّم بيانها الجمركي' + (sea(x) ? '، والبيان المسبق إلزامي للشحن البحري قبل وصول السفينة' : ''));
      else if (n !== null && n >= 0 && n <= 5) put(n <= 2 ? 'bad' : 'warn', `${n ? 'تصل بعد ' + nDays(n) : 'تصل اليوم'} ولم يُقدَّم بيانها الجمركي` + (sea(x) ? '، والبيان المسبق إلزامي للشحن البحري' : ''));
    }
    if (sea(x) && cl.declDate && cl.arrDate && cl.declDate > cl.arrDate && si < 7) put('warn', 'قُدّم البيان بعد وصول السفينة، والمطلوب تقديمه قبل الوصول');
    if (f.appointment_to && si >= 3 && si < 7) { const n = diff(f.appointment_to, today); if (n < 0) put('bad', `انتهى تفويض المخلص في فسح (${f.appointment_to})`); else if (n <= 7) put('warn', `ينتهي تفويض المخلص في فسح ${n ? 'بعد ' + nDays(n) : 'اليوم'}`); }
    const s = storageOf(x, today); if (s && !s.out && si < 8) {
      if (!s.known) put('warn', `في المنفذ منذ ${nDays(s.days)}، وأيام السماح غير مسجلة`);
      else if (s.left < 0) put('bad', `تجاوزت أيام السماح في المنفذ بمقدار ${nDays(-s.left)}` + (s.cost ? `، والأجرة التقديرية ${fmtN(s.cost)} ريال` : ''));
      else if (s.left <= 2) put('warn', s.left ? `تنتهي أيام السماح في المنفذ بعد ${nDays(s.left)}` : 'اليوم آخر أيام السماح في المنفذ');
    }
    if (cl.cntDue && !cl.cntRet) { const n = diff(cl.cntDue, today); if (n < 0) put('bad', cntLate(x, today)); else if (n <= 3) put('warn', n ? `موعد إعادة الحاوية الفارغة بعد ${nDays(n)}` : 'موعد إعادة الحاوية الفارغة اليوم'); }
    const h = holdOf(x); if (h.on) {
      const sold = ((x.wh || {}).mv || []).some(m => m.t === 'out_sale' && num(m.q) > 0);
      if (h.fail) put('bad', 'نتيجة المختبر غير مطابقة، فلا تُباع البضاعة'); else if (h.held) put(sold ? 'bad' : 'warn', sold ? 'بيعت بضاعة عليها تعهد قبل نتيجة المختبر' : 'عليها تعهد بعدم التصرف حتى تظهر نتيجة المختبر');
    }
    const g = invoiceGap(x); if (g && g.bad) put('bad', `قيمة الفاتورة المقروءة (${fmtN(g.read)}) تختلف عن مجموع الأصناف (${fmtN(g.goods)})`);
    if (si >= 4 && !c.ok) put('warn', `لا يكتمل حساب المستحق للجمارك دون: ${c.miss.join('، ')}`);
    if (cl.paidDate && num(cl.paidAmt) && c.ok && Math.abs(num(cl.paidAmt) - c.due) > Math.max(1, c.due * 0.005)) put('warn', `المسدَّد للجمارك (${fmtN(num(cl.paidAmt))}) يختلف عن المحسوب (${fmtN(c.due)}) بفرق ${fmtN(num(cl.paidAmt) - c.due)} ريال`);
    if (x.wh && si >= 8) stock(x).forEach(q => { if (q.bal > 0 && q.ex && q.ex <= today) put('bad', `رصيد «${q.n}» (${q.bal}) منتهي الصلاحية بتاريخ ${q.ex}`); });
    crossCheck(x).filter(i => i.cls !== 'info').forEach(i => put(i.cls, i.m));
    if (cl.dueDate && !cl.paidDate) { const d = diff(cl.dueDate, today); if (d < 0) put('bad', `استحقت الرسوم المؤجلة في ${cl.dueDate} ولم تُسدَّد`); else if (d <= 7) put('warn', d ? `تستحق الرسوم المؤجلة بعد ${nDays(d)}` : 'تستحق الرسوم المؤجلة اليوم'); }
    if (si >= 7 && !cl.custInv && !(x.docs || []).some(z => z.kind === 'فاتورة جمركية')) put('warn', 'فُسحت ولم تُرفع فاتورتها الجمركية، وهي مستند خصم الضريبة');
    if (!x.deal) paysOf(x).forEach(p => { if (p.st !== 'مدفوع' && p.date && p.date < today) put('bad', `دفعة «${p.t}» استحقت في ${p.date} ولم تُسدَّد`); });
    if (x.line === 'care') (x.lines || []).forEach(l => { if (l.ex && x.eta && l.ex <= x.eta) put('bad', `صلاحية «${l.n || 'صنف'}» تنتهي قبل موعد الوصول أو معه`); });
    if (x.line === 'cars') { const V = new Set(vinList(x)); ships.forEach(o => { if (o.id === r.id || o.x.line !== 'cars') return; const d = vinList(o.x).filter(v => V.has(v)); if (d.length) put('bad', `رقم الهيكل ${d[0]} مسجل أيضًا في الشحنة ${o.x.no || ''}`); if (x.deal && o.x.deal === x.deal && o.id < r.id) put('warn', `الصفقة المرتبطة مرتبطة أيضًا بالشحنة ${o.x.no || ''}`); }); }
  });
  recs.filter(r => r.erp === 'imp_set' && !r.void && r.x && r.x.items).forEach(r => Object.entries(r.x.items).forEach(([k, v]) => { const i = SETUP.find(s => s.id === k); if (i && v.exp && v.st !== 'لا ينطبق') { const d = diff(v.exp, today); if (d < 0) out.push({ cls: 'bad', set: 1, co: r.company_id, m: `انتهى «${i.t}» في ${v.exp}` }); else if (d <= 60) out.push({ cls: 'warn', set: 1, co: r.company_id, m: `ينتهي «${i.t}» ${d ? 'بعد ' + nDays(d) : 'اليوم'}` }); } }));
  return out;
}
const fmtN = v => (Math.round(num(v) * 100) / 100).toLocaleString('en-US');

// ---------- قراءة المستندات والمقارنة بينها ----------
export const RDF = [['doc_no', 'رقم المستند'], ['date', 'التاريخ'], ['supplier', 'البائع أو الشاحن'], ['buyer', 'المشتري أو المرسل إليه'], ['currency', 'العملة'], ['total', 'الإجمالي'], ['incoterm', 'شروط التسليم'], ['origin_country', 'بلد المنشأ'], ['packages', 'عدد الطرود'], ['gross_weight', 'الوزن الإجمالي'], ['bl_or_awb_no', 'رقم البوليصة'], ['container_no', 'رقم الحاوية']];
const RDNUM = ['total', 'packages', 'gross_weight', 'net_weight'];
const nrm = v => String(v == null ? '' : v).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const same = (a, b) => { a = nrm(a); b = nrm(b); return !a || !b || a === b || a.includes(b) || b.includes(a); };
const lastOf = (x, kind) => [...(x.docs || [])].reverse().find(z => z.kind === kind && z.rd);
const rdv = (z, k) => (z && z.rd && z.rd[k] != null && z.rd[k] !== '' ? z.rd[k] : null);
export function crossCheck(x) {
  const out = [], D = (x.docs || []).filter(z => z.rd);
  const inv = lastOf(x, 'فاتورة تجارية'), bl = lastOf(x, 'بوليصة شحن'), coo = lastOf(x, 'شهادة منشأ'), pl = lastOf(x, 'قائمة تعبئة');
  const add = (cls, m) => out.push({ cls, m });
  D.forEach(z => { if (z.rd.matches_expected === false) add('bad', `الملف «${z.name}» مرفوع كـ«${z.kind}» لكن النظام رآه من نوع: ${z.rd.detected_type || 'مختلف'}`); });
  const sup = [['الفاتورة', inv], ['بوليصة الشحن', bl], ['شهادة المنشأ', coo], ['قائمة التعبئة', pl]].filter(a => rdv(a[1], 'supplier'));
  for (let i = 0; i < sup.length; i++) { if (x.supplier && !same(x.supplier, rdv(sup[i][1], 'supplier'))) add('warn', `اسم البائع في ${sup[i][0]} («${rdv(sup[i][1], 'supplier')}») يختلف عن المورد المسجل في الشحنة («${x.supplier}»)`); for (let j = i + 1; j < sup.length; j++) if (!same(rdv(sup[i][1], 'supplier'), rdv(sup[j][1], 'supplier'))) add('warn', `اسم البائع يختلف بين ${sup[i][0]} و${sup[j][0]}`); }
  if (inv) {
    const cu = rdv(inv, 'currency'); if (cu && x.cur && nrm(cu) !== nrm(x.cur)) add('bad', `عملة الفاتورة (${cu}) تختلف عن عملة الشحنة (${x.cur})`);
    const items = (inv.rd.items || []).filter(i => i && i.amount != null), sum = items.reduce((a, i) => a + num(i.amount), 0), tot = num(rdv(inv, 'total'));
    if (items.length && tot && Math.abs(sum - tot) / tot > 0.005) add('warn', `مجموع بنود الفاتورة (${fmt(sum)}) لا يساوي إجمالي الفاتورة (${fmt(tot)})`);
    const iq = (inv.rd.items || []).reduce((a, i) => a + num(i && i.qty), 0), lq = (x.lines || []).reduce((a, l) => a + num(l.q), 0);
    if (iq && lq && Math.abs(iq - lq) > 0.0001) add('warn', `كمية الفاتورة (${fmt(iq)}) تختلف عن كمية الأصناف المسجلة (${fmt(lq)})`);
    const ih = new Set((inv.rd.items || []).map(i => nrm(i && i.hs)).filter(Boolean)), lh = (x.lines || []).map(l => nrm(l.hs)).filter(Boolean);
    if (ih.size && lh.length && lh.some(h => ![...ih].some(k => k.startsWith(h) || h.startsWith(k)))) add('warn', 'الرمز الجمركي المسجل لصنف لا يطابق ما ورد في الفاتورة؛ راجعه مع المخلص');
    const o = rdv(inv, 'origin_country'), co = rdv(coo, 'origin_country'); if (o && co && !same(o, co)) add('bad', `بلد المنشأ في الفاتورة (${o}) يختلف عن شهادة المنشأ (${co})`);
  }
  { const co = rdv(coo, 'origin_country'); if (co && x.country && !same(co, x.country)) add('warn', `بلد المنشأ في شهادة المنشأ (${co}) يختلف عن المسجل في الشحنة (${x.country})`); }
  if (pl && bl) {
    const a = rdv(pl, 'packages'), b = rdv(bl, 'packages'); if (a != null && b != null && num(a) !== num(b)) add('bad', `عدد الطرود في قائمة التعبئة (${a}) يختلف عن بوليصة الشحن (${b})`);
    const g1 = num(rdv(pl, 'gross_weight')), g2 = num(rdv(bl, 'gross_weight')); if (g1 && g2 && Math.abs(g1 - g2) / Math.max(g1, g2) > 0.01) add('warn', `الوزن الإجمالي في قائمة التعبئة (${fmt(g1)}) يختلف عن بوليصة الشحن (${fmt(g2)}) بأكثر من 1%`);
  }
  if (inv && bl && rdv(inv, 'date') && rdv(bl, 'date') && rdv(inv, 'date') > rdv(bl, 'date')) add('warn', 'تاريخ الفاتورة بعد تاريخ بوليصة الشحن؛ تحقق من صحة التواريخ');
  if (x.line === 'cars') {
    const sets = D.filter(z => (z.rd.vins || []).filter(Boolean).length).map(z => ({ n: z.kind, s: new Set(z.rd.vins.filter(Boolean).map(nrm)) }));
    for (let i = 1; i < sets.length; i++) { const a = sets[0], b = sets[i], diff1 = [...a.s].filter(v => !b.s.has(v)), diff2 = [...b.s].filter(v => !a.s.has(v)); if (diff1.length || diff2.length) add('bad', `أرقام الهياكل في «${a.n}» لا تطابق «${b.n}» (${diff1.length + diff2.length} رقم مختلف)`); }
  }
  D.forEach(z => {
    if (z.rd.stamps_or_signatures === 'missing' && ['شهادة منشأ', 'شهادة مطابقة', 'تفويض من العلامة التجارية'].includes(z.kind)) add('warn', `«${z.kind}» لا يظهر عليه ختم أو توقيع`);
    const low = Object.entries(z.rd.confidence || {}).filter(e => e[1] === 'low').map(e => (RDF.find(f => f[0] === e[0]) || [0, e[0]])[1]), un = (z.rd.unreadable || []).filter(Boolean);
    if (!(z.cf && z.cf.confirmed)) add(low.length || un.length ? 'warn' : 'info', `«${z.kind}» لم يُعتمد بعد${low.length ? '، وحقول قراءتها غير مؤكدة: ' + low.join('، ') : ''}${un.length ? '، وغير مقروء: ' + un.join('، ') : ''}`);
  });
  return out;
}
// ما يلزم الانتباه له في شحنة واحدة، فوريًا وبدون اتصال بالذكاء الاصطناعي
export function guard(x, today) {
  const L = [], seen = new Set();
  const put = (cls, m) => { if (!seen.has(m)) { seen.add(m); L.push({ cls, m }); } };
  alerts([{ id: 'g', erp: 'imp_ship', x }], today).forEach(a => put(a.cls, a.m.replace(/^الشحنة \S+:?\s*/, '')));
  crossCheck(x).forEach(i => put(i.cls, i.m));
  const si = STG.indexOf(x.stage), it = itemsOf(x, today).filter(i => i.stop && !i.st.ok && i.s <= si);
  it.slice(0, 8).forEach(i => put('warn', `ينقص مرحلة «${STG[i.s]}»: ${i.t}${i.st.why ? '. ' + i.st.why : ''}`));
  it.filter(i => i.v).slice(0, 3).forEach(i => put('info', `«${i.t}» يحتاج إلى تأكيد من الجهة الرسمية أو المخلص`));
  return L.sort((a, b) => ({ bad: 0, warn: 1, info: 2 }[a.cls] ?? 3) - ({ bad: 0, warn: 1, info: 2 }[b.cls] ?? 3));
}
// دقة القراءة الفعلية: تُحسب من المستندات التي اعتمدها المستخدم فقط
export function readStats(recs) {
  const o = { docs: 0, fields: 0, wrong: 0, missed: 0 };
  (recs || []).filter(r => r.erp === 'imp_ship' && !r.void).forEach(r => (r.x.docs || []).forEach(z => {
    if (!(z.cf && z.cf.confirmed) || !z.rd0) return; o.docs++;
    RDF.forEach(f => { const was = z.rd0[f[0]] != null && z.rd0[f[0]] !== ''; if (was) o.fields++; const fx = (z.cf.fixed || {})[f[0]]; if (fx) { if (was) o.wrong++; else o.missed++; } });
  }));
  o.pct = o.fields ? Math.round((o.fields - o.wrong) / o.fields * 100) : null; return o;
}
export function shipCtx(x, today) {
  const c = calcShip(x), rd = readiness(x, today), it = itemsOf(x, today), cl = x.clr || {}, si = STG.indexOf(x.stage);
  return {
    ملاحظة_للمساعد: 'القواعد في «متطلبات_الصنف» هي المعتمدة في النظام وتتقدم على أي قاعدة معرفة أخرى. المراحل: ' + STG.slice(0, 8).map((s, i) => (i + 1) + '. ' + s).join('، ') + '. البيان الجمركي يُقدَّم قبل وصول السفينة، ويقدمه مخلص مرخص أو مندوب مرخص لدى المستورد. سابر للسلع العامة فقط، وللسيارات شهادة المطابقة الخليجية التي تصدر للمصنع وحده.',
    الشحنة: x.no || '', الصنف: lineName(x.line), المرحلة: (si + 1) + '. ' + x.stage, المورد: x.supplier || '', بلد_المنشأ: x.country || '', وسيلة_الشحن: MODES[x.mode] || '', الوصول_المتوقع: x.eta || '', تاريخ_اليوم: today,
    الأصناف: (x.lines || []).map(l => ({ الاسم: l.n, الكمية: l.q, سعر_الوحدة: l.up, البند_الجمركي: l.hs, نسبة_الجمارك: l.duty })),
    التكلفة: { العملة: x.cur, القيمة_الجمركية: Math.round(c.cif), الجمارك: c.dutyOk ? Math.round(c.duty) : 'غير مكتملة', مقابل_الخدمات: Math.round(c.svc), الضريبة: c.dutyOk ? Math.round(c.vat) : 'غير مكتملة', المستحق_للجمارك: c.ok ? Math.round(c.due) : 'ينقص: ' + c.miss.join('، '), التكلفة_الواصلة: Math.round(c.landed) },
    التخليص: cl, المخلص: facts(x).broker_name || '', التخزين: storageOf(x, today) || 'لم تصل بعد',
    متطلبات_الصنف: it.map(i => ({ البند: i.t, المرحلة: i.s + 1, مكتمل: i.st.ok, السبب: i.st.why || undefined, يحتاج_إلى_تأكيد: i.v ? true : undefined, الشرح: i.st.ok ? undefined : i.how })),
    تأسيس_ناقص: setupGaps(x, today).filter(g => !g.ok).map(g => g.t),
    المستندات: (x.docs || []).map(z => ({ النوع: docN(z.kind), معتمد: !!(z.cf && z.cf.confirmed), مقروء: !!z.rd })),
    تنبيهات_النظام: guard(x, today).map(g => g.m), الجاهزية: rd.pct + '%'
  };
}

// ---------- الإنشاء التلقائي من المستندات ----------
export function detectKind(t, name) {
  const s = String(t || '') + ' ' + String(name || '');
  if (/customs\s*invoice|فاتورة جمركية/i.test(s)) return 'فاتورة جمركية';
  if (/declaration of conformity|إقرار مطابقة/i.test(s)) return 'إقرار مطابقة';
  if (/customs\s*declaration|إقرار جمركي|بيان جمركي|إقرار/i.test(s)) return 'إقرار جمركي';
  if (/delivery\s*order|إذن تسليم/i.test(s)) return 'إذن تسليم';
  if (/\bmdma\b|marketing authori[sz]ation|إذن (ال)?تسويق/i.test(s)) return 'إذن التسويق';
  if (/\bgmp\b|good manufacturing|iso\s*22716|التصنيع الجيد/i.test(s)) return 'شهادة التصنيع الجيد';
  if (/fuel economy|اقتصاد الوقود/i.test(s)) return 'بطاقة اقتصاد الوقود';
  if (/packing|قائمة تعبئة/i.test(s)) return 'قائمة تعبئة';
  if (/waybill|lading|\bawb\b|\bb\/l\b|بوليصة/i.test(s)) return 'بوليصة شحن';
  if (/origin|منشأ/i.test(s)) return 'شهادة منشأ';
  if (/insurance|تأمين/i.test(s)) return 'وثيقة تأمين';
  if (/conformity|مطابقة/i.test(s)) return 'شهادة مطابقة';
  if (/lab|analysis|test report|تحليل/i.test(s)) return 'تقرير تحليل';
  if (/authori[sz]ation|تفويض/i.test(s)) return 'تفويض من العلامة التجارية';
  if (/receipt|payment|سداد/i.test(s)) return 'إيصال سداد';
  if (/invoice|فاتورة/i.test(s)) return 'فاتورة تجارية';
  return 'أخرى';
}
// يملأ الحقول الفارغة فقط مما قُرئ من المستندات، ولا يفترض أي قيمة غير مكتوبة فيها. يعيد ما ملأه.
export function autofill(x) {
  const filled = [], put = (k, v, label) => { if (v != null && v !== '' && !has(x[k])) { x[k] = v; filled.push(label); } };
  const inv = lastOf(x, 'فاتورة تجارية'), bl = lastOf(x, 'بوليصة شحن');
  put('supplier', rdv(inv, 'supplier') || rdv(bl, 'supplier'), 'المورد');
  put('country', rdv(inv, 'origin_country') || rdv(lastOf(x, 'شهادة منشأ'), 'origin_country'), 'بلد المنشأ');
  const cu = String(rdv(inv, 'currency') || '').toUpperCase(); if (CURS.includes(cu)) put('cur', cu, 'العملة');
  put('incoterm', rdv(inv, 'incoterm'), 'شروط التسليم');
  put('blNo', rdv(bl, 'bl_or_awb_no') || rdv(bl, 'doc_no'), 'رقم بوليصة الشحن');
  if (rdv(bl, 'container_no') && !has(facts(x).container_no)) { (x.facts ||= {}).container_no = rdv(bl, 'container_no'); filled.push('رقم الحاوية'); }
  if (bl && !has(x.mode)) { const t = String(bl.rd.detected_type || ''); const m = /air/i.test(t) ? 'air' : /lading|sea|ocean/i.test(t) ? 'sea' : ''; if (m) { x.mode = m; filled.push('وسيلة الشحن'); } }
  if (inv && !(x.lines || []).length && (inv.rd.items || []).length) {
    x.lines = inv.rd.items.filter(i => i && (i.desc || i.qty)).map(i => ({ ...blankLine(), n: i.desc || '', q: i.qty == null ? '' : i.qty, up: i.unit_price == null ? '' : i.unit_price, hs: i.hs || '' }));
    if (x.lines.length) filled.push('الأصناف (' + x.lines.length + ')');
  }
  return filled;
}
async function autoIngest(files) {
  const x = S.d.x; if (!x.co || !x.line) { N.alertMsg('اختر الشركة المستوردة ونوع المنتج أولًا ثم ارفع المستندات'); return; }
  for (const f of files) await upload(f, true);
  const filled = autofill(S.d.x); await saveShip(true);
  S.msg = filled.length ? 'ملأ النظام من المستندات: ' + filled.join('، ') + '. راجع البيانات وأكمل الناقص (نسب الجمارك وسعر الصرف لا يُفترضان).' + (S.moved ? ' ' + S.moved : '') : (S.msg || 'رُفعت المستندات، ولم يُملأ شيء تلقائيًا؛ راجع «المستندات».');
  S.busy = ''; N.render();
}

// ---------- المخزن ----------
export const MVT = [['out_sale', 'خروج: بيع أو توزيع', -1], ['out_dmg', 'خروج: تالف أو منتهي الصلاحية', -1], ['out_ret', 'خروج: مرتجع للمورد', -1], ['in_adj', 'تسوية جرد بالزيادة', 1], ['out_adj', 'تسوية جرد بالنقص', -1]];
export const WHLOC = ['مستودع جمركي', 'مستودع الشركة', 'مستودع طرف ثالث'];
export function stock(x) {
  const w = x.wh || {}, c = calcShip(x), L = x.lines || [];
  return L.map((l, i) => {
    const rec = has((w.rec || {})[i]) ? num(w.rec[i]) : 0;
    const mv = (w.mv || []).filter(m => +m.i === i), net = mv.reduce((a, m) => { const t = MVT.find(z => z[0] === m.t); return a + (t ? t[2] * num(m.q) : 0); }, 0);
    const out = mv.filter(m => { const t = MVT.find(z => z[0] === m.t); return t && t[2] < 0; }).reduce((a, m) => a + num(m.q), 0);
    const bal = rec + net, unit = c.rows[i] ? c.rows[i].unit : 0;
    return { i, n: l.n || '', ex: l.ex || '', ord: num(l.q), rec, out, bal, unit, val: bal * unit, sp: num(l.sp) };
  });
}
// كشف حساب الشحنة: ما على المنشأة وما سُدِّد وما بقي
export function statement(x) {
  const c = calcShip(x), cl = x.clr || {}, rate = c.rate, rows = [];
  const pays = paysOf(x).filter(p => p.st === 'مدفوع' && num(p.amt) > 0);
  const supplier = { due: c.goodsS, paid: pays.reduce((a, p) => a + num(p.amt) * rate, 0) };
  const clr = [];
  if (c.pre) clr.push({ t: 'شحن وتأمين وأخرى قبل الوصول', a: c.pre });
  if (c.duty) clr.push({ t: 'الجمارك', a: c.duty });
  if (c.svc) clr.push({ t: 'مقابل الخدمات الجمركية', a: c.svc });
  FEES.filter(f => f[0] !== 'cust').forEach(f => { const a = num((x.fees || {})[f[0]]); if (a) clr.push({ t: f[1], a }); });
  (x.ex || []).forEach(e => { if (num(e.a)) clr.push({ t: e.n || 'بند آخر', a: num(e.a) }); });
  const cleared = !!cl.paidDate;
  const vat = { a: c.vat, mode: x.vatMode };
  const clrTotal = clr.reduce((a, r) => a + r.a, 0);
  return { c, supplier, supplierDue: supplier.due - supplier.paid, pays, clr, clrTotal, vat, cleared, paidDate: cl.paidDate || '', due: cl.dueDate || '', payMode: cl.payMode || '', total: supplier.due + clrTotal };
}

// ---------- اعتماد المستندات وانتقال المراحل (دوال نقية) ----------
const I_ = n => STG.indexOf(n);
const WH_I = I_('في المستودع');
// تمثيل نصي ثابت لا يتأثر بترتيب المفاتيح بعد الحفظ والقراءة
const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
// بصمة المستندات: تتغير بإضافة مستند أو إزالته أو تعديل ما قُرئ منه
export function docSig(x) {
  const t = stable((x.docs || []).map(z => [z.kind, z.name, z.at || 0, z.rd || null])); let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return (x.docs || []).length + '-' + h.toString(36);
}
// none لم تُرسل · pending بانتظار المدير · approved معتمدة · returned أُعيدت بسبب · stale تغيّرت بعد الاعتماد
export function apprState(x) {
  const a = x.appr; if (!a || !a.st || !(x.docs || []).length) return 'none';
  return a.st === 'approved' && a.sig !== docSig(x) ? 'stale' : a.st;
}
const deferred = x => { const m = (x.clr || {}).payMode; return !!m && m !== PAYMODES[0]; };
// متطلبات الدخول إلى مرحلة: ما يجب أن يكتمل في المرحلة التي قبلها
export function stageReq(x, to, today) {
  const cl = x.clr || {}, w = x.wh || {}, f = facts(x), past = d => has(d) && d <= today, s = to - 1;
  const chk = itemsOf(x, today).filter(i => i.s === s && i.stop).map(i => ({ t: i.t, ok: i.st.ok, why: i.st.why, go: i.auto ? i.go : 'chk' }));
  const appr = { t: 'اعتماد المدير لمستندات الشحنة', ok: apprState(x) === 'approved', go: 'appr' }, C = (t, ok, why) => ({ t, ok, why: ok ? '' : why || '', go: 'clr' });
  if (s === 0) return chk;
  if (s === 1) return setupGaps(x, today);
  if (s === 2) return [...chk, appr];
  if (s === 3) { const bad = crossCheck(x).filter(i => i.cls === 'bad').length; return [...chk, ...(bad ? [{ t: 'حل الفروقات بين المستندات', ok: false, why: `عددها ${bad}`, go: 'docs' }] : []), C('تاريخ الشحن الفعلي', past(cl.shipDate)), appr]; }
  if (s === 4) return [...chk, C('رقم البيان الجمركي', has(cl.decl)), C('تاريخ تقديم البيان', past(cl.declDate)), appr];
  if (s === 5) return [C('تاريخ الوصول الفعلي', past(cl.arrDate)), C('تاريخ انتهاء المراجعة والتفتيش', past(cl.revDate)), ...(cl.sample ? [C('التعهد أو نتيجة المختبر', has(f.undertaking_no) || has(f.lab_result), 'سُحبت عينة: اكتب رقم التعهد، أو سجّل نتيجة المختبر')] : []), appr];
  if (s === 6) return [C('سداد الجمارك والضريبة أو تأجيلها بموافقة الهيئة', past(cl.paidDate) || deferred(x)), C('تاريخ الفسح', past(cl.relDate)), appr];
  if (s === 7) return [...chk, C('تاريخ الخروج من المنفذ', past(cl.exitDate)), { t: 'تاريخ الاستلام في المستودع', ok: past(w.date), go: 'wh' }, { t: 'الكمية المستلمة لكل صنف', ok: (x.lines || []).length > 0 && x.lines.every((l, i) => has((w.rec || {})[i])), go: 'wh' }, appr];
  return [];
}
export const nextStage = x => { const si = I_(x.stage); return si < 0 || si >= WH_I ? -1 : si + 1; };
export function stageGapsTo(x, to, today) { const seen = new Set(), L = []; for (let i = I_(x.stage) + 1; i <= Math.min(to, WH_I); i++) L.push(...stageReq(x, i, today)); return L.filter(r => !r.ok && !seen.has(r.t) && seen.add(r.t)); }
// ينقل الشحنة إلى الأمام ما دامت متطلبات المرحلة مكتملة. لا يتخطى ناقصًا ولا يعود إلى الخلف.
export function advance(x, today) {
  const moved = []; if (x.noAuto) return moved;
  for (let g = 0; g < STG.length; g++) {
    const to = nextStage(x); if (to < 0 || !x.line || !stageReq(x, to, today).every(r => r.ok)) break;
    moved.push([x.stage, STG[to]]); x.stage = STG[to];
    // تُثبَّت النسب المعمول بها عند تقديم البيان، فلا يغيّر تعديل القواعد لاحقًا شحنة قُدّم بيانها
    if (to === 5 && !x.rt) x.rt = { vat: param('vat'), svcPct: param('svcPct'), svcMin: param('svcMin'), svcMax: param('svcMax') };
  }
  return moved;
}
// دمج ثلاثي: ما غيّرته أنت وما غيّره غيرك منذ فتحت الملف يبقيان معًا، فلا يمحو حفظٌ قديم اعتمادًا أو مستندًا جديدًا.
const FLD_AR = { stage: 'المرحلة', lines: 'الأصناف', pays: 'دفعات المورد', ex: 'المصاريف الأخرى', docs: 'المستندات', clr: 'التخليص', fees: 'الرسوم', checks: 'المتطلبات', facts: 'بيانات الأطراف', forms: 'النماذج', sto: 'التخزين', wh: 'المخزن', notes: 'الملاحظات', supplier: 'المورد' };
export function mergeShip(base, mine, theirs) {
  const clash = new Set(), obj = v => v && typeof v === 'object' && !Array.isArray(v), eq = (a, b) => stable(a) === stable(b);
  const go = (b, m, t, top) => {
    const out = {}; new Set([...Object.keys(m), ...Object.keys(t)]).forEach(k => {
      const B = b[k], M = m[k], T = t[k], root = top || k; let v;
      if (eq(M, T) || eq(T, B)) v = M; else if (eq(M, B)) v = T;
      else if (!top && k === 'log') { const s = new Set(); v = [...(T || []), ...(M || [])].filter(e => { const i = e.at + '|' + e.by + '|' + e.t; return !s.has(i) && s.add(i); }).sort((p, q) => p.at - q.at); }
      else if (!top && k === 'appr') { const w = a => a ? Math.max(a.at || 0, a.reqAt || 0) : 0; v = w(M) > w(T) ? M : T; }
      else if (!top && (k === 'docs' || k === 'forms')) {
        const id = z => z.path || (k === 'forms' ? z.id : z.at + '|' + z.name), find = (L, z) => (L || []).find(q => id(q) === id(z));
        v = (T || []).filter(z => find(M, z) || !find(B, z)).map(z => { const a = find(M, z), o = find(B, z); if (!a || eq(a, z) || eq(a, o)) return z; if (!eq(z, o)) clash.add(k); return a; });
        (M || []).forEach(z => { if (!find(T, z) && !find(B, z)) v.push(z); });
      }
      else if (obj(M) && obj(T)) v = go(obj(B) ? B : {}, M, T, root);
      else { v = M; clash.add(root); }
      if (v !== undefined) out[k] = v;
    });
    return out;
  };
  return { x: go(base || {}, mine, theirs, ''), clash: [...clash].map(k => FLD_AR[k] || 'بيانات الشحنة') };
}
// الخطوة التالية المقترحة لكل شحنة — لمن لا يملك خلفية جمركية
export function nextStep(x, today) {
  const si = I_(x.stage), cl = x.clr || {}, L = (t, c, go) => ({ t, c, go });
  if (!x.co || !x.line) return L('أكمل بيانات الشحنة: الشركة ونوع المنتج', 'warn', 'data');
  if (STG_DONE.includes(x.stage)) return L('لا إجراء مطلوب', 'ok');
  if (si >= WH_I) { const h = holdOf(x), m = itemsOf(x, today).find(i => i.s === 8 && !i.st.ok); return h.held ? L('لا تُباع البضاعة قبل نتيجة المختبر ورفع الحجز', 'bad', 'clr') : cl.cntDue && !cl.cntRet ? L('سجّل إعادة الحاوية الفارغة، وموعدها ' + cl.cntDue, 'warn', 'clr') : m ? L(m.t, 'warn', m.id === 'c_book' ? 'cost' : 'chk') : L('تابع التسليم والبيع', ''); }
  const ap = apprState(x);
  if (ap === 'returned') return L('أعاد المدير المستندات: ' + ((x.appr || {}).why || ''), 'bad', 'appr');
  const M = stageReq(x, si + 1, today).filter(r => !r.ok), f = M.find(r => r.go !== 'appr');
  if (!M.length) return L(x.noAuto ? 'اكتملت المتطلبات؛ فعّل الانتقال التلقائي أو انقل المرحلة' : 'اكتملت المتطلبات؛ احفظ الملف لتنتقل الشحنة إلى «' + STG[si + 1] + '»', 'ok');
  if (!f) return ap === 'pending' ? L('المستندات بانتظار اعتماد المدير', 'warn', 'appr') : ap === 'stale' ? L('تغيّرت المستندات بعد اعتمادها؛ أرسلها إلى المدير من جديد', 'warn', 'appr') : (x.docs || []).length ? L('أرسل المستندات إلى المدير للاعتماد', 'warn', 'appr') : L('ارفع مستندات الشحنة ثم أرسلها إلى المدير للاعتماد', 'warn', 'docs');
  const eta = x.eta ? diff(x.eta, today) : null, hot = si === 4 && ((cl.arrDate && !cl.decl) || (eta !== null && eta <= 4 && !cl.decl));
  return L((hot && f.go === 'clr' ? 'قدّم البيان الجمركي الآن: ' : '') + f.t + (f.why ? '. ' + f.why : '') + (M.length > 1 ? ` (وبعدها ${M.length - 1})` : ''), hot || si >= 5 && storageLate(x, today) ? 'bad' : 'warn', f.go);
}
const storageLate = (x, today) => { const s = storageOf(x, today); return !!s && !s.out && s.known && s.left < 0; };

// ---------- الربط بصفقة السيارات: تُنقل البيانات من الصفقة فلا تُدخل الشحنة مرتين ----------
export function fromDeal(x, deal) {
  const D = deal.x, filled = [], put = (o, k, v, t) => { if (has(v) && !has(o[k])) { o[k] = v; filled.push(t); } };
  put(x, 'supplier', D.supplier, 'المورد'); put(x, 'country', D.country, 'بلد المنشأ'); put(x, 'cur', D.cur, 'العملة'); if (D.cur && D.cur !== 'SAR') put(x, 'fx', (D.own || {}).rate || D.rate, 'سعر الصرف');
  const cars = D.cars || [], nm = c => [c.make, c.model, c.year].filter(Boolean).join(' ');
  if (cars.length && !vinList(x).length) { x.vins = cars.map(c => c.vin).filter(Boolean).join('\n'); x.vm = Object.fromEntries(cars.filter(c => c.vin).map(c => [c.vin, nm(c)])); filled.push(`أرقام الهياكل (${cars.length})`); }
  if (cars.length && !(x.lines || []).length) { const G = {}; cars.forEach(c => { const k = nm(c) + '|' + num(c.price); (G[k] ||= { n: nm(c), md: c.model || '', yr: c.year || '', q: 0, up: num(c.price) || '' }).q++; }); x.lines = Object.values(G).map(l => ({ ...blankLine(), ...l })); filled.push(`الأصناف (${x.lines.length})`); }
  const sum = k => (D.docs || []).filter(z => z.kind === k).reduce((a, z) => a + num(z.net) * (z.cur === 'SAR' || !z.cur ? 1 : num(z.rate)), 0) || '';
  put(x, 'freight', sum('ship'), 'الشحن'); put(x, 'insurance', sum('ins'), 'التأمين'); const f = (x.fees ||= {}); put(f, 'clear', sum('clear'), 'أتعاب المخلص'); put(f, 'port', sum('port'), 'الميناء'); put(f, 'inland', sum('inland'), 'النقل الداخلي');
  return filled;
}
export const blankLine = () => ({ n: '', q: '', up: '', hs: '', duty: '', reg: '', ex: '', sp: '', md: '', yr: '', rc: '', bt: '', sn: '', mf: '', bc: '', ps: '', mk: '', el: '' });

// ---------- الحالة ----------
const S = { recs: null, loading: false, err: '', sel: null, d: null, tab: 'data', dirty: false, fl: '', fs: '', busy: '', setCo: '', setD: null, setDirty: false, msg: '', form: null, rq: { line: '', ed: '', d: null, dirty: false }, deals: null, open: {} };
const cos = () => N.allowedCos().filter(c => N.COMPANIES.some(z => z[0] === c));
const canEdit = () => N.lv('imp') >= 2;
const canAppr = () => N.lv('imp') >= 3;
const copy = o => JSON.parse(JSON.stringify(o));
const when = at => { if (!at) return ''; const d = new Date(at), p = n => String(n).padStart(2, '0'); return `\u2066${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}\u2069`; };
const inScope = r => { const al = cos(); return al.includes(r.company_id) && (N.CO.cur === 'all' || r.company_id === N.CO.cur); };
// تُحوَّل أسماء مراحل النسخة السابقة عند القراءة، دون كتابة شيء في قاعدة البيانات
const cleanRec = r => r.erp === 'imp_ship' && r.x ? { ...r, x: mig(copy(r.x)) } : r;
const RULE_ID = 'erp_impreq';
async function load() {
  if (S.loading) return; S.loading = true;
  try { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', 'in', ['imp_ship', 'imp_set']))), L = []; s.forEach(d => L.push(cleanRec(d.data()))); L.sort((a, b) => (b.at || 0) - (a.at || 0)); S.recs = L; S.err = ''; setRules((L.find(r => r.id === RULE_ID) || {}).x); }
  catch (e) { S.recs = S.recs || []; S.err = 'تعذّر تحميل بيانات الاستيراد: ' + (e && e.code || ''); }
  S.at = Date.now(); S.loading = false; N.render();
}
// تحديث هادئ للقوائم إذا مرّت دقيقة على آخر تحميل
const fresh = () => { if (S.recs && !S.loading && Date.now() - (S.at || 0) > 6e4) load(); };
const pull = async id => { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', '==', 'imp_ship'), where('id', '==', id))); let r = null; s.forEach(d => { r = cleanRec(d.data()); }); return r; };
const setX = (x, v) => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, v); };
const putRec = rec => { S.recs = [rec, ...(S.recs || []).filter(r => r.id !== rec.id)].sort((a, b) => (b.at || 0) - (a.at || 0)); };
const openRec = rec => { S.why = ''; S.logT = ''; S.form = null; S.open = {}; S.d = { id: rec.id, x: copy(rec.x), base: copy(rec.x), upAt: rec.upAt || 0, isNew: false }; };
// يجلب آخر نسخة من الشحنة المفتوحة إن غيّرها شخص آخر، ما لم يكن المستخدم يكتب
async function sync() {
  const idle = () => S.d && !S.d.isNew && !S.dirty && !S.form && !S.busy && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !(($('impWhy') || {}).value || '').trim() && !(($('impLogT') || {}).value || '').trim();
  if (!idle()) return; const id = S.d.id; let c = null; try { c = await pull(id); } catch (e) { return; }
  if (!c || !idle() || S.d.id !== id || (c.upAt || 0) === S.d.upAt) return;
  putRec(c); if (c.void) { S.sel = null; S.d = null; } else openRec(c); N.render();
}
const ships = () => (S.recs || []).filter(r => r.erp === 'imp_ship' && !r.void && inScope(r));
const nextNo = co => { const n = (S.recs || []).filter(r => r.erp === 'imp_ship' && r.company_id === co).length + 1; return 'IMP-' + String(co).toUpperCase().slice(0, 3) + '-' + String(n).padStart(4, '0'); };
const newShip = () => ({ id: 'erp_imp_ship_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), x: { co: '', line: '', stage: STG[0], no: '', supplier: '', country: '', mode: '', incoterm: '', pol: '', pod: '', etd: '', eta: '', blNo: '', vessel: '', cur: '', fx: '', vatRate: '', freight: '', insurance: '', otherPre: '', fees: {}, ex: [], lines: [], pays: [], checks: {}, docs: [], vins: '', clr: { decl: '', arrDate: '', declDate: '', payMode: '', dueDate: '', paidDate: '', relDate: '', custInv: '' }, vatMode: '', deal: '', facts: {}, forms: [], sto: { free: '', from: '', tiers: [] }, wh: { loc: '', name: '', date: '', rec: {}, mv: [] }, log: [], notes: '' }, isNew: true });

// ---------- أدوات العرض ----------
const tag = (t, c) => `<span class="tag ${c || ''}">${esc(t)}</span>`;
const stTag = s => { const i = STG.indexOf(s); return tag((i >= 0 && i < 8 ? i + 1 + '. ' : '') + s, i >= 8 ? 'ok' : i >= 4 ? 'warn' : ''); };
const fld = (l, h, w) => `<label style="display:grid;gap:5px;align-content:space-between;font-size:13px;color:var(--mute);${w ? 'grid-column:span ' + w : ''}"><span>${l}</span>${h}</label>`;
const iv = (p, v, o = {}) => `<input data-iv="${p}" value="${esc(v == null ? '' : v)}" type="${o.type || 'text'}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.step ? `step="${o.step}"` : ''} ${canEdit() ? '' : 'disabled'} style="${inp};${o.num ? 'direction:ltr;text-align:right;' : ''}${o.st || ''}">`;
const sv = (p, v, opts, ph) => `<select data-iv="${p}" ${canEdit() ? '' : 'disabled'} style="${inp}"><option value="">${esc(ph || 'اختر')}</option>${opts.map(o => { const k = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const grid = (h, cols = 3) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(${cols === 2 ? 260 : 190}px,1fr));gap:12px">${h}</div>`;
const money = v => sar(v);
const kpi = (l, v, d) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;
// خانة يُكتب فيها أي نص، وتحتها اقتراحات لا تُلزم
const dl = (p, v, opts, o = {}) => { const id = 'dl_' + p.replace(/\W/g, '_'); return iv(p, v, o).replace('<input ', `<input list="${id}" `) + `<datalist id="${id}">${opts.map(k => `<option value="${esc(k)}">`).join('')}</datalist>`; };
const fv = (k, x, o) => iv('g.' + k, facts(x)[k], o);
const vTag = v => tag(v ? '◆ يحتاج إلى تأكيد' : 'مؤكد', v ? 'warn' : 'ok');
const chkb = (p, v, t) => `<label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-iv="${p}" ${v ? 'checked' : ''} ${canEdit() ? '' : 'disabled'} style="width:20px;height:20px;flex:none">${t}</label>`;
const box = (c, h) => `<div style="padding:9px 12px;border-radius:10px;background:${c === 'bad' ? '#fdeaea' : c === 'warn' ? '#fff6e0' : c === 'ok' ? '#e8f6ee' : '#eef3fb'};margin-bottom:8px">${h}</div>`;
const amt = (ok, v) => ok ? money(v) : '—';

// ---------- لوحة الاستيراد ----------
const lineChips = () => [['', 'كل المنتجات'], ...Object.entries(RULES.lines)];
function dash() {
  const all = ships(), today = N.cairoDate(), open = all.filter(r => !STG_DONE.includes(r.x.stage));
  const rows = all.filter(r => (!S.fl || r.x.line === S.fl) && (!S.fs || (S.fs === 'open' ? !STG_DONE.includes(r.x.stage) : STG_DONE.includes(r.x.stage))));
  const al = alerts(S.recs || [], today).filter(a => a.set ? cos().includes(a.co) : all.some(r => r.id === a.id)).sort((a, b) => (a.cls === 'bad' ? 0 : 1) - (b.cls === 'bad' ? 0 : 1));
  const tot = open.reduce((a, r) => { const c = calcShip(r.x); a.g += c.goodsS; if (!(r.x.clr || {}).paidDate && STG.indexOf(r.x.stage) < 7) { a.cash += c.ok ? c.due : 0; if (!c.ok) a.no++; } return a; }, { g: 0, cash: 0, no: 0 });
  return head('الاستيراد والتخليص الجمركي', 'ملف موحّد لكل شحنة يسير على ثماني مراحل: من قبل الشراء حتى وصول البضاعة إلى المستودع.') + (S.err ? `<div class="note">${esc(S.err)}</div>` : '') + `
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px">
   ${kpi('الشحنات المفتوحة', fmt(open.length), `من إجمالي ${fmt(all.length)}`)}${kpi('قيمة البضاعة المفتوحة (ر.س)', fmt(tot.g))}${kpi('المستحق للجمارك قبل الفسح (ر.س)', fmt(tot.cash), tot.no ? `دون ${fmt(tot.no)} شحنة لم تكتمل أرقامها` : 'الجمارك ومقابل الخدمات والضريبة')}${kpi('تنبيهات تحتاج إجراءً', fmt(al.length), al.some(a => a.cls === 'bad') ? 'منها عاجل' : '')}</div>
  ${al.length ? `<div class="card" style="margin-bottom:16px"><h3>التنبيهات</h3>${al.slice(0, 12).map(alertRow).join('')}${al.length > 12 ? `<a class="more" href="#imp_home">عرض الكل (${al.length})</a>` : ''}</div>` : ''}
  <div class="card scroll"><h3>الشحنات${canEdit() ? `<button class="btn" data-im="new">+ شحنة جديدة</button>` : ''}</h3>
   <div class="chips" style="margin-bottom:12px">${lineChips().map(c => `<button data-im="fl:${esc(c[0])}" class="${S.fl === c[0] ? 'on' : ''}">${esc(c[1])}</button>`).join('')}<span style="width:12px"></span>${[['', 'الكل'], ['open', 'المفتوحة'], ['done', 'المنتهية']].map(c => `<button data-im="fs:${c[0]}" class="${S.fs === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</div>
   ${rows.length ? `<table class="stack"><thead><tr><th>الرقم</th><th>المنتج</th><th>المورد</th><th>المرحلة</th><th>الوصول المتوقع</th><th>قيمة البضاعة (ر.س)</th><th>المستحق للجمارك (ر.س)</th><th>المتطلبات</th><th>الخطوة التالية</th><th></th></tr></thead><tbody>${rows.map(r => { const c = calcShip(r.x), rd = readiness(r.x, today), ns = nextStep(r.x, today); return `<tr><td data-l="الرقم"><b>${esc(r.x.no || '—')}</b></td><td data-l="المنتج">${esc(lineName(r.x.line) || '—')}</td><td data-l="المورد">${esc(r.x.supplier || '—')}</td><td data-l="المرحلة">${stTag(r.x.stage)}${['pending', 'returned', 'stale'].includes(apprState(r.x)) ? ' ' + tag(...APT[apprState(r.x)]) : ''}</td><td data-l="الوصول المتوقع" class="num">${esc(r.x.eta || '—')}</td><td data-l="قيمة البضاعة" class="num">${fmt(c.goodsS)}</td><td data-l="المستحق للجمارك" class="num">${c.ok ? fmt(c.due) : '—'}</td><td data-l="المتطلبات">${tag(rd.done + ' من ' + rd.total, rd.pct >= 100 ? 'ok' : rd.pct >= 50 ? 'warn' : '')}</td><td data-l="الخطوة التالية" style="max-width:260px"><span class="tag ${ns.c || ''}" style="white-space:normal">${esc(ns.t)}</span></td><td><button class="btn g" data-im="open:${r.id}">فتح</button></td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">لا توجد شحنات${canEdit() ? '. ابدأ بـ«شحنة جديدة».' : '.'}</div>`}
  </div>`;
}
const alertRow = a => `<div style="display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line2)">${tag(a.cls === 'bad' ? 'عاجل' : 'تنبيه', a.cls)}<span style="flex:1">${esc(a.m)}</span>${a.id ? `<button class="btn g" data-im="open:${a.id}">فتح</button>` : a.set ? '<a class="btn g" href="#imp_set">فتح</a>' : ''}</div>`;

// ---------- مسار الشحنة والاعتماد ----------
const APT = { none: ['لم تُرسل للاعتماد', ''], pending: ['بانتظار اعتماد المدير', 'warn'], approved: ['اعتمدها المدير', 'ok'], returned: ['أعادها المدير', 'bad'], stale: ['تغيّرت بعد الاعتماد', 'warn'] };
const GO = { data: 'البيانات', lines: 'الأصناف', chk: 'المتطلبات', docs: 'المستندات', brk: 'المخلص والتخليص', clr: 'التخليص', wh: 'المخزن', cost: 'التكلفة', setup: 'تأسيس المستورد' };
const goBtn = g => g === 'setup' ? '<a class="btn g" href="#imp_set">تأسيس المستورد</a>' : GO[g] ? `<button class="btn g" data-im="tab:${g === 'brk' ? 'clr' : g}">${GO[g]}</button>` : '';
function trackHtml(x) {
  const si = STG.indexOf(x.stage), to = nextStage(x), R = to > 0 && x.line ? stageReq(x, to, N.cairoDate()) : [], miss = R.filter(r => !r.ok), ok = R.length - miss.length, st = STEPS[si];
  const bar = `<ol class="istp">${STG.slice(0, 8).map((s, i) => `<li class="${i < si ? 'okd' : i === si ? 'on' : ''}"><i>${i < si ? '✓' : i + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>`;
  const gos = [...new Set(miss.map(r => r.go === 'brk' ? 'clr' : r.go))].filter(g => GO[g]), forms = si < 8 && x.line ? F.formsAt(x.line, si) : [];
  return `<h3>مسار الشحنة <span class="tag">${si < 8 ? 'المرحلة ' + (si + 1) + ' من 8' : esc(x.stage)}</span></h3>${bar}
  ${st ? `<div style="margin-bottom:8px"><div style="font-weight:700;font-size:16px">${si + 1}. ${esc(x.stage)}</div><small style="color:var(--mute)">المسؤول: ${esc(st[0])}. ${esc(st[1])}.</small><div style="margin-top:4px;color:var(--bad);font-size:13px">الخطأ الشائع: ${esc(st[2])}</div><div style="margin-top:8px">${gdBtn('st:' + si, 'شرح المرحلة في الدليل')}</div></div>` : ''}
  ${to > 0 ? `<div style="border-top:1px solid var(--line2);padding-top:8px"><div style="font-size:13px;color:var(--mute);margin-bottom:4px">${x.line ? `للانتقال إلى «${esc(STG[to])}»: اكتمل ${ok} من ${R.length}` : 'اختر نوع المنتج لتظهر المتطلبات'}</div>${miss.length ? miss.slice(0, 6).map(r => `<div style="display:flex;gap:8px;padding:4px 0"><span style="color:var(--warn);font-weight:700">○</span><span>${esc(r.t)}${r.why ? ` <small style="color:var(--bad)">${esc(r.why)}</small>` : ''}</span></div>`).join('') + (miss.length > 6 ? `<small style="color:var(--mute)">و${miss.length - 6} متطلبات أخرى</small>` : '') : R.slice(0, 6).map(r => `<div style="display:flex;gap:8px;padding:4px 0"><span style="color:var(--ok);font-weight:700">✓</span><span>${esc(r.t)}</span></div>`).join('')}
    ${gos.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${gos.map(goBtn).join('')}</div>` : ''}
    ${forms.length ? `<div style="margin-top:10px"><small style="color:var(--mute)">نماذج هذه المرحلة</small><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${forms.map(f => `<button class="btn g" data-im="form:${f.id}">${esc(f.title_ar)}</button>`).join('')}</div></div>` : ''}
    ${x.noAuto ? `<div class="note" style="margin:10px 0 0">أُعيدت المرحلة يدويًا، فتوقف الانتقال التلقائي. ${canEdit() ? '<button class="btn g" data-im="auto">تفعيل الانتقال التلقائي</button>' : ''}</div>` : miss.length ? '<small style="display:block;margin-top:8px;color:var(--mute)">تنتقل الشحنة تلقائيًا عند اكتمال المتطلبات.</small>' : x.line ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#e8f6ee">اكتملت المتطلبات. ${canEdit() ? 'احفظ الملف لتنتقل الشحنة إلى المرحلة التالية.' : ''}</div>` : ''}</div>` : ''}`;
}
function apprHtml(x) {
  const st = apprState(x), a = x.appr || {}, D = x.docs || [], ed = canEdit(), ap = canAppr(), big = 'min-height:46px;justify-content:center;flex:1;';
  const X = crossCheck(x).filter(i => i.cls !== 'info'), g = invoiceGap(x), n = X.length + (g && g.bad ? 1 : 0);
  const box = (bg, h) => `<div style="padding:9px 12px;border-radius:10px;background:${bg};margin-bottom:8px">${h}</div>`;
  const list = D.length ? `<div style="margin-bottom:8px">${D.map(z => `<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line2)"><div style="flex:1;min-width:0"><b>${esc(docN(z.kind))}</b><small style="display:block;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">رفعه ${esc(z.by || '')} · ${when(z.at)}</small></div><a class="btn g" href="${esc(z.url)}" target="_blank" rel="noopener">عرض</a></div>`).join('')}</div>` : '';
  const diffs = D.length ? (n ? box(X.some(i => i.cls === 'bad') || (g && g.bad) ? '#fdeaea' : '#fff6e0', `<b>فروقات بين المستندات: ${n}</b>${X.slice(0, 4).map(i => `<div style="margin-top:4px">${esc(i.m)}</div>`).join('')}${g && g.bad ? `<div style="margin-top:4px">قيمة الفاتورة المقروءة تختلف عن مجموع الأصناف</div>` : ''}${X.length > 4 ? `<div style="margin-top:4px"><button class="btn g" data-im="tab:docs">عرض الكل</button></div>` : ''}`) : box('#e8f6ee', D.some(z => z.rd) ? 'لا فروقات بين المستندات المقروءة.' : 'لم يُقرأ أي مستند آليًا، فراجعها بنفسك.')) : '';
  const info = st === 'approved' ? box('#e8f6ee', `<b>اعتمد المستندات: ${esc(a.by)}</b><small style="display:block;color:var(--mute)">${when(a.at)}${a.reqBy ? ' · أرسلها ' + esc(a.reqBy) : ''}</small>`)
    : st === 'returned' ? box('#fdeaea', `<b>أعادها ${esc(a.by)}</b><small style="color:var(--mute)"> · ${when(a.at)}</small><div style="margin-top:4px">السبب: ${esc(a.why)}</div>`)
    : st === 'pending' ? box('#fff6e0', `أرسلها ${esc(a.reqBy)} · ${when(a.reqAt)}`)
    : st === 'stale' ? box('#fff6e0', `اعتمدها ${esc(a.by)} في ${when(a.at)}، ثم أُضيف مستند أو عُدّل، فيلزم اعتمادها من جديد.`) : '';
  const why = `<textarea id="impWhy" rows="3" style="${inp};font-family:inherit" placeholder="سبب الإعادة: ما الذي يجب تصحيحه؟">${esc(S.why || '')}</textarea>`;
  const act = !D.length ? '<div class="empty">ارفع مستندات الشحنة أولًا، ثم أرسلها إلى المدير للاعتماد.</div>'
    : ap ? (st === 'approved' ? `<details><summary style="cursor:pointer;color:var(--mute)">سحب الاعتماد</summary><div style="display:grid;gap:8px;margin-top:8px">${why}<button class="btn g" style="${big}color:var(--bad)" data-im="ret">إعادة إلى الموظف بالسبب</button></div></details>`
      : `<div style="display:grid;gap:8px">${st === 'returned' ? '' : `<button class="btn" style="${big}background:var(--ok)" data-im="appr">اعتماد المستندات</button>`}${st === 'pending' || st === 'stale' ? why + `<button class="btn g" style="${big}color:var(--bad)" data-im="ret">إعادة إلى الموظف بالسبب</button>` : ''}${st === 'returned' ? `<button class="btn" style="${big}background:var(--ok)" data-im="appr">اعتماد المستندات بعد التصحيح</button>` : ''}</div>`)
    : ed && st !== 'approved' && st !== 'pending' ? `<button class="btn" style="${big}width:100%" data-im="send">${st === 'none' ? 'إرسال إلى المدير للاعتماد' : 'إعادة الإرسال إلى المدير'}</button>` : '';
  return `<h3>اعتماد المستندات ${tag(APT[st][0], APT[st][1])}</h3>${info}${st === 'approved' && !ap ? '' : list + diffs}${act}`;
}
// ما ينتظر قرار المدير، وما أُعيد إلى الموظف
const pendAppr = () => ships().filter(r => !STG_DONE.includes(r.x.stage) && apprState(r.x) === 'pending').sort((a, b) => ((a.x.appr || {}).reqAt || 0) - ((b.x.appr || {}).reqAt || 0));
function apprHome() {
  const row = (r, t, b) => `<div class="ap"><div style="flex:1;min-width:0"><b>${esc(r.x.no || '—')} · ${esc(r.x.supplier || lineName(r.x.line))}</b><small style="white-space:normal">${t}</small></div><button class="btn" style="min-height:42px" data-im="open:${r.id}">${b}</button></div>`;
  if (canAppr()) { const L = pendAppr(); return `<div class="card" style="margin-bottom:16px"><h3>بانتظار اعتمادك ${tag(String(L.length), L.length ? 'warn' : 'ok')}</h3>${L.length ? `<div class="aps">${L.map(r => row(r, `${fmt((r.x.docs || []).length)} مستندات · أرسلها ${esc(r.x.appr.reqBy)} · ${when(r.x.appr.reqAt)}`, 'مراجعة')).join('')}</div>` : '<div class="allok">✓ لا مستندات تنتظر اعتمادك</div>'}</div>`; }
  const B = ships().filter(r => !STG_DONE.includes(r.x.stage) && ['returned', 'stale'].includes(apprState(r.x))); if (!B.length || !canEdit()) return '';
  return `<div class="card" style="margin-bottom:16px"><h3>أعادها المدير إليك ${tag(String(B.length), 'bad')}</h3><div class="aps">${B.map(r => row(r, apprState(r.x) === 'returned' ? 'السبب: ' + esc(r.x.appr.why) : 'تغيّرت المستندات بعد اعتمادها', 'فتح')).join('')}</div></div>`;
}

// ---------- ملف الشحنة ----------
const TABS = [['data', 'البيانات'], ['lines', 'الأصناف'], ['chk', 'المتطلبات'], ['docs', 'المستندات'], ['forms', 'النماذج'], ['clr', 'المخلص والتخليص'], ['cost', 'التكلفة'], ['pay', 'دفعات المورد'], ['wh', 'المخزن'], ['stm', 'كشف الحساب'], ['ai', 'المساعد الذكي'], ['log', 'سجل المتابعة']];
function summaryHtml(x) {
  const c = calcShip(x), rd = readiness(x), g = invoiceGap(x), cur = x.cur || '', ns = nextStep(x, N.cairoDate()), s = storageOf(x);
  const cell = (t, v, cls) => `<div style="background:${cls === 'k' ? '#efe9f8' : 'var(--line2)'};border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">${t}</small><div class="num" style="font-weight:700${cls === 'k' ? ';font-size:17px' : ''}">${v}</div></div>`;
  return `<div style="margin-bottom:10px;padding:10px 12px;border-radius:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:${ns.c === 'bad' ? '#fdeaea' : ns.c === 'warn' ? '#fff6e0' : '#e8f6ee'}"><div style="flex:1;min-width:200px"><small style="color:var(--mute)">الخطوة التالية</small><div style="font-weight:700">${esc(ns.t)}</div></div>${ns.go && ns.go !== 'appr' ? goBtn(ns.go) : ''}</div>
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
   ${cell('قيمة البضاعة (ر.س)', money(c.goodsS))}${cell('الشحن والتأمين (ر.س)', money(c.pre))}${cell('القيمة الجمركية CIF (ر.س)', money(c.cif))}${cell('الجمارك (ر.س)', amt(c.dutyOk, c.duty))}${cell('مقابل الخدمات (ر.س)', money(c.svc))}${cell('ضريبة القيمة المضافة (ر.س)', amt(c.dutyOk, c.vat))}${cell(c.vatDeferred ? 'المستحق للجمارك دون الضريبة (ر.س)' : 'المستحق للجمارك (ر.س)', amt(c.ok, c.due), 'k')}${cell('التكلفة الواصلة دون الضريبة (ر.س)', amt(c.ok, c.landed), 'k')}
   ${c.hasSp && c.ok ? cell('الربح المتوقع (ر.س)', `<span style="color:${c.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}">${money(c.profit)} · ${(c.margin * 100).toFixed(1)}%</span>`) : ''}${cell('المتطلبات المكتملة', `${rd.done} من ${rd.total}`)}${s && !s.out ? cell('أيام في المنفذ', s.known ? `${s.days} (السماح ${num(x.sto.free)})` : s.days) : ''}</div>
   ${c.miss.length && c.goods ? `<div class="note" style="margin:10px 0 0">لا يكتمل حساب المستحق دون: ${esc(c.miss.join('، '))}.</div>` : ''}${g && g.bad ? `<div class="note" style="margin:10px 0 0">قيمة الفاتورة المقروءة ${fmt(g.read)} ${esc(cur)} تختلف عن مجموع الأصناف ${fmt(g.goods)} ${esc(cur)}</div>` : ''}`;
}
function detail() {
  const d = S.d, x = d.x, ro = !canEdit();
  const hdr = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px"><button class="btn g" data-im="back">رجوع للقائمة</button>${ro ? '' : `<button class="btn" data-im="save">حفظ</button>`}${x.line ? '<button class="btn g" data-im="plist">طباعة قائمة المراجعة</button>' : ''}${!ro && !d.isNew ? `<button class="btn g" style="color:var(--bad)" data-im="void">حذف الشحنة</button>` : ''}<span id="impDirty" style="color:var(--warn);font-size:13px">${S.dirty ? 'تغييرات غير محفوظة' : ''}</span><span style="flex:1"></span>${x.stage ? stTag(x.stage) : ''}</div>`;
  const A = d.isNew ? [] : alerts([{ id: d.id, erp: 'imp_ship', x }, ...(S.recs || []).filter(r => r.erp === 'imp_ship' && !r.void && r.id !== d.id)], N.cairoDate()).filter(a => a.id === d.id);
  const al = A.length ? `<div class="card" style="margin-bottom:12px"><h3>تنبيهات هذه الشحنة ${tag(String(A.length), A.some(a => a.cls === 'bad') ? 'bad' : 'warn')}</h3>${A.slice(0, 6).map(a => `<div style="padding:5px 0">${tag(a.cls === 'bad' ? 'عاجل' : 'تنبيه', a.cls)} ${esc(a.m.replace(/^الشحنة \S+: /, ''))}</div>`).join('')}${A.length > 6 ? '<button class="btn g" data-im="tab:ai">عرض الكل</button>' : ''}</div>` : '';
  const tabs = `<div class="ftabs" id="impTabs">${TABS.map(t => `<button data-im="tab:${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
  return head(x.no ? 'شحنة ' + esc(x.no) : 'شحنة جديدة', x.line ? esc(lineName(x.line)) + (x.supplier ? ' · ' + esc(x.supplier) : '') : 'اختر الشركة ونوع المنتج ثم احفظ لتحصل على رقم الشحنة.') + hdr + (S.msg ? `<div class="note" ${/^(اعتُمدت|انتقلت|أُرسلت|ملأ|حُفظ|نُقلت)/.test(S.msg) ? 'style="background:#e8f6ee;border-color:#bfe3cd"' : ''}>${esc(S.msg)}</div>` : '') + `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px;margin-bottom:12px;align-items:start"><div class="card" id="impTrack">${trackHtml(x)}</div><div class="card" id="impAppr">${apprHtml(x)}</div></div>` + al + `<div class="card" style="margin-bottom:12px" id="impSum">${summaryHtml(x)}</div>` + tabs + `<div id="impTab">${tabBody(x)}</div>`;
}
function readCards(x, ro) {
  const D = (x.docs || []).map((z, i) => ({ z, i })).filter(o => o.z.rd), st = readStats(S.recs), X = crossCheck(x);
  if (!D.length) return '';
  const cls = c => c === 'bad' ? '#fdeaea' : c === 'warn' ? '#fff6e0' : '#eef3fb';
  return `<div class="card" style="margin-top:12px"><h3>مراجعة ما قرأه النظام</h3><small style="color:var(--mute)">راجع كل مستند بعينك وصحّح أي حقل خطأ ثم اضغط «اعتمدت القراءة». ما يُصحَّح يُحتسب في دقة القراءة الفعلية.</small>
  ${st.fields ? `<div style="margin:8px 0;padding:8px 12px;border-radius:10px;background:#eef3fb">دقة القراءة الفعلية حتى الآن: <b>${st.pct}%</b> (${fmt(st.fields - st.wrong)} صحيحة من ${fmt(st.fields)} حقلًا في ${fmt(st.docs)} مستند معتمد)</div>` : ''}
  ${X.length ? `<div style="margin:8px 0">${X.map(i => `<div style="padding:7px 10px;margin-bottom:6px;border-radius:8px;background:${cls(i.cls)}">${tag(i.cls === 'bad' ? 'خطأ محتمل' : i.cls === 'warn' ? 'تنبيه' : 'للعلم', i.cls === 'info' ? '' : i.cls)} ${esc(i.m)}</div>`).join('')}</div>` : '<div style="margin:8px 0;padding:8px 12px;border-radius:10px;background:#e8f6ee">لا فروقات بين المستندات المقروءة حتى الآن.</div>'}
  ${D.map(o => { const z = o.z, cf = z.rd.confidence || {}, ok = z.cf && z.cf.confirmed; return `<div style="border:1px solid var(--line2);border-radius:10px;padding:10px;margin-top:10px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(z.kind)}</b><small style="color:var(--mute)">${esc(z.name)}</small>${ok ? tag('معتمد', 'ok') : tag('بانتظار الاعتماد', 'warn')}</div>
    ${grid(RDF.map(f => fld(esc(f[1]) + (cf[f[0]] === 'low' ? ' <span style="color:#b42318">(قراءة غير مؤكدة)</span>' : ''), iv('d.' + o.i + '.' + f[0], z.rd[f[0]], { num: RDNUM.includes(f[0]) ? 1 : 0, st: cf[f[0]] === 'low' ? 'border-color:#e0a000' : '' }))).join(''))}
    ${(z.rd.unreadable || []).filter(Boolean).length ? `<div style="margin-top:6px;color:#b42318">غير مقروء: ${esc(z.rd.unreadable.filter(Boolean).join('، '))}</div>` : ''}${z.rd.notes ? `<div style="margin-top:6px;color:var(--mute)">${esc(z.rd.notes)}</div>` : ''}
    ${ro || ok ? '' : `<div style="margin-top:8px"><button class="btn" data-im="cfm:${o.i}">اعتمدت القراءة</button></div>`}</div>`; }).join('')}</div>`;
}
// ---------- المتطلبات ----------
const ckSt = st => `${st.na ? tag('لا ينطبق', '') : ''}${st.why ? ` <small style="color:${st.bad ? 'var(--bad)' : 'var(--warn)'};font-weight:600">${esc(st.why)}</small>` : ''}`;
function chkTab(x) {
  const ro = !canEdit(), today = N.cairoDate(), si = STG.indexOf(x.stage);
  if (!x.line) return '<div class="card empty">اختر نوع المنتج من تبويب «البيانات» لتظهر المتطلبات.</div>';
  const it = itemsOf(x, today), FX = FACTS[x.line], G = setupGaps(x, today), ck = x.checks || {}, old = Object.entries(ck).filter(e => e[1] && e[1].done && OLD_CHK[e[0]]);
  const row = i => {
    const c = ck[i.id] || {}, st = i.st, ico = st.na ? '–' : st.ok ? '✓' : st.bad ? '!' : '○', col = st.ok ? 'var(--ok)' : st.bad ? 'var(--bad)' : 'var(--warn)', fm = formsOf(i, x.line).map(F.formById).filter(Boolean);
    const left = i.auto ? `<span style="width:20px;text-align:center;font-weight:700;color:${col}">${ico}</span>` : `<input type="checkbox" data-iv="c.${i.id}.done" ${c.done ? 'checked' : ''} ${ro || c.na ? 'disabled' : ''} aria-label="${esc(i.t)}" style="width:20px;height:20px;flex:none;margin-top:3px">`;
    const fields = i.auto || c.na ? '' : [i.rq || i.doc ? fld(i.rq ? 'الرقم <span style="color:var(--bad)">*</span>' : 'الرقم أو المرجع', iv('c.' + i.id + '.ref', c.ref)) : '', i.dt || i.rq ? fld((i.id === 'v_ban' ? 'تاريخ المراجعة' : 'تاريخ الإصدار') + (i.dt ? ' <span style="color:var(--bad)">*</span>' : ''), iv('c.' + i.id + '.date', c.date, { type: 'date' })) : '', i.exp ? fld('تاريخ الانتهاء <span style="color:var(--bad)">*</span>', iv('c.' + i.id + '.exp', c.exp, { type: 'date' })) : ''].filter(Boolean).join('');
    return `<div style="padding:11px 0;border-bottom:1px solid var(--line2)"><div style="display:flex;gap:10px;align-items:flex-start">${left}<div style="flex:1;min-width:0"><b>${esc(i.t)}</b> ${tag(SRC[i.src] || i.src, '')} ${i.v ? tag('◆ يحتاج إلى تأكيد', 'warn') : ''} ${i.stop ? '' : tag('للتنبيه فقط', '')} <span data-ck="${i.id}">${ckSt(st)}</span>
     <div style="color:var(--mute);font-size:13px">${esc(howOf(i, x.line))}${i.why ? `<div style="margin-top:3px;color:#7a5b00">${esc(i.why)}</div>` : ''}${i.vref ? `<div style="margin-top:3px">مرجع التأكيد: ${esc(i.vref)}</div>` : ''}</div>
     ${fields ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:8px;max-width:640px">${fields}</div>` : ''}
     <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:${fm.length || i.cond || (i.auto && !st.ok) ? 8 : 0}px">${i.auto && !st.ok && i.go ? goBtn(i.go) : ''}${fm.map(f => `<button class="btn g" data-im="form:${f.id}">نموذج ${f.number}: ${esc(f.title_ar)}</button>`).join('')}${i.cond && !ro ? `<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-iv="c.${i.id}.na" ${c.na ? 'checked' : ''}> لا ينطبق على هذه الشحنة</label>` : ''}</div>${c.by ? `<small style="color:var(--mute)">علّمه ${esc(c.by)} · ${when(c.at)}</small>` : ''}</div></div></div>`;
  };
  return `${FX ? `<div class="card" style="margin-bottom:12px"><h3><span>${esc(lineName(x.line))}: ما يلزم معرفته</span>${gdBtn('pr', 'مسار المنتج في الدليل')}</h3><ul style="margin:0;padding-inline-start:20px;line-height:1.9">${FX.map(t => `<li>${esc(t)}</li>`).join('')}</ul><small style="color:var(--mute)">◆ رقم أو شرط من مصدر غير رسمي، أو يحتاج إلى تأكيد قبل الاعتماد عليه.</small></div>` : ''}
  ${STG.slice(0, 9).map((s, k) => { const L = it.filter(i => i.s === k); if (!L.length && k !== 1) return ''; const need = k === 1 ? G : L.filter(i => i.stop).map(i => i.st), ok = need.filter(z => z.ok).length, op = S.open['c' + k] ?? (k === Math.min(si, 8) || L.some(i => i.st.bad));
    return `<div class="card" style="margin-bottom:12px"><button class="ghd" data-im="tog:c${k}" data-op="${op ? 1 : 0}"><span class="inum ${k < si ? 'okd' : k === si ? 'on' : ''}">${k < 8 ? k + 1 : '✓'}</span><b>${esc(k < 8 ? s : 'بعد وصول البضاعة إلى المستودع')}</b><span style="flex:1"></span>${need.length ? tag(ok + ' من ' + need.length, ok === need.length ? 'ok' : 'warn') : ''}<span>${op ? '▴' : '▾'}</span></button>${op && k < 8 ? `<div style="padding:4px 0">${gdBtn('st:' + k)}</div>` : ''}${op ? (k === 1 ? `<div style="padding-top:8px">${G.map(g => `<div style="display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--line2)"><span style="font-weight:700;color:${g.ok ? 'var(--ok)' : 'var(--warn)'}">${g.ok ? '✓' : '○'}</span><span>${esc(g.t)}${g.why ? ` <small style="color:var(--bad)">${esc(g.why)}</small>` : ''}</span></div>`).join('')}<div style="margin-top:10px"><a class="btn g" href="#imp_set">فتح تأسيس المستورد</a></div></div>` : L.map(row).join('')) : ''}</div>`; }).join('')}
  ${old.length ? `<div class="card" style="margin-bottom:12px"><button class="ghd" data-im="tog:cold" data-op="${S.open.cold ? 1 : 0}"><b>بنود سُجّلت في النسخة السابقة</b><span style="flex:1"></span>${tag(String(old.length), '')}<span>${S.open.cold ? '▴' : '▾'}</span></button>${S.open.cold ? old.map(e => `<div style="padding:7px 0;border-bottom:1px solid var(--line2)">✓ ${esc(OLD_CHK[e[0]])} <small style="color:var(--mute)">${esc([e[1].ref, e[1].date].filter(Boolean).join(' · '))}</small></div>`).join('') : ''}</div>` : ''}
  ${canAppr() ? '<div style="margin-top:4px"><a class="more" href="#imp_req">تعديل المتطلبات والقواعد</a></div>' : ''}`;
}

// ---------- المخلص والتخليص والتخزين ----------
function clrTab(x) {
  const ro = !canEdit(), cl = x.clr || {}, f = facts(x), c = calcShip(x), today = N.cairoDate(), si = STG.indexOf(x.stage), sea = x.mode === 'sea', s = storageOf(x, today), h = holdOf(x), sto = x.sto || {};
  const air = x.mode === 'air', d = (k, t) => fld(t, iv('k.' + k, cl[k], { type: 'date' })), card = (n, t, body, extra) => `<div class="card" style="margin-bottom:12px;${si === n - 1 ? 'border-color:var(--p);box-shadow:0 0 0 1px var(--p)' : ''}"><h3><span>${n ? `<span class="inum ${n - 1 < si ? 'okd' : n - 1 === si ? 'on' : ''}">${n}</span> ` : ''}${t}</span><span style="display:flex;gap:6px;flex-wrap:wrap">${extra || ''}${gdBtn(n ? 'st:' + (n - 1) : 'er', 'الدليل')}</span></h3>${body}</div>`;
  const last = !ro && !has(f.broker_name) ? ships().find(r => r.id !== S.d.id && r.x.co === x.co && has(facts(r.x).broker_name)) : null, bad = AUTO.a_auth(x, today);
  return card(4, 'الشحن', grid(d('shipDate', 'تاريخ الشحن الفعلي') + fld('رقم بوليصة الشحن', iv('x.blNo', x.blNo)) + fld('رقم الحاوية', fv('container_no', x)) + fld('رقم الختم', fv('seal_no', x))))
  + card(5, 'المخلص والبيان الجمركي', grid(fld('اسم المخلص الجمركي', fv('broker_name', x)) + fld('رقم رخصة المخلص', fv('broker_license_no', x)) + fld('هاتف المخلص', fv('broker_phone', x, { num: 1 })) + fld('رقم التفويض في فسح', fv('fasah_authorization_no', x)) + fld('التفويض من تاريخ', fv('appointment_from', x, { type: 'date' })) + fld('التفويض إلى تاريخ', fv('appointment_to', x, { type: 'date' })) + fld('رقم البيان الجمركي', iv('k.decl', cl.decl, { num: 1 })) + d('declDate', 'تاريخ تقديم البيان')) + `<div style="margin-top:10px">${box(bad.ok ? 'ok' : 'warn', bad.ok ? 'التفويض مسجل وساري.' : esc(bad.why) + '.')}<b style="font-size:14px">تفويض المخلص في فسح</b><ol style="margin:4px 0 8px;padding-inline-start:20px;line-height:1.9"><li>ادخل إلى منصة فسح بحساب المنشأة المستوردة.</li><li>أدخل رقم رخصة المخلص ومدة التفويض.</li><li>اضغط «إنشاء تفويض»، ثم انتظر رسالة التأكيد، وسجّل المدة هنا.</li></ol><small style="color:var(--mute)">يقدم البيان مخلص مرخص، أو مندوب مرخص يعمل لدى المستورد. ${sea ? 'والبيان المسبق إلزامي للشحن البحري، أي قبل وصول السفينة.' : ''}</small></div>`, (last ? `<button class="btn g" data-im="brklast:${last.id}">استخدام مخلص الشحنة ${esc(last.x.no || '')}</button>` : '') + '<button class="btn g" data-im="form:broker_appointment">خطاب التكليف</button>')
  + card(6, 'الوصول والمراجعة والتفتيش', grid(d('arrDate', 'تاريخ الوصول الفعلي') + d('revDate', 'تاريخ انتهاء المراجعة')) + `<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:8px">${chkb('k.xray', cl.xray, 'مرت بالأشعة')}${chkb('k.insp', cl.insp, 'فُتشت')}${chkb('k.sample', cl.sample, 'سُحبت منها عينة')}</div><small style="color:var(--mute)">تستهدف الجمارك الفسح خلال ساعتين بعد اكتمال المتطلبات.</small>${cl.sample ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line2)"><b>العينة والتعهد بعدم التصرف</b><div style="margin-top:8px">${box(h.fail ? 'bad' : h.held ? 'warn' : 'ok', h.fail ? 'النتيجة غير مطابقة: لا تُباع البضاعة، ويُتابع الإجراء مع الجهة.' : h.held ? 'لا تُباع البضاعة ولا تُنقل ولا تُستخدم قبل ظهور النتيجة ورفع الحجز، حتى لو وصلت إلى المستودع. وبيعها قبل ذلك يعرّض المستورد لغرامة.' : 'ظهرت النتيجة أو رُفع الحجز.')}</div>${grid(fld('رقم التعهد', fv('undertaking_no', x)) + fld('تاريخ التعهد', fv('undertaking_date', x, { type: 'date' })) + fld('الجهة الطالبة', fv('requesting_authority', x)) + fld('تاريخ سحب العينة', fv('sample_date', x, { type: 'date' })) + fld('المختبر', fv('laboratory_name', x)) + fld('النتيجة', sv('g.lab_result', f.lab_result, [['pass', 'مطابق'], ['fail', 'غير مطابق']], 'لم تظهر بعد')) + fld('تاريخ النتيجة', fv('result_date', x, { type: 'date' })) + fld('تاريخ رفع الحجز', fv('hold_release_date', x, { type: 'date' })))}<div style="margin-top:8px"><button class="btn g" data-im="form:hold_record">سجل البضاعة تحت التعهد</button></div></div>` : ''}`)
  + card(7, 'السداد والفسح', box('info', `المستحق للجمارك: <b class="num">${amt(c.ok, c.due)}</b> ريال${c.ok ? `: جمارك ${money(c.duty)}، ومقابل خدمات ${money(c.svc)}${c.vatDeferred ? '، والضريبة في الإقرار الضريبي' : '، وضريبة ' + money(c.vat)}` : `. ينقص: ${esc(c.miss.join('، '))}`}`) + grid(fld('طريقة السداد', sv('k.payMode', cl.payMode, PAYMODES.map(p => [p, PAYN[p]]), 'اختر الطريقة')) + (deferred(x) ? d('dueDate', 'تاريخ استحقاق الرسوم المؤجلة') : '') + d('paidDate', 'تاريخ السداد') + fld('المبلغ المسدَّد فعليًا (ر.س)', iv('k.paidAmt', cl.paidAmt, { num: 1, type: 'number', step: 'any' })) + d('relDate', 'تاريخ الفسح') + fld('رقم الفاتورة الجمركية', iv('k.custInv', cl.custInv, { num: 1 }))))
  + card(8, 'الخروج والنقل', grid(fld('شركة النقل البري', fv('land_carrier_name', x)) + d('exitDate', 'تاريخ الخروج من المنفذ') + (x.mode === 'air' ? '' : d('cntDue', 'آخر موعد لإعادة الحاوية الفارغة') + d('cntRet', 'تاريخ إعادة الحاوية') + fld('أجرة تأخير الحاوية لليوم (ر.س)', iv('k.cntRate', cl.cntRate, { num: 1, type: 'number', step: 'any' })))) + (cntLate(x, today) ? `<div style="margin-top:8px">${box(cl.cntRet ? 'warn' : 'bad', cntLate(x, today))}</div>` : '') + `<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn g" data-im="form:goods_receipt">محضر الاستلام</button><button class="btn g" data-im="tab:wh">تسجيل الكميات المستلمة</button></div>`)
  + card(0, 'أجرة التخزين في المنفذ', `${s ? box(!s.known ? 'warn' : s.left < 0 ? 'bad' : s.left <= 2 && !s.out ? 'warn' : 'ok', `${s.out ? 'بقيت البضاعة في المنفذ' : 'البضاعة في المنفذ منذ'} ${nDays(s.days)}${s.known ? (s.left >= 0 ? `، والمتبقي من أيام السماح: ${s.left}` : `، بعد السماح بمقدار ${nDays(-s.left)}`) + (s.tiers ? `، والأجرة التقديرية <b class="num">${money(s.cost)}</b> ريال` : s.left < 0 ? (air ? '. أدخل الوزن وأجرة الكيلوغرام لتقدير المبلغ' : '. أدخل شرائح الأجرة لتقدير المبلغ') : '') : '. أدخل أيام السماح من تعرفة المحطة'}.`) : '<div style="color:var(--mute);margin-bottom:8px">تُحسب بعد تسجيل تاريخ الوصول.</div>'}${grid(fld('أيام السماح المجانية', iv('s.free', sto.free, { num: 1, type: 'number', step: '1' })) + fld('يبدأ الاحتساب من (إن اختلف عن الوصول)', iv('s.from', sto.from, { type: 'date' })) + (air ? fld('وزن البضاعة (كجم)', iv('s.kg', sto.kg, { num: 1, type: 'number', step: 'any' })) + fld('أجرة الكيلوغرام في اليوم (ر.س)', iv('s.kr', sto.kr, { num: 1, type: 'number', step: 'any' })) : ''))}
    ${(sto.tiers || []).map((t, i) => `<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;margin-top:10px;align-items:end">${fld(i === sto.tiers.length - 1 ? 'عدد الأيام (الشريحة الأخيرة تستمر)' : 'عدد الأيام', iv('t.' + i + '.n', t.n, { num: 1, type: 'number', step: '1' }))}${fld('أجرة اليوم (ر.س)', iv('t.' + i + '.r', t.r, { num: 1, type: 'number', step: 'any' }))}${ro ? '' : `<button class="btn g" data-im="delt:${i}">حذف</button>`}</div>`).join('')}<small style="display:block;margin-top:8px;color:var(--mute)">${air ? 'في المطار تُحسب الأجرة غالبًا بالوزن: الأيام بعد المهلة × الوزن × أجرة الكيلوغرام. وإن كانت المهلة بالساعات فاكتب ما يقابلها من أيام. ' : ''}تختلف الأجرة بين المحطات، وتُنقل من تعرفة المحطة نفسها. ولا تُضاف إلى التكلفة تلقائيًا؛ يُسجَّل المدفوع فعليًا في تبويب «التكلفة».</small>`, ro ? '' : '<button class="btn g" data-im="addt">+ شريحة أجرة</button>');
}

// ---------- النماذج ----------
const infoOf = co => { const s = ENV.setup(co) || {}, i = s.info || {}, it = s.items || {}; return { ...i, cr: i.cr || (it.s_cr || {}).ref || '' }; };
const formCtx = x => { const a = x.appr || {}, ok = apprState(x) === 'approved', d = ok && a.at ? new Date(a.at) : null; return { calc: calcShip(x), info: infoOf(x.co), co: x.co ? N.coName(x.co) : '', approved: ok, approvedOn: d ? N.cairoDate(d) : '' }; };
function openForm(k, id) {
  const f = F.formById(k), x = S.d.x; if (!f) return; const sv0 = id && (x.forms || []).find(z => z.id === id), c = formCtx(x);
  const v = F.fill(f, x, c); // ما حُفظ في النموذج يغلب، وما بقي فارغًا فيه يُكمَّل من الشحنة
  if (sv0) f.sections.forEach(s => { if (s.kind === 'fields') s.fields.forEach(q => { if (has(sv0.v[q.key]) || sv0.v[q.key] === false) v[q.key] = sv0.v[q.key]; }); else if (s.kind === 'checklist') s.items.forEach(i => { v[i.key] = !!sv0.v[i.key]; }); else if (sv0.v[s.id]) v[s.id] = copy(sv0.v[s.id]); });
  S.form = { k, id: sv0 ? sv0.id : '', v: F.compute(f, v), dirty: false, saved: sv0 || null }; S.tab = 'forms';
}
const PVC = () => { if (!document.getElementById('impFcss')) { const e = document.createElement('style'); e.id = 'impFcss'; e.textContent = F.EDIT_CSS + F.PRINT_CSS + STP_CSS + G.GUIDE_CSS; document.head.appendChild(e); } };
// المتصفح العربي يعكس حروف «يوم/شهر/سنة» في خانة التاريخ الفارغة، فتُعاد إلى اتجاهها الصحيح
const STP_CSS = 'input::-webkit-datetime-edit-year-field,input::-webkit-datetime-edit-month-field,input::-webkit-datetime-edit-day-field{unicode-bidi:normal!important}@media(min-width:700px){#impTabs{flex-wrap:wrap}#impTabs button{padding:10px 12px}}.istp{list-style:none;margin:6px 0 12px;padding:0;display:grid;grid-template-columns:repeat(8,1fr);gap:4px}.istp li{text-align:center;font-size:11.5px;line-height:1.3;color:var(--mute);position:relative}.istp li::before{content:"";position:absolute;top:13px;height:3px;width:100%;inset-inline-start:-50%;background:var(--line)}.istp li:first-child::before{display:none}.istp li.okd::before,.istp li.on::before{background:var(--ok)}.istp i,.inum{font-style:normal;display:inline-flex;width:28px;height:28px;border-radius:50%;align-items:center;justify-content:center;background:var(--line);color:var(--mute);font-weight:700;font-size:14px;position:relative;z-index:1;flex:none}.istp i{margin:0 auto 4px;display:flex}.istp .okd i,.inum.okd{background:var(--ok);color:#fff}.istp .on i,.inum.on{background:var(--p);color:#fff}.istp .on{color:var(--p);font-weight:700}.ghd{display:flex;gap:10px;align-items:center;width:100%;border:0;background:none;font:inherit;cursor:pointer;padding:4px 0;text-align:start;color:inherit}@media(max-width:600px){.istp{grid-template-columns:repeat(4,1fr);row-gap:10px}.istp li:nth-child(5)::before{display:none}}';
// معاينة ثم طباعة أو حفظ PDF؛ يحمل الملف اسم النموذج ورقم الشحنة
function preview(html, title) {
  closePv(); const el = document.createElement('div'); el.id = 'pvRoot'; el.className = 'pvl'; el.dataset.title = title;
  el.innerHTML = `<style>${PAGE_TXT}</style><div class="pvb"><button class="btn" data-im="pvprint">طباعة أو حفظ PDF</button><button class="btn g" data-im="pvclose">إغلاق</button></div>${html}`; document.body.appendChild(el); document.body.classList.add('pvp');
  // ما زاد قليلًا عن صفحة A4 يُصغَّر ليبقى في صفحة واحدة
  const m = el.querySelector('.fm'); if (m) { const o = m.style.cssText; m.style.cssText = 'width:703px;padding:0;border:0'; const k = 1030 / m.scrollHeight; m.style.cssText = o; if (k < 1 && k > .74) el.querySelector('style').textContent += `@media print{#pvRoot .fm{zoom:${Math.max(k - .005, .74).toFixed(3)}}}`; }
}
function closePv() { const e = document.getElementById('pvRoot'); if (e) e.remove(); document.body.classList.remove('pvp'); }
function printPv() { const e = document.getElementById('pvRoot'); if (!e) return; const t = document.title; document.title = e.dataset.title; const back = () => { document.title = t; removeEventListener('afterprint', back); }; addEventListener('afterprint', back); window.print(); setTimeout(back, 1500); }
function printForm(k, v, x, blank) { const f = F.formById(k), i = x ? infoOf(x.co) : {}; preview(F.printHtml(f, v, { co: x ? i.name || N.coName(x.co) : '', cr: i.cr, ref: x ? x.no : '', blank }), `نموذج ${f.number} - ${f.title_ar.replace(/[:/\\]/g, ' -')}${x && x.no ? ' - ' + x.no : ''}`); }
const missHtml = (f, v) => { const M = F.missing(f, v), o = f.sections.filter(s => F.byOther(f, s)).map(s => s.title_ar); return (M.length ? box('warn', `<b>خانات مطلوبة لم تكتمل: ${M.length}</b><div style="margin-top:3px">${esc(M.slice(0, 12).map(m => m[1]).join('، '))}${M.length > 12 ? '…' : ''}</div><small style="color:var(--mute)">تُطبع فارغة لتُكتب باليد إن لزم.</small>`) : box('ok', 'اكتملت الخانات المطلوبة.')) + (o.length ? box('info', `يملؤه الطرف الآخر على النسخة المرسلة: ${esc(o.join('، '))}.`) : ''); };
function formsTab(x) {
  const ro = !canEdit(), FF = S.form;
  if (FF) {
    const f = F.formById(FF.k), sg = FF.saved && FF.saved.signed;
    return `<div class="card" style="margin-bottom:12px"><h3><span><span class="tag">نموذج ${f.number}</span> ${esc(f.title_ar)}</span><button class="btn g" data-im="fback">كل النماذج</button></h3>
     <div style="color:var(--mute);margin-bottom:8px">${esc(f.instruction_ar || '')}${f.language === 'ar-en' ? ' يُطبع بالعربية والإنجليزية.' : ''}</div>${f.needs_review ? box('warn', esc(f.review_note_ar)) : ''}${f.platform_note_ar ? box('info', esc(f.platform_note_ar)) : ''}<div id="impMiss">${missHtml(f, FF.v)}</div>
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">${ro ? '' : `<button class="btn" data-im="fsave">حفظ في ملف الشحنة</button>`}<button class="btn g" data-im="fprint">معاينة وطباعة أو PDF</button>${!ro && FF.id ? `<label class="btn g" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : sg ? 'استبدال النسخة الموقعة' : 'رفع النسخة الموقعة'}<input type="file" id="impSign" style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp"></label>` : ''}${sg ? `<a class="btn g" href="${esc(sg.url)}" target="_blank" rel="noopener">عرض النسخة الموقعة</a>` : ''}<span id="impFDirty" style="color:var(--warn);font-size:13px;align-self:center">${FF.dirty ? 'تغييرات غير محفوظة' : ''}</span></div>
     <small style="display:block;margin-top:8px;color:var(--mute)">عُبئ من بيانات الشحنة. ما تكتبه هنا وكان ناقصًا في الشحنة يُحفظ فيها أيضًا، فيظهر في بقية النماذج.</small></div>${F.editHtml(f, FF.v, inp, ro)}`;
  }
  if (!x.line) return '<div class="card empty">اختر نوع المنتج من تبويب «البيانات» لتظهر نماذجه.</div>';
  const c = formCtx(x), si = STG.indexOf(x.stage), saved = x.forms || [];
  const row = f => { const M = F.missing(f, F.fill(f, x, c)), L = saved.filter(z => z.k === f.id); return `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:220px"><b>${f.number}. ${esc(f.title_ar)}</b><div style="font-size:13px;color:var(--mute)">${f.language === 'ar-en' ? 'عربي وإنجليزي' : 'عربي'} · ${M.length ? `<span style="color:var(--warn)">ينقصه ${M.length} من بيانات الشحنة</span>` : '<span style="color:var(--ok)">جاهز للطباعة</span>'}</div></div><button class="btn g" data-im="form:${f.id}">${L.length ? 'نسخة جديدة' : ro ? 'عرض' : 'تعبئة'}</button></div>
    ${L.map(z => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px;padding:7px 10px;border-radius:10px;background:var(--line2)"><small style="flex:1;min-width:180px">حفظه ${esc(z.upBy || z.by)} · ${when(z.upAt || z.at)} ${z.signed ? tag('موقّع', 'ok') : ''}</small>${z.signed ? `<a class="btn g" href="${esc(z.signed.url)}" target="_blank" rel="noopener">الموقّع</a>` : ''}<button class="btn g" data-im="form:${f.id}:${z.id}">فتح</button><button class="btn g" data-im="fprints:${z.id}">طباعة</button>${ro ? '' : `<button class="btn g" data-im="fdel:${z.id}">حذف</button>`}</div>`).join('')}</div>`; };
  return [...Array(8).keys(), -1].map(s => { const L = F.formsAt(x.line, s); return L.length ? `<div class="card" style="margin-bottom:12px;${s === si ? 'border-color:var(--p)' : ''}"><h3><span>${s >= 0 ? `<span class="inum ${s < si ? 'okd' : s === si ? 'on' : ''}">${s + 1}</span> ${esc(STG[s])}` : 'ملف الشحنة كاملًا'}</span></h3>${L.map(row).join('')}</div>` : ''; }).join('') + `<div class="card"><h3>نماذج رسمية لها نسخة لدى الجهة</h3>${F.SPEC.official_forms_not_reproduced.map(o => `<div style="padding:6px 0;border-bottom:1px solid var(--line2)"><b>${esc(o.name_ar)}</b>: ${esc(o.authority_ar)}</div>`).join('')}</div>`;
}
async function saveForm() {
  const x = S.d.x, FF = S.form, f = F.formById(FF.k), at = Date.now(); if (!x.no && !(await saveShip(true))) return;
  const done = F.writeBack(f, FF.v, S.d.x, formCtx(S.d.x)), L = (S.d.x.forms ||= []), old = FF.id && L.find(z => z.id === FF.id), rec = old || { id: 'f' + at.toString(36) + Math.random().toString(36).slice(2, 5), k: FF.k, at, by: N.ME.name };
  Object.assign(rec, { v: copy(FF.v), upAt: at, upBy: N.ME.name }); if (!old) L.push(rec);
  (S.d.x.log ||= []).push({ at, d: N.cairoDate(), by: N.ME.name, t: `${old ? 'عدّل' : 'حفظ'} نموذج «${f.title_ar}»` + (done.length ? `، وأُكملت منه بيانات الشحنة: ${done.join('، ')}` : '') });
  if (!(await saveShip(true))) return; const z = (S.d.x.forms || []).find(q => q.id === rec.id) || rec;
  S.form = { ...FF, id: rec.id, saved: z, dirty: false }; N.audit(`نموذج ${f.title_ar} لشحنة ${S.d.x.no}`); S.msg = 'حُفظ النموذج في ملف الشحنة.' + (done.length ? ' وأُكملت من النموذج بيانات الشحنة: ' + done.join('، ') + '.' : '') + (S.moved ? ' ' + S.moved : ''); N.render();
}
// قائمة المراجعة المطبوعة: بنود الدليل، ومعلَّم منها ما اكتمل في الشحنة
function checklistHtml(x) {
  const today = N.cairoDate(), it = itemsOf(x, today), i = infoOf(x.co), cl = x.clr || {}, c = calcShip(x), bx = ok => `<span class="bx">${ok && !x.blank ? '✓' : ''}</span>`, s = storageOf(x, today);
  const st = k => k === 1 ? setupGaps(x, today).map(g => [g.t, g.ok]) : k === 4 ? [...it.filter(z => z.s === 4).map(z => [z.t, z.st.ok]), ['البيان الجمركي مقدم' + (x.mode === 'sea' ? ' قبل وصول السفينة' : ''), !!cl.declDate && !(x.mode === 'sea' && cl.arrDate && cl.declDate > cl.arrDate)]] : k === 5 ? [['انتهت المراجعة والتفتيش', !!cl.revDate], ...(cl.sample ? [['نتيجة المختبر مطابقة قبل البيع', facts(x).lab_result === 'pass']] : [])] : k === 6 ? [['سداد الجمارك والضريبة', !!cl.paidDate], ['الفسح واستلام الفاتورة الجمركية', !!cl.relDate]] : k === 7 ? [...it.filter(z => z.s === 7).map(z => [z.t, z.st.ok]), ...(x.mode === 'air' ? [] : [['إعادة الحاوية الفارغة', !!cl.cntRet]])] : k === 8 ? it.filter(z => z.s === 8).map(z => [z.t, z.st.ok]) : it.filter(z => z.s === k).map(z => [z.t + (z.v ? ' ◆' : ''), z.st.ok]);
  const cell = (l, v) => `<div class="c" style="grid-column:span 3"><div class="l">${l}</div><div class="v">${esc(v || '')}</div></div>`;
  return `<div class="fm"><div class="fmh"><div><h1>قائمة مراجعة الشحنة</h1></div><div class="co">${x.blank ? '' : esc(i.name || N.coName(x.co) || '')}</div></div><div class="g">${cell('رقم الشحنة', x.no)}${cell('المنتج', lineName(x.line))}${cell('المورد', x.supplier)}${cell(cl.arrDate ? 'تاريخ الوصول' : 'الوصول المتوقع', cl.arrDate || x.eta)}${cell('المرحلة الحالية', x.stage)}${cell('المستحق للجمارك (ريال)', c.ok ? money(c.due) : '')}${cell('المخلص الجمركي', facts(x).broker_name)}${cell('أيام في المنفذ', s ? String(s.days) : '')}</div>
   <div style="columns:2;column-gap:14px;margin-top:8px">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => { const L = st(k); return L.length ? `<div style="break-inside:avoid;margin-bottom:8px"><h3 style="margin-top:2px">${k < 8 ? `${k + 1}. ${STG[k]}` : 'بعد المستودع'}</h3>${L.map(z => `<div style="padding:2.5px 0;display:flex;gap:7px"><span>${bx(z[1])}</span><span>${esc(z[0])}</span></div>`).join('')}</div>` : ''; }).join('')}</div>
   <div class="hint warn"><b>أخطاء تكلف مالًا:</b> الشحن قبل صدور الموافقة، واختلاف الفاتورة عن قائمة التعبئة، وتأخر البضاعة في الميناء بعد أيام السماح، وبيع بضاعة عليها تعهد، والتأخر في إعادة الحاوية الفارغة.</div><small>◆ شرط من مصدر غير رسمي، أو يحتاج إلى تأكيد قبل الاعتماد عليه.</small><h3>ملاحظات</h3><div style="border-bottom:1px solid #cfd7e0;height:24px"></div><div style="border-bottom:1px solid #cfd7e0;height:24px"></div><div class="ft"><span>طُبعت في ${today}</span><span>تُحفظ مستندات الشحنة ${param('keepYears')} سنوات على الأقل</span></div></div>`;
}
// حقول الصنف بحسب المنتج: [المفتاح، التسمية، خيارات]
const LF = {
  care: [['reg', 'رقم الإدراج في منصة غد'], ['bt', 'رقم التشغيلة'], ['mf', 'تاريخ الإنتاج', { type: 'date' }], ['ex', 'تاريخ الانتهاء', { type: 'date' }], ['bc', 'الباركود'], ['ps', 'حجم العبوة']],
  med: [['md', 'الطراز'], ['reg', 'رقم إذن التسويق (MDMA)'], ['rc', 'فئة الخطورة', { sel: ['A', 'B', 'C', 'D'] }], ['sn', 'الرقم التسلسلي'], ['bt', 'رقم التشغيلة'], ['mf', 'تاريخ الإنتاج', { type: 'date' }], ['ex', 'تاريخ الانتهاء إن وُجد', { type: 'date' }], ['el', 'الجهد والتردد والقابس']],
  cars: [['md', 'الطراز'], ['yr', 'سنة الطراز', { num: 1 }], ['reg', 'رقم الشهادة الخليجية']],
  gen: [['md', 'الطراز'], ['reg', 'رقم شهادة المنتج أو الإقرار'], ['bt', 'رقم التشغيلة'], ['ex', 'تاريخ الانتهاء إن وُجد', { type: 'date' }]]
};
const dealName = d => `${d.x.no || ''} · ${d.x.supplier || ''} · ${(d.x.cars || []).length} سيارة`;
function dealCard(x, ro) {
  const D = S.deals, cur = x.deal && ENV.deal(x.deal); if (D === null) loadDeals();
  const L = Array.isArray(D) ? D.filter(d => cos().includes(d.company_id) && !d.x.closed) : [], other = x.deal ? ships().filter(r => r.id !== S.d.id && r.x.deal === x.deal).map(r => r.x.no) : [];
  return `<div class="card" style="margin-top:12px"><h3>صفقة السيارات المرتبطة</h3><div style="color:var(--mute);margin-bottom:8px">الشراء والدفعات والبيع والقيود تبقى في قسم «استيراد السيارات»، وهذا الملف يتابع الموافقات والتخليص. اربطهما فتُنقل السيارات وأرقام الهياكل والمورد من الصفقة، ولا تُدخل مرتين.</div>
  ${D === 'no' ? box('warn', 'لا تملك صلاحية قراءة صفقات السيارات، فاطلب من المدير ربط الصفقة.') : D === null || D === 'load' ? '<span class="spin"></span> جارٍ التحميل…' : L.length || cur ? `${grid(fld('الصفقة', sv('x.deal', x.deal, [...(cur && !L.includes(cur) ? [cur] : []), ...L].map(d => [d.id, dealName(d)]), 'غير مرتبطة')))}${cur ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${ro ? '' : '<button class="btn g" data-im="dealfill">نقل بيانات الصفقة إلى الشحنة</button>'}<a class="btn g" href="#car_deals" data-c="open:${esc(cur.id)}">فتح الصفقة</a></div>` : ''}${other.length ? `<div class="note" style="margin-top:8px">الصفقة مرتبطة أيضًا بالشحنة ${esc(other.join('، '))}.</div>` : ''}` : '<div class="empty">لا توجد صفقات سيارات مفتوحة.</div>'}</div>`;
}
async function loadDeals() {
  if (S.deals) return; S.deals = 'load';
  try { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', '==', 'car'))), L = []; s.forEach(d => { const r = d.data(); if (r.car === 'deal' && !r.void && r.x) L.push(r); }); S.deals = L; } catch (e) { S.deals = 'no'; }
  N.render();
}
function tabBody(x) {
  const ro = !canEdit();
  if (S.tab === 'data') return (ro ? '' : `<div class="card" style="margin-bottom:12px"><h3>ابدأ من المستندات</h3><div style="color:var(--mute);margin-bottom:8px">اختر الشركة ونوع المنتج، ثم ارفع ما لديك من فاتورة أو بوليصة أو قائمة تعبئة. يتعرف النظام على نوع كل مستند، ويملأ بيانات الشحنة والأصناف، ويبيّن الفروقات.</div><label class="btn" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : 'رفع المستندات'}<input type="file" id="impMulti" multiple style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp"></label></div>`) + `<div class="card"><h3>بيانات الشحنة</h3>${grid(
    fld('الشركة المستوردة', sv('x.co', x.co, cos().map(c => [c, N.coName(c)]), 'اختر الشركة')) + fld('نوع المنتج', sv('x.line', x.line, Object.entries(RULES.lines), 'اختر النوع')) + fld('المرحلة', sv('x.stage', x.stage, STG.map((s, i) => [s, i < 8 ? `${i + 1}. ${s}` : s]))) +
    fld('المورد', iv('x.supplier', x.supplier)) + fld('اسم المصنع', fv('manufacturer_name', x)) + fld('بلد المصنع', fv('manufacturer_country', x)) + fld('بلد المنشأ', iv('x.country', x.country)) + fld('رقم أمر الشراء', fv('purchase_order_no', x)) + fld('شرط التسليم', iv('x.incoterm', x.incoterm, { ph: 'مثال: FOB' })) +
    fld('وسيلة الشحن', sv('x.mode', x.mode, Object.entries(MODES), 'اختر')) + fld('ميناء أو مطار الشحن', iv('x.pol', x.pol)) + fld('منفذ الدخول إلى المملكة', iv('x.pod', x.pod)) + fld('موعد الشحن المتوقع', iv('x.etd', x.etd, { type: 'date' })) + fld('موعد الوصول المتوقع', iv('x.eta', x.eta, { type: 'date' })) +
    fld('رقم بوليصة الشحن', iv('x.blNo', x.blNo)) + fld('السفينة أو الرحلة', iv('x.vessel', x.vessel)) + (x.mode === 'air' ? '' : fld('نوع الحاوية وعددها', fv('container_type', x)))
  )}${x.line === 'cars' ? `<div style="margin-top:12px">${fld('أرقام هياكل السيارات (رقم في كل سطر)', `<textarea data-iv="x.vins" ${ro ? 'disabled' : ''} rows="5" style="${inp};direction:ltr;text-align:left">${esc(x.vins || '')}</textarea>`)}${(() => { const s = AUTO.a_vin(x); return x.vins || calcShip(x).qty ? `<small style="color:${s.ok ? 'var(--ok)' : 'var(--warn)'}">${s.ok ? `${vinList(x).length} رقم هيكل صحيح، بعدد السيارات` : esc(s.why)}</small>` : ''; })()}</div>` : ''}
  <div style="margin-top:12px">${fld('ملاحظات', `<textarea data-iv="x.notes" ${ro ? 'disabled' : ''} rows="3" style="${inp}">${esc(x.notes || '')}</textarea>`)}</div></div>${x.line === 'cars' ? dealCard(x, ro) : ''}`;
  if (S.tab === 'lines') {
    const X = LF[x.line] || [['reg', 'رقم الشهادة أو الموافقة'], ['bt', 'رقم التشغيلة'], ['ex', 'تاريخ الانتهاء إن وُجد', { type: 'date' }]], n = (k, l) => `l.${l}.${k}`, arr = (x.clr || {}).arrDate || x.eta;
    return `<div class="card" style="margin-bottom:12px"><h3>الأصناف ${tag(String((x.lines || []).length), '')}${ro ? '' : `<button class="btn" data-im="addl">+ صنف</button>`}</h3>${!x.cur ? `<div class="note">اختر عملة فاتورة المورد من تبويب «التكلفة».</div>` : ''}<div style="color:var(--mute)">البند الجمركي 12 رقمًا، ونسبة الجمارك كما أكدها المخلص كتابةً. لا يفترض النظام أي نسبة. ${DUTY_HINT[x.line] ? `<b>${esc(DUTY_HINT[x.line])}</b>` : ''}</div></div>
    ${(x.lines || []).map((l, i) => { const lg = x.line === 'med' ? lifeGap(l, arr) : ''; return `<div class="card" style="margin-bottom:12px"><h3><span>الصنف ${i + 1}</span>${ro ? '' : `<button class="btn g" data-im="dell:${i}">حذف</button>`}</h3><div class="fgrid"><label class="f4">الاسم${iv(n('n', i), l.n)}</label><label class="f4">البند الجمركي (12 رقمًا)${iv(n('hs', i), l.hs, { num: 1 })}</label><label class="f4">نسبة الجمارك %${iv(n('duty', i), l.duty, { num: 1, type: 'number', step: 'any' })}</label><label class="f4">الكمية${iv(n('q', i), l.q, { num: 1, type: 'number', step: 'any' })}</label><label class="f4">سعر الوحدة (${esc(x.cur || 'عملة المورد')})${iv(n('up', i), l.up, { num: 1, type: 'number', step: 'any' })}</label><label class="f4">سعر البيع المخطط (ر.س)${iv(n('sp', i), l.sp, { num: 1, type: 'number', step: 'any' })}</label>${X.map(k => `<label class="f4">${esc(k[1])}${(k[2] || {}).sel ? sv(n(k[0], i), l[k[0]], k[2].sel, 'اختر') : iv(n(k[0], i), l[k[0]], k[2])}</label>`).join('')}</div>${lg ? `<div style="margin-top:8px">${box('warn', esc('الصلاحية عند الوصول: ' + lg))}</div>` : ''}</div>`; }).join('') || '<div class="card empty">لم تُضف أصناف بعد.</div>'}`;
  }
  if (S.tab === 'chk') return chkTab(x);
  if (S.tab === 'clr') return clrTab(x);
  if (S.tab === 'forms') return formsTab(x);
  if (S.tab === 'cost') {
    const c = calcShip(x), pc = v => (+num(v).toFixed(4)).toString(), row = (t, how, v, cls) => `<tr ${cls ? 'style="background:var(--line2);font-weight:700"' : ''}><td data-l="البند">${t}</td><td data-l="الحساب"><small style="color:var(--mute)">${how}</small></td><td data-l="ريال" class="num">${v}</td></tr>`;
    return `<div class="card"><h3>ثمن البضاعة والشحن</h3>${grid(
      fld('عملة فاتورة المورد', dl('x.cur', x.cur, CURS, { ph: 'مثال: USD' })) + (x.cur && x.cur !== 'SAR' ? fld('سعر الصرف (ريال لكل وحدة)', iv('x.fx', x.fx, { num: 1, type: 'number', step: 'any' })) : '') +
      fld('الشحن الدولي (ر.س)', iv('x.freight', x.freight, { num: 1, type: 'number', step: 'any' })) + fld('التأمين (ر.س)', iv('x.insurance', x.insurance, { num: 1, type: 'number', step: 'any' })) + fld('تكاليف أخرى حتى الوصول (ر.س)', iv('x.otherPre', x.otherPre, { num: 1, type: 'number', step: 'any' })))}</div>
    <div class="card scroll" style="margin-top:12px"><h3><span>حساب الجمارك والضريبة</span>${gdBtn('co', 'طريقة الحساب في الدليل')}</h3>${c.miss.length ? box('warn', 'أكمل: ' + esc(c.miss.join('، ')) + '.') : ''}<table class="stack"><thead><tr><th>البند</th><th>الحساب</th><th>ريال</th></tr></thead><tbody>
      ${row('ثمن البضاعة', x.cur && x.cur !== 'SAR' ? `<bdi dir="ltr">${fmtN(c.goods)} ${esc(x.cur)} × ${c.rate || '؟'}</bdi>` : 'مجموع الأصناف', money(c.goodsS))}${row('الشحن والتأمين', 'حتى الوصول', money(c.pre))}${row('القيمة الجمركية (CIF)', 'ثمن البضاعة + الشحن + التأمين', money(c.cif), 1)}
      ${row('الجمارك', 'نسبة كل صنف × قيمته الجمركية', amt(c.dutyOk, c.duty))}${row('مقابل الخدمات الجمركية', c.svc !== c.svcCalc ? `المدفوع فعليًا، والمحسوب ${fmtN(c.svcCalc)}` : `${pc(c.svcPct)}% من القيمة الجمركية، بين ${pc(c.svcMin)} و${pc(c.svcMax)} ريال`, money(c.svc))}${row('ضريبة القيمة المضافة', `${pc(c.vatRate)}% × (القيمة الجمركية + الجمارك)`, amt(c.dutyOk, c.vat))}
      ${row('المستحق للجمارك', c.vatDeferred ? 'الجمارك + مقابل الخدمات، والضريبة في الإقرار الضريبي' : 'الجمارك + مقابل الخدمات + الضريبة، ويُدفع قبل الفسح', amt(c.ok, c.due), 1)}</tbody></table>
      <div style="margin-top:12px">${grid(fld('طريقة سداد ضريبة الاستيراد', sv('x.vatMode', x.vatMode, VATMODES, 'مع الجمارك ما لم تُختر طريقة أخرى'), 2) + fld('نسبة ضريبة مختلفة لهذه الشحنة % (إن وُجدت)', iv('x.vatRate', x.vatRate, { num: 1, type: 'number', step: 'any', ph: pc(param('vat')) + ' من القواعد' })))}</div><small style="color:var(--mute)">يخصم المستورد المسجل الضريبة من ضريبة مبيعاته، بشرط أن يكون هو المسمى في البيان.</small></div>
    <div class="card" style="margin-top:12px"><h3>التكاليف الأخرى داخل المملكة (ر.س)${ro ? '' : `<button class="btn g" data-im="addex">+ بند آخر</button>`}</h3>${grid(FEES.map(f => fld(f[1], iv('f.' + f[0], (x.fees || {})[f[0]], { num: 1, type: 'number', step: 'any' }))).join(''))}
      ${(x.ex || []).map((e, i) => `<div style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;margin-top:10px;align-items:end">${fld('بند آخر', iv('e.' + i + '.n', e.n))}${fld('المبلغ (ر.س)', iv('e.' + i + '.a', e.a, { num: 1, type: 'number', step: 'any' }))}${ro ? '' : `<button class="btn g" data-im="delex:${i}">حذف</button>`}</div>`).join('')}</div>
    <div class="card scroll" style="margin-top:12px"><h3>التكلفة الواصلة لكل صنف <button class="btn g" data-im="form:arrival_cost_record">سجل الوصول والتكلفة</button></h3>${c.rows.length ? `<table class="stack"><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمة البضاعة</th><th>القيمة الجمركية</th><th>الجمارك</th><th>التكلفة الواصلة</th><th>تكلفة الوحدة</th><th>سعر البيع المخطط</th></tr></thead><tbody>${c.rows.map((r, i) => `<tr><td data-l="الصنف">${esc(x.lines[i].n || 'صنف ' + (i + 1))}</td><td data-l="الكمية" class="num">${fmt(r.q)}</td><td data-l="قيمة البضاعة" class="num">${money(r.g)}</td><td data-l="القيمة الجمركية" class="num">${money(r.cif)}</td><td data-l="الجمارك" class="num">${has(x.lines[i].duty) ? money(r.duty) : '—'}</td><td data-l="الواصلة" class="num">${amt(c.ok, r.land)}</td><td data-l="تكلفة الوحدة" class="num"><b>${amt(c.ok, r.unit)}</b></td><td data-l="سعر البيع" class="num">${r.sp ? money(r.sp) : '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">أضف الأصناف لتظهر التكلفة.</div>'}</div>
    ${x.deal ? `<div class="card" style="margin-top:12px">${box('info', 'هذه الشحنة مرتبطة بصفقة سيارات، فتُسجَّل القيود في الصفقة وحدها حتى لا تتكرر.')}</div>` : c.ok ? `<div class="card" style="margin-top:12px"><h3>القيد المحاسبي المقترح عند اعتماد التكلفة</h3><table class="stack"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
      <tr><td data-l="الحساب">1131 — المخزون (بالتكلفة الواصلة)</td><td data-l="مدين" class="num">${money(c.landed)}</td><td></td></tr><tr><td data-l="الحساب">1123 — ضريبة القيمة المضافة (مدخلات)</td><td data-l="مدين" class="num">${money(c.vat)}</td><td></td></tr>
      <tr><td data-l="الحساب">2101 — الموردون (قيمة البضاعة)</td><td></td><td data-l="دائن" class="num">${money(c.goodsS)}</td></tr><tr><td data-l="الحساب">1112 — البنك أو الجهة الدافعة (الشحن والتأمين والجمارك والضريبة)</td><td></td><td data-l="دائن" class="num">${money(c.landed - c.goodsS + c.vat)}</td></tr></tbody></table>
      <small style="color:var(--mute)">للإرشاد فقط، ولا يُرحَّل شيء تلقائيًا. تُعدَّل الحسابات بحسب جهة السداد الفعلية.</small></div>` : ''}`;
  }
  if (S.tab === 'ai') {
    const G = guard(x, N.cairoDate()), cls = c => c === 'bad' ? '#fdeaea' : c === 'warn' ? '#fff6e0' : '#eef3fb';
    return `<div class="card"><h3>حارس الأخطاء <small style="font-weight:400;color:var(--mute)">(فوري، بدون إنترنت أو ذكاء اصطناعي)</small></h3>${G.length ? G.map(g => `<div style="padding:7px 10px;margin-bottom:6px;border-radius:8px;background:${cls(g.cls)}">${tag(g.cls === 'bad' ? 'خطر' : g.cls === 'warn' ? 'تنبيه' : 'للعلم', g.cls === 'info' ? '' : g.cls)} ${esc(g.m)}</div>`).join('') : '<div style="padding:10px;background:#e8f6ee;border-radius:10px">لا يوجد ما يستدعي التحذير في بيانات هذه الشحنة حاليًا.</div>'}</div>
    <div class="card" style="margin-top:12px"><h3>اسأل المساعد عن هذه الشحنة</h3>${chatHtml(S.d.id, ['ما الذي ينقصني قبل تقديم البيان الجمركي؟', 'ما أخطر نقطة في هذه الشحنة الآن؟', 'اشرح لي الخطوة التالية ببساطة', 'هل يمكنني شحن البضاعة الآن؟'])}</div>`;
  }
  if (S.tab === 'wh') {
    const w = x.wh || {}, st = stock(x), today = N.cairoDate(), mv = w.mv || [];
    const tot = st.reduce((a, r) => { a.bal += r.bal; a.val += r.val; return a; }, { bal: 0, val: 0 });
    if (!(x.lines || []).length) return '<div class="card empty">أضف الأصناف في تبويب «الأصناف» أولًا ليظهر المخزن.</div>';
    const h = holdOf(x);
    return `${h.on && (h.held || h.fail) ? box('bad', h.fail ? 'نتيجة المختبر غير مطابقة: لا يُسجَّل بيع من هذه الشحنة.' : 'البضاعة تحت تعهد بعدم التصرف: لا يُسجَّل بيع قبل نتيجة المختبر ورفع الحجز.') : ''}<div class="card"><h3>موقع التخزين <button class="btn g" data-im="form:goods_receipt">محضر الاستلام</button></h3>${grid(fld('نوع المستودع', dl('w.loc', w.loc, WHLOC)) + fld('اسم المستودع أو رقمه', iv('w.name', w.name)) + fld('تاريخ الاستلام في المستودع', iv('w.date', w.date, { type: 'date' })))}</div>
    <div class="card" style="margin-top:12px"><h3>أرصدة الأصناف</h3><table class="stack"><thead><tr><th>الصنف</th><th>الكمية المطلوبة</th><th>الكمية المستلمة</th><th>المطابقة</th><th>الخارج</th><th>الرصيد</th><th>تكلفة الوحدة</th><th>قيمة الرصيد</th><th>الصلاحية</th></tr></thead><tbody>${st.map(r => `<tr><td data-l="الصنف">${esc(r.n || '—')}</td><td data-l="المطلوبة" class="num">${fmt(r.ord)}</td><td data-l="المستلمة">${iv('w.rec.' + r.i, (w.rec || {})[r.i], { num: 1, type: 'number', step: 'any' })}</td><td data-l="المطابقة">${!has((w.rec || {})[r.i]) ? '—' : r.rec === r.ord ? tag('مطابق', 'ok') : tag((r.rec < r.ord ? 'ناقص ' : 'زائد ') + fmt(Math.abs(r.rec - r.ord)), 'bad')}</td><td data-l="الخارج" class="num">${fmt(r.out)}</td><td data-l="الرصيد" class="num"><b>${fmt(r.bal)}</b></td><td data-l="التكلفة" class="num">${money(r.unit)}</td><td data-l="القيمة" class="num">${money(r.val)}</td><td data-l="الصلاحية">${r.ex ? tag(r.ex, r.ex <= today && r.bal > 0 ? 'bad' : '') : '—'}</td></tr>`).join('')}</tbody><tfoot><tr><td><b>الإجمالي</b></td><td></td><td></td><td></td><td></td><td class="num"><b>${fmt(tot.bal)}</b></td><td></td><td class="num"><b>${money(tot.val)}</b></td><td></td></tr></tfoot></table><small style="color:var(--mute)">تُحتسب تكلفة الوحدة من التكلفة الواصلة (البضاعة والشحن والرسوم) موزعة على الأصناف. الضريبة القابلة للخصم خارجها.</small></div>
    <div class="card" style="margin-top:12px"><h3>حركات المخزن${ro ? '' : `<button class="btn g" data-im="addmv">+ حركة</button>`}</h3>${mv.length ? `<table class="stack"><thead><tr><th>التاريخ</th><th>الصنف</th><th>نوع الحركة</th><th>الكمية</th><th>الجهة أو المرجع</th><th>ملاحظة</th><th></th></tr></thead><tbody>${mv.map((m, i) => `<tr><td data-l="التاريخ">${iv('m.' + i + '.d', m.d, { type: 'date' })}</td><td data-l="الصنف">${sv('m.' + i + '.i', m.i === '' || m.i == null ? '' : String(m.i), (x.lines || []).map((l, k) => [String(k), l.n || ('صنف ' + (k + 1))]), 'اختر')}</td><td data-l="النوع">${sv('m.' + i + '.t', m.t, MVT.map(z => [z[0], z[1]]), 'اختر')}</td><td data-l="الكمية">${iv('m.' + i + '.q', m.q, { num: 1, type: 'number', step: 'any' })}</td><td data-l="الجهة">${iv('m.' + i + '.ref', m.ref)}</td><td data-l="ملاحظة">${iv('m.' + i + '.note', m.note)}</td><td>${ro ? '' : `<button class="btn g" data-im="delmv:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد حركات بعد. سجّل كل خروج أو تسوية جرد ليبقى الرصيد صحيحًا.</div>'}</div>`;
  }
  if (S.tab === 'stm') {
    const t = statement(x), c = t.c, cur = x.cur || '';
    const row = (a, b, cls) => `<tr><td>${a}</td><td class="num" style="${cls || ''}">${b}</td></tr>`;
    return `<div class="card" id="impStm"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">كشف حساب الشحنة ${esc(x.no || '')}</h3><button class="btn g" data-im="print">طباعة الكشف</button></div>
    <small style="color:var(--mute)">${esc(N.coName(x.co))} · ${esc(x.supplier || '')} · ${esc(lineName(x.line))}</small>
    <h3 style="margin-top:16px">أولًا: المورد</h3><table class="stack"><tbody>${row('قيمة البضاعة بالريال' + (cur && cur !== 'SAR' ? ' (' + fmt(c.goods) + ' ' + esc(cur) + ' بسعر ' + c.rate + ')' : ''), money(t.supplier.due))}${t.pays.map(p => row('دفعة ' + esc(p.t || '') + (p.date ? ' بتاريخ ' + esc(p.date) : ''), '(' + money(num(p.amt) * c.rate) + ')')).join('')}${row('<b>المتبقي للمورد</b>', '<b>' + money(t.supplierDue) + '</b>', t.supplierDue > 0.5 ? 'color:#b42318' : '')}</tbody></table>
    <h3 style="margin-top:16px">ثانيًا: الشحن والتخليص</h3><table class="stack"><tbody>${t.clr.length ? t.clr.map(r => row(esc(r.t), money(r.a))).join('') : row('لا توجد بنود مسجلة', '—')}${row('<b>إجمالي الشحن والتخليص</b>', '<b>' + money(t.clrTotal) + '</b>')}${row('حالة السداد', t.cleared ? 'سُدِّدت بتاريخ ' + esc(t.paidDate) : (t.payMode ? esc(t.payMode) + (t.due ? ' — استحقاق ' + esc(t.due) : '') : 'لم تُسدَّد بعد'))}</tbody></table>
    <h3 style="margin-top:16px">ثالثًا: ضريبة القيمة المضافة على الاستيراد (${fmt(c.vatRate)}%)</h3><table class="stack"><tbody>${row('الضريبة', money(t.vat.a))}${row('طريقة السداد', t.vat.mode === 'return' ? 'يُبلَّغ عنها في الإقرار الضريبي' : t.vat.mode === 'border' ? 'تُسدَّد عند الحدود' : 'لم تُحدَّد')}</tbody></table><small style="color:var(--mute)">الضريبة قابلة للخصم وليست جزءًا من تكلفة المخزون.</small>
    <h3 style="margin-top:16px">الخلاصة</h3><table class="stack"><tbody>${row('<b>التكلفة الواصلة للشحنة</b>', '<b>' + money(c.landed) + '</b>')}${row('إجمالي ما يُدفع (بضاعة وتخليص)', money(t.total))}${row('المسدَّد للمورد', money(t.supplier.paid))}${row('<b>المتبقي على المنشأة (مورد)</b>', '<b>' + money(t.supplierDue) + '</b>')}</tbody></table></div>`;
  }
  if (S.tab === 'log') {
    const L = [...(x.log || [])].sort((a, b) => b.at - a.at);
    return `<div class="card"><h3>سجل المتابعة</h3>${ro ? '' : `<div style="display:grid;gap:8px;margin-bottom:12px"><textarea id="impLogT" rows="3" style="${inp};font-family:inherit" placeholder="اكتب ملاحظة المتابعة: قرارًا أو اتفاقًا مع المورد أو المخلص أو شيئًا تنتظره">${esc(S.logT || '')}</textarea><div><button class="btn" data-im="addlog">إضافة الملاحظة</button></div></div>`}
    ${L.length ? L.map(e => `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><small style="color:var(--mute)">${esc(when(e.at) || e.d || '')} · ${esc(e.by || '')}</small><div style="white-space:pre-wrap;line-height:1.8">${esc(e.t)}</div></div>`).join('') : '<div class="empty">لا توجد ملاحظات بعد.</div>'}</div>`;
  }
  if (S.tab === 'docs') {
    const g = invoiceGap(x);
    return `<div class="card"><h3>مستندات الشحنة</h3>${ro ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:12px"><div style="min-width:200px">${fld('نوع المستند', `<input id="impDk" list="impDkL" placeholder="اختر أو اكتب" style="${inp}"><datalist id="impDkL">${DOCK.map(k => `<option value="${docN(k)}">`).join('')}</datalist>`)}</div><label class="btn" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : 'رفع مستند'}<input type="file" id="impUp" style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv"></label></div><small style="color:var(--mute)">تُقرأ المستندات الأساسية تلقائيًا، ويقارن النظام الأسماء والكميات والأوزان والقيم بينها. ورفع المستند يعلّم متطلبه في المرحلة.</small>`}
    ${g ? `<div class="note" style="margin-top:12px;${g.bad ? '' : 'background:#e8f6ee;border-color:#bfe3cd'}">${g.bad ? `تنبيه: قيمة الفاتورة المقروءة ${fmt(g.read)} والأصناف ${fmt(g.goods)} (الفرق ${fmt(g.gap)}).` : 'قيمة الفاتورة المقروءة تطابق مجموع الأصناف.'}</div>` : ''}
    ${(x.docs || []).length ? `<table class="stack" style="margin-top:12px"><thead><tr><th>المستند</th><th>النوع</th><th>ما قُرئ منه</th><th>التاريخ</th><th></th></tr></thead><tbody>${x.docs.map((z, i) => `<tr><td data-l="المستند"><a href="${esc(z.url)}" target="_blank" rel="noopener">${esc(z.name)}</a></td><td data-l="النوع">${esc(docN(z.kind))}</td><td data-l="ما قُرئ">${z.read ? esc([z.read.party, num(z.read.total) ? fmt(num(z.read.total)) + ' ' + (z.read.currency || '') : ''].filter(Boolean).join(' · ') || '—') : '—'}</td><td data-l="التاريخ" class="num">${esc(z.at ? new Date(z.at).toISOString().slice(0, 10) : '')}</td><td>${ro ? '' : `<button class="btn g" data-im="deld:${i}">إزالة</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُرفع مستندات بعد.</div>'}</div>${readCards(x, ro)}`;
  }
  const c = calcShip(x), P = paysOf(x), link = x.deal && ENV.deal(x.deal);
  return `<div class="card"><h3>دفعات المورد${ro || link ? '' : `<button class="btn g" data-im="addp">+ دفعة</button>`}</h3>${link ? box('info', 'تُقرأ الدفعات من الصفقة المرتبطة، وتُسجَّل فيها.') : ''}
    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:10px"><span>قيمة البضاعة: <b class="num">${fmt(c.goods)} ${esc(x.cur || '')}</b></span><span>المسدَّد: <b class="num">${fmt(c.supPaid)}</b></span><span>المتبقي: <b class="num" style="color:${c.supDue > 0.5 ? 'var(--warn)' : 'var(--ok)'}">${fmt(c.supDue)}</b></span></div>
    ${P.length ? `<table class="stack"><thead><tr><th>النوع</th><th>المبلغ (${esc(x.cur || 'عملة المورد')})</th><th>تاريخ الاستحقاق أو السداد</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead><tbody>${P.map((p, i) => link ? `<tr><td data-l="النوع">${esc(p.t)}</td><td data-l="المبلغ" class="num">${fmt(num(p.amt))}</td><td data-l="التاريخ" class="num">${esc(p.date || '')}</td><td data-l="الحالة">${tag('مدفوع', 'ok')}</td><td></td><td></td></tr>` : `<tr><td data-l="النوع">${dl('p.' + i + '.t', p.t, ['دفعة مقدمة', 'دفعة نهائية', 'دفعة أخرى'])}</td><td data-l="المبلغ">${iv('p.' + i + '.amt', p.amt, { num: 1, type: 'number', step: 'any' })}</td><td data-l="التاريخ">${iv('p.' + i + '.date', p.date, { type: 'date' })}</td><td data-l="الحالة">${sv('p.' + i + '.st', p.st, ['مجدول', 'مدفوع'], 'اختر')}</td><td data-l="ملاحظة">${iv('p.' + i + '.note', p.note)}</td><td>${ro ? '' : `<button class="btn g" data-im="delp:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُسجَّل دفعات.</div>'}</div>`;
}

// ---------- حالة تأسيس المستورد ----------
const setRec = co => (S.recs || []).find(r => r.id === 'erp_impset_' + co);
function setupStatus(co) {
  const rec = setRec(co), x = (rec && rec.x) || { lines: [], items: {} }, lines = x.lines || [], today = N.cairoDate();
  const L = SETUP.filter(i => !i.opt && (i.l === 'all' || lines.some(k => i.l.includes(k)))), ok = i => { const v = (x.items || {})[i.id] || {}; return v.st === 'لا ينطبق' || (v.st === 'مكتمل' && !(v.exp && v.exp < today)); };
  return { has: !!rec, lines, total: L.length, done: L.filter(ok).length, miss: L.find(i => !ok(i)) };
}

// ---------- لوحة المتابعة (غرفة العمليات) ----------
function homePage() {
  if (!S.recs) { load(); return head('متابعة الاستيراد والتخليص الجمركي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const all = ships(), today = N.cairoDate(), open = all.filter(r => !STG_DONE.includes(r.x.stage));
  const al = alerts(S.recs, today).filter(a => a.set ? cos().includes(a.co) : all.some(r => r.id === a.id)).sort((a, b) => (a.cls === 'bad' ? 0 : 1) - (b.cls === 'bad' ? 0 : 1));
  const tot = open.reduce((a, r) => { const c = calcShip(r.x); a.g += c.goodsS; if (!(r.x.clr || {}).paidDate && STG.indexOf(r.x.stage) < 7) { a.cash += c.ok ? c.due : 0; if (!c.ok) a.no++; } return a; }, { g: 0, cash: 0, no: 0 });
  const bad = al.filter(a => a.cls === 'bad').length, st = readStats(S.recs), co = cos();
  const logs = []; all.forEach(r => (r.x.log || []).forEach(e => logs.push({ ...e, no: r.x.no || r.id, id: r.id }))); logs.sort((a, b) => b.at - a.at);
  return head('متابعة الاستيراد والتخليص الجمركي', 'ما يحتاج قرارًا الآن، وأين كل شحنة في المراحل الثماني، وجاهزية الشركة.') + (S.err ? `<div class="note">${esc(S.err)}</div>` : '') + `
  ${apprHome()}
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px">
   ${kpi('شحنات مفتوحة', fmt(open.length), `من إجمالي ${fmt(all.length)}`)}${kpi('تنبيهات عاجلة', fmt(bad), bad ? 'تحتاج إجراءً اليوم' : 'لا شيء عاجل')}${kpi('المستحق للجمارك قبل الفسح (ر.س)', fmt(tot.cash), tot.no ? `دون ${fmt(tot.no)} شحنة لم تكتمل أرقامها` : 'يُجهَّز قبل الوصول')}${kpi('قيمة البضاعة المفتوحة (ر.س)', fmt(tot.g))}${kpi('دقة قراءة المستندات', st.pct == null ? '—' : st.pct + '%', st.docs ? fmt(st.docs) + ' مستند معتمد' : 'تُحسب بعد اعتماد أول مستند')}
  </div>
  <div class="card" style="margin-bottom:16px"><h3>يحتاج انتباهك الآن <button class="btn g" data-im="print">طباعة</button></h3>${al.length ? al.slice(0, 20).map(alertRow).join('') : '<div style="padding:10px;background:#e8f6ee;border-radius:10px">لا توجد تنبيهات حاليًا. جميع الشحنات المفتوحة ضمن المسار.</div>'}</div>
  <h3 style="margin:18px 0 8px">أين كل شحنة؟</h3>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-bottom:16px">${STG.slice(0, 9).map((s, k) => { const L = open.filter(r => STG.indexOf(r.x.stage) === k); return `<div class="card" style="padding:14px 16px;${L.length ? '' : 'opacity:.65'}"><h3 style="font-size:15px"><span>${k < 8 ? `<span class="inum ${L.length ? 'on' : ''}">${k + 1}</span> ` : ''}${esc(s)}</span>${tag(String(L.length), L.length ? 'warn' : '')}</h3>${L.map(r => { const ns = nextStep(r.x, today); return `<div style="padding:8px 0;border-top:1px solid var(--line2)"><b>${esc(r.x.no || '—')}</b> <small style="color:var(--mute)">${esc([lineName(r.x.line), r.x.supplier].filter(Boolean).join(' · '))}</small><div style="font-size:13px;margin:4px 0">${esc(ns.t)}</div><button class="btn g" data-im="open:${r.id}">فتح</button></div>`; }).join('')}</div>`; }).join('')}</div>
  <div class="card" style="margin-bottom:16px"><h3>جاهزية الشركات</h3>${co.map(c => { const t = setupStatus(c); return `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:8px 0;border-bottom:1px solid var(--line2)"><b style="min-width:150px">${esc(N.coName(c))}</b>${!t.has ? tag('لم يُسجَّل تأسيس المستورد', 'warn') : tag(t.done + ' من ' + t.total + ' مكتمل', t.done === t.total && t.total ? 'ok' : 'warn')}<span style="flex:1;color:var(--mute);font-size:13px">${t.miss && t.has ? 'التالي: ' + esc(t.miss.t) : ''}</span></div>`; }).join('') || '<div class="empty">لا توجد شركات</div>'}<div style="margin-top:10px"><a class="more" href="#imp_set">فتح صفحة التأسيس</a></div></div>
  <div class="card"><h3>آخر ما سُجّل</h3>${logs.length ? logs.slice(0, 8).map(e => `<div style="padding:8px 0;border-bottom:1px solid var(--line2)"><small style="color:var(--mute)">${esc(when(e.at) || e.d || '')} · ${esc(e.by || '')} · ${esc(e.no)}</small><div style="white-space:pre-wrap">${esc(e.t)}</div></div>`).join('') : '<div class="empty">لا توجد ملاحظات. تُسجَّل من تبويب «سجل المتابعة» داخل كل شحنة.</div>'}</div>`;
}

// ---------- تقرير الاستيراد للمدير ----------
function repPage() {
  if (!S.recs) { load(); return head('تقرير الاستيراد والتخليص', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const L = ships().map(r => { const c = calcShip(r.x); return { r, c: { ...c, supPaid: c.supPaid * c.rate, supDue: c.supDue * c.rate } }; }), T = L.reduce((a, o) => { ['goodsS', 'cif', 'duty', 'vat', 'due', 'landed', 'supPaid', 'supDue', 'profit'].forEach(k => a[k] = (a[k] || 0) + (['duty', 'vat', 'due', 'landed', 'profit'].includes(k) && !o.c.ok ? 0 : o.c[k] || 0)); return a; }, {});
  const th = h => `<th style="text-align:right;padding:8px;border-bottom:2px solid var(--line2)">${h}</th>`, td = v => `<td style="padding:8px;border-bottom:1px solid var(--line2)">${v}</td>`;
  return head('تقرير الاستيراد والتخليص', 'ملخص كل شحنة: القيمة والجمارك والضريبة والتكلفة الواصلة والمسدَّد للمورد.') + `<div style="margin-bottom:12px"><button class="btn g" data-im="print">طباعة التقرير</button></div>
  <div class="card" style="overflow:auto">${L.length ? `<table style="width:100%;border-collapse:collapse;direction:rtl"><thead><tr>${['الشحنة', 'الشركة', 'المنتج', 'المرحلة', 'قيمة البضاعة', 'قيمة CIF', 'الجمارك', 'الضريبة', 'المستحق للجمارك', 'التكلفة الواصلة', 'المسدَّد للمورد (ر.س)', 'المتبقي للمورد (ر.س)'].map(th).join('')}</tr></thead><tbody>${L.map(o => `<tr>${td(esc(o.r.x.no || '—'))}${td(esc(N.coName(o.r.x.co)))}${td(esc(lineName(o.r.x.line)))}${td(esc(o.r.x.stage || ''))}${td(money(o.c.goodsS))}${td(money(o.c.cif))}${td(amt(o.c.dutyOk, o.c.duty))}${td(amt(o.c.dutyOk, o.c.vat))}${td(amt(o.c.ok, o.c.due))}${td(amt(o.c.ok, o.c.landed))}${td(money(o.c.supPaid))}${td(money(o.c.supDue))}</tr>`).join('')}</tbody><tfoot><tr style="font-weight:700">${td('الإجمالي')}${td('')}${td('')}${td('')}${td(money(T.goodsS))}${td(money(T.cif))}${td(money(T.duty))}${td(money(T.vat))}${td(money(T.due))}${td(money(T.landed))}${td(money(T.supPaid))}${td(money(T.supDue))}</tr></tfoot></table><small style="color:var(--mute)">— تعني أن أرقام الشحنة لم تكتمل (نسبة الجمارك أو سعر الصرف)، ولا تدخل في الإجمالي.</small>` : '<div class="empty">لا توجد شحنات بعد.</div>'}</div>`;
}

// ---------- المساعد الذكي ----------
S.chat = {}; S.asking = '';
function chatHtml(key, sug) {
  const L = S.chat[key] || [], busy = S.asking === key;
  const ans = m => `<div style="margin:8px 0;padding:10px 12px;border-radius:10px;background:${m.err ? '#fdeaea' : '#f4f7fb'}"><div style="white-space:pre-wrap;line-height:1.9">${esc(m.answer || '')}</div>${(m.risks || []).length ? `<div style="margin-top:8px"><b style="color:#b42318">المخاطر</b><ul style="margin:4px 0;padding-inline-start:20px">${m.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}${(m.next || []).length ? `<div style="margin-top:8px"><b>ما يجب فعله</b><ol style="margin:4px 0;padding-inline-start:20px">${m.next.map(r => `<li>${esc(r)}</li>`).join('')}</ol></div>` : ''}${(m.confirm || []).length ? `<div style="margin-top:8px;color:#7a5b00"><b>يُؤكَّد مع جهة رسمية أو مخلص مرخّص</b><ul style="margin:4px 0;padding-inline-start:20px">${m.confirm.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}</div>`;
  return `<div id="impChat">${L.map(m => m.role === 'user' ? `<div style="margin:8px 0;padding:8px 12px;border-radius:10px;background:#e8f0fe">${esc(m.text)}</div>` : ans(m)).join('')}${busy ? '<div style="padding:8px"><span class="spin"></span> جارٍ التفكير…</div>' : ''}</div>
  ${(sug || []).length && !L.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">${sug.map(q => `<button class="btn g" data-im="askq:${esc(q)}" data-key="${esc(key)}">${esc(q)}</button>`).join('')}</div>` : ''}
  <div style="display:grid;gap:8px;margin-top:8px"><textarea id="impQ" rows="2" style="${inp}" placeholder="اكتب سؤالك بلغتك العادية…"></textarea><div><button class="btn" data-im="ask" data-key="${esc(key)}" ${busy ? 'disabled' : ''}>إرسال</button></div></div>
  <small style="color:var(--mute)">يجيب المساعد من بيانات الشحنة وقواعد الأنظمة المسجلة لدينا فقط، ولا يحل محل المخلص الجمركي المرخّص.</small>`;
}
async function askAI(key, q, ctx) {
  q = String(q || '').trim(); if (!q || S.asking) return;
  const L = (S.chat[key] ||= []), hist = L.slice(-6).map(m => ({ role: m.role, text: m.role === 'user' ? m.text : m.answer }));
  L.push({ role: 'user', text: q }); S.asking = key; N.render();
  try { const r = await N.ai('impAsk', { question: q, history: hist, context: ctx }); L.push({ role: 'ai', answer: r.answer || '', risks: r.risks || [], next: r.next || [], confirm: r.confirm || [] }); }
  catch (e) { const m = String((e && e.message) || e); L.push({ role: 'ai', err: true, answer: /غير معروف/.test(m) ? 'خدمة المساعد لم تُنشر بعد. «حارس الأخطاء» يعمل بالفعل ويظهر التحذيرات الفورية.' : 'تعذّر الحصول على إجابة: ' + m }); }
  S.asking = ''; N.render();
}
const genCtx = () => { const today = N.cairoDate(), all = ships().filter(r => !STG_DONE.includes(r.x.stage)); return { تاريخ_اليوم: today, الشحنات_المفتوحة: all.map(r => ({ الرقم: r.x.no, المنتج: lineName(r.x.line), المرحلة: r.x.stage, الخطوة_التالية: nextStep(r.x, today).t, التنبيهات: guard(r.x, today).filter(g => g.cls !== 'info').map(g => g.m) })), تأسيس_الشركات: cos().map(c => { const t = setupStatus(c); return { الشركة: N.coName(c), مكتمل: t.done + ' من ' + t.total, التالي: t.miss ? t.miss.t : '' }; }) }; };
function aiPage() {
  if (!S.recs) { load(); return head('المساعد الذكي للاستيراد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  return head('المساعد الذكي للاستيراد والتخليص', 'اسأل عن أي خطوة أو مصطلح أو خطر، وسيجيبك بلغة بسيطة مستندًا إلى بيانات شحناتك وقواعد الأنظمة.') + `<div class="card">${chatHtml('gen', ['من أين أبدأ في أول شحنة؟', 'ما أخطر ما أحتاج انتباهي الآن؟', 'ما الموافقات المطلوبة قبل شحن الأجهزة الطبية؟', 'متى يُقدَّم البيان الجمركي؟'])}</div>`;
}

// ---------- صفحة المخزن (كل الشحنات) ----------
function whPage() {
  if (!S.recs) { load(); return head('مخزن الاستيراد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const today = N.cairoDate(), rows = [];
  ships().forEach(r => { const w = r.x.wh || {}; stock(r.x).forEach(q => { if (q.rec || q.out || q.bal) rows.push({ r, q, loc: w.loc || '', name: w.name || '' }); }); });
  const open = rows.filter(o => o.q.bal !== 0), val = open.reduce((a, o) => a + o.q.val, 0);
  const th = h => `<th style="text-align:right;padding:8px;border-bottom:2px solid var(--line2)">${h}</th>`, td = v => `<td style="padding:8px;border-bottom:1px solid var(--line2)">${v}</td>`;
  return head('مخزن الاستيراد', 'أرصدة الأصناف المستلمة من كل الشحنات بتكلفتها الواصلة، مع تنبيه الصلاحية.') + `<div style="margin-bottom:12px"><button class="btn g" data-im="print">طباعة</button></div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px">${kpi('أصناف لها رصيد', fmt(open.length))}${kpi('قيمة المخزون بالتكلفة (ر.س)', fmt(val))}${kpi('أرصدة منتهية الصلاحية', fmt(open.filter(o => o.q.ex && o.q.ex <= today && o.q.bal > 0).length))}</div>
  <div class="card" style="overflow:auto">${rows.length ? `<table style="width:100%;border-collapse:collapse;direction:rtl"><thead><tr>${['الشحنة', 'الشركة', 'الصنف', 'المستودع', 'المستلم', 'الخارج', 'الرصيد', 'تكلفة الوحدة', 'قيمة الرصيد', 'الصلاحية'].map(th).join('')}</tr></thead><tbody>${rows.map(o => `<tr>${td(`<a class="more" href="#imp" data-im="open:${o.r.id}">${esc(o.r.x.no || '—')}</a>`)}${td(esc(N.coName(o.r.x.co)))}${td(esc(o.q.n || '—'))}${td(esc((o.loc || '—') + (o.name ? ' · ' + o.name : '')))}${td(fmt(o.q.rec))}${td(fmt(o.q.out))}${td('<b>' + fmt(o.q.bal) + '</b>')}${td(money(o.q.unit))}${td(money(o.q.val))}${td(o.q.ex ? tag(o.q.ex, o.q.ex <= today && o.q.bal > 0 ? 'bad' : '') : '—')}</tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد أرصدة بعد. سجّل الكمية المستلمة من تبويب «المخزن» داخل الشحنة.</div>'}</div>`;
}

// ---------- تأسيس المستورد ----------
const INFO = [['name', 'اسم المنشأة الرسمي'], ['cr', 'رقم السجل التجاري'], ['addr', 'العنوان'], ['contact', 'مسؤول التواصل'], ['email', 'البريد الإلكتروني']];
function setupPage() {
  const co = N.CO.cur === 'all' ? '' : N.CO.cur;
  if (!S.recs) { load(); return head('تأسيس المستورد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  if (!co) return head('تأسيس المستورد', 'التسجيلات والتراخيص اللازمة قبل أول شحنة.') + `<div class="card empty">اختر شركة محددة من أعلى الصفحة لعرض وضعها.</div>`;
  if (!cos().includes(co)) return head('تأسيس المستورد', '') + '<div class="card empty">لا تملك صلاحية على هذه الشركة.</div>';
  const rec = setRec(co), cur = S.setD && S.setCo === co ? S.setD : (S.setD = copy((rec && rec.x) || { co, lines: [], items: {} }), S.setCo = co, S.setDirty = false, S.setD);
  const ro = !canEdit(), lines = cur.lines || [], today = N.cairoDate(); cur.items ||= {};
  const L = SETUP.filter(i => i.l === 'all' || lines.some(k => i.l.includes(k))), must = L.filter(i => !i.opt), okI = i => { const v = cur.items[i.id] || {}; return v.st === 'لا ينطبق' || (v.st === 'مكتمل' && !(v.exp && v.exp < today)); }, done = must.filter(okI).length;
  const row = i => { const v = cur.items[i.id] || {}, late = v.exp && v.exp < today && v.st !== 'لا ينطبق'; return `<div style="padding:12px 0;border-bottom:1px solid var(--line2)"><b>${esc(i.t)}</b> ${tag(SRC[i.src], '')} ${i.v ? tag('◆ يحتاج إلى تأكيد', 'warn') : ''} ${late ? tag('انتهى', 'bad') : okI(i) ? tag('مكتمل', 'ok') : ''}<br><small style="color:var(--mute)">${esc(i.how)}</small>${grid(fld('الحالة', sv('set.' + i.id + '.st', v.st, SETST, 'اختر')) + fld('الرقم أو المرجع', iv('set.' + i.id + '.ref', v.ref, { num: 1 })) + fld('تاريخ الانتهاء', iv('set.' + i.id + '.exp', v.exp, { type: 'date' })) + fld('ملاحظة', iv('set.' + i.id + '.note', v.note)))}</div>`; };
  const save = ro ? '' : `<div style="margin-top:14px;display:flex;gap:10px;align-items:center"><button class="btn" data-im="saveset">حفظ</button><span id="impSetDirty" style="color:var(--warn);font-size:13px">${S.setDirty ? 'تغييرات غير محفوظة' : ''}</span></div>`;
  return head('تأسيس المستورد — ' + esc(N.coName(co)), 'التسجيلات والتراخيص التي تُنجَز مرة واحدة قبل أول شحنة. لا تنتقل الشحنة من مرحلة «تجهيز المنشأة» قبل اكتمال ما يخص منتجها.') + `
  <div class="card" style="margin-bottom:12px"><h3>المنتجات التي تستوردها هذه الشركة</h3><div class="chips">${Object.entries(RULES.lines).map(([k, v]) => `<label style="display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:20px;padding:6px 14px;background:#fff"><input type="checkbox" data-iv="set.line.${esc(k)}" ${lines.includes(k) ? 'checked' : ''} ${ro ? 'disabled' : ''}> ${esc(v)}</label>`).join('')}</div></div>
  <div class="card" style="margin-bottom:12px"><h3>بيانات المنشأة في النماذج</h3><small style="color:var(--mute)">تظهر في كل خطاب ونموذج يُطبع باسم المستورد.</small><div style="margin-top:8px">${grid(INFO.map(f => fld(f[1], iv('set.info.' + f[0], (cur.info || {})[f[0]] ?? (f[0] === 'cr' ? (cur.items.s_cr || {}).ref : '')))).join(''))}</div></div>
  <div class="card" style="margin-bottom:12px"><h3>المطلوب <span>${tag(done + ' من ' + must.length + ' مكتمل', done === must.length && must.length ? 'ok' : 'warn')}</span></h3>${must.map(row).join('')}${save}</div>
  <div class="card"><h3>اختياري أو بحسب حالة المنشأة</h3>${L.filter(i => i.opt).map(row).join('')}${save.replace('id="impSetDirty"', '')}</div>`;
}

// ---------- المتطلبات والقواعد: يراها الجميع ويعدّلها المدير ----------
const ruleD = () => S.rq.d || (S.rq.d = copy((((S.recs || []).find(r => r.id === RULE_ID)) || {}).x || { r: {}, add: [], p: {}, lines: [] }));
const isOwn = id => ((ruleD().add) || []).some(i => i.id === id);
function reqPage() {
  if (!S.recs) { load(); return head('المتطلبات والقواعد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const D = ruleD(), ed = canAppr(), q = S.rq, R = S.recs.find(r => r.id === RULE_ID), saved = RULES.ov, keep = saved; if (q.dirty) setRules(D);
  const html = (() => {
    const lines = Object.entries(RULES.lines), items = RULES.req.filter(i => !q.line || i.l === 'all' || i.l === q.line || (Array.isArray(i.l) && (i.l.includes(q.line) || (i.l.includes('other') && !LINES[q.line]))) || (i.l === 'other' && !LINES[q.line]));
    const who = i => i.l === 'all' ? 'كل المنتجات' : (Array.isArray(i.l) ? i.l : [i.l]).map(k => k === 'other' ? 'منتجات أخرى' : lineName(k)).join('، ');
    const form = i => `<div style="margin-top:10px;padding:12px;border-radius:12px;background:var(--line2)">${grid(fld('المتطلب', iv('q.' + i.id + '.t', i.t)) + fld('المرحلة', sv('q.' + i.id + '.s', String(i.s), STG.slice(0, 9).filter((s, k) => ![1, 5, 6].includes(k)).map(s => [String(STG.indexOf(s)), (STG.indexOf(s) < 8 ? STG.indexOf(s) + 1 + '. ' : '') + s]))) + fld('الأثر', sv('q.' + i.id + '.stop', i.stop ? '1' : '0', [['1', 'يوقف الانتقال حتى يكتمل'], ['0', 'للتنبيه فقط']])) + fld('درجة التأكيد', sv('q.' + i.id + '.v', i.v ? '1' : '0', [['0', 'مؤكد'], ['1', 'يحتاج إلى تأكيد']])))}<div style="margin-top:10px">${fld('الشرح', `<textarea data-iv="q.${i.id}.how" rows="2" style="${inp};font-family:inherit">${esc(i.how || '')}</textarea>`)}</div><div style="margin-top:10px">${fld('مرجع التأكيد: الجهة أو الشخص، والتاريخ', iv('q.' + i.id + '.vref', i.vref))}</div>${i.auto ? '' : `<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:6px">${[['rq', 'يتطلب رقمًا'], ['dt', 'يتطلب تاريخ إصدار'], ['pre', 'يصدر قبل الشحن'], ['exp', 'له تاريخ انتهاء'], ['cond', 'قد لا ينطبق']].map(k => chkb(`q.${i.id}.${k[0]}`, i[k[0]], k[1])).join('')}</div>`}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn g" data-im="rqed:">إغلاق</button>${isOwn(i.id) ? `<button class="btn g" style="color:var(--bad)" data-im="rqdel:${i.id}">حذف المتطلب</button>` : `<button class="btn g" data-im="rqoff:${i.id}">${i.off ? 'إعادة تفعيله' : 'إيقافه'}</button>${(D.r || {})[i.id] ? `<button class="btn g" data-im="rqreset:${i.id}">استعادة النص الأصلي</button>` : ''}`}</div></div>`;
    const row = i => `<div style="padding:10px 0;border-bottom:1px solid var(--line2);${i.off ? 'opacity:.55' : ''}"><div style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1;min-width:0"><b>${esc(i.t)}</b> ${vTag(i.v)} ${i.stop ? tag('يوقف الانتقال', '') : tag('للتنبيه فقط', '')} ${i.auto ? tag('يُحسب آليًا', '') : ''} ${i.off ? tag('موقوف', 'bad') : ''} ${isOwn(i.id) ? tag('أضافته الإدارة', '') : (D.r || {})[i.id] ? tag('معدَّل', '') : ''}<div style="color:var(--mute);font-size:13px">${esc(i.how || '')}${i.by ? Object.entries(i.by).filter(z => !q.line || q.line === z[0]).map(z => `<div>${esc(lineName(z[0]))}: ${esc(z[1])}</div>`).join('') : ''}</div><small style="color:var(--mute)">${esc(who(i))} · ${esc(SRC[i.src] || '')}${i.vref ? ' · مرجع التأكيد: ' + esc(i.vref) : ''}</small></div>${ed ? `<button class="btn g" data-im="rqed:${q.ed === i.id ? '' : i.id}">${q.ed === i.id ? 'إغلاق' : 'تعديل'}</button>` : ''}</div>${ed && q.ed === i.id ? form(i) : ''}</div>`;
    return head('المتطلبات والقواعد', 'ما يلزم في كل مرحلة لكل منتج، والأرقام التي يحسب بها النظام. تتغير الأنظمة، فيعدّلها المدير من هنا دون برمجة.') + `
    ${ed ? `<div style="display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap"><button class="btn" data-im="rqsave" ${q.dirty ? '' : 'disabled'}>حفظ التعديلات</button>${q.dirty ? '<button class="btn g" data-im="rqundo">تراجع</button><span style="color:var(--warn);font-size:13px">تغييرات غير محفوظة</span>' : ''}<span style="flex:1"></span>${R ? `<small style="color:var(--mute)">آخر تعديل: ${esc(R.upBy || R.by)} · ${when(R.upAt || R.at)}</small>` : ''}</div>` : '<div class="note" style="margin-bottom:12px">التعديل لمن يملك صلاحية الاعتماد.</div>'}
    <div class="card" style="margin-bottom:12px"><h3>الأرقام المعتمدة</h3><div class="scroll"><table class="stack"><thead><tr><th>القاعدة</th><th>القيمة</th><th>درجة التأكيد</th><th>مرجع التأكيد</th></tr></thead><tbody>${Object.entries(RULES.params).map(([k, p]) => `<tr><td data-l="القاعدة"><b>${esc(p.t)}</b><small style="display:block;color:var(--mute)">${esc(p.how)}</small></td><td data-l="القيمة">${ed ? `<div style="display:flex;gap:6px;align-items:center">${iv('qp.' + k + '.val', p.val, { num: 1, type: 'number', step: 'any', st: 'max-width:110px' })}<small>${esc(p.u)}</small></div>` : `<b class="num">${esc(p.val)}</b> ${esc(p.u)}`}</td><td data-l="التأكيد">${ed ? sv('qp.' + k + '.v', p.v ? '1' : '0', [['0', 'مؤكد'], ['1', 'يحتاج إلى تأكيد']]) : vTag(p.v)}</td><td data-l="المرجع">${ed ? iv('qp.' + k + '.vref', p.vref) : esc(p.vref || '')}</td></tr>`).join('')}</tbody></table></div><small style="color:var(--mute)">نسبة الجمارك ليست هنا: تُدخل لكل صنف كما أكدها المخلص. ولا يتغير حساب شحنة قُدّم بيانها بعد تعديل هذه الأرقام.</small></div>
    <div class="chips" style="margin-bottom:12px">${[['', 'كل المنتجات'], ...lines].map(c => `<button data-im="rql:${esc(c[0])}" class="${q.line === c[0] ? 'on' : ''}">${esc(c[1])}</button>`).join('')}</div>${ed ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${q.line && !LINES[q.line] ? `<button class="btn g" data-im="rqloff:${esc(q.line)}">إيقاف «${esc(lineName(q.line))}»</button>` : `<input id="impNL" placeholder="نوع منتج آخر" style="${inp};max-width:220px"><button class="btn g" data-im="rqline">+ إضافة نوع منتج</button>`}</div>` : ''}
    ${STG.slice(0, 9).map((s, k) => { const L = items.filter(i => +i.s === k), fix = k === 1 ? 'تُحدَّد في صفحة «تأسيس المستورد».' : k === 5 ? 'تكتمل بتاريخ الوصول الفعلي، وانتهاء المراجعة، والتعهد أو نتيجة المختبر إذا سُحبت عينة.' : k === 6 ? 'تكتمل بالسداد أو التأجيل المعتمد، ثم تاريخ الفسح.' : ''; return `<div class="card" style="margin-bottom:12px"><h3><span>${k < 8 ? `<span class="inum on">${k + 1}</span> ` : ''}${esc(k < 8 ? s : 'بعد وصول البضاعة إلى المستودع')}</span>${ed && !fix ? `<button class="btn g" data-im="rqadd:${k}">+ متطلب</button>` : ''}</h3>${fix ? `<div style="color:var(--mute)">${fix}</div>` : L.map(row).join('') || '<div class="empty">لا متطلبات.</div>'}</div>`; }).join('')}`;
  })();
  if (q.dirty) setRules(keep); return html;
}
function rulePath(p, v) { // q.المعرّف.الحقل أو qp.المعرّف.الحقل
  const [k, id, f] = p.split('.'), D = ruleD(), conv = ['s'].includes(f) ? +v : ['v', 'stop'].includes(f) ? (v === '1' ? 1 : 0) : ['rq', 'dt', 'pre', 'exp', 'cond'].includes(f) ? (v ? 1 : 0) : v;
  if (k === 'qp') ((D.p ||= {})[id] ||= {})[f] = f === 'val' ? v : conv; else { const own = (D.add || []).find(i => i.id === id); if (own) own[f] = conv; else ((D.r ||= {})[id] ||= {})[f] = conv; }
  S.rq.dirty = true;
}
async function ruleAct(a, arg) {
  const q = S.rq, D = ruleD();
  if (a === 'rqsave') { await saveRules(); return; }
  if (a === 'rqundo') { q.d = null; q.dirty = false; q.ed = ''; N.render(); return; }
  if (a === 'rqed') { q.ed = arg; N.render(); return; }
  if (a === 'rqline') { const t = (($('impNL') || {}).value || '').trim(); if (!t) { N.alertMsg('اكتب اسم نوع المنتج'); return; } if (Object.values(RULES.lines).includes(t) || (D.lines || []).some(l => l.name === t && !l.off)) { N.alertMsg('نوع المنتج موجود'); return; } const id = 'u' + Date.now().toString(36); (D.lines ||= []).push({ id, name: t }); q.line = id; }
  else if (a === 'rqloff') { const l = (D.lines || []).find(z => z.id === arg); if (!l || !confirm(`إيقاف نوع المنتج «${l.name}»؟ لن يظهر في الشحنات الجديدة، وتبقى شحناته السابقة مقروءة.`)) return; l.off = 1; q.line = ''; }
  else if (a === 'rqadd') { const id = 'u' + Date.now().toString(36); (D.add ||= []).push({ id, l: q.line || 'all', s: +arg, t: '', how: '', v: 1, stop: 0, src: 'int' }); q.ed = id; }
  else if (a === 'rqdel') { if (!confirm('حذف هذا المتطلب؟')) return; D.add = (D.add || []).filter(i => i.id !== arg); q.ed = ''; }
  else if (a === 'rqoff') { const o = ((D.r ||= {})[arg] ||= {}); if (o.off) delete o.off; else o.off = 1; if (!Object.keys(o).length) delete D.r[arg]; }
  else if (a === 'rqreset') { delete (D.r || {})[arg]; }
  else return;
  q.dirty = true; N.render();
}
async function saveRules() {
  const D = ruleD(), old = S.recs.find(r => r.id === RULE_ID), at = Date.now();
  const bad = Object.entries(D.p || {}).find(([k, p]) => p.val !== undefined && !(parseFloat(p.val) >= 0)); if (bad) { N.alertMsg('قيمة غير صحيحة: ' + PARAMS[bad[0]].t); return; }
  if ((D.add || []).some(i => !has(i.t))) { N.alertMsg('اكتب نص المتطلب الجديد أولًا'); return; }
  const rec = { id: RULE_ID, erp: 'imp_set', erpLabel: 'قواعد الاستيراد', company_id: '', file: 'قواعد الاستيراد', type: 'قواعد الاستيراد', dir: 'none', at: old ? old.at : at, by: old ? old.by : N.ME.name, upAt: at, upBy: N.ME.name, done: true, total: 0, result: '{}', plan: true, x: copy(D) };
  await N.setDoc(N.doc(N.col('adm_docs'), rec.id), rec); S.recs = [rec, ...S.recs.filter(r => r.id !== RULE_ID)]; setRules(rec.x); S.rq.d = null; S.rq.dirty = false; S.rq.ed = ''; N.audit('تعديل متطلبات الاستيراد وقواعده'); N.alertMsg('✓ حُفظت القواعد', true); N.render();
}

// ---------- النماذج الفارغة ----------
function formsPage() {
  return head('نماذج الاستيراد', 'خمسة عشر نموذجًا مرتبة على المراحل. تُعبأ من بيانات الشحنة من تبويب «النماذج» داخل ملفها، أو تُطبع فارغة من هنا.') + `<div class="note" style="margin-bottom:12px">الخطابات والتعهدات قوالب يراجعها المخلص أو محامٍ قبل الاستخدام، ومكتوب ذلك على كل نموذج يخصه.</div>
  ${[...Array(8).keys(), -1].map(s => { const L = F.FORMS.filter(f => f.stage === s + 1); return L.length ? `<div class="card" style="margin-bottom:12px"><h3><span>${s >= 0 ? `<span class="inum on">${s + 1}</span> ${esc(STG[s])}` : 'ملف الشحنة كاملًا'}</span></h3>${L.map(f => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:9px 0;border-bottom:1px solid var(--line2)"><div style="flex:1;min-width:220px"><b>${f.number}. ${esc(f.title_ar)}</b><div style="font-size:13px;color:var(--mute)">${f.products.includes('all') ? 'كل المنتجات' : f.products.map(p => esc(lineName(Object.keys(F.PROD).find(k => F.PROD[k] === p)))).join('، ')} · ${f.language === 'ar-en' ? 'عربي وإنجليزي' : 'عربي'}</div></div><button class="btn g" data-im="fblank:${f.id}">طباعة فارغًا</button></div>`).join('')}</div>` : ''; }).join('')}`;
}

// ---------- الدليل ----------
const GD0 = () => ({ v: 'st', s: 0, line: '', pick: '' });
S.gd = GD0();
// زر يفتح الدليل على موضعه: st:رقم المرحلة، أو pr، أو co، أو er
const gdBtn = (to, t) => `<button class="btn g" data-im="gd:${to}">${t || 'شرحها في الدليل'}</button>`;
const guideShip = () => S.sel && S.d ? S.d.x : null;
function guidePage() {
  const x = guideShip(), today = N.cairoDate(), ro = !canEdit();
  if (!S.recs) load();
  return G.render({ g: S.gd, esc, tag, head, ship: x, state: i => i.s === undefined || i.opt !== undefined ? { ok: setupGaps(x, today).some(z => z.t === i.t && z.ok) } : itemState(x, i, today), ro,
    picks: f => ships().filter(r => !STG_DONE.includes(r.x.stage) && r.x.line && (f.products.includes('all') || f.products.includes(F.PROD[r.x.line]))) });
}
function guideAct(a, arg) {
  const g = S.gd, x = guideShip(), top = () => { N.render(); scrollTo(0, 0); };
  if (a === 'gd') {
    const [k, v] = arg.split(':'), out = location.hash !== '#imp_guide';
    if (k === 'v') { g.v = v; g.pick = ''; } else if (k === 's') { g.s = +v; g.pick = ''; } else if (k === 'line') { g.line = v; g.pick = ''; N.render(); return; }
    else { S.gd = { ...GD0(), v: k, s: k === 'st' ? +v : 0, line: x && LINES[x.line] ? x.line : '' }; }
    if (out) location.hash = 'imp_guide'; else top(); return;
  }
  if (a === 'gback') { if (arg) { S.tab = arg; S.form = null; } location.hash = 'imp'; const t = arg && $('impTabs'); if (t) t.scrollIntoView({ block: 'start' }); return; }
  if (a === 'gchk') { preview(checklistHtml({ co: '', line: arg, lines: [], docs: [], checks: {}, stage: '', blank: true }), 'قائمة مراجعة - ' + lineName(arg)); return; }
  if (a === 'gform') { const f = F.formById(arg); if (x && x.line && F.formsFor(x.line).includes(f)) { goForm(arg); return; } g.pick = g.pick === arg ? '' : arg; N.render(); return; }
  if (a === 'gship') { const rec = (S.recs || []).find(z => z.id === arg), k = g.pick; if (!rec || !k) return; if (S.d && S.d.id !== arg && S.dirty && !confirm('توجد تغييرات غير محفوظة في الشحنة المفتوحة. هل تريد تركها؟')) return; if (!S.d || S.d.id !== arg) { openRec(rec); S.sel = rec.id; S.dirty = false; S.msg = ''; } goForm(k); }
}
function goForm(k) { if (S.form && S.form.dirty && !confirm('في النموذج تغييرات غير محفوظة. هل تريد الخروج دون حفظ؟')) return; openForm(k); S.msg = ''; location.hash = 'imp'; setTimeout(() => { const t = $('impTabs'); if (t) t.scrollIntoView({ block: 'start' }); }, 60); }

// ---------- الحفظ ----------
const setPath = (d, p, v) => {
  const [k, a, b, c] = p.split('.'); const x = d.x;
  if (k === 'x') x[a] = v;
  else if (k === 'l') { x.lines[+a][b] = v; }
  else if (k === 'f') { (x.fees ||= {})[a] = v; }
  else if (k === 'g') { (x.facts ||= {})[a] = v; }
  else if (k === 's') { (x.sto ||= { free: '', from: '', tiers: [] })[a] = v; }
  else if (k === 't') { ((x.sto ||= {}).tiers ||= [])[+a][b] = v; }
  else if (k === 'e') { x.ex[+a][b] = v; }
  else if (k === 'p') { x.pays[+a][b] = v; }
  else if (k === 'd') {
    const z = x.docs[+a]; if (!z || !z.rd) return; const nv = RDNUM.includes(b) ? (v === '' ? null : num(v)) : (v === '' ? null : v); z.rd[b] = nv;
    const o = z.rd0 ? z.rd0[b] : null; (z.cf ||= { fixed: {} }).fixed ||= {};
    if ((o == null ? '' : String(o)) !== (nv == null ? '' : String(nv))) z.cf.fixed[b] = { from: o == null ? null : o, to: nv }; else delete z.cf.fixed[b];
    z.read = { ...(z.read || {}), party: z.rd.supplier || '', date: z.rd.date || '', currency: z.rd.currency || '', total: num(z.rd.total) };
  }
  else if (k === 'w') { const w = (x.wh ||= { loc: '', name: '', date: '', rec: {}, mv: [] }); if (a === 'rec') (w.rec ||= {})[b] = v; else w[a] = v; }
  else if (k === 'm') { ((x.wh ||= { rec: {}, mv: [] }).mv ||= [])[+a][b] = v; }
  else if (k === 'k') { (x.clr ||= {})[a] = v; }
  else if (k === 'c') { const o = ((x.checks ||= {})[a] ||= {}); o[b] = v; if (b === 'done' || b === 'na') { o.by = N.ME.name; o.at = Date.now(); if (b === 'na' && v) o.done = false; } }
};
async function saveShip(quiet) {
  const d = S.d, x = d.x; if (!x.co || !x.line) { N.alertMsg('اختر الشركة ونوع المنتج أولًا'); return false; }
  if (!cos().includes(x.co)) { N.alertMsg('لا تملك صلاحية على هذه الشركة'); return false; }
  let cur = null, clash = []; S.moved = '';
  if (!d.isNew) {
    cur = await pull(d.id); if (cur && cur.void) { N.alertMsg('حُذفت هذه الشحنة من مستخدم آخر، ولم يُحفظ التعديل'); return false; }
    if (cur) { const m = mergeShip(d.base || cur.x, x, cur.x); clash = m.clash; setX(x, m.x); }
  }
  if (!x.no) x.no = nextNo(x.co);
  const was = d.base ? d.base.stage : STG[0], now = Date.now(), note = (by, t, k) => (x.log ||= []).push({ at: now + k, d: N.cairoDate(), by, t });
  if (d.manual && x.stage !== was) note(N.ME.name, `نقل المرحلة يدويًا من «${was}» إلى «${x.stage}»` + (d.manual.length ? '، مع تجاوز: ' + d.manual.join('، ') : ''), 0);
  const mv = advance(x, N.cairoDate()); mv.forEach((m, i) => note('النظام', `انتقلت الشحنة تلقائيًا من «${m[0]}» إلى «${m[1]}» بعد اكتمال المتطلبات`, i + 1));
  const old = cur || (S.recs || []).find(r => r.id === d.id), rec = { id: d.id, erp: 'imp_ship', erpLabel: 'شحنة استيراد', company_id: x.co, file: x.no, type: 'شحنة استيراد', dir: 'none', at: old ? old.at : now, upAt: now, by: old ? old.by : N.ME.name, upBy: N.ME.name, done: true, total: 0, result: '{}', plan: true, x: copy(x) };
  await N.setDoc(N.doc(N.col('adm_docs'), d.id), rec);
  putRec(rec); d.isNew = false; d.base = copy(rec.x); d.upAt = now; d.manual = null; S.dirty = stable(x) !== stable(rec.x); N.audit((old ? 'تحديث' : 'إنشاء') + ' شحنة استيراد ' + x.no);
  if (mv.length) { S.moved = `انتقلت الشحنة تلقائيًا إلى «${x.stage}».`; N.audit('انتقال تلقائي لشحنة ' + x.no + ' إلى «' + x.stage + '»'); }
  const cl = clash.length ? `عدّل ${(cur && cur.upBy) || 'مستخدم آخر'} هذه البيانات في الوقت نفسه (${clash.join('، ')})، وحُفظت القيم التي أدخلتها أنت؛ راجعها.` : '';
  if (!quiet) { S.msg = [S.moved, cl].filter(Boolean).join(' '); N.alertMsg('✓ حُفظت الشحنة', true); N.render(); } else if (cl) S.msg = cl; return true;
}
// إرسال المستندات إلى المدير، ثم قراره: اعتماد أو إعادة بسبب
async function sendAppr() {
  const x = S.d.x, keep = x.appr; if (!(x.docs || []).length) { N.alertMsg('ارفع مستندًا واحدًا على الأقل'); return; }
  const at = Date.now(); x.appr = { st: 'pending', reqBy: N.ME.name, reqAt: at, sig: docSig(x) }; const e = { at, d: N.cairoDate(), by: N.ME.name, t: `أرسل المستندات إلى المدير للاعتماد (عددها ${x.docs.length})` }; (x.log ||= []).push(e);
  let ok = false; try { ok = await saveShip(true); } finally { if (!ok) { x.appr = keep; x.log = x.log.filter(z => z !== e); } } if (!ok) return;
  N.audit('إرسال مستندات شحنة ' + x.no + ' للاعتماد'); S.msg = 'أُرسلت المستندات إلى المدير للاعتماد.'; N.render();
}
async function decide(yes) {
  const d = S.d, x = d.x; if (!canAppr() || !(x.docs || []).length) return;
  const why = (($('impWhy') || {}).value || '').trim(); if (!yes && !why) { N.alertMsg('اكتب سبب الإعادة أولًا'); const w = $('impWhy'); if (w) w.focus(); return; }
  if (!d.isNew) { const cur = await pull(d.id); if (cur && !cur.void && docSig(cur.x) !== docSig(d.base || cur.x)) { setX(x, mergeShip(d.base, x, cur.x).x); d.base = copy(cur.x); d.upAt = cur.upAt || 0; putRec(cur); S.msg = 'تغيّرت المستندات أثناء مراجعتك، وظهرت الآن آخر نسخة منها. راجعها ثم قرّر.'; N.render(); return; } }
  const g = invoiceGap(x), bad = [...crossCheck(x).filter(i => i.cls !== 'info').map(i => i.m), ...(g && g.bad ? ['قيمة الفاتورة المقروءة تختلف عن مجموع الأصناف'] : [])];
  if (yes && bad.length && !confirm('في المستندات فروقات لم تُحل:\n- ' + bad.join('\n- ') + '\n\nهل تعتمدها رغم ذلك؟')) return;
  const keep = x.appr, a = keep || {}, at = Date.now();
  x.appr = { st: yes ? 'approved' : 'returned', reqBy: a.reqBy || '', reqAt: a.reqAt || 0, by: N.ME.name, at, why: yes ? '' : why, sig: docSig(x) };
  const e = { at, d: N.cairoDate(), by: N.ME.name, t: yes ? `اعتمد مستندات الشحنة (عددها ${x.docs.length})` + (bad.length ? '، مع العلم بهذه الفروقات: ' + bad.join('؛ ') : '') : 'أعاد المستندات إلى الموظف. السبب: ' + why }; (x.log ||= []).push(e);
  let ok = false; try { ok = await saveShip(true); } finally { if (!ok) { x.appr = keep; if (!keep) delete x.appr; x.log = x.log.filter(z => z !== e); } } if (!ok) return;
  N.audit((yes ? 'اعتماد' : 'إعادة') + ' مستندات شحنة ' + x.no); S.why = ''; S.msg = (yes ? 'اعتُمدت المستندات. ' : 'أُعيدت المستندات إلى الموظف بالسبب المكتوب. ') + S.moved; N.render();
}
async function saveSet() {
  const co = S.setCo, cur = S.setD; if (!co || !cur) return; const old = setRec(co), at = Date.now();
  const rec = { id: 'erp_impset_' + co, erp: 'imp_set', erpLabel: 'تأسيس المستورد', company_id: co, file: 'تأسيس المستورد', type: 'تأسيس المستورد', dir: 'none', at: old ? old.at : at, upAt: at, upBy: N.ME.name, by: old ? old.by : N.ME.name, done: true, total: 0, result: '{}', plan: true, x: { ...copy(cur), co } };
  await N.setDoc(N.doc(N.col('adm_docs'), rec.id), rec); S.recs = [rec, ...(S.recs || []).filter(r => r.id !== rec.id)]; S.setDirty = false; N.audit('تحديث تأسيس المستورد: ' + N.coName(co)); N.alertMsg('✓ حُفظ', true); N.render();
}
const putFile = async (file, dir) => { const path = 'imp/' + S.d.id + '/' + dir + Date.now() + '_' + file.name.replace(/[^\w.\-\u0600-\u06FF]/g, '_'), ref = storageRef(getStorage(N.app), path); await new Promise((ok, no) => { const t = uploadBytesResumable(ref, file, { contentType: file.type || 'application/octet-stream' }); t.on('state_changed', null, no, ok); }); return { url: await getDownloadURL(ref), path }; };
// النسخة الموقعة من نموذج محفوظ، وتُرفق بالنموذج نفسه
async function uploadSigned(file) {
  const FF = S.form; if (!FF || !FF.id) return; if (file.size > 15 * 1024 * 1024) { N.alertMsg('الحد الأقصى لحجم الملف 15 ميجابايت'); return; }
  S.busy = 'جارٍ الرفع…'; N.render();
  try { const u = await putFile(file, 'signed_'), z = (S.d.x.forms || []).find(q => q.id === FF.id); if (z) { z.signed = { ...u, name: file.name, at: Date.now(), by: N.ME.name }; if (await saveShip(true)) { S.form = { ...FF, saved: (S.d.x.forms || []).find(q => q.id === FF.id) || z }; S.msg = 'حُفظت النسخة الموقعة مع النموذج.'; N.audit('رفع نسخة موقعة من نموذج لشحنة ' + S.d.x.no); } } }
  catch (e) { N.alertMsg('تعذّر رفع الملف: ' + (e && (e.code || e.message) || '')); }
  S.busy = ''; N.render();
}
async function upload(file, auto) {
  const x = S.d.x, typed = auto ? '' : (($('impDk') || {}).value || '').trim(); let kind = auto ? 'أخرى' : DOCK.find(k => docN(k) === typed || k === typed) || typed || 'أخرى';
  if (file.size > 15 * 1024 * 1024) { N.alertMsg('الحد الأقصى لحجم الملف 15 ميجابايت'); return; }
  if (!x.no) { const ok = await saveShip(true); if (!ok) return; }
  S.busy = 'جارٍ الرفع…'; N.render();
  try {
    const u = await putFile(file, '');
    const entry = { name: file.name, kind, url: u.url, path: u.path, at: Date.now(), by: N.ME.name };
    if ((auto || READ_KINDS.includes(kind)) && N.ai && /\.(pdf|png|jpe?g|webp)$/i.test(file.name)) {
      S.busy = 'جارٍ قراءة المستند…'; N.render();
      try {
        const r = await N.ai('impRead', { data: await N.b64(file), mimeType: file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'image/jpeg'), kind: auto ? '' : kind, fileName: file.name });
        if (auto) entry.kind = detectKind(r.detected_type, file.name);
        entry.rd = r; entry.rd0 = JSON.parse(JSON.stringify(r));
        entry.read = { party: r.supplier || '', date: r.date || '', currency: r.currency || '', total: num(r.total), summary: r.notes || '' };
      } catch (e) {
        const m = String((e && e.message) || e);
        if (/غير معروف/.test(m) && ['فاتورة تجارية', 'فاتورة جمركية'].includes(kind) && N.aiRead) { try { const r = await N.aiRead(file, 'استخرج المورد والتاريخ والعملة وإجمالي الفاتورة'); entry.read = { party: r.party || '', date: r.date || '', currency: r.currency || '', total: num(r.total), summary: r.summary || '' }; S.msg = 'قُرئت الفاتورة بالطريقة القديمة لأن خدمة القراءة الموسعة لم تُنشر بعد.'; } catch (e2) { S.msg = 'رُفع المستند، لكن تعذرت قراءته: ' + ((e2 && e2.message) || ''); } }
        else S.msg = /غير معروف/.test(m) ? 'رُفع المستند، لكن خدمة القراءة الموسعة لم تُنشر بعد.' : 'رُفع المستند، لكن تعذرت قراءته: ' + m;
      }
    }
    x.docs = [...(x.docs || []), entry]; await saveShip(true); N.audit('رفع مستند «' + docN(entry.kind) + '» لشحنة ' + x.no);
  } catch (e) { N.alertMsg('تعذّر رفع الملف: ' + (e && (e.code || e.message) || '')); }
  S.busy = ''; N.render();
}


// ---------- التهيئة ----------
const PAGE_TXT = '@page{size:A4;margin:11mm 12mm}';
const goPath = (o, p, v) => { const K = p.split('.'); let q = o; K.slice(0, -1).forEach(k => { q = q[k] ||= {}; }); q[K[K.length - 1]] = v; };
export function init(NG) {
  N = NG; ({ esc, $, inp, fmt, sar } = N); PVC();
  ENV.setup = co => ((setRec(co) || {}).x) || null; ENV.deal = id => Array.isArray(S.deals) ? S.deals.find(d => d.id === id) || null : null;
  const P = N.PAGES;
  { const gi = P.findIndex(p => p[0] === 'g' && p[1] === 'نبضي والاستيراد'); if (gi >= 0) P[gi] = [P[gi][0], 'نبضي', P[gi][2]]; }
  let calc = null; { const fi = P.findIndex(p => p[0] === 'f_imp'); if (fi >= 0) { calc = P.splice(fi, 1)[0].slice(); calc[1] = 'حاسبة قرار الاستيراد'; } }
  let at = P.findIndex(p => p[0] === 'g' && p[1] === 'استيراد السيارات'); if (at < 0) at = P.findIndex(p => p[0] === 'g' && p[1] === 'الموارد البشرية'); if (at < 0) at = P.length;
  P.splice(at, 0, ['g', 'الاستيراد والتخليص الجمركي', 0], ['imp_home', 'لوحة المتابعة', 'sales'], ['imp_ai', 'المساعد الذكي', 'spark'], ['imp', 'الشحنات', 'card'], ['imp_wh', 'المخزن', 'card'], ['imp_rep', 'التقارير', 'sales'], ['imp_set', 'تأسيس المستورد', 'perms'], ['imp_forms', 'النماذج', 'card'], ['imp_req', 'المتطلبات والقواعد', 'perms'], ['imp_guide', 'دليل الإجراءات', 'spark'], ...(calc ? [calc] : []));
  N.V.imp_home = () => { fresh(); return homePage(); };
  N.impPend = () => { if (!canAppr()) return null; if (!S.recs) { load(); return []; } return pendAppr().map(r => ({ id: r.id, no: r.x.no || '', sup: r.x.supplier || '', n: (r.x.docs || []).length, by: r.x.appr.reqBy })); };
  // التنبيهات العاجلة لصفحة البوابة الرئيسية، لمن يعمل على الاستيراد
  N.impUrgent = () => { if (!canEdit()) return []; if (!S.recs) { load(); return []; } const all = ships(); return alerts(S.recs, N.cairoDate()).filter(a => a.cls === 'bad' && (a.set ? cos().includes(a.co) : all.some(r => r.id === a.id))).map(a => ({ id: a.id || '', m: a.m })); };
  N.impRefresh = () => { S.at = 0; if (Array.isArray(S.deals) || S.deals === 'no') S.deals = null; if (S.recs) { load(); sync(); } };
  setInterval(() => { if (S.d && document.visibilityState === 'visible' && location.hash === '#imp' && apprState(S.d.x) === 'pending') sync(); }, 4e4); N.V.imp_rep = repPage; N.V.imp_wh = whPage; N.V.imp_ai = aiPage;
  N.V.imp = () => { if (!S.recs) { load(); return head('الاستيراد والتخليص الجمركي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; } if (S.sel && S.d) return detail(); fresh(); return dash(); };
  N.V.imp_set = setupPage; N.V.imp_guide = guidePage; N.V.imp_req = reqPage; N.V.imp_forms = formsPage;
  const upd = () => {
    const tr = $('impTrack'); if (tr && S.d) tr.innerHTML = trackHtml(S.d.x); const e = $('impSum'); if (e && S.d) e.innerHTML = summaryHtml(S.d.x); const dl = $('impDirty'); if (dl) dl.textContent = S.dirty ? 'تغييرات غير محفوظة' : ''; const sd = $('impSetDirty'); if (sd) sd.textContent = S.setDirty ? 'تغييرات غير محفوظة' : '';
    if (S.d && S.tab === 'chk') { const it = itemsOf(S.d.x, N.cairoDate()); document.querySelectorAll('[data-ck]').forEach(s => { const i = it.find(z => z.id === s.dataset.ck); if (i) s.innerHTML = ckSt(i.st); }); }
  };
  // تحديث التبويب بعد الخروج من خانة: ينتظر انتهاء النقر، ويعيد المؤشر إلى مكانه
  let down = false, softT = 0; document.addEventListener('pointerdown', () => { down = true; }, true); ['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { down = false; }, true));
  const soft = p => { clearTimeout(softT); softT = setTimeout(() => {
    if (!S.d || S.form || location.hash !== '#imp' || !['clr', 'lines', 'cost', 'data', 'pay'].includes(S.tab)) return; if (down) return soft(p);
    const a = document.activeElement || {}, k = (a.dataset || {}).iv; if (k === p || (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '') && !k)) return; let s = null; try { s = k ? [a.selectionStart, a.selectionEnd] : null; } catch (e) { /* خانة لا تحديد فيها */ }
    const t = $('impTab'); if (!t) return; t.innerHTML = tabBody(S.d.x); upd(); if (k) { const n = t.querySelector(`[data-iv="${k}"]`); if (n) { n.focus({ preventScroll: true }); try { if (s && s[0] != null) n.setSelectionRange(s[0], s[1]); } catch (e) { /* خانة لا تحديد فيها */ } } }
  }, 250); };
  const onForm = (el, ev) => {
    const FF = S.form; if (!FF || !canEdit()) return; const f = F.formById(FF.k), v = el.type === 'checkbox' ? el.checked : el.hasAttribute('data-bool') ? (el.value === '' ? '' : el.value === '1') : el.value;
    if (el.tagName === 'SELECT' && ev.type === 'input') return;
    goPath(FF.v, el.dataset.fv, v); F.compute(f, FF.v); FF.dirty = true;
    document.querySelectorAll('[data-fc]').forEach(c => { const q = c.dataset.fc.split('.').reduce((o, k) => (o || {})[k], FF.v); c.textContent = has(q) ? fmtN(q) : ''; });
    const m = $('impMiss'); if (m) m.innerHTML = missHtml(f, FF.v); const d = $('impFDirty'); if (d) d.textContent = 'تغييرات غير محفوظة'; const w = el.closest('.miss'); if (w && has(v)) w.classList.remove('miss');
  };
  const onEdit = ev => {
    if (ev.target.id === 'impWhy') { S.why = ev.target.value; return; } if (ev.target.id === 'impLogT') { S.logT = ev.target.value; return; }
    const fe = ev.target.closest && ev.target.closest('[data-fv]'); if (fe) { onForm(fe, ev); return; }
    const el = ev.target.closest('[data-iv]'); if (!el || !canEdit()) return; if (el.tagName === 'SELECT' && ev.type === 'input') return; const p = el.dataset.iv, v = el.type === 'checkbox' ? el.checked : el.value;
    if (p.startsWith('q.') || p.startsWith('qp.')) { if (!canAppr()) return; rulePath(p, v); if (ev.type === 'change' && (el.tagName === 'SELECT' || el.type === 'checkbox')) { N.render(); return; } const b = document.querySelector('[data-im="rqsave"]'); if (b) b.disabled = false; return; }
    if (p.startsWith('set.')) { const [, a, b] = p.split('.'), cur = S.setD; if (!cur) return; if (a === 'line') { cur.lines = cur.lines || []; const on = !!v; cur.lines = on ? [...new Set([...cur.lines, b])] : cur.lines.filter(z => z !== b); S.setDirty = true; N.render(); return; } if (a === 'info') (cur.info ||= {})[b] = v; else ((cur.items ||= {})[a] ||= {})[b] = v; S.setDirty = true; if (b === 'st' && ev.type === 'change') { N.render(); return; } upd(); return; }
    if (!S.d) return;
    if (p === 'x.stage' && ev.type === 'change') {
      const x = S.d.x, old = x.stage; if (!v) { el.value = old; return; }
      const gaps = STG.indexOf(v) > STG.indexOf(old) ? stageGapsTo(x, STG.indexOf(v), N.cairoDate()).map(m => m.t) : [];
      if (gaps.length && !canAppr()) { el.value = old; S.msg = `لا يمكن نقل الشحنة إلى «${v}» قبل اكتمال: ${gaps.slice(0, 6).join('، ')}${gaps.length > 6 ? ` و${gaps.length - 6} متطلبات أخرى` : ''}.`; N.render(); scrollTo(0, 0); return; }
      if (gaps.length && !confirm('لم تكتمل المتطلبات التالية:\n- ' + gaps.join('\n- ') + '\n\nهل تريد نقل الشحنة رغم ذلك؟ سيُسجَّل ذلك باسمك.')) { el.value = old; return; }
      if (STG.indexOf(v) < STG.indexOf(old)) x.noAuto = true; else delete x.noAuto;
      x.stage = v; S.d.manual = gaps; S.dirty = true; S.msg = ''; N.render(); return;
    }
    setPath(S.d, p, v); S.dirty = true;
    if (ev.type === 'change' && (['x.line', 'x.co', 'x.mode', 'x.deal', 'x.vatMode', 'k.payMode', 'k.xray', 'k.insp', 'k.sample', 'g.lab_result'].includes(p) || /^c\.\w+\.(done|na)$/.test(p) || p.startsWith('w.rec.') || p.startsWith('m.') || p.startsWith('d.'))) { N.render(); return; }
    if (ev.type === 'change') soft(p); upd();
  };
  const upErr = e => { S.busy = ''; N.alertMsg('تعذّر الحفظ: ' + (e && (e.code || e.message) || '')); N.render(); };
  document.addEventListener('input', onEdit); document.addEventListener('change', ev => { const t = ev.target; if (t.id === 'impMulti' && t.files.length) { const fs = [...t.files]; t.value = ''; autoIngest(fs).catch(upErr); return; } if (t.id === 'impUp' && t.files[0]) { upload(t.files[0]).catch(upErr); t.value = ''; return; } if (t.id === 'impSign' && t.files[0]) { uploadSigned(t.files[0]).catch(upErr); t.value = ''; return; } onEdit(ev); });
  const leaveForm = () => !(S.form && S.form.dirty) || confirm('في النموذج تغييرات غير محفوظة. هل تريد الخروج دون حفظ؟');
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-im]'); if (!b) return; const [a, ...r] = b.dataset.im.split(':'), arg = r.join(':');
    try {
      if (a === 'fl') { S.fl = arg; N.render(); return; } if (a === 'fs') { S.fs = arg; N.render(); return; }
      if (a === 'new') { S.d = newShip(); S.form = null; S.why = ''; S.logT = ''; S.sel = S.d.id; S.tab = 'data'; S.dirty = false; S.msg = ''; N.render(); return; }
      if (a === 'open') { const rec = (S.recs || []).find(z => z.id === arg); if (!rec) return; if (S.d && S.d.id !== arg && S.dirty && !confirm('توجد تغييرات غير محفوظة في الشحنة المفتوحة. هل تريد تركها؟')) return; openRec(rec); S.sel = rec.id; S.tab = 'data'; S.dirty = false; S.msg = ''; if (location.hash.slice(1) !== 'imp') location.hash = 'imp'; N.render(); scrollTo(0, 0); sync(); return; }
      if (a === 'back') { if (!leaveForm() || (S.dirty && !confirm('توجد تغييرات غير محفوظة. هل تريد الخروج دون حفظ؟'))) return; S.sel = null; S.d = null; S.form = null; S.dirty = false; N.render(); return; }
      if (a === 'tab') { S.tab = arg; N.render(); const t = $('impTabs'); if (t && !b.closest('#impTabs')) t.scrollIntoView({ block: 'start' }); return; }
      if (a === 'tog') { S.open[arg] = b.dataset.op !== '1'; N.render(); return; }
      if (a === 'save') { await saveShip(); return; }
      if (a === 'saveset') { await saveSet(); return; }
      if (a === 'print') { window.print(); return; }
      if (a === 'pvprint') { printPv(); return; } if (a === 'pvclose') { closePv(); return; }
      if (a === 'fblank') { printForm(arg, {}, null, true); return; }
      if (/^g(d|back|chk|form|ship)$/.test(a)) { guideAct(a, arg); return; }
      if (a === 'rql') { S.rq.line = arg; S.rq.ed = ''; N.render(); return; }
      if (a.startsWith('rq')) { if (canAppr()) await ruleAct(a, arg); return; }
      if (a === 'ask' || a === 'askq') { const key = b.dataset.key || 'gen', q = a === 'askq' ? arg : (($('impQ') || {}).value || ''); await askAI(key, q, key === 'gen' ? genCtx() : (S.d ? shipCtx(S.d.x, N.cairoDate()) : {})); return; }
      if (S.d) {
        const x = S.d.x;
        if (a === 'plist') { preview(checklistHtml(x), 'قائمة مراجعة الشحنة' + (x.no ? ' - ' + x.no : '')); return; }
        if (a === 'form') { if (!leaveForm()) return; openForm(r[0], r[1]); S.msg = ''; N.render(); const t = $('impTabs'); if (t) t.scrollIntoView({ block: 'start' }); return; }
        if (a === 'fback') { if (!leaveForm()) return; S.form = null; N.render(); return; }
        if (a === 'fprint') { printForm(S.form.k, S.form.v, x); return; }
        if (a === 'fprints') { const z = (x.forms || []).find(q => q.id === arg); if (z) printForm(z.k, z.v, x); return; }
      }
      if (a === 'void') { if (!canEdit() || !confirm('سيُحذف ملف الشحنة من القوائم. المتابعة؟')) return; const rec = S.d.isNew ? null : (await pull(S.d.id)) || (S.recs || []).find(z => z.id === S.d.id); if (rec) { const up = { ...rec, void: true }; await N.setDoc(N.doc(N.col('adm_docs'), rec.id), up); putRec(up); N.audit('حذف شحنة استيراد ' + (S.d.x.no || '')); } S.sel = null; S.d = null; S.form = null; N.render(); return; }
      if (!S.d || !canEdit()) return; const x = S.d.x, FF = S.form;
      if (a === 'fsave') { await saveForm(); return; }
      if (a === 'ftoday') { FF.v[arg] = N.cairoDate(); FF.dirty = true; N.render(); return; }
      if (a === 'faddr') { (FF.v[arg] ||= []).push({}); FF.dirty = true; N.render(); return; }
      if (a === 'fdelr') { const [s, i] = arg.split('.'); FF.v[s].splice(+i, 1); F.compute(F.formById(FF.k), FF.v); FF.dirty = true; N.render(); return; }
      if (a === 'fdel') { const z = (x.forms || []).find(q => q.id === arg); if (!z || !confirm('حذف هذا النموذج من ملف الشحنة؟')) return; x.forms = x.forms.filter(q => q.id !== arg); (x.log ||= []).push({ at: Date.now(), d: N.cairoDate(), by: N.ME.name, t: `حذف نموذج «${F.formById(z.k).title_ar}»` }); if (await saveShip(true)) S.msg = 'حُذف النموذج.'; N.render(); return; }
      if (a === 'send') { await sendAppr(); return; } if (a === 'appr' || a === 'ret') { await decide(a === 'appr'); return; }
      if (a === 'auto') { delete x.noAuto; await saveShip(); return; }
      if (a === 'dealfill') { const d = ENV.deal(x.deal); if (!d) return; const L = fromDeal(x, d); S.msg = L.length ? 'نُقلت من الصفقة: ' + L.join('، ') + '. راجعها ثم احفظ.' : 'لا جديد يُنقل: بيانات الشحنة مكتملة أو الصفقة خالية منها.'; if (L.length) S.dirty = true; N.render(); return; }
      if (a === 'brklast') { const o = ships().find(z => z.id === arg); if (!o) return; const g = (x.facts ||= {}); Object.entries(facts(o.x)).forEach(([k, v]) => { if (/^broker_/.test(k) && k !== 'broker_fee' && has(v) && !has(g[k])) g[k] = v; }); S.dirty = true; N.render(); return; }
      if (a === 'addl') x.lines.push(blankLine());
      else if (a === 'dell') x.lines.splice(+arg, 1);
      else if (a === 'addt') { const s = (x.sto ||= { free: '', from: '' }); (s.tiers ||= []).push({ n: '', r: '' }); }
      else if (a === 'delt') x.sto.tiers.splice(+arg, 1);
      else if (a === 'addex') (x.ex ||= []).push({ n: '', a: '' });
      else if (a === 'delex') x.ex.splice(+arg, 1);
      else if (a === 'addp') (x.pays ||= []).push({ t: '', amt: '', date: '', st: '', note: '' });
      else if (a === 'delp') x.pays.splice(+arg, 1);
      else if (a === 'cfm') { const z = x.docs[+arg]; if (z) { (z.cf ||= { fixed: {} }).confirmed = true; z.cf.by = N.ME.name; z.cf.at = Date.now(); await saveShip(true); S.msg = S.moved || S.msg; N.render(); return; } }
      else if (a === 'addmv') ((x.wh ||= { loc: '', name: '', date: '', rec: {}, mv: [] }).mv ||= []).push({ d: '', i: '', t: '', q: '', ref: '', note: '' });
      else if (a === 'delmv') x.wh.mv.splice(+arg, 1);
      else if (a === 'addlog') { const t = (($('impLogT') || {}).value || '').trim(); if (!t) return; (x.log ||= []).push({ at: Date.now(), d: N.cairoDate(), by: N.ME.name, t }); S.logT = ''; await saveShip(true); N.render(); return; }
      else if (a === 'deld') { if (!confirm('إزالة المستند من ملف الشحنة؟')) return; x.docs.splice(+arg, 1); }
      else return;
      S.dirty = true; N.render();
    } catch (e) { N.alertMsg('تعذّر تنفيذ العملية: ' + (e && (e.code || e.message) || '')); }
  });
}
