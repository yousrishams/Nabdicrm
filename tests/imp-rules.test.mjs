// اختبار قواعد الاستيراد: الحساب، والمتطلبات لكل منتج، والتخزين، وقراءة الشحنات القديمة، والنماذج
import assert from 'assert';
import { STG, mig, calcShip, itemsOf, alerts, storageCost, setRules, fromDeal, vinList, F, ENV, statement } from '../admin/imp.js';
const T = '2026-12-26', of = l => itemsOf({ line: l, lines: [], checks: {}, clr: {} }, T).map(i => i.id);
// مثال الدليل: 90,000 بضاعة + 10,000 شحن وتأمين، جمارك 5%، والمستحق 20,900
{ const x = { cur: 'SAR', lines: [{ q: 1, up: 90000, duty: 5 }], freight: 8500, insurance: 1500 }, c = calcShip(x); assert.deepEqual([c.cif, c.duty, c.svc, c.vat, c.due], [100000, 5000, 150, 15750, 20900]); assert(c.ok);
  assert.equal(calcShip({ ...x, vatMode: 'return' }).due, 5150); assert.equal(calcShip({ ...x, fees: { cust: 200 } }).svc, 200); assert.equal(calcShip({ ...x, lines: [{ q: 1, up: 10, duty: 5 }], freight: 0, insurance: 0 }).svc, 15); assert.equal(calcShip({ ...x, lines: [{ q: 1, up: 9e6, duty: 5 }] }).svc, 500);
  const s = statement(x); assert.equal(s.clrTotal, 15150); assert.equal(Math.round(s.total), 105150); }
// نسبة غير مدخلة ليست صفرًا، والصفر المكتوب مقبول
{ const c = calcShip({ cur: 'SAR', lines: [{ q: 1, up: 10, duty: '' }] }); assert(!c.ok && !c.dutyOk); assert(calcShip({ cur: 'SAR', lines: [{ q: 1, up: 10, duty: 0 }] }).ok); assert(!calcShip({ cur: 'USD', fx: '', lines: [{ q: 1, up: 10, duty: 0 }] }).ok); }
// التخزين كما في الدليل
{ const t = [{ n: 5, r: 150 }, { n: 10, r: 240 }, { n: 0, r: 500 }]; assert.equal(storageCost(3, 5, t), 0); assert(storageCost(20, 5, t) > storageCost(12, 5, t)); }
// كل منتج بمتطلباته: السيارات بلا سابر، وسابر للسلع العامة
{ assert(!of('cars').some(i => /pcoc|scoc/.test(i))); assert(of('gen').includes('g_scoc')); assert(of('med').includes('a_mdma') && !of('care').includes('a_mdma')); assert(of('care').includes('a_list')); }
// تعديل المدير يسري، والإيقاف يخفي، والنوع الجديد يأخذ العام فقط
{ setRules({ r: { c_pl: { off: 1 } }, p: { svcPct: { val: 1 } }, add: [{ id: 'u1', l: 'care', s: 2, t: 'بند', stop: 1 }], lines: [{ id: 'food', name: 'أغذية' }] }); assert(!of('care').includes('c_pl') && of('care').includes('u1') && !of('cars').includes('u1')); assert.equal(calcShip({ cur: 'SAR', lines: [{ q: 1, up: 10000, duty: 0 }] }).svc, 100); assert(of('food').length > 5 && !of('food').includes('g_scoc'));
  const old = { cur: 'SAR', rt: { vat: 15, svcPct: 0.15, svcMin: 15, svcMax: 500 }, lines: [{ q: 1, up: 100000, duty: 0 }] }; assert.equal(calcShip(old).svc, 150, 'شحنة قُدّم بيانها لا تتغير'); setRules(null); }
// الشحنات القديمة تبقى مقروءة
{ ['تجهيز الطلب', 'دُفعت الدفعة المقدمة', 'استكمال الشهادات', 'جاهزة للشحن', 'في الطريق', 'وصلت إلى المنفذ', 'قُدّم الإقرار الجمركي', 'سُدّدت الرسوم', 'أُفرج عنها', 'في المستودع', 'مغلقة'].forEach(s => { const x = mig({ stage: s, line: 'cars', clr: {}, lines: [], docs: [] }); assert(STG.includes(x.stage), s); }); }
// تنبيهات مكلفة
{ const r = x => alerts([{ id: 'a', erp: 'imp_ship', x: { no: 'N', line: 'care', stage: 'الموافقات', lines: [], checks: {}, clr: {}, docs: [], ...x } }], T).map(a => a.m).join('\n'); assert(r({ clr: { shipDate: '2026-12-20' } }).includes('شُحنت قبل اكتمال الموافقات')); assert(r({ stage: 'التفويض والبيان', mode: 'sea', eta: '2026-12-27' }).includes('البيان المسبق إلزامي'));
  assert(r({ stage: 'السداد والفسح', clr: { arrDate: '2026-12-16' }, sto: { free: 5, tiers: [{ n: 9, r: 150 }] } }).includes('تجاوزت أيام السماح')); }
// الربط بصفقة السيارات لا يكرر ولا يمحو ما كُتب
{ const x = { line: 'cars', supplier: 'مكتوب', lines: [], vins: '' }, d = { x: { supplier: 'س', cur: 'USD', rate: 3.75, cars: [{ vin: 'LDEM0TEST00100200', make: 'أ', model: 'ب', year: '2026', price: 10 }, { vin: 'LDEM0TEST00100201', make: 'أ', model: 'ب', year: '2026', price: 10 }] } }; fromDeal(x, d); assert.equal(x.supplier, 'مكتوب'); assert.equal(vinList(x).length, 2); assert.equal(x.lines.length, 1); assert.equal(x.lines[0].q, 2); assert.deepEqual(fromDeal(x, d), []); }
// النماذج الخمسة عشر تُعبأ وتُطبع لكل منتج
{ assert.equal(F.FORMS.length, 15); ['care', 'med', 'cars', 'gen'].forEach(l => { const x = { no: 'N', line: l, cur: 'SAR', supplier: 'المورد', lines: [{ n: 'صنف', q: 2, up: 5, duty: 5 }], clr: {}, docs: [], checks: {}, facts: {} }, c = { calc: calcShip(x), info: { name: 'المستورد' }, co: 'المستورد' }; F.formsFor(l).forEach(f => { const v = F.fill(f, x, c), h = F.printHtml(f, v, { co: 'المستورد', ref: 'N' }); assert(h.includes(f.title_ar.split(':')[0]), f.id); assert(!/undefined|NaN|\[object/.test(h), f.id + ' ' + l); F.printHtml(f, {}, { blank: true }); }); }); }
// تخزين المطار بالوزن، وأجرة تأخير الحاوية، ومثالا الدليل
{ const { storageOf, cntLate, G } = await import('../admin/imp.js'); const S = storageOf({ mode: 'air', clr: { arrDate: '2026-12-22' }, sto: { free: 1, kg: 1000, kr: 0.6 } }, '2026-12-25'); assert.equal(S.cost, 1800);
  assert(cntLate({ clr: { cntDue: '2026-12-20', cntRate: 200 } }, '2026-12-24').includes('800')); assert.equal(cntLate({ clr: { cntDue: '2026-12-30' } }, '2026-12-24'), '');
  const e = G.sample(); assert.equal(Math.round(e.due), 20900); assert.equal(Math.round(e.total), 120900); assert.equal(Math.round(e.wrong), 11500); }
console.log('✓ قواعد الاستيراد: كل الاختبارات نجحت');
