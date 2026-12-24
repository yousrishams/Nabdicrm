// وحدة الاستيراد والتخليص الجمركي — ملف شحنة موحّد، قوائم امتثال، مستندات، تكلفة واصلة، وتنبيهات.
// تخزَّن السجلات في مجموعة adm_docs بالحقل erp = imp_ship أو imp_set، وتبقى خارج أرشيف المستندات الذكية.
import { query, where, getStorage, storageRef, uploadBytesResumable, getDownloadURL } from '../firebase-11.6.1-b3.bundle.js';
let N, esc, $, inp, fmt, sar;
const head = (t, p) => `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`;

// ---------- ثوابت ----------
export const LINES = { cars: 'سيارات جديدة', care: 'مستحضرات العناية والتجميل' };
export const MODES = { sea: 'بحري', air: 'جوي', land: 'بري' };
export const STG = ['تجهيز الطلب', 'دُفعت الدفعة المقدمة', 'استكمال الشهادات', 'جاهزة للشحن', 'في الطريق', 'وصلت إلى المنفذ', 'قُدّم الإقرار الجمركي', 'سُدّدت الرسوم', 'أُفرج عنها', 'في المستودع', 'بِيعت بالكامل', 'مغلقة'];
const STG_DONE = ['بِيعت بالكامل', 'مغلقة'];
export const CURS = ['SAR', 'USD', 'EUR', 'AED', 'GBP', 'CNY', 'JPY', 'KRW', 'EGP'];
export const FEES = [['cust', 'رسوم خدمات الجمارك'], ['port', 'رسوم الميناء أو المطار والمناولة'], ['clear', 'أتعاب التخليص إن وُجدت'], ['reg', 'رسوم الجهات التنظيمية (الغذاء والدواء / المواصفات)'], ['insp', 'المعاينة والفحص'], ['inland', 'النقل الداخلي في المملكة'], ['stor', 'التخزين والأرضيات'], ['bank', 'الرسوم البنكية والتحويل']];
export const DOCK = ['فاتورة تجارية', 'بوليصة شحن', 'شهادة منشأ', 'قائمة تعبئة', 'وثيقة تأمين', 'شهادة مطابقة', 'تقرير تحليل', 'تفويض من العلامة التجارية', 'إقرار جمركي', 'فاتورة جمركية', 'إيصال سداد', 'أخرى'];
const READ_KINDS = ['فاتورة تجارية', 'فاتورة جمركية'];
const SRC = { zatca: 'هيئة الزكاة والضريبة والجمارك', sfda: 'الهيئة العامة للغذاء والدواء', saso: 'الهيئة السعودية للمواصفات والمقاييس', int: 'ضبط داخلي' };
const WHEN = { order: 'عند التعاقد', pre: 'قبل الشحن', arr: 'الوصول والتخليص', post: 'بعد الإفراج' };

// بند: [المعرّف، العنوان، الإجراء المطلوب، الجهة، التوقيت، يحتاج تأكيدًا؟]
export const CHK = {
  common: [
    ['c_prf', 'فاتورة أولية أو عقد توريد موقّع', 'الأصناف والكميات والأسعار وشروط الدفع والتسليم (Incoterms) واضحة ومعتمدة من الطرفين.', 'int', 'order', 0],
    ['c_ci', 'الفاتورة التجارية', 'مطلوبة للتخليص، وتطابق العقد في الأصناف والكميات والقيمة والعملة.', 'zatca', 'pre', 0],
    ['c_bl', 'بوليصة الشحن (BL أو AWB)', 'تطابق بيانات المستورد والمُصدِّر والبضاعة في الفاتورة.', 'zatca', 'pre', 0],
    ['c_coo', 'شهادة المنشأ', 'مطلوبة للتخليص وتحديد المعاملة الجمركية.', 'zatca', 'pre', 0],
    ['c_pl', 'قائمة التعبئة', 'عدد الطرود والأوزان والأحجام تطابق الفاتورة وبوليصة الشحن.', 'int', 'pre', 1],
    ['c_ins', 'وثيقة التأمين على الشحنة', 'تغطي القيمة الكاملة وفق شروط التسليم المتفق عليها.', 'int', 'pre', 0],
    ['c_hs', 'تحديد البند الجمركي ونسبة الرسوم لكل صنف', 'يُراجَع التعرفة الجمركية والقيود والحظر لكل صنف ويُدخل البند والنسبة في تبويب الأصناف.', 'zatca', 'order', 0],
    ['c_decl', 'تقديم الإقرار الجمركي في فسح', 'يُقدَّم عبر حساب المستورد في منصة فسح مع المستندات المرفقة.', 'zatca', 'arr', 0],
    ['c_duty', 'سداد الرسوم الجمركية وضريبة القيمة المضافة', 'يُسدَّد المبلغ المستحق بحسب الفاتورة الجمركية الصادرة قبل الإفراج.', 'zatca', 'arr', 1],
    ['c_rel', 'الإفراج الجمركي واستلام الفاتورة الجمركية', 'تُحفظ الفاتورة الجمركية لأنها مستند الضريبة المدفوعة على الاستيراد.', 'zatca', 'arr', 0],
    ['c_book', 'تسجيل التكلفة الواصلة في الحسابات', 'تُقيَّد البضاعة بتكلفتها الواصلة ومعها ضريبة المدخلات القابلة للخصم.', 'int', 'post', 0]
  ],
  cars: [
    ['v_coc', 'شهادة مطابقة المركبة للمواصفات', 'شهادة المطابقة عبر منصة سابر، وتشمل مطابقة الطراز للمواصفات السعودية والخليجية.', 'saso', 'pre', 0],
    ['v_eff', 'شهادة كفاءة الطاقة والاقتصاد في الوقود', 'تحقق من مطابقة الطراز لمتطلب كفاءة الطاقة عبر موقع الهيئة السعودية للمواصفات والمقاييس.', 'zatca', 'pre', 0],
    ['v_vin', 'مطابقة أرقام الهياكل للمستندات', 'كل رقم هيكل في بوليصة الشحن والفاتورة وشهادات المطابقة، وسنة الصنع مطابقة للعقد (مركبات جديدة).', 'int', 'pre', 0],
    ['v_ban', 'التحقق من عدم حظر الطراز أو الفئة', 'تأكد أن الطراز غير ممنوع الدخول وفق قيود وحظر التعرفة الجمركية.', 'zatca', 'order', 0],
    ['v_act', 'نشاط السجل التجاري يشمل تجارة المركبات', 'الحدود المقررة للأفراد لا تُعدّ مرجعًا للاستيراد التجاري، فيُؤكَّد مع الجهة نطاق الترخيص اللازم لاستيراد المركبات بقصد البيع.', 'zatca', 'order', 1],
    ['v_spec', 'اتجاه القيادة والمواصفات الفنية', 'التأكد من توافق المركبة مع مواصفات السوق السعودي واتجاه القيادة المطلوب.', 'saso', 'order', 1],
    ['v_hand', 'تسليم المركبات للمعارض بمستنداتها', 'يُسلَّم لكل معرض فاتورة البيع والمستندات الجمركية اللازمة للتسجيل المروري والفحص.', 'int', 'post', 1]
  ],
  care: [
    ['k_est', 'ترخيص منشأة المستورد والمستودع', 'ترخيص المنشأة ومستودع التخزين لدى الغذاء والدواء قبل استقبال أي شحنة.', 'sfda', 'order', 1],
    ['k_list', 'قيد كل منتج في نظام «غد»', 'لا يُشحن منتج قبل ظهور رقم القيد النهائي له؛ ويُدخل الرقم في تبويب الأصناف.', 'sfda', 'order', 0],
    ['k_brand', 'تفويض المصنّع أو العلامة التجارية', 'خطاب تفويض يخوّل الشركة استيراد وتوزيع المنتجات داخل المملكة.', 'int', 'order', 1],
    ['k_lab', 'بطاقة المنتج والعبوة', 'اسم المنتج بالعربية أو بالعربية والإنجليزية، واسم وعنوان الجهة المصنّعة أو المستوردة، والمكونات، ورقم التشغيلة وتاريخ الإنتاج والانتهاء.', 'sfda', 'pre', 1],
    ['k_test', 'تقارير التحاليل من مختبر معتمد', 'تقارير مختبر معتمد (ISO/IEC 17025) عند طلبها لإصدار شهادة المطابقة.', 'sfda', 'pre', 1],
    ['k_ing', 'خلو المنتجات من المكونات الممنوعة', 'مراجعة المكونات، ومنها مشتقات شحم الخنزير الممنوعة.', 'sfda', 'order', 0],
    ['k_coc', 'شهادة مطابقة الشحنة من الغذاء والدواء', 'تُطلب إلكترونيًا بعد القيد في «غد» وقبل الشحن، وتُرفق بالإقرار الجمركي.', 'sfda', 'pre', 0],
    ['k_exp', 'مراجعة مدة الصلاحية المتبقية', 'تُراجَع مدة الصلاحية المتبقية لكل تشغيلة عند الاستلام وفق اشتراطات الجهة.', 'sfda', 'arr', 1],
    ['k_store', 'التخزين في ظروف مناسبة', 'تخزين المنتجات في المستودع المرخّص بحسب شروط الحفظ (حرارة ورطوبة).', 'sfda', 'post', 1]
  ]
};
const ALLCHK = (line) => [...CHK.common, ...(CHK[line] || [])].map(a => ({ id: a[0], t: a[1], how: a[2], src: a[3], w: a[4], verify: !!a[5] }));

