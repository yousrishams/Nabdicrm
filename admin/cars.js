// استيراد السيارات وبيعها للمعارض — وحدة في المدخل الإداري
// الدورة: عرض المورد ← اعتماد الصفقة ← دفعة مقدمة ← شهادة المطابقة والشحن ← التخليص ← الاستلام ← البيع للمعارض ← التحصيل ← سداد باقي المورد بعد بيع الصفقة كلها.
// كل حدث مالي يقترح قيدًا يراه المستخدم قبل اعتماده، ثم يُحفظ قيدًا في دفاتر المدخل (ويُرسَل لوافق مسودةً ضمن المزامنة الليلية لشركات وافق).
// لا قيم افتراضية مختارة نيابةً عن المستخدم: النسب والحسابات وأساس التوزيع وسعر الصرف خانات يملؤها هو.
let N, esc, sar, fmt, inp, $;
export const CAR = { S: { open: null, tab: 'cars', f: null, busy: '', msg: '', st: 'all', q: '' } };
const CV = 2; // يمنع ترحيل أرقام الحسابات القديمة على سجلات هذه الوحدة
const KEY = 'cars';

// ---------- أنواع المستندات ----------
const COST = [['ship', 'الشحن البحري'], ['ins', 'التأمين'], ['customs', 'الرسوم الجمركية'], ['clear', 'أتعاب التخليص الجمركي'], ['port', 'رسوم الميناء والفحص'], ['inland', 'النقل الداخلي'], ['prep', 'التجهيز والإصلاح'], ['other', 'تكاليف أخرى على السيارات']];
const PAPER = [['supinv', 'فاتورة المورد'], ['saber', 'شهادة المطابقة (سابر)'], ['bl', 'بوليصة الشحن'], ['decl', 'البيان الجمركي (فسح)'], ['card', 'البطاقة الجمركية'], ['bankfee', 'عمولة بنكية'], ['misc', 'مستند آخر']];
const KINDS = [...COST, ...PAPER];
const kindName = k => (KINDS.find(x => x[0] === k) || [k, 'مستند'])[1];
const isCost = k => COST.some(x => x[0] === k);
const hasAmt = k => isCost(k) || k === 'bankfee';
const ROLES = [['inv', 'مخزون السيارات', ['A']], ['adv', 'دفعات مقدمة للموردين', ['A']], ['ap', 'مستحق لموردي السيارات', ['L']], ['bank', 'الحساب البنكي المعتاد للسداد والتحصيل', ['A']], ['vatIn', 'ضريبة القيمة المضافة على المشتريات والاستيراد', ['A', 'L']], ['rev', 'إيرادات بيع السيارات', ['R']], ['cogs', 'تكلفة السيارات المباعة', ['X']], ['fees', 'المصاريف البنكية', ['X']], ['fx', 'فروق أسعار الصرف', ['X', 'R']]];
const CURS = [['SAR', 'ريال سعودي'], ['USD', 'دولار أمريكي'], ['EUR', 'يورو'], ['CNY', 'يوان صيني'], ['JPY', 'ين ياباني'], ['KRW', 'وون كوري'], ['AED', 'درهم إماراتي']];

