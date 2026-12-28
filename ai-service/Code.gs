/**
 * خدمة نبضي الذكية — برنامج وسيط على حساب Google الخاص بالإدارة
 * 1) مراجعة مستندات العملاء بواسطة Claude (يُستدعى من نبضي CRM)
 * 2) التقرير الأسبوعي لملفات العملاء (يُرسل بالبريد كل خميس)
 *
 * الإعدادات (Project Settings ← Script properties):
 *   ANTHROPIC_API_KEY : مفتاح Claude — يضعه المدير بنفسه
 *   REPORT_TO         : عناوين البريد لاستلام التقرير الأسبوعي (مفصولة بفاصلة)
 */
const CFG = {
  firebaseWebKey: 'AIzaSyDI1SJ696IKaAk8567rXWeyDRz6Yjv94Nc',
  projectId: 'nabdi-crm',
  appId: 'cs-shifts-app',
  bucketPrefix: 'https://firebasestorage.googleapis.com/v0/b/nabdi-crm.firebasestorage.app/',
  model: 'claude-sonnet-5-5',
  dailyLimitPerUser: 300,
  maxFileBytes: 15 * 1024 * 1024,
  crmUrl: 'https://yousrishams.github.io/Nabdicrm/'
};
/** حماية دوال الصيانة: لا تعمل إلا لصاحب الحساب (من المحرر أو المشغّلات) */
function ownerOnly_() { const me = Session.getActiveUser().getEmail(); if (!me || me !== Session.getEffectiveUser().getEmail()) throw new Error('غير مسموح'); }
const prop = k => PropertiesService.getScriptProperties().getProperty(k) || '';
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

// ================= (1) مراجعة المستندات =================
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const user = verifyUser_(body.idToken); user.idToken = body.idToken;
    if (body.action === 'review') return json({ ok: true, result: reviewDoc_(body, user) });
    if (body.action === 'bevatelLink') return json({ ok: true, result: bevatelLink_(body) });
    if (body.action === 'remind') return json({ ok: true, result: sendReminder_(body) });
    if (body.action === 'finance') return json({ ok: true, result: financeFor_(body) });
    if (body.action === 'financeAll') return json({ ok: true, result: financeAll_() });
    if (body.action === 'financeMonthly') return json({ ok: true, result: financeMonthly_() });
    if (body.action === 'contractsAll') return json({ ok: true, result: contractsData_() });
    if (body.action === 'meetingsAll') return json({ ok: true, result: meetingsFor_(user, body) });
    if (body.action === 'analyze') return json({ ok: true, result: analyzeDoc_(body, user) });
    if (body.action === 'impRead') return json({ ok: true, result: impRead_(body, user) });
    if (body.action === 'impAsk') return json({ ok: true, result: impAsk_(body, user) });
    if (body.action === 'voiceMeetingParse') return json({ ok: true, result: voiceMeetingParse_(body) });
    if (body.action === 'voiceMeetingCreate') return json({ ok: true, result: voiceMeetingCreate_(body, user) });
    if (body.action === 'transcribe') return json({ ok: true, result: transcribe_(body) });
    if (body.action === 'trainTurn') return json({ ok: true, result: trainTurn_(body) });
    if (body.action === 'trainEval') return json({ ok: true, result: trainEval_(body) });
    if (body.action === 'voiceCrmParse') return json({ ok: true, result: voiceCrmParse_(body) });
    if (body.action === 'gwJournals') return json({ ok: true, result: gwJournals_(body) });
    return json({ ok: false, error: 'طلب غير معروف' });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) });
  }
}
function doGet(e) {
  return json({ ok: true, service: 'nabdi-ai', model: CFG.model });
}

function verifyUser_(idToken) {
  if (!idToken) throw new Error('يرجى تسجيل الدخول أولًا');
  const parts = String(idToken).split('.');
  if (parts.length !== 3) throw new Error('جلسة الدخول غير صالحة');
  const p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString());
  const now = Math.floor(Date.now() / 1000);
  if (p.aud !== CFG.projectId || p.iss !== 'https://securetoken.google.com/' + CFG.projectId || !p.exp || p.exp < now) throw new Error('انتهت جلسة الدخول، يرجى تحديث الصفحة');
  if (!p.firebase || p.firebase.sign_in_provider === 'anonymous') throw new Error('هذه الخدمة متاحة لأصحاب الحسابات المسجلة فقط');
  // التحقق من صحة التوقيع: قاعدة البيانات ترفض أي رمز مزوّر
  const r = UrlFetchApp.fetch(`https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/artifacts/${CFG.appId}/public/data/clientFolders?pageSize=1&mask.fieldPaths=id`, {
    headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  if (r.getResponseCode() === 401) throw new Error('جلسة الدخول غير صالحة');
  const u = { localId: p.user_id || p.sub, email: p.email || '' };
  // حد يومي لكل مستخدم لحماية الرصيد
  const cache = CacheService.getScriptCache(), key = 'n_' + u.localId + '_' + Utilities.formatDate(new Date(), 'Asia/Riyadh', 'yyyyMMdd');
  const n = Number(cache.get(key) || 0);
  if (n >= CFG.dailyLimitPerUser) throw new Error('تم الوصول إلى الحد اليومي للمراجعات');
  cache.put(key, String(n + 1), 6 * 60 * 60);
  return u;
}

function reviewDoc_(b, user) {
  const apiKey = prop('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  if (!String(b.fileUrl || '').startsWith(CFG.bucketPrefix)) throw new Error('رابط الملف غير مسموح');
  const file = UrlFetchApp.fetch(b.fileUrl, { muteHttpExceptions: true });
  if (file.getResponseCode() !== 200) throw new Error('تعذّر تحميل الملف');
  const blob = file.getBlob(), bytes = blob.getBytes();
  if (bytes.length > CFG.maxFileBytes) throw new Error('حجم الملف أكبر من المسموح للمراجعة (15 ميجابايت)');
  const type = String(b.mimeType || blob.getContentType() || '').toLowerCase();
  const data = Utilities.base64Encode(bytes);
  let block;
  if (type.includes('pdf')) block = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } };
  else if (/image\/(png|jpe?g|gif|webp)/.test(type)) block = { type: 'image', source: { type: 'base64', media_type: type.replace('jpg', 'jpeg'), data } };
  else throw new Error('المراجعة الذكية تدعم ملفات PDF والصور فقط');

  const prompt = [
    'أنت مراجع مستندات لدى منصة نبضي الطبية في المملكة العربية السعودية.',
    `المستند المتوقع: «${b.docLabel || b.docKey}». اسم العميل المسجل لدينا: «${b.clientName || ''}»${b.centerName && b.centerName !== b.clientName ? ` (الاسم التجاري: «${b.centerName}»)` : ''}.`,
    'اقرأ المستند بعناية، ثم أعد كائن JSON فقط، بدون أي نص قبله أو بعده، بهذه الحقول:',
    '{"docType": "نوع المستند الفعلي بالعربية", "isExpectedType": true/false, "entityName": "اسم المنشأة كما في المستند", "nameMatches": true/false/null, "number": "رقم السجل أو الرقم الضريبي أو رقم الترخيص أو الآيبان حسب المستند", "issueDate": "YYYY-MM-DD أو null", "expiryDate": "YYYY-MM-DD أو null", "problems": ["ملاحظات مختصرة بالعربية إن وجدت"]}',
    'قواعد: حوّل التواريخ الهجرية إلى الميلادي. nameMatches تكون true إذا كان الاسم هو نفس المنشأة ولو اختلفت الصياغة قليلًا. أضف إلى problems: المستند غير المقروء، أو المنتهي، أو غير المطابق للنوع المتوقع، أو الاسم المختلف. لا تخترع أي معلومة غير موجودة في المستند.'
  ].join('\n');

  const res = anthropicFetch_({
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: CFG.model, max_tokens: 1200, messages: [{ role: 'user', content: [block, { type: 'text', text: prompt }] }] })
  });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  const text = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('تعذّر قراءة نتيجة المراجعة');
  const r = JSON.parse(m[0]);
  const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : '';
  return { docType: r.docType || '', isExpectedType: r.isExpectedType !== false, entityName: r.entityName || '', nameMatches: r.nameMatches === true ? true : r.nameMatches === false ? false : null,
    number: r.number || '', issueDate: okDate(r.issueDate), expiryDate: okDate(r.expiryDate), problems: Array.isArray(r.problems) ? r.problems.slice(0, 6).map(String) : [], reviewedBy: user.email || '' };
}

