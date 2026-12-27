// عميل غير مهتم: قواعد إقفال ملف العميل في نبضي CRM
// دوال خالصة بلا اتصال بقاعدة البيانات حتى يمكن اختبارها منفصلة.
import { toEn } from './guard.js?v=20261220a';

export const LOST_CAT = 'عميل غير مهتم';
export const LOST_OTHER = 'سبب آخر';
export const LOST_REASONS = ['العمولة مرتفعة', 'متعاقد مع منافس', 'الجهة مغلقة أو الرقم غير صحيح', 'النشاط غير مناسب لمنصة نبضي'];
export const LOST_NO_ANSWER = 'لم يرد';
const NA = 'مكالمة لم يتم الرد عليها', WA = 'إرسال واتساب';

// الملف مقفول؟ (سبب الرفض القديم وحده لا يقفل الملف)
export const isLost = c => !!(c && c.closedAt && !c.deletedAt);

const norm = v => String(v == null ? '' : v).normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
// عبارات واضحة على عدم الاهتمام، بالفصحى واللهجتين المصرية والسعودية. النتيجة تنبيه فقط ولا تقفل ملفًا
const HINTS = [
  /(^| )(غير|مش|مو|موب|مهو|ماهو|ما هو|مب|ليس|ليست|لست) (ال)?مهتم/, /(^| )عدم (ال)?اهتمام/, /(^| )غير راغب/,
  /(^| )(لا|لم يعد|ما عاد) يرغب/, /(^| )(مش|مو|موب|ما هو|مب) (عايز|عاوز|حاب|محتاج|راغب)/, /(^| )(ما|مش) (يبي|يبغي|يبغا|ابي|ابغي|ابغا)( |$)/,
  /(^| )(لا يريد|لا نريد|لا يحتاج)( |$)/, /(^| )(رفض|رافض|رفضت|رافضه|يرفض|رفضوا) (ال)?(خدمه|عرض|تعاقد|انضمام|فكره|اشتراك|تعامل|منصه)/, /(^| )(رافض|رافضه|رافضين)( |$)/, /(^| )not interested( |$)/
];
export function lostHint(text) { const s = norm(text); return !!s && HINTS.some(r => r.test(s)); }

// عدد المحاولات الذي يحدده المدير: رقم صحيح موجب، وأي شيء غيره (فارغ أو صفر أو نص) يعني أن القفل التلقائي متوقف
export function autoNumber(v) {
  if (v == null || typeof v === 'boolean' || typeof v === 'object') return null;
  const s = toEn(v).trim(); if (!/^\d{1,3}$/.test(s)) return null;
  const n = Number(s); return n >= 1 ? n : null;
}
// المكالمات المتتالية التي لم يُرد عليها منذ آخر تواصل فعلي (أو منذ إعادة فتح الملف). الواتساب والسجلات التلقائية لا تقطع العدّ ولا تُحسب
export function noAnswerStreak(tasks, since = 0) {
  let n = 0;
  for (const t of [...tasks].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))) {
    if (t.deletedAt || t.taskType === 'internal' || t.isClientRegistration || t.category === 'تسجيل جهة جديدة' || t.category === WA) continue;
    if ((t.createdAt || 0) <= (since || 0)) break;
    if (t.category === NA || t.category === 'مكالمة (لم يرد)') { n++; continue; }
    break;
  }
  return n;
}
export const autoShouldClose = (tasks, limit, since = 0) => { const n = autoNumber(limit); return n != null && noAnswerStreak(tasks, since) >= n; };

// ما يُكتب على سجل العميل عند القفل. المرحلة لا تتغير، فيعود إليها العميل عند إعادة الفتح
export function closePatch(c, { reason, note, stage, by, byId, role, at, taskId, auto = false }) {
  const all = Array.isArray(c.closeLog) ? c.closeLog : [], same = all.find(x => taskId && x.taskId === taskId), log = all.filter(x => x !== same); // إعادة المحاولة لا تكرر السجل
  return { closedAt: at, closedBy: by, closedById: byId, closedRole: role, closedStage: stage, closedNote: note || '', closedAuto: !!auto, closeTaskId: taskId || '', lossReason: reason, lossAt: at, lostHint: null,
    closeLog: [...log, { t: 'close', at, by, byId, role, reason, note: note || '', stage, auto: !!auto, taskId: taskId || '', prev: same ? same.prev : isLost(c) ? '' : String(c.lossReason || '') }] };
}
export function reopenPatch(c, { by, byId, role, at }) {
  const log = Array.isArray(c.closeLog) ? c.closeLog : [], last = [...log].reverse().find(x => x.t === 'close');
  return { closedAt: null, closedBy: '', closedById: '', closedRole: '', closedStage: '', closedNote: '', closedAuto: false, closeTaskId: '', lossReason: (last && last.prev) || '', lossAt: null, lostHint: null,
    reopenedAt: at, reopenedBy: by, reopenedById: byId, reopenedRole: role, closeLog: [...log, { t: 'open', at, by, byId, role }] };
}
// خانات القفل لا تُنقل من سجل إلى آخر عند دمج المكرر
export const LOST_FIELDS = ['closedAt', 'closedBy', 'closedById', 'closedRole', 'closedStage', 'closedNote', 'closedAuto', 'closeTaskId', 'closeLog', 'lostHint', 'reopenedAt', 'reopenedBy', 'reopenedById', 'reopenedRole'];

// كل مرات القفل خلال فترة (بالأيام) مع حالة الملف الآن
export function closuresIn(clients, from, to, dayOf) {
  const out = [];
  for (const c of clients) {
    if (!c || c.deletedAt || !Array.isArray(c.closeLog)) continue;
    const cl = c.closeLog.filter(x => x.t === 'close').sort((a, b) => a.at - b.at);
    cl.forEach((x, i) => { const d = dayOf(x.at); if (d < from || d > to) return; out.push({ c, x, day: d, open: !(isLost(c) && i === cl.length - 1) }); });
  }
  return out.sort((a, b) => b.x.at - a.x.at);
}