// ---------- أدوات ----------
const d2 = v => Math.round((+v || 0) * 100) / 100;
const n0 = v => { const x = +String(v == null ? '' : v).replace(/,/g, '').trim(); return isFinite(x) ? x : 0; };
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const today = () => N.cairoDate();
const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const VINRE = /\b[A-HJ-NPR-Z0-9]{17}\b/g;
const vinsIn = s => [...new Set((String(s || '').toUpperCase().match(VINRE) || []))];
const canW = () => N.lv(KEY) >= 2;
const canA = () => N.lv(KEY) >= 3;
const money = v => sar(v);
const pct = v => (isFinite(v) ? (Math.round(v * 1000) / 10) + '%' : '—');
const tag = (t, c) => `<span class="tag ${c || ''}">${esc(t)}</span>`;
const fl = (label, html, span) => `<label style="display:grid;gap:4px;font-size:13px;color:var(--mute)${span ? ';grid-column:1/-1' : ''}">${label}${html}</label>`;
const ip = (id, v, type, ex) => `<input id="${id}" data-cf type="${type || 'text'}" value="${esc(v == null ? '' : v)}" style="${inp}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} ${ex || ''}>`;
const sel = (id, opts, v, blank) => `<select id="${id}" data-cf style="${inp}">${blank !== false && !opts.some(o => o[0] === v) ? '<option value="" selected>— اختر —</option>' : ''}${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const acc = (id, types, v) => N.erp.accSel(id, types, v).replace('<select ', '<select data-cf ');
const accN = c => c ? c + ' — ' + N.erp.accName(c) : '—';
const lineAcc = l => l.lbl ? esc(l.lbl) : esc(accN(l.a));
const fileA = f => f && f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener" class="btn g" style="min-height:30px;padding:2px 10px">عرض الملف</a>` : '';
const fileIn = (id, label) => `<label class="btn g" style="cursor:pointer">${CAR.S.busy === id ? '<span class="spin"></span> جارٍ الرفع والقراءة…' : label}<input type="file" id="${id}" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv" hidden></label>`;
const grid = h => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">${h}</div>`;
const val = id => { const e = $(id); return e ? e.value : ''; };
const btn = (a, t, cls, dis) => `<button class="btn ${cls || ''}" data-c="${esc(a)}" ${dis ? 'disabled' : ''}>${t}</button>`;
function tbl(heads, rows, empty) { return `<div class="scroll"><table class="stack"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(heads[i])}" ${typeof c === 'number' ? 'class="num"' : ''}>${typeof c === 'number' ? money(c) : c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${heads.length}" class="empty">${empty || 'لا توجد بيانات بعد.'}</td></tr>`}</tbody></table></div>`; }
const head = (t, p, act) => `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${act || ''}</div></div>${CAR.S.msg ? `<div class="note" role="status" style="margin:0 0 14px">${esc(CAR.S.msg)}</div>` : ''}`;

// ---------- السجلات ----------
const all = () => (N.DC.list || []).filter(d => d.erp === 'car' && !d.void && d.x);
export const deals = () => { const al = N.allowedCos(); return all().filter(d => d.car === 'deal' && al.includes(d.company_id) && (N.CO.cur === 'all' || d.company_id === N.CO.cur)).sort((a, b) => b.at - a.at); };
const dealById = id => all().find(d => d.car === 'deal' && d.id === id);
export const cfg = co => (all().find(d => d.car === 'cfg' && d.company_id === co) || { x: { acc: {} } }).x;
async function save(rec) { rec = JSON.parse(JSON.stringify(rec)); await N.setDoc(N.doc(N.col('adm_docs'), rec.id), rec); const L = N.DC.list || []; const i = L.findIndex(d => d.id === rec.id); if (i >= 0) L[i] = rec; else L.unshift(rec); N.DC.list = L; }
async function putDeal(d, x, what) { const rec = { ...d, x: { ...x, cv: CV }, upd: Date.now(), updBy: N.ME.name }; await save(rec); if (what) N.audit('استيراد السيارات: ' + what); return rec; }

// ---------- الحسابات ----------
const rateOf = x => x.cur === 'SAR' ? 1 : n0(x.rate);
const ownRate = x => x.own ? n0(x.own.rate) : rateOf(x);
const totCur = x => (x.cars || []).reduce((a, c) => a + n0(c.price), 0);
const advCur = x => (x.pays || []).filter(p => p.kind === 'adv').reduce((a, p) => a + n0(p.amt), 0);
const advSar = x => (x.pays || []).filter(p => p.kind === 'adv').reduce((a, p) => a + n0(p.sar), 0);
const finCur = x => (x.pays || []).filter(p => p.kind === 'final').reduce((a, p) => a + n0(p.amt), 0);
const remCur = x => d2(totCur(x) - advCur(x) - finCur(x));
const docSar = (x, dc) => d2(n0(dc.net) * (dc.cur === 'SAR' || !dc.cur ? 1 : n0(dc.rate)));
const docVatSar = (x, dc) => d2(n0(dc.vat) * (dc.cur === 'SAR' || !dc.cur ? 1 : n0(dc.rate)));
// تكلفة السيارة بالريال قبل التكاليف الإضافية: بنسبة ما دُفع مقدمًا بسعره الفعلي والباقي بسعر الصرف عند انتقال الملكية
function baseSar(x, c) { const t = totCur(x); if (!t) return 0; const share = n0(c.price) / t; if (x.own) return d2(n0(c.price) * ownRate(x) + share * (advSar(x) - advCur(x) * ownRate(x))); return d2(n0(c.price) * rateOf(x)); }
// توزيع مستند تكلفة على السيارات المعنية حسب الأساس الذي اختاره المستخدم للصفقة
function split(x, dc, amount) { const L = (x.cars || []).filter(c => !dc.vins || !dc.vins.length || dc.vins.includes(c.vin)); if (!L.length) return {}; const out = {};
  if (x.alloc === 'equal') L.forEach(c => { out[c.vin] = amount / L.length; });
  else { const t = L.reduce((a, c) => a + n0(c.price), 0); L.forEach(c => { out[c.vin] = t ? amount * n0(c.price) / t : amount / L.length; }); }
  return out; }
export function costOf(x, c) { let s = baseSar(x, c); (x.docs || []).filter(dc => isCost(dc.kind) && dc.je).forEach(dc => { s += split(x, dc, docSar(x, dc))[c.vin] || 0; }); return d2(s); }
export function estCost(x, c) { if (!(rateOf(x) > 0)) return NaN; const b = n0(c.price) * rateOf(x); return d2(b * (1 + n0(x.customsPct) / 100) + n0(x.estOther)); }
const gapOf = (market, cost) => n0(market) ? (n0(market) - cost) / n0(market) : NaN;
export function stage(x) {
  const cars = x.cars || [], sold = cars.filter(c => c.sale), coll = cars.filter(c => c.coll);
  if (x.closed) return ['closed', 'مقفلة', 'ok'];
  if (!x.approved) return ['offer', 'عرض بانتظار الاعتماد', 'warn'];
  if (!advCur(x)) return ['adv', 'بانتظار الدفعة المقدمة', 'warn'];
  if (!x.own) return ['ship', 'بانتظار المطابقة والشحن', ''];
  if (!x.recv) return ['customs', 'في الطريق أو في التخليص', ''];
  if (cars.length && sold.length === cars.length) return remCur(x) > 0.005 ? ['final', 'بيعت كلها — بانتظار سداد المورد', 'bad'] : coll.length < cars.length ? ['coll', 'بانتظار تحصيل المعارض', 'warn'] : ['done', 'جاهزة للإقفال', 'ok'];
  return ['sell', 'قيد البيع للمعارض', ''];
}
export function alerts(d) { const x = d.x, out = [], t = today(), st = stage(x)[0];
  (x.cars || []).forEach(c => { const g = gapOf(c.market, x.own ? costOf(x, c) : estCost(x, c)); if (n0(x.gapPct) && isFinite(g) && g * 100 < n0(x.gapPct)) out.push(['bad', `السيارة ${c.vin}: الفرق عن سعر السوق ${pct(g)} أقل من المستهدف ${n0(x.gapPct)}%`]); });
  if (x.deadline && t > x.deadline && (x.cars || []).some(c => !c.sale)) out.push(['bad', `انتهت مهلة البيع (${x.deadline}) وما زالت سيارات لم تُبع`]);
  else if (x.deadline && st === 'sell') { const left = Math.round((Date.parse(x.deadline) - Date.parse(t)) / 864e5); if (left <= 14) out.push(['warn', `باقي ${left} يومًا على مهلة البيع وما زالت ${(x.cars || []).filter(c => !c.sale).length} سيارة لم تُبع`]); }
  (x.cars || []).filter(c => c.sale && !c.coll).forEach(c => out.push(['warn', `السيارة ${c.vin} بيعت لـ«${c.sale.showroom}» ولم يُحصَّل ثمنها`]));
  if (st === 'final') out.push(['bad', `بيعت سيارات الصفقة كلها — سداد الباقي للمورد مستحق (${money(remCur(x))} ${x.cur})`]);
  if (x.approved && !x.contract) out.push(['warn', 'لم يُرفع عقد المورد لهذه الصفقة']);
  (x.pays || []).filter(p => !p.file).forEach(p => out.push(['warn', (p.kind === 'adv' ? 'الدفعة المقدمة' : 'سداد الباقي') + ' بتاريخ ' + p.date + ' بلا إشعار تحويل مرفوع']));
  if (x.own && !x.own.bl && !(x.docs || []).some(dc => dc.kind === 'bl')) out.push(['warn', 'لم تُسجَّل بوليصة الشحن']);
  if (x.recv && !x.recv.card && !(x.docs || []).some(dc => dc.kind === 'card')) out.push(['warn', 'لم تُسجَّل البطاقة الجمركية']);
  (x.cars || []).filter(c => c.check && c.check.st === 'issue' && !c.sale).forEach(c => out.push(['warn', `السيارة ${c.vin} استُلمت بملاحظات: ${c.check.note || 'بلا تفاصيل'}`]));
  if (x.recv && n0(x.slowDays)) (x.cars || []).filter(c => !c.sale).forEach(c => { const days = Math.round((Date.parse(t) - Date.parse(x.recv.date)) / 864e5); if (days > n0(x.slowDays)) out.push(['bad', `السيارة ${c.vin} لم تُبع منذ ${days} يومًا من استلامها (الحد ${n0(x.slowDays)})`]); });
  (x.cars || []).filter(c => c.sale && !c.xfer).forEach(c => out.push(['warn', `السيارة ${c.vin} بيعت ولم يُسجَّل نقل ملكيتها للمعرض`]));
  if (x.own && !(x.docs || []).some(dc => dc.kind === 'saber')) out.push(['warn', 'لم تُسجَّل شهادة المطابقة (سابر) لهذه الصفقة']);
  if (x.own && !x.recv && !(x.docs || []).some(dc => dc.kind === 'decl')) out.push(['warn', 'لم يُسجَّل البيان الجمركي بعد']);
  return out; }
export function profit(x) { const cars = x.cars || [], sold = cars.filter(c => c.sale), rev = sold.reduce((a, c) => a + n0(c.sale.net), 0), cost = sold.reduce((a, c) => a + costOf(x, c), 0);
  const fx = (x.pays || []).filter(p => p.kind === 'final').reduce((a, p) => a + n0(p.sar) - n0(p.amt) * ownRate(x), 0), fees = (x.docs || []).filter(dc => dc.kind === 'bankfee' && dc.je).reduce((a, dc) => a + docSar(x, dc), 0);
  return { rev: d2(rev), cost: d2(cost), gross: d2(rev - cost), fx: d2(fx), fees: d2(fees), net: d2(rev - cost - fx - fees), sold: sold.length, n: cars.length }; }

// ---------- اقتراح القيود ----------
const L = (a, d, c) => ({ a, d: d2(d), c: d2(c) });
export function propose(kind, x, v, A) {
  const need = r => { if (!A[r]) throw new Error('اختر حساب «' + ROLES.find(z => z[0] === r)[1] + '» من «حسابات الاستيراد» أولًا'); return A[r]; };
  if (kind === 'adv') { const s = d2(n0(v.amt) * (x.cur === 'SAR' ? 1 : n0(v.rate))); return { why: 'الدفعة المقدمة ليست مصروفًا؛ هي جزء من ثمن السيارات يبقى أصلًا حتى تنتقل الملكية.', sar: s, lines: [L(need('adv'), s, 0), L(v.pay || need('bank'), 0, s)] }; }
  if (kind === 'own') { const r = x.cur === 'SAR' ? 1 : n0(v.rate), rem = d2((totCur(x) - advCur(x)) * r), a = d2(advSar(x)); return { why: 'بانتقال الملكية تدخل السيارات مخزون الشركة بكامل ثمنها، وتُقفل الدفعة المقدمة، ويبقى الباقي التزامًا للمورد يُسدَّد بعد بيع الصفقة كلها.', lines: [L(need('inv'), a + rem, 0), L(need('adv'), 0, a), L(need('ap'), 0, rem)].filter(l => l.d || l.c) }; }
  if (kind === 'doc') { const net = d2(n0(v.net) * (v.cur === 'SAR' || !v.cur ? 1 : n0(v.rate))), vat = d2(n0(v.vat) * (v.cur === 'SAR' || !v.cur ? 1 : n0(v.rate))), cr = v.pay || need('bank');
    if (v.kind === 'bankfee') return { why: 'العمولة البنكية مصروف فترة، ولا تُضاف إلى تكلفة السيارات.', lines: [L(need('fees'), net, 0), L(need('vatIn'), vat, 0), L(cr, 0, net + vat)].filter(l => l.d || l.c) };
    const sh = split(x, v, net), soldNet = Object.entries(sh).reduce((a, [vin, s]) => a + ((x.cars || []).find(c => c.vin === vin && c.sale) ? s : 0), 0);
    return { why: kindName(v.kind) + ' جزء من التكلفة الواصلة للسيارات، فيُضاف إلى مخزونها' + (soldNet ? '، والجزء الخاص بسيارات بيعت يُحمَّل مباشرة على تكلفة المبيعات' : '') + '. الضريبة تُسجَّل ضريبة مدخلات قابلة للاسترداد.', lines: [L(need('inv'), net - soldNet, 0), soldNet ? L(need('cogs'), soldNet, 0) : null, L(need('vatIn'), vat, 0), L(cr, 0, net + vat)].filter(l => l && (l.d || l.c)) }; }
  if (kind === 'sale') { const c = (x.cars || []).find(z => z.vin === v.vin), net = d2(n0(v.net)), vat = d2(net * n0(v.vatRate) / 100), cost = costOf(x, c), cogs = [L(need('cogs'), cost, 0), L(need('inv'), 0, cost)];
    return { why: 'تصدر فاتورة مبيعات ضريبية للمعرض تُثبت الإيراد وضريبة المخرجات وذمة المعرض (وتظهر في «فواتير المبيعات» للطباعة والتحصيل)، وتخرج السيارة من المخزون بتكلفتها الواصلة إلى تكلفة المبيعات.', vat, net, cogs, lines: [{ a: '', lbl: 'ذمم العملاء — حساب النظام في الدليل', d: d2(net + vat), c: 0 }, L(need('rev'), 0, net), { a: '', lbl: 'ضريبة القيمة المضافة — حساب النظام في الدليل', d: 0, c: vat }, ...cogs].filter(l => l.d || l.c) }; }
  if (kind === 'coll') { const s = d2(n0(v.amt)); if (v.sid) return { why: 'يُسجَّل التحصيل على فاتورة البيع نفسها فيُقفل ذمة المعرض.', lines: [L(v.pay || need('bank'), s, 0), { a: '', lbl: 'ذمم العملاء — حساب النظام في الدليل', d: 0, c: s }] };
    if (!A.ar) throw new Error('هذه السيارة بيعت بالطريقة السابقة: اختر حساب ذمم المعارض بقيد يدوي من «القيود ودليل الحسابات»'); return { why: 'تحصيل ثمن السيارة من المعرض يُقفل ذمته.', lines: [L(v.pay || need('bank'), s, 0), L(A.ar, 0, s)] }; }
  if (kind === 'final') { const ap = d2(n0(v.amt) * ownRate(x)), paid = d2(n0(v.amt) * (x.cur === 'SAR' ? 1 : n0(v.rate))), df = d2(paid - ap);
    return { why: 'سداد الباقي للمورد بعد بيع الصفقة كلها يُقفل التزامه' + (df ? '، والفرق بين سعر الصرف يوم الاستلام ويوم السداد يُسجَّل فروق عملة' : '') + '.', sar: paid, lines: [L(need('ap'), ap, 0), df > 0 ? L(need('fx'), df, 0) : null, L(v.pay || need('bank'), 0, paid), df < 0 ? L(need('fx'), 0, -df) : null].filter(l => l && (l.d || l.c)) }; }
  throw new Error('حدث غير معروف');
}
const balanced = ls => Math.abs(ls.reduce((a, l) => a + l.d - l.c, 0)) < 0.01;
async function postJe(d, date, desc, lines, no) { if (!balanced(lines)) throw new Error('القيد غير متوازن'); const r = await N.erp.saveJe(d.company_id, { date, desc, no: no || '', cur: 'SAR', car: d.id, lines }); return r.id; }

// ---------- الصفحات ----------
function ensure() { if (N.DC.list || CAR.loading) return; CAR.loading = 1; CAR.err = '';
  N.getDocs(N.col('adm_docs')).then(s => { if (!N.DC.list) { const L = []; s.forEach(d => L.push(d.data())); L.sort((a, b) => b.at - a.at); N.DC.list = L; } CAR.loading = 0; N.render(); })
    .catch(e => { CAR.loading = 0; CAR.err = 'تعذّر تحميل بيانات الاستيراد. تحتاج هذه الصفحات صلاحية «المستندات الذكية» (يرى على الأقل) إلى جانب صلاحية «استيراد السيارات». ' + (e && e.code ? '(' + e.code + ')' : ''); N.render(); }); }
const loading = t => { ensure(); return head(t, '') + (CAR.err ? `<div class="card empty">${esc(CAR.err)}</div>` : '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'); };
const wafeqNote = co => co === 'nabdi' ? 'تُرسَل القيود المعتمدة إلى وافق مسودات ضمن المزامنة الليلية، ولا تُرحَّل إلا بقرارك.' : 'تُسجَّل القيود في دفاتر «' + esc(N.coName(co)) + '» في المدخل. ربط هذه الشركة بوافق غير مفعّل بعد، فلا تُرسَل إليه حتى يُضاف حسابها في وافق.';
function dash() {
  if (!N.DC.list) return loading('لوحة الاستيراد');
  const D = deals(), cars = D.flatMap(d => (d.x.cars || []).map(c => ({ c, d }))), avail = cars.filter(z => z.d.x.recv && !z.c.sale), due = D.filter(d => stage(d.x)[0] === 'final'), closed = D.filter(d => d.x.closed), P = closed.map(d => profit(d.x)), np = P.reduce((a, p) => a + p.net, 0), AL = D.flatMap(d => alerts(d).map(a => [...a, d]));
  return head('لوحة الاستيراد', 'صفقات استيراد السيارات الجديدة وبيعها للمعارض: أين تقف كل صفقة، وما الذي يحتاج إجراءً اليوم.', canW() ? btn('new', 'صفقة جديدة') : '') + `
  <div class="grid k4">
   <div class="card kpi hero"><div class="l">صفقات مفتوحة</div><div class="v">${D.filter(d => !d.x.closed).length}</div><div class="d">${cars.length} سيارة في كل الصفقات</div></div>
   <div class="card kpi"><div class="l">سيارات متاحة للبيع</div><div class="v">${avail.length}</div><div class="d">مستلمة ولم تُبع</div></div>
   <div class="card kpi"><div class="l">صفقات مستحق سداد باقيها</div><div class="v">${due.length}</div><div class="d">بيعت كلها</div></div>
   <div class="card kpi"><div class="l">صافي ربح الصفقات المقفلة</div><div class="v num">${money(np)}</div><div class="d">ريال سعودي</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>تنبيهات تحتاج إجراءً ${AL.length ? tag(AL.length + '', 'bad') : ''}</h3>${AL.length ? `<ul class="feed">${AL.map(a => `<li><div><span class="tag ${a[0]}">${a[0] === 'bad' ? 'عاجل' : 'تنبيه'}</span> ${esc(a[1])}<small>الصفقة ${esc(a[2].x.no)} — <button class="btn g" style="min-height:30px;padding:2px 10px" data-c="open:${esc(a[2].id)}">فتح الصفقة</button></small></div></li>`).join('')}</ul>` : '<div class="empty">لا توجد تنبيهات.</div>'}</div>
  <div class="card" style="margin-top:16px"><h3>الصفقات</h3>${dealsTable(D)}</div>`;
}
function dealsTable(D) { return tbl(['الصفقة', 'المورد', 'الشركة', 'السيارات', 'القيمة', 'المرحلة', ''], D.map(d => { const x = d.x, s = stage(x), p = profit(x); return [esc(x.no), esc(x.supplier), esc(N.coName(d.company_id)), `${p.sold} / ${p.n} مباعة`, `<span class="num">${money(totCur(x))} ${esc(x.cur)}</span>`, tag(s[1], s[2]), `<button class="btn g" data-c="open:${esc(d.id)}">فتح</button>`]; }), 'لا توجد صفقات بعد. أضف أول صفقة من زر «صفقة جديدة».'); }
function dealsPage() {
  if (!N.DC.list) return loading('صفقات الاستيراد');
  const S = CAR.S, d = S.open && dealById(S.open);
  if (S.f && S.f.k === 'deal') return head(S.f.id ? 'تعديل بيانات الصفقة' : 'صفقة جديدة', 'بيانات العرض كما اتفقتم مع المورد. الخانات التي لا تعرفها بعد اتركها فارغة.') + dealForm();
  if (d) return dealView(d);
  const D = deals().filter(z => CAR.S.st === 'all' || stage(z.x)[0] === CAR.S.st);
  const STS = [['all', 'الكل'], ['offer', 'بانتظار الاعتماد'], ['adv', 'بانتظار الدفعة'], ['ship', 'قبل الشحن'], ['customs', 'في الطريق والتخليص'], ['sell', 'قيد البيع'], ['final', 'مستحق للمورد'], ['coll', 'بانتظار التحصيل'], ['done', 'جاهزة للإقفال'], ['closed', 'مقفلة']];
  return head('صفقات الاستيراد', 'كل صفقة: سيارات جديدة من مورد واحد، يُدفع له جزء مقدمًا والباقي بعد بيع الصفقة كلها.', canW() ? btn('new', 'صفقة جديدة') : '') + `<div class="chips" style="margin-bottom:12px">${STS.map(s => `<button data-c="st:${s[0]}" class="${CAR.S.st === s[0] ? 'on' : ''}">${s[1]}</button>`).join('')}</div><div class="card">${dealsTable(D)}</div>`;
}
function dealForm() { const f = CAR.S.f, v = f.v, co = N.COMPANIES.filter(c => N.allowedCos().includes(c[0])), B = f.bad || '', busy = CAR.S.busy === 'dsave';
  const mark = (id, h) => id === B ? h.replace('style="', 'aria-invalid="true" style="border-color:var(--bad);box-shadow:0 0 0 3px rgba(180,35,24,.12);') : h;
  const F = (label, id, h, hint, req, span) => `<label style="display:grid;gap:4px;align-content:start;font-size:13px;color:var(--mute)${span ? ';grid-column:1/-1' : ''}"><span>${label}${req ? ' <b style="color:var(--bad)">*</b>' : ''}</span>${mark(id, h)}${hint ? `<small style="font-size:12px;color:var(--mute);line-height:1.5">${hint}</small>` : ''}${id === B && f.err ? `<small style="font-size:12px;color:var(--bad);font-weight:600">${esc(f.err)}</small>` : ''}</label>`;
  const sec = (t, sub, h) => `<section style="padding:18px 0;border-top:1px solid var(--line)"><h3 style="margin:0 0 2px;font-size:16px">${t}</h3><p style="margin:0 0 14px;color:var(--mute);font-size:13px">${sub}</p>${grid(h)}</section>`;
  const sarCur = v.cur === 'SAR';
  return `<div class="card" id="c_form" style="padding-top:6px">
  ${f.err ? `<div role="alert" class="note" style="margin:14px 0 4px;border-color:var(--bad);color:var(--bad);font-weight:600">لم تُحفظ الصفقة: ${esc(f.err)}</div>` : ''}
  ${sec('بيانات الصفقة', 'الحقول المعلَّمة بـ * مطلوبة للحفظ، وباقي الحقول يمكن إكمالها لاحقًا من «تعديل البيانات».',
    F('الشركة المستوردة', 'c_co', sel('c_co', co.map(c => [c[0], c[1]]), v.co), '', 1) +
    F('رقم الصفقة', 'c_no', ip('c_no', v.no, 'text', 'autocomplete="off"'), 'رقم مرجعي داخلي لا يتكرر داخل الشركة.', 1) +
    F('اسم المورد', 'c_sup', ip('c_sup', v.supplier), '', 1) +
    F('دولة المنشأ', 'c_ctry', ip('c_ctry', v.country, 'text', 'list="c_ctryL"') + `<datalist id="c_ctryL">${['اليابان', 'كوريا الجنوبية', 'الصين', 'ألمانيا', 'الولايات المتحدة', 'الإمارات'].map(c => `<option value="${c}">`).join('')}</datalist>`, 'اكتب الدولة أو اخترها من القائمة.') +
    F('عملة الصفقة', 'c_cur', sel('c_cur', CURS, v.cur), 'العملة التي يُسعِّر بها المورد.', 1) +
    F('سعر الصرف التقديري', 'c_rate', ip('c_rate', sarCur ? '' : v.rate, 'number', (sarCur ? 'disabled ' : '') + 'min="0" dir="ltr"'), sarCur ? 'لا يلزم للريال السعودي.' : 'كم ريالًا تساوي الوحدة من العملة. للتقدير فقط، ويُسجَّل السعر الفعلي مع كل دفعة.'))}
  ${sec('الشروط والنسب', 'تُستخدم لحساب الدفعة المقدمة وتقدير التكلفة والتنبيه إذا لم يتحقق الفرق المستهدف.',
    F('نسبة الدفعة المقدمة للمورد %', 'c_adv', ip('c_adv', v.advPct, 'number', 'min="0" max="100" dir="ltr"'), 'من قيمة الصفقة، ويُسدَّد الباقي بعد بيع السيارات كلها.') +
    F('الفرق المستهدف عن سعر السوق %', 'c_gap', ip('c_gap', v.gapPct, 'number', 'min="0" max="100" dir="ltr"'), 'الفرق بين سعر السوق وتكلفة السيارة الواصلة.') +
    F('نسبة الرسوم الجمركية % (للتقدير)', 'c_cus', ip('c_cus', v.customsPct, 'number', 'min="0" dir="ltr"'), 'للتقدير قبل التخليص فقط؛ الرسوم الفعلية تُسجَّل من البيان الجمركي.') +
    F('تكاليف أخرى تقديرية لكل سيارة (ريال)', 'c_oth', ip('c_oth', v.estOther, 'number', 'min="0" dir="ltr"'), 'شحن وتأمين وتخليص ونقل، للتقدير فقط.') +
    F('أساس توزيع تكاليف الشحنة على السيارات', 'c_alloc', sel('c_alloc', [['value', 'حسب قيمة كل سيارة'], ['equal', 'بالتساوي بين السيارات']], v.alloc), 'يلزم قبل تسجيل أول تكلفة شحن أو جمارك.'))}
  ${sec('المتابعة والتنبيهات', 'تظهر التنبيهات في لوحة الاستيراد وصفحة الصفقة.',
    F('مهلة بيع الصفقة كلها', 'c_dl', ip('c_dl', v.deadline, 'date'), '') +
    F('تنبيه إذا بقيت السيارة دون بيع أكثر من (يوم)', 'c_slow', ip('c_slow', v.slowDays, 'number', 'min="1" dir="ltr"'), 'يُحسب من تاريخ استلام السيارات.') +
    F('ملاحظات العقد', 'c_note', `<textarea id="c_note" data-cf rows="2" style="${inp}">${esc(v.note || '')}</textarea>`, '', 0, 1))}
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding-top:16px;border-top:1px solid var(--line)">${btn('dsave', busy ? '<span class="spin"></span> جارٍ الحفظ…' : (f.id ? 'حفظ التعديلات' : 'حفظ الصفقة'), '', busy)}${btn('fx', 'إلغاء', 'g', busy)}<span style="color:var(--mute);font-size:13px">بعد الحفظ تُضاف السيارات بأرقام هياكلها يدويًا أو بقراءة فاتورة المورد.</span></div></div>`; }
const TABS = [['cars', 'السيارات'], ['flow', 'الدورة والدفعات'], ['docs', 'المستندات والتكاليف'], ['sales', 'البيع والتحصيل'], ['pl', 'الربح والقيود']];
function dealView(d) { const x = d.x, s = stage(x), AL = alerts(d), S = CAR.S, p = profit(x);
  return head('الصفقة ' + esc(x.no), esc(x.supplier) + (x.country ? ' — ' + esc(x.country) : '') + ' — ' + esc(N.coName(d.company_id)), btn('back', 'كل الصفقات', 'g') + (canW() && !x.closed ? btn('dedit', 'تعديل البيانات', 'g') : '')) + `
  <div class="grid k4">
   <div class="card kpi hero"><div class="l">المرحلة</div><div class="v" style="font-size:20px">${esc(s[1])}</div><div class="d">${p.sold} من ${p.n} سيارة مباعة</div></div>
   <div class="card kpi"><div class="l">قيمة الصفقة</div><div class="v num">${money(totCur(x))}</div><div class="d">${esc(x.cur || '')}</div></div>
   <div class="card kpi"><div class="l">الباقي للمورد بعد البيع</div><div class="v num">${money(remCur(x))}</div><div class="d">${esc(x.cur || '')} — دُفع مقدمًا ${money(advCur(x))}</div></div>
   <div class="card kpi"><div class="l">صافي الربح حتى الآن</div><div class="v num">${money(p.net)}</div><div class="d">ريال سعودي</div></div>
  </div>
  ${AL.length ? `<div class="card" style="margin-top:14px"><h3>تنبيهات الصفقة</h3><ul class="feed">${AL.map(a => `<li><div><span class="tag ${a[0]}">${a[0] === 'bad' ? 'عاجل' : 'تنبيه'}</span> ${esc(a[1])}</div></li>`).join('')}</ul></div>` : ''}
  <div class="chips" style="margin:16px 0 12px">${TABS.map(t => `<button data-c="tab:${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
  ${S.f && S.f.k !== 'deal' ? formCard(d) : ''}
  ${{ cars: carsTab, flow: flowTab, docs: docsTab, sales: salesTab, pl: plTab }[S.tab](d)}`; }
function carsTab(d) { const x = d.x, w = canW() && !x.closed;
  const rows = (x.cars || []).map(c => { const cost = x.own ? costOf(x, c) : estCost(x, c), g = gapOf(c.market, cost), low = n0(x.gapPct) && isFinite(g) && g * 100 < n0(x.gapPct);
    return [`<b dir="ltr">${esc(c.vin)}</b>`, esc([c.make, c.model].filter(Boolean).join(' ')), esc(c.year || ''), `<span class="num">${money(n0(c.price))} ${esc(x.cur)}</span>`, n0(c.market) ? n0(c.market) : '—', isFinite(cost) ? cost : '—', `${isFinite(g) ? tag(pct(g), low ? 'bad' : 'ok') : '—'}${x.own ? '' : `<small style="display:block;color:var(--mute)">${isFinite(cost) ? 'تقديري' : 'أدخل سعر الصرف التقديري لحساب التقدير'}</small>`}`, carSt(x, c), w && !x.approved ? `<button class="btn g" data-c="cdel:${esc(c.vin)}">حذف</button>` : '']; });
  return `<div class="card"><h3>سيارات الصفقة ${w && !x.approved ? `<span style="display:flex;gap:8px;flex-wrap:wrap">${btn('fcars', 'إضافة سيارات')}<label class="btn g" style="cursor:pointer">${CAR.S.busy === 'inv' ? '<span class="spin"></span> جارٍ القراءة…' : 'قراءة فاتورة المورد'}<input type="file" id="c_invFile" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv" hidden></label></span>` : ''}</h3>
  ${tbl(['رقم الهيكل', 'السيارة', 'سنة الصنع', 'سعر المورد', 'سعر السوق (ريال)', 'التكلفة الواصلة (ريال)', 'الفرق عن السوق', 'الحالة', ''], rows, 'لم تُضف سيارات بعد.')}
  <p style="color:var(--mute);font-size:13px;margin-bottom:0">الفرق عن السوق = (سعر السوق − التكلفة الواصلة) ÷ سعر السوق${n0(x.gapPct) ? '، والمستهدف ' + n0(x.gapPct) + '%' : '. لم يُحدَّد الفرق المستهدف لهذه الصفقة بعد'}. قبل انتقال الملكية تُحسب التكلفة تقديريًا من سعر الصرف ونسبة الجمارك والتكاليف التقديرية.${x.approved ? ' تُضاف السيارات وتُحذف قبل اعتماد الصفقة فقط.' : ''}</p></div>`; }
const carSt = (x, c) => c.coll ? tag('مُحصَّلة', 'ok') : c.sale ? tag('مباعة — بانتظار التحصيل', 'warn') : x.recv ? tag('متاحة للبيع', 'ok') : x.own ? tag('في الطريق أو التخليص') : tag('قبل الشحن');
function flowTab(d) { const x = d.x, s = stage(x)[0], w = canW() && !x.closed, sold = (x.cars || []).length && (x.cars || []).every(c => c.sale);
  const step = (done, t, sub, act) => `<li><div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap;justify-content:space-between;width:100%"><div><span class="tag ${done ? 'ok' : ''}">${done ? 'تم' : 'لم يتم'}</span> <b>${t}</b><small>${sub}</small></div>${act || ''}</div></li>`;
  const pays = (x.pays || []).map((p, i) => [p.kind === 'adv' ? 'دفعة مقدمة' : 'سداد الباقي بعد البيع', esc(p.date), `<span class="num">${money(n0(p.amt))} ${esc(x.cur)}</span>`, n0(p.sar), esc(accN(p.pay)), (p.je ? tag('قيد مسجّل', 'ok') : '') + ' ' + (p.file ? fileA(p.file) : tag('بلا إشعار', 'warn')) + ' ' + btn('pvou:' + i, 'سند صرف', 'g')]);
  return `<div class="card"><h3>دورة الصفقة</h3><ul class="feed">
   ${step(!!x.approved, 'اعتماد الصفقة', x.approved ? 'اعتمدها ' + esc(x.approved.by) + ' في ' + esc(x.approved.date) : 'يعتمدها المدير بعد مراجعة السيارات والفرق عن سعر السوق.', !x.approved && canA() && (x.cars || []).length ? btn('approve', 'اعتماد الصفقة') : '')}
   ${step(!!x.contract, 'عقد المورد', x.contract ? 'مرفوع: ' + esc(x.contract.name) + ' ' + fileA(x.contract) : 'ارفع العقد الموقّع مع المورد ليُحفظ مع الصفقة.', w ? fileIn('c_ctrFile', x.contract ? 'استبدال العقد' : 'رفع العقد') : '')}
   ${step(advCur(x) > 0, 'الدفعة المقدمة للمورد', advCur(x) ? 'دُفع ' + money(advCur(x)) + ' ' + esc(x.cur) + ' (' + money(advSar(x)) + ' ريال)' : (n0(x.advPct) ? 'النسبة المتفق عليها ' + n0(x.advPct) + '% = ' + money(totCur(x) * n0(x.advPct) / 100) + ' ' + esc(x.cur) : 'أدخل نسبة الدفعة المقدمة في بيانات الصفقة.'), w && x.approved && !x.own ? btn('fadv', 'تسجيل الدفعة المقدمة') : '')}
   ${step((x.docs || []).some(dc => dc.kind === 'saber'), 'شهادة المطابقة (سابر)', 'تُرفع من تبويب «المستندات والتكاليف».', '')}
   ${step(!!x.own, 'الشحن وانتقال الملكية', x.own ? 'شُحنت في ' + esc(x.own.date) + (x.own.bl ? ' — بوليصة ' + esc(x.own.bl) : '') + ' بسعر صرف ' + esc(x.own.rate) : 'عند الشحن تدخل السيارات مخزون الشركة بكامل ثمنها، ويُسجَّل الباقي التزامًا للمورد.', w && advCur(x) > 0 && !x.own ? btn('fown', 'تسجيل الشحن') : '')}
   ${step((x.docs || []).some(dc => dc.kind === 'decl'), 'التخليص الجمركي', 'البيان الجمركي من فسح، وفواتير المخلص والرسوم تُرفع من تبويب «المستندات والتكاليف».', '')}
   ${step(!!x.recv, 'الاستلام والتجهيز', x.recv ? 'استُلمت في ' + esc(x.recv.date) + (x.recv.card ? ' — البطاقة الجمركية ' + esc(x.recv.card) : '') : 'بعد الفسح تُستلم السيارات وتصبح متاحة للبيع.', w && x.own && !x.recv ? btn('frecv', 'تسجيل الاستلام') : '')}
   ${step(sold, 'بيع سيارات الصفقة كلها للمعارض', (x.cars || []).filter(c => c.sale).length + ' من ' + (x.cars || []).length + ' مباعة.', '')}
   ${step(remCur(x) <= 0.005 && advCur(x) > 0, 'سداد الباقي للمورد', sold ? 'مستحق الآن: ' + money(remCur(x)) + ' ' + esc(x.cur) : 'يُسدَّد مرة واحدة بعد بيع سيارات الصفقة كلها.', w && sold && remCur(x) > 0.005 ? btn('porder', 'طباعة أمر السداد', 'g') + ' ' + btn('ffinal', 'تسجيل السداد للمورد') : '')}
   ${step(!!x.closed, 'إقفال الصفقة واحتساب الربح', x.closed ? 'أُقفلت في ' + esc(x.closed.date) : 'بعد البيع والتحصيل وسداد المورد.', canA() && s === 'done' ? btn('close', 'إقفال الصفقة') : '')}
  </ul></div>
  <div class="card" style="margin-top:16px"><h3>دفعات المورد</h3>${tbl(['النوع', 'التاريخ', 'المبلغ', 'بالريال', 'من حساب', ''], pays, 'لا توجد دفعات بعد.')}</div>`; }