// ================= (2) التقرير الأسبوعي =================
function fsValue_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsValue_);
  if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; for (const k in f) o[k] = fsValue_(f[k]); return o; }
  return null;
}
function loadFolders_() {
  const base = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/artifacts/${CFG.appId}/public/data/clientFolders`;
  const headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': CFG.projectId };
  let out = [], token = '';
  do {
    const r = UrlFetchApp.fetch(base + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''), { headers, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Firestore: ' + r.getContentText().slice(0, 300));
    const j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(d => { const o = {}; const f = d.fields || {}; for (const k in f) o[k] = fsValue_(f[k]); if (!o.deletedAt) out.push(o); });
    token = j.nextPageToken || '';
  } while (token);
  return out;
}
const DOCS = [['cr', 'السجل التجاري'], ['vat', 'الشهادة الضريبية'], ['license', 'الترخيص'], ['address', 'العنوان الوطني'], ['iban', 'الآيبان'], ['logo', 'اللوجو'], ['media', 'صور الباقات والعروض والمنتجات'], ['doctors', 'صور الأطباء']];
const UP = { done: 'تم الرفع بالكامل', progress: 'جاري الرفع', basic: 'رفع البيانات الأساسية', none: 'لم يتم الرفع' };
const isYes = v => String(v || '').trim() === 'نعم';
const needed = f => DOCS.filter(([k]) => String((f.docs || {})[k] || '').trim() !== 'لا يوجد');
const missing = f => needed(f).filter(([k]) => !isYes((f.docs || {})[k])).map(([, l]) => l);
const esc_ = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function buildWeeklyReport_() {
  const all = loadFolders_(), now = Date.now(), weekAgo = now - 7 * 864e5, n = all.length;
  const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
  const inWeek = ms => Number(ms || 0) >= weekAgo;
  const cDone = all.filter(f => f.contractStatus === 'مكتمل').length, uDone = all.filter(f => f.uploadStatus === 'done').length;
  const ready = all.filter(f => f.contractStatus === 'مكتمل' && f.uploadStatus === 'done' && !missing(f).length).length;
  const needT = all.reduce((s, f) => s + needed(f).length, 0), haveT = all.reduce((s, f) => s + needed(f).filter(([k]) => isYes((f.docs || {})[k])).length, 0);
  const upWeek = all.filter(f => inWeek(f.uploadDoneAt)), cWeek = all.filter(f => inWeek(f.contractDoneAt)), newWeek = all.filter(f => inWeek(f.createdAt) && f.source === 'sales');
  const acts = [].concat(...all.map(f => (f.log || []).filter(x => inWeek(x.at))));
  const byWho = {}; acts.forEach(x => { byWho[x.by || '—'] = (byWho[x.by || '—'] || 0) + 1; });
  const reminders = all.reduce((s, f) => s + (f.reminders || []).filter(r => inWeek(r.at)).length, 0);
  const waitC = all.filter(f => !isYes(f.signClient)), waitM = all.filter(f => !isYes(f.signMgmt));
  const notUp = all.filter(f => f.contractStatus === 'مكتمل' && f.uploadStatus !== 'done');
  const today = Utilities.formatDate(new Date(), 'Asia/Riyadh', 'yyyy-MM-dd');
  const exp = [].concat(...all.map(f => Object.keys(f.ai || {}).map(k => ({ f, k, d: (f.ai[k] || {}).expiryDate })).filter(x => x.d && x.d <= Utilities.formatDate(new Date(now + 30 * 864e5), 'Asia/Riyadh', 'yyyy-MM-dd'))));
  const docMiss = DOCS.map(([k, l]) => [l, all.filter(f => needed(f).some(x => x[0] === k) && !isYes((f.docs || {})[k])).length]).sort((a, b) => b[1] - a[1]);

  const th = 'background:#5A3B8B;color:#fff;padding:7px;border:1px solid #5A3B8B;font-size:13px';
  const td = 'padding:6px;border:1px solid #e2dcec;font-size:13px;text-align:center';
  const tdl = td + ';text-align:right';
  const kpi = (l, v, sub) => `<td style="padding:10px;border:1px solid #eee;border-radius:8px;text-align:center;background:#faf8fd"><div style="font-size:12px;color:#666">${l}</div><div style="font-size:22px;font-weight:bold;color:#1f1d2b">${v}</div>${sub ? `<div style="font-size:11px;color:#888">${sub}</div>` : ''}</td>`;
  const table = (head, rows) => rows.length ? `<table style="width:100%;border-collapse:collapse;margin-top:6px"><tr>${head.map((h, i) => `<th style="${th}${i === 1 ? ';text-align:right' : ''}">${h}</th>`).join('')}</tr>${rows.join('')}</table>` : '<div style="color:#888;padding:8px">لا يوجد</div>';
  const h3 = t => `<h3 style="color:#5A3B8B;border-right:4px solid #5A3B8B;padding-right:8px;margin:22px 0 6px">${t}</h3>`;

  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:820px;margin:auto;color:#1f1d2b;text-align:right">
  <div style="background:#5A3B8B;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0"><div style="font-size:20px;font-weight:bold">التقرير الأسبوعي لملفات العملاء</div><div style="font-size:13px;opacity:.9">منصة نبضي — الأسبوع المنتهي في ${today}</div></div>
  <div style="border:1px solid #e7e2f1;border-top:0;padding:16px 20px;border-radius:0 0 12px 12px">
  ${h3('الوضع الحالي')}
  <table style="width:100%;border-spacing:6px"><tr>${kpi('إجمالي العملاء', n)}${kpi('عقود مكتملة', cDone, pct(cDone, n) + '%')}${kpi('تم الرفع بالكامل', uDone, pct(uDone, n) + '%')}${kpi('ملفات جاهزة 100%', ready, pct(ready, n) + '%')}</tr>
  <tr>${kpi('اكتمال المستندات', pct(haveT, needT) + '%')}${kpi('بانتظار توقيع العميل', waitC.length)}${kpi('بانتظار توقيع الإدارة', waitM.length)}${kpi('تعاقدوا ولم يُرفعوا', notUp.length)}</tr></table>
  ${h3('إنجاز هذا الأسبوع')}
  <table style="width:100%;border-spacing:6px"><tr>${kpi('عملاء اكتمل رفعهم', upWeek.length)}${kpi('عقود اكتملت', cWeek.length)}${kpi('ملفات جديدة من المبيعات', newWeek.length)}${kpi('تذكيرات أُرسلت للعملاء', reminders)}</tr></table>
  ${table(['#', 'الموظف', 'عدد التحديثات على الملفات'], Object.keys(byWho).sort((a, b) => byWho[b] - byWho[a]).map((k, i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${esc_(k)}</td><td style="${td}">${byWho[k]}</td></tr>`))}
  ${upWeek.length ? `<div style="margin-top:8px;font-size:13px">اكتمل رفعهم هذا الأسبوع: <b>${upWeek.map(f => esc_(f.clientName)).join('، ')}</b></div>` : ''}
  ${h3('المستندات الناقصة حسب النوع')}
  ${table(['#', 'المستند', 'عدد العملاء'], docMiss.map(([l, v], i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${l}</td><td style="${td}">${v}</td></tr>`))}
  ${exp.length ? h3('مستندات منتهية أو تنتهي خلال 30 يومًا') + table(['#', 'العميل', 'المستند', 'تاريخ الانتهاء'], exp.map((x, i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${esc_(x.f.clientName)}</td><td style="${td}">${(DOCS.find(d => d[0] === x.k) || [, x.k])[1]}</td><td style="${td}">${x.d}</td></tr>`)) : ''}
  ${h3(`تعاقدوا ولم يكتمل رفعهم (${notUp.length})`)}
  ${table(['#', 'العميل', 'الموظف', 'حالة الرفع', 'النواقص'], notUp.map((f, i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${esc_(f.clientName)}</td><td style="${td}">${esc_(f.agent || '—')}</td><td style="${td}">${UP[f.uploadStatus] || UP.none}</td><td style="${tdl}">${esc_(missing(f).join('، '))}</td></tr>`))}
  ${h3(`بانتظار توقيع العميل (${waitC.length})`)}
  ${table(['#', 'العميل', 'الموظف'], waitC.map((f, i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${esc_(f.clientName)}</td><td style="${td}">${esc_(f.agent || '—')}</td></tr>`))}
  ${waitM.length ? h3(`بانتظار توقيع الإدارة (${waitM.length})`) + table(['#', 'العميل', 'الموظف'], waitM.map((f, i) => `<tr><td style="${td}">${i + 1}</td><td style="${tdl}">${esc_(f.clientName)}</td><td style="${td}">${esc_(f.agent || '—')}</td></tr>`)) : ''}
  <p style="margin-top:24px;font-size:12px;color:#888">التفاصيل الكاملة وملفات العملاء متاحة في نظام نبضي CRM: <a href="${CFG.crmUrl}">${CFG.crmUrl}</a></p>
  </div></div>`;
  return { html, date: today, subject: `التقرير الأسبوعي لملفات العملاء — منصة نبضي (${today})` };
}

/** نسخة PDF من التقرير لإرفاقها بالبريد */
function reportPdf_(r) {
  const page = `<html dir="rtl" lang="ar"><head><meta charset="UTF-8"><style>body{font-family:Arial,Tahoma,sans-serif;direction:rtl;text-align:right;margin:0;padding:10px}table{page-break-inside:auto}tr{page-break-inside:avoid}</style></head><body>${r.html.replace('background:#5A3B8B;color:#fff;padding:16px 20px', 'border-bottom:4px solid #5A3B8B;color:#5A3B8B;padding:16px 20px')}</body></html>`;
  return Utilities.newBlob(page, 'text/html', 'report.html').getAs('application/pdf').setName(`التقرير-الأسبوعي-لملفات-العملاء-${r.date}.pdf`);
}
/** يُرسل تلقائيًا كل خميس */
function sendWeeklyReport() {
  const P = PropertiesService.getScriptProperties(), last = Number(P.getProperty('LAST_WEEKLY') || 0);
  if (Date.now() - last < 6 * 3600 * 1000) return;
  P.setProperty('LAST_WEEKLY', String(Date.now()));
  const to = prop('REPORT_TO');
  if (!to) throw new Error('يرجى إضافة REPORT_TO في إعدادات البرنامج');
  const r = buildWeeklyReport_();
  MailApp.sendEmail({ to, subject: r.subject, htmlBody: r.html, name: 'منصة نبضي', attachments: [reportPdf_(r)] });
}
/** تجربة: يرسل التقرير لصاحب الحساب فقط */
function testReportToMe() {
  ownerOnly_();
  const r = buildWeeklyReport_();
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: '[تجربة ' + Utilities.formatDate(new Date(), 'Africa/Cairo', 'HH:mm') + '] ' + r.subject, htmlBody: r.html, name: 'منصة نبضي', attachments: [reportPdf_(r)] });
}
/** تشغيل مرة واحدة: جدولة الإرسال كل خميس الساعة 9 مساءً بتوقيت القاهرة */
function setupWeeklySchedule() {
  ownerOnly_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendWeeklyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendWeeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.THURSDAY).atHour(21).inTimezone('Africa/Cairo').create();
}

// ================= (3) تذكير العملاء من رقم الشركة عبر بيفاتيل =================
// الإعدادات: BEVATEL_API_KEY (يضعه المدير)، BEVATEL_CHANNEL_ID، BEVATEL_TEMPLATE_ID، BEVATEL_PARAMS (مثال: name,missing)
function bv_(path, method, payload) {
  const key = prop('BEVATEL_API_KEY');
  if (!key) throw new Error('لم يتم إعداد مفتاح بيفاتيل بعد');
  const r = UrlFetchApp.fetch('https://api.bevatel.com/v1' + path, { method: method || 'get', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + key }, payload: payload ? JSON.stringify(payload) : undefined });
  let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) {}
  return { code: r.getResponseCode(), body: j };
}
/** تشغيل يدوي: يعرض القنوات والقوالب المعتمدة في سجل التنفيذ */
function bevatelSetup() {
  ownerOnly_();
  const ch = bv_('/conversations/channels?limit=50');
  Logger.log('حالة الاتصال: ' + ch.code + ' — ' + JSON.stringify(ch.body).slice(0, 500));
  Logger.log('القنوات: ' + JSON.stringify((ch.body.data || []).map(c => ({ id: c.id, name: c.name, type: c.channel_type, active: c.is_active }))));
  (ch.body.data || []).filter(c => c.channel_type === 'whatsapp').forEach(c => {
    const t = bv_('/messages/whatsapp/templates?limit=100&channel_id=' + c.id);
    Logger.log('قوالب ' + c.name + ': ' + JSON.stringify((t.body.data || []).map(x => ({ id: x._id, name: x.name, lang: x.language, status: x.status, body: ((x.components || []).find(k => String(k.type).toUpperCase() === 'BODY') || {}).text }))));
  });
}
function bvContactId_(phone, name) {
  const p = PropertiesService.getScriptProperties(), k = 'bvc_' + phone;
  const cached = p.getProperty(k); if (cached) return cached;
  const c = bv_('/contacts', 'post', { full_name: name || phone, phone_number: '+' + phone, type: 'external' });
  let id = c.body && c.body.data && c.body.data.id;
  if (!id) { // غالبًا الرقم مسجّل مسبقًا: نبحث عنه
    for (let page = 1; page <= 40 && !id; page++) {
      const l = bv_('/contacts?per_page=100&page=' + page), list = l.body.data || [];
      const hit = list.find(x => String(x.phone_number || '').replace(/\D/g, '') === phone); if (hit) id = hit.id;
      if (list.length < 100) break;
    }
  }
  if (!id) throw new Error('تعذّر تسجيل العميل لدى بيفاتيل');
  p.setProperty(k, id); return id;
}
/** رابط صفحة العميل في بيفاتيل (قراءة فقط: لا ينشئ جهة اتصال ولا يرسل شيئًا) */
function bevatelLink_(b) {
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (phone.length < 9) return { found: false, reason: 'رقم الجوال غير مكتمل' };
  const P = PropertiesService.getScriptProperties(), C = CacheService.getScriptCache(), k = 'bvl_' + phone, hit = P.getProperty(k);
  const url = id => 'https://businesschat.bevatel.com/contacts/' + id;
  if (hit) return { found: true, url: url(hit) };
  const tail = phone.slice(-9), t0 = Date.now();
  for (let pg = 1; pg <= 90; pg++) {
    const ck = 'bvpg_' + pg, cached = pg === 1 ? null : C.get(ck);
    let map;
    if (cached) map = JSON.parse(cached);
    else {
      if (Date.now() - t0 > 22000) return { found: false, retry: true, reason: 'جارٍ تجهيز فهرس بيفاتيل لأول مرة، أعد المحاولة بعد دقيقة' };
      const r = bv_('/contacts?per_page=100&page=' + pg);
      if (r.code >= 300) throw new Error('بيفاتيل: ' + (r.body.message || r.code));
      const list = r.body.data || [];
      map = {};
      list.forEach(x => { const d = String(x.phone_number || '').replace(/\D/g, '').slice(-9); if (d) map[d] = x.id; });
      if (list.length < 100) map.__last = 1;
      if (pg > 1) C.put(ck, JSON.stringify(map), 21600);
    }
    if (map[tail]) { P.setProperty(k, map[tail]); return { found: true, url: url(map[tail]) }; }
    if (map.__last) break;
  }
  return { found: false, reason: 'العميل غير مسجّل في بيفاتيل' };
}

function sendReminder_(b) {
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!/^9665\d{8}$/.test(phone)) throw new Error('رقم الجوال غير صالح للإرسال من رقم الشركة');
  const ch = prop('BEVATEL_CHANNEL_ID'), tpl = prop('BEVATEL_TEMPLATE_ID');
  if (!ch || !tpl) throw new Error('لم يتم إعداد قالب التذكير بعد');
  const vals = { name: String(b.name || '').slice(0, 200), missing: (b.missing || []).join('، ').slice(0, 900) || 'استكمال البيانات' };
  const params = (prop('BEVATEL_PARAMS') || 'name,missing').split(',').map(s => vals[s.trim()] || '');
  const r = bv_('/messages/whatsapp/template', 'post', { contactId: bvContactId_(phone, b.name), channelId: ch, whatsappTemplateId: tpl, whatsAppContent: { body_params: params }, virtualId: 'nabdi-' + Date.now() });
  if (r.code >= 300) throw new Error('بيفاتيل: ' + (r.body.message || r.code));
  return { sent: true };
}

// ================= (4) الحركة المالية للعميل من «قيود نبضي المتكامل» =================
const QUYOOD_ID = '18vVSscT63hzKSEkQAjrc8Vq7ZN-1XkijRJnDiPjwdRI';
const normAr_ = s => String(s || '').trim().toLowerCase().replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ');
const num_ = v => { const n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const ymd_ = v => { if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Riyadh', 'yyyy-MM-dd'); const s = String(v || '').replace(/\s+/g, ''); let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); return s.slice(0, 10); };
function financeData_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fin_v3');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(QUYOOD_ID);
  const b = ss.getSheetByName('الحجوزات').getDataRange().getValues();
  const hi = b.findIndex(r => String(r[0]).trim() === 'رقم الحجز');
  const H = b[hi] || [], col = name => H.findIndex(h => String(h).trim().startsWith(name));
  const c = { no: col('رقم الحجز'), date: col('تاريخ التحصيل'), prov: col('المزود'), service: col('الخدمة'), price: col('سعر الخدمة'), total: col('إجمالي المحصّل'), comm: col('العمولة الصافية'), commVat: col('ضريبة العمولة'), due: col('صافي مستحق المزود'), paid: col('تاريخ سداد المزود'), stage: col('المرحلة'), settle: col('تاريخ التسوية') };
  const bookings = b.slice(hi + 1).map((r, i) => [r, i]).filter(([r]) => String(r[c.prov] || '').trim() && (String(r[c.no] || '').trim() || num_(r[c.total]) > 0)).map(([r, i]) => ({
    no: String(r[c.no] || '').trim() || ('بدون رقم — صف ' + (hi + i + 2)), date: ymd_(r[c.date]) || (c.settle >= 0 ? ymd_(r[c.settle]) : ''), prov: String(r[c.prov]).trim(), service: c.service >= 0 ? String(r[c.service] || '').trim() : '', total: num_(r[c.total]), price: num_(r[c.price]),
    comm: num_(r[c.comm]) + num_(r[c.commVat]), due: num_(r[c.due]), paid: !!String(r[c.paid] || '').trim(), stage: String(r[c.stage] || '').trim() }));
  const v = ss.getSheetByName('سجل السندات').getDataRange().getValues(), VH = v[0] || [], vc = n => VH.findIndex(h => String(h).trim() === n);
  const vouchers = v.slice(1).filter(r => String(r[vc('رقم السند')] || '').trim()).map(r => ({ no: String(r[vc('رقم السند')]), date: ymd_(r[vc('تاريخ السند')]), prov: String(r[vc('المزود')] || '').trim(), net: num_(r[vc('الصافي')]), status: String(r[vc('الحالة')] || '') }));
  const out = { bookings, vouchers, at: Date.now() };
  try { cache.put('fin_v3', JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function financeFor_(b) {
  const names = [b.name, b.tradeName].map(normAr_).filter(Boolean);
  if (!names.length) return { found: false };
  const match = p => { const n = normAr_(p); return names.some(x => x === n || (x.length > 5 && (n.includes(x) || x.includes(n)))); };
  const d = financeData_(), bk = d.bookings.filter(x => match(x.prov)), vs = d.vouchers.filter(x => match(x.prov));
  if (!bk.length && !vs.length) return { found: false };
  const dates = bk.map(x => x.date).filter(Boolean).sort();
  return { found: true, count: bk.length, first: dates[0] || '', last: dates[dates.length - 1] || '',
    sales: Math.round(bk.reduce((s, x) => s + x.total, 0) * 100) / 100, commission: Math.round(bk.reduce((s, x) => s + x.comm, 0) * 100) / 100,
    unpaid: Math.round(bk.filter(x => !x.paid).reduce((s, x) => s + x.due, 0) * 100) / 100,
    prov: bk.length ? bk[0].prov : (vs[0] || {}).prov, vouchers: b.full ? vs.slice().reverse() : vs.slice(-5).reverse(),
    recent: bk.slice(-5).reverse().map(x => ({ no: x.no, date: x.date, total: x.total, stage: x.stage })),
    all: b.full ? bk.slice().reverse().map(x => ({ no: x.no, date: x.date, service: x.service, total: x.total, comm: x.comm, due: x.due, paid: x.paid, stage: x.stage })) : undefined };
}

/** تشغيل يدوي للتحقق من قراءة الحسابات */
function checkFinance() { ownerOnly_(); CacheService.getScriptCache().remove('fin_v3'); const d = financeData_(); Logger.log('الحجوزات: ' + d.bookings.length + ' — السندات: ' + d.vouchers.length); }

/** ملخص الحركة المالية لكل المزودين (بدون أي بيانات بنكية) */
function financeAll_() {
  const d = financeData_(), m = {};
  d.bookings.forEach(x => { const k = x.prov; const r = m[k] || (m[k] = { prov: k, count: 0, sales: 0, commission: 0, unpaid: 0, first: '', last: '' });
    r.count++; r.sales += x.total; r.commission += x.comm; if (!x.paid) r.unpaid += x.due;
    if (x.date && (!r.first || x.date < r.first)) r.first = x.date; if (x.date && x.date > r.last) r.last = x.date; });
  const providers = Object.keys(m).map(k => { const r = m[k]; ['sales', 'commission', 'unpaid'].forEach(f => r[f] = Math.round(r[f] * 100) / 100); return r; });
  const totals = providers.reduce((t, r) => ({ count: t.count + r.count, sales: t.sales + r.sales, commission: t.commission + r.commission, unpaid: t.unpaid + r.unpaid }), { count: 0, sales: 0, commission: 0, unpaid: 0 });
  return { providers, totals };
}

/** إيرادات نبضي الشهرية: المبيعات والعمولة (قبل الضريبة) والمستحق غير المسدد */
function financeMonthly_() {
  const d = financeData_(), m = {};
  d.bookings.forEach(x => { const k = String(x.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(k)) return;
    const r = m[k] || (m[k] = { month: k, count: 0, sales: 0, commission: 0, commNet: 0, unpaid: 0 });
    r.count++; r.sales += x.total; r.commission += x.comm; r.commNet += x.comm / 1.15; if (!x.paid) r.unpaid += x.due; });
  return { months: Object.keys(m).sort().map(k => { const r = m[k]; ['sales', 'commission', 'commNet', 'unpaid'].forEach(f => r[f] = Math.round(r[f] * 100) / 100); return r; }) };
}

// ===== قفل بريفات الاجتماعات: كل موظفة تتسلّم بريفاتها فقط، والمدير الكل =====
// من المشرفين لا ترى بريفات الآخرين إلا المشرفة المحددة هنا (بقرار المدير في 27 ديسمبر 2026: يمنى فقط)، وتراها لكل الاجتماعات
// كبريد البريف. باقي المشرفين يرون بريفات اجتماعاتهم هم فقط. المطابقة بمعرّف حساب الموظفة لا باسمها.
// تُقرأ بيانات الموظفين بصلاحية حساب المستخدم نفسه (قواعد قاعدة البيانات)، ولا يُرسل للمتصفح إلا المسموح له
const MGR_EMAIL_ = 'yousri.shams@gmail.com', STAFF_DOMAIN_ = 'staff.nabdicrm.app';
const BRIEF_ALL_SUP_IDS_ = ['emp_1787322429525']; // يمنى
const nn_ = v => String(v || '').normalize('NFKC').replace(/[\u064B-\u0670\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
function fsGet_(path, idToken) {
  const base = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/artifacts/${CFG.appId}/public/data/`;
  const r = UrlFetchApp.fetch(base + path, { headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('تعذّرت قراءة بيانات الموظفين');
  return JSON.parse(r.getContentText());
}
const fsObj_ = d => { const o = {}; const f = (d && d.fields) || {}; for (const k in f) o[k] = fsValue_(f[k]); return o; };
function meetEmployees_(idToken) {
  let out = [], token = '';
  do {
    const j = fsGet_('employees?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''), idToken) || {};
    (j.documents || []).forEach(d => { const o = fsObj_(d); o.id = o.id || d.name.split('/').pop(); if (!o.deletedAt && o.name) out.push(o); });
    token = j.nextPageToken || '';
  } while (token);
  return out;
}
const lvl_ = e => e && e.accessLevel === 'manager' ? 'manager' : (e && (e.accessLevel === 'supervisor' || e.isSupervisor === true)) ? 'supervisor' : 'employee';
const staffEmail_ = e => String(e.id || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '_') + '@' + STAFF_DOMAIN_;
function briefOwnerId_(staff, emps, map) {
  const s = nn_(staff); if (!s || s === '—' || s === '-') return '';
  if (map[s]) return emps.some(e => e.id === map[s]) ? map[s] : '';
  const ex = emps.filter(e => nn_(e.name) === s); if (ex.length === 1) return ex[0].id;
  const f = s.split(' ')[0], fm = emps.filter(e => nn_(e.name).split(' ')[0] === f); return fm.length === 1 ? fm[0].id : '';
}
function meetingsFor_(user, body) {
  const data = meetingsData_(), email = String(user.email || '').toLowerCase();
  const emps = meetEmployees_(user.idToken);
  const ms = fsGet_('settings/meetStaff', user.idToken), map = (ms && fsObj_(ms).map) || {};
  const tag = b => Object.assign({}, b, { ownerId: briefOwnerId_(b.staff, emps, map) });
  // علامة «انعقد الاجتماع» فقط (التاريخ واسم العميل والعنوان، بلا محتوى البريف) حتى تبقى شاشة الاجتماعات صحيحة لمن لا يرى البريف
  const held = data.briefs.map(b => ({ date: b.date, client: b.client, title: b.title }));
  const out = (briefs, scope, me) => ({ meetings: data.meetings, briefs, held, at: data.at, scope, me });
  let me = null;
  if (email === MGR_EMAIL_) {
    // معاينة المدير بعين موظف معيّن (للتجربة فقط)
    if (!body.asEmp) return out(data.briefs.map(tag), 'all');
    me = emps.find(e => e.id === body.asEmp); if (!me) throw new Error('الموظف غير موجود');
  } else me = emps.find(e => staffEmail_(e) === email);
  if (!me) return out([], 'none');
  if (lvl_(me) === 'manager' || BRIEF_ALL_SUP_IDS_.indexOf(me.id) >= 0) return out(data.briefs.map(tag), 'all', me.id);
  return out(data.briefs.map(tag).filter(b => b.ownerId === me.id), 'own', me.id);
}

// ================= (4) برنامج اجتماعات نبضي (قراءة فقط) =================
const MEET_ID = '129DBI2nYlB8T5VfmCBhZ72W5RnrX4leJMFHQnevDcmw';
const txt_ = v => v instanceof Date ? (v.getFullYear() < 1910 ? Utilities.formatDate(v, 'Africa/Cairo', 'H:mm') : Utilities.formatDate(v, 'Africa/Cairo', 'yyyy-MM-dd')) : String(v == null ? '' : v).trim();
function meetingsData_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('meet_v1');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(MEET_ID), since = Utilities.formatDate(new Date(Date.now() - 60 * 864e5), 'Africa/Cairo', 'yyyy-MM-dd');
  const read = sh => { const v = sh.getDataRange().getValues(), H = (v[0] || []).map(h => String(h).trim()); return { rows: v.slice(1), c: n => H.indexOf(n), H }; };
  const t = read(ss.getSheetByName('جدول الاجتماعات')), c = t.c, g = (r, n) => c(n) >= 0 ? txt_(r[c(n)]) : '';
  const meetings = t.rows.filter(r => g(r, 'الجهة') && ymd_(r[c('التاريخ')]) >= since).map(r => ({
    type: g(r, 'النوع'), date: ymd_(r[c('التاريخ')]), timeEg: g(r, 'الوقت (مصر)'), timeSa: g(r, 'الوقت (الرياض)'), org: g(r, 'الجهة'), contact: g(r, 'المسؤول'),
    city: g(r, 'المدينة'), phone: g(r, 'جوال العميل').replace(/\D/g, '').slice(-9), staff: g(r, 'الموظفة'), dur: g(r, 'المدة'), link: g(r, 'رابط الاجتماع'), status: g(r, 'الحالة') }));
  const bs = ss.getSheets().find(sh => String(sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].join('|')).indexOf('البريف') >= 0);
  let briefs = [];
  if (bs) { const b = read(bs), gb = (r, n) => b.c(n) >= 0 ? txt_(r[b.c(n)]) : '';
    briefs = b.rows.filter(r => gb(r, 'البريف') || gb(r, 'الخطوة الجاية')).map(r => ({ date: ymd_(r[b.c('التاريخ')]), timeEg: gb(r, 'الوقت (مصر)'), title: gb(r, 'الاجتماع'), client: gb(r, 'العميل / الجهة'),
      staff: gb(r, 'الموظفة'), rec: gb(r, 'حالة التسجيل'), brief: gb(r, 'البريف'), next: gb(r, 'الخطوة الجاية'), ff: gb(r, 'رابط Fireflies') })); }
  const out = { meetings, briefs, at: Date.now() };
  try { cache.put('meet_v1', JSON.stringify(out), 300); } catch (e) {}
  return out;
}
/** تشغيل يدوي للتحقق من قراءة الاجتماعات */
function checkMeetings() { ownerOnly_(); CacheService.getScriptCache().remove('meet_v1'); const d = meetingsData_(); Logger.log('الاجتماعات: ' + d.meetings.length + ' — البريفات: ' + d.briefs.length); }


// ================= (5) نظام عقود نبضي (قراءة فقط — بدون أي بيانات بنكية) =================
const CONTRACTS_DB = '1JQxKnFWV1d5K-YP22b44VzujS3tpF6nOChtT3XYghmM';
function contractsData_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('ctr_v1');
  if (hit) return JSON.parse(hit);
  const v = SpreadsheetApp.openById(CONTRACTS_DB).getSheetByName('العقود').getDataRange().getValues(), H = (v[0] || []).map(h => String(h).trim()), c = n => H.indexOf(n);
  const ts = x => x instanceof Date ? Utilities.formatDate(x, 'Africa/Cairo', 'yyyy-MM-dd HH:mm') : String(x || '').trim();
  const contracts = v.slice(1).filter(r => String(r[c('رقم العقد')] || '').trim()).map(r => {
    let trade = ''; try { trade = JSON.parse(r[c('البيانات')] || '{}').tradeName || ''; } catch (e) {}
    return { no: String(r[c('رقم العقد')]).trim(), created: ts(r[c('تاريخ الإنشاء')]), staff: String(r[c('الموظف')] || '').trim(), status: String(r[c('الحالة')] || '').trim(),
      type: String(r[c('نوع العقد')] || '').trim(), name: String(r[c('اسم المنشأة')] || '').trim(), trade: String(trade).trim(), crNo: String(r[c('السجل التجاري')] || '').trim(),
      note: String(r[c('ملاحظة المدير')] || '').trim(), approvedAt: ts(r[c('تاريخ الاعتماد')]), url: String(r[c('رابط العقد المعتمد')] || '').trim(), updated: ts(r[c('آخر تعديل')]) };
  });
  const out = { contracts, at: Date.now() };
  try { cache.put('ctr_v1', JSON.stringify(out), 120); } catch (e) {}
  return out;
}

// ================= (6) المستندات الذكية للمدخل الإداري =================
function analyzeDoc_(b, user) {
  const apiKey = prop('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  const type = String(b.mimeType || '').toLowerCase(), content = [];
  if (b.data) {
    if (String(b.data).length > CFG.maxFileBytes * 1.4) throw new Error('حجم الملف أكبر من المسموح (15 ميجابايت)');
    if (type.includes('pdf')) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.data } });
    else if (/image\/(png|jpe?g|gif|webp)/.test(type)) content.push({ type: 'image', source: { type: 'base64', media_type: type.replace('jpg', 'jpeg'), data: b.data } });
    else throw new Error('نوع الملف غير مدعوم');
  }
  const cos = Array.isArray(b.companies) ? b.companies.map(c => String(c.id) + ': ' + String(c.name)).join(' | ') : '';
  const prompt = [
    'أنت محاسب قانوني خبير ومحلل مستندات لمجموعة شركات تعمل في السعودية ومصر. حلّل المستند وأعد كائن JSON فقط، بدون أي نص قبله أو بعده.',
    'الشركات المتاحة (المعرّف: الاسم): ' + cos,
    'طلب المستخدم: ' + (String(b.wish || '').slice(0, 500) || 'لا يوجد — افهم المطلوب من نوع المستند'),
    'اسم الملف: ' + String(b.fileName || '').slice(0, 200),
    'الحقول: {"type":"فاتورة مبيعات|فاتورة مشتريات|فاتورة ضريبية|مستخلص أعمال|إشعار دائن/مدين|كشف حساب بنكي|كشف رواتب|كشف حضور|قائمة عملاء|عقد|عرض سعر|إيصال مصروف|أخرى","company_id":"معرّف الشركة الأقرب أو null","company_reason":"","summary":"ملخص بجملتين بالفصحى","party":"المورد أو العميل","doc_no":"","date":"YYYY-MM-DD","currency":"SAR|EGP|USD|EUR","lines":[{"desc":"","qty":0,"price":0,"amount":0}],"subtotal":0,"vat_rate":0,"vat":0,"retention":0,"previous":0,"deductions":0,"total":0,"net_due":0,"journal":[{"account":"","debit":0,"credit":0}],"actions":[{"label":"وصف الإجراء بالفصحى","kind":"approval|task|archive|alert"}],"warnings":[""]}',
    'قواعد: ضريبة القيمة المضافة 15% في السعودية و14% في مصر ما لم يذكر المستند غير ذلك. في المستخلص: قيمة الأعمال المنفذة − المستخلصات السابقة − ضمان الأعمال المحتجز − الخصومات + الضريبة = الصافي المستحق. القيد متوازن. لملفات الإكسل: صف محتواها في summary وضع الإجماليات المهمة واقترح الإجراءات. اكتب الأرقام أرقامًا. لا تكتب أرقام حسابات بنكية كاملة. للكشوف الطويلة (رواتب، عملاء، حضور): اجعل lines أقل من 20 بندًا وأجمل الباقي في بند واحد، واكتب الملخص في جملتين، ولا تُكرّر بيانات كل موظف. لكشف الرواتب: total هو إجمالي الرواتب والحوافز للفترة، و date هو آخر يوم في الشهر، و party اسم الشركة.',
    b.text ? 'محتوى الملف:\n' + String(b.text).slice(0, 60000) : 'المستند مرفق.'
  ].join('\n');
  content.push({ type: 'text', text: prompt });
  const res = anthropicFetch_({
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: CFG.model, max_tokens: 8000, messages: [{ role: 'user', content }] })
  });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  const text = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const r = parseLoose_(text);
  if (!r) throw new Error(out.stop_reason === 'max_tokens' ? 'الملف كبير جدًا على التحليل دفعة واحدة؛ قسّمه إلى ملفين أو ارفع الورقة المطلوبة فقط' : 'تعذّر قراءة نتيجة التحليل، أعد المحاولة');
  r.analyzedBy = user.email || '';
  return r;
}

