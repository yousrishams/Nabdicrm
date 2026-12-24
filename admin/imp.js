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
const READ_KINDS = DOCK.filter(k => k !== 'أخرى');
const SRC = { zatca: 'هيئة الزكاة والضريبة والجمارك', sfda: 'الهيئة العامة للغذاء والدواء', saso: 'الهيئة السعودية للمواصفات والمقاييس', int: 'ضبط داخلي' };
const WHEN = { order: 'عند التعاقد', pre: 'قبل الشحن', arr: 'الوصول والتخليص', post: 'بعد الإفراج' };

// بند: [المعرّف، العنوان، الإجراء المطلوب، الجهة، التوقيت، يحتاج تأكيدًا؟]
export const CHK = {
  common: [
    ['c_prf', 'فاتورة أولية أو عقد توريد موقّع', 'الأصناف والكميات والأسعار وشروط الدفع والتسليم (Incoterms) واضحة ومعتمدة من الطرفين.', 'int', 'order', 0],
    ['c_hs', 'تحديد الرمز الجمركي ونسبة الرسوم لكل صنف', 'يُحدَّد الرمز الجمركي المكوَّن من 12 رقمًا في التعرفة المتكاملة ويُراجَع ما يتصل به من قيود وحظر وشهادات، ثم يُدخل الرمز والنسبة في تبويب الأصناف.', 'zatca', 'order', 0],
    ['c_vatmode', 'تحديد طريقة سداد ضريبة الاستيراد', 'تُدفع الضريبة عند الحدود، أو يُبلَّغ عنها في الإقرار الضريبي إن كانت الهيئة قد وافقت للشركة على ذلك. تُسجَّل الطريقة في تبويب «التكلفة».', 'zatca', 'order', 0],
    ['c_ci', 'الفاتورة التجارية', 'مطلوبة للتخليص، وتطابق العقد في الأصناف والكميات والقيمة والعملة.', 'zatca', 'pre', 0],
    ['c_att', 'تصديق الفاتورة التجارية', 'اشتُرط في بعض المصادر التجارية تصديق الفواتير التي تتجاوز 10,000 ريال من الغرفة التجارية أو السفارة، ولم أجد ذلك في مصدر رسمي.', 'zatca', 'pre', 1],
    ['c_bl', 'بوليصة الشحن (BL أو AWB)', 'تطابق بيانات المستورد والمُصدِّر والبضاعة في الفاتورة.', 'zatca', 'pre', 0],
    ['c_coo', 'شهادة المنشأ', 'مطلوبة للتخليص وتحديد المعاملة الجمركية.', 'zatca', 'pre', 0],
    ['c_pl', 'قائمة التعبئة', 'عدد الطرود والأوزان والأحجام تطابق الفاتورة وبوليصة الشحن.', 'int', 'pre', 1],
    ['c_ins', 'وثيقة التأمين على الشحنة', 'تغطي القيمة الكاملة وفق شروط التسليم المتفق عليها.', 'int', 'pre', 0],
    ['c_chain', 'سلسلة الفواتير وإثباتات الدفع جاهزة', 'فواتير المصنّع حتى المستورد وعقود البيع وإثباتات الدفع (حوالات أو اعتماد مستندي) محفوظة وتُستخرج بسرعة إن طلبتها الهيئة.', 'zatca', 'pre', 0],
    ['c_acd', 'بيان الحمولة المسبق من الناقل', 'في الشحن البحري يقدّم الناقل أو وكيله بيان الحمولة قبل الوصول (ذُكر أنه إلزامي منذ 29 أكتوبر 2025)، فاطلب من شركة الشحن تأكيد تقديمه.', 'zatca', 'pre', 1],
    ['c_decl', 'تقديم الإقرار الجمركي في فسح', 'يُقدَّم عبر حساب المستورد (أو مخلص مفوَّض) مع المستندات قبل وصول الشحنة؛ توصي الهيئة بـ72 ساعة قبل الوصول، وتعليماتها المنشورة تشترط 48 ساعة على الأقل.', 'zatca', 'arr', 0],
    ['c_duty', 'سداد الرسوم الجمركية وضريبة القيمة المضافة', 'تُسدَّد عبر سداد قبل الإفراج، أو بالتأجيل المعتمد (30 يومًا بضمان بنكي أو بعد تقديم البيان). تُسجَّل الطريقة وتاريخ الاستحقاق في تبويب «السداد والتخليص».', 'zatca', 'arr', 1],
    ['c_rel', 'الإفراج الجمركي واستلام الفاتورة الجمركية', 'تُحفظ الفاتورة الجمركية لأنها مستند الضريبة المدفوعة على الاستيراد.', 'zatca', 'arr', 0],
    ['c_book', 'تسجيل التكلفة الواصلة في الحسابات', 'تُقيَّد البضاعة بتكلفتها الواصلة ومعها ضريبة المدخلات القابلة للخصم.', 'int', 'post', 0]
  ],
  cars: [
    ['v_ban', 'التحقق من عدم حظر الطراز أو الفئة', 'تأكد أن الطراز غير ممنوع الدخول وفق قيود وحظر التعرفة الجمركية.', 'zatca', 'order', 0],
    ['v_act', 'نشاط السجل التجاري يشمل تجارة المركبات', 'ضوابط الهيئة المنشورة موجّهة للأفراد، فيُؤكَّد مع الجهة نطاق الترخيص اللازم لاستيراد المركبات بقصد البيع.', 'zatca', 'order', 1],
    ['v_age', 'عمر الطراز ضمن الحد المسموح', 'تنص ضوابط الهيئة على ألا يتجاوز موديل المركبات الخفيفة 5 سنوات؛ ويُؤكَّد انطباقها على الاستيراد التجاري.', 'zatca', 'order', 1],
    ['v_spec', 'اتجاه القيادة والمواصفات الفنية', 'التأكد من توافق المركبة مع مواصفات السوق السعودي واتجاه القيادة المطلوب.', 'saso', 'order', 1],
    ['v_coc', 'شهادة مطابقة المنتج (PCoC) للطراز', 'تُطلب عبر منصة سابر وتؤكد مطابقة الطراز للمواصفات السعودية والخليجية.', 'saso', 'pre', 0],
    ['v_scoc', 'شهادة مطابقة الشحنة (SCoC)', 'تُطلب عبر سابر لكل شحنة وقبل تقديم الإقرار الجمركي (إلزامية منذ أكتوبر 2025 بحسب ما ورد في المصادر).', 'saso', 'pre', 0],
    ['v_eff', 'شهادة كفاءة الطاقة والاقتصاد في الوقود', 'تحقق من مطابقة الطراز لمتطلب كفاءة الطاقة وإصدار إشعار الاستعلام من موقع الهيئة السعودية للمواصفات والمقاييس.', 'zatca', 'pre', 0],
    ['v_vin', 'مطابقة أرقام الهياكل للمستندات', 'كل رقم هيكل في بوليصة الشحن والفاتورة وشهادات المطابقة، وسنة الصنع مطابقة للعقد، ولا كشط أو تعديل في الأرقام.', 'int', 'pre', 0],
    ['v_hand', 'تسليم المركبات للمعارض بمستنداتها', 'يُسلَّم لكل معرض فاتورة البيع والمستندات الجمركية اللازمة للتسجيل المروري والفحص.', 'int', 'post', 1]
  ],
  care: [
    ['k_est', 'ترخيص منشأة المستورد والمستودع', 'ترخيص المنشأة ومستودع التخزين لدى الغذاء والدواء قبل استقبال أي شحنة.', 'sfda', 'order', 1],
    ['k_list', 'تسجيل كل منتج في نظام «غد»', 'يُسجَّل المنتج وتُستوفى تراخيصه في «غد»؛ ويُدخل رقم القيد في تبويب الأصناف.', 'sfda', 'order', 0],
    ['k_perm', 'إذن الاستيراد للمنتج غير المسجَّل', 'تلاحظ الهيئة مخالفة شائعة هي عدم طلب إذن الاستيراد قبل وصول المنتج غير المسجَّل، فيُطلب الإذن قبل الوصول.', 'sfda', 'order', 1],
    ['k_brand', 'تفويض المصنّع أو العلامة التجارية', 'خطاب تفويض يخوّل الشركة استيراد وتوزيع المنتجات داخل المملكة.', 'int', 'order', 1],
    ['k_ing', 'خلو المنتجات من المكونات الممنوعة', 'مراجعة المكونات وفق قوائم المحظور والمقيَّد، ومنها مشتقات شحم الخنزير الممنوعة.', 'sfda', 'order', 0],
    ['k_lab', 'بطاقة المنتج والعبوة', 'اسم المنتج بالعربية أو بالعربية والإنجليزية، واسم وعنوان الجهة المصنّعة أو المستوردة، والمكونات، ورقم التشغيلة وتاريخ الإنتاج والانتهاء، وأن تطابق العبوة بيانات التسجيل.', 'sfda', 'pre', 1],
    ['k_test', 'تقارير التحاليل من مختبر معتمد', 'تقارير مختبر معتمد (ISO/IEC 17025) عند طلبها لإصدار شهادة المطابقة.', 'sfda', 'pre', 1],
    ['k_coc', 'شهادة مطابقة الإرسالية من الغذاء والدواء', 'تُطلب لكل إرسالية عبر نظام الفسح الإلكتروني للهيئة (فسح منتجات التجميل) من جهة تقييم مطابقة معتمدة، وتُرفق بالإقرار الجمركي؛ وبدونها تُرفض الإرسالية.', 'sfda', 'pre', 0],
    ['k_exp', 'مراجعة مدة الصلاحية المتبقية', 'تُراجَع مدة الصلاحية المتبقية لكل تشغيلة عند الاستلام وفق اشتراطات الجهة.', 'sfda', 'arr', 1],
    ['k_store', 'التخزين في ظروف مناسبة', 'تخزين المنتجات في المستودع المرخّص بحسب شروط الحفظ (حرارة ورطوبة).', 'sfda', 'post', 1]
  ]
};
// لماذا يهم هذا البند؟ — شرح موجز لغير المتخصص
export const WHY = {
  c_hs: 'الرمز الجمركي يحدد نسبة الرسم والشهادات المطلوبة، والخطأ فيه مخالفة جمركية. وعند الشك يمكن طلب قرار جمركي مسبق من الهيئة قبل الشحن.',
  c_vatmode: 'الأصل أن تُدفع ضريبة الاستيراد عند الحدود نقدًا. والإبلاغ عنها في الإقرار الضريبي يحسّن السيولة لكنه يحتاج موافقة الهيئة.',
  c_ci: 'القيمة الجمركية تُبنى عليها كل الرسوم، وأي فرق بينها وبين العقد قد يعرّضك للمساءلة.',
  c_chain: 'قد تطلب الهيئة سلسلة الفواتير من المصنّع إلى المستورد وإثباتات الدفع للتأكد من القيمة المصرَّح بها.',
  c_decl: 'تقديم الإقرار مبكرًا يسرّع الفسح ويخفض التكاليف، ويكشف أي نقص في المستندات قبل وصول الشحنة.',
  c_duty: 'لا يصدر الإفراج قبل السداد أو التأجيل المعتمد، والتأخر يعني غرامات تخزين وأرضيات.',
  c_rel: 'الفاتورة الجمركية هي مستندك لخصم ضريبة المدخلات من الضريبة المستحقة عليك.',
  v_scoc: 'بدون شهادة الشحنة لا يمكن تقديم الإقرار الجمركي للمركبات.',
  v_act: 'قد يُرفض الاستيراد إن لم يشمل النشاط التجاري تجارة المركبات أو لم تتوفر الصفة النظامية المطلوبة.',
  k_coc: 'بدون شهادة مطابقة الإرسالية تُرفض الشحنة عند الجمارك.',
  k_list: 'منتج غير مسجَّل قد تُرفض شحنته أو تتأخر لحين استيفاء الإذن.'
};
const ALLCHK = (line) => [...CHK.common, ...(CHK[line] || [])].map(a => ({ id: a[0], t: a[1], how: a[2], src: a[3], w: a[4], verify: !!a[5] }));

