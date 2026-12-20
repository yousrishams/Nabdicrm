// منع أخطاء الإدخال في نبضي CRM
// فحص رقم الجوال والسجل التجاري والرقم الضريبي والآيبان، والبيانات المطلوبة قبل نقل العميل إلى كل مرحلة.
// دوال خالصة بلا اتصال بقاعدة البيانات حتى يمكن اختبارها منفصلة.

export const toEn = v => String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const dig = v => toEn(v).replace(/\D/g, '');
const txt = v => String(v == null ? '' : v).trim();

// رقم سعودي: جوال 05xxxxxxxx، أو أرضي 01/02/03/04/06/07 + 7 أرقام، أو الرقم الموحد 920xxxxxx
// يقبل الكتابة بـ +966 أو 00966 أو 966، وبالأرقام العربية، وبمسافات أو شرطات
export function phoneCheck(v) {
  const raw = txt(v);
  if (!raw) return { ok: false, msg: 'رقم الجوال مطلوب' };
  if (/[^\d\s+\-()٠-٩۰-۹]/.test(raw)) return { ok: false, msg: 'رقم الجوال يجب أن يحتوي على أرقام فقط' };
  let d = dig(raw);
  if (d.startsWith('00966')) d = d.slice(5); else if (d.startsWith('966')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  const bad = 'رقم الجوال غير صحيح: اكتبه 10 أرقام يبدأ بـ 05 مثل 0551234567، أو رقمًا أرضيًا سعوديًا مثل 0112345678';
  if (d.length !== 9) return { ok: false, msg: d.length < 9 ? `رقم الجوال ناقص. ${bad}` : `رقم الجوال فيه أرقام زائدة. ${bad}` };
  const f = d[0];
  if (f === '9' ? !d.startsWith('920') : !/[1-7]/.test(f)) return { ok: false, msg: bad };
  if (/^(\d)\1{8}$/.test(d) || /^.(\d)\1{7}$/.test(d)) return { ok: false, msg: 'رقم الجوال يبدو غير حقيقي (أرقام مكررة)، يرجى التأكد منه' };
  return { ok: true, norm9: d, mobile: f === '5' };
}

// السجل التجاري: 10 أرقام (يبدأ برمز المدينة 1–5، أو الرقم الوطني الموحد للمنشأة يبدأ بـ 7)
export function crCheck(v) {
  const raw = txt(v); if (!raw) return { ok: true, empty: true };
  if (/[^\d\s\-٠-٩۰-۹]/.test(raw)) return { ok: false, msg: 'السجل التجاري يجب أن يحتوي على أرقام فقط' };
  const d = dig(raw);
  if (d.length !== 10) return { ok: false, msg: `السجل التجاري يجب أن يكون 10 أرقام، والمكتوب ${d.length} ${d.length >= 3 && d.length <= 10 ? 'أرقام' : 'رقم'}` };
  if (!/^[1-7]/.test(d)) return { ok: false, msg: 'السجل التجاري يجب أن يبدأ برقم من 1 إلى 7' };
  return { ok: true, norm: d };
}
export function vatCheck(v) {
  const raw = txt(v); if (!raw) return { ok: true, empty: true };
  const d = dig(raw);
  if (/[^\d\s\-٠-٩۰-۹]/.test(raw) || !/^3\d{13}3$/.test(d)) return { ok: false, msg: 'الرقم الضريبي يجب أن يكون 15 رقمًا يبدأ وينتهي بالرقم 3' };
  return { ok: true, norm: d };
}
export function ibanCheck(v) {
  const raw = txt(v); if (!raw) return { ok: true, empty: true };
  const s = toEn(raw).replace(/[\s-]+/g, '').toUpperCase();
  let ok = /^SA\d{4}[A-Z0-9]{18}$/.test(s);
  if (ok) { const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, ch => ch.charCodeAt(0) - 55); let rem = 0; for (const ch of r) rem = (rem * 10 + Number(ch)) % 97; ok = rem === 1; }
  return ok ? { ok: true, norm: s } : { ok: false, msg: 'الآيبان غير صحيح: يجب أن يبدأ بـ SA ويتكون من 24 خانة صحيحة' };
}
const CHECK = { phone: phoneCheck, contractCrNumber: crCheck, contractVatNumber: vatCheck, iban: ibanCheck };

// البيانات المطلوبة قبل كل مرحلة (تراكمية): تبدأ من المرحلة المذكورة وما بعدها
export const STAGE_REQ = [
  { from: null, title: 'بيانات أي عميل', fields: [['name', 'اسم الجهة'], ['phone', 'رقم الجوال'], ['city', 'المدينة']] },
  { from: 'عميل مهتم', title: 'العميل المهتم', fields: [['contactPerson', 'اسم المسؤول'], ['specialty', 'التخصص'], ['realCity', 'المدينة الفعلية (بدل «مدينة أخرى»)']] },
  { from: 'إرسال العقد', title: 'إرسال العقد', fields: [['contractCrNumber', 'السجل التجاري'], ['contractVatNumber', 'الرقم الضريبي'], ['contractSignerName', 'اسم المفوض بالتوقيع'], ['iban', 'الآيبان'], ['commission', 'العمولة المتفق عليها']] }
];
function fieldGap(c, k) {
  if (k === 'realCity') { const ci = txt(c.city); return ci === 'مدينة أخرى' ? 'missing' : ''; }
  if (!txt(c[k])) return 'missing';
  const ck = CHECK[k]; if (ck && !ck(c[k]).ok) return 'invalid';
  return '';
}
// stages: قائمة المراحل بالترتيب. fromIdx: أعلى مرحلة وصل لها العميل قبل الحفظ (-1 لعميل جديد). toIdx: المرحلة بعد الحفظ.
// block: ما يمنع الحفظ (مرحلة يُعبر حدّها لأول مرة وبياناتها ناقصة). remind: نقص قديم لا يمنع (حد عُبر سابقًا).
export function stageGaps(c, stages, fromIdx, toIdx) {
  const block = [], remind = [];
  for (const r of STAGE_REQ) {
    const at = r.from ? stages.indexOf(r.from) : -1;
    if (r.from && at < 0) continue;
    if (Math.max(toIdx, fromIdx) < at) continue; // لم يصل العميل لهذه المرحلة ولن يصلها بهذا الحفظ
    const crossing = r.from ? (fromIdx < at) : fromIdx < 0;
    const items = r.fields.map(([k, l]) => { const g = fieldGap(c, k); return g ? { key: k, label: l, invalid: g === 'invalid' } : null; }).filter(Boolean);
    if (!items.length) continue;
    (crossing ? block : remind).push({ stage: r.from, title: r.title, items });
  }
  return { block, remind };
}
export const gapLabels = list => list.flatMap(g => g.items.map(i => i.invalid ? `${i.label} (غير صحيح)` : i.label));