// ================= (4ب) الاستيراد والتخليص الجمركي: قراءة المستندات والمساعد =================
function claudeCall_(content, system, maxTokens) {
  const apiKey = prop('ANTHROPIC_API_KEY'); if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  const payload = { model: CFG.model, max_tokens: maxTokens || 4000, messages: [{ role: 'user', content }] }; if (system) payload.system = system;
  const res = anthropicFetch_({ method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, payload: JSON.stringify(payload) });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  return { text: (out.content || []).filter(c => c.type === 'text').map(c => c.text).join(''), stop: out.stop_reason };
}
const IMP_KINDS_ = {
  'فاتورة تجارية': 'Commercial Invoice',
  'بوليصة شحن': 'Bill of Lading أو Air Waybill',
  'شهادة منشأ': 'Certificate of Origin',
  'قائمة تعبئة': 'Packing List',
  'وثيقة تأمين': 'Insurance certificate',
  'شهادة مطابقة': 'Certificate of Conformity',
  'تقرير تحليل': 'Lab test report',
  'تفويض من العلامة التجارية': 'Brand authorization letter',
  'إقرار جمركي': 'Customs declaration',
  'فاتورة جمركية': 'Customs invoice',
  'إيصال سداد': 'Payment receipt'
};
/** قراءة مستند استيراد وإرجاع حقول منظمة مع درجة الثقة لكل حقل — لا تخمين أبدًا */
function impRead_(b, user) {
  if (!b.data) throw new Error('لا يوجد ملف');
  if (String(b.data).length > CFG.maxFileBytes * 1.4) throw new Error('حجم الملف أكبر من المسموح (15 ميجابايت)');
  const type = String(b.mimeType || '').toLowerCase(), content = [];
  if (type.includes('pdf')) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.data } });
  else if (/image\/(png|jpe?g|gif|webp)/.test(type)) content.push({ type: 'image', source: { type: 'base64', media_type: type.replace('jpg', 'jpeg'), data: b.data } });
  else throw new Error('نوع الملف غير مدعوم');
  const kind = IMP_KINDS_[b.kind] || 'مستند استيراد';
  content.push({ type: 'text', text: [
    'أنت مدقق مستندات استيراد وتخليص جمركي. المستند المتوقع: ' + kind + ' (اسم الملف: ' + String(b.fileName || '').slice(0, 150) + ').',
    'استخرج الحقول التالية وأعد كائن JSON فقط بلا أي نص قبله أو بعده:',
    '{"detected_type":"النوع الفعلي الذي تراه في المستند","matches_expected":true,"doc_no":"","date":"YYYY-MM-DD","supplier":"اسم البائع أو الشاحن","buyer":"اسم المشتري أو المرسل إليه","currency":"SAR|USD|EUR|...","total":0,"incoterm":"","origin_country":"","hs_codes":[""],"items":[{"desc":"","qty":0,"unit_price":0,"amount":0,"hs":""}],"packages":0,"gross_weight":0,"net_weight":0,"weight_unit":"kg","bl_or_awb_no":"","container_no":"","vessel_or_flight":"","port_loading":"","port_discharge":"","vins":[""],"expiry_dates":[""],"stamps_or_signatures":"present|missing|unclear","confidence":{"اسم_الحقل":"high|low"},"unreadable":["حقول موجودة لكنها غير مقروءة"],"notes":"ملاحظات قصيرة بالفصحى"}',
    'قواعد صارمة: انقل الأرقام والأسماء كما هي حرفيًا. إذا لم يرد الحقل في المستند اجعله null ولا تستنتجه. لا تحسب مجاميع من عندك: إن لم يُكتب الإجمالي فاجعله null. ضع في confidence قيمة low لأي حقل شككت في قراءته (خط غير واضح، ختم فوق النص، صورة منخفضة الجودة). إن كان المستند غير النوع المتوقع فاجعل matches_expected=false.'
  ].join('\n') });
  const r = claudeCall_(content, '', 6000), res = parseLoose_(r.text);
  if (!res) throw new Error('تعذّرت قراءة نتيجة التحليل، أعد المحاولة بصورة أوضح');
  res.readBy = user.email || ''; return res;
}
const IMP_KB_ = [
  'قاعدة معرفة (من دليل إجراءات الاستيراد في المملكة، حتى 26 ديسمبر 2026؛ وما كُتب معه «يُؤكَّد» يحتاج تأكيدًا). إن خالفت بيانات الشحنة المرفقة قاعدة هنا فالمرفق هو المعتمد:',
  '- المراحل الثماني: قبل الشراء، تجهيز المنشأة، الموافقات، الشحن، التفويض والبيان، المراجعة والتفتيش، السداد والفسح، الخروج والنقل.',
  '- يقدم البيان الجمركي في منصة فسح مخلص مرخص بتفويض من المستورد، أو مندوب مرخص يعمل لدى المستورد. ومنذ 17 مارس 2026 يُشترط أن يكون أخصائي التخليص والمندوب سعوديي الجنسية.',
  '- البيان المسبق إلزامي للشحن البحري منذ 29 أكتوبر 2025، أي قبل وصول السفينة.',
  '- المستندات: فاتورة تجارية، وقائمة تعبئة، وبوليصة شحن، وشهادة منشأ عند طلبها. ويجب أن تتطابق في الوصف والكمية والوزن والقيمة.',
  '- تفويض المخلص في فسح: يدخل المستورد بحساب منشأته، ثم يُدخل رقم رخصة المخلص ومدة التفويض، ثم «إنشاء تفويض»، وينتظر رسالة التأكيد. وخطاب التكليف الورقي لا يغني عنه.',
  '- من يفعل ماذا: المورد يصدر الفاتورة وشهادة المنشأ، وشركة الشحن تصدر البوليصة ثم إذن التسليم، والمخلص يحدد البند ويقدم البيان ويتابع الفسح، وهيئة الزكاة والضريبة والجمارك تراجع وتفتش وتحصّل، والمستورد مسؤول عن صحة المستندات.',
  '- لا تُشحن البضاعة قبل صدور الموافقات. وشهادة مطابقة التجميل الصادرة بعد الشحن لا تُقبل.',
  '- الحساب: القيمة الجمركية = البضاعة + الشحن + التأمين. مقابل الخدمات 0.15% منها بين 15 و500 ريال. الضريبة 15% × (القيمة الجمركية + الجمارك). نسبة الجمارك يحددها البند ويؤكدها المخلص، ولا تفترضها.',
  '- مستحضرات التجميل (هيئة الغذاء والدواء، منصة غد): إدراج كل منتج، وخطاب تفويض مصدق، وشهادة التصنيع الجيد، وشهادة مطابقة الشحنة، وترخيص المستودع. ودون شهادة مطابقة تُسحب عينات وقد تخرج البضاعة بتعهد بعدم التصرف حتى النتيجة.',
  '- الأجهزة الطبية (هيئة الغذاء والدواء): إذن التسويق MDMA شاملًا الطراز نفسه، وممثل معتمد للمصنع الأجنبي، وترخيص المستورد والمستودع، وصلاحية متبقية كافية، وكهرباء مطابقة للمملكة.',
  '- السيارات الجديدة: شهادة المطابقة الخليجية تصدر للشركة الصانعة وحدها ولا تصدر للتاجر، وبطاقة اقتصاد الوقود (يُؤكَّد)، والمصنع غير موقوف لدى هيئة المواصفات (تُراجع القائمة قبل كل شحنة)، ومطابقة أرقام الهياكل. لا تُستخدم سابر للسيارات.',
  '- سابر للسلع الاستهلاكية العامة: شهادة المنتج مدتها سنة، وشهادة الشحنة مدتها 60 يومًا وتصدر قبل تقديم البيان.',
  '- أخطاء تكلف مالًا: الشحن قبل الموافقة، واختلاف المستندات، وانتظار وصول السفينة لتقديم البيان، والبند الجمركي الخاطئ، والتأخر في إعادة الحاوية الفارغة (أجرة يومية لشركة الشحن)، والتأخر في المطار (تُحسب الأجرة غالبًا بالوزن، يُؤكَّد).',
  '- دليل الإجراءات كامل في صفحة «دليل الإجراءات» داخل القسم: المراحل، والمنتجات، والحساب، والأخطاء، والمصطلحات، والنماذج الخمسة عشر. وجّه إليها عند السؤال عن خطوة أو نموذج.',
  '- بعد الوصول تُحسب أجرة التخزين بعد أيام السماح بحسب تعرفة المحطة. والبضاعة التي عليها تعهد لا تُباع قبل نتيجة المختبر ورفع الحجز.',
  '- تُحفظ مستندات الشحنة خمس سنوات على الأقل.'
].join('\n');
/** مساعد القسم: يجيب من بيانات الشحنة وقاعدة المعرفة فقط ويحذّر من الأخطاء */
function impAsk_(b, user) {
  const q = String(b.question || '').slice(0, 1500); if (!q) throw new Error('اكتب سؤالك');
  const hist = (Array.isArray(b.history) ? b.history : []).slice(-6).map(h => (h.role === 'user' ? 'المستخدم: ' : 'المساعد: ') + String(h.text || '').slice(0, 800)).join('\n');
  const system = [
    'أنت مساعد استيراد وتخليص جمركي داخل نظام إدارة شركة سعودية. المستخدم مدير مالي ليست لديه خلفية جمركية، فاشرح ببساطة وبالفصحى المبسطة وبدون مصطلحات إلا مع شرحها.',
    'مهمتك: تعريف المستخدم بالصواب من الخطأ ومنع وقوعه في المخالفات. أجب فقط من (1) بيانات الشحنة المرفقة و(2) قاعدة المعرفة أدناه. لا تخترع أرقامًا ولا نسب رسوم ولا شروطًا. إن لم تكن متأكدًا فقل: «يُؤكَّد مع مخلص جمركي مرخّص أو هيئة الزكاة والضريبة والجمارك (19993)» ولا تخمّن.',
    'لا تقدّم قرارًا نهائيًا في التصنيف الجمركي أو القيمة، بل وجّه إلى المخلص أو القرار الجمركي المسبق.',
    'قدّم الخطر الأهم أولًا، ثم ما يجب فعله بخطوات قصيرة. لا تطل. أعد JSON فقط: {"answer":"","risks":["خطر قصير"],"next":["إجراء قصير"],"confirm":["ما يحتاج تأكيدًا من جهة رسمية"]}',
    IMP_KB_
  ].join('\n');
  const ctx = JSON.stringify(b.context || {}).slice(0, 14000);
  const r = claudeCall_([{ type: 'text', text: 'بيانات الشحنة والنظام:\n' + ctx + '\n\n' + (hist ? 'المحادثة السابقة:\n' + hist + '\n\n' : '') + 'سؤال المستخدم: ' + q }], system, 2500);
  const res = parseLoose_(r.text) || { answer: String(r.text || '').slice(0, 1500), risks: [], next: [], confirm: [] };
  return res;
}

