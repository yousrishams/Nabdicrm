// المساعد الصوتي — المرحلة الأولى: إنشاء الاجتماعات
// الكلام ← فهم (Claude عبر الخدمة الذكية) ← بطاقة مراجعة وتأكيد ← إنشاء الاجتماع في «برنامج اجتماعات نبضي».
// لا يُحفظ شيء قبل ضغط «تأكيد وإنشاء»، ولا تُملأ أي خانة لم تُذكر في الكلام.
let N, esc, $;
const V = { open: false, listening: false, rec: null, text: '', busy: '', res: null, done: null, err: '', rid: '', meta: [] };
const REQ = [['org', 'الجهة'], ['contact', 'المسؤول'], ['date', 'التاريخ'], ['time', 'الوقت'], ['employee', 'الموظفة'], ['supEmail', 'إيميل البريف'], ['type', 'النوع']];
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const canUse = () => { try { return !!N.voiceOk(); } catch (e) { return false; } };
const myEmp = emps => { const me = String((N.meName && N.meName()) || '').trim().split(/\s+/)[0]; return me ? (emps.find(e => e === me || e.startsWith(me) || me.startsWith(e)) || '') : ''; };
const lastSup = () => { try { return localStorage.getItem('nabdiGwSup') || ''; } catch (e) { return ''; } };

export function init(NG) {
  N = NG; ({ esc, $ } = N);
  const css = document.createElement('style');
  css.textContent = `.vfab{position:fixed;left:18px;bottom:18px;z-index:60;width:54px;height:54px;border-radius:50%;border:0;background:var(--p,#5A3A8A);color:#fff;box-shadow:0 6px 18px rgba(60,30,110,.35);cursor:pointer;display:grid;place-items:center}
.vfab.on{background:var(--bad,#b3261e)}.vfab svg{width:24px;height:24px}
.vbg{position:fixed;inset:0;background:rgba(20,12,40,.45);z-index:70;display:flex;align-items:flex-end;justify-content:center}
.vbox{background:#fff;width:min(640px,100%);max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px 24px;direction:rtl;box-shadow:0 -10px 40px rgba(30,20,60,.25)}
@media(min-width:700px){.vbg{align-items:center}.vbox{border-radius:18px}}
.vbox h3{margin:0 0 4px;font-size:17px}.vbox .sub{color:var(--mute,#6f6885);font-size:13px;margin-bottom:12px}
.vbox textarea,.vbox input,.vbox select{width:100%;box-sizing:border-box;font:inherit;border:1px solid var(--line,#ebe7f3);border-radius:10px;padding:8px 10px;background:#fff}
.vbox textarea{min-height:84px;resize:vertical}.vbox label{display:block;font-size:12.5px;color:var(--mute,#6f6885);margin:8px 0 3px}.vbox label b{color:var(--bad,#b3261e)}
.vg{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}@media(max-width:520px){.vg{grid-template-columns:1fr}}
.vbox .miss{border-color:var(--bad,#b3261e);background:#fff7f6}.vrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.vq{background:#fff8e6;border:1px solid #f0dca0;border-radius:10px;padding:8px 10px;margin-top:10px;font-size:13px;color:#7a5a00}
.vok{background:#eefaf3;border:1px solid #b9e5cd;border-radius:10px;padding:10px;margin-top:8px;font-size:13.5px}
.vbox a.vb{text-decoration:none;display:inline-block}.vb{border:0;background:var(--p,#5A3A8A);color:#fff;border-radius:10px;padding:9px 15px;cursor:pointer;font:inherit;font-weight:600}.vb.g{background:#fff;border:1px solid var(--line,#ebe7f3);color:var(--ink,#1a1528)}.vb:disabled{opacity:.6;cursor:default}.vchip{border:1px dashed var(--line,#ebe7f3);background:var(--line2,#f3f0f8);border-radius:999px;padding:3px 10px;font-size:12px;cursor:pointer;margin-top:4px;display:inline-block}`;
  document.head.appendChild(css);
  const fab = document.createElement('button');
  fab.className = 'vfab hidden'; fab.id = 'vFab'; fab.title = 'المساعد الصوتي'; fab.setAttribute('aria-label', 'المساعد الصوتي');
  fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>';
  fab.onclick = () => { V.open = true; V.done = null; V.res = null; V.err = ''; V.text = ''; V.rid = ''; draw(); };
  document.body.appendChild(fab);
  const host = document.createElement('div'); host.id = 'vHost'; document.body.appendChild(host);
  N.onVoiceTick = () => { fab.classList.toggle('hidden', !canUse()); };
  setInterval(() => N.onVoiceTick(), 1500); N.onVoiceTick();
}

