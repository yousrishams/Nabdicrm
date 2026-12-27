// اختبار قواعد «عميل غير مهتم»: عبارات التنبيه، والقفل التلقائي، والإقفال وإعادة الفتح
import assert from 'assert';
import { lostHint, autoNumber, noAnswerStreak, autoShouldClose, closePatch, reopenPatch, isLost, closuresIn } from '../v2/lost.js';

for (const s of ['العميل غير مهتم', 'قال مش مهتم بالخدمة', 'مو مهتم', 'ما يبي يشترك', 'رفض العرض', 'لا يرغب بالانضمام', 'عدم اهتمام', 'Not interested']) assert(lostHint(s), s);
for (const s of ['', 'العميل مهتم جدًا', 'مهتم ويريد عرض سعر', 'لم يرد', 'مشغول الآن', 'يبي موعد', 'اعتذر عن الموعد وطلب آخر']) assert(!lostHint(s), 'لا تنبيه: ' + s);

// الخانة الفارغة أو الخاطئة لا تقفل أحدًا
const na = at => ({ category: 'مكالمة لم يتم الرد عليها', createdAt: at }), many = Array.from({ length: 200 }, (_, i) => na(i + 1));
for (const v of [null, undefined, '', ' ', 0, '0', -3, 'abc', 2.5, NaN, true, {}, []]) { assert.equal(autoNumber(v), null); assert(!autoShouldClose(many, v)); }
assert.equal(autoNumber('٣'), 3);
assert.equal(noAnswerStreak([na(1), { category: 'مكالمة هاتفية', createdAt: 2 }, na(3), { category: 'إرسال واتساب', createdAt: 4 }, na(5)]), 2);
assert(!autoShouldClose([na(1), na(2)], 3)); assert(autoShouldClose([na(1), na(2), na(3)], 3)); assert(!autoShouldClose([na(1), na(2), na(3)], 3, 2), 'العدّ يبدأ من جديد بعد إعادة الفتح');

// الإقفال لا يغيّر المرحلة، وإعادة المحاولة لا تكرر السجل، وإعادة الفتح تعيد الحال السابق
let c = { id: 'x', stage: 'عميل مهتم', lossReason: 'قديم' };
assert(!isLost(c), 'السبب القديم وحده لا يقفل الملف');
const p = closePatch(c, { reason: 'العمولة مرتفعة', note: 'ن', stage: c.stage, by: 'أ', byId: '1', role: 'employee', at: 10, taskId: 't' });
assert(!('stage' in p)); c = { ...c, ...p }; assert(isLost(c));
c = { ...c, ...closePatch(c, { reason: 'العمولة مرتفعة', note: 'ن', stage: c.stage, by: 'أ', byId: '1', role: 'employee', at: 11, taskId: 't' }) }; assert.equal(c.closeLog.length, 1);
c = { ...c, ...reopenPatch(c, { by: 'ب', byId: '2', role: 'supervisor', at: 20 }) };
assert(!isLost(c) && c.stage === 'عميل مهتم' && c.lossReason === 'قديم' && c.closeLog.length === 2);
assert.equal(closuresIn([c], '1970-01-01', '1970-01-02', () => '1970-01-01')[0].open, true);
console.log('PASS lost rules');