/** استخراج JSON من رد النموذج حتى لو كان داخل أسوار ``` أو مقطوعًا في آخره */
function parseLoose_(text) {
  let t = String(text || '').replace(/```(?:json)?/gi, ''); const a = t.indexOf('{'); if (a < 0) return null; t = t.slice(a);
  const b = t.lastIndexOf('}'); if (b > 0) { try { return JSON.parse(t.slice(0, b + 1)); } catch (e) {} }
  const st = []; let inStr = false, esc = false, safe = -1, safeStack = [];
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{' || c === '[') st.push(c); else if (c === '}' || c === ']') { st.pop(); if (st.length) { safe = i + 1; safeStack = st.slice(); } else return JSON.parse(t.slice(0, i + 1)); }
    else if (c === ',' && st.length) { safe = i; safeStack = st.slice(); } }
  if (safe < 0) return null;
  try { return JSON.parse(t.slice(0, safe).replace(/,\s*$/, '') + safeStack.reverse().map(x => x === '{' ? '}' : ']').join('')); } catch (e) { return null; }
}

// ================= (5) مزامنة «قيود نبضي المتكامل» مع وافِق (شركة نبضي) =================
// الشيت هو المصدر: كل قيد جديد يظهر في تبويب «القيود» يُرسَل إلى وافِق كقيد يدوي.
// الإعداد: Project Settings ← Script properties ← WAFEQ_API_KEY (مفتاح وافِق — يضعه المدير بنفسه، لا يُكتب في أي ملف).
const WQ_BASE = 'https://api.wafeq.com/v1';
const WQ_TAB = 'مزامنة وافق';
/** حسابات الشيت ← رموزها في وافِق (شركة نبضي) */
const WQ_ACC = { 'البنك': '1113', 'مستحقات من ماي فاتورة': '116', 'مستحقات من تمارا': '117', 'مستحقات مزودي الخدمة': '220', 'إيراد عمولات الوساطة': '417', 'ضريبة القيمة المضافة — مخرجات': '218', 'مستحقات أرامكس (شحن)': '118' };
/** أسماء الجهات في الشيت التي تختلف عن اسمها في وافِق */
const WQ_ALIAS = { 'مجمع الرازي الدولي': 'مجمع الرازي الدولي الطبي', 'أرامكس': 'اراميكس', 'مركز المتحالف للاشعة التشخيصية': 'مركز المتحالف للاشعة التشخيصيه' };
/** قيود أُدخلت في وافِق يدويًا قبل تشغيل المزامنة — لا تُرسَل مرة ثانية */
const WQ_PRE = ['B-0001/1', 'B-0001/2', 'B-0002/1', 'B-0002/2', 'B-0002/3', 'B-0002/4', 'B-0003/1', 'B-0003/2', 'B-0003/3', 'B-0004/1', 'B-0004/2', 'B-0004/3'];
const WQ_MAX_PER_RUN = 25;

function wqKey_() { const k = prop('WAFEQ_API_KEY'); if (!k) throw new Error('ضع WAFEQ_API_KEY في Script properties'); return k; }
function wqCall_(method, path, body, idem) {
  const h = { Authorization: 'Api-Key ' + wqKey_(), Accept: 'application/json' };
  if (idem) h['X-Wafeq-Idempotency-Key'] = idem;
  const o = { method, headers: h, muteHttpExceptions: true };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(/^https?:/.test(path) ? path : WQ_BASE + path, o), t = r.getContentText(); let d = null;
  try { d = JSON.parse(t); } catch (e) {}
  return { code: r.getResponseCode(), data: d, text: t };
}
function wqList_(path) {
  let out = [], url = path, n = 0;
  while (url && n++ < 30) { const r = wqCall_('get', url); if (r.code !== 200 || !r.data) throw new Error('فشل جلب ' + path + ' (' + r.code + ')'); out = out.concat(r.data.results || []); url = r.data.next || null; }
  return out;
}
function wqMaps_() {
  const accs = {}; wqList_('/accounts/').forEach(a => { const c = String(a.code || a.account_code || '').trim(); if (c) accs[c] = a.id; });
  const cons = wqList_('/contacts/').map(c => ({ id: c.id, n: normAr_(c.name) }));
  return { accs, cons };
}
function wqContact_(maps, name) {
  const want = normAr_(WQ_ALIAS[name] || name); if (!want) return null;
  const exact = maps.cons.filter(c => c.n === want); if (exact.length === 1) return exact[0].id;
  if (exact.length > 1) return null;
  const part = maps.cons.filter(c => want.length > 5 && (c.n.includes(want) || want.includes(c.n)));
  return part.length === 1 ? part[0].id : null;
}
/** يقرأ تبويب «القيود» ويجمّع السطور حسب رقم القيد */
function wqEntries_() {
  const v = SpreadsheetApp.openById(QUYOOD_ID).getSheetByName('القيود').getDataRange().getValues();
  const hi = v.findIndex(r => String(r[0]).trim() === 'رقم القيد'); if (hi < 0) throw new Error('لم أجد رأس جدول القيود');
  const g = {}, order = [];
  v.slice(hi + 1).forEach(r => {
    const id = String(r[0] || '').trim(); if (!id) return;
    if (!g[id]) { g[id] = { id, date: ymd_(r[1]), type: String(r[2] || '').trim(), lines: [] }; order.push(id); }
    g[id].lines.push({ acc: String(r[3] || '').trim(), con: String(r[4] || '').trim(), desc: String(r[5] || '').trim(), dr: num_(r[6]), cr: num_(r[7]) });
  });
  return order.map(k => g[k]);
}
function wqHash_(e) { return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([e.date, e.lines])).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function wqUuid_(s) { const h = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20, 32); }
function wqTracker_() {
  const ss = SpreadsheetApp.openById(QUYOOD_ID); let sh = ss.getSheetByName(WQ_TAB);
  if (!sh) {
    sh = ss.insertSheet(WQ_TAB); sh.setRightToLeft(true);
    sh.appendRow(['رقم القيد', 'الحالة', 'الوقت', 'رقمه في وافِق', 'البصمة', 'ملاحظة']); sh.setFrozenRows(1);
    WQ_PRE.forEach(id => sh.appendRow([id, 'تم', new Date(), '', '', 'أُدخل في وافِق يدويًا قبل تشغيل المزامنة']));
  }
  const rows = sh.getDataRange().getValues(), map = {};
  rows.slice(1).forEach((r, i) => { if (r[0]) map[String(r[0]).trim()] = { row: i + 2, status: String(r[1]), hash: String(r[4] || ''), note: String(r[5] || '') }; });
  return { sh, map };
}
function wqSet_(t, id, status, wid, hash, note) {
  const vals = [id, status, new Date(), wid || '', hash || '', note || '']; const cur = t.map[id];
  if (cur) { t.sh.getRange(cur.row, 1, 1, 6).setValues([vals]); cur.status = status; cur.hash = hash || ''; cur.note = note || ''; }
  else { t.sh.appendRow(vals); t.map[id] = { row: t.sh.getLastRow(), status, hash: hash || '', note: note || '' }; }
}
/** يبني جسم الطلب لقيد واحد، أو يعيد { error } */
function wqBuild_(e, maps) {
  if (e.lines.length < 2) return { error: 'قيد ناقص الأسطر' };
  const lines = []; let sum = 0;
  for (const l of e.lines) {
    const code = WQ_ACC[l.acc]; if (!code) return { error: 'حساب غير معرّف في المزامنة: ' + l.acc };
    const aid = maps.accs[code]; if (!aid) return { error: 'حساب ' + code + ' غير موجود في وافِق' };
    const amt = Math.round((l.dr - l.cr) * 100) / 100; sum += amt;
    const li = { account: aid, amount: amt, amount_to_bcy: amt, currency: 'SAR', description: l.desc };
    if (l.con) { const cid = wqContact_(maps, l.con); if (!cid) return { error: 'الجهة غير موجودة أو مكررة في وافِق: ' + l.con }; li.contact = cid; }
    lines.push(li);
  }
  if (Math.abs(sum) > 0.005) return { error: 'القيد غير متوازن (' + sum.toFixed(2) + ')' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return { error: 'تاريخ غير صالح: ' + e.date };
  return { body: { date: e.date, reference: e.id, external_id: 'nabdi-' + e.id, notes: e.type + ' — ' + e.id + ' (من قيود نبضي المتكامل)', line_items: lines } };
}
/** المزامنة: dry = معاينة بلا إرسال، one = أول قيد جديد فقط */
function wqSync_(dry, one) {
  const t = wqTracker_(), maps = wqMaps_(), res = { sent: [], errors: [], changed: [], preview: [] };
  for (const e of wqEntries_()) {
    const h = wqHash_(e), cur = t.map[e.id];
    if (cur && cur.status === 'تم') { if (cur.hash && cur.hash !== h) { res.changed.push(e.id); if (!dry) wqSet_(t, e.id, 'تغيّر بعد الإرسال — راجع', '', cur.hash, 'عُدّل القيد في الشيت بعد إرساله؛ لم يُرسَل تعديل'); } continue; }
    if (cur && /^تغيّر/.test(cur.status)) continue;
    if (res.sent.length + res.preview.length >= (one ? 1 : WQ_MAX_PER_RUN)) break;
    const b = wqBuild_(e, maps);
    if (b.error) { if (!(cur && cur.status === 'خطأ' && cur.note === b.error)) res.errors.push(e.id + ': ' + b.error); if (!dry) wqSet_(t, e.id, 'خطأ', '', h, b.error); continue; }
    if (dry) { res.preview.push(e.id); continue; }
    const r = wqCall_('post', '/manual-journals/', b.body, wqUuid_('nabdi-' + e.id + '-' + h));
    if (r.code >= 200 && r.code < 300) { res.sent.push(e.id); wqSet_(t, e.id, 'تم', (r.data && r.data.id) || '', h, ''); }
    else { const m = 'رفض وافِق (' + r.code + '): ' + String(r.text).slice(0, 300); res.errors.push(e.id + ': ' + m); wqSet_(t, e.id, 'خطأ', '', h, m); }
  }
  return res;
}
/** تشغيل يدوي: التحقق من المفتاح */
function wafeqCheckKey() { ownerOnly_(); const r = wqCall_('get', '/organization/'); Logger.log(r.code === 200 ? 'المفتاح سليم — المنشأة: ' + ((r.data && (r.data.name || r.data.legal_name)) || '') : 'فشل (' + r.code + '): ' + String(r.text).slice(0, 200)); }
/** تشغيل يدوي: معاينة بلا إرسال */
function wafeqPreview() { ownerOnly_(); const r = wqSync_(true, false); Logger.log('سيُرسَل: ' + (r.preview.join('، ') || 'لا شيء') + '\nتغيّر بعد الإرسال: ' + (r.changed.join('، ') || 'لا شيء') + '\nأخطاء: ' + (r.errors.join(' | ') || 'لا شيء')); }
/** تشغيل يدوي: إرسال أول قيد جديد فقط (للتجربة الأولى) */
function wafeqSendOne() { ownerOnly_(); const r = wqSync_(false, true); Logger.log('أُرسل: ' + (r.sent.join('، ') || 'لا شيء') + '\nأخطاء: ' + (r.errors.join(' | ') || 'لا شيء')); }
/** المزامنة الكاملة — تُستدعى من المشغّل التلقائي أو يدويًا */
function wafeqSyncNow() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try {
    const r = wqSync_(false, false);
    if (r.errors.length || r.changed.length) { try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'مزامنة وافِق — تحتاج مراجعة', 'أخطاء:\n' + r.errors.join('\n') + '\n\nقيود تغيّرت بعد إرسالها:\n' + r.changed.join('\n') + '\n\nراجع تبويب «' + WQ_TAB + '» في شيت قيود نبضي.'); } catch (e) {} }
    Logger.log('أُرسل ' + r.sent.length + ' — أخطاء ' + r.errors.length);
  } finally { lock.releaseLock(); }
}
/** تشغيل مرة واحدة: مزامنة تلقائية كل 15 دقيقة */
function wafeqAutoOn() { ownerOnly_(); wafeqAutoOff(); ScriptApp.newTrigger('wafeqSyncNow').timeBased().everyMinutes(15).create(); }
function wafeqAutoOff() { ownerOnly_(); ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'wafeqSyncNow').forEach(t => ScriptApp.deleteTrigger(t)); }

// ================= (5ب) قيود البوابة الإدارية ← تبويب «قيود البوابة» =================
// البوابة الإدارية ترسل قيود شركة نبضي (عدا عمولات الحجوزات) إلى هذا التبويب، والنقل الليلي يُدخل ما حالته «جديد» في وافِق كمسودات.
// الحالات: جديد (يُنقل) | أُرسل (أُدخل في وافِق) | سابق — لا يُنقل (عولج قبل تشغيل الربط) | تغيّر بعد الإرسال — راجع | تغيّر بعد الإرسال — أُبلغ
const GW_TAB = 'قيود البوابة';
const GW_HEAD = ['رقم القيد', 'التاريخ', 'نوع القيد', 'كود الحساب', 'البيان', 'مدين', 'دائن', 'الحالة', 'البصمة', 'آخر تحديث'];
function gwCanRead_(idToken) {
  const r = UrlFetchApp.fetch(`https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/artifacts/${CFG.appId}/public/data/adm_docs?pageSize=1&mask.fieldPaths=id`, {
    headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  return r.getResponseCode() === 200;
}
function gwJournals_(b) {
  if (!gwCanRead_(b.idToken)) throw new Error('هذه العملية متاحة لمن يملك صلاحية المالية في البوابة فقط');
  const list = Array.isArray(b.entries) ? b.entries : []; if (list.length > 5000) throw new Error('عدد القيود أكبر من المسموح');
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100, txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const inc = [], seen = {};
  list.forEach(e => {
    if (!e) return; const id = 'GW-' + txt(e.id, 80), date = txt(e.date, 10);
    if (id === 'GW-' || seen[id] || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return; seen[id] = 1;
    const lines = (Array.isArray(e.lines) ? e.lines : []).slice(0, 60).map(l => ({ a: txt(l && l.a, 20), d: r2(l && l.d), c: r2(l && l.c) })).filter(l => l.a && (l.d || l.c));
    if (!lines.length) return;
    const desc = txt(e.desc, 180) + (txt(e.ref, 40) ? ' — ' + txt(e.ref, 40) : '');
    inc.push({ id, date, src: txt(e.src, 60), desc, lines, h: wqHash_({ date, lines }) });
  });
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(QUYOOD_ID); let sh = ss.getSheetByName(GW_TAB);
    if (!sh) {
      if (!b.backfill) throw new Error('لم يُجهَّز تبويب «' + GW_TAB + '» بعد');
      sh = ss.insertSheet(GW_TAB); sh.setRightToLeft(true); sh.getRange('A:E').setNumberFormat('@'); sh.getRange(1, 1, 1, GW_HEAD.length).setValues([GW_HEAD]).setFontWeight('bold'); sh.setFrozenRows(1);
    }
    const v = sh.getDataRange().getValues(), order = [], ex = {};
    v.slice(1).forEach(r => { const id = String(r[0] || '').trim(); if (!id) return; if (!ex[id]) { ex[id] = { rows: [], status: String(r[7] || ''), hash: String(r[8] || '') }; order.push(id); } ex[id].rows.push(r.slice(0, GW_HEAD.length)); });
    const now = new Date(), res = { added: 0, updated: 0, flagged: 0, same: 0 }, rowsOf = (e, st) => e.lines.map(l => [e.id, e.date, e.src, l.a, e.desc, l.d || '', l.c || '', st, e.h, now]);
    inc.forEach(e => {
      const cur = ex[e.id];
      if (!cur) { ex[e.id] = { rows: rowsOf(e, b.backfill ? 'سابق — لا يُنقل' : 'جديد') }; order.push(e.id); res.added++; return; }
      if (cur.hash === e.h) { res.same++; return; }
      const st = cur.status === 'جديد' || cur.status === 'سابق — لا يُنقل' ? cur.status : 'تغيّر بعد الإرسال — راجع';
      cur.rows = rowsOf(e, st); if (st === cur.status) res.updated++; else res.flagged++;
    });
    if (res.added || res.updated || res.flagged) {
      const out = []; order.forEach(id => ex[id].rows.forEach(r => out.push(r)));
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, GW_HEAD.length).clearContent();
      if (out.length) { sh.getRange(2, 1, out.length, 5).setNumberFormat('@'); sh.getRange(2, 1, out.length, GW_HEAD.length).setValues(out); }
    }
    return res;
  } finally { lock.releaseLock(); }
}

// ================= (6) المساعد الصوتي — الاجتماعات =================
// الكلام ← خانات اجتماع (Claude) ← تأكيد من المستخدم ← إنشاء الاجتماع في «برنامج اجتماعات نبضي»
// الإعدادات (Script properties): MEET_PIN = رمز دخول برنامج الاجتماعات (يضعه المدير بنفسه)
const MEET_URL = 'https://script.google.com/macros/s/AKfycbx7LbdNqiwMZ0PnWL7UxtlIpKqv93um8y-CXWjXjOOLg9gcNFBOADHGJUKDD1fH7BGBWQ/exec';
function meetCall_(payload) {
  const pin = prop('MEET_PIN');
  if (!pin) throw new Error('لم يُضبط رمز برنامج الاجتماعات (MEET_PIN) في إعدادات الخدمة بعد');
  const r = UrlFetchApp.fetch(MEET_URL, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify(Object.assign({}, payload, { pin })) });
  let o; try { o = JSON.parse(r.getContentText()); } catch (e) { throw new Error('برنامج الاجتماعات لا يستقبل الأوامر الصوتية بعد (يلزم نشر التحديث فيه)'); }
  if (!o.ok) throw new Error(o.error || 'تعذّر الاتصال ببرنامج الاجتماعات');
  return o.result;
}
function meetMeta_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('meet_meta');
  if (hit) return JSON.parse(hit);
  const m = meetCall_({ action: 'meta' });
  try { cache.put('meet_meta', JSON.stringify(m), 600); } catch (e) {}
  return m;
}
const WD_AR_ = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
function voiceMeetingParse_(b) {
  const apiKey = prop('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  const text = String(b.text || '').trim().slice(0, 1500);
  if (text.length < 3) throw new Error('لم أسمع كلامًا واضحًا، حاول مرة أخرى');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(b.today || '')) ? b.today : Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
  const wd = WD_AR_[new Date(today + 'T12:00:00Z').getUTCDay()];
  const emps = (meetMeta_().employees || []).map(String);
  const prompt = [
    'أنت مساعد صوتي لدى منصة نبضي. حوّل الكلام التالي إلى طلب إنشاء اجتماع. الكلام منقول من التعرّف الصوتي وقد يحتوي على أخطاء إملائية.',
    `اليوم: ${today} (${wd}) بتوقيت مصر. الموظفات المتاحات: ${emps.join('، ')}.`,
    'أعد كائن JSON فقط، بدون أي نص قبله أو بعده، بهذه الحقول (نصوص، وفارغة "" إذا لم تُذكر صراحة):',
    '{"intent":"meeting" أو "unsupported","type":"meeting" أو "demo" أو "","org":"اسم الجهة","contact":"اسم المسؤول","title":"صفته","city":"","phone":"أرقام فقط","date":"YYYY-MM-DD","time":"HH:mm بنظام 24 ساعة","tz":"cairo" أو "riyadh","employee":"اسم الموظفة كما في القائمة","supEmail":"","record":"yes" أو "","notes":"","unclear":["أسئلة قصيرة عن أي معلومة ناقصة أو غامضة"]}',
    'قواعد صارمة: لا تخترع أي قيمة لم تُذكر. type=demo إذا قيل «ديمو» أو «عرض تجريبي»، وmeeting إذا قيل «اجتماع»، وإلا فارغ. التواريخ النسبية (بكرة، بعد بكرة، الخميس الجاي) احسبها من تاريخ اليوم. الوقت: إذا لم يُذكر ما يحدد صباحًا أو مساءً وكانت الساعة من 1 إلى 11 فاترك time فارغًا وأضف سؤالًا في unclear؛ «الظهر» = 12:00. tz=riyadh فقط إذا قيل صراحة «بتوقيت السعودية/الرياض»، وإلا cairo، والوقت المكتوب يبقى كما قيل. employee يجب أن تطابق إحدى الأسماء في القائمة وإلا فارغ. الإيميل المنطوق اكتبه بصيغته الصحيحة فقط إذا كان واضحًا. record=yes فقط إذا طُلب التسجيل. إذا ذُكر وقتان متعارضان فاترك time فارغًا واكتب السؤال في unclear باختصار. اجعل كل سؤال في unclear جملة قصيرة جدًا، ولا تكتب أي شرح خارج JSON. إذا لم يكن الكلام طلب اجتماع فاجعل intent=unsupported.',
    'الكلام: «' + text.replace(/[«»]/g, '') + '»'
  ].join('\n');
  const res = anthropicFetch_({
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: CFG.model, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] })
  });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  const t = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const parsed = parseLoose_(t);
  if (!parsed || typeof parsed !== 'object') throw new Error(out.stop_reason === 'max_tokens' ? 'الرد جاء طويلًا ومقطوعًا، أعد المحاولة بجملة أقصر' : 'تعذّر فهم الطلب، حاول مرة أخرى');
  const r = voiceNormalize_(parsed, emps, today); r.employees = emps;
  return r;
}
/** تنظيف ما يعيده النموذج: لا يُقبل إلا ما يطابق الصيغ المعتمدة، وأي شيء غير مطابق يُترك فارغًا */
function voiceNormalize_(r, emps, today) {
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 120);
  const out = { intent: r.intent === 'meeting' ? 'meeting' : 'unsupported', type: ['meeting', 'demo'].indexOf(r.type) >= 0 ? r.type : '',
    org: str(r.org), contact: str(r.contact), title: str(r.title), city: str(r.city, 60), phone: str(r.phone, 20).replace(/[^\d+]/g, ''),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(r.date)) ? str(r.date) : '', time: /^([01]\d|2[0-3]):[0-5]\d$/.test(str(r.time)) ? str(r.time) : '',
    tz: r.tz === 'riyadh' ? 'riyadh' : 'cairo', employee: emps.indexOf(str(r.employee)) >= 0 ? str(r.employee) : '',
    supEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(r.supEmail)) ? str(r.supEmail).toLowerCase() : '', record: r.record === 'yes' ? 'yes' : '',
    notes: str(r.notes, 500), unclear: (Array.isArray(r.unclear) ? r.unclear : []).slice(0, 6).map(x => str(x, 140)).filter(Boolean) };
  if (out.date && out.date < today) { out.unclear.push('التاريخ المذكور قبل اليوم، راجعه'); out.date = ''; }
  // «بتوقيت الرياض» ← يُحوَّل إلى توقيت مصر لأن برنامج الاجتماعات يستقبل توقيت مصر
  if (out.tz === 'riyadh' && out.date && out.time) {
    const inst = tzInstant_(out.date, out.time, 'Asia/Riyadh');
    out.date = Utilities.formatDate(inst, 'Africa/Cairo', 'yyyy-MM-dd'); out.time = Utilities.formatDate(inst, 'Africa/Cairo', 'HH:mm'); out.tz = 'cairo';
    out.unclear.push('حُوِّل الوقت من توقيت الرياض إلى توقيت مصر');
  }
  return out;
}
function tzInstant_(dateStr, timeStr, tz) {
  let g = new Date(dateStr + 'T' + timeStr + ':00Z');
  for (let i = 0; i < 2; i++) { const shown = Utilities.formatDate(g, tz, "yyyy-MM-dd'T'HH:mm"); g = new Date(g.getTime() + (new Date(dateStr + 'T' + timeStr + ':00Z') - new Date(shown + ':00Z'))); }
  return g;
}
/** إنشاء الاجتماع بعد تأكيد المستخدم. requestId يمنع التكرار لو ضُغط الزر مرتين */
function voiceMeetingCreate_(b, user) {
  const f = b.form || {}, S = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
  const rid = S(b.requestId, 60);
  if (!/^[\w-]{8,60}$/.test(rid)) throw new Error('طلب غير صالح');
  const emps = (meetMeta_().employees || []).map(String);
  const form = { type: f.type === 'demo' ? 'demo' : 'meeting', org: S(f.org), contact: S(f.contact), title: S(f.title), city: S(f.city, 60), phone: S(f.phone, 20),
    date: S(f.date, 10), time: S(f.time, 5), employee: S(f.employee, 60), supEmail: S(f.supEmail, 120).toLowerCase(), record: f.record === 'yes' ? 'yes' : '', notes: S(f.notes, 500) };
  if (!form.org || !form.contact || !form.date || !form.time || !form.employee) throw new Error('أكمل الخانات المطلوبة: الجهة، المسؤول، التاريخ، الوقت، الموظفة');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.time)) throw new Error('صيغة التاريخ أو الوقت غير صحيحة');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supEmail)) throw new Error('اكتب إيميل مستلم البريف بشكل صحيح');
  if (emps.indexOf(form.employee) < 0) throw new Error('الموظفة غير موجودة في برنامج الاجتماعات');
  const r = meetCall_({ action: 'create', requestId: rid, form: form, by: user.email || '' });
  try { CacheService.getScriptCache().remove('meet_v1'); } catch (e) {} // ليظهر الاجتماع الجديد فورًا في قوائم الاجتماعات
  return r;
}

// ================= (7) المساعد الصوتي في نبضي CRM: تسجيل الإجراءات والعملاء =================
// لا يحفظ شيئًا: يحوّل الكلام إلى خانات يراجعها الموظف ويحفظها بنفسه. القوائم تأتي من الـCRM ولا يُقبل إلا ما يطابقها.
const A2D_ = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
function voiceCrmParse_(b) {
  const apiKey = prop('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  const mode = b.mode === 'client' ? 'client' : 'action';
  const text = String(b.text || '').trim().slice(0, 1500);
  if (text.length < 3) throw new Error('لم أسمع كلامًا واضحًا، حاول مرة أخرى');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(b.today || '')) ? b.today : Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
  const wd = WD_AR_[new Date(today + 'T12:00:00Z').getUTCDay()];
  const nowT = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.nowTime || '')) ? b.nowTime : Utilities.formatDate(new Date(), 'Africa/Cairo', 'HH:mm');
  const L = {}, src = b.lists || {};
  ['stages', 'channels', 'statuses', 'priorities', 'entities', 'cities'].forEach(k => { L[k] = (Array.isArray(src[k]) ? src[k] : []).slice(0, 40).map(x => String(x).slice(0, 60)); });
  const common = '"org":"اسم الجهة/العميل كما نُطق حرفيًا بدون أي إضافة أو أقواس أو ترجمة، بإملاء عربي صحيح (صيدلية لا صيدليه)","contact":"اسم الشخص المسؤول","phone":"أرقام فقط","city":"من قائمة المدن","entityType":"من قائمة أنواع الجهات","specialty":"التخصص","notes":"جملة قصيرة تلخّص ما حدث وسبب المتابعة بكلمات الموظف"';
  const schema = mode === 'client'
    ? '{"intent":"client" أو "unsupported",' + common + ',"address":"","statusNote":"","unclear":["أسئلة قصيرة جدًا"]}'
    : '{"intent":"action" أو "unsupported",' + common + ',"category":"من قائمة الإجراءات","channel":"من قائمة القنوات","status":"من قائمة الحالات","priority":"من قائمة الأولويات","statusNote":"ملاحظة عن حالة العميل","nextDate":"YYYY-MM-DD","nextTime":"HH:mm بنظام 24 ساعة","alsoWa":"yes" أو "","unclear":["أسئلة قصيرة جدًا"]}';
  const prompt = [
    mode === 'client' ? 'أنت مساعد صوتي لموظف مبيعات في نبضي. حوّل الكلام التالي إلى بيانات تسجيل عميل جديد. الكلام منقول من التعرّف الصوتي وقد يحتوي على أخطاء.'
      : 'أنت مساعد صوتي لموظف مبيعات في نبضي. حوّل الكلام التالي إلى تسجيل إجراء (مكالمة/واتساب/اجتماع…) تم مع عميل. الكلام منقول من التعرّف الصوتي وقد يحتوي على أخطاء.',
    `اليوم: ${today} (${wd}) والساعة الآن ${nowT} بتوقيت مصر.`,
    'القوائم المعتمدة (يجب أن تطابق الحقول إحدى عناصرها حرفيًا وإلا اتركها فارغة):',
    mode === 'client' ? '' : 'الإجراءات: ' + L.stages.join(' | ') + '\nالقنوات: ' + L.channels.join(' | ') + '\nالحالات: ' + L.statuses.join(' | ') + '\nالأولويات: ' + L.priorities.join(' | '),
    'أنواع الجهات: ' + L.entities.join(' | ') + '\nالمدن: ' + L.cities.join(' | '),
    'أعد كائن JSON فقط، بدون أي نص قبله أو بعده، بهذه الحقول (نصوص، وفارغة "" إذا لم تُذكر صراحة):',
    schema,
    'قواعد صارمة: لا تخترع أي قيمة لم تُذكر، ولا تخمّن الحالة أو الأولوية أو المدينة. الأرقام المنطوقة اكتبها أرقامًا. ' +
      (mode === 'client' ? '' : 'الإجراء: اخترْه فقط إذا كان واضحًا من الكلام (مثلًا «كلمته ومردش» = «مكالمة لم يتم الرد عليها»، «مهتم» = «عميل مهتم»)، وإلا فارغ مع سؤال في unclear. المدة النسبية مثل «بعد ربع ساعة» أو «كمان ساعة» أو «بعد ساعتين»: احسب nextDate وnextTime من الساعة الآن. القناة: «كلمته/اتصلت» = مكالمة هاتفية، «بعتله/كلمته واتساب» = واتساب، «قابلته» = اجتماع مباشر. التواريخ النسبية (بكرة، الخميس الجاي) احسبها من تاريخ اليوم. الوقت: إذا كانت الساعة من 1 إلى 11 ولم يُذكر صباحًا أو مساءً فاترك nextTime فارغًا وأضف سؤالًا؛ «الظهر» = 12:00. alsoWa=yes فقط إذا قيل إنه أُرسل واتساب أيضًا بعد المكالمة. ') +
      'إذا ذُكرت معلومتان متعارضتان فاتركها فارغة واكتب سؤالًا قصيرًا في unclear. لا تكتب أي شرح خارج JSON. إذا لم يكن الكلام ' + (mode === 'client' ? 'تسجيل عميل' : 'تسجيل إجراء') + ' فاجعل intent=unsupported.',
    'الكلام: «' + text.replace(/[«»]/g, '') + '»'
  ].filter(Boolean).join('\n');
  const res = anthropicFetch_({
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: CFG.model, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] })
  });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  const t = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const parsed = parseLoose_(t);
  if (!parsed || typeof parsed !== 'object') throw new Error(out.stop_reason === 'max_tokens' ? 'الرد جاء طويلًا ومقطوعًا، أعد المحاولة بجملة أقصر' : 'تعذّر فهم الكلام، حاول مرة أخرى');
  return voiceCrmNormalize_(parsed, mode, L, today);
}
function voiceCrmNormalize_(r, mode, L, today) {
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 120);
  const pick = (v, list) => { v = str(v, 80); return list.indexOf(v) >= 0 ? v : ''; };
  const out = { intent: r.intent === (mode === 'client' ? 'client' : 'action') ? r.intent : 'unsupported', org: str(r.org), contact: str(r.contact),
    phone: str(r.phone, 24).replace(/[٠-٩۰-۹]/g, d => A2D_[d]).replace(/[^\d+]/g, ''), city: pick(r.city, L.cities), entityType: pick(r.entityType, L.entities),
    specialty: str(r.specialty, 80), notes: str(r.notes, 500), statusNote: str(r.statusNote, 200),
    unclear: (Array.isArray(r.unclear) ? r.unclear : []).slice(0, 6).map(x => str(x, 140)).filter(Boolean) };
  if (mode === 'client') { out.address = str(r.address, 200); return out; }
  out.category = pick(r.category, L.stages); out.channel = pick(r.channel, L.channels); out.status = pick(r.status, L.statuses); out.priority = pick(r.priority, L.priorities);
  out.nextDate = /^\d{4}-\d{2}-\d{2}$/.test(str(r.nextDate)) ? str(r.nextDate) : ''; out.nextTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(str(r.nextTime)) ? str(r.nextTime) : '';
  out.alsoWa = r.alsoWa === 'yes' ? 'yes' : '';
  if (out.nextDate && out.nextDate < today) { out.unclear.push('تاريخ المتابعة المذكور قبل اليوم، راجعه'); out.nextDate = ''; }
  if (out.nextTime && !out.nextDate) { out.unclear.push('ذُكر وقت المتابعة بدون تاريخ، حدّد التاريخ'); out.nextTime = ''; }
  return out;
}

// ================= (8) تحويل الصوت إلى نص (للمساعد الصوتي) =================
// الإعداد: Project Settings ← Script properties ← OPENAI_API_KEY (مفتاح خدمة التحويل — يضعه المدير بنفسه، لا يُكتب في أي ملف).
// إن لم يُضبط تعود الواجهة تلقائيًا إلى تعرّف المتصفح.
function transcribe_(b) {
  const key = prop('OPENAI_API_KEY'); if (!key) throw new Error('STT_OFF');
  const raw = String(b.audio || '');
  if (raw.length < 500) throw new Error('التسجيل قصير جدًا');
  if (raw.length > 5 * 1024 * 1024) throw new Error('التسجيل طويل جدًا، قسّمه إلى جمل أقصر');
  const mime = String(b.mime || 'audio/webm').split(';')[0].toLowerCase();
  const ext = /mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : /mpeg|mp3/.test(mime) ? 'mp3' : 'webm';
  const names = (Array.isArray(b.hints) ? b.hints : []).slice(0, 40).map(x => String(x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40)).filter(Boolean);
  const prompt = 'تسجيل بلهجة مصرية عن عملاء وإجراءات واجتماعات لشركة نبضي الطبية: عيادة، مركز طبي، مجمع، مستشفى، صيدلية، مكالمة، واتساب، اجتماع، ديمو، متابعة، مهتم، توقيت الرياض.' + (names.length ? ' أسماء قد تُذكر: ' + names.join('، ') + '.' : '');
  const blob = Utilities.newBlob(Utilities.base64Decode(raw), mime, 'a.' + ext);
  let last = '';
  for (const model of ['gpt-4o-transcribe', 'gpt-transcribe', 'whisper-1']) {
    const r = UrlFetchApp.fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'post', headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true,
      payload: { file: blob, model: model, language: 'ar', prompt: prompt, response_format: 'json', temperature: '0' } });
    const code = r.getResponseCode(); let o = {}; try { o = JSON.parse(r.getContentText()); } catch (e) {}
    if (code === 200) { const t = String(o.text || '').trim(); if (!t) throw new Error('لم أسمع كلامًا واضحًا'); return { text: t, model: model }; }
    last = (o.error && o.error.message) || ('HTTP ' + code);
    if (code === 401 || code === 429) break;
  }
  throw new Error('تعذّر تحويل الصوت: ' + String(last).slice(0, 120));
}

// ================= (9) التدريب بالتمثيل: العميل المحاكى + تقييم الجلسة =================
// لا يحفظ شيئًا؛ الحفظ يتم من الـCRM. قاعدة المعلومات يعتمدها المدير وتُرسل مع كل طلب، ولا يُسمح للعميل المحاكى بمعلومة خارجها.
const TRAIN_PERSONAS_ = {
  busy: 'مدير عيادة مشغول جدًا، يتكلم بسرعة ويقطع الكلام ويريد الخلاصة في جملتين، ويقول إن ليس عنده وقت.',
  commission: 'مدير مركز طبي حريص على الأرباح ومتشكك في أي عمولة، ويسأل كثيرًا عن النسبة وعن مقابلها وعن الضريبة.',
  other: 'صيدلاني أو مدير يستخدم منصة أو نظام حجز آخر ويرى أنه لا يحتاج غيره، ويسأل ما الذي يميّز نبضي.',
  payment: 'مالك مركز يخاف تأخر المدفوعات وضياعها، ويسأل متى وكيف يستلم أمواله ومن المسؤول عن الرسوم.',
  evade: 'مدير يتهرب بلطف: يقول أرسلوا كل شيء على الواتساب وسأرد لاحقًا، ولا يعطي موعدًا محددًا.'
};
const TRAIN_LEVELS_ = { easy: 'سهل: متعاون نسبيًا، اعتراضاته قليلة ويقتنع بإجابة واضحة.', mid: 'متوسط: يطرح اعتراضين أو ثلاثة ولا يقتنع إلا بإجابة محددة.', hard: 'صعب: متشكك ومتشدد، يكرر الاعتراض إن لم تكن الإجابة مقنعة ومحددة، ولا يعطي موعدًا بسهولة.' };
function trainClean_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }
function trainCall_(prompt, maxTokens) {
  const apiKey = prop('ANTHROPIC_API_KEY'); if (!apiKey) throw new Error('لم يتم إعداد مفتاح Claude بعد');
  const res = anthropicFetch_({ method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, payload: JSON.stringify({ model: CFG.model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }) });
  const out = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude: ' + ((out.error && out.error.message) || res.getResponseCode()));
  const t = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return { obj: parseLoose_(t), stop: out.stop_reason, raw: t };
}
function trainCtx_(b) {
  const persona = TRAIN_PERSONAS_[b.scenario], level = TRAIN_LEVELS_[b.level];
  if (!persona || !level) throw new Error('اختر السيناريو والمستوى');
  const kb = trainClean_(b.kb, 7000); if (kb.length < 20) throw new Error('لم يعتمد المدير قاعدة معلومات التدريب بعد');
  return { persona, level, kb };
}
function trainTurn_(b) {
  const C = trainCtx_(b);
  const hist = (Array.isArray(b.history) ? b.history : []).slice(-16).map(h => ({ r: h && h.r === 'a' ? 'a' : 'u', t: trainClean_(h && h.t, 600) })).filter(h => h.t);
  const msg = trainClean_(b.message, 600), first = !!b.start;
  if (!first && msg.length < 2) throw new Error('اكتب أو قل شيئًا أولًا');
  const prompt = [
    'أنت تمثّل دور عميل حقيقي في تدريب موظف مبيعات جديد في شركة نبضي (منصة سعودية تربط المرضى بمقدمي الخدمات الطبية). الموظف يتصل بك لعرض الانضمام إلى المنصة.',
    'شخصيتك: ' + C.persona, 'مستوى الصعوبة: ' + C.level,
    'معلومات نبضي المعتمدة (هي المرجع الوحيد لأي معلومة عن نبضي: العمولات والتسوية والدفع…):\n' + C.kb,
    'قواعد: تكلم بلهجة سعودية بيضاء مهذبة وبجمل قصيرة (من جملة إلى ثلاث) كما في مكالمة هاتفية. لا تخرج من الدور ولا تعلّم الموظف ولا تلمّح له بالصواب. لا تخترع أي معلومة عن نبضي خارج المعلومات المعتمدة؛ وإن ذكر الموظف رقمًا أو ميزة تخالف المعلومات المعتمدة فأظهر استغرابك واطلب التأكيد دون أن تصحّح له. وإن سأل عن شيء عن عيادتك فاخترع له إجابة معقولة وثابتة. إن أحسن الموظف الإجابة فخفّف اعتراضك تدريجيًا، وإن راوغ فاضغط أكثر. أنهِ المكالمة (ended=true) عندما يُنهيها الموظف أو يتفقان على خطوة تالية أو ترفض بوضوح.',
    first ? 'ابدأ بالرد على الهاتف بجملة قصيرة طبيعية قبل أن يتكلم الموظف (مثل: ألو، نعم؟).' : 'سجل المكالمة حتى الآن:\n' + hist.map(h => (h.r === 'a' ? 'العميل: ' : 'الموظف: ') + h.t).join('\n') + '\nالموظف الآن: ' + msg,
    'أعد JSON فقط بدون أي نص آخر: {"reply":"كلامك كعميل","ended":false}'
  ].join('\n');
  const r = trainCall_(prompt, 600);
  const reply = trainClean_(r.obj && r.obj.reply, 500);
  if (!reply) throw new Error('تعذّر الرد، أعد المحاولة');
  return { reply: reply, ended: !!(r.obj && r.obj.ended === true) };
}
const TRAIN_DIMS_ = [['intro', 'التعريف بنبضي والقيمة للعميل'], ['discover', 'اكتشاف احتياج العميل'], ['objections', 'معالجة الاعتراضات'], ['accuracy', 'دقة المعلومات'], ['closing', 'طلب الخطوة التالية'], ['style', 'الأسلوب والاحتراف']];
function trainEval_(b) {
  const C = trainCtx_(b);
  const tr = (Array.isArray(b.transcript) ? b.transcript : []).slice(-40).map(h => ({ r: h && h.r === 'a' ? 'a' : 'u', t: trainClean_(h && h.t, 600) })).filter(h => h.t);
  const mine = tr.filter(h => h.r === 'u');
  if (mine.length < 3) return { tooShort: true, message: 'الجلسة قصيرة جدًا ولا تكفي للتقييم. أكمل المحادثة ثلاث ردود على الأقل.' };
  const text = tr.map(h => (h.r === 'a' ? 'العميل: ' : 'الموظف: ') + h.t).join('\n');
  const prompt = [
    'أنت مدرّب مبيعات خبير تقيّم جلسة تدريب لموظف جديد في نبضي. قيّم الموظف فقط (سطور «الموظف:»).',
    'سيناريو الجلسة: ' + C.persona + ' | ' + C.level,
    'معلومات نبضي المعتمدة (المرجع الوحيد للحكم على دقة المعلومات):\n' + C.kb,
    'سجل الجلسة:\n' + text,
    'قيّم كل محور من 0 إلى 10 بصرامة وإنصاف: ' + TRAIN_DIMS_.map(d => d[0] + '=' + d[1]).join('، ') + '. المحور «accuracy»: اخصم فقط عند وجود معلومة قالها الموظف تخالف المعلومات المعتمدة أو لم ترد فيها وادّعاها كحقيقة؛ ولا تعاقبه على ما لم يُسأل عنه.',
    'أعد JSON فقط: {"dims":{"intro":{"score":0,"note":"جملة"},"discover":{},"objections":{},"accuracy":{},"closing":{},"style":{}},"outcome":"اجتماع|تعاقد|رفض|معلّق","strengths":["نقطة قوة محددة"],"mistakes":[{"said":"عبارة منقولة حرفيًا من كلام الموظف","issue":"ما الخطأ","better":"الصياغة الأفضل"}],"kbConflicts":[{"said":"عبارة حرفية من كلام الموظف","kb":"ما تقوله المعلومات المعتمدة"}],"nextSteps":["تمرين محدد"]}',
    'قواعد: كل عبارة في said يجب أن تكون منقولة حرفيًا من كلام الموظف. لا تذكر أخطاء غير موجودة. اذكر 2 إلى 4 نقاط قوة و2 إلى 5 أخطاء كحد أقصى. اكتب بالعربية الفصحى المبسطة.'
  ].join('\n');
  const r = trainCall_(prompt, 3000), o = r.obj;
  if (!o || typeof o !== 'object') throw new Error(r.stop === 'max_tokens' ? 'التقييم طويل ومقطوع، أعد المحاولة' : 'تعذّر إنشاء التقييم، أعد المحاولة');
  const mineText = mine.map(h => h.t).join(' ');
  const inMine = s => { s = trainClean_(s, 300); return s.length >= 3 && mineText.indexOf(s) >= 0; };
  const dims = TRAIN_DIMS_.map(d => { const x = (o.dims && o.dims[d[0]]) || {}; let sc = Math.round(Number(x.score)); if (!isFinite(sc)) sc = 0; return { k: d[0], label: d[1], score: Math.max(0, Math.min(10, sc)), note: trainClean_(x.note, 220) }; });
  const overall = Math.round(dims.reduce((s, d) => s + d.score, 0) / dims.length * 10);
  const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
  return { overall: overall, outcome: ['اجتماع', 'تعاقد', 'رفض', 'معلّق'].indexOf(o.outcome) >= 0 ? o.outcome : 'معلّق', dims: dims,
    strengths: arr(o.strengths, 4).map(x => trainClean_(x, 200)).filter(Boolean),
    mistakes: arr(o.mistakes, 5).filter(m => m && inMine(m.said)).map(m => ({ said: trainClean_(m.said, 300), issue: trainClean_(m.issue, 240), better: trainClean_(m.better, 300) })),
    kbConflicts: arr(o.kbConflicts, 4).filter(m => m && inMine(m.said)).map(m => ({ said: trainClean_(m.said, 300), kb: trainClean_(m.kb, 300) })),
    nextSteps: arr(o.nextSteps, 4).map(x => trainClean_(x, 200)).filter(Boolean) };
}

// ================= (10) تنبيه مفتاح Claude: رسالة لصاحب الحساب إذا رفضت Claude المفتاح =================
const KEY_ALERT_EVERY_ = 20 * 3600 * 1000;
/** كل طلبات Claude تمر من هنا: نفس الرد السابق تمامًا، مع تنبيه إذا رُفض المفتاح */
function anthropicFetch_(opts) {
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', opts);
  try { keyWatch_(res); keyCheckOn_(); } catch (e) { console.error('keyWatch: ' + e); }
  return res;
}
/** يتعرّف على رفض المفتاح (منتهٍ أو موقوف أو محذوف أو بلا صلاحية) ولا ينبّه على الأعطال الأخرى */
function keyWatch_(res) {
  const code = res.getResponseCode(); if (code !== 401 && code !== 403) return false;
  let err = {}; try { err = JSON.parse(res.getContentText()).error || {}; } catch (e) {}
  if (code === 403 && err.type !== 'permission_error') return false;
  keyAlert_(String(err.message || ('HTTP ' + code)).slice(0, 200)); return true;
}
/** رسالة واحدة على الأكثر كل 20 ساعة، إلى صاحب الحساب فقط، ولا تحتوي على المفتاح */
function keyAlert_(reason) {
  const P = PropertiesService.getScriptProperties(), last = Number(P.getProperty('KEY_ALERT_AT') || 0);
  if (Date.now() - last < KEY_ALERT_EVERY_) return;
  P.setProperty('KEY_ALERT_AT', String(Date.now()));
  try {
    MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'منصة نبضي', subject: 'تنبيه: مفتاح Claude في نظام نبضي متوقف', htmlBody:
      '<div dir="rtl" style="text-align:right;font-family:Tahoma,Arial,sans-serif;line-height:1.9">' +
      '<p><b>رفضت Claude مفتاح نظام نبضي (الـCRM والبوابة الإدارية).</b></p>' +
      '<p>المتوقف الآن: مراجعة المستندات والمساعد الذكي والأوامر الصوتية. أما بيانات العملاء وباقي النظام فتعمل كالمعتاد.</p>' +
      '<p>الحل: مفتاح جديد من صفحة API keys في موقع Claude بمدة انتهاء Never، ثم يوضع مكان القديم أمام ANTHROPIC_API_KEY في إعدادات مشروع «خدمة نبضي الذكية».</p>' +
      '<p style="color:#666">سبب الرفض كما ورد: ' + String(reason).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p></div>' });
  } catch (e) { P.deleteProperty('KEY_ALERT_AT'); throw e; }
}
/** فحص يومي بلا تكلفة، حتى يصل التنبيه ولو لم يستخدم أحد المساعد */
function claudeKeyCheck() {
  const key = prop('ANTHROPIC_API_KEY'); if (!key) { keyAlert_('لا يوجد مفتاح محفوظ'); return; }
  keyWatch_(UrlFetchApp.fetch('https://api.anthropic.com/v1/models?limit=1', { muteHttpExceptions: true, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }));
}
/** يشغّل الفحص اليومي مرة واحدة تلقائيًا (9 صباحًا بتوقيت القاهرة) */
function keyCheckOn_() {
  const P = PropertiesService.getScriptProperties(); if (P.getProperty('KEY_CHECK_ON')) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    if (P.getProperty('KEY_CHECK_ON')) return;
    if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'claudeKeyCheck')) ScriptApp.newTrigger('claudeKeyCheck').timeBased().everyDays(1).atHour(9).inTimezone('Africa/Cairo').create();
    P.setProperty('KEY_CHECK_ON', '1');
  } finally { lock.releaseLock(); }
}
