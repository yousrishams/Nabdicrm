// المساعد الصوتي لتسجيل الإجراءات والعملاء في نبضي CRM
// الفكرة: الموظف يتكلم ← تُملأ الخانات ← هو يراجع ويضغط «حفظ» بنفسه. لا يُحفظ شيء تلقائيًا، ولا تُختار قيمة لم يقلها.
let N, esc, $;
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const S = { action: mk(), client: mk() };
function mk() { return { rec: null, listening: false, busy: false, text: '', note: '', err: '', filled: [], check: [], q: [] }; }
const ok = () => { try { return !!N.voiceOk(); } catch (e) { return false; } };

export function init(NG) {
  N = NG; ({ esc, $ } = N);
  const css = document.createElement('style');
  css.textContent = `.vcb{border:1px dashed #c9bde3;background:#faf7ff;border-radius:12px;padding:10px 12px;margin:8px 0 12px}
.vcb .r{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.vcb .mic{border:0;background:var(--p,#5A3A8A);color:#fff;border-radius:10px;padding:8px 14px;cursor:pointer;font:inherit;font-weight:700}
.vcb .mic.on{background:#b3261e}.vcb .sm{border:1px solid #ddd5ee;background:#fff;color:#4a3a6a;border-radius:10px;padding:7px 12px;cursor:pointer;font:inherit}
.vcb .hint{font-size:12.5px;color:#6f6885}.vcb textarea{width:100%;box-sizing:border-box;margin-top:8px;font:inherit;border:1px solid #ddd5ee;border-radius:10px;padding:8px 10px;min-height:56px;resize:vertical;background:#fff}
.vcb .res{margin-top:8px;font-size:13px;line-height:1.7}.vcb .res .g{color:#166534}.vcb .res .w{color:#92400e}.vcb .res .e{color:#b3261e}
.vmiss{outline:2px solid #f0b429!important;background:#fffbeb!important}.vmiss.req{outline-color:#b3261e!important;background:#fff7f6!important}`;
  document.head.appendChild(css);
  mount('action', 'actionTitle'); mount('client', 'cfTitle');
  setInterval(tick, 800); tick();
  // أي تعديل يدوي على خانة مُلوَّنة يزيل التلوين
  document.addEventListener('input', clr, true); document.addEventListener('change', clr, true);
}
function clr(e) { const t = e.target; if (t && t.classList && t.classList.contains('vmiss')) t.classList.remove('vmiss', 'req'); }
function mount(k, afterId) {
  const h = $(afterId); if (!h) return;
  const b = document.createElement('div'); b.className = 'vcb hidden'; b.id = 'vcb_' + k;
  h.insertAdjacentElement('afterend', b); draw(k);
}
function visible(k) {
  if (!ok()) return false;
  try { return k === 'action' ? (!$('actionModal').classList.contains('hidden') && N.actionIsNew()) : (!$('cfModal').classList.contains('hidden') && N.clientIsNew()); } catch (e) { return false; }
}
function tick() { ['action', 'client'].forEach(k => { const b = $('vcb_' + k); if (b) b.classList.toggle('hidden', !visible(k)); }); }

