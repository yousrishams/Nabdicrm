// اختبار اعتماد مستندات الشحنة، وانتقال المراحل، ودمج الحفظ المتزامن
import assert from 'assert';
import { STG, docSig, apprState, itemsOf, stageReq, stageGapsTo, nextStage, advance, mergeShip, nextStep, guard, ENV } from '../admin/imp.js';
const T = '2026-12-24', cp = o => JSON.parse(JSON.stringify(o)), I = n => STG.indexOf(n);
ENV.setup = () => ({ items: Object.fromEntries(['s_cr', 's_vat', 's_fasah', 's_act', 's_ghad', 's_wh', 's_mlic', 's_mwh', 's_iso', 's_saber'].map(k => [k, { st: 'مكتمل' }])) });
const ship = () => ({ co: 'imp', line: 'care', stage: STG[0], cur: 'USD', fx: 3.75, mode: 'sea', facts: {}, lines: [{ n: 'كريم', q: 10, up: 5, hs: '330499000000', duty: 5, reg: 'C-1', bt: 'B1' }], pays: [], checks: {}, docs: [{ kind: 'فاتورة تجارية', name: 'a.pdf', at: 1, path: 'p1', rd: { total: 50, date: '2026-12-10' } }], clr: {}, wh: { rec: {}, mv: [] }, log: [] });
const tick = (x, S, date = '2026-12-02') => itemsOf(x, T).filter(i => !i.auto && S.includes(i.s)).forEach(i => { x.checks[i.id] = { done: true, ref: 'R-1', date, exp: '2027-12-01' }; });
const appr = x => { x.appr = { st: 'approved', by: 'المدير', at: 5, sig: docSig(x) }; };

// البصمة لا تتأثر بترتيب المفاتيح، وتتغير بتغير المستندات
{ const x = ship(), y = cp(x); y.docs[0] = { rd: { date: '2026-12-10', total: 50 }, path: 'p1', at: 1, name: 'a.pdf', kind: 'فاتورة تجارية' }; assert.equal(docSig(x), docSig(y)); y.docs[0].rd.total = 51; assert.notEqual(docSig(x), docSig(y)); }
// حالات الاعتماد
{ const x = ship(); assert.equal(apprState(x), 'none'); x.appr = { st: 'pending' }; assert.equal(apprState(x), 'pending'); appr(x); assert.equal(apprState(x), 'approved');
  x.docs.push({ kind: 'بوليصة شحن', name: 'b.pdf', at: 2, path: 'p2' }); assert.equal(apprState(x), 'stale'); x.docs = []; assert.equal(apprState(x), 'none'); }
// لا انتقال قبل اكتمال المتطلبات، والمراحل الثماني بالترتيب
{ const x = ship(); assert.deepEqual(advance(x, T), []); tick(x, [0]); assert.deepEqual(advance(x, T), [[STG[0], STG[1]], [STG[1], STG[2]]], 'التأسيس مكتمل فتُعبر مرحلته');
  tick(x, [2]); assert.deepEqual(advance(x, T), [], 'البنود مكتملة بلا اعتماد لا تكفي');
  x.appr = { st: 'returned', why: 'خطأ', sig: docSig(x) }; assert.deepEqual(advance(x, T), []); assert(nextStep(x, T).t.includes('خطأ'));
  appr(x); const c = itemsOf(x, T).find(i => !i.auto && i.s === 2 && i.stop && i.pre).id, keep = x.checks[c]; delete x.checks[c]; assert.deepEqual(advance(x, T), [], 'الاعتماد بلا اكتمال البنود لا يكفي'); assert.deepEqual(stageGapsTo(x, 3, T).map(g => g.go), ['chk']);
  x.checks[c] = keep; assert.equal(advance(x, T).length, 1); assert.equal(x.stage, 'الشحن');
  // شهادة صدرت بعد الشحن لا تُقبل، وتاريخ مستقبلي لا ينقل
  tick(x, [3]); x.clr.shipDate = '2026-12-30'; assert.deepEqual(advance(x, T), []); x.clr.shipDate = '2026-12-10'; advance(x, T); assert.equal(x.stage, 'التفويض والبيان');
  { const y = cp(x); y.checks[c].date = '2026-12-15'; assert(itemsOf(y, T).find(i => i.id === c).st.bad, 'الشهادة الصادرة بعد الشحن خطأ'); }
  // البيان يحتاج تفويضًا ساريًا ورقمًا وتاريخًا، قبل الوصول
  tick(x, [4]); x.clr.decl = '77'; x.clr.declDate = '2026-12-18'; assert.deepEqual(advance(x, T), [], 'لا بيان بلا مخلص مفوض'); Object.assign(x.facts, { broker_name: 'م', broker_license_no: '1', appointment_from: '2026-12-01', appointment_to: '2026-12-10' }); assert.deepEqual(advance(x, T), [], 'تفويض منتهٍ'); x.facts.appointment_to = '2027-01-10';
  advance(x, T); assert.equal(x.stage, 'المراجعة والتفتيش'); assert(x.rt, 'تُثبت النسب عند تقديم البيان');
  x.clr.arrDate = '2026-12-20'; x.clr.sample = true; x.clr.revDate = '2026-12-21'; assert.deepEqual(advance(x, T), [], 'العينة تحتاج تعهدًا أو نتيجة'); x.facts.undertaking_no = 'U1'; advance(x, T); assert.equal(x.stage, 'السداد والفسح');
  // مستند جديد بعد الاعتماد يوقف المسار حتى يُعتمد
  x.docs.push({ kind: 'إقرار جمركي', name: 'd.pdf', at: 9, path: 'p9' }); Object.assign(x.clr, { paidDate: T, relDate: T }); assert.deepEqual(advance(x, T), []); appr(x); advance(x, T); assert.equal(x.stage, 'الخروج والنقل');
  tick(x, [7]); x.clr.exitDate = T; x.wh.date = T; assert.deepEqual(advance(x, T), [], 'الكمية المستلمة لازمة'); x.wh.rec[0] = '10'; advance(x, T); assert.equal(x.stage, 'في المستودع');
  assert.deepEqual(advance(x, T), []); assert.equal(nextStage(x), -1); }
