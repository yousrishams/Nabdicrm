// اختبار منع أخطاء الإدخال: الجوال والسجل التجاري والبيانات المطلوبة لكل مرحلة
import assert from 'assert';
import { phoneCheck, crCheck, vatCheck, ibanCheck, stageGaps, gapLabels } from '../v2/guard.js';

// الجوال
for (const ok of ['0551234567', '551234567', '+966551234567', '00966 55 123 4567', '٠٥٥١٢٣٤٥٦٧', '0112345678', '0126543210', '920012345', '966-50-765-4321'])
  assert(phoneCheck(ok).ok, 'مقبول: ' + ok);
for (const bad of ['', '055123456', '05512345678', '0812345678', '0912345678', '05x1234567', '0555555555', '0500000000', '12345', '+201001234567'])
  assert(!phoneCheck(bad).ok, 'مرفوض: ' + bad);
assert.equal(phoneCheck('+966 55 123 4567').norm9, '551234567');
assert(phoneCheck('055123456').msg.includes('ناقص'));

// السجل التجاري
assert(crCheck('').ok && crCheck('').empty);
for (const ok of ['1010123456', '4030123456', '7001234567', '١٠١٠١٢٣٤٥٦', '1010 123 456']) assert(crCheck(ok).ok, 'سجل مقبول: ' + ok);
for (const bad of ['101012345', '10101234567', '8010123456', '0010123456', 'CR1010123456']) assert(!crCheck(bad).ok, 'سجل مرفوض: ' + bad);
assert.equal(crCheck('١٠١٠١٢٣٤٥٦').norm, '1010123456');
// الضريبي والآيبان
assert(vatCheck('300000000000003').ok && !vatCheck('310000000000002').ok && !vatCheck('30000000000003').ok);
assert(ibanCheck('SA82550000000R0425900166').ok && ibanCheck('SA0380000000608010167519').ok && ibanCheck('sa03 8000 0000 6080 1016 7519').ok && !ibanCheck('SA0380000000608010167518').ok);

// المراحل
const S = ['مكالمة هاتفية', 'مكالمة لم يتم الرد عليها', 'إرسال واتساب', 'عميل مهتم', 'الاتفاق على الاجتماع', 'ما قبل عقد الاجتماع', 'عقد اجتماع', 'الاتفاق على التعاقد', 'ما قبل كتابة العقد', 'إرسال العقد', 'توقيع العقد', 'تفعيل الجهة'];
const I = s => S.indexOf(s);
const base = { name: 'عيادة النور', phone: '0551234567', city: 'جدة' };
// عميل جديد مكالمة: يكفي الاسم والجوال والمدينة
assert.equal(stageGaps(base, S, -1, I('مكالمة هاتفية')).block.length, 0);
// عميل جديد بلا مدينة يُمنع
assert.deepEqual(gapLabels(stageGaps({ ...base, city: '' }, S, -1, 0).block), ['المدينة']);
// جوال غير صحيح محفوظ في عميل جديد يُمنع كبيان غير صحيح
assert.deepEqual(gapLabels(stageGaps({ ...base, phone: '0812' }, S, -1, 0).block), ['رقم الجوال (غير صحيح)']);
// النقل إلى «عميل مهتم» لأول مرة يحتاج المسؤول والتخصص
let g = stageGaps(base, S, I('مكالمة هاتفية'), I('عميل مهتم'));
assert.deepEqual(gapLabels(g.block), ['اسم المسؤول', 'التخصص']);
assert.equal(g.block[0].stage, 'عميل مهتم');
// «مدينة أخرى» لا تكفي للعميل المهتم
g = stageGaps({ ...base, city: 'مدينة أخرى', contactPerson: 'د. أحمد', specialty: 'أسنان' }, S, 0, I('عميل مهتم'));
assert.deepEqual(gapLabels(g.block), ['المدينة الفعلية (بدل «مدينة أخرى»)']);
// إجراء متابعة (مكالمة) لعميل وصل «عميل مهتم» سابقًا وبياناته ناقصة: تذكير لا منع
g = stageGaps(base, S, I('عميل مهتم'), I('مكالمة هاتفية'));
assert.equal(g.block.length, 0); assert.deepEqual(gapLabels(g.remind), ['اسم المسؤول', 'التخصص']);
// عميل قديم ناقص المدينة والجوال القديم غير صحيح: لا يُمنع من تسجيل إجراء
g = stageGaps({ name: 'x', phone: '12', city: '' }, S, 0, 0);
assert.equal(g.block.length, 0); assert.equal(g.remind.length, 1);
// «إرسال العقد» لأول مرة يحتاج بيانات العقد كاملة وصحيحة
const interested = { ...base, contactPerson: 'د. أحمد', specialty: 'أسنان' };
g = stageGaps({ ...interested, contractCrNumber: '123' }, S, I('الاتفاق على التعاقد'), I('إرسال العقد'));
assert.deepEqual(gapLabels(g.block), ['السجل التجاري (غير صحيح)', 'الرقم الضريبي', 'اسم المفوض بالتوقيع', 'الآيبان', 'العمولة المتفق عليها']);
const full = { ...interested, contractCrNumber: '4030123456', contractVatNumber: '300000000000003', contractSignerName: 'أحمد', iban: 'SA0380000000608010167519', commission: '10%' };
assert.equal(stageGaps(full, S, I('الاتفاق على التعاقد'), I('توقيع العقد')).block.length, 0);
// القفز من مكالمة إلى توقيع العقد يطلب كل المراحل التي يعبرها
g = stageGaps(base, S, 0, I('توقيع العقد'));
assert.deepEqual(g.block.map(x => x.stage), ['عميل مهتم', 'إرسال العقد']);
// عميل وقّع قديمًا بلا آيبان ثم «تفعيل الجهة»: تذكير فقط (عبر حد إرسال العقد سابقًا)
g = stageGaps({ ...full, iban: '' }, S, I('توقيع العقد'), I('تفعيل الجهة'));
assert.equal(g.block.length, 0); assert.deepEqual(gapLabels(g.remind), ['الآيبان']);
console.log('PASS guard');