function draw(k) {
  const b = $('vcb_' + k); if (!b) return; const s = S[k], has = !!SR();
  const ex = k === 'action' ? 'كلمت عيادة النور في جدة، الدكتور مهتم، كلمه تاني الخميس الساعة 5 العصر' : 'عيادة النور في جدة، المسؤول دكتور أحمد، رقمه 0551234567';
  b.innerHTML = `<div class="r"><button type="button" class="mic ${s.listening ? 'on' : ''}" data-v="mic" ${s.busy ? 'disabled' : ''}>${s.listening ? '■ إيقاف' : (s.busy ? 'جارٍ الفهم…' : '🎤 تعبئة بالصوت')}</button>
    <span class="hint">${s.listening ? 'تحدّث الآن…' : (has ? `مثال: «${esc(ex)}»` : 'متصفحك لا يدعم الإملاء الصوتي هنا، اكتب أو استخدم ميكروفون لوحة المفاتيح ثم اضغط «حلّل».')}</span></div>
    ${(s.text || !has) ? `<textarea data-v="txt" placeholder="النص المسموع يظهر هنا ويمكنك تعديله">${esc(s.text)}</textarea><div class="r" style="margin-top:6px"><button type="button" class="sm" data-v="go" ${s.busy ? 'disabled' : ''}>حلّل النص</button></div>` : ''}
    ${s.err ? `<div class="res e">${esc(s.err)}</div>` : ''}
    ${(s.filled.length || s.check.length || s.q.length || s.note) ? `<div class="res">${s.note ? `<div class="g">${esc(s.note)}</div>` : ''}${s.filled.length ? `<div class="g">✓ تمت تعبئة: ${esc(s.filled.join('، '))}</div>` : ''}${s.check.length ? `<div class="w">⚠ لم تُذكر وتحتاج مراجعتك (ملوّنة): ${esc(s.check.join('، '))}</div>` : ''}${s.q.length ? `<div class="w">❓ ${s.q.map(esc).join(' · ')}</div>` : ''}<div class="hint">راجع الخانات ثم اضغط زر الحفظ بنفسك.</div></div>` : ''}`;
  b.onclick = e => { const a = e.target.closest('[data-v]'); if (!a) return; if (a.dataset.v === 'mic') toggle(k); else if (a.dataset.v === 'go') go(k); };
  const t = b.querySelector('textarea'); if (t) t.oninput = () => { s.text = t.value; };
}
function toggle(k) {
  const s = S[k];
  if (s.listening) { try { s.rec.stop(); } catch (e) {} return; }
  const R = SR(); if (!R) { s.err = 'المتصفح لا يدعم الإملاء الصوتي، اكتب النص ثم اضغط «حلّل».'; draw(k); return; }
  s.err = ''; s.text = ''; let finalT = '';
  const r = new R(); r.lang = 'ar-EG'; r.interimResults = true; r.continuous = false; s.rec = r;
  r.onstart = () => { s.listening = true; draw(k); };
  r.onresult = ev => { let f = '', i = ''; for (let x = 0; x < ev.results.length; x++) { const t = ev.results[x][0].transcript; if (ev.results[x].isFinal) f += t + ' '; else i += t; } finalT = f; s.text = (f + i).trim(); const ta = $('vcb_' + k).querySelector('textarea'); if (ta) ta.value = s.text; };
  r.onerror = ev => { s.listening = false; s.err = ev.error === 'not-allowed' ? 'لم يُسمح باستخدام الميكروفون، اسمح به من إعدادات المتصفح ثم أعد المحاولة.' : (ev.error === 'no-speech' ? 'لم أسمع صوتًا، حاول مرة أخرى.' : 'تعذّر التسجيل الصوتي، حاول مرة أخرى.'); draw(k); };
  r.onend = () => { s.listening = false; s.text = (finalT || s.text).trim(); draw(k); if (s.text.length >= 3 && !s.err) go(k); };
  try { r.start(); } catch (e) { s.err = 'تعذّر بدء الميكروفون'; draw(k); }
}
async function go(k) {
  const s = S[k]; const ta = $('vcb_' + k).querySelector('textarea'); if (ta) s.text = ta.value;
  if (s.busy) return; if (String(s.text).trim().length < 3) { s.err = 'لم أسمع كلامًا واضحًا، حاول مرة أخرى'; draw(k); return; }
  s.busy = true; s.err = ''; s.filled = []; s.check = []; s.q = []; s.note = ''; draw(k);
  try {
    const res = await N.aiCall('voiceCrmParse', { mode: k, text: s.text, today: N.cairoDate(), lists: N.lists() });
    if (res.intent === 'unsupported') { s.err = k === 'action' ? 'ما فهمتش إنه تسجيل إجراء، قل مثلًا: كلمت عيادة النور وكان مهتم.' : 'ما فهمتش إنه تسجيل عميل، قل اسم الجهة ورقم الجوال.'; }
    else { k === 'action' ? applyAction(res, s) : applyClient(res, s); }
  } catch (e) { s.err = e.message || 'تعذّر فهم الكلام'; }
  s.busy = false; draw(k);
}
const mark = (id, req) => { const el = $(id); if (el) { el.classList.add('vmiss'); if (req) el.classList.add('req'); } };
const unmark = id => { const el = $(id); if (el) el.classList.remove('vmiss', 'req'); };
function put(id, v, label, s) { if (!v) return false; const el = $(id); if (!el) return false; el.value = v; unmark(id); s.filled.push(label); return true; }
function putSel(id, v, label, s, miss) { const el = $(id); if (!el) return; if (v && [...el.options].some(o => o.value === v)) { el.value = v; unmark(id); s.filled.push(label); } else { mark(id, false); s.check.push(label); } }