function docsTab(d) { const x = d.x, w = canW() && !x.closed;
  const rows = (x.docs || []).map(dc => [esc(kindName(dc.kind)), esc(dc.no || ''), esc(dc.date || ''), esc(dc.party || ''), hasAmt(dc.kind) ? docSar(x, dc) : '—', hasAmt(dc.kind) ? docVatSar(x, dc) : '—', esc(dc.vins && dc.vins.length ? dc.vins.length + ' سيارة' : (isCost(dc.kind) ? 'كل السيارات' : '—')), (dc.je ? tag('قيد مسجّل', 'ok') : hasAmt(dc.kind) ? tag('بلا قيد', 'warn') : tag('محفوظ')) + ' ' + fileA(dc.file), w ? `<button class="btn g" data-c="ddel:${esc(dc.id)}">إلغاء</button>` : '']);
  return `<div class="card"><h3>المستندات والتكاليف ${w ? `<span style="display:flex;gap:8px;flex-wrap:wrap">${btn('fdoc', 'إضافة مستند')}<label class="btn g" style="cursor:pointer">${CAR.S.busy === 'doc' ? '<span class="spin"></span> جارٍ القراءة…' : 'رفع مستند وقراءته آليًا'}<input type="file" id="c_docFile" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv" hidden></label></span>` : ''}</h3>
  ${tbl(['النوع', 'الرقم', 'التاريخ', 'الجهة', 'المبلغ (ريال)', 'الضريبة (ريال)', 'يخص', 'القيد والملف', ''], rows, 'لا توجد مستندات بعد.')}
  <p style="color:var(--mute);font-size:13px;margin-bottom:0">ارفع فاتورة الشحن أو التأمين أو المخلص أو البيان الجمركي أو إشعار البنك، فيقرؤها النظام ويقترح نوعها ومبلغها والسيارات التي تخصها والقيد، ثم تراجعها وتعتمدها. ${x.alloc ? 'توزيع التكاليف على السيارات: ' + (x.alloc === 'equal' ? 'بالتساوي.' : 'حسب قيمة كل سيارة.') : '<b>لم يُحدَّد أساس توزيع التكاليف على السيارات بعد</b> — حدّده من «تعديل البيانات» قبل تسجيل أي تكلفة.'}</p></div>`; }
function salesTab(d) { const x = d.x, w = canW() && !x.closed;
  const rows = (x.cars || []).map(c => [`<b dir="ltr">${esc(c.vin)}</b>`, esc([c.make, c.model].filter(Boolean).join(' ')), c.sale ? esc(c.sale.showroom) : '—', c.sale ? esc(c.sale.date) : '—', c.sale ? n0(c.sale.net) : '—', c.sale && n0(c.sale.retail) ? n0(c.sale.retail) : '—', c.sale ? n0(c.sale.net) - costOf(x, c) : '—', carSt(x, c) + (c.sale ? (c.xfer ? ' ' + tag('نُقلت الملكية', 'ok') : ' ' + tag('الملكية لم تُنقل', 'warn')) : ''), (c.sale && c.sale.sid ? btn('pinv:' + c.vin, 'طباعة الفاتورة', 'g') + ' ' : '') + (w ? (!c.sale && x.recv ? btn('fsale:' + c.vin, 'بيع لمعرض') : (c.sale && !c.coll ? btn('fcoll:' + c.vin, 'تسجيل التحصيل', 'g') + ' ' : '') + (c.sale && !c.xfer ? btn('fxfer:' + c.vin, 'نقل الملكية', 'g') : '')) : '')]);
  return `<div class="card"><h3>البيع للمعارض والتحصيل ${w && (x.cars || []).some(c => c.sale && !c.coll) ? fileIn('c_bankFile', 'رفع إشعار البنك ومطابقته') : ''}</h3>${x.recv ? '' : '<div class="note">البيع يبدأ بعد تسجيل استلام السيارات من تبويب «الدورة والدفعات».</div>'}
  ${tbl(['رقم الهيكل', 'السيارة', 'المعرض', 'تاريخ البيع', 'سعر البيع للمعرض (قبل الضريبة)', 'سعر المعرض للعميل (للمقارنة)', 'ربح السيارة', 'الحالة', ''], rows)}</div>`; }
function plTab(d) { const x = d.x, p = profit(x), A = cfg(d.company_id).acc || {}, J = (N.DC.list || []).filter(r => r.erp === 'je' && !r.void && r.x && r.x.car === d.id).sort((a, b) => String(a.x.date).localeCompare(String(b.x.date)));
  return `<div class="card"><h3>ربح الصفقة (ريال سعودي)</h3>${tbl(['البند', 'المبلغ'], [['إيرادات السيارات المباعة (قبل الضريبة)', p.rev], ['تكلفة السيارات المباعة الواصلة', p.cost], ['<b>مجمل الربح</b>', p.gross], ['فروق أسعار الصرف (خسارة +)', p.fx], ['المصاريف البنكية', p.fees], ['<b>صافي ربح الصفقة</b>', p.net]])}
  <p style="color:var(--mute);font-size:13px">${p.rev ? 'هامش صافي الربح على المبيعات: ' + pct(p.net / p.rev) + '.' : ''} ${wafeqNote(d.company_id)}</p></div>
  <div class="card" style="margin-top:16px"><h3>فواتير البيع للمعارض</h3>${(() => { const I = (N.DC.list || []).filter(r => r.erp === 'sale' && !r.void && r.x && r.x.car === d.id); return tbl(['الفاتورة', 'التاريخ', 'المعرض', 'قبل الضريبة', 'الضريبة', 'المتبقي', ''], I.map(r => [esc(r.x.no), esc(r.x.date), esc(r.x.party), n0(r.x.net), n0(r.x.vat), N.erp.payInfo(r.x).bal, btn('pinv:' + (r.x.vin || ''), 'طباعة', 'g')]), 'لا توجد فواتير بيع بعد.'); })()}</div>
  <div class="card" style="margin-top:16px"><h3>قيود الصفقة المعتمدة</h3>${J.length ? J.map(r => `<div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px"><b>${esc(r.x.date)} — ${esc(r.x.desc)}</b>${tbl(['الحساب', 'مدين', 'دائن'], r.x.lines.map(l => [lineAcc(l), n0(l.d) || '', n0(l.c) || '']))}</div>`).join('') : '<div class="empty">لا توجد قيود بعد.</div>'}
  ${ROLES.some(r => !A[r[0]]) ? `<div class="note">بعض حسابات الاستيراد لم تُختر بعد لهذه الشركة، ولن تُعتمد القيود حتى تختارها من صفحة «حسابات الاستيراد».</div>` : ''}</div>`; }

// ---------- نماذج الأحداث ----------
function formCard(d) { const x = d.x, f = CAR.S.f, v = f.v, A = cfg(d.company_id).acc || {}, fx = x.cur !== 'SAR';
  let body = '', ttl = '';
  if (f.k === 'cars') { ttl = 'إضافة سيارات';
    body = `<div class="scroll"><table><thead><tr><th>رقم الهيكل (17 خانة)</th><th>الماركة</th><th>الطراز</th><th>سنة الصنع</th><th>اللون</th><th>سعر المورد (${esc(x.cur)})</th><th>سعر السوق في السعودية (ريال)</th></tr></thead><tbody>${v.rows.map((r, i) => `<tr>${['vin', 'make', 'model', 'year', 'color', 'price', 'market'].map(k => `<td><input id="c_r${i}_${k}" data-cf value="${esc(r[k] == null ? '' : r[k])}" style="${inp};min-width:${k === 'vin' ? 190 : 90}px" ${k === 'vin' ? 'dir="ltr"' : ''} ${['price', 'market', 'year'].includes(k) ? 'inputmode="decimal"' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div style="margin-top:10px">${btn('rowadd', 'سطر جديد', 'g')}</div>`; }
  const payFile = () => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">${fileIn('c_payFile', v.fileObj ? 'استبدال إشعار التحويل' : 'رفع إشعار التحويل وقراءته')}${v.fileObj ? fileA(v.fileObj) + ' <span style="color:var(--mute);font-size:13px">' + esc(v.fileObj.name) + '</span>' : '<span style="color:var(--mute);font-size:13px">يقرأ النظام المبلغ والتاريخ والمرجع من الإشعار، وتراجعها قبل الاعتماد.</span>'}</div>`;
  if (f.k === 'adv' || f.k === 'final' || f.k === 'coll') body = payFile();
  if (f.k === 'adv') { ttl = 'الدفعة المقدمة للمورد'; body += grid(fl('تاريخ التحويل', ip('c_date', v.date, 'date')) + fl(`المبلغ (${esc(x.cur)})`, ip('c_amt', v.amt, 'number')) + (fx ? fl('سعر الصرف الفعلي في التحويل', ip('c_rate', v.rate, 'number')) : '') + fl('حُوِّل من حساب', acc('c_pay', ['A', 'L'], v.pay || A.bank)) + fl('رقم الحوالة أو المرجع', ip('c_ref', v.ref))); }
  else if (f.k === 'own') { ttl = 'تسجيل الشحن وانتقال الملكية'; body = grid(fl('تاريخ الشحن', ip('c_date', v.date, 'date')) + fl('رقم بوليصة الشحن', ip('c_bl', v.bl)) + (fx ? fl('سعر الصرف يوم الشحن', ip('c_rate', v.rate, 'number')) : '')); }
  else if (f.k === 'recv') { ttl = 'تسجيل استلام السيارات وفحص حالتها'; body = grid(fl('تاريخ الاستلام', ip('c_date', v.date, 'date')) + fl('رقم البطاقة الجمركية أو المرجع', ip('c_card', v.card))) +
    `<h4 style="margin:14px 0 6px">فحص حالة كل سيارة عند الاستلام</h4>` + tbl(['رقم الهيكل', 'السيارة', 'الحالة', 'ملاحظات الفحص'], (x.cars || []).map((c, i) => [`<b dir="ltr">${esc(c.vin)}</b>`, esc([c.make, c.model].filter(Boolean).join(' ')), sel('c_cond' + i, [['ok', 'سليمة'], ['issue', 'بها ملاحظات']], v['cond' + i]), ip('c_cnote' + i, v['cnote' + i])])); }
  else if (f.k === 'xfer') { ttl = 'نقل ملكية السيارة ' + f.vin + ' للمعرض'; body = grid(fl('تاريخ نقل الملكية', ip('c_date', v.date, 'date')) + fl('رقم العملية أو المرجع', ip('c_ref', v.ref)) + fl('ملاحظات', ip('c_note', v.note))); }
  else if (f.k === 'doc') { ttl = 'مستند الصفقة'; const opts = (x.cars || []).map(c => [c.vin, c.vin + ' — ' + [c.make, c.model].filter(Boolean).join(' ')]);
    body = (v.read ? `<div class="note">قرأ النظام «${esc(v.file || '')}»: ${esc(v.read)} — راجع البيانات قبل الاعتماد.</div>` : '') + `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0 12px">${v.fileObj ? fileA(v.fileObj) + ' <span style="color:var(--mute);font-size:13px">' + esc(v.fileObj.name) + ' محفوظ مع المستند</span>' : fileIn('c_dAtt', 'إرفاق الملف')}${v.upErr ? '<span style="color:var(--bad);font-size:13px">' + esc(v.upErr) + '</span>' : ''}</div>` + grid(fl('نوع المستند', sel('c_kind', KINDS, v.kind)) + fl('رقم المستند', ip('c_dno', v.no)) + fl('التاريخ', ip('c_date', v.date, 'date')) + fl('الجهة المُصدِرة', ip('c_party', v.party)) +
      fl('المبلغ قبل الضريبة', ip('c_net', v.net, 'number')) + fl('الضريبة', ip('c_vat', v.vat, 'number')) + fl('العملة', sel('c_dcur', CURS, v.cur)) + fl('سعر الصرف (إن لم تكن ريالًا)', ip('c_drate', v.rate, 'number')) + fl('سُدِّد من حساب أو مستحق لـ', acc('c_pay', ['A', 'L'], v.pay || A.bank)) +
      fl('يخص السيارات (اتركه فارغًا لكل السيارات)', `<select id="c_vins" data-cf multiple size="${Math.min(6, Math.max(2, opts.length))}" style="${inp}">${opts.map(o => `<option value="${esc(o[0])}" ${(v.vins || []).includes(o[0]) ? 'selected' : ''} dir="ltr">${esc(o[1])}</option>`).join('')}</select>`, 1)); }
  else if (f.k === 'sale') { ttl = 'بيع السيارة ' + f.vin + ' لمعرض'; body = grid(fl('اسم المعرض', ip('c_show', v.showroom, 'text', 'list="c_showL"') + `<datalist id="c_showL">${[...new Set(all().flatMap(r => (r.x.cars || []).map(c => c.sale && c.sale.showroom).filter(Boolean)))].map(s => `<option value="${esc(s)}">`).join('')}</datalist>`) + fl('تاريخ البيع', ip('c_date', v.date, 'date')) + fl('سعر البيع للمعرض قبل الضريبة (ريال)', ip('c_net', v.net, 'number')) + fl('نسبة ضريبة القيمة المضافة', sel('c_vr', [['15', '15%'], ['0', 'بدون ضريبة']], v.vatRate)) + fl('رقم الفاتورة (يُرقَّم تلقائيًا إن تُرك فارغًا)', ip('c_inv', v.inv)) + fl('تاريخ استحقاق التحصيل', ip('c_due', v.due, 'date')) + fl('سعر المعرض للعميل (للمقارنة)', ip('c_retail', v.retail, 'number'))); }
  else if (f.k === 'coll') { ttl = 'تحصيل ثمن السيارة ' + f.vin; body += grid(fl('تاريخ التحصيل', ip('c_date', v.date, 'date')) + fl('المبلغ المحصّل (ريال شامل الضريبة)', ip('c_amt', v.amt, 'number')) + fl('أُودِع في حساب', acc('c_pay', ['A'], v.pay || A.bank))); }
  else if (f.k === 'final') { ttl = 'سداد الباقي للمورد'; body += grid(fl('تاريخ السداد', ip('c_date', v.date, 'date')) + fl(`المبلغ (${esc(x.cur)})`, ip('c_amt', v.amt, 'number')) + (fx ? fl('سعر الصرف الفعلي في التحويل', ip('c_rate', v.rate, 'number')) : '') + fl('حُوِّل من حساب', acc('c_pay', ['A', 'L'], v.pay || A.bank)) + fl('رقم الحوالة أو المرجع', ip('c_ref', v.ref))); }
  const pv = f.pv ? `<div style="margin-top:14px"><b>القيد المقترح</b><p style="color:var(--mute);font-size:13px;margin:4px 0 8px">${esc(f.pv.why)}</p>${tbl(['الحساب', 'مدين', 'دائن'], f.pv.lines.map(l => [lineAcc(l), l.d || '', l.c || '']))}</div>` : '';
  const needJe = ['adv', 'own', 'sale', 'coll', 'final'].includes(f.k) || (f.k === 'doc' && hasAmt(v.kind));
  return `<div class="card" id="c_form" style="margin-bottom:16px;border-color:var(--p)"><h3>${esc(ttl)}</h3>${f.info ? `<div class="note" style="margin-bottom:12px">${esc(f.info)}</div>` : ''}${body}${f.err ? `<div class="note" style="margin-top:12px;color:var(--bad)">${esc(f.err)}</div>` : ''}${pv}
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${needJe ? (f.pv ? btn('fsave', 'اعتماد القيد والحفظ') + btn('fpv', 'تحديث المعاينة', 'g') : btn('fpv', 'معاينة القيد')) : btn('fsave', 'حفظ')}${btn('fx', 'إلغاء', 'g')}</div></div>`; }
function grab() { const f = CAR.S.f; if (!f) return; const v = f.v, g = id => { const e = $(id); return e ? e.value : undefined; }, set = (k, id) => { const z = g(id); if (z !== undefined) v[k] = z; };
  if (f.k === 'deal') { [['co', 'c_co'], ['no', 'c_no'], ['supplier', 'c_sup'], ['country', 'c_ctry'], ['cur', 'c_cur'], ['rate', 'c_rate'], ['advPct', 'c_adv'], ['gapPct', 'c_gap'], ['customsPct', 'c_cus'], ['estOther', 'c_oth'], ['deadline', 'c_dl'], ['slowDays', 'c_slow'], ['alloc', 'c_alloc'], ['note', 'c_note']].forEach(a => set(...a)); return; }
  if (f.k === 'cars') { v.rows.forEach((r, i) => ['vin', 'make', 'model', 'year', 'color', 'price', 'market'].forEach(k => { const z = g('c_r' + i + '_' + k); if (z !== undefined) r[k] = z; })); return; }
  [['date', 'c_date'], ['amt', 'c_amt'], ['rate', 'c_rate'], ['pay', 'c_pay'], ['ref', 'c_ref'], ['bl', 'c_bl'], ['card', 'c_card'], ['kind', 'c_kind'], ['no', 'c_dno'], ['party', 'c_party'], ['net', 'c_net'], ['vat', 'c_vat'], ['cur', 'c_dcur'], ['showroom', 'c_show'], ['vatRate', 'c_vr'], ['inv', 'c_inv'], ['retail', 'c_retail']].forEach(a => set(...a));
  set('due', 'c_due'); set('note', 'c_note');
  if (f.k === 'recv') (CAR.S.open && dealById(CAR.S.open) ? dealById(CAR.S.open).x.cars : []).forEach((c, i) => { set('cond' + i, 'c_cond' + i); set('cnote' + i, 'c_cnote' + i); });
  if (f.k === 'doc') { const r = g('c_drate'); if (r !== undefined) v.rate = r; const s = $('c_vins'); if (s) v.vins = [...s.selectedOptions].map(o => o.value); }
}
// التحقق قبل المعاينة والحفظ
function check(d) { const x = d.x, f = CAR.S.f, v = f.v, fx = x.cur !== 'SAR';
  const req = (c, m) => { if (!c) throw new Error(m); };
  if (f.k === 'cars') { const seen = new Set((x.cars || []).map(c => c.vin)); v.rows.filter(r => Object.values(r).some(z => String(z || '').trim())).forEach((r, i) => { const vin = String(r.vin || '').trim().toUpperCase(); req(/^[A-HJ-NPR-Z0-9]{17}$/.test(vin), `السطر ${i + 1}: رقم الهيكل يجب أن يكون 17 خانة من الحروف اللاتينية والأرقام (بدون I وO وQ)`); req(!seen.has(vin), `رقم الهيكل ${vin} مكرر`); seen.add(vin); req(n0(r.price) > 0, `السطر ${i + 1}: أدخل سعر المورد`); }); return; }
  req(okDate(v.date), 'أدخل التاريخ');
  if (f.k === 'adv' || f.k === 'final') { req(n0(v.amt) > 0, 'أدخل المبلغ'); if (fx) req(n0(v.rate) > 0, 'أدخل سعر الصرف الفعلي'); req(v.pay, 'اختر الحساب الذي حُوِّل منه المبلغ'); if (f.k === 'final') req(n0(v.amt) <= remCur(x) + 0.005, 'المبلغ أكبر من الباقي للمورد (' + money(remCur(x)) + ')'); if (f.k === 'adv') req(n0(v.amt) <= totCur(x) - advCur(x) + 0.005, 'المبلغ أكبر من قيمة الصفقة'); }
  if (f.k === 'own') { if (fx) req(n0(v.rate) > 0, 'أدخل سعر الصرف يوم الشحن'); req((x.cars || []).length, 'أضف السيارات أولًا'); }
  if (f.k === 'doc') { req(v.kind, 'اختر نوع المستند'); if (hasAmt(v.kind)) { req(n0(v.net) > 0, 'أدخل المبلغ قبل الضريبة'); req(v.cur, 'اختر العملة'); if (v.cur !== 'SAR') req(n0(v.rate) > 0, 'أدخل سعر الصرف'); req(v.pay, 'اختر الحساب الذي سُدِّد منه المستند أو المستحق له'); if (isCost(v.kind)) { req(x.alloc, 'حدّد أساس توزيع التكاليف على السيارات من «تعديل البيانات» أولًا'); req((x.cars || []).length, 'أضف السيارات أولًا'); } } }
  if (f.k === 'sale') { req(String(v.showroom || '').trim(), 'أدخل اسم المعرض'); req(n0(v.net) > 0, 'أدخل سعر البيع للمعرض'); req(v.vatRate !== '' && v.vatRate != null, 'اختر نسبة الضريبة'); }
  if (f.k === 'coll') { req(n0(v.amt) > 0, 'أدخل المبلغ المحصّل'); req(v.pay, 'اختر الحساب الذي أُودِع فيه المبلغ'); const c = (x.cars || []).find(z => z.vin === f.vin), r = c && c.sale && c.sale.sid && (N.DC.list || []).find(z => z.id === c.sale.sid); if (r) req(n0(v.amt) <= N.erp.payInfo(r.x).bal + 0.005, 'المبلغ أكبر من المتبقي على فاتورة البيع (' + money(N.erp.payInfo(r.x).bal) + ')'); }
  if (f.k === 'recv') (x.cars || []).forEach((c, i) => req(v['cond' + i], 'حدّد حالة السيارة ' + c.vin + ' عند الاستلام'));
}
function preview(d) { const f = CAR.S.f, v = f.v, x = d.x, A = cfg(d.company_id).acc || {};
  if (f.k === 'doc') return propose('doc', x, { ...v, rate: v.cur === 'SAR' ? 1 : v.rate }, A);
  if (f.k === 'own') return propose('own', x, { rate: x.cur === 'SAR' ? 1 : v.rate }, A);
  const car = f.vin && (x.cars || []).find(z => z.vin === f.vin); return propose(f.k, x, { ...v, vin: f.vin, sid: car && car.sale ? car.sale.sid || '' : '' }, A); }
async function commit(d) { const f = CAR.S.f, v = f.v, x = JSON.parse(JSON.stringify(d.x)), co = d.company_id; let pv = null, je = '';
  if (['adv', 'own', 'sale', 'coll', 'final'].includes(f.k) || (f.k === 'doc' && hasAmt(v.kind))) pv = preview(d);
  const desc = t => t + ' — صفقة ' + x.no + (x.supplier ? ' (' + x.supplier + ')' : '');
  if (f.k === 'cars') { const add = v.rows.filter(r => String(r.vin || '').trim()).map(r => ({ vin: r.vin.trim().toUpperCase(), make: (r.make || '').trim(), model: (r.model || '').trim(), year: (r.year || '').trim(), color: (r.color || '').trim(), price: d2(n0(r.price)), market: n0(r.market) ? d2(n0(r.market)) : '' })); x.cars = [...(x.cars || []), ...add]; await putDeal(d, x, 'إضافة ' + add.length + ' سيارة للصفقة ' + x.no); return 'أُضيفت ' + add.length + ' سيارة.'; }
  if (f.k === 'adv') { je = await postJe(d, v.date, desc('دفعة مقدمة للمورد'), pv.lines, v.ref); x.pays = [...(x.pays || []), { kind: 'adv', date: v.date, amt: d2(n0(v.amt)), rate: x.cur === 'SAR' ? 1 : n0(v.rate), sar: pv.sar, pay: v.pay, ref: v.ref || '', file: v.fileObj || null, je }]; }
  if (f.k === 'own') { je = await postJe(d, v.date, desc('انتقال ملكية السيارات عند الشحن'), pv.lines, v.bl); x.own = { date: v.date, bl: v.bl || '', rate: x.cur === 'SAR' ? 1 : n0(v.rate), je }; }
  if (f.k === 'recv') { x.recv = { date: v.date, card: v.card || '' }; x.cars.forEach((c, i) => { c.check = { st: v['cond' + i], note: (v['cnote' + i] || '').trim(), date: v.date }; }); }
  if (f.k === 'xfer') { const c = x.cars.find(z => z.vin === f.vin); c.xfer = { date: v.date, ref: (v.ref || '').trim(), note: (v.note || '').trim() }; }
  if (f.k === 'doc') { const dc = { id: uid('dc'), kind: v.kind, no: v.no || '', date: v.date, party: v.party || '', net: hasAmt(v.kind) ? d2(n0(v.net)) : 0, vat: hasAmt(v.kind) ? d2(n0(v.vat)) : 0, cur: v.cur || 'SAR', rate: v.cur === 'SAR' ? 1 : n0(v.rate), vins: v.vins || [], pay: v.pay || '', file: v.fileObj || null, fname: v.file || '', read: v.read || '' };
    if (pv) dc.je = await postJe(d, v.date, desc(kindName(v.kind) + (v.party ? ' — ' + v.party : '')), pv.lines, v.no); x.docs = [...(x.docs || []), dc]; }
  if (f.k === 'sale') { const c = x.cars.find(z => z.vin === f.vin), A = cfg(co).acc || {}, show = v.showroom.trim(), no = (v.inv || '').trim() || N.erp.nextNo('sale', co, 'INV');
    if ((N.DC.list || []).some(z => z.erp === 'sale' && !z.void && z.company_id === co && z.x && z.x.no === no)) throw new Error('رقم الفاتورة ' + no + ' مستخدم من قبل');
    const inv = await N.erp.saveSale(co, { no, party: show, desc: 'سيارة ' + [c.make, c.model, c.year].filter(Boolean).join(' ') + ' — رقم الهيكل ' + c.vin, date: v.date, due: v.due || v.date, cur: 'SAR', net: pv.net, vat: pv.vat, vatRate: n0(v.vatRate), acc: A.rev, cc: '', pays: [], car: d.id, vin: c.vin });
    je = await postJe(d, v.date, desc('تكلفة السيارة المبيعة ' + f.vin), pv.cogs, no);
    c.sale = { showroom: show, date: v.date, due: v.due || v.date, net: pv.net, vatRate: n0(v.vatRate), vat: pv.vat, retail: n0(v.retail) || '', inv: no, sid: inv.id, cost: costOf(d.x, d.x.cars.find(z => z.vin === f.vin)), je }; }
  if (f.k === 'coll') { const c = x.cars.find(z => z.vin === f.vin);
    if (c.sale.sid) { const r = (N.DC.list || []).find(z => z.id === c.sale.sid); if (!r) throw new Error('تعذّر العثور على فاتورة البيع'); await N.erp.addPay(r, { date: v.date, amt: d2(n0(v.amt)), acc: v.pay }); }
    else je = await postJe(d, v.date, desc('تحصيل ثمن السيارة ' + f.vin + ' من ' + c.sale.showroom), pv.lines);
    c.coll = { date: v.date, amt: d2(n0(v.amt)), pay: v.pay, sid: c.sale.sid || '', file: v.fileObj || null, je }; }
  if (f.k === 'final') { je = await postJe(d, v.date, desc('سداد الباقي للمورد بعد بيع الصفقة'), pv.lines, v.ref); x.pays = [...(x.pays || []), { kind: 'final', date: v.date, amt: d2(n0(v.amt)), rate: x.cur === 'SAR' ? 1 : n0(v.rate), sar: pv.sar, pay: v.pay, ref: v.ref || '', file: v.fileObj || null, je }]; }
  await putDeal(d, x, { adv: 'دفعة مقدمة', own: 'شحن وانتقال ملكية', recv: 'استلام', xfer: 'نقل ملكية سيارة ' + f.vin, doc: 'مستند ' + kindName(v.kind), sale: 'بيع سيارة ' + f.vin, coll: 'تحصيل سيارة ' + f.vin, final: 'سداد باقي المورد' }[f.k] + ' — صفقة ' + x.no);
  return f.k === 'sale' ? 'صدرت فاتورة البيع ' + x.cars.find(z => z.vin === f.vin).sale.inv + ' وسُجّلت تكلفة السيارة. اطبع الفاتورة من تبويب «البيع والتحصيل».' : pv ? 'سُجِّل القيد في دفاتر ' + N.coName(co) + '.' : 'حُفظ.'; }

// ---------- قراءة المستندات ----------
const GUESS = [['customs', /جمرك|رسوم جمركية|customs duty|بيان جمركي.*رسوم/i], ['clear', /تخليص|مخلص|clearance|broker/i], ['ship', /شحن|freight|shipping|ocean|بحري/i], ['ins', /تأمين|insurance/i], ['port', /ميناء|موانئ|port|فحص|inspection/i], ['inland', /نقل|سطحة|transport|trucking/i], ['saber', /سابر|saber|مطابقة|conformity/i], ['bl', /بوليصة|bill of lading|\bB\/L\b/i], ['decl', /بيان|declaration|فسح/i], ['card', /بطاقة جمركية|customs card/i], ['bankfee', /عمولة|bank charge|swift|تحويل بنكي/i], ['supinv', /proforma|commercial invoice|فاتورة تجارية|فاتورة المورد/i]];
export const guessKind = r => { const t = [r.type, r.summary, r.party, (r.lines || []).map(l => l.desc).join(' ')].join(' '); for (const [k, re] of GUESS) if (re.test(t)) return k; return ''; };
const WISH = 'هذا المستند يخص صفقة استيراد سيارات جديدة إلى السعودية. حدّد نوعه بدقة (فاتورة المورد، بوليصة شحن، فاتورة شحن، تأمين، بيان جمركي، رسوم جمركية، فاتورة مخلص جمركي، رسوم ميناء، نقل، إشعار بنكي، شهادة مطابقة سابر)، واذكر في الملخص أرقام هياكل السيارات (VIN) كاملة إن وردت، والعملة والمبلغ قبل الضريبة والضريبة.';
const keep = async (file, d) => { try { return [await N.upload(file, 'cars/' + d.id), '']; } catch (e) { return [null, 'لم يُحفظ الملف نفسه: ' + (e.message || e.code || 'خطأ')]; } };
async function attachDoc(d, file) { grab(); CAR.S.busy = 'c_dAtt'; N.render(); const [fo, er] = await keep(file, d); if (CAR.S.f) { CAR.S.f.v.fileObj = fo; CAR.S.f.v.upErr = er; CAR.S.f.v.file = file.name; } CAR.S.busy = ''; N.render(); }
async function saveContract(d, file) { CAR.S.busy = 'c_ctrFile'; N.render(); const [fo, er] = await keep(file, d); if (fo) { await putDeal(d, { ...d.x, contract: fo }, 'رفع عقد المورد — صفقة ' + d.x.no); CAR.S.msg = 'حُفظ عقد المورد مع الصفقة.'; } else CAR.S.msg = er; CAR.S.busy = ''; N.render(); }
const sameName = (a, b) => { const z = s => N.nm(s).replace(/[^\p{L}\p{N}]/gu, ''); a = z(a); b = z(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
async function readPay(d, file) { grab(); CAR.S.busy = 'c_payFile'; N.render();
  const [res, kept] = await Promise.all([N.aiRead(file, 'إشعار تحويل بنكي أو إيداع: استخرج المبلغ والعملة وتاريخ العملية ورقم المرجع واسم المحوِّل والمستفيد.').catch(e => ({ __err: e.message || 'تعذّرت القراءة' })), keep(file, d)]), f = CAR.S.f;
  if (f) { const v = f.v; v.fileObj = kept[0]; v.file = file.name; if (res.__err) f.info = 'رُفع الإشعار لكن تعذّرت قراءته: ' + res.__err; else { const amt = n0(res.total) || n0(res.subtotal), dt = String(res.date || '').slice(0, 10); if (amt > 0) v.amt = d2(amt); if (okDate(dt)) v.date = dt; if (res.doc_no) v.ref = res.doc_no; f.pv = null; f.info = (kept[1] ? kept[1] + ' — ' : '') + 'قرأ النظام الإشعار: ' + (amt ? money(amt) + ' ' + (res.currency || '') : 'بلا مبلغ واضح') + (okDate(dt) ? ' بتاريخ ' + dt : '') + '. راجع البيانات ثم اعرض القيد.'; } }
  CAR.S.busy = ''; N.render(); }
async function readBank(d, file) { CAR.S.busy = 'c_bankFile'; N.render();
  const [res, kept] = await Promise.all([N.aiRead(file, 'إشعار إيداع أو تحويل بنكي وارد: استخرج المبلغ وتاريخ العملية ورقم المرجع واسم المحوِّل.').catch(e => ({ __err: e.message || 'تعذّرت القراءة' })), keep(file, d)]);
  CAR.S.busy = '';
  if (res.__err) { CAR.S.msg = 'تعذّرت قراءة إشعار البنك: ' + res.__err; N.render(); return; }
  const amt = n0(res.total) || n0(res.subtotal), dt = String(res.date || '').slice(0, 10), payer = res.party || '', open = (d.x.cars || []).filter(c => c.sale && !c.coll), due = c => d2(n0(c.sale.net) + n0(c.sale.vat));
  let M = open.filter(c => Math.abs(due(c) - amt) < 1); if (M.length > 1 && payer) { const M2 = M.filter(c => sameName(c.sale.showroom, payer)); if (M2.length) M = M2; } if (!M.length && payer) M = open.filter(c => sameName(c.sale.showroom, payer));
  if (!M.length) { CAR.S.msg = 'قرأ النظام الإشعار (' + money(amt) + (okDate(dt) ? ' بتاريخ ' + dt : '') + (payer ? ' من ' + payer : '') + ') ولم يجد سيارة مباعة غير محصّلة بنفس المبلغ أو المعرض. سجّل التحصيل يدويًا من السيارة المعنية.'; N.render(); return; }
  const c = M[0], A = cfg(d.company_id).acc || {}; CAR.S.tab = 'sales';
  CAR.S.f = { k: 'coll', vin: c.vin, v: { date: okDate(dt) ? dt : '', amt: amt > 0 ? d2(amt) : '', pay: A.bank || '', fileObj: kept[0], file: file.name },
    info: (kept[1] ? kept[1] + ' — ' : '') + 'طابق النظام الإشعار (' + money(amt) + (payer ? ' من ' + payer : '') + ') مع السيارة ' + c.vin + ' المبيعة لـ«' + c.sale.showroom + '» (مستحق ' + money(due(c)) + ')' + (M.length > 1 ? '، وهناك ' + (M.length - 1) + ' سيارة أخرى بنفس المبلغ فتأكد من الاختيار' : '') + (Math.abs(due(c) - amt) >= 1 ? '، والمبلغ يختلف عن المستحق' : '') + '. راجع ثم اعرض القيد.' };
  N.render(); }
async function readDoc(d, file) { CAR.S.busy = 'doc'; N.render();
  try { const [r, kept] = await Promise.all([N.aiRead(file, WISH), keep(file, d)]), x = d.x, vins = vinsIn(JSON.stringify(r)).filter(v => (x.cars || []).some(c => c.vin === v)), cur = String(r.currency || '').toUpperCase(), sub = n0(r.subtotal) || (n0(r.total) - n0(r.vat));
    CAR.S.f = { k: 'doc', v: { kind: guessKind(r), no: r.doc_no || '', date: okDate(String(r.date || '').slice(0, 10)) ? String(r.date).slice(0, 10) : '', party: r.party || '', net: sub > 0 ? d2(sub) : '', vat: n0(r.vat) ? d2(n0(r.vat)) : '', cur: CURS.some(c => c[0] === cur) ? cur : '', vins, file: file.name, fileObj: kept[0], upErr: kept[1], read: (r.summary || r.type || '').slice(0, 300) + (r.warnings && r.warnings.length ? ' — ملاحظات: ' + r.warnings.join('، ') : '') } };
  } catch (e) { CAR.S.msg = 'تعذّرت قراءة الملف: ' + (e.message || 'خطأ غير معروف'); }
  CAR.S.busy = ''; N.render(); }
async function readInvoice(d, file) { CAR.S.busy = 'inv'; N.render();
  try { const r = await N.aiRead(file, 'فاتورة مورد سيارات جديدة: اذكر في كل بند رقم هيكل السيارة (VIN) كاملًا والماركة والطراز وسنة الصنع والسعر.'), rows = [];
    (r.lines || []).forEach(l => { const v = vinsIn(l.desc)[0]; if (v) rows.push({ vin: v, make: '', model: String(l.desc || '').replace(v, '').replace(/VIN[:\s]*/i, '').trim().slice(0, 60), year: (String(l.desc || '').match(/\b20\d{2}\b/) || [''])[0], color: '', price: n0(l.amount) || n0(l.price) || '', market: '' }); });
    if (!rows.length) vinsIn(JSON.stringify(r)).forEach(v => rows.push({ vin: v, make: '', model: '', year: '', color: '', price: '', market: '' }));
    CAR.S.f = { k: 'cars', v: { rows: rows.length ? rows : [{}] } }; CAR.S.msg = rows.length ? 'قرأ النظام ' + rows.length + ' سيارة من «' + file.name + '». راجع البيانات وأكمل سعر السوق ثم احفظ.' : 'لم يجد النظام أرقام هياكل في «' + file.name + '». أدخل السيارات يدويًا.';
  } catch (e) { CAR.S.msg = 'تعذّرت قراءة الملف: ' + (e.message || 'خطأ غير معروف'); }
  CAR.S.busy = ''; N.render(); }

// ---------- صفحات عامة ----------
function carsPage() { if (!N.DC.list) return loading('السيارات');
  const rows = deals().flatMap(d => (d.x.cars || []).map(c => { const x = d.x, cost = x.own ? costOf(x, c) : estCost(x, c), g = gapOf(c.market, cost); return [`<b dir="ltr">${esc(c.vin)}</b>`, esc([c.make, c.model, c.year].filter(Boolean).join(' ')), `<button class="btn g" data-c="open:${esc(d.id)}">${esc(x.no)}</button>`, isFinite(cost) ? cost : '—', n0(c.market) || '—', isFinite(g) ? pct(g) : '—', carSt(x, c), c.sale ? esc(c.sale.showroom) : '—']; }));
  return head('السيارات', 'كل السيارات في الصفقات بأرقام هياكلها وحالتها وتكلفتها الواصلة.') + `<div class="card">${tbl(['رقم الهيكل', 'السيارة', 'الصفقة', 'التكلفة الواصلة (ريال)', 'سعر السوق', 'الفرق عن السوق', 'الحالة', 'المعرض'], rows, 'لا توجد سيارات بعد.')}</div>`; }
function salesPage() { if (!N.DC.list) return loading('المعارض والمبيعات');
  const S = []; deals().forEach(d => (d.x.cars || []).filter(c => c.sale).forEach(c => S.push({ d, c }))); const by = {};
  S.forEach(z => { const k = z.c.sale.showroom, b = by[k] = by[k] || { n: 0, net: 0, due: 0 }; b.n++; b.net += n0(z.c.sale.net); if (!z.c.coll) b.due += n0(z.c.sale.net) + n0(z.c.sale.vat); });
  return head('المعارض والمبيعات', 'مبيعات السيارات للمعارض بسعر الجملة، وما لم يُحصَّل بعد من كل معرض.') + `
  <div class="card"><h3>المعارض</h3>${tbl(['المعرض', 'عدد السيارات', 'المبيعات قبل الضريبة', 'غير محصّل (شامل الضريبة)'], Object.entries(by).sort((a, b) => b[1].due - a[1].due).map(([k, b]) => [esc(k), String(b.n), b.net, b.due]), 'لا توجد مبيعات بعد.')}</div>
  <div class="card" style="margin-top:16px"><h3>كل المبيعات</h3>${tbl(['التاريخ', 'رقم الهيكل', 'المعرض', 'سعر البيع للمعرض', 'سعر المعرض للعميل', 'الربح', 'الحالة', 'الصفقة'], S.sort((a, b) => String(b.c.sale.date).localeCompare(String(a.c.sale.date))).map(({ d, c }) => [esc(c.sale.date), `<b dir="ltr">${esc(c.vin)}</b>`, esc(c.sale.showroom), n0(c.sale.net), n0(c.sale.retail) || '—', n0(c.sale.net) - costOf(d.x, c), carSt(d.x, c), `<button class="btn g" data-c="open:${esc(d.id)}">${esc(d.x.no)}</button>`]))}</div>`; }
function setPage() { if (!N.DC.list) return loading('حسابات الاستيراد');
  const co = N.CO.cur !== 'all' ? N.CO.cur : '';
  if (!co) return head('حسابات الاستيراد', 'اختر الشركة من أعلى الصفحة أولًا، فلكل شركة حساباتها.') + '<div class="card empty">اختر شركة محددة من مبدّل الشركات.</div>';
  const A = cfg(co).acc || {};
  return head('حسابات الاستيراد — ' + esc(N.coName(co)), 'تختار مرة واحدة الحساب الذي يُستخدم لكل نوع من حركات الاستيراد من دليل الحسابات الموحّد مع وافق. لا يُعتمد أي قيد قبل اختيار حساباته.') + `<div class="card">${grid(ROLES.map(r => fl(r[1], acc('c_role_' + r[0], r[2], A[r[0]] || ''))).join(''))}
  <div style="margin-top:14px">${canA() ? btn('cfgsave', 'حفظ الحسابات') : '<span style="color:var(--mute)">حفظ الحسابات للمدير أو لمن لديه صلاحية «يعتمد».</span>'}</div></div>`; }

// ---------- الأحداث ----------
function closeForm() { CAR.S.f = null; }
async function act(a, arg) { const S = CAR.S, d = S.open && dealById(S.open);
  if (a !== 'fpv' && a !== 'fsave' && a !== 'dsave' && a !== 'rowadd') S.msg = '';
  if (a === 'new') { S.open = null; S.f = { k: 'deal', v: { co: N.CO.cur !== 'all' ? N.CO.cur : '' } }; if (location.hash !== '#car_deals') location.hash = 'car_deals'; return; }
  if (a === 'open') { S.open = arg; S.tab = 'flow'; S.f = null; if (location.hash !== '#car_deals') location.hash = 'car_deals'; else N.render(); return; }
  if (a === 'back') { S.open = null; S.f = null; return; }
  if (a === 'st') { S.st = arg; return; }
  if (a === 'tab') { S.tab = arg; S.f = null; return; }
  if (a === 'fx') { closeForm(); return; }
  if (a === 'dedit') { const x = d.x; S.f = { k: 'deal', id: d.id, v: { co: d.company_id, ...x } }; return; }
  if (a === 'dsave') { if (S.busy === 'dsave') return; grab(); const v = S.f.v, bad = (fid, m) => { const e = new Error(m); e.fid = fid; throw e; }; S.f.err = ''; S.f.bad = '';
    const pctOk = (k, fid, nm, max) => { const z = String(v[k] == null ? '' : v[k]).trim(); if (z === '') return; const n = +z.replace(/,/g, ''); if (!isFinite(n) || n < 0 || (max && n > max)) bad(fid, nm + ' يجب أن تكون رقمًا' + (max ? ' بين 0 و' + max : ' موجبًا')); };
    try {
      if (!v.co) bad('c_co', 'اختر الشركة المستوردة'); if (!String(v.no || '').trim()) bad('c_no', 'أدخل رقم الصفقة'); if (!String(v.supplier || '').trim()) bad('c_sup', 'أدخل اسم المورد'); if (!v.cur) bad('c_cur', 'اختر عملة الصفقة');
      if (v.cur !== 'SAR' && String(v.rate || '').trim() !== '' && !(n0(v.rate) > 0)) bad('c_rate', 'سعر الصرف يجب أن يكون رقمًا أكبر من صفر');
      pctOk('advPct', 'c_adv', 'نسبة الدفعة المقدمة', 100); pctOk('gapPct', 'c_gap', 'نسبة الفرق المستهدف', 100); pctOk('customsPct', 'c_cus', 'نسبة الرسوم الجمركية'); pctOk('estOther', 'c_oth', 'التكاليف التقديرية');
      if (String(v.slowDays || '').trim() !== '' && !(n0(v.slowDays) >= 1)) bad('c_slow', 'عدد الأيام يجب أن يكون 1 أو أكثر');
      if (all().some(z => z.car === 'deal' && z.id !== S.f.id && z.company_id === v.co && String(z.x.no).trim() === String(v.no).trim())) bad('c_no', 'رقم الصفقة مستخدم من قبل في هذه الشركة');
      const keep = S.f.id ? dealById(S.f.id) : null, x = { ...(keep ? keep.x : { cars: [], pays: [], docs: [] }), no: v.no.trim(), supplier: v.supplier.trim(), country: (v.country || '').trim(), cur: v.cur, rate: v.cur === 'SAR' ? 1 : (n0(v.rate) > 0 ? n0(v.rate) : ''), advPct: v.advPct === '' ? '' : n0(v.advPct), gapPct: v.gapPct === '' ? '' : n0(v.gapPct), customsPct: v.customsPct === '' ? '' : n0(v.customsPct), estOther: v.estOther === '' ? '' : n0(v.estOther), deadline: v.deadline || '', slowDays: v.slowDays === '' || v.slowDays == null ? '' : n0(v.slowDays), alloc: v.alloc || '', note: v.note || '' };
      if (keep && keep.company_id !== v.co && (keep.x.pays || []).length) throw new Error('لا يمكن تغيير الشركة بعد تسجيل دفعات');
      if (keep && (keep.x.alloc || '') !== (v.alloc || '') && (keep.x.docs || []).some(z => z.je && isCost(z.kind))) throw new Error('لا يمكن تغيير أساس توزيع التكاليف بعد تسجيل تكاليف لها قيود');
      if (keep && keep.x.cur !== v.cur && ((keep.x.pays || []).length || keep.x.own)) throw new Error('لا يمكن تغيير العملة بعد تسجيل دفعات');
      const rec = keep ? { ...keep, company_id: v.co } : { id: uid('car_deal'), erp: 'car', car: 'deal', erpLabel: 'صفقة سيارات', company_id: v.co, file: 'صفقة سيارات ' + x.no, type: 'صفقة سيارات', dir: 'none', at: Date.now(), by: N.ME.name, done: true, total: 0, result: '{}' };
      S.busy = 'dsave'; N.render(); let r; try { r = await putDeal(rec, x, (keep ? 'تعديل' : 'إنشاء') + ' صفقة سيارات ' + x.no); } catch (e) { throw new Error('تعذّر الحفظ في قاعدة البيانات' + (e && e.code === 'permission-denied' ? ': لا تملك صلاحية الحفظ. يلزم صلاحية «يعدّل» في «المستندات الذكية» و«استيراد السيارات».' : (e && e.code ? ' (' + e.code + ')' : '') + '. تحقق من الاتصال وأعد المحاولة.')); } finally { S.busy = ''; } S.f = null; S.open = r.id; S.tab = keep ? S.tab : 'cars'; S.msg = (keep ? 'حُفظت التعديلات.' : 'أُنشئت الصفقة. أضف سياراتها الآن.') + (N.CO.cur !== 'all' && N.CO.cur !== v.co ? ' الصفقة مسجّلة على «' + N.coName(v.co) + '»، ولتظهر في القوائم اختر «' + N.coName(v.co) + '» أو «كل الشركات» من شريط الشركات أعلى الصفحة.' : '');
    } catch (e) { if (S.f) { S.f.err = e.message || 'تعذّر الحفظ'; S.f.bad = e.fid || ''; } } return; }
  if (!d && ['fxfer', 'pinv', 'pvou', 'porder', 'fcars', 'rowadd', 'fadv', 'fown', 'frecv', 'fdoc', 'fsale', 'fcoll', 'ffinal', 'fpv', 'fsave', 'approve', 'close', 'cdel', 'ddel'].includes(a)) return;
  const A = cfg(d ? d.company_id : '').acc || {};
  if (a === 'fcars') { if (d.x.approved) return; S.f = { k: 'cars', v: { rows: [{}, {}, {}] } }; return; }
  if (a === 'rowadd') { grab(); S.f.v.rows.push({}); return; }
  if (a === 'fadv') { const x = d.x; S.f = { k: 'adv', v: { amt: n0(x.advPct) ? d2(totCur(x) * n0(x.advPct) / 100 - advCur(x)) : '', pay: A.bank || '' } }; return; }
  if (a === 'fown') { S.f = { k: 'own', v: {} }; return; }
  if (a === 'frecv') { S.f = { k: 'recv', v: {} }; return; }
  if (a === 'fdoc') { S.f = { k: 'doc', v: { pay: A.bank || '' } }; return; }
  if (a === 'fsale') { S.f = { k: 'sale', vin: arg, v: {} }; S.tab = 'sales'; return; }
  if (a === 'fcoll') { const c = d.x.cars.find(z => z.vin === arg); S.f = { k: 'coll', vin: arg, v: { amt: c && c.sale ? d2(n0(c.sale.net) + n0(c.sale.vat)) : '', pay: A.bank || '' } }; return; }
  if (a === 'ffinal') { S.f = { k: 'final', v: { amt: remCur(d.x), pay: A.bank || '' } }; return; }
  if (a === 'fxfer') { S.f = { k: 'xfer', vin: arg, v: {} }; S.tab = 'sales'; return; }
  if (a === 'pinv') { const c = (d.x.cars || []).find(z => z.vin === arg); if (c && c.sale && c.sale.sid) N.erp.printInv(c.sale.sid); return; }
  if (a === 'pvou') { const x = d.x, p = (x.pays || [])[+arg]; if (!p) return; N.erp.printVoucher(d.company_id, 'سند صرف', p.ref || x.no, p.date, x.supplier, p.sar, p.pay, (p.kind === 'adv' ? 'دفعة مقدمة' : 'سداد الباقي بعد بيع الصفقة') + ' — صفقة ' + x.no + ': ' + money(p.amt) + ' ' + x.cur + (x.cur === 'SAR' ? '' : ' بسعر صرف ' + p.rate)); return; }
  if (a === 'porder') { const x = d.x, amt = remCur(x), rows = (x.cars || []).map(c => [`<span dir="ltr">${esc(c.vin)}</span>`, esc([c.make, c.model, c.year].filter(Boolean).join(' ')), money(n0(c.price)) + ' ' + esc(x.cur), c.sale ? esc(c.sale.showroom) + ' — ' + esc(c.sale.date) : '']);
    N.erp.print(`<div class="pdoc">${N.erp.pdHead(d.company_id, 'أمر سداد', [['الصفقة', esc(x.no)], ['التاريخ', today()]])}<div class="pdp"><span>إلى:</span> الإدارة المالية</div><div class="pdp"><span>يُرجى تحويل مبلغ:</span> <b class="num">${money(amt)} ${esc(x.cur)}</b></div><p class="pdw">${esc(N.erp.toWords(amt, x.cur))}</p><div class="pdp"><span>إلى المورد:</span> <b>${esc(x.supplier)}</b></div><div class="pdp"><span>وذلك عن:</span> سداد باقي قيمة صفقة السيارات رقم ${esc(x.no)} بعد بيع سياراتها كاملة (${(x.cars || []).length} سيارة)، بعد خصم الدفعة المقدمة ${money(advCur(x))} ${esc(x.cur)}.</div><h4 style="margin:10px 0 4px">سيارات الصفقة</h4><table class="rep"><thead><tr><th>رقم الهيكل</th><th>السيارة</th><th>سعر المورد</th><th>بيعت إلى</th></tr></thead><tbody>${rows.map(r => '<tr>' + r.map(z => '<td>' + z + '</td>').join('') + '</tr>').join('')}</tbody></table><div class="pds"><div>أعدّه<br><br>.......................</div><div>المحاسب<br><br>.......................</div><div>الاعتماد<br><br>.......................</div></div></div>`); return; }
  if (a === 'fpv') { grab(); S.f.err = ''; S.f.pv = null; try { check(d); S.f.pv = preview(d); } catch (e) { S.f.err = e.message; } return; }
  if (a === 'fsave') { grab(); S.f.err = ''; try { check(d); const m = await commit(d); S.f = null; S.msg = m; } catch (e) { S.f.err = e.message || 'تعذّر الحفظ'; } return; }
  if (a === 'approve') { if (!canA()) return; const x = { ...d.x, approved: { by: N.ME.name, date: today() } }; await putDeal(d, x, 'اعتماد صفقة سيارات ' + x.no); S.msg = 'اعتُمدت الصفقة.'; return; }
  if (a === 'close') { if (!canA()) return; const x = { ...d.x, closed: { by: N.ME.name, date: today(), profit: profit(d.x) } }; await putDeal(d, x, 'إقفال صفقة سيارات ' + x.no); S.msg = 'أُقفلت الصفقة.'; return; }
  if (a === 'cdel') { if (d.x.approved) return; if (!confirm('حذف السيارة ' + arg + ' من الصفقة؟')) return; const x = { ...d.x, cars: d.x.cars.filter(c => c.vin !== arg) }; await putDeal(d, x, 'حذف سيارة ' + arg); return; }
  if (a === 'ddel') { const dc = (d.x.docs || []).find(z => z.id === arg); if (!dc) return; if (dc.je && isCost(dc.kind) && (d.x.cars || []).some(c => c.sale && (!dc.vins || !dc.vins.length || dc.vins.includes(c.vin)))) throw new Error('لا يمكن إلغاء تكلفة دخلت في تكلفة سيارة بيعت. سجّل تسوية بقيد يدوي من «القيود ودليل الحسابات».'); if (!confirm('إلغاء هذا المستند' + (dc.je ? ' وعكس قيده' : '') + '؟')) return;
    if (dc.je) { const r = (N.DC.list || []).find(z => z.id === dc.je); if (r) await N.erp.voidRec(r); } const x = { ...d.x, docs: d.x.docs.filter(z => z.id !== arg) }; await putDeal(d, x, 'إلغاء مستند ' + kindName(dc.kind)); S.msg = 'أُلغي المستند' + (dc.je ? ' وعُكس قيده.' : '.'); return; }
  if (a === 'cfgsave') { if (!canA()) return; const co = N.CO.cur, acc = {}; ROLES.forEach(r => { acc[r[0]] = val('c_role_' + r[0]); }); const old = all().find(z => z.car === 'cfg' && z.company_id === co);
    const rec = old || { id: 'car_cfg_' + co, erp: 'car', car: 'cfg', erpLabel: 'حسابات الاستيراد', company_id: co, file: 'حسابات الاستيراد', type: 'حسابات الاستيراد', dir: 'none', at: Date.now(), by: N.ME.name, done: true, total: 0, result: '{}' };
    await save({ ...rec, x: { acc, cv: CV } }); N.audit('تحديث حسابات استيراد السيارات — ' + N.coName(co)); N.alertMsg('حُفظت حسابات الاستيراد', true); return; }
}
export function init(NG) {
  N = NG; ({ esc, sar, fmt, inp, $ } = N);
  const P = N.PAGES, at = P.findIndex(p => p[0] === 'g' && p[1] === 'الموارد البشرية');
  const MY = [['g', 'استيراد السيارات', 0], ['cars', 'لوحة الاستيراد', 'home'], ['car_deals', 'صفقات الاستيراد', 'sheet'], ['car_cars', 'السيارات', 'tasks'], ['car_sales', 'المعارض والمبيعات', 'money'], ['car_set', 'حسابات الاستيراد', 'perms']];
  P.splice(at >= 0 ? at : P.length, 0, ...MY);
  const W = f => () => { try { return f(); } catch (e) { console.error(e); return '<div class="card empty">تعذّر عرض الصفحة: ' + esc(e.message) + '</div>'; } };
  N.V.cars = W(dash); N.V.car_deals = W(dealsPage); N.V.car_cars = W(carsPage); N.V.car_sales = W(salesPage); N.V.car_set = W(setPage);
  document.addEventListener('click', async ev => { const el = ev.target.closest('[data-c]'); if (!el || el.disabled) return; const [a, ...r] = el.dataset.c.split(':');
    try { await act(a, r.join(':')); } catch (e) { CAR.S.msg = e.message || 'حدث خطأ'; } N.render();
    if (CAR.S.f && $('c_form')) $('c_form').scrollIntoView({ block: 'start' }); });
  document.addEventListener('change', ev => { const t = ev.target; if (t.id === 'c_cur' && CAR.S.f && CAR.S.f.k === 'deal') { grab(); N.render(); return; }
    const d = CAR.S.open && dealById(CAR.S.open); if (!d || !t.files || !t.files[0]) return; const f0 = t.files[0];
    const H = { c_docFile: readDoc, c_invFile: readInvoice, c_dAtt: attachDoc, c_payFile: readPay, c_ctrFile: saveContract, c_bankFile: readBank }[t.id];
    if (H) return H(d, f0).catch(e => { CAR.S.busy = ''; CAR.S.msg = e.message || 'تعذّر رفع الملف'; N.render(); }); });
}