// بنود تأسيس المستورد (مرة واحدة لكل شركة)
export const SETUP = [
  ['s_cr', 'سجل تجاري ساري يشمل نشاط الاستيراد', 'يلزم لتسجيل المستورد في فسح.', 'all', 'zatca'],
  ['s_vat', 'التسجيل في ضريبة القيمة المضافة والفوترة الإلكترونية', 'لخصم ضريبة المدخلات وإصدار فواتير البيع للمعارض والموزعين.', 'all', 'zatca'],
  ['s_fasah', 'تسجيل المستورد في منصة فسح', 'ببيانات السجل التجاري والهوية، ثم تفعيل الحساب.', 'all', 'zatca'],
  ['s_pay', 'وسيلة سداد الرسوم الجمركية', 'تحديد البنك وطريقة السداد المعتمدة لدفع الرسوم قبل الإفراج.', 'all', 'zatca'],
  ['s_agent', 'تفويض مخلّص جمركي (اختياري)', 'لا يلزم عند التخليص بنفسك على فسح، ويُسجَّل هنا إن لجأت إليه لاحقًا.', 'all', 'zatca'],
  ['s_defer', 'ترتيب تأجيل الرسوم الجمركية (اختياري)', 'خدمة التأجيل لدى الهيئة: 30 يومًا بضمان بنكي أو بعد تقديم البيان. سجّل هنا الضمان البنكي وتاريخ انتهائه إن وُجد.', 'all', 'zatca'],
  ['s_vatret', 'موافقة الهيئة على الإبلاغ عن ضريبة الاستيراد في الإقرار الضريبي (اختياري)', 'تتيح للمستورد المعتمد عدم دفع الضريبة عند الحدود. سجّل هنا حالة الطلب.', 'all', 'zatca'],
  ['s_aeo', 'برنامج المتعامل الاقتصادي المعتمد AEO (اختياري)', 'برنامج متدرّج يمنح المستورد الملتزم تسهيلات جمركية. سجّل حالة الانضمام والفئة.', 'all', 'zatca'],
  ['s_saber', 'تسجيل المستورد في منصة سابر', 'لطلب شهادات المطابقة للمنتجات الخاضعة للوائح الفنية، ومنها المركبات.', 'cars', 'saso'],
  ['s_ghad', 'حساب المنشأة في نظام «غد» للغذاء والدواء', 'لقيد المنتجات وطلب شهادات مطابقة الشحنات.', 'care', 'sfda'],
  ['s_wh', 'مستودع التخزين المرخّص', 'ترخيص المستودع المستخدم لتخزين المستحضرات.', 'care', 'sfda'],
  ['s_brand', 'تفويضات العلامات التجارية والمصانع', 'خطابات التفويض لكل علامة تُستورد منتجاتها.', 'care', 'int']
];
export const PAYMODES = ['سداد عند الإفراج', 'تأجيل 30 يومًا بضمان بنكي', 'تأجيل 30 يومًا بعد تقديم البيان'];
export const VATMODES = [['border', 'تُسدَّد عند الحدود مع الرسوم'], ['return', 'يُبلَّغ عنها في الإقرار الضريبي (بموافقة الهيئة)']];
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
  return { rate, goods, goodsS, pre, cif, duty, missDuty, fees, vatRate, vat, landed, cashClear: duty + (x.vatMode === 'return' ? 0 : vat) + fees, vatDeferred: x.vatMode === 'return', rows, rev, hasSp: rows.some(r => r.sp > 0), profit, margin: rev ? profit / rev : 0, supPaid, supDue: goods - supPaid, qty: rows.reduce((a, r) => a + r.q, 0) };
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
    if (x.wh && STG.indexOf(x.stage) >= STG.indexOf('في المستودع')) stock(x).forEach(q => { if (q.bal > 0 && q.ex && q.ex <= today) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: رصيد «${q.n}» (${q.bal}) منتهي الصلاحية بتاريخ ${q.ex}` }); });
    crossCheck(x).filter(i => i.cls !== 'info').forEach(i => out.push({ cls: i.cls, id: r.id, m: `الشحنة ${name}: ${i.m}` }));
    const cl = x.clr || {}, dlEta = x.eta ? diff(x.eta, today) : null;
    if (si >= STG.indexOf('جاهزة للشحن') && si < STG.indexOf('قُدّم الإقرار الجمركي') && !cl.decl && dlEta !== null && dlEta <= 3 && dlEta >= 0) out.push({ cls: dlEta <= 2 ? 'bad' : 'warn', id: r.id, m: `الشحنة ${name} تصل بعد ${dlEta} يومًا ولم يُقدَّم إقرارها الجمركي (توصي الهيئة بتقديمه قبل الوصول بـ72 ساعة)` });
    if (si >= STG.indexOf('وصلت إلى المنفذ') && si < STG.indexOf('قُدّم الإقرار الجمركي') && !cl.decl) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name} وصلت إلى المنفذ ولم يُقدَّم إقرارها الجمركي` });
    if (si >= STG.indexOf('وصلت إلى المنفذ') && si < STG.indexOf('أُفرج عنها') && cl.arrDate && cl.arrDate <= today) { const d = diff(today, cl.arrDate); if (d >= 1) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name} وصلت منذ ${d} يومًا ولم يصدر الإفراج بعد (تتراكم رسوم التخزين)` }); }
    if (cl.dueDate && !cl.paidDate) { const d = diff(cl.dueDate, today); if (d < 0) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: استحقت الرسوم المؤجلة في ${cl.dueDate} ولم تُسدَّد` }); else if (d <= 7) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name}: تستحق الرسوم المؤجلة خلال ${d} يومًا` }); }
    if (si >= STG.indexOf('أُفرج عنها') && !cl.custInv && !(x.docs || []).some(z => z.kind === 'فاتورة جمركية')) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name} أُفرج عنها ولم تُرفع فاتورتها الجمركية (مستند خصم ضريبة المدخلات)` });
    if (si >= STG.indexOf('جاهزة للشحن') && !x.vatMode) out.push({ cls: 'warn', id: r.id, m: `الشحنة ${name}: لم تُحدَّد طريقة سداد ضريبة الاستيراد` });
    { const cert = x.line === 'cars' ? 'v_scoc' : x.line === 'care' ? 'k_coc' : ''; if (cert && si >= STG.indexOf('قُدّم الإقرار الجمركي') && !((x.checks || {})[cert] || {}).done) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: قُدّم الإقرار قبل تأكيد اكتمال شهادة مطابقة الشحنة` }); }
    (x.pays || []).forEach(p => { if (p.st !== 'مدفوع' && p.date && p.date < today) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: دفعة «${p.t}» استحقت في ${p.date} ولم تُسدَّد` }); });
    if (x.line === 'care') (x.lines || []).forEach(l => { if (l.ex && x.eta && l.ex <= x.eta) out.push({ cls: 'bad', id: r.id, m: `الشحنة ${name}: صلاحية «${l.n || 'صنف'}» تنتهي قبل أو مع موعد الوصول` }); });
  });
  recs.filter(r => r.erp === 'imp_set' && !r.void).forEach(r => Object.entries(r.x.items || {}).forEach(([k, v]) => { const it = SETUP.find(s => s[0] === k); if (it && v.exp && v.st !== 'لا ينطبق') { const d = diff(v.exp, today); if (d < 0) out.push({ cls: 'bad', set: 1, co: r.company_id, m: `انتهى «${it[1]}» في ${v.exp}` }); else if (d <= 60) out.push({ cls: 'warn', set: 1, co: r.company_id, m: `«${it[1]}» ينتهي خلال ${d} يومًا` }); } }));
  return out;
}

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
  const rd = readiness(x); if (rd.preMiss.length) L.push({ cls: 'warn', m: `بنود ما قبل الشحن غير المكتملة: ${rd.preMiss.length} (أولها: ${rd.preMiss[0].t})` });
  rd.preMiss.filter(i => i.verify).slice(0, 3).forEach(i => L.push({ cls: 'info', m: `«${i.t}» يحتاج تأكيدًا من جهة رسمية قبل الاعتماد` }));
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
  const c = calcShip(x), rd = readiness(x), ck = x.checks || {}, items = ALLCHK(x.line);
  return {
    الشحنة: x.no || '', الخط: LINES[x.line] || '', المرحلة: x.stage, المورد: x.supplier || '', بلد_المنشأ: x.country || '', وسيلة_الشحن: MODES[x.mode] || '', الوصول_المتوقع: x.eta || '', تاريخ_اليوم: today,
    الأصناف: (x.lines || []).map(l => ({ الاسم: l.n, الكمية: l.q, سعر_الوحدة: l.up, الرمز_الجمركي: l.hs, نسبة_الرسم: l.duty })),
    التكلفة: { العملة: x.cur, قيمة_البضاعة_ر_س: Math.round(c.goodsS), CIF: Math.round(c.cif), الرسوم: Math.round(c.duty), الضريبة: Math.round(c.vat), التكلفة_الواصلة: Math.round(c.landed), طريقة_سداد_الضريبة: x.vatMode === 'return' ? 'في الإقرار الضريبي' : x.vatMode === 'border' ? 'عند الحدود' : 'غير محددة' },
    التخليص: x.clr || {},
    الامتثال_المكتمل: items.filter(i => (ck[i.id] || {}).done).map(i => i.t),
    الامتثال_الناقص: items.filter(i => !(ck[i.id] || {}).done).map(i => ({ البند: i.t, الوقت: WHEN[i.w], يحتاج_تأكيدًا: i.verify })),
    المستندات: (x.docs || []).map(z => ({ النوع: z.kind, معتمد: !!(z.cf && z.cf.confirmed), مقروء: !!z.rd })),
    تنبيهات_النظام: guard(x, today).map(g => g.m), الجاهزية: rd.pct + '%'
  };
}