function stop() { try { V.rec && V.rec.stop(); } catch (e) {} V.listening = false; }
function listen() {
  const R = SR();
  if (!R) { V.err = 'المتصفح لا يدعم الإملاء الصوتي. استخدم Google Chrome، أو اكتب الطلب في الخانة.'; draw(); return; }
  if (V.listening) { stop(); draw(); return; }
  const r = new R(); V.rec = r; r.lang = 'ar-EG'; r.interimResults = true; r.continuous = true;
  const base = V.text ? V.text.trim() + ' ' : '';
  r.onresult = ev => { let s = ''; for (let i = 0; i < ev.results.length; i++) s += ev.results[i][0].transcript; V.text = base + s; const ta = $('vText'); if (ta) ta.value = V.text; };
  r.onerror = ev => { V.listening = false; V.err = ev.error === 'not-allowed' ? 'لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.' : (ev.error === 'no-speech' ? 'لم أسمع صوتًا، حاول مرة أخرى.' : ''); draw(); };
  r.onend = () => { V.listening = false; draw(); };
  V.err = ''; V.listening = true; try { r.start(); } catch (e) { V.listening = false; } draw();
}

async function parse() {
  const text = ($('vText') ? $('vText').value : V.text).trim(); V.text = text;
  if (text.length < 3) { V.err = 'قل أو اكتب طلب الاجتماع أولًا.'; draw(); return; }
  stop(); V.busy = 'parse'; V.err = ''; V.res = null; draw();
  try {
    const r = await N.aiCall('voiceMeetingParse', { text, today: N.cairoDate() });
    V.meta = r.employees || [];
    if (r.intent !== 'meeting') V.err = 'في هذه المرحلة أنفّذ طلبات «إنشاء اجتماع» فقط. أعد صياغة الطلب.';
    else { V.res = r; V.rid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)); }
  } catch (e) { V.err = e.message || 'تعذّر فهم الطلب'; }
  V.busy = ''; draw();
}
function formVals() {
  const g = id => ($(id) ? $(id).value.trim() : '');
  return { type: g('vType'), org: g('vOrg'), contact: g('vContact'), title: g('vTitle'), city: g('vCity'), phone: g('vPhone'), date: g('vDate'), time: g('vTime'),
    employee: g('vEmp'), supEmail: g('vSup').toLowerCase(), record: $('vRec') && $('vRec').checked ? 'yes' : '', notes: g('vNotes') };
}
async function create() {
  const f = formVals();
  const miss = REQ.filter(([k]) => !f[k]);
  if (miss.length) { V.err = 'أكمل الخانات: ' + miss.map(x => x[1]).join('، '); V.res = { ...V.res, ...f }; draw(); return; }
  V.res = { ...V.res, ...f }; V.busy = 'create'; V.err = ''; draw();
  try {
    const r = await N.aiCall('voiceMeetingCreate', { form: f, requestId: V.rid });
    try { localStorage.setItem('nabdiGwSup', f.supEmail); } catch (e) {}
    V.done = { r, f }; V.res = null;
    try { N.audit && await N.audit(`إنشاء اجتماع صوتيًا: ${f.org} — ${f.date} ${f.time}`); } catch (e) {}
    try { N.onMeetingCreated && N.onMeetingCreated(); } catch (e) {}
  } catch (e) { V.err = (e.message || 'تعذّر إنشاء الاجتماع') + ' — لم يُحفظ شيء، يمكنك إعادة المحاولة.'; }
  V.busy = ''; draw();
}
const copy = async s => { try { await navigator.clipboard.writeText(s); N.alertMsg && N.alertMsg('تم النسخ', true); } catch (e) { N.alertMsg && N.alertMsg('تعذّر النسخ'); } };

