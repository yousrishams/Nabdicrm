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
  dailyLimitPerUser: 150,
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
    const user = verifyUser_(body.idToken);
    if (body.action === 'review') return json({ ok: true, result: reviewDoc_(body, user) });
    if (body.action === 'remind') return json({ ok: true, result: sendReminder_(body) });
    if (body.action === 'finance') return json({ ok: true, result: financeFor_(body) });
    if (body.action === 'financeAll') return json({ ok: true, result: financeAll_() });
    if (body.action === 'contractsAll') return json({ ok: true, result: contractsData_() });
    if (body.action === 'meetingsAll') return json({ ok: true, result: meetingsData_() });
    return json({ ok: false, error: 'طلب غير معروف' });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) });
  }
}
function doGet(e) {
  if (e && e.parameter && e.parameter.u) return uploadPage_(String(e.parameter.u));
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

  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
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
const ymd_ = v => v instanceof Date ? Utilities.formatDate(v, 'Asia/Riyadh', 'yyyy-MM-dd') : String(v || '').slice(0, 10);
function financeData_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fin_v2');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(QUYOOD_ID);
  const b = ss.getSheetByName('الحجوزات').getDataRange().getValues();
  const hi = b.findIndex(r => String(r[0]).trim() === 'رقم الحجز');
  const H = b[hi] || [], col = name => H.findIndex(h => String(h).trim().startsWith(name));
  const c = { no: col('رقم الحجز'), date: col('تاريخ التحصيل'), prov: col('المزود'), service: col('الخدمة'), price: col('سعر الخدمة'), total: col('إجمالي المحصّل'), comm: col('العمولة الصافية'), commVat: col('ضريبة العمولة'), due: col('صافي مستحق المزود'), paid: col('تاريخ سداد المزود'), stage: col('المرحلة') };
  const bookings = b.slice(hi + 1).filter(r => String(r[c.no] || '').trim() && String(r[c.prov] || '').trim()).map(r => ({
    no: String(r[c.no]).trim(), date: ymd_(r[c.date]), prov: String(r[c.prov]).trim(), service: c.service >= 0 ? String(r[c.service] || '').trim() : '', total: num_(r[c.total]), price: num_(r[c.price]),
    comm: num_(r[c.comm]) + num_(r[c.commVat]), due: num_(r[c.due]), paid: !!String(r[c.paid] || '').trim(), stage: String(r[c.stage] || '').trim() }));
  const v = ss.getSheetByName('سجل السندات').getDataRange().getValues(), VH = v[0] || [], vc = n => VH.findIndex(h => String(h).trim() === n);
  const vouchers = v.slice(1).filter(r => String(r[vc('رقم السند')] || '').trim()).map(r => ({ no: String(r[vc('رقم السند')]), date: ymd_(r[vc('تاريخ السند')]), prov: String(r[vc('المزود')] || '').trim(), net: num_(r[vc('الصافي')]), status: String(r[vc('الحالة')] || '') }));
  const out = { bookings, vouchers, at: Date.now() };
  try { cache.put('fin_v2', JSON.stringify(out), 600); } catch (e) {}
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
function checkFinance() { ownerOnly_(); CacheService.getScriptCache().remove('fin_v2'); const d = financeData_(); Logger.log('الحجوزات: ' + d.bookings.length + ' — السندات: ' + d.vouchers.length); }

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


// ================= (6) رابط رفع المستندات للعميل =================
const UPLOAD_KINDS = { cr: 'السجل التجاري', vat: 'الشهادة الضريبية', license: 'الترخيص', address: 'العنوان الوطني', iban: 'شهادة الآيبان', logo: 'الشعار (اللوجو)', media: 'صور الباقات والعروض والمنتجات', doctors: 'صور الأطباء' };
const UPLOAD_MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/;
const fsBase_ = () => `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/artifacts/${CFG.appId}/public/data`;
const fsHeaders_ = () => ({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': CFG.projectId });
function toFs_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs_) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(k => f[k] = toFs_(v[k])); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
}
function folderByToken_(t) {
  if (!/^[A-Za-z0-9]{24,64}$/.test(t)) throw new Error('الرابط غير صالح');
  const q = { structuredQuery: { from: [{ collectionId: 'clientFolders' }], where: { fieldFilter: { field: { fieldPath: 'uploadToken' }, op: 'EQUAL', value: { stringValue: t } } }, limit: 1 } };
  const r = UrlFetchApp.fetch(fsBase_() + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(q), headers: fsHeaders_(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('تعذّر الاتصال، يُرجى المحاولة لاحقًا');
  const hit = (JSON.parse(r.getContentText()) || []).find(x => x.document);
  if (!hit) throw new Error('الرابط غير صالح أو انتهت صلاحيته');
  const d = hit.document, o = {}; for (const k in (d.fields || {})) o[k] = fsValue_(d.fields[k]);
  if (o.deletedAt || !o.uploadTokenExp || Number(o.uploadTokenExp) < Date.now()) throw new Error('انتهت صلاحية الرابط، يُرجى طلب رابط جديد من فريق نبضي');
  o._name = d.name; o._id = d.name.split('/').pop();
  return o;
}
function uploadInfo(t) {
  const f = folderByToken_(t), docs = f.docs || {};
  const kinds = Object.keys(UPLOAD_KINDS).filter(k => String(docs[k] || '').trim() !== 'لا يوجد').map(k => ({ k, label: UPLOAD_KINDS[k], done: String(docs[k] || '').trim() === 'نعم' || ((f.files || {})[k] || []).length > 0 }));
  return { name: f.centerName || f.clientName || '', kinds };
}
function uploadFile(t, k, name, mime, b64) {
  if (!UPLOAD_KINDS[k]) throw new Error('نوع المستند غير معروف');
  if (!UPLOAD_MIME.test(String(mime || ''))) throw new Error('يُرجى رفع ملف PDF أو صورة فقط');
  const cache = CacheService.getScriptCache(), ck = 'up_' + t, n = Number(cache.get(ck) || 0);
  if (n >= 40) throw new Error('تم تجاوز الحد المسموح من الملفات، يُرجى التواصل مع فريق نبضي');
  const bytes = Utilities.base64Decode(String(b64 || ''));
  if (!bytes.length || bytes.length > CFG.maxFileBytes) throw new Error('حجم الملف يجب ألا يتجاوز 15 ميجابايت');
  const f = folderByToken_(t);
  const seg = x => String(x || '').replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80);
  const path = `artifacts/${CFG.appId}/clients/folder_${seg(f._id)}/${k}/${Date.now()}_${Utilities.getUuid().slice(0, 6)}_${seg(name) || 'file'}`;
  const dlTok = Utilities.getUuid(), bucket = 'nabdi-crm.firebasestorage.app', boundary = 'nb' + Utilities.getUuid().replace(/-/g, '');
  const meta = JSON.stringify({ name: path, contentType: mime, metadata: { firebaseStorageDownloadTokens: dlTok, uploadedBy: 'client-link', fieldKey: k } });
  const body = Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n').getBytes()
    .concat(bytes).concat(Utilities.newBlob('\r\n--' + boundary + '--').getBytes());
  const up = UrlFetchApp.fetch(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=multipart`, { method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: body, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (up.getResponseCode() !== 200) throw new Error('تعذّر رفع الملف، يُرجى المحاولة مرة أخرى');
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=${dlTok}`;
  const kb = bytes.length / 1024, now = Date.now();
  const item = { name: String(name || 'file').slice(0, 120), size: kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB', sizeBytes: bytes.length, type: mime, url, storagePath: path, uploadedAt: now, by: 'العميل (رابط الرفع)' };
  const files = f.files || {}; files[k] = (files[k] || []).concat([item]);
  const docs = f.docs || {}; docs[k] = 'نعم';
  const log = (f.log || []).concat([{ at: now, by: 'العميل', what: `رفع العميل ملفًا في «${UPLOAD_KINDS[k]}» عبر رابط الرفع` }]);
  const fields = { files: toFs_(files), docs: toFs_(docs), log: toFs_(log), updatedAt: toFs_(now), updatedBy: toFs_('العميل (رابط الرفع)'), clientUploadAt: toFs_(now) };
  const mask = Object.keys(fields).map(x => 'updateMask.fieldPaths=' + x).join('&');
  const pr = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + f._name + '?' + mask, { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields }), headers: fsHeaders_(), muteHttpExceptions: true });
  if (pr.getResponseCode() !== 200) throw new Error('تم رفع الملف، لكن تعذّر تسجيله، يُرجى إبلاغ فريق نبضي');
  cache.put(ck, String(n + 1), 21600);
  return uploadInfo(t);
}
function uploadPage_(t) {
  const h = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}body{margin:0;font-family:Tajawal,Arial,sans-serif;background:#f5f3fa;color:#1f1535}.w{max-width:620px;margin:0 auto;padding:18px}
.hd{background:linear-gradient(135deg,#5b2a86,#7c3aed);color:#fff;border-radius:16px;padding:20px;text-align:center}.hd h1{margin:0 0 6px;font-size:22px}.hd p{margin:0;opacity:.9}
.c{background:#fff;border-radius:14px;padding:14px 16px;margin-top:12px;box-shadow:0 2px 8px rgba(60,20,100,.06);display:flex;align-items:center;justify-content:space-between;gap:10px}
.c b{font-size:16px}.ok{color:#16a34a;font-size:13px}.need{color:#b45309;font-size:13px}label.btn{background:#5b2a86;color:#fff;border-radius:10px;padding:9px 14px;cursor:pointer;white-space:nowrap;font-size:14px}
label.btn.done{background:#e9e3f5;color:#5b2a86}input[type=file]{display:none}.msg{margin-top:12px;padding:12px;border-radius:10px;display:none}.msg.e{display:block;background:#fee2e2;color:#991b1b}.msg.s{display:block;background:#dcfce7;color:#166534}
.ft{text-align:center;color:#6b6280;font-size:13px;margin:18px 0}</style></head><body><div class="w">
<div class="hd"><h1>منصة نبضي</h1><p id="nm">جارٍ التحميل…</p></div><div id="list"></div><div class="msg" id="msg"></div>
<div class="ft">يُقبل ملف PDF أو صورة، بحد أقصى 15 ميجابايت للملف. بياناتكم محفوظة لدى منصة نبضي ولا تُستخدم إلا لتفعيل حسابكم.</div></div>
<script>
var T=${JSON.stringify(t)};
function m(t,ok){var x=document.getElementById('msg');x.textContent=t;x.className='msg '+(ok?'s':'e');}
function draw(r){document.getElementById('nm').textContent='رفع مستندات: '+r.name;
 document.getElementById('list').innerHTML=r.kinds.map(function(x){return '<div class="c"><div><b>'+x.label+'</b><div class="'+(x.done?'ok':'need')+'">'+(x.done?'✓ تم الاستلام':'مطلوب')+'</div></div><label class="btn'+(x.done?' done':'')+'">'+(x.done?'رفع ملف إضافي':'رفع الملف')+'<input type="file" accept="application/pdf,image/*" data-k="'+x.k+'"></label></div>';}).join('');}
document.addEventListener('change',function(e){var i=e.target;if(!i.dataset||!i.dataset.k||!i.files[0])return;var f=i.files[0];
 if(f.size>15*1024*1024){m('حجم الملف يجب ألا يتجاوز 15 ميجابايت');return;}m('جارٍ رفع '+f.name+'…',true);
 var rd=new FileReader();rd.onload=function(){var b64=String(rd.result).split(',')[1];
  google.script.run.withSuccessHandler(function(r){draw(r);m('✓ تم رفع '+f.name+' بنجاح، شكرًا لكم.',true);}).withFailureHandler(function(x){m((x&&x.message)||'تعذّر الرفع، يُرجى المحاولة مرة أخرى');}).uploadFile(T,i.dataset.k,f.name,f.type||'application/octet-stream',b64);};
 rd.readAsDataURL(f);});
google.script.run.withSuccessHandler(draw).withFailureHandler(function(x){document.getElementById('nm').textContent='';m((x&&x.message)||'الرابط غير صالح');}).uploadInfo(T);
</script></body></html>`;
  return HtmlService.createHtmlOutput(h).setTitle('رفع المستندات — منصة نبضي').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