function applyAction(r, s) {
  ['aName', 'aPhone', 'aCategory', 'aChannel', 'aStatus', 'aPriority', 'aCity', 'aEntity', 'aSpecialty'].forEach(unmark);
  const m = N.match(r.org, r.phone);
  if (m.exact) { N.choose(m.exact); s.filled.push('العميل'); s.note = `تم التعرّف على العميل «${m.exact.name}» — اضغط «تغيير» لو غير صحيح.`; }
  else {
    if (r.org) { $('aSearch').value = r.org; N.search(); }
    put('aName', r.org, 'اسم الجهة', s); put('aPhone', r.phone, 'رقم الجوال', s);
    if (!r.org) { mark('aName', true); s.check.push('اسم الجهة'); }
    if (!r.phone) { mark('aPhone', true); s.check.push('رقم الجوال'); }
    putSel('aCity', r.city, 'المدينة', s); putSel('aEntity', r.entityType, 'نوع الجهة', s); put('aSpecialty', r.specialty, 'التخصص', s);
    s.note = m.cands.length ? `وجدت ${m.cands.length} عميل بأسماء قريبة تحت خانة البحث — اختر منهم إن كان هو، وإلا سيُسجَّل كعميل جديد.` : 'لم أجد هذا العميل في قائمتك، وسيُسجَّل كعميل جديد عند الحفظ.';
  }
  putSel('aCategory', r.category, 'الإجراء', s); putSel('aChannel', r.channel, 'القناة', s); putSel('aStatus', r.status, 'الحالة', s); putSel('aPriority', r.priority, 'الأولوية', s);
  if (!r.category) mark('aCategory', true);
  put('aNotes', r.notes, 'الملاحظات', s); put('aStatusNote', r.statusNote, 'ملاحظة حالة العميل', s);
  if (r.nextDate) { put('aNextDate', r.nextDate, 'موعد المتابعة', s); put('aNextTime', r.nextTime, 'وقت المتابعة', s); }
  if (r.alsoWa === 'yes') { $('aAlsoWa').checked = true; s.filled.push('واتساب إضافي'); }
  s.q = r.unclear || [];
}
function applyClient(r, s) {
  ['cfName', 'cfPhone', 'cfEntity', 'cfCity'].forEach(unmark);
  put('cfName', r.org, 'اسم المنشأة', s); put('cfContact', r.contact, 'المسؤول', s); put('cfPhone', r.phone, 'رقم الجوال', s);
  if (!r.org) { mark('cfName', true); s.check.push('اسم المنشأة'); }
  if (!r.phone) { mark('cfPhone', true); s.check.push('رقم الجوال'); }
  putSel('cfEntity', r.entityType, 'نوع المنشأة', s); putSel('cfCity', r.city, 'المدينة', s); put('cfSpecialty', r.specialty, 'التخصص', s);
  put('cfAddress', r.address, 'العنوان', s); put('cfNotes', r.notes, 'الملاحظات', s); put('cfStatusNote', r.statusNote, 'الحالة الحالية', s);
  const d = r.phone ? N.match('', r.phone).exact : null;
  if (d) { s.q.push(`هذا الرقم مسجّل عندك باسم «${d.name}»`); mark('cfPhone', true); }
  s.q = s.q.concat(r.unclear || []);
}