// ---------- الإنشاء التلقائي من المستندات ----------
export function detectKind(t, name) {
  const s = String(t || '') + ' ' + String(name || '');
  if (/customs\s*invoice|فاتورة جمركية/i.test(s)) return 'فاتورة جمركية';
  if (/customs\s*declaration|إقرار/i.test(s)) return 'إقرار جمركي';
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
  if (bl && !has(x.mode)) { const t = String(bl.rd.detected_type || ''); const m = /air/i.test(t) ? 'air' : /lading|sea|ocean/i.test(t) ? 'sea' : ''; if (m) { x.mode = m; filled.push('وسيلة الشحن'); } }
  if (inv && !(x.lines || []).length && (inv.rd.items || []).length) {
    x.lines = inv.rd.items.filter(i => i && (i.desc || i.qty)).map(i => ({ n: i.desc || '', q: i.qty == null ? '' : i.qty, up: i.unit_price == null ? '' : i.unit_price, hs: i.hs || '', duty: '', reg: '', ex: '', sp: '' }));
    if (x.lines.length) filled.push('الأصناف (' + x.lines.length + ')');
  }
  return filled;
}
async function autoIngest(files) {
  const x = S.d.x; if (!x.co || !x.line) { N.alertMsg('اختر الشركة المستوردة وخط الاستيراد أولًا ثم ارفع المستندات'); return; }
  for (const f of files) await upload(f, true);
  const filled = autofill(S.d.x); await saveShip(true);
  S.msg = filled.length ? 'ملأ النظام من المستندات: ' + filled.join('، ') + '. راجع البيانات وأكمل الناقص (نسب الرسوم وسعر الصرف لا يُفترضان).' + (S.moved ? ' ' + S.moved : '') : (S.msg || 'رُفعت المستندات، ولم يُملأ شيء تلقائيًا؛ راجع «المستندات».');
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
  const pays = (x.pays || []).filter(p => p.st === 'مدفوع' && num(p.amt) > 0);
  const supplier = { due: c.goodsS, paid: pays.reduce((a, p) => a + num(p.amt) * rate, 0) };
  const clr = [];
  if (c.pre) clr.push({ t: 'شحن وتأمين وأخرى قبل الوصول', a: c.pre });
  if (c.duty) clr.push({ t: 'الرسوم الجمركية', a: c.duty });
  FEES.forEach(f => { const a = num((x.fees || {})[f[0]]); if (a) clr.push({ t: f[1], a }); });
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
// متطلبات الدخول إلى مرحلة بعينها
export function stageReq(x, to, today) {
  const cl = x.clr || {}, ck = x.checks || {}, w = x.wh || {}, past = d => has(d) && d <= today;
  const chk = k => ALLCHK(x.line).filter(i => k.includes(i.w)).map(i => ({ t: i.t, ok: !!(ck[i.id] && ck[i.id].done), go: 'chk' }));
  const appr = { t: 'اعتماد المدير لمستندات الشحنة', ok: apprState(x) === 'approved', go: 'appr' };
  if (to === 1) return [{ t: 'دفعة مقدمة مسجلة بحالة «مدفوع»', ok: (x.pays || []).some(p => p.t === 'دفعة مقدمة' && p.st === 'مدفوع'), go: 'pay' }];
  if (to === 2) return chk(['order']);
  if (to === 3) return [{ t: 'أصناف الشحنة مسجلة', ok: (x.lines || []).length > 0, go: 'lines' }, appr, ...chk(['order', 'pre'])];
  if (to === 4) return [appr, { t: 'تاريخ الشحن الفعلي', ok: past(cl.shipDate), go: 'pay' }];
  if (to === 5) return [appr, { t: 'تاريخ الوصول الفعلي إلى المنفذ', ok: past(cl.arrDate), go: 'pay' }];
  if (to === 6) return [appr, { t: 'رقم الإقرار الجمركي', ok: has(cl.decl), go: 'pay' }, { t: 'تاريخ تقديم الإقرار', ok: past(cl.declDate), go: 'pay' }];
  if (to === 7) return [appr, { t: 'تاريخ سداد الرسوم', ok: past(cl.paidDate), go: 'pay' }];
  if (to === 8) return [appr, { t: 'سداد الرسوم أو تأجيلها المعتمد', ok: past(cl.paidDate) || deferred(x), go: 'pay' }, { t: 'تاريخ الإفراج', ok: past(cl.relDate), go: 'pay' }];
  if (to === WH_I) return [appr, ...chk(['arr']), { t: 'تاريخ الاستلام في المستودع', ok: past(w.date), go: 'wh' }, { t: 'الكمية المستلمة لكل صنف', ok: (x.lines || []).length > 0 && x.lines.every((l, i) => has((w.rec || {})[i])), go: 'wh' }];
  return [];
}
// المراحل التي تمر بها الشحنة من مرحلتها الحالية حتى مرحلة مطلوبة. الدفعة المقدمة والسداد المؤجل لا يوقفان المسار.
const pathTo = (x, si, to) => { const L = []; for (let i = si + 1; i <= Math.min(to, WH_I); i++) if (i === to || !(i === 1 || (i === 7 && deferred(x)))) L.push(i); return L; };
export const nextStage = x => { const si = I_(x.stage); if (si < 0 || si >= WH_I) return -1; return pathTo(x, si, WH_I)[0]; };
export function stageGapsTo(x, to, today) { const seen = new Set(); return pathTo(x, I_(x.stage), to).flatMap(i => stageReq(x, i, today)).filter(r => !r.ok && !seen.has(r.t) && seen.add(r.t)); }
// ينقل الشحنة إلى الأمام ما دامت متطلبات المرحلة التالية مكتملة. لا يتخطى ناقصًا ولا يعود إلى الخلف.
export function advance(x, today) {
  const moved = []; if (x.noAuto) return moved;
  for (let g = 0; g < STG.length; g++) {
    const si = I_(x.stage), full = t => stageReq(x, t, today).every(r => r.ok); let to = nextStage(x); if (to < 0) break;
    if (si === 0 && full(1)) to = 1; else if (!full(to)) break;
    moved.push([x.stage, STG[to]]); x.stage = STG[to];
  }
  return moved;
}
// دمج ثلاثي: ما غيّرته أنت وما غيّره غيرك منذ فتحت الملف يبقيان معًا، فلا يمحو حفظٌ قديم اعتمادًا أو مستندًا جديدًا.
const FLD_AR = { stage: 'المرحلة', lines: 'الأصناف', pays: 'دفعات المورد', ex: 'المصاريف الأخرى', docs: 'المستندات', clr: 'التخليص', fees: 'الرسوم', checks: 'الامتثال', wh: 'المخزن', notes: 'الملاحظات', supplier: 'المورد' };
export function mergeShip(base, mine, theirs) {
  const clash = new Set(), obj = v => v && typeof v === 'object' && !Array.isArray(v), eq = (a, b) => stable(a) === stable(b);
  const go = (b, m, t, top) => {
    const out = {}; new Set([...Object.keys(m), ...Object.keys(t)]).forEach(k => {
      const B = b[k], M = m[k], T = t[k], root = top || k; let v;
      if (eq(M, T) || eq(T, B)) v = M; else if (eq(M, B)) v = T;
      else if (!top && k === 'log') { const s = new Set(); v = [...(T || []), ...(M || [])].filter(e => { const i = e.at + '|' + e.by + '|' + e.t; return !s.has(i) && s.add(i); }).sort((p, q) => p.at - q.at); }
      else if (!top && k === 'appr') { const w = a => a ? Math.max(a.at || 0, a.reqAt || 0) : 0; v = w(M) > w(T) ? M : T; }
      else if (!top && k === 'docs') {
        const id = z => z.path || (z.at + '|' + z.name), find = (L, z) => (L || []).find(q => id(q) === id(z));
        v = (T || []).filter(z => find(M, z) || !find(B, z)).map(z => { const a = find(M, z), o = find(B, z); if (!a || eq(a, z) || eq(a, o)) return z; if (!eq(z, o)) clash.add('docs'); return a; });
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
  const I = n => STG.indexOf(n), si = I(x.stage), cl = x.clr || {}, rd = readiness(x);
  const dl = x.eta && today ? diff(x.eta, today) : null;
  if (!x.co || !x.line) return { t: 'أكمل بيانات الشحنة: الشركة وخط الاستيراد', c: 'warn' };
  if (STG_DONE.includes(x.stage)) return { t: 'لا إجراء مطلوب', c: 'ok' };
  const ap = apprState(x);
  if (ap === 'returned') return { t: 'أعاد المدير المستندات: ' + ((x.appr || {}).why || ''), c: 'bad' };
  if (ap === 'stale') return { t: 'تغيّرت المستندات بعد اعتمادها؛ أرسلها إلى المدير من جديد', c: 'warn' };
  if (si < I('جاهزة للشحن')) {
    if (rd.preMiss.length) return { t: `أكمل ${rd.preMiss.length} بندًا قبل الشحن، أولها: ${rd.preMiss[0].t}`, c: 'warn' };
    if (!(x.lines || []).length) return { t: 'أضف أصناف الشحنة بالرمز الجمركي ونسبة الرسوم', c: 'warn' };
    if (!(x.docs || []).length) return { t: 'ارفع مستندات الشحنة ثم أرسلها إلى المدير للاعتماد', c: 'warn' };
    if (ap === 'pending') return { t: 'المستندات بانتظار اعتماد المدير', c: 'warn' };
    if (ap === 'none') return { t: 'اكتملت بنود ما قبل الشحن؛ أرسل المستندات إلى المدير للاعتماد', c: 'warn' };
    return { t: 'اكتملت المتطلبات؛ احفظ الملف لتنتقل الشحنة إلى «جاهزة للشحن»', c: 'ok' };
  }
  if (si < I('وصلت إلى المنفذ')) {
    if (rd.preMiss.length) return { t: `ما زال ينقص ${rd.preMiss.length} بندًا قبل الشحن، أولها: ${rd.preMiss[0].t}`, c: 'bad' };
    if (!cl.decl) return dl !== null && dl <= 4 ? { t: `قدّم الإقرار الجمركي في فسح الآن (الوصول المتوقع بعد ${dl} يومًا)`, c: 'bad' } : { t: 'جهّز الإقرار الجمركي وقدّمه قبل الوصول بـ72 ساعة على الأقل', c: 'warn' };
    return { t: 'تابع الشحنة حتى الوصول', c: '' };
  }
  if (si < I('أُفرج عنها')) {
    if (!cl.decl) return { t: 'قدّم الإقرار الجمركي فورًا', c: 'bad' };
    if (!cl.paidDate) return cl.payMode && cl.payMode !== 'سداد عند الإفراج' ? { t: 'تابع صدور الإفراج؛ الرسوم مؤجلة' + (cl.dueDate ? ' حتى ' + cl.dueDate : ''), c: '' } : { t: cl.payMode ? 'سدّد الرسوم وضريبة الاستيراد عبر سداد' : 'حدّد طريقة سداد الرسوم ثم سدّدها', c: 'warn' };
    return { t: 'تابع صدور الإفراج من فسح', c: '' };
  }
  if (!cl.custInv && !(x.docs || []).some(z => z.kind === 'فاتورة جمركية')) return { t: 'ارفع الفاتورة الجمركية؛ هي مستند خصم الضريبة', c: 'warn' };
  if (!((x.checks || {}).c_book || {}).done) return { t: 'سجّل التكلفة الواصلة في الحسابات', c: 'warn' };
  return { t: 'تابع التسليم والبيع', c: '' };
}

// ---------- الحالة ----------
const S = { recs: null, loading: false, err: '', sel: null, d: null, tab: 'data', dirty: false, fl: '', fs: '', busy: '', setCo: '', setD: null, setDirty: false, msg: '' };
const cos = () => N.allowedCos().filter(c => N.COMPANIES.some(z => z[0] === c));
const canEdit = () => N.lv('imp') >= 2;
const canAppr = () => N.lv('imp') >= 3;
const copy = o => JSON.parse(JSON.stringify(o));
const when = at => { if (!at) return ''; const d = new Date(at), p = n => String(n).padStart(2, '0'); return `\u2066${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}\u2069`; };
const inScope = r => { const al = cos(); return al.includes(r.company_id) && (N.CO.cur === 'all' || r.company_id === N.CO.cur); };
async function load() {
  if (S.loading) return; S.loading = true;
  try { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', 'in', ['imp_ship', 'imp_set']))), L = []; s.forEach(d => L.push(d.data())); L.sort((a, b) => (b.at || 0) - (a.at || 0)); S.recs = L; S.err = ''; }
  catch (e) { S.recs = S.recs || []; S.err = 'تعذّر تحميل بيانات الاستيراد: ' + (e && e.code || ''); }
  S.at = Date.now(); S.loading = false; N.render();
}
// تحديث هادئ للقوائم إذا مرّت دقيقة على آخر تحميل
const fresh = () => { if (S.recs && !S.loading && Date.now() - (S.at || 0) > 6e4) load(); };
const pull = async id => { const s = await N.getDocs(query(N.col('adm_docs'), where('erp', '==', 'imp_ship'), where('id', '==', id))); let r = null; s.forEach(d => { r = d.data(); }); return r; };
const setX = (x, v) => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, v); };
const putRec = rec => { S.recs = [rec, ...(S.recs || []).filter(r => r.id !== rec.id)].sort((a, b) => (b.at || 0) - (a.at || 0)); };
const openRec = rec => { S.why = ''; S.logT = ''; S.d = { id: rec.id, x: copy(rec.x), base: copy(rec.x), upAt: rec.upAt || 0, isNew: false }; };
// يجلب آخر نسخة من الشحنة المفتوحة إن غيّرها شخص آخر، ما لم يكن المستخدم يكتب
async function sync() {
  const idle = () => S.d && !S.d.isNew && !S.dirty && !S.busy && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !(($('impWhy') || {}).value || '').trim() && !(($('impLogT') || {}).value || '').trim();
  if (!idle()) return; const id = S.d.id; let c = null; try { c = await pull(id); } catch (e) { return; }
  if (!c || !idle() || S.d.id !== id || (c.upAt || 0) === S.d.upAt) return;
  putRec(c); if (c.void) { S.sel = null; S.d = null; } else openRec(c); N.render();
}
const ships = () => (S.recs || []).filter(r => r.erp === 'imp_ship' && !r.void && inScope(r));
const nextNo = co => { const n = (S.recs || []).filter(r => r.erp === 'imp_ship' && r.company_id === co).length + 1; return 'IMP-' + String(co).toUpperCase().slice(0, 3) + '-' + String(n).padStart(4, '0'); };
const newShip = () => ({ id: 'erp_imp_ship_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), x: { co: '', line: '', stage: STG[0], no: '', supplier: '', country: '', mode: '', incoterm: '', pol: '', pod: '', etd: '', eta: '', blNo: '', vessel: '', cur: '', fx: '', vatRate: 15, freight: '', insurance: '', otherPre: '', fees: {}, ex: [], lines: [], pays: [], checks: {}, docs: [], vins: '', clr: { decl: '', arrDate: '', declDate: '', payMode: '', dueDate: '', paidDate: '', relDate: '', custInv: '' }, vatMode: '', wh: { loc: '', name: '', date: '', rec: {}, mv: [] }, log: [], notes: '' }, isNew: true });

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
   ${rows.length ? `<table class="stack"><thead><tr><th>الرقم</th><th>الخط</th><th>المورد</th><th>المرحلة</th><th>الوصول المتوقع</th><th>قيمة البضاعة (ر.س)</th><th>التكلفة الواصلة (ر.س)</th><th>جاهزية الامتثال</th><th>الخطوة التالية</th><th></th></tr></thead><tbody>${rows.map(r => { const c = calcShip(r.x), rd = readiness(r.x), ns = nextStep(r.x, today); return `<tr><td data-l="الرقم"><b>${esc(r.x.no || '—')}</b></td><td data-l="الخط">${esc(LINES[r.x.line] || '—')}</td><td data-l="المورد">${esc(r.x.supplier || '—')}</td><td data-l="المرحلة">${stTag(r.x.stage)}${['pending', 'returned', 'stale'].includes(apprState(r.x)) ? ' ' + tag(...APT[apprState(r.x)]) : ''}</td><td data-l="الوصول المتوقع" class="num">${esc(r.x.eta || '—')}</td><td data-l="قيمة البضاعة" class="num">${fmt(c.goodsS)}</td><td data-l="التكلفة الواصلة" class="num">${c.landed ? fmt(c.landed) : '—'}</td><td data-l="الجاهزية">${tag(rd.pct + '%', rd.pct >= 100 ? 'ok' : rd.pct >= 50 ? 'warn' : '')}</td><td data-l="الخطوة التالية" style="max-width:260px"><span class="tag ${ns.c || ''}" style="white-space:normal">${esc(ns.t)}</span></td><td><button class="btn g" data-im="open:${r.id}">فتح</button></td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">لا توجد شحنات${canEdit() ? '. ابدأ بـ«شحنة جديدة».' : '.'}</div>`}
  </div>`;
}

// ---------- مسار الشحنة والاعتماد ----------
const APT = { none: ['لم تُرسل للاعتماد', ''], pending: ['بانتظار اعتماد المدير', 'warn'], approved: ['اعتمدها المدير', 'ok'], returned: ['أعادها المدير', 'bad'], stale: ['تغيّرت بعد الاعتماد', 'warn'] };
const GO = { chk: 'الامتثال', pay: 'السداد والتخليص', wh: 'المخزن', lines: 'الأصناف' };
function trackHtml(x) {
  const si = STG.indexOf(x.stage), to = nextStage(x), R = to > 0 ? stageReq(x, to, N.cairoDate()) : [], miss = R.filter(r => !r.ok), ok = R.length - miss.length;
  const bar = `<div style="display:flex;gap:4px;margin:4px 0 10px">${STG.slice(0, WH_I + 1).map((s, i) => `<span title="${esc(s)}" style="flex:1;height:8px;border-radius:6px;background:${i < si ? 'var(--ok)' : i === si ? 'var(--p)' : 'var(--line)'}"></span>`).join('')}</div>`;
  const tabs = [...new Set(miss.map(r => r.go))].filter(g => GO[g]);
  return `<h3>مسار الشحنة <span class="tag">${si + 1} من ${STG.length}</span></h3>${bar}
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px"><div style="flex:1;min-width:130px"><small style="color:var(--mute)">المرحلة الحالية</small><div style="font-weight:700">${esc(x.stage || '—')}</div></div>${to > 0 ? `<div style="flex:1;min-width:130px"><small style="color:var(--mute)">المرحلة التالية</small><div style="font-weight:700;color:var(--p)">${esc(STG[to])}</div></div>` : ''}</div>
  ${to > 0 ? `<div style="border-top:1px solid var(--line2);padding-top:8px"><div style="font-size:13px;color:var(--mute);margin-bottom:4px">متطلبات الانتقال: اكتمل ${ok} من ${R.length}</div>${miss.length ? miss.slice(0, 5).map(r => `<div style="display:flex;gap:8px;padding:4px 0"><span style="color:var(--warn);font-weight:700">○</span><span>${esc(r.t)}</span></div>`).join('') + (miss.length > 5 ? `<small style="color:var(--mute)">و${miss.length - 5} متطلبات أخرى</small>` : '') : R.slice(0, 5).map(r => `<div style="display:flex;gap:8px;padding:4px 0"><span style="color:var(--ok);font-weight:700">✓</span><span>${esc(r.t)}</span></div>`).join('')}
    ${tabs.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${tabs.map(g => `<button class="btn g" data-im="tab:${g}">${GO[g]}</button>`).join('')}</div>` : ''}
    ${x.noAuto ? `<div class="note" style="margin:10px 0 0">أُعيدت المرحلة يدويًا، فتوقف الانتقال التلقائي. ${canEdit() ? '<button class="btn g" data-im="auto">تفعيل الانتقال التلقائي</button>' : ''}</div>` : miss.length ? '<small style="display:block;margin-top:8px;color:var(--mute)">تنتقل الشحنة تلقائيًا عند اكتمال المتطلبات.</small>' : `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#e8f6ee">اكتملت المتطلبات. ${canEdit() ? 'احفظ الملف لتنتقل الشحنة إلى المرحلة التالية.' : ''}</div>`}</div>` : ''}`;
}
function apprHtml(x) {
  const st = apprState(x), a = x.appr || {}, D = x.docs || [], ed = canEdit(), ap = canAppr(), big = 'min-height:46px;justify-content:center;flex:1;';
  const X = crossCheck(x).filter(i => i.cls !== 'info'), g = invoiceGap(x), n = X.length + (g && g.bad ? 1 : 0);
  const box = (bg, h) => `<div style="padding:9px 12px;border-radius:10px;background:${bg};margin-bottom:8px">${h}</div>`;
  const list = D.length ? `<div style="margin-bottom:8px">${D.map(z => `<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line2)"><div style="flex:1;min-width:0"><b>${esc(z.kind)}</b><small style="display:block;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">رفعه ${esc(z.by || '')} · ${when(z.at)}</small></div><a class="btn g" href="${esc(z.url)}" target="_blank" rel="noopener">عرض</a></div>`).join('')}</div>` : '';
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
  const row = (r, t, b) => `<div class="ap"><div style="flex:1;min-width:0"><b>${esc(r.x.no || '—')} · ${esc(r.x.supplier || LINES[r.x.line] || '')}</b><small style="white-space:normal">${t}</small></div><button class="btn" style="min-height:42px" data-im="open:${r.id}">${b}</button></div>`;
  if (canAppr()) { const L = pendAppr(); return `<div class="card" style="margin-bottom:16px"><h3>بانتظار اعتمادك ${tag(String(L.length), L.length ? 'warn' : 'ok')}</h3>${L.length ? `<div class="aps">${L.map(r => row(r, `${fmt((r.x.docs || []).length)} مستندات · أرسلها ${esc(r.x.appr.reqBy)} · ${when(r.x.appr.reqAt)}`, 'مراجعة')).join('')}</div>` : '<div class="allok">✓ لا مستندات تنتظر اعتمادك</div>'}</div>`; }
  const B = ships().filter(r => !STG_DONE.includes(r.x.stage) && ['returned', 'stale'].includes(apprState(r.x))); if (!B.length || !canEdit()) return '';
  return `<div class="card" style="margin-bottom:16px"><h3>أعادها المدير إليك ${tag(String(B.length), 'bad')}</h3><div class="aps">${B.map(r => row(r, apprState(r.x) === 'returned' ? 'السبب: ' + esc(r.x.appr.why) : 'تغيّرت المستندات بعد اعتمادها', 'فتح')).join('')}</div></div>`;
}

// ---------- ملف الشحنة ----------
const TABS = [['data', 'البيانات'], ['lines', 'الأصناف'], ['cost', 'التكلفة'], ['chk', 'الامتثال'], ['docs', 'المستندات'], ['pay', 'السداد والتخليص'], ['ai', 'المساعد الذكي'], ['wh', 'المخزن'], ['stm', 'كشف الحساب'], ['log', 'سجل المتابعة']];
function summaryHtml(x) {
  const c = calcShip(x), rd = readiness(x), g = invoiceGap(x), cur = x.cur || '';
  const warn = [];
  if (x.cur && x.cur !== 'SAR' && !num(x.fx)) warn.push('أدخل سعر الصرف إلى الريال لتظهر القيم بالريال');
  if (c.missDuty) warn.push(`${c.missDuty} صنفًا بلا نسبة رسوم جمركية (تُحسب صفرًا حتى تُدخل النسبة)`);
  if (g && g.bad) warn.push(`قيمة الفاتورة المقروءة ${fmt(g.read)} ${esc(cur)} تختلف عن مجموع الأصناف ${fmt(g.goods)} ${esc(cur)}`);
  const ns = nextStep(x, N.cairoDate());
  return `<div style="margin-bottom:10px;padding:10px 12px;border-radius:10px;background:${ns.c === 'bad' ? '#fdeaea' : ns.c === 'warn' ? '#fff6e0' : '#e8f6ee'}"><small style="color:var(--mute)">الخطوة التالية</small><div style="font-weight:700">${esc(ns.t)}</div></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
   ${[['قيمة البضاعة', money(c.goodsS)], ['الشحن والتأمين', money(c.pre)], ['قيمة CIF', money(c.cif)], ['الرسوم الجمركية', money(c.duty)], ['ضريبة القيمة المضافة', money(c.vat)], ['مصاريف أخرى', money(c.fees)], ['التكلفة الواصلة (بدون الضريبة)', money(c.landed)], [c.vatDeferred ? 'السيولة عند التخليص (الضريبة مؤجلة للإقرار)' : 'السيولة عند التخليص', money(c.cashClear)]].map(a => `<div style="background:var(--line2);border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">${a[0]} (ر.س)</small><div class="num" style="font-weight:700">${a[1]}</div></div>`).join('')}
   ${c.hasSp ? `<div style="background:#e8f6ee;border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">الربح المتوقع (ر.س)</small><div class="num" style="font-weight:700;color:${c.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}">${money(c.profit)} · ${(c.margin * 100).toFixed(1)}%</div></div>` : ''}
   <div style="background:var(--line2);border-radius:10px;padding:8px 10px"><small style="color:var(--mute)">جاهزية الامتثال</small><div class="num" style="font-weight:700">${rd.done} / ${rd.total} · ${rd.pct}%</div></div></div>
   ${warn.map(w => `<div class="note" style="margin:10px 0 0">${w}</div>`).join('')}`;
}
function detail() {
  const d = S.d, x = d.x, ro = !canEdit(), co = cos();
  const hdr = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px"><button class="btn g" data-im="back">رجوع للقائمة</button>${ro ? '' : `<button class="btn" data-im="save">حفظ</button>`}<button class="btn g" data-im="print">طباعة الملف</button>${!ro && !d.isNew ? `<button class="btn g" style="color:var(--bad)" data-im="void">حذف الشحنة</button>` : ''}<span id="impDirty" style="color:var(--warn);font-size:13px">${S.dirty ? 'تغييرات غير محفوظة' : ''}</span><span style="flex:1"></span>${x.stage ? stTag(x.stage) : ''}</div>`;
  const sum = `<div class="card" style="margin-bottom:12px" id="impSum">${summaryHtml(x)}</div>`;
  const tabs = `<div class="ftabs">${TABS.map(t => `<button data-im="tab:${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
  return head(x.no ? 'شحنة ' + esc(x.no) : 'شحنة جديدة', LINES[x.line] ? esc(LINES[x.line]) : 'اختر الشركة والخط ثم احفظ لتحصل على رقم الشحنة.') + hdr + (S.msg ? `<div class="note" ${/^(اعتُمدت|انتقلت|أُرسلت|ملأ)/.test(S.msg) ? 'style="background:#e8f6ee;border-color:#bfe3cd"' : ''}>${esc(S.msg)}</div>` : '') + `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px;margin-bottom:12px;align-items:start"><div class="card" id="impTrack">${trackHtml(x)}</div><div class="card" id="impAppr">${apprHtml(x)}</div></div>` + sum + tabs + `<div id="impTab">${tabBody(x)}</div>`;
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
function tabBody(x) {
  const ro = !canEdit();
  if (S.tab === 'data') return (ro ? '' : `<div class="card" style="margin-bottom:12px"><h3>ابدأ من المستندات</h3><div style="color:var(--mute);margin-bottom:8px">اختر الشركة والخط ثم ارفع ما لديك (فاتورة، بوليصة شحن، قائمة تعبئة…). يتعرف النظام على نوع كل مستند ويملأ بيانات الشحنة والأصناف بنفسه ويبيّن لك الفروقات.</div><label class="btn" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : 'رفع المستندات'}<input type="file" id="impMulti" multiple style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp"></label></div>`) + `<div class="card"><h3>بيانات الشحنة</h3>${grid(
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
    ${(x.lines || []).length ? `<table class="stack"><thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة (${esc(x.cur || 'عملة المورد')})</th><th>البند الجمركي</th><th>نسبة الرسوم %</th><th>${care ? 'رقم قيد المنتج في «غد»' : cars ? 'رقم شهادة المطابقة' : 'رقم القيد أو الشهادة'}</th>${care ? '<th>تاريخ انتهاء الصلاحية</th>' : ''}<th>سعر البيع المخطط (ر.س)</th><th></th></tr></thead><tbody>${x.lines.map((l, i) => `<tr><td data-l="الصنف">${iv('l.' + i + '.n', l.n, { st: 'min-width:210px' })}</td><td data-l="الكمية">${iv('l.' + i + '.q', l.q, { num: 1, type: 'number', step: 'any', st: 'min-width:96px' })}</td><td data-l="سعر الوحدة">${iv('l.' + i + '.up', l.up, { num: 1, type: 'number', step: 'any' })}</td><td data-l="البند الجمركي">${iv('l.' + i + '.hs', l.hs, { num: 1, st: 'min-width:150px' })}</td><td data-l="نسبة الرسوم">${iv('l.' + i + '.duty', l.duty, { num: 1, type: 'number', step: 'any' })}</td><td data-l="رقم القيد">${iv('l.' + i + '.reg', l.reg, { num: 1 })}</td>${care ? `<td data-l="الصلاحية">${iv('l.' + i + '.ex', l.ex, { type: 'date' })}</td>` : ''}<td data-l="سعر البيع">${iv('l.' + i + '.sp', l.sp, { num: 1, type: 'number', step: 'any' })}</td><td>${ro ? '' : `<button class="btn g" data-im="dell:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table><div class="note" style="margin-top:12px">نسبة الرسوم الجمركية تُدخَل يدويًا لكل صنف بحسب التعرفة الجمركية الرسمية، ولا يفترض النظام أي نسبة.</div>` : '<div class="empty">لم تُضف أصناف بعد.</div>'}</div>`;
  }
  if (S.tab === 'cost') {
    const c = calcShip(x);
    return `<div class="card"><h3>تكاليف ما قبل الوصول</h3>${grid(
      fld('عملة فاتورة المورد', sv('x.cur', x.cur, CURS, 'اختر العملة')) + (x.cur && x.cur !== 'SAR' ? fld('سعر الصرف (ريال لكل وحدة)', iv('x.fx', x.fx, { num: 1, type: 'number', step: 'any' })) : '') +
      fld('الشحن الرئيسي (ر.س)', iv('x.freight', x.freight, { num: 1, type: 'number', step: 'any' })) + fld('التأمين (ر.س)', iv('x.insurance', x.insurance, { num: 1, type: 'number', step: 'any' })) + fld('نقل وتكاليف أخرى قبل الوصول (ر.س)', iv('x.otherPre', x.otherPre, { num: 1, type: 'number', step: 'any' })))}</div>
    <div class="card" style="margin-top:12px"><h3>الرسوم والمصاريف داخل المملكة (ر.س)${ro ? '' : `<button class="btn g" data-im="addex">+ بند آخر</button>`}</h3>${grid(FEES.map(f => fld(f[1], iv('f.' + f[0], (x.fees || {})[f[0]], { num: 1, type: 'number', step: 'any' }))).join(''))}
      ${(x.ex || []).map((e, i) => `<div style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;margin-top:10px;align-items:end">${fld('بند آخر', iv('e.' + i + '.n', e.n))}${fld('المبلغ (ر.س)', iv('e.' + i + '.a', e.a, { num: 1, type: 'number', step: 'any' }))}${ro ? '' : `<button class="btn g" data-im="delex:${i}">حذف</button>`}</div>`).join('')}</div>
    <div class="card" style="margin-top:12px"><h3>ضريبة القيمة المضافة على الاستيراد</h3>${grid(fld('النسبة %', iv('x.vatRate', x.vatRate, { num: 1, type: 'number', step: 'any' })) + fld('طريقة سداد ضريبة الاستيراد', sv('x.vatMode', x.vatMode, VATMODES, 'اختر الطريقة'), 2))}<small style="color:var(--mute)">تُحتسب على قيمة CIF مضافًا إليها الرسوم الجمركية. وقيمتها الحالية ${money(c.vat)} ر.س.</small></div>
    <div class="card scroll" style="margin-top:12px"><h3>التكلفة الواصلة لكل صنف</h3>${c.rows.length ? `<table class="stack"><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمة البضاعة</th><th>CIF</th><th>الرسوم الجمركية</th><th>التكلفة الواصلة</th><th>تكلفة الوحدة</th><th>سعر البيع المخطط</th></tr></thead><tbody>${c.rows.map((r, i) => `<tr><td data-l="الصنف">${esc(x.lines[i].n || 'صنف ' + (i + 1))}</td><td data-l="الكمية" class="num">${fmt(r.q)}</td><td data-l="قيمة البضاعة" class="num">${money(r.g)}</td><td data-l="CIF" class="num">${money(r.cif)}</td><td data-l="الرسوم" class="num">${money(r.duty)}</td><td data-l="الواصلة" class="num">${money(r.land)}</td><td data-l="تكلفة الوحدة" class="num"><b>${money(r.unit)}</b></td><td data-l="سعر البيع" class="num">${r.sp ? money(r.sp) : '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">أضف الأصناف لتظهر التكلفة.</div>'}</div>
    <div class="card" style="margin-top:12px"><h3>القيد المحاسبي المقترح عند اعتماد التكلفة</h3><table class="stack"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
      <tr><td data-l="الحساب">1131 — المخزون (بالتكلفة الواصلة)</td><td data-l="مدين" class="num">${money(c.landed)}</td><td></td></tr><tr><td data-l="الحساب">1123 — ضريبة القيمة المضافة (مدخلات)</td><td data-l="مدين" class="num">${money(c.vat)}</td><td></td></tr>
      <tr><td data-l="الحساب">2101 — الموردون (قيمة البضاعة)</td><td></td><td data-l="دائن" class="num">${money(c.goodsS)}</td></tr><tr><td data-l="الحساب">1112 — البنك أو الجهة الدافعة (الشحن والتأمين والرسوم والضريبة)</td><td></td><td data-l="دائن" class="num">${money(c.landed - c.goodsS + c.vat)}</td></tr></tbody></table>
      <small style="color:var(--mute)">للإرشاد فقط، ولا يُرحَّل شيء تلقائيًا. تُعدَّل الحسابات بحسب جهة السداد الفعلية (مثل جاري الشريك).</small></div>`;
  }
  if (S.tab === 'ai') {
    const G = guard(x, N.cairoDate()), cls = c => c === 'bad' ? '#fdeaea' : c === 'warn' ? '#fff6e0' : '#eef3fb';
    return `<div class="card"><h3>حارس الأخطاء <small style="font-weight:400;color:var(--mute)">(فوري، بدون إنترنت أو ذكاء اصطناعي)</small></h3>${G.length ? G.map(g => `<div style="padding:7px 10px;margin-bottom:6px;border-radius:8px;background:${cls(g.cls)}">${tag(g.cls === 'bad' ? 'خطر' : g.cls === 'warn' ? 'تنبيه' : 'للعلم', g.cls === 'info' ? '' : g.cls)} ${esc(g.m)}</div>`).join('') : '<div style="padding:10px;background:#e8f6ee;border-radius:10px">لا يوجد ما يستدعي التحذير في بيانات هذه الشحنة حاليًا.</div>'}</div>
    <div class="card" style="margin-top:12px"><h3>اسأل المساعد عن هذه الشحنة</h3>${chatHtml(S.d.id, ['ما الذي ينقصني قبل تقديم الإقرار الجمركي؟', 'ما أخطر نقطة في هذه الشحنة الآن؟', 'اشرح لي الخطوة التالية ببساطة', 'هل يمكنني شحن البضاعة الآن؟'])}</div>`;
  }
  if (S.tab === 'wh') {
    const w = x.wh || {}, st = stock(x), today = N.cairoDate(), mv = w.mv || [];
    const tot = st.reduce((a, r) => { a.bal += r.bal; a.val += r.val; return a; }, { bal: 0, val: 0 });
    if (!(x.lines || []).length) return '<div class="card empty">أضف الأصناف في تبويب «الأصناف» أولًا ليظهر المخزن.</div>';
    return `<div class="card"><h3>موقع التخزين</h3>${grid(fld('نوع المستودع', sv('w.loc', w.loc, WHLOC, 'اختر')) + fld('اسم المستودع أو رقمه', iv('w.name', w.name)) + fld('تاريخ الاستلام في المستودع', iv('w.date', w.date, { type: 'date' })))}</div>
    <div class="card" style="margin-top:12px"><h3>أرصدة الأصناف</h3><table class="stack"><thead><tr><th>الصنف</th><th>الكمية المطلوبة</th><th>الكمية المستلمة</th><th>المطابقة</th><th>الخارج</th><th>الرصيد</th><th>تكلفة الوحدة</th><th>قيمة الرصيد</th><th>الصلاحية</th></tr></thead><tbody>${st.map(r => `<tr><td data-l="الصنف">${esc(r.n || '—')}</td><td data-l="المطلوبة" class="num">${fmt(r.ord)}</td><td data-l="المستلمة">${iv('w.rec.' + r.i, (w.rec || {})[r.i], { num: 1, type: 'number', step: 'any' })}</td><td data-l="المطابقة">${!has((w.rec || {})[r.i]) ? '—' : r.rec === r.ord ? tag('مطابق', 'ok') : tag((r.rec < r.ord ? 'ناقص ' : 'زائد ') + fmt(Math.abs(r.rec - r.ord)), 'bad')}</td><td data-l="الخارج" class="num">${fmt(r.out)}</td><td data-l="الرصيد" class="num"><b>${fmt(r.bal)}</b></td><td data-l="التكلفة" class="num">${money(r.unit)}</td><td data-l="القيمة" class="num">${money(r.val)}</td><td data-l="الصلاحية">${r.ex ? tag(r.ex, r.ex <= today && r.bal > 0 ? 'bad' : '') : '—'}</td></tr>`).join('')}</tbody><tfoot><tr><td><b>الإجمالي</b></td><td></td><td></td><td></td><td></td><td class="num"><b>${fmt(tot.bal)}</b></td><td></td><td class="num"><b>${money(tot.val)}</b></td><td></td></tr></tfoot></table><small style="color:var(--mute)">تُحتسب تكلفة الوحدة من التكلفة الواصلة (البضاعة والشحن والرسوم) موزعة على الأصناف. الضريبة القابلة للخصم خارجها.</small></div>
    <div class="card" style="margin-top:12px"><h3>حركات المخزن${ro ? '' : `<button class="btn g" data-im="addmv">+ حركة</button>`}</h3>${mv.length ? `<table class="stack"><thead><tr><th>التاريخ</th><th>الصنف</th><th>نوع الحركة</th><th>الكمية</th><th>الجهة أو المرجع</th><th>ملاحظة</th><th></th></tr></thead><tbody>${mv.map((m, i) => `<tr><td data-l="التاريخ">${iv('m.' + i + '.d', m.d, { type: 'date' })}</td><td data-l="الصنف">${sv('m.' + i + '.i', m.i === '' || m.i == null ? '' : String(m.i), (x.lines || []).map((l, k) => [String(k), l.n || ('صنف ' + (k + 1))]), 'اختر')}</td><td data-l="النوع">${sv('m.' + i + '.t', m.t, MVT.map(z => [z[0], z[1]]), 'اختر')}</td><td data-l="الكمية">${iv('m.' + i + '.q', m.q, { num: 1, type: 'number', step: 'any' })}</td><td data-l="الجهة">${iv('m.' + i + '.ref', m.ref)}</td><td data-l="ملاحظة">${iv('m.' + i + '.note', m.note)}</td><td>${ro ? '' : `<button class="btn g" data-im="delmv:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد حركات بعد. سجّل كل خروج أو تسوية جرد ليبقى الرصيد صحيحًا.</div>'}</div>`;
  }
  if (S.tab === 'stm') {
    const t = statement(x), c = t.c, cur = x.cur || '';
    const row = (a, b, cls) => `<tr><td>${a}</td><td class="num" style="${cls || ''}">${b}</td></tr>`;
    return `<div class="card" id="impStm"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">كشف حساب الشحنة ${esc(x.no || '')}</h3><button class="btn g" data-im="print">طباعة الكشف</button></div>
    <small style="color:var(--mute)">${esc(N.coName(x.co))} · ${esc(x.supplier || '')} · ${esc(LINES[x.line] || '')}</small>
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
  if (S.tab === 'chk') {
    const it = ALLCHK(x.line), ck = x.checks || {};
    if (!x.line) return '<div class="card empty">اختر خط الاستيراد من تبويب «البيانات» لتظهر قائمة الامتثال.</div>';
    return Object.keys(WHEN).map(w => { const L = it.filter(i => i.w === w); return L.length ? `<div class="card" style="margin-bottom:12px"><h3>${WHEN[w]}</h3>${L.map(i => { const c = ck[i.id] || {}; return `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" data-iv="c.${i.id}.done" ${c.done ? 'checked' : ''} ${ro ? 'disabled' : ''} style="width:20px;height:20px;margin-top:3px"><span style="flex:1"><b>${esc(i.t)}</b> ${tag(SRC[i.src], '')} ${i.verify ? tag('يُؤكَّد مع الجهة', 'warn') : ''}<br><small style="color:var(--mute)">${esc(i.how)}${WHY[i.id] ? `<div style="margin-top:4px;color:#7a5b00;font-size:12.5px">لماذا يهم؟ ${esc(WHY[i.id])}</div>` : ''}</small></span></label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 32px 0 0">${iv('c.' + i.id + '.ref', c.ref, { ph: 'رقم المرجع أو الشهادة' })}${iv('c.' + i.id + '.date', c.date, { type: 'date' })}</div></div>`; }).join('')}</div>` : ''; }).join('');
  }
  if (S.tab === 'docs') {
    const g = invoiceGap(x);
    return `<div class="card"><h3>مستندات الشحنة</h3>${ro ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:12px"><div style="min-width:200px">${fld('نوع المستند', `<select id="impDk" style="${inp}">${DOCK.map(k => `<option>${k}</option>`).join('')}</select>`)}</div><label class="btn" style="cursor:pointer">${S.busy ? '<span class="spin"></span> ' + esc(S.busy) : 'رفع مستند'}<input type="file" id="impUp" style="display:none" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv"></label></div><small style="color:var(--mute)">تُقرأ «الفاتورة التجارية» و«الفاتورة الجمركية» تلقائيًا، ويقارن النظام قيمتها بمجموع الأصناف.</small>`}
    ${g ? `<div class="note" style="margin-top:12px;${g.bad ? '' : 'background:#e8f6ee;border-color:#bfe3cd'}">${g.bad ? `تنبيه: قيمة الفاتورة المقروءة ${fmt(g.read)} والأصناف ${fmt(g.goods)} (الفرق ${fmt(g.gap)}).` : 'قيمة الفاتورة المقروءة تطابق مجموع الأصناف.'}</div>` : ''}
    ${(x.docs || []).length ? `<table class="stack" style="margin-top:12px"><thead><tr><th>المستند</th><th>النوع</th><th>ما قُرئ منه</th><th>التاريخ</th><th></th></tr></thead><tbody>${x.docs.map((z, i) => `<tr><td data-l="المستند"><a href="${esc(z.url)}" target="_blank" rel="noopener">${esc(z.name)}</a></td><td data-l="النوع">${esc(z.kind)}</td><td data-l="ما قُرئ">${z.read ? esc((z.read.party || '') + ' — ' + fmt(num(z.read.total)) + ' ' + (z.read.currency || '')) : '—'}</td><td data-l="التاريخ" class="num">${esc(z.at ? new Date(z.at).toISOString().slice(0, 10) : '')}</td><td>${ro ? '' : `<button class="btn g" data-im="deld:${i}">إزالة</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُرفع مستندات بعد.</div>'}</div>${readCards(x, ro)}`;
  }
  const c = calcShip(x), cl = x.clr || {};
  return `<div class="card"><h3>دفعات المورد${ro ? '' : `<button class="btn g" data-im="addp">+ دفعة</button>`}</h3>
    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:10px"><span>قيمة البضاعة: <b class="num">${fmt(c.goods)} ${esc(x.cur || '')}</b></span><span>المسدَّد: <b class="num">${fmt(c.supPaid)}</b></span><span>المتبقي: <b class="num" style="color:${c.supDue > 0.5 ? 'var(--warn)' : 'var(--ok)'}">${fmt(c.supDue)}</b></span></div>
    ${(x.pays || []).length ? `<table class="stack"><thead><tr><th>النوع</th><th>المبلغ (${esc(x.cur || 'عملة المورد')})</th><th>تاريخ الاستحقاق أو السداد</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead><tbody>${x.pays.map((p, i) => `<tr><td data-l="النوع">${sv('p.' + i + '.t', p.t, ['دفعة مقدمة', 'دفعة نهائية', 'دفعة أخرى'], 'اختر')}</td><td data-l="المبلغ">${iv('p.' + i + '.amt', p.amt, { num: 1, type: 'number', step: 'any' })}</td><td data-l="التاريخ">${iv('p.' + i + '.date', p.date, { type: 'date' })}</td><td data-l="الحالة">${sv('p.' + i + '.st', p.st, ['مجدول', 'مدفوع'], 'اختر')}</td><td data-l="ملاحظة">${iv('p.' + i + '.note', p.note)}</td><td>${ro ? '' : `<button class="btn g" data-im="delp:${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُسجَّل دفعات.</div>'}</div>
  <div class="card" style="margin-top:12px"><h3>التخليص الجمركي على فسح</h3>${grid(fld('تاريخ الشحن الفعلي', iv('k.shipDate', cl.shipDate, { type: 'date' })) + fld('تاريخ الوصول الفعلي إلى المنفذ', iv('k.arrDate', cl.arrDate, { type: 'date' })) + fld('رقم الإقرار الجمركي', iv('k.decl', cl.decl, { num: 1 })) + fld('تاريخ تقديم الإقرار', iv('k.declDate', cl.declDate, { type: 'date' })) + fld('طريقة سداد الرسوم الجمركية', sv('k.payMode', cl.payMode, PAYMODES, 'اختر الطريقة')) + (cl.payMode && cl.payMode !== 'سداد عند الإفراج' ? fld('تاريخ استحقاق الرسوم المؤجلة', iv('k.dueDate', cl.dueDate, { type: 'date' })) : '') + fld('تاريخ سداد الرسوم', iv('k.paidDate', cl.paidDate, { type: 'date' })) + fld('تاريخ الإفراج', iv('k.relDate', cl.relDate, { type: 'date' })) + fld('رقم الفاتورة الجمركية', iv('k.custInv', cl.custInv, { num: 1 })))}
  ${cl.declDate && cl.relDate ? `<small style="color:var(--mute)">مدة التخليص من تقديم الإقرار إلى الإفراج: ${Math.max(diff(cl.relDate, cl.declDate), 0)} يومًا.</small>` : ''}</div>`;
}


// ---------- حالة تأسيس المستورد ----------
function setupStatus(co) {
  const rec = (S.recs || []).find(r => r.id === 'erp_impset_' + co), x = (rec && rec.x) || { lines: [], items: {} }, lines = x.lines || [];
  const L = SETUP.filter(it => it[3] === 'all' || lines.includes(it[3])), okSt = ['مكتمل', 'لا ينطبق'], st = it => ((x.items || {})[it[0]] || {}).st;
  return { has: !!rec, lines, total: L.length, done: L.filter(it => okSt.includes(st(it))).length, miss: L.find(it => !okSt.includes(st(it))) };
}

// ---------- لوحة المتابعة (غرفة العمليات) ----------
function homePage() {
  if (!S.recs) { load(); return head('متابعة الاستيراد والتخليص الجمركي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const all = ships(), today = N.cairoDate(), open = all.filter(r => !STG_DONE.includes(r.x.stage)), I = n => STG.indexOf(n);
  const al = alerts(S.recs, today).filter(a => a.set ? cos().includes(a.co) : all.some(r => r.id === a.id)).sort((a, b) => (a.cls === 'bad' ? 0 : 1) - (b.cls === 'bad' ? 0 : 1));
  const tot = open.reduce((a, r) => { const c = calcShip(r.x); a.g += c.goodsS; a.cash += I(r.x.stage) < I('سُدّدت الرسوم') ? c.cashClear : 0; return a; }, { g: 0, cash: 0 });
  const bad = al.filter(a => a.cls === 'bad').length;
  const COLS = [['قبل الشحن', r => I(r.x.stage) < I('في الطريق')], ['في الطريق', r => I(r.x.stage) === I('في الطريق')], ['الوصول والتخليص', r => I(r.x.stage) >= I('وصلت إلى المنفذ') && I(r.x.stage) < I('أُفرج عنها')], ['بعد الإفراج', r => I(r.x.stage) >= I('أُفرج عنها')]];
  const logs = []; all.forEach(r => (r.x.log || []).forEach(e => logs.push({ ...e, no: r.x.no || r.id, id: r.id }))); logs.sort((a, b) => b.at - a.at);
  const co = cos();
  return head('متابعة الاستيراد والتخليص الجمركي', 'نظرة واحدة على كل ما يخص الاستيراد: ما يحتاج قرارًا الآن، وأين كل شحنة، وجاهزية الشركة نظاميًا.') + (S.err ? `<div class="note">${esc(S.err)}</div>` : '') + `
  ${apprHome()}
  <div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn g" data-im="print">طباعة تقرير المتابعة</button></div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px">
   ${kpi('شحنات مفتوحة', fmt(open.length), `من إجمالي ${fmt(all.length)}`)}${kpi('قيمة البضاعة المفتوحة (ر.س)', fmt(tot.g))}${kpi('سيولة الرسوم والضريبة المنتظرة (ر.س)', fmt(tot.cash), 'قبل سداد الرسوم')}${kpi('تنبيهات عاجلة', fmt(bad), bad ? 'تحتاج تصرفًا اليوم' : 'لا شيء عاجل')}${(() => { const st = readStats(S.recs); return kpi('دقة قراءة المستندات', st.pct == null ? '—' : st.pct + '%', st.docs ? fmt(st.docs) + ' مستند معتمد' : 'تُحسب بعد اعتماد أول مستند'); })()}
  </div>
  <div class="card" style="margin-bottom:16px"><h3>يحتاج انتباهك الآن</h3>${al.length ? al.slice(0, 20).map(a => `<div style="display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line2)">${tag(a.cls === 'bad' ? 'عاجل' : 'تنبيه', a.cls)}<span style="flex:1">${esc(a.m)}</span>${a.id ? `<button class="btn g" data-im="open:${a.id}">فتح</button>` : ''}</div>`).join('') : '<div style="padding:10px;background:#e8f6ee;border-radius:10px">لا توجد تنبيهات حاليًا. جميع الشحنات المفتوحة ضمن المسار.</div>'}</div>
  <h3 style="margin:18px 0 8px">أين كل شحنة؟</h3>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:16px">${COLS.map(c => { const L = open.filter(c[1]); return `<div class="card"><h3>${c[0]} <span>${tag(String(L.length), L.length ? 'warn' : '')}</span></h3>${L.length ? L.map(r => { const ns = nextStep(r.x, today); return `<div style="padding:8px 0;border-bottom:1px solid var(--line2)"><b>${esc(r.x.no || '—')}</b> <small style="color:var(--mute)">${esc(LINES[r.x.line] || '')} · ${esc(r.x.supplier || '')}</small><div style="font-size:13px;margin:4px 0">${esc(ns.t)}</div><button class="btn g" data-im="open:${r.id}">فتح</button></div>`; }).join('') : '<div class="empty">لا شيء هنا</div>'}</div>`; }).join('')}</div>
  <div class="card" style="margin-bottom:16px"><h3>جاهزية الشركات نظاميًا</h3>${co.map(c => { const t = setupStatus(c); return `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:8px 0;border-bottom:1px solid var(--line2)"><b style="min-width:150px">${esc(N.coName(c))}</b>${!t.has ? tag('لم يُسجَّل تأسيس المستورد', 'warn') : tag(t.done + ' من ' + t.total + ' مكتمل', t.done === t.total && t.total ? 'ok' : 'warn')}<span style="flex:1;color:var(--mute);font-size:13px">${t.miss ? 'التالي: ' + esc(t.miss[1]) : ''}</span></div>`; }).join('') || '<div class="empty">لا توجد شركات</div>'}<div style="margin-top:10px"><a class="more" href="#imp_set">فتح صفحة التأسيس</a></div></div>
  <div class="card"><h3>آخر ملاحظات المتابعة</h3>${logs.length ? logs.slice(0, 8).map(e => `<div style="padding:8px 0;border-bottom:1px solid var(--line2)"><small style="color:var(--mute)">${esc(when(e.at) || e.d || '')} · ${esc(e.by || '')} · ${esc(e.no)}</small><div style="white-space:pre-wrap">${esc(e.t)}</div></div>`).join('') : '<div class="empty">لا توجد ملاحظات. تُسجَّل الملاحظات من تبويب «سجل المتابعة» داخل كل شحنة.</div>'}</div>`;
}

// ---------- تقرير الاستيراد للمدير ----------
function repPage() {
  if (!S.recs) { load(); return head('تقرير الاستيراد والتخليص', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const L = ships().map(r => { const c = calcShip(r.x); return { r, c: { ...c, supPaid: c.supPaid * c.rate, supDue: c.supDue * c.rate } }; }), T = L.reduce((a, o) => { ['goodsS', 'cif', 'duty', 'vat', 'landed', 'supPaid', 'supDue', 'profit'].forEach(k => a[k] = (a[k] || 0) + (o.c[k] || 0)); return a; }, {});
  const th = h => `<th style="text-align:right;padding:8px;border-bottom:2px solid var(--line2)">${h}</th>`, td = v => `<td style="padding:8px;border-bottom:1px solid var(--line2)">${v}</td>`;
  return head('تقرير الاستيراد والتخليص', 'ملخص كل شحنة: القيمة والرسوم والضريبة والتكلفة الواصلة والمسدَّد للمورد.') + `<div style="margin-bottom:12px"><button class="btn g" data-im="print">طباعة التقرير</button></div>
  <div class="card" style="overflow:auto">${L.length ? `<table style="width:100%;border-collapse:collapse;direction:rtl"><thead><tr>${['الشحنة', 'الشركة', 'الخط', 'المرحلة', 'قيمة البضاعة', 'قيمة CIF', 'الرسوم', 'الضريبة', 'التكلفة الواصلة', 'المسدَّد للمورد (ر.س)', 'المتبقي للمورد (ر.س)'].map(th).join('')}</tr></thead><tbody>${L.map(o => `<tr>${td(esc(o.r.x.no || '—'))}${td(esc(N.coName(o.r.x.co)))}${td(esc(LINES[o.r.x.line] || ''))}${td(esc(o.r.x.stage || ''))}${td(money(o.c.goodsS))}${td(money(o.c.cif))}${td(money(o.c.duty))}${td(money(o.c.vat))}${td(money(o.c.landed))}${td(money(o.c.supPaid))}${td(money(o.c.supDue))}`).join('')}</tbody><tfoot><tr style="font-weight:700">${td('الإجمالي')}${td('')}${td('')}${td('')}${td(money(T.goodsS))}${td(money(T.cif))}${td(money(T.duty))}${td(money(T.vat))}${td(money(T.landed))}${td(money(T.supPaid))}${td(money(T.supDue))}</tr></tfoot></table>` : '<div class="empty">لا توجد شحنات بعد.</div>'}</div>`;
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
const genCtx = () => { const today = N.cairoDate(), all = ships().filter(r => !STG_DONE.includes(r.x.stage)); return { تاريخ_اليوم: today, الشحنات_المفتوحة: all.map(r => ({ الرقم: r.x.no, الخط: LINES[r.x.line], المرحلة: r.x.stage, الخطوة_التالية: nextStep(r.x, today).t, التنبيهات: guard(r.x, today).filter(g => g.cls !== 'info').map(g => g.m) })), تأسيس_الشركات: cos().map(c => { const t = setupStatus(c); return { الشركة: N.coName(c), مكتمل: t.done + ' من ' + t.total, التالي: t.miss ? t.miss[1] : '' }; }) }; };
function aiPage() {
  if (!S.recs) { load(); return head('المساعد الذكي للاستيراد', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  return head('المساعد الذكي للاستيراد والتخليص', 'اسأل عن أي خطوة أو مصطلح أو خطر، وسيجيبك بلغة بسيطة مستندًا إلى بيانات شحناتك وقواعد الأنظمة.') + `<div class="card">${chatHtml('gen', ['من أين أبدأ لأول شحنة؟', 'ما أخطر ما أحتاج انتباهي الآن؟', 'ما الفرق بين شهادة المنتج وشهادة الشحنة في سابر؟', 'متى أقدّم الإقرار الجمركي؟'])}</div>`;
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
  ['٤. الشهادات قبل الشحن', 'للمركبات: شهادة مطابقة الطراز (PCoC) ثم شهادة مطابقة الشحنة (SCoC) عبر سابر، وشهادة الشحنة تُطلب قبل تقديم الإقرار الجمركي، مع مطابقة كفاءة الطاقة. لمستحضرات العناية: تسجيل المنتج في «غد» ثم طلب شهادة مطابقة الإرسالية من نظام الفسح الإلكتروني للغذاء والدواء. لا تُشحن البضاعة قبل اكتمال هذه الشهادات.', [['منصة سابر', 'https://saber.sa'], ['نظام غد (الغذاء والدواء)', 'https://ghad.sfda.gov.sa'], ['الفسح الإلكتروني للغذاء والدواء', 'https://faseh.sfda.gov.sa']]],
  ['٥. المستندات والشحن', 'فاتورة تجارية وبوليصة شحن وشهادة منشأ وقائمة تعبئة ووثيقة تأمين، وجميعها متطابقة في الأصناف والكميات والقيمة.', []],
  ['٦. الوصول والإقرار الجمركي', 'يُقدَّم الإقرار الجمركي إلكترونيًا من حساب الشركة في فسح، أو عبر مخلص مفوَّض، قبل وصول الشحنة؛ توصي الهيئة بـ72 ساعة قبل الوصول، وتعليماتها المنشورة تشترط 48 ساعة على الأقل. يُراجَع الرمز الجمركي المكوَّن من 12 رقمًا والقيمة وبلد المنشأ قبل التقديم لأن الخطأ فيها مخالفة جمركية. وعند الشك في التصنيف أو القيمة يمكن طلب قرار جمركي مسبق من الهيئة.', [['منصة فسح', 'https://www.fasah.sa'], ['القرارات الجمركية المسبقة', 'https://zatca.gov.sa/en/eServices/Pages/eServices_299.aspx']]],
  ['٧. سداد الرسوم والإفراج', 'تُصنَّف الإرسالية بحسب المخاطر (أخضر أو أصفر أو أحمر) وقد تُفحص. تُسدَّد الرسوم عبر سداد قبل الإفراج، أو تُؤجَّل 30 يومًا بضمان بنكي أو بعد تقديم البيان وفق خدمة التأجيل. وضريبة الاستيراد تُدفع عند الحدود، أو يُبلَّغ عنها في الإقرار الضريبي إن وافقت الهيئة على ذلك. وتُحفظ الفاتورة الجمركية لأنها مستند خصم الضريبة.', [['خدمة تأجيل الرسوم الجمركية', 'https://zatca.gov.sa/en/eServices/Pages/eservices-250.aspx']]],
  ['٨. بعد الإفراج', 'النقل إلى المستودع والمعاينة، وتسجيل التكلفة الواصلة في الحسابات، والاحتفاظ بسلسلة الفواتير وإثباتات الدفع لأن الهيئة قد تطلبها. وإن اكتُشف خطأ في التصنيف أو القيمة أو المنشأ بعد الإفراج فيمكن الإفصاح عنه طوعًا قبل أن تكتشفه الهيئة وفق ضوابط الإفصاح الطوعي الصادرة في يناير 2026.', [['ضوابط الإفصاح الطوعي', 'https://zatca.gov.sa/ar/RulesRegulations/Taxes/Documents/Voluntary_disclosure_of_customs_violations.pdf']]]
];
const TIPS = [
  'في أول شحنتين أو ثلاث، استعن بمخلص جمركي مرخّص وراجع معه كل بيان قبل تقديمه، ثم قرّر إن كنت ستخلّص بنفسك.',
  'لا تُقدّم الإقرار الجمركي قبل اكتمال شهادات المطابقة، لأن شهادة الشحنة في سابر تسبق الإقرار.',
  'عند أي شك في الرمز الجمركي أو القيمة، اطلب قرارًا مسبقًا من الهيئة قبل الشحن بدل التصحيح بعده.',
  'احتفظ لكل شحنة بسلسلة الفواتير وإثباتات الدفع والعقود، فقد تُطلب في أي وقت.',
  'ابدأ تجهيز الإقرار قبل الوصول بأسبوع، فالهيئة تحث على 72 ساعة كحد مفضّل لا كحد أقصى.',
  'افتح «لوحة المتابعة» كل صباح وابدأ بخانة «يحتاج انتباهك الآن»، وسجّل قراراتك في سجل المتابعة.'
];
const TERMS = [
  ['فسح', 'المنصة الموحدة التي تُقدَّم عبرها الإقرارات الجمركية وتُربط بها الجهات الحكومية.'],
  ['الإقرار الجمركي (البيان)', 'المستند الإلكتروني الذي يصف البضاعة وقيمتها ورمزها الجمركي ومنشأها، وتُحتسب الرسوم على أساسه.'],
  ['CIF', 'قيمة البضاعة مضافًا إليها الشحن والتأمين حتى ميناء الوصول، وهي أساس احتساب الرسم الجمركي.'],
  ['الرمز الجمركي', 'رقم من 12 خانة يصنّف السلعة ويحدد نسبة الرسم والشهادات والقيود.'],
  ['سابر', 'منصة هيئة المواصفات لشهادات المطابقة: شهادة المنتج (PCoC) وشهادة الشحنة (SCoC).'],
  ['غد', 'نظام هيئة الغذاء والدواء لتسجيل المنتجات والمنشآت.'],
  ['الفاتورة الجمركية', 'المستند الصادر بعد التخليص ويثبت الرسوم والضريبة المدفوعة، وتُخصم بموجبه ضريبة المدخلات.'],
  ['AEO', 'برنامج المتعامل الاقتصادي المعتمد، يمنح المستورد الملتزم تسهيلات جمركية.']
];
function guidePage() {
  return head('دليل الاستيراد والتخليص', 'المسار الكامل من التأسيس حتى البيع، مع الجهات الرسمية المعنية في كل خطوة.') + `<div class="note">هذا الدليل مبني على صفحات الجهات الرسمية المنشورة وتقارير مكاتب مهنية. والبنود المعلَّمة «يُؤكَّد مع الجهة» تحتاج مراجعة الجهة المختصة أو مخلص جمركي مرخّص قبل الاعتماد، لأن الأنظمة والاشتراطات تتغير.</div>
  <div class="card" style="margin-bottom:12px"><h3>توصيات عملية للمتابعة</h3><ol style="margin:0;padding-inline-start:20px;line-height:2">${TIPS.map(t => `<li>${t}</li>`).join('')}</ol></div>` + GUIDE.map(g => `<div class="card" style="margin-bottom:12px"><h3>${g[0]}</h3><p style="margin:0 0 8px;line-height:1.9">${g[1]}</p>${g[2].map(l => `<a class="more" href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</div>`).join('') +
  `<div class="card"><h3>مصطلحات تحتاج معرفتها</h3>${TERMS.map(t => `<div style="padding:6px 0;border-bottom:1px solid var(--line2)"><b>${t[0]}</b>: ${t[1]}</div>`).join('')}</div>`;
}

// ---------- الحفظ ----------
const setPath = (d, p, v) => {
  const [k, a, b, c] = p.split('.'); const x = d.x;
  if (k === 'x') x[a] = v;
  else if (k === 'l') { x.lines[+a][b] = v; }
  else if (k === 'f') { (x.fees ||= {})[a] = v; }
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
  else if (k === 'c') { const o = ((x.checks ||= {})[a] ||= {}); o[b] = v; if (b === 'done' && v && !o.date) o.date = N.cairoDate(); }
};
async function saveShip(quiet) {
  const d = S.d, x = d.x; if (!x.co || !x.line) { N.alertMsg('اختر الشركة وخط الاستيراد أولًا'); return false; }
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
  const co = S.setCo, cur = S.setD; if (!co || !cur) return; const old = (S.recs || []).find(r => r.id === 'erp_impset_' + co);
  const rec = { id: 'erp_impset_' + co, erp: 'imp_set', erpLabel: 'تأسيس المستورد', company_id: co, file: 'تأسيس المستورد', type: 'تأسيس المستورد', dir: 'none', at: old ? old.at : Date.now(), by: N.ME.name, done: true, total: 0, result: '{}', plan: true, x: { ...cur, co } };
  await N.setDoc(N.doc(N.col('adm_docs'), rec.id), rec); S.recs = [rec, ...(S.recs || []).filter(r => r.id !== rec.id)]; S.setDirty = false; N.audit('تحديث تأسيس المستورد: ' + N.coName(co)); N.alertMsg('✓ حُفظ', true); N.render();
}
async function upload(file, auto) {
  const x = S.d.x; let kind = auto ? 'أخرى' : (($('impDk') || {}).value || 'أخرى');
  if (file.size > 15 * 1024 * 1024) { N.alertMsg('الحد الأقصى لحجم الملف 15 ميجابايت'); return; }
  if (!x.no) { const ok = await saveShip(true); if (!ok) return; }
  S.busy = 'جارٍ الرفع…'; N.render();
  try {
    const path = 'imp/' + S.d.id + '/' + Date.now() + '_' + file.name.replace(/[^\w.\-\u0600-\u06FF]/g, '_'), ref = storageRef(getStorage(N.app), path);
    await new Promise((ok, no) => { const t = uploadBytesResumable(ref, file, { contentType: file.type || 'application/octet-stream' }); t.on('state_changed', null, no, ok); });
    const entry = { name: file.name, kind, url: await getDownloadURL(ref), path, at: Date.now(), by: N.ME.name };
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
    x.docs = [...(x.docs || []), entry]; await saveShip(true); N.audit('رفع مستند «' + kind + '» لشحنة ' + x.no);
  } catch (e) { N.alertMsg('تعذّر رفع الملف: ' + (e && (e.code || e.message) || '')); }
  S.busy = ''; N.render();
}

// ---------- التهيئة ----------
export function init(NG) {
  N = NG; ({ esc, $, inp, fmt, sar } = N);
  const P = N.PAGES;
  { const gi = P.findIndex(p => p[0] === 'g' && p[1] === 'نبضي والاستيراد'); if (gi >= 0) P[gi] = [P[gi][0], 'نبضي', P[gi][2]]; }
  let calc = null; { const fi = P.findIndex(p => p[0] === 'f_imp'); if (fi >= 0) { calc = P.splice(fi, 1)[0].slice(); calc[1] = 'حاسبة قرار الاستيراد'; } }
  let at = P.findIndex(p => p[0] === 'g' && p[1] === 'استيراد السيارات'); if (at < 0) at = P.findIndex(p => p[0] === 'g' && p[1] === 'الموارد البشرية'); if (at < 0) at = P.length;
  P.splice(at, 0, ['g', 'الاستيراد والتخليص الجمركي', 0], ['imp_home', 'لوحة المتابعة', 'sales'], ['imp_ai', 'المساعد الذكي', 'spark'], ['imp', 'الشحنات', 'card'], ['imp_wh', 'المخزن', 'card'], ['imp_rep', 'التقارير', 'sales'], ['imp_set', 'تأسيس المستورد', 'perms'], ['imp_guide', 'دليل الإجراءات', 'spark'], ...(calc ? [calc] : []));
  N.V.imp_home = () => { fresh(); return homePage(); };
  N.impPend = () => { if (!canAppr()) return null; if (!S.recs) { load(); return []; } return pendAppr().map(r => ({ id: r.id, no: r.x.no || '', sup: r.x.supplier || '', n: (r.x.docs || []).length, by: r.x.appr.reqBy })); };
  N.impRefresh = () => { S.at = 0; if (S.recs) { load(); sync(); } };
  setInterval(() => { if (S.d && document.visibilityState === 'visible' && location.hash === '#imp' && apprState(S.d.x) === 'pending') sync(); }, 4e4); N.V.imp_rep = repPage; N.V.imp_wh = whPage; N.V.imp_ai = aiPage;
  N.V.imp = () => { if (!S.recs) { load(); return head('الاستيراد والتخليص الجمركي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; } if (S.sel && S.d) return detail(); fresh(); return dash(); };
  N.V.imp_set = setupPage; N.V.imp_guide = guidePage;
  const upd = () => { const tr = $('impTrack'); if (tr && S.d) tr.innerHTML = trackHtml(S.d.x); const e = $('impSum'); if (e && S.d) e.innerHTML = summaryHtml(S.d.x); const dl = $('impDirty'); if (dl) dl.textContent = S.dirty ? 'تغييرات غير محفوظة' : ''; const sd = $('impSetDirty'); if (sd) sd.textContent = S.setDirty ? 'تغييرات غير محفوظة' : ''; };
  const onEdit = ev => {
    if (ev.target.id === 'impWhy') { S.why = ev.target.value; return; } if (ev.target.id === 'impLogT') { S.logT = ev.target.value; return; }
    const el = ev.target.closest('[data-iv]'); if (!el || !canEdit()) return; if (el.tagName === 'SELECT' && ev.type === 'input') return; const p = el.dataset.iv, v = el.type === 'checkbox' ? el.checked : el.value;
    if (p.startsWith('set.')) { const [, a, b] = p.split('.'), cur = S.setD; if (!cur) return; if (a === 'line') { cur.lines = cur.lines || []; const on = !!v; cur.lines = on ? [...new Set([...cur.lines, b])] : cur.lines.filter(z => z !== b); S.setDirty = true; N.render(); return; } (cur.items[a] ||= {})[b] = v; S.setDirty = true; upd(); return; }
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
    if ((['x.line', 'x.cur', 'x.co', 'k.payMode'].includes(p) || p.startsWith('w.rec.') || p.startsWith('m.') || p.startsWith('d.')) && ev.type === 'change') { N.render(); return; }
    upd();
  };
  const upErr = e => { S.busy = ''; N.alertMsg('تعذّر الحفظ: ' + (e && (e.code || e.message) || '')); N.render(); };
  document.addEventListener('input', onEdit); document.addEventListener('change', ev => { if (ev.target.id === 'impMulti' && ev.target.files.length) { const fs = [...ev.target.files]; ev.target.value = ''; autoIngest(fs).catch(upErr); return; } if (ev.target.id === 'impUp' && ev.target.files[0]) { upload(ev.target.files[0]).catch(upErr); ev.target.value = ''; return; } onEdit(ev); });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-im]'); if (!b) return; const [a, ...r] = b.dataset.im.split(':'), arg = r.join(':');
    try {
      if (a === 'fl') { S.fl = arg; N.render(); return; } if (a === 'fs') { S.fs = arg; N.render(); return; }
      if (a === 'new') { S.d = newShip(); S.why = ''; S.logT = ''; S.sel = S.d.id; S.tab = 'data'; S.dirty = false; S.msg = ''; N.render(); return; }
      if (a === 'open') { const rec = (S.recs || []).find(z => z.id === arg); if (!rec) return; openRec(rec); S.sel = rec.id; S.tab = 'data'; S.dirty = false; S.msg = ''; if (location.hash.slice(1) !== 'imp') location.hash = 'imp'; N.render(); scrollTo(0, 0); sync(); return; }
      if (a === 'back') { if (S.dirty && !confirm('توجد تغييرات غير محفوظة. هل تريد الخروج دون حفظ؟')) return; S.sel = null; S.d = null; S.dirty = false; N.render(); return; }
      if (a === 'tab') { S.tab = arg; N.render(); return; }
      if (a === 'save') { await saveShip(); return; }
      if (a === 'saveset') { await saveSet(); return; }
      if (a === 'print') { window.print(); return; }
      if (a === 'ask' || a === 'askq') { const key = b.dataset.key || 'gen', q = a === 'askq' ? arg : (($('impQ') || {}).value || ''); await askAI(key, q, key === 'gen' ? genCtx() : (S.d ? shipCtx(S.d.x, N.cairoDate()) : {})); return; }
      if (a === 'void') { if (!confirm('سيُحذف ملف الشحنة من القوائم. المتابعة؟')) return; const rec = S.d.isNew ? null : (await pull(S.d.id)) || (S.recs || []).find(z => z.id === S.d.id); if (rec) { const up = { ...rec, void: true }; await N.setDoc(N.doc(N.col('adm_docs'), rec.id), up); putRec(up); N.audit('حذف شحنة استيراد ' + (S.d.x.no || '')); } S.sel = null; S.d = null; N.render(); return; }
      if (!S.d || !canEdit()) return; const x = S.d.x;
      if (a === 'send') { await sendAppr(); return; } if (a === 'appr' || a === 'ret') { await decide(a === 'appr'); return; }
      if (a === 'auto') { delete x.noAuto; await saveShip(); return; }
      if (a === 'addl') x.lines.push({ n: '', q: '', up: '', hs: '', duty: '', reg: '', ex: '', sp: '' });
      else if (a === 'dell') x.lines.splice(+arg, 1);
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