function field(id, label, val, o = {}) {
  const req = o.req, bad = req && !val;
  return `<div><label>${label}${req ? ' <b>*</b>' : ''}</label><input id="${id}" value="${esc(val || '')}" ${o.type ? `type="${o.type}"` : ''} ${o.dir ? `dir="${o.dir}"` : ''} class="${bad ? 'miss' : ''}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}></div>`;
}
function draw() {
  const h = $('vHost'); if (!h) return;
  if (!V.open) { h.innerHTML = ''; return; }
  let body = '';
  if (V.done) {
    const { r, f } = V.done, wa = r.phone ? `https://wa.me/${encodeURIComponent(r.phone)}?text=${encodeURIComponent(r.message || '')}` : '';
    body = `<h3>✓ تم إنشاء الاجتماع</h3><div class="sub">${esc(f.org)} — ${esc(r.day || f.date)} — ${esc(r.cairo || f.time)} بتوقيت مصر (${esc(r.riyadh || '')} بتوقيت الرياض)</div>
      <div class="vok">رابط الاجتماع: <a href="${esc(r.link)}" target="_blank" rel="noopener" dir="ltr">${esc(r.link)}</a><br>${r.empInvited ? 'أُرسلت دعوة التقويم للموظفة ' + esc(f.employee) + '.' : 'لا يوجد إيميل مسجّل للموظفة ' + esc(f.employee) + ' فلم تصلها دعوة.'}${r.adminMailed ? ' وأُشعرت الإدارة.' : ''}</div>
      <div class="vrow"><button class="vb" data-v="copylink">نسخ الرابط</button><button class="vb g" data-v="copymsg">نسخ رسالة العميل</button>${wa ? `<a class="vb g" target="_blank" rel="noopener" href="${wa}">إرسال للعميل واتساب</a>` : ''}<button class="vb g" data-v="again">اجتماع آخر</button><button class="vb g" data-v="close">إغلاق</button></div>`;
  } else {
    const r = V.res;
    body = `<h3>المساعد الصوتي — إنشاء اجتماع</h3><div class="sub">اضغط الميكروفون وقل مثلًا: «اعمل اجتماع بكرة الساعة 3 العصر مع مجمع الرازي، المسؤول د. أحمد، مع يمنى». ستراجع البيانات قبل الحفظ.</div>
      <textarea id="vText" placeholder="الكلام يظهر هنا، ويمكنك تعديله أو الكتابة مباشرة">${esc(V.text)}</textarea>
      <div class="vrow"><button class="vb ${V.listening ? '' : 'g'}" data-v="mic">${V.listening ? '■ إيقاف التسجيل' : '🎤 ابدأ الكلام'}</button><button class="vb" data-v="parse" ${V.busy ? 'disabled' : ''}>${V.busy === 'parse' ? 'جارٍ الفهم…' : 'افهم الطلب'}</button><button class="vb g" data-v="close">إغلاق</button></div>`;
    if (r) {
      const emps = V.meta.length ? V.meta : (r.employees || []);
      const sup = r.supEmail || '';
      body += `<hr style="border:0;border-top:1px solid var(--line,#ebe7f3);margin:16px 0 4px"><h3 style="font-size:15px">راجع البيانات</h3><div class="sub">الخانات الحمراء لم تُذكر في الكلام، أكملها بنفسك. لن يُنشأ شيء قبل «تأكيد وإنشاء».</div>
      ${(r.unclear || []).map(q => `<div class="vq">⚠ ${esc(q)}</div>`).join('')}
      <div class="vg"><div><label>النوع <b>*</b></label><select id="vType" class="${r.type ? '' : 'miss'}"><option value="">— اختر —</option><option value="meeting" ${r.type === 'meeting' ? 'selected' : ''}>اجتماع — نصف ساعة</option><option value="demo" ${r.type === 'demo' ? 'selected' : ''}>ديمو — ساعة</option></select></div>
      <div><label>الموظفة المسؤولة <b>*</b></label><select id="vEmp" class="${r.employee ? '' : 'miss'}"><option value="">— اختر —</option>${emps.map(e => `<option ${e === r.employee ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select>${!r.employee && myEmp(emps) ? `<span class="vchip" data-v="useme" data-m="${esc(myEmp(emps))}">أنا: ${esc(myEmp(emps))}</span>` : ''}</div>
      ${field('vOrg', 'الجهة / المنشأة', r.org, { req: 1 })}${field('vContact', 'اسم المسؤول', r.contact, { req: 1 })}${field('vTitle', 'الصفة', r.title)}${field('vCity', 'المدينة', r.city)}
      ${field('vPhone', 'جوال العميل', r.phone, { dir: 'ltr' })}<div></div>
      ${field('vDate', 'التاريخ', r.date, { req: 1, type: 'date' })}${field('vTime', 'الوقت (بتوقيت مصر)', r.time, { req: 1, type: 'time' })}</div>
      ${field('vSup', 'إيميل مستلم البريف', sup, { req: 1, dir: 'ltr', type: 'email' })}${!sup && lastSup() ? `<span class="vchip" data-v="usesup" data-m="${esc(lastSup())}">استخدم آخر إيميل: ${esc(lastSup())}</span>` : ''}
      <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input id="vRec" type="checkbox" style="width:auto" ${r.record === 'yes' ? 'checked' : ''}> 🎥 تسجيل الاجتماع</label>
      <label>ملاحظات</label><textarea id="vNotes" style="min-height:54px">${esc(r.notes || '')}</textarea>
      <div class="vrow"><button class="vb" data-v="create" ${V.busy ? 'disabled' : ''}>${V.busy === 'create' ? 'جارٍ الإنشاء…' : 'تأكيد وإنشاء'}</button></div>
      <div class="sub" style="margin-top:8px">عند التأكيد: يُنشأ رابط Meet، وتُرسل دعوة التقويم للموظفة، وتُشعَر الإدارة، ويُسجَّل الاجتماع في الجدول.</div>`;
    }
  }
  if (V.err) body = `<div class="vq" style="background:#fff0ee;border-color:#f2c1bb;color:var(--bad,#b3261e)">${esc(V.err)}</div>` + body;
  h.innerHTML = `<div class="vbg" id="vBg"><div class="vbox" role="dialog" aria-modal="true">${body}</div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-v]');
  if (!b) { if (e.target.id === 'vBg' && !V.busy) { stop(); V.open = false; draw(); } return; }
  const k = b.dataset.v;
  if (k === 'mic') listen();
  else if (k === 'parse') parse();
  else if (k === 'create') create();
  else if (k === 'close') { stop(); V.open = false; draw(); }
  else if (k === 'again') { V.done = null; V.res = null; V.text = ''; V.rid = ''; draw(); }
  else if (k === 'copylink') copy(V.done.r.link);
  else if (k === 'copymsg') copy(V.done.r.message || '');
  else if (k === 'useme') { const i = $('vEmp'); if (i) { i.value = b.dataset.m; i.classList.remove('miss'); } }
  else if (k === 'usesup') { const i = $('vSup'); if (i) { i.value = b.dataset.m; i.classList.remove('miss'); } }
});