// بنود تأسيس المستورد (مرة واحدة لكل شركة)
export const SETUP = [
  ['s_cr', 'سجل تجاري ساري يشمل نشاط الاستيراد', 'يلزم لتسجيل المستورد في فسح.', 'all', 'zatca'],
  ['s_vat', 'التسجيل في ضريبة القيمة المضافة والفوترة الإلكترونية', 'لخصم ضريبة المدخلات وإصدار فواتير البيع للمعارض والموزعين.', 'all', 'zatca'],
  ['s_fasah', 'تسجيل المستورد في منصة فسح', 'ببيانات السجل التجاري والهوية، ثم تفعيل الحساب.', 'all', 'zatca'],
  ['s_pay', 'وسيلة سداد الرسوم الجمركية', 'تحديد البنك وطريقة السداد المعتمدة لدفع الرسوم قبل الإفراج.', 'all', 'zatca'],
  ['s_agent', 'تفويض مخلّص جمركي (اختياري)', 'لا يلزم عند التخليص بنفسك على فسح، ويُسجَّل هنا إن لجأت إليه لاحقًا.', 'all', 'zatca'],
  ['s_saber', 'تسجيل المستورد في منصة سابر', 'لطلب شهادات المطابقة للمنتجات الخاضعة للوائح الفنية، ومنها المركبات.', 'cars', 'saso'],
  ['s_ghad', 'حساب المنشأة في نظام «غد» للغذاء والدواء', 'لقيد المنتجات وطلب شهادات مطابقة الشحنات.', 'care', 'sfda'],
  ['s_wh', 'مستودع التخزين المرخّص', 'ترخيص المستودع المستخدم لتخزين المستحضرات.', 'care', 'sfda'],
  ['s_brand', 'تفويضات العلامات التجارية والمصانع', 'خطابات التفويض لكل علامة تُستورد منتجاتها.', 'care', 'int']
];
export const SETST = ['لم يبدأ', 'قيد التنفيذ', 'مكتمل', 'لا ينطبق'];

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const DAY = 864e5;
const dd = s => (s ? new Date(s + 'T00:00:00') : null);
const diff = (a, b) => Math.round((dd(a) - dd(b)) / DAY);

// ---------- الحسابات (دوال نقية) ----------
export function calcShip(x) {
  const L = x.lines || [], rate = x.cur === 'SAR' ? 1 : num(x.fx);
  const goods = L.reduce((a, l) => a + num(l.q) * num(l.up), 0), goodsS = goods * rate;
  const pre = num(x.freight) + num(x.insurance) + num(x.otherPre), cif = goodsS + pre;
  let duty = 0, missDuty = 0;
  const rows = L.map(l => {
    const g = num(l.q) * num(l.up) * rate, share = goodsS > 0 ? g / goodsS : 0, lc = g + pre * share, d = lc * num(l.duty) / 100;
    if (!has(l.duty) && g > 0) missDuty++;
    duty += d; return { g, share, cif: lc, duty: d, q: num(l.q), sp: num(l.sp) };
  });
  const fees = FEES.reduce((a, f) => a + num((x.fees || {})[f[0]]), 0) + (x.ex || []).reduce((a, e) => a + num(e.a), 0);
  const vatRate = num(x.vatRate), vat = (cif + duty) * vatRate / 100, landed = cif + duty + fees;
  rows.forEach(r => { r.land = r.cif + r.duty + fees * r.share; r.unit = r.q ? r.land / r.q : 0; r.rev = r.q * r.sp; });
  const rev = rows.reduce((a, r) => a + r.rev, 0), profit = rev - landed;
  const supPaid = (x.pays || []).filter(p => p.st === 'مدفوع').reduce((a, p) => a + num(p.amt), 0);
  return { rate, goods, goodsS, pre, cif, duty, missDuty, fees, vatRate, vat, landed, cashClear: duty + vat + fees, rows, rev, hasSp: rows.some(r => r.sp > 0), profit, margin: rev ? profit / rev : 0, supPaid, supDue: goods - supPaid, qty: rows.reduce((a, r) => a + r.q, 0) };
}
export function readiness(x) {
  const it = ALLCHK(x.line), ck = x.checks || {}, done = it.filter(i => ck[i.id] && ck[i.id].done).length;
  return { done, total: it.length, pct: it.length ? Math.round(done / it.length * 100) : 0, preMiss: it.filter(i => (i.w === 'order' || i.w === 'pre') && !(ck[i.id] && ck[i.id].done)) };
}
export function invoiceGap(x) {
  const c = calcShip(x), d = (x.docs || []).find(z => z.kind === 'فاتورة تجارية' && z.read && num(z.read.total) > 0); if (!d) return null;
  const t = num(d.read.total), gap = c.goods - t; return { read: t, goods: c.goods, gap, bad: c.goods > 0 && Math.abs(gap) / t > 0.005 };
}
export function alerts(recs, today) {
  const out = [], ships = recs.filter(r => r.erp === 'imp_ship' && !r.void);
  ships.forEach(r => {
    const x = r.x, si = STG.indexOf(x.stage), name = x.no || r.id;
    if (STG_DONE.includes(x.stage)) return;
    if (x.eta && si < STG.indexOf('وصلت إلى المنفذ') && x.eta < today) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name} تجاوزت موعد الوصول المتوقع (${x.eta}) ولم تصل بعد` });
    const rd = readiness(x); if (si >= 0 && si < STG.indexOf('في الطريق') && rd.preMiss.length && x.etd && diff(x.etd, today) <= 14) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name} ${x.etd < today ? 'تجاوزت موعد الشحن المتوقع (' + x.etd + ')' : 'موعد شحنها خلال ' + diff(x.etd, today) + ' يومًا'} وينقصها ${rd.preMiss.length} بندًا قبل الشحن` });
    const g = invoiceGap(x); if (g && g.bad) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: قيمة الفاتورة المقروءة (${fmt(g.read)}) تختلف عن مجموع الأصناف (${fmt(g.goods)})` });
    const c = calcShip(x); if (si >= STG.indexOf('قُدّم الإقرار الجمركي') && c.missDuty) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name}: ${c.missDuty} صنفًا بلا نسبة رسوم جمركية` });
    (x.pays || []).forEach(p => { if (p.st !== 'مدفوع' && p.date && p.date < today) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: دفعة «${p.t}» استحقت في ${p.date} ولم تُسدَّد` }); });
    if (x.line === 'care') (x.lines || []).forEach(l => { if (l.ex && x.eta && l.ex <= x.eta) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: صلاحية «${l.n || 'صنف'}» تنتهي قبل أو مع موعد الوصول` }); });
  });
  recs.filter(r => r.erp === 'imp_set' && !r.void).forEach(r => Object.entries(r.x.items || {}).forEach(([k, v]) => { const it = SETUP.find(s => s[0] === k); if (it && v.exp && v.st !== 'لا ينطبق') { const d = diff(v.exp, today); if (d < 0) out.push({ cls: 'bad', set: 1, m: `انتهى «${it[1]}» في ${v.exp}` }); else if (d <= 60) out.push({ cls: 'warn', set: 1, m: `«${it[1]}» ينتهي خلال ${d} يومًا` }); } }));
  return out;
}

