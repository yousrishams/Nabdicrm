// اختبار اعتماد مستندات الشحنة، وانتقال المراحل، ودمج الحفظ المتزامن
import assert from 'assert';
import { STG, CHK, docSig, apprState, stageReq, stageGapsTo, nextStage, advance, mergeShip, nextStep, guard } from '../admin/imp.js';
const T = '2026-12-24', cp = o => JSON.parse(JSON.stringify(o)), I = n => STG.indexOf(n);
const ship = () => ({ co: 'imp', line: 'care', stage: STG[0], lines: [{ n: 'كريم', q: 10, up: 5 }], pays: [], checks: {}, docs: [{ kind: 'فاتورة تجارية', name: 'a.pdf', at: 1, path: 'p1', rd: { total: 50, date: '2026-12-10' } }], clr: {}, wh: { rec: {}, mv: [] }, log: [] });
const tick = (x, w) => [...CHK.common, ...CHK.care].filter(c => w.includes(c[4])).forEach(c => { x.checks[c[0]] = { done: true }; });
const appr = x => { x.appr = { st: 'approved', by: 'المدير', at: 5, sig: docSig(x) }; };

// البصمة لا تتأثر بترتيب المفاتيح، وتتغير بتغير المستندات
{ const x = ship(), y = cp(x); y.docs[0] = { rd: { date: '2026-12-10', total: 50 }, path: 'p1', at: 1, name: 'a.pdf', kind: 'فاتورة تجارية' }; assert.equal(docSig(x), docSig(y)); y.docs[0].rd.total = 51; assert.notEqual(docSig(x), docSig(y)); }
// حالات الاعتماد
{ const x = ship(); assert.equal(apprState(x), 'none'); x.appr = { st: 'pending' }; assert.equal(apprState(x), 'pending'); appr(x); assert.equal(apprState(x), 'approved');
  x.docs.push({ kind: 'بوليصة شحن', name: 'b.pdf', at: 2, path: 'p2' }); assert.equal(apprState(x), 'stale'); x.docs = []; assert.equal(apprState(x), 'none'); }
// لا انتقال قبل اكتمال المتطلبات
{ const x = ship(); assert.deepEqual(advance(x, T), []); tick(x, ['order']); assert.deepEqual(advance(x, T), [[STG[0], STG[2]]]);
  tick(x, ['pre']); assert.deepEqual(advance(x, T), [], 'البنود مكتملة بلا اعتماد لا تكفي');
  x.appr = { st: 'returned', why: 'خطأ', sig: docSig(x) }; assert.deepEqual(advance(x, T), []); assert(nextStep(x, T).t.includes('خطأ'));
  appr(x); delete x.checks.k_coc; assert.deepEqual(advance(x, T), [], 'الاعتماد بلا اكتمال البنود لا يكفي'); assert.deepEqual(stageGapsTo(x, 3, T).map(g => g.go), ['chk']);
  x.checks.k_coc = { done: true }; assert.equal(advance(x, T).length, 1); assert.equal(x.stage, 'جاهزة للشحن');
  // تاريخ مستقبلي لا ينقل
  x.clr.shipDate = '2026-12-30'; assert.deepEqual(advance(x, T), []); x.clr.shipDate = '2026-12-20'; advance(x, T); assert.equal(x.stage, 'في الطريق');
  Object.assign(x.clr, { arrDate: T, decl: '77' }); advance(x, T); assert.equal(x.stage, 'وصلت إلى المنفذ', 'الإقرار بلا تاريخ لا يكفي');
  x.clr.declDate = T; advance(x, T); assert.equal(x.stage, 'قُدّم الإقرار الجمركي');
  // مستند جديد بعد الاعتماد يوقف المسار حتى يُعتمد
  x.docs.push({ kind: 'إقرار جمركي', name: 'd.pdf', at: 9, path: 'p9' }); x.clr.paidDate = T; assert.deepEqual(advance(x, T), []); appr(x); advance(x, T); assert.equal(x.stage, 'سُدّدت الرسوم');
  x.clr.relDate = T; advance(x, T); assert.equal(x.stage, 'أُفرج عنها'); tick(x, ['arr']); x.wh.date = T; assert.deepEqual(advance(x, T), [], 'الكمية المستلمة لازمة'); x.wh.rec[0] = '10'; advance(x, T); assert.equal(x.stage, 'في المستودع');
  assert.deepEqual(advance(x, T), []); assert.equal(nextStage(x), -1); }
// الدفعة المقدمة مرحلة اختيارية، والسداد المؤجل لا يوقف الإفراج
{ const x = ship(); x.pays = [{ t: 'دفعة مقدمة', st: 'مدفوع' }]; advance(x, T); assert.equal(x.stage, STG[1]); tick(x, ['order']); advance(x, T); assert.equal(x.stage, STG[2]);
  const y = ship(); appr(y); y.stage = 'قُدّم الإقرار الجمركي'; y.clr = { payMode: 'تأجيل 30 يومًا بضمان بنكي', relDate: T }; assert.deepEqual(advance(y, T), [['قُدّم الإقرار الجمركي', 'أُفرج عنها']]);
  const z = ship(); appr(z); z.stage = 'قُدّم الإقرار الجمركي'; z.clr = { payMode: 'سداد عند الإفراج', relDate: T }; assert.deepEqual(advance(z, T), []); }
// الإرجاع اليدوي يوقف الانتقال التلقائي، والنواقص تُجمع لكل المراحل بينهما
{ const x = ship(); tick(x, ['order']); x.noAuto = true; assert.deepEqual(advance(x, T), []); const g = stageGapsTo(ship(), I('في المستودع'), T); assert(g.some(r => r.go === 'appr') && g.some(r => r.t === 'تاريخ الإفراج')); assert.equal(new Set(g.map(r => r.t)).size, g.length); assert(stageReq(ship(), 1, T).length === 1); }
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