// السداد المؤجل بموافقة الهيئة لا يوقف الفسح
{ const y = ship(); appr(y); y.stage = 'السداد والفسح'; y.clr = { payMode: 'تأجيل 30 يومًا بضمان بنكي', relDate: T }; assert.deepEqual(advance(y, T), [['السداد والفسح', 'الخروج والنقل']]);
  const z = ship(); appr(z); z.stage = 'السداد والفسح'; z.clr = { payMode: 'سداد عند الإفراج', relDate: T }; assert.deepEqual(advance(z, T), []); }
// الإرجاع اليدوي يوقف الانتقال التلقائي، والنواقص تُجمع لكل المراحل بينهما
{ const x = ship(); tick(x, [0]); x.noAuto = true; assert.deepEqual(advance(x, T), []); const g = stageGapsTo(ship(), I('في المستودع'), T); assert(g.some(r => r.go === 'appr') && g.some(r => r.t === 'تاريخ الفسح')); assert.equal(new Set(g.map(r => r.t)).size, g.length); }
// الدمج: حفظ موظف بنسخة قديمة لا يمحو اعتماد المدير
{ const b = ship(), m = cp(b), t = cp(b); appr(t); t.log.push({ at: 5, by: 'المدير', t: 'اعتمد' }); t.stage = STG[3]; m.notes = 'ملاحظة'; m.log.push({ at: 6, by: 'موظف', t: 'تابعت' }); m.clr.decl = '9'; t.clr.shipDate = T;
  const { x, clash } = mergeShip(b, m, t); assert.equal(apprState(x), 'approved'); assert.equal(x.log.length, 2); assert.equal(x.notes, 'ملاحظة'); assert.equal(x.stage, STG[3]); assert.deepEqual(x.clr, { decl: '9', shipDate: T }); assert.equal(clash.length, 0); }
// مستندان من شخصين يبقيان، والمحذوف يبقى محذوفًا، والتعارض يُبلَّغ عنه
{ const b = ship(), m = cp(b), t = cp(b); m.docs.push({ kind: 'بوليصة شحن', name: 'm', path: 'pm', at: 3 }); t.docs.push({ kind: 'قائمة تعبئة', name: 't', path: 'pt', at: 4 }); let r = mergeShip(b, m, t); assert.deepEqual(r.x.docs.map(d => d.path).sort(), ['p1', 'pm', 'pt']);
  m.docs.shift(); r = mergeShip(b, m, t); assert.deepEqual(r.x.docs.map(d => d.path).sort(), ['pm', 'pt']); m.supplier = 'أ'; t.supplier = 'ب'; r = mergeShip(b, m, t); assert.equal(r.x.supplier, 'أ'); assert.deepEqual(r.clash, ['المورد']); }
// قرار أحدث يغلب
{ const b = ship(), m = cp(b), t = cp(b); m.appr = { st: 'pending', reqAt: 3 }; t.appr = { st: 'returned', at: 8, reqAt: 2 }; assert.equal(mergeShip(b, m, t).x.appr.st, 'returned'); }
// حارس الأخطاء لا يكرر الفرق نفسه
{ const x = ship(); x.no = 'IMP-IMP-0001'; x.docs.push({ kind: 'بوليصة شحن', name: 'b', at: 2, path: 'p2', rd: { packages: 40 } }, { kind: 'قائمة تعبئة', name: 'c', at: 3, path: 'p3', rd: { packages: 42 } }); const g = guard(x, T).map(i => i.m); assert.equal(new Set(g).size, g.length); assert.equal(g.filter(m => m.includes('عدد الطرود')).length, 1); }
console.log('✓ اعتماد الشحنات: كل الاختبارات نجحت');
