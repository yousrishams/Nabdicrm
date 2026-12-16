/**
 * إضافة إلى «برنامج اجتماعات نبضي» (Apps Script) — تُلصق في Code.gs كما هي ثم يُنشر إصدار جديد من تطبيق الويب.
 * تتيح للمساعد الصوتي في المدخل الإداري إنشاء اجتماع بنفس خطوات النموذج (رابط Meet + تقويم + رسائل + تسجيل في الشيت).
 * الحماية: نفس رمز الدخول PIN المعتمد في البرنامج. ومعرّف الطلب يمنع تكرار الاجتماع لو أُعيد الإرسال.
 */
function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    mPin_(b.pin);
    if (b.action === 'meta') return out({ ok: true, result: { employees: CONFIG.EMPLOYEES } });
    if (b.action === 'create') {
      var rid = String(b.requestId || '');
      if (!/^[\w-]{8,60}$/.test(rid)) throw new Error('طلب بلا معرّف');
      var lock = LockService.getScriptLock(); lock.waitLock(25000);
      try {
        var cache = CacheService.getScriptCache(), key = 'vr_' + rid, hit = cache.get(key);
        if (hit) return out({ ok: true, result: JSON.parse(hit), repeated: true });
        var f = b.form || {}; f.pin = b.pin;
        var res = createMeeting(f);
        try { cache.put(key, JSON.stringify(res), 600); } catch (x) {}
        return out({ ok: true, result: res });
      } finally { lock.releaseLock(); }
    }
    throw new Error('أمر غير معروف');
  } catch (err) { return out({ ok: false, error: String(err.message || err) }); }
}