// ---------- الحالة ----------
const S = { recs: null, loading: false, err: '', sel: null, d: null, tab: 'data', dirty: false, fl: '', fs: '', busy: '', setCo: '', setD: null, setDirty: false, msg: '' };
const cos = () => N.allowedCos().filter(c => N.COMPANIES.some(z => z[0] === c));
const canEdit = () => N.lv('imp') >= 2;
const inScope = r => { const al = cos(); return al.includes(r.company_id) && (N.CO.cur === 'all' || r.company_id === N.CO.cur); };
async function load() {
  if (S.loading) return; S.loading = true;
  try { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', 'in', ['imp_ship', 'imp_set']))); S.recs = []; s.forEach(d => S.recs.push(d.data())); S.recs.sort((a, b) => (b.at || 0) - (a.at || 0)); S.err = ''; }
  catch (e) { S.recs = []; S.err = 'تعذّر تحميل بيانات الاستيراد: ' + (e && e.code || ''); }
  S.loading = false; N.render();
}
const ships = () => (S.recs || []).filter(r => r.erp === 'imp_ship' && !r.void && inScope(r));
const nextNo = co => { const n = (S.recs || []).filter(r => r.erp === 'imp_ship' && r.company_id === co).length + 1; return 'IMP-' + String(co).toUpperCase().slice(0, 3) + '-' + String(n).padStart(4, '0'); };
const newShip = () => ({ id: 'erp_imp_ship_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), x: { co: '', line: '', stage: STG[0], no: '', supplier: '', country: '', mode: '', incoterm: '', pol: '', pod: '', etd: '', eta: '', blNo: '', vessel: '', cur: '', fx: '', vatRate: 15, freight: '', insurance: '', otherPre: '', fees: {}, ex: [], lines: [], pays: [], checks: {}, docs: [], vins: '', clr: { decl: '', declDate: '', paidDate: '', relDate: '', custInv: '' }, notes: '' }, isNew: true });

// ---------- أدوات العرض ----------
const tag = (t, c) => `<span class="tag ${c || ''}">${esc(t)}</span>`;
const stTag = s => { const i = STG.indexOf(s); return tag(s, i >= STG.indexOf('أُفرج عنها') ? 'ok' : i >= STG.indexOf('في الطريق') ? 'warn' : ''); };
const fld = (l, h, w) => `<label style="display:grid;gap:5px;font-size:13px;color:var(--mute);${w ? 'grid-column:span ' + w : ''}">${l}${h}</label>`;
const iv = (p, v, o = {}) => `<input data-iv="${p}" value="${esc(v == null ? '' : v)}" type="${o.type || 'text'}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.step ? `step="${o.step}"` : ''} ${canEdit() ? '' : 'disabled'} style="${inp};${o.num ? 'direction:ltr;text-align:right;' : ''}${o.st || ''}">`;
const sv = (p, v, opts, ph) => `<select data-iv="${p}" ${canEdit() ? '' : 'disabled'} style="${inp}"><option value="">${esc(ph || 'اختر')}</option>${opts.map(o => { const k = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const grid = (h, cols = 3) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(${cols === 2 ? 260 : 190}px,1fr));gap:12px">${h}</div>`;
const money = v => sar(v);
const kpi = (l, v, d) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;

// ---------- لوحة الاستيراد ----------
function dash() {
  const all = ships(), today = N.cairoDate(), open = all.filter(r => !STG_DONE.includes(r.x.stage));
  const rows = all.filter(r => (!S.fl || r.x.line === S.fl) && (!S.fs || (S.fs === 'open' ? !STG_DONE.includes(r.x.stage) : STG_DONE.includes(r.x.stage))));
  const al = alerts(S.recs || [], today).filter(a => a.set || all.some(r => r.id === a.id));
  const tot = open.reduce((a, r) => { const c = calcShip(r.x); a.g += c.goodsS; a.cash += STG.indexOf(r.x.stage) < STG.indexOf('سُدّدت الرسوم') ? c.cashClear : 0; return a; }, { g: 0, cash: 0 });
  return head('الاستيراد والتخليص الجمركي', 'ملف موحّد لكل شحنة: التعاقد، الشهادات، المستندات، الإقرار الجمركي، الرسوم، والتكلفة الواصلة الفعلية.') + (S.err ? `<div class="note">${esc(S.err)}</div>` : '') + `
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px">
   ${kpi('الشحنات المفتوحة', fmt(open.length), `من إجمالي ${fmt(all.length)}`)}${kpi('قيمة البضاعة المفتوحة (ر.س)', fmt(tot.g))}${kpi('سيولة الرسوم والضريبة المتوقعة (ر.س)', fmt(tot.cash), 'قبل سداد الرسوم')}${kpi('تنبيهات تحتاج إجراءً', fmt(al.length), al.some(a => a.cls === 'bad') ? 'منها عاجل' : '')}</div>
  ${al.length ? `<div class="card" style="margin-bottom:16px"><h3>التنبيهات</h3>${al.slice(0, 12).map(a => `<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line2)">${tag(a.cls === 'bad' ? 'عاجل' : 'تنبيه', a.cls)}<span style="flex:1">${esc(a.m)}</span>${a.id ? `<button class="btn g" data-im="open:${a.id}">فتح</button>` : ''}</div>`).join('')}</div>` : ''}
  <div class="card scroll"><h3>الشحنات${canEdit() ? `<button class="btn" data-im="new">+ شحنة جديدة</button>` : ''}</h3>
   <div class="chips" style="margin-bottom:12px">${[['', 'كل الخطوط'], ['cars', LINES.cars], ['care', LINES.care]].map(c => `<button data-im="fl:${c[0]}" class="${S.fl === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}<span style="width:12px"></span>${[['', 'الكل'], ['open', 'المفتوحة'], ['done', 'المنتهية']].map(c => `<button data-im="fs:${c[0]}" class="${S.fs === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</div>
   ${rows.length ? `<table class="stack"><thead><tr><th>الرقم</th><th>الخط</th><th>المورد</th><th>المرحلة</th><th>الوصول المتوقع</th><th>قيمة البضاعة (ر.س)</th><th>التكلفة الواصلة (ر.س)</th><th>جاهزية الامتثال</th><th></th></tr></thead><tbody>${rows.map(r => { const c = calcShip(r.x), rd = readiness(r.x); return `<tr><td data-l="الرقم"><b>${esc(r.x.no || '—')}</b></td><td data-l="الخط">${esc(LINES[r.x.line] || '—')}</td><td data-l="المورد">${esc(r.x.supplier || '—')}</td><td data-l="المرحلة">${stTag(r.x.stage)}</td><td data-l="الوصول المتوقع" class="num">${esc(r.x.eta || '—')}</td><td data-l="قيمة البضاعة" class="num">${fmt(c.goodsS)}</td><td data-l="التكلفة الواصلة" class="num">${c.landed ? fmt(c.landed) : '—'}</td><td data-l="الجاهزية">${tag(rd.pct + '%', rd.pct >= 100 ? 'ok' : rd.pct >= 50 ? 'warn' : '')}</td><td><button class="btn g" data-im="open:${r.id}">فتح</button></td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">لا توجد شحنات${canEdit() ? '. ابدأ بـ«شحنة جديدة».' : '.'}</div>`}
  </div>`;
}

// ---------- ملف الشحنة ----------
const TABS = [['data', 'البيانات'], ['lines', 'الأصناف'], ['cost', 'التكلفة'], ['chk', 'الامتثال'], ['docs', 'المستندات'], ['pay', 'السداد والتخليص']];
function summaryHtml(x) {
  const c = calcShip(x), rd = readiness(x), g = invoiceGap(x), cur = x.cur || '';
  const warn = [];
  if (x.cur && x.cur !== 'SAR' && !num(x.fx)) warn.push('أدخل سعر الصرف إلى الريال لتظهر القيم بالريال');
  if (c.missDuty) warn.push(`${c.missDuty} صنفًا بلا نسبة رسوم جمركية (تُحسب صفرًا حتى تُدخل النسبة)`);
  if (g && g.bad) warn.push(`قيمة الفاتورة المقروءة ${fmt(g.read)} ${esc(cur)} تختلف عن مجموع الأصناف ${fmt(g.goods)} ${esc(cur)}`);
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
   ${[['قيمة البضاعة', money(c.goodsS)], ['الشحن والتأمين', money(c.pre)], ['قيمة CIF', money(c.cif)], ['الرسوم الجمركية', money(c.duty)], ['ضريبة القيمة المضافة', money(c.vat)], ['مصاريف أخرى', money(c.fees)], ['التكلفة الواصلة (بدون الضريبة)', money(c.landed)], ['السيولة عند التخليص', money(c.cashClear)]].map(a => `<div style="background:var(--line2);border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">${a[0]} (ر.س)</small><div class="num" style="font-weight:700">${a[1]}</div></div>`).join('')}
   ${c.hasSp ? `<div style="background:#e8f6ee;border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">الربح المتوقع (ر.س)</small><div class="num" style="font-weight:700;color:${c.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}">${money(c.profit)} · ${(c.margin * 100).toFixed(1)}%</div></div>` : ''}
   <div style="background:var(--line2);border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">جاهزية الامتثال</small><div class="num" style="font-weight:700">${rd.done} / ${rd.total} · ${rd.pct}%</div></div></div>
   ${warn.map(w => `<div class="note" style="margin:10px 0 0">${w}</div>`).join('')}`;
}
function detail() {
  const d = S.d, x = d.x, ro = !canEdit(), co = cos();
  const hdr = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px"><button class="btn g" data-im="back">رجوع للقائمة</button>${ro ? '' : `<button class="btn" data-im="save">حفظ</button>`}<button class="btn g" data-im="print">طباعة الملف</button>${!ro && !d.isNew ? `<button class="btn g" style="color:var(--bad)" data-im="void">حذف الشحنة</button>` : ''}<span id="impDirty" style="color:var(--warn);font-size:13px">${S.dirty ? 'تغييرات غير محفوظة' : ''}</span><span style="flex:1"></span>${x.stage ? stTag(x.stage) : ''}</div>`;
  const sum = `<div class="card" style="margin-bottom:12px" id="impSum">${summaryHtml(x)}</div>`;
  const tabs = `<div class="ftabs">${TABS.map(t => `<button data-im="tab:${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
  return head(x.no ? 'شحنة ' + esc(x.no) : 'شحنة جديدة', LINES[x.line] ? esc(LINES[x.line]) : 'اختر الشركة والخط ثم احفظ لتحصل على رقم الشحنة.') + hdr + (S.msg ? `<div class="note">${esc(S.msg)}</div>` : '') + sum + tabs + `<div id="impTab">${tabBody(x)}</div>`;
}
function tabBody(x) {
  const ro = !canEdit();
  if (S.tab === 'data') return `<div class="card"><h3>بيانات الشحنة</h3>${grid(
    fld('الشركة المستوردة', sv('x.co', x.co, cos().map(c => [c, N.coName(c)]), 'اختر الشركة')) + fld('خط الاستيراد', sv('x.line', x.line, Object.entries(LINES), 'اختر الخط')) + fld('المرحلة', sv('x.stage', x.stage, STG)) +
    fld('المورد أو المصنّع', iv('x.supplier', x.supplier)) + fld('بلد المنشأ', iv('x.country', x.country)) + fld('وسيلة الشحن', sv('x.mode', x.mode, Object.entries(MODES), 'اختر')) + fld('شروط التسليم (Incoterms)', iv('x.incoterm', x.incoterm, { ph: 'مثال: FOB' })) +
    fld('ميناء أو مطار الشحن', iv('x.pol', x.pol)) + fld('منفذ الدخول إلى المملكة', iv('x.pod', x.pod)) + fld('موعد الشحن المتوقع', iv('x.etd', x.etd, { type: 'date' })) + fld('موعد الوصول المتوقع', iv('x.eta', x.eta, { type: 'date' })) +
    fld('رقم بوليصة الشحن', iv('x.blNo', x.blNo)) + fld('السفينة أو الرحلة', iv('x.vessel', x.vessel))
  )}${x.line === 'cars' ? `<div style="margin-top:12px">${fld('أرقام هياكل المركبات (رقم في كل سطر)', `<textarea data-iv="x.vins" ${ro ? 'disabled' : ''} rows="5" style="${inp};direction:ltr;text-align:left">${esc(x.vins || '')}</textarea>`)}${(() => { const n = (x.vins || '').split(/\n+/).map(s => s.trim()).filter(Boolean), q = calcShip(x).qty; return n.length || q ? `<small style="color:${n.length === q ? 'var(--ok)' : 'var(--warn)'}">عدد الهياكل المدخلة ${n.length} مقابل ${q} مركبة في الأصناف</small>` : ''; })()}</div>` : ''}
  <div style="margin-top:12px">${fld('ملاحظات', `<textarea data-iv="x.notes" ${ro ? 'disabled' : ''} rows="3" style="${inp}">${esc(x.notes || '')}</textarea>`)}</div></div>`;
  if (S.tab === 'lines') {
    const care = x.line === 'care', cars = x.line === 'cars';
    return `<div class="card scroll"><h3>الأصناف${ro ? '' : `<button class="btn" data-im="addl">+ صنف</button>`}</h3>
    ${!x.cur ? `<div class="note">اختر عملة فاتورة المورد من تبويب «التكلفة» أولًا.</div>` : ''}
    ${(x.lines || []).length ? `<table class="stack"><thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة (${esc(x.cur || 'عملة المورد')})</th><th>البند الجمركي</th><th>نسبة الرسوم %</th><th>${care ? 'رقم قيد المنتج في «غد»' : cars ? 'رقم شهادة المطابقة' : 'رقم القيد أو الشهادة'}</th>${care ? '<th>تاريخ انتهاء الصلاحية</th>' : ''}<th>سعر البيع المخطط (ر.س)</th><th></th></tr></thead><tbody>${x.lines.map((l, i) => `<tr><td data-l="الصنف">${iv('l.' + i + '.n', l.n, { st: 'min-width:150px' })}</td><td data-l="الكمية">${iv('l.' + i + '.q', l.q, { num: 1, type: 'number', step: 'any' })}</td><td data-l="سعر الوحدة">${iv('l.' + i + '.up', l.up, { num: 1, type: 'number', step: 'any' })}</td><td data-l="البند الجمركي">${iv('l.' + i + '.hs', l.hs, { num: 1 })}</td><td data-l="نسبة الرسوم">${iv('l.' + i + '.duty', l.duty, { num: 1, type: 'number', step: 'any' })}</td><td data-l="رقم القيد">${iv('l.' + i + '.reg', l.reg, { num: 1 })}</td>${care ? `<td data-l="الصلاحية">${iv('l.' + i + '.ex', l.ex, { type: 'date' })}</td>` : ''}<td data-l="سعر البيع">${iv('l.' + i + '.sp', l.sp, { num: 1, type: 'number', step: 'any' })}</td><td>${ro ? '' : `<button class="btn g" data-im="dell:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table><div class="note" style="margin-top:12px">نسبة الرسوم الجمركية تُدخَل يدويًا لكل صنف بحسب التعرفة الجمركية الرسمية، ولا يفترض النظام أي نسبة.</div>` : '<div class="empty">لم تُضف أصناف بعد.</div>'}</div>`;
  }
  if (S.tab === 'cost') {
    const c = calcShip(x);
    return `<div class="card"><h3>تكاليف ما قبل الوصول</h3>${grid(
      fld('عملة فاتورة المورد', sv('x.cur', x.cur, CURS, 'اختر العملة')) + (x.cur && x.cur !== 'SAR' ? fld('سعر الصرف (ريال لكل وحدة)', iv('x.fx', x.fx, { num: 1, type: 'number', step: 'any' })) : '') +
      fld('الشحن الرئيسي (ر.س)', iv('x.freight', x.freight, { num: 1, type: 'number', step: 'any' })) + fld('التأمين (ر.س)', iv('x.insurance', x.insurance, { num: 1, type: 'number', step: 'any' })) + fld('نقل وتكاليف أخرى قبل الوصول (ر.س)', iv('x.otherPre', x.otherPre, { num: 1, type: 'number', step: 'any' })))}</div>
    <div class="card" style="margin-top:12px"><h3>الرسوم والمصاريف داخل المملكة (ر.س)${ro ? '' : `<button class="btn g" data-im="addex">+ بند آخر</button>`}</h3>${grid(FEES.map(f => fld(f[1], iv('f.' + f[0], (x.fees || {})[f[0]], { num: 1, type: 'number', step: 'any' }))).join(''))}
      ${(x.ex || []).map((e, i) => `<div style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;margin-top:10px;align-items:end">${fld('بند آخر', iv('e.' + i + '.n', e.n))}${fld('المبلغ (ر.س)', iv('e.' + i + '.a', e.a, { num: 1, type: 'number', step: 'any' }))}${ro ? '' : `<button class="btn g" data-im="delex:${i}">حذف</button>`}</div>`).join('')}</div>
    <div class="card" style="margin-top:12px"><h3>ضريبة القيمة المضافة على الاستيراد</h3>${grid(fld('النسبة %', iv('x.vatRate', x.vatRate, { num: 1, type: 'number', step: 'any' })))}<small style="color:var(--mute)">تُحتسب على قيمة CIF مضافًا إليها الرسوم الجمركية. وقيمتها الحالية ${money(c.vat)} ر.س.</small></div>
    <div class="card scroll" style="margin-top:12px"><h3>التكلفة الواصلة لكل صنف</h3>${c.rows.length ? `<table class="stack"><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمة البضاعة</th><th>CIF</th><th>الرسوم الجمركية</th><th>التكلفة الواصلة</th><th>تكلفة الوحدة</th><th>سعر البيع المخطط</th></tr></thead><tbody>${c.rows.map((r, i) => `<tr><td data-l="الصنف">${esc(x.lines[i].n || 'صنف ' + (i + 1))}</td><td data-l="الكمية" class="num">${fmt(r.q)}</td><td data-l="قيمة البضاعة" class="num">${money(r.g)}</td><td data-l="CIF" class="num">${money(r.cif)}</td><td data-l="الرسوم" class="num">${money(r.duty)}</td><td data-l="الواصلة" class="num">${money(r.land)}</td><td data-l="تكلفة الوحدة" class="num"><b>${money(r.unit)}</b></td><td data-l="سعر البيع" class="num">${r.sp ? money(r.sp) : '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">أضف الأصناف لتظهر التكلفة.</div>'}</div>
    <div class="card" style="margin-top:12px"><h3>القيد المحاسبي المقترح عند اعتماد التكلفة</h3><table class="stack"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
      <tr><td data-l="الحساب">1131 — المخزون (بالتكلفة الواصلة)</td><td data-l="مدين" class="num">${money(c.landed)}</td><td></td></tr><tr><td data-l="الحساب">1123 — ضريبة القيمة المضافة (مدخلات)</td><td data-l="مدين" class="num">${money(c.vat)}</td><td></td></tr>
      <tr><td data-l="الحساب">2101 — الموردون (قيمة البضاعة)</td><td></td><td data-l="دائن" class="num">${money(c.goodsS)}</td></tr><tr><td data-l="الحساب">1112 — البنك أو الجهة الدافعة (الشحن والتأمين والرسوم والضريبة)</td><td></td><td data-l="دائن" class="num">${money(c.landed - c.goodsS + c.vat)}</td></tr></tbody></table>
      <small style="color:var(--mute)">للإرشاد فقط، ولا يُرحَّل شيء تلقائيًا. تُعدَّل الحسابات بحسب جهة السداد الفعلية (مثل جاري الشريك).</small></div>`;
  }
  if (S.tab === 'chk') {
    const it = ALLCHK(x.line), ck = x.checks || {};
    if (!x.line) return '<div class="card empty">اختر خط الاستيراد من تبويب «البيانات» لتظهر قائمة الامتثال.</div>';
    return Object.keys(WHEN).map(w => { const L = it.filter(i => i.w === w); return L.length ? `<div class="card" style="margin-bottom:12px"><h3>${WHEN[w]}</h3>${L.map(i => { const c = ck[i.id] || {}; return `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" data-iv="c.${i.id}.done" ${c.done ? 'checked' : ''} ${ro ? 'disabled' : ''} style="width:20px;height:20px;margin-top:3px"><span style="flex:1"><b>${esc(i.t)}</b> ${tag(SRC[i.src], '')} ${i.verify ? tag('يُؤكَّد مع الجهة', 'warn') : ''}<br><small style="color:var(--mute)">${esc(i.how)}</small></span></label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 32px 0 0">${iv('c.' + i.id + '.ref', c.ref, { ph: 'رقم المرجع أو الشهادة' })}${iv('c.' + i.id + '.date', c.date, { type: 'date' })}</div></div>`; }).join('')}</div>` : ''; }).join('');
  }
  if (S.tab === 'docs') {
    const g = invoiceGap(x);
    return `<div class="card"><h3>مستندات الشحنة</h3>${ro ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:12px"><div style="min-width:200px">${fld('نوع المستند', `<select id="impDk" style="${inp}">${DOCK.map(k => `<option>${k}</option>`).join('')}</select>`)}</div><label class="btn" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : 'رفع مستند'}<input type="file" id="impUp" style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv"></label></div><small style="color:var(--mute)">تُقرأ «الفاتورة التجارية» و«الفاتورة الجمركية» تلقائيًا، ويقارن النظام قيمتها بمجموع الأصناف.</small>`}
    ${g ? `<div class="note" style="margin-top:12px;${g.bad ? '' : 'background:#e8f6ee;border-color:#bfe3cd'}">${g.bad ? `تنبيه: قيمة الفاتورة المقروءة ${fmt(g.read)} والأصناف ${fmt(g.goods)} (الفرق ${fmt(g.gap)}).` : 'قيمة الفاتورة المقروءة تطابق مجموع الأصناف.'}</div>` : ''}
    ${(x.docs || []).length ? `<table class="stack" style="margin-top:12px"><thead><tr><th>المستند</th><th>النوع</th><th>ما قُرئ منه</th><th>التاريخ</th><th></th></tr></thead><tbody>${x.docs.map((z, i) => `<tr><td data-l="المستند"><a href="${esc(z.url)}" target="_blank" rel="noopener">${esc(z.name)}</a></td><td data-l="النوع">${esc(z.kind)}</td><td data-l="ما قُرئ">${z.read ? esc((z.read.party || '') + ' — ' + fmt(num(z.read.total)) + ' ' + (z.read.currency || '')) : '—'}</td><td data-l="التاريخ" class="num">${esc(z.at ? new Date(z.at).toISOString().slice(0, 10) : '')}</td><td>${ro ? '' : `<button class="btn g" data-im="deld:${i}">إزالة</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُرفع مستندات بعد.</div>'}</div>`;
  }
  const c = calcShip(x), cl = x.clr || {};
  return `<div class="card"><h3>دفعات المورد${ro ? '' : `<button class="btn g" data-im="addp">+ دفعة</button>`}</h3>
    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:10px"><span>قيمة البضاعة: <b class="num">${fmt(c.goods)} ${esc(x.cur || '')}</b></span><span>المسدَّد: <b class="num">${fmt(c.supPaid)}</b></span><span>المتبقي: <b class="num" style="color:${c.supDue > 0.5 ? 'var(--warn)' : 'var(--ok)'}">${fmt(c.supDue)}</b></span></div>
    ${(x.pays || []).length ? `<table class="stack"><thead><tr><th>النوع</th><th>المبلغ (${esc(x.cur || 'عملة المورد')})</th><th>تاريخ الاستحقاق أو السداد</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead><tbody>${x.pays.map((p, i) => `<tr><td data-l="النوع">${sv('p.' + i + '.t', p.t, ['دفعة مقدمة', 'دفعة نهائية', 'دفعة أخرى'], 'اختر')}</td><td data-l="المبلغ">${iv('p.' + i + '.amt', p.amt, { num: 1, type: 'number', step: 'any' })}</td><td data-l="التاريخ">${iv('p.' + i + '.date', p.date, { type: 'date' })}</td><td data-l="الحالة">${sv('p.' + i + '.st', p.st, ['مجدول', 'مدفوع'], 'اختر')}</td><td data-l="ملاحظة">${iv('p.' + i + '.note', p.note)}</td><td>${ro ? '' : `<button class="btn g" data-im="delp:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُسجَّل دفعات.</div>'}</div>
  <div class="card" style="margin-top:12px"><h3>التخليص الجمركي على فسح</h3>${grid(fld('رقم الإقرار الجمركي', iv('k.decl', cl.decl, { num: 1 })) + fld('تاريخ تقديم الإقرار', iv('k.declDate', cl.declDate, { type: 'date' })) + fld('تاريخ سداد الرسوم', iv('k.paidDate', cl.paidDate, { type: 'date' })) + fld('تاريخ الإفراج', iv('k.relDate', cl.relDate, { type: 'date' })) + fld('رقم الفاتورة الجمركية', iv('k.custInv', cl.custInv, { num: 1 })))}
  ${cl.declDate && cl.relDate ? `<small style="color:var(--mute)">مدة التخليص من تقديم الإقرار إلى الإفراج: ${Math.max(diff(cl.relDate, cl.declDate), 0)} يومًا.</small>` : ''}</div>`;
}

// ---------- تأسيس المستورد ----------
function setupPage() {
  const co = N.CO.cur === 'all' ? '' : N.CO.cur;
  if (!S.recs) { load(); return head('تأسيس المستورد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  if (!co) return head('تأسيس المستورد', 'التسجيلات والتراخيص اللازمة قبل أول شحنة.') + `<div class="card empty">اختر شركة محددة من أعلى الصفحة لعرض وضعها.</div>`;
  if (!cos().includes(co)) return head('تأسيس المستورد', '') + '<div class="card empty">لا تملك صلاحية على هذه الشركة.</div>';
  const rec = (S.recs || []).find(r => r.id === 'erp_impset_' + co), cur = S.setD && S.setCo === co ? S.setD : (S.setD = JSON.parse(JSON.stringify((rec && rec.x) || { co, lines: [], items: {} })), S.setCo = co, S.setDirty = false, S.setD);
  const ro = !canEdit(), lines = cur.lines || [];
  const app = it => it[3] === 'all' || lines.includes(it[3]);
  const L = SETUP.filter(app), done = L.filter(it => ['مكتمل', 'لا ينطبق'].includes((cur.items[it[0]] || {}).st)).length;
  return head('تأسيس المستورد — ' + esc(N.coName(co)), 'التسجيلات والتراخيص التي تُنجَز مرة واحدة قبل أول شحنة، مع أرقامها وتواريخ انتهائها.') + `
  <div class="card" style="margin-bottom:12px"><h3>خطوط الاستيراد لهذه الشركة</h3><div class="chips">${Object.entries(LINES).map(([k, v]) => `<label style="display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:20px;padding:6px 14px;background:#fff"><input type="checkbox" data-iv="set.line.${k}" ${lines.includes(k) ? 'checked' : ''} ${ro ? 'disabled' : ''}> ${v}</label>`).join('')}</div></div>
  <div class="card"><h3>قائمة التأسيس <span>${tag(done + ' من ' + L.length + ' مكتمل', done === L.length && L.length ? 'ok' : 'warn')}</span></h3>
  ${L.map(it => { const v = cur.items[it[0]] || {}; return `<div style="padding:12px 0;border-bottom:1px solid var(--line2)"><b>${esc(it[1])}</b> ${tag(SRC[it[4]], '')}<br><small style="color:var(--mute)">${esc(it[2])}</small>${grid(fld('الحالة', sv('set.' + it[0] + '.st', v.st, SETST, 'اختر')) + fld('الرقم أو المرجع', iv('set.' + it[0] + '.ref', v.ref, { num: 1 })) + fld('تاريخ الانتهاء', iv('set.' + it[0] + '.exp', v.exp, { type: 'date' })) + fld('ملاحظة', iv('set.' + it[0] + '.note', v.note)))}</div>`; }).join('') || '<div class="empty">اختر خط استيراد واحدًا على الأقل.</div>'}
  ${ro ? '' : `<div style="margin-top:14px;display:flex;gap:10px;align-items:center"><button class="btn" data-im="saveset">حفظ</button><span id="impSetDirty" style="color:var(--warn);font-size:13px">${S.setDirty ? 'تغييرات غير محفوظة' : ''}</span></div>`}</div>`;
}

// ---------- الدليل ----------
const GUIDE = [
  ['١. التأسيس مرة واحدة', 'سجل تجاري يشمل الاستيراد، ثم التسجيل في ضريبة القيمة المضافة، ثم تسجيل المستورد في منصة فسح وتفعيل الحساب. وللمركبات تُسجَّل الشركة في سابر، ولمستحضرات العناية تُفتح منشأتها في نظام «غد».', [['تسجيل مستورد في فسح (زاتكا)', 'https://zatca.gov.sa/en/eServices/Pages/eServices-234.aspx'], ['رحلة الجمارك (زاتكا)', 'https://zatca.gov.sa/en/HelpCenter/CustomerJourney/Pages/customs-journey.aspx']]],
  ['٢. قبل التعاقد', 'تُراجَع التعرفة الجمركية لكل صنف لمعرفة البند والرسوم والقيود والحظر ومتطلبات التسجيل. ولا يُدفع شيء قبل التأكد أن الصنف مسموح وأن شهادات المطابقة ممكنة.', []],
  ['٣. التعاقد والدفعة المقدمة', 'تُعتمد الفاتورة الأولية أو العقد بالأصناف والأسعار وشروط التسليم، ثم تُسجَّل الدفعة المقدمة وجدول الدفعات في ملف الشحنة.', []],
  ['٤. الشهادات قبل الشحن', 'للمركبات: شهادة المطابقة عبر سابر ومطابقة كفاءة الطاقة. لمستحضرات العناية: قيد كل منتج في «غد» ثم شهادة مطابقة الشحنة. لا تُشحن البضاعة قبل اكتمال هذه الشهادات.', [['منصة سابر', 'https://saber.sa'], ['نظام غد (الغذاء والدواء)', 'https://ghad.sfda.gov.sa']]],
  ['٥. المستندات والشحن', 'فاتورة تجارية وبوليصة شحن وشهادة منشأ وقائمة تعبئة ووثيقة تأمين، وجميعها متطابقة في الأصناف والكميات والقيمة.', []],
  ['٦. الوصول والإقرار الجمركي', 'يُقدَّم الإقرار الجمركي من حساب الشركة في فسح مع المستندات والشهادات، ويتابع النظام حالة الشحنة وإشعاراتها.', [['منصة فسح', 'https://www.fasah.sa']]],
  ['٧. سداد الرسوم والإفراج', 'تُسدَّد الرسوم الجمركية وضريبة القيمة المضافة بحسب الفاتورة الجمركية، ثم يصدر الإفراج. وتُحفظ الفاتورة الجمركية لأنها مستند الضريبة المدفوعة.', []],
  ['٨. بعد الإفراج', 'النقل إلى المستودع والمعاينة، وتسجيل التكلفة الواصلة في الحسابات، ثم البيع للمعارض أو الموزعين بفواتير إلكترونية.', []]
];
function guidePage() {
  return head('دليل الاستيراد والتخليص', 'المسار الكامل من التأسيس حتى البيع، مع الجهات الرسمية المعنية في كل خطوة.') + `<div class="note">هذا الدليل مبني على صفحات الجهات الرسمية المنشورة، والبنود المعلَّمة «يُؤكَّد مع الجهة» في قوائم الامتثال تحتاج مراجعة الجهة المختصة أو مستشار جمركي قبل الاعتماد، لأن الأنظمة والاشتراطات تتغير.</div>` + GUIDE.map(g => `<div class="card" style="margin-bottom:12px"><h3>${g[0]}</h3><p style="margin:0 0 8px;line-height:1.9">${g[1]}</p>${g[2].map(l => `<a class="more" href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</div>`).join('');
}

// ---------- الحفظ ----------
const setPath = (d, p, v) => {
  const [k, a, b, c] = p.split('.'); const x = d.x;
  if (k === 'x') x[a] = v;
  else if (k === 'l') { x.lines[+a][b] = v; }
  else if (k === 'f') { (x.fees ||= {})[a] = v; }
  else if (k === 'e') { x.ex[+a][b] = v; }
  else if (k === 'p') { x.pays[+a][b] = v; }
  else if (k === 'k') { (x.clr ||= {})[a] = v; }
  else if (k === 'c') { const o = ((x.checks ||= {})[a] ||= {}); o[b] = v; if (b === 'done' && v && !o.date) o.date = N.cairoDate(); }
};
async function saveShip(quiet) {
  const d = S.d, x = d.x; if (!x.co || !x.line) { N.alertMsg('اختر الشركة وخط الاستيراد أولًا'); return false; }
  if (!cos().includes(x.co)) { N.alertMsg('لا تملك صلاحية على هذه الشركة'); return false; }
  if (!x.no) x.no = nextNo(x.co);
  const old = (S.recs || []).find(r => r.id === d.id), rec = { id: d.id, erp: 'imp_ship', erpLabel: 'شحنة استيراد', company_id: x.co, file: x.no, type: 'شحنة استيراد', dir: 'none', at: old ? old.at : Date.now(), upAt: Date.now(), by: old ? old.by : N.ME.name, upBy: N.ME.name, done: true, total: 0, result: '{}', plan: true, x: JSON.parse(JSON.stringify(x)) };
  await N.setDoc(N.doc(N.col('adm_docs'), d.id), rec);
  S.recs = [rec, ...(S.recs || []).filter(r => r.id !== d.id)]; d.isNew = false; S.dirty = false; N.audit((old ? 'تحديث' : 'إنشاء') + ' شحنة استيراد ' + x.no);
  if (!quiet) { S.msg = ''; N.alertMsg('✓ حُفظت الشحنة', true); N.render(); } return true;
}
async function saveSet() {
  const co = S.setCo, cur = S.setD; if (!co || !cur) return; const old = (S.recs || []).find(r => r.id === 'erp_impset_' + co);
  const rec = { id: 'erp_impset_' + co, erp: 'imp_set', erpLabel: 'تأسيس المستورد', company_id: co, file: 'تأسيس المستورد', type: 'تأسيس المستورد', dir: 'none', at: old ? old.at : Date.now(), by: N.ME.name, done: true, total: 0, result: '{}', plan: true, x: { ...cur, co } };
  await N.setDoc(N.doc(N.col('adm_docs'), rec.id), rec); S.recs = [rec, ...(S.recs || []).filter(r => r.id !== rec.id)]; S.setDirty = false; N.audit('تحديث تأسيس المستورد: ' + N.coName(co)); N.alertMsg('✓ حُفظ', true); N.render();
}
async function upload(file) {
  const x = S.d.x, kind = ($('impDk') || {}).value || 'أخرى';
  if (file.size > 15 * 1024 * 1024) { N.alertMsg('الحد الأقصى لحجم الملف 15 ميجابايت'); return; }
  if (!x.no) { const ok = await saveShip(true); if (!ok) return; }
  S.busy = 'جارٍ الرفع…'; N.render();
  try {
    const path = 'imp/' + S.d.id + '/' + Date.now() + '_' + file.name.replace(/[^\w.\-\u0600-\u06FF]/g, '_'), ref = storageRef(getStorage(N.app), path);
    await new Promise((ok, no) => { const t = uploadBytesResumable(ref, file, { contentType: file.type || 'application/octet-stream' }); t.on('state_changed', null, no, ok); });
    const entry = { name: file.name, kind, url: await getDownloadURL(ref), path, at: Date.now(), by: N.ME.name };
    if (READ_KINDS.includes(kind) && N.aiRead) { S.busy = 'جارٍ قراءة المستند…'; N.render(); try { const r = await N.aiRead(file, 'استخرج المورد والتاريخ والعملة وإجمالي الفاتورة'); entry.read = { party: r.party || '', date: r.date || '', currency: r.currency || '', total: num(r.total), summary: r.summary || '' }; } catch (e) { S.msg = 'رُفع الملف لكن تعذّرت قراءته: ' + (e && e.message || ''); } }
    x.docs = [...(x.docs || []), entry]; await saveShip(true); N.audit('رفع مستند «' + kind + '» لشحنة ' + x.no);
  } catch (e) { N.alertMsg('تعذّر رفع الملف: ' + (e && (e.code || e.message) || '')); }
  S.busy = ''; N.render();
}
const gateStage = x => { const rd = readiness(x), i = STG.indexOf(x.stage); if (i >= STG.indexOf('جاهزة للشحن') && rd.preMiss.length) return rd.preMiss; return []; };

// ---------- التهيئة ----------
export function init(NG) {
  N = NG; ({ esc, $, inp, fmt, sar } = N);
  const P = N.PAGES; let i = P.findIndex(p => p[0] === 'f_imp'); if (i < 0) i = P.length - 1;
  P.splice(i + 1, 0, ['imp', 'الاستيراد والتخليص', 'card'], ['imp_set', 'تأسيس المستورد', 'perms'], ['imp_guide', 'دليل الإجراءات', 'spark']);
  N.V.imp = () => { if (!S.recs) { load(); return head('الاستيراد والتخليص الجمركي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; } return S.sel && S.d ? detail() : dash(); };
  N.V.imp_set = setupPage; N.V.imp_guide = guidePage;
  const upd = () => { const e = $('impSum'); if (e && S.d) e.innerHTML = summaryHtml(S.d.x); const dl = $('impDirty'); if (dl) dl.textContent = S.dirty ? 'تغييرات غير محفوظة' : ''; const sd = $('impSetDirty'); if (sd) sd.textContent = S.setDirty ? 'تغييرات غير محفوظة' : ''; };
  const onEdit = ev => {
    const el = ev.target.closest('[data-iv]'); if (!el || !canEdit()) return; if (el.tagName === 'SELECT' && ev.type === 'input') return; const p = el.dataset.iv, v = el.type === 'checkbox' ? el.checked : el.value;
    if (p.startsWith('set.')) { const [, a, b] = p.split('.'), cur = S.setD; if (!cur) return; if (a === 'line') { cur.lines = cur.lines || []; const on = !!v; cur.lines = on ? [...new Set([...cur.lines, b])] : cur.lines.filter(z => z !== b); S.setDirty = true; N.render(); return; } (cur.items[a] ||= {})[b] = v; S.setDirty = true; upd(); return; }
    if (!S.d) return;
    if (p === 'x.stage' && ev.type === 'change') { const old = S.d.x.stage; S.d.x.stage = v; const miss = gateStage(S.d.x); if (miss.length && !confirm('لم تكتمل بنود ما قبل الشحن التالية:\n- ' + miss.map(m => m.t).join('\n- ') + '\n\nهل تريد نقل الشحنة رغم ذلك؟')) { S.d.x.stage = old; el.value = old; return; } S.dirty = true; N.render(); return; }
    setPath(S.d, p, v); S.dirty = true;
    if (['x.line', 'x.cur', 'x.co'].includes(p) && ev.type === 'change') { N.render(); return; }
    upd();
  };
  document.addEventListener('input', onEdit); document.addEventListener('change', ev => { if (ev.target.id === 'impUp' && ev.target.files[0]) { upload(ev.target.files[0]); ev.target.value = ''; return; } onEdit(ev); });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-im]'); if (!b) return; const [a, ...r] = b.dataset.im.split(':'), arg = r.join(':');
    try {
      if (a === 'fl') { S.fl = arg; N.render(); return; } if (a === 'fs') { S.fs = arg; N.render(); return; }
      if (a === 'new') { S.d = newShip(); S.sel = S.d.id; S.tab = 'data'; S.dirty = false; S.msg = ''; N.render(); return; }
      if (a === 'open') { const rec = (S.recs || []).find(z => z.id === arg); if (!rec) return; S.d = { id: rec.id, x: JSON.parse(JSON.stringify(rec.x)), isNew: false }; S.sel = rec.id; S.tab = 'data'; S.dirty = false; S.msg = ''; if (location.hash.slice(1) !== 'imp') location.hash = 'imp'; N.render(); return; }
      if (a === 'back') { if (S.dirty && !confirm('توجد تغييرات غير محفوظة. هل تريد الخروج دون حفظ؟')) return; S.sel = null; S.d = null; S.dirty = false; N.render(); return; }
      if (a === 'tab') { S.tab = arg; N.render(); return; }
      if (a === 'save') { await saveShip(); return; }
      if (a === 'saveset') { await saveSet(); return; }
      if (a === 'print') { window.print(); return; }
      if (a === 'void') { if (!confirm('سيُحذف ملف الشحنة من القوائم. المتابعة؟')) return; const rec = (S.recs || []).find(z => z.id === S.d.id); if (rec) { const up = { ...rec, void: true }; await N.setDoc(N.doc(N.col('adm_docs'), rec.id), up); Object.assign(rec, up); N.audit('حذف شحنة استيراد ' + (S.d.x.no || '')); } S.sel = null; S.d = null; N.render(); return; }
      if (!S.d || !canEdit()) return; const x = S.d.x;
      if (a === 'addl') x.lines.push({ n: '', q: '', up: '', hs: '', duty: '', reg: '', ex: '', sp: '' });
      else if (a === 'dell') x.lines.splice(+arg, 1);
      else if (a === 'addex') (x.ex ||= []).push({ n: '', a: '' });
      else if (a === 'delex') x.ex.splice(+arg, 1);
      else if (a === 'addp') (x.pays ||= []).push({ t: '', amt: '', date: '', st: '', note: '' });
      else if (a === 'delp') x.pays.splice(+arg, 1);
      else if (a === 'deld') { if (!confirm('إزالة المستند من ملف الشحنة؟')) return; x.docs.splice(+arg, 1); }
      else return;
      S.dirty = true; N.render();
    } catch (e) { N.alertMsg('تعذّر تنفيذ العملية: ' + (e && (e.code || e.message) || '')); }
  });
}
