// تدريب الموظف الجديد بالتمثيل: العميل المحاكى يتكلم، والموظف يرد كتابةً أو صوتًا، وفي النهاية يظهر تقييم مفصّل.
// المعلومات الواردة من «قاعدة معلومات التدريب» التي يعتمدها المدير فقط؛ لا يُخترع شيء عن نبضي.
import { makeSTT } from '../admin/stt.js?v=20261216d';
const SCEN = [['busy', 'مدير عيادة مشغول جدًا'], ['commission', 'مدير يعترض على العمولة'], ['other', 'يستخدم منصة أخرى'], ['payment', 'يخشى تأخر المدفوعات'], ['evade', 'يتهرب ويطلب الواتساب']];
const LEV = [['easy', 'سهل'], ['mid', 'متوسط'], ['hard', 'صعب']];
const KB_HINT = 'اكتب هنا المعلومات الصحيحة التي يجب أن يلتزم بها الموظف عند التحدث مع العميل، كل بند في سطر. مثال على العناوين:\n— ما هي منصة نبضي وماذا تقدّم للمركز الطبي\n— نسبة العمولة (بحسب نوع الجهة) وهل تشمل الضريبة\n— طريقة تحصيل المدفوعات ومن يتحمل الرسوم\n— موعد التسوية وطريقة التحويل\n— المستندات المطلوبة للانضمام\n— خطوات التعاقد والتفعيل\n— ما لا يجوز للموظف أن يعد به';
export function init(NG) {
  const { $, esc } = NG; const root = $('trainRoot'); if (!root) return;
  let S = { kb: '', approved: false, hist: [], scen: 'busy', lev: 'mid', busy: false, ended: false, voice: false, stt: null, sessions: [] };
  const mgr = () => NG.isMgr();
  const css = `<style>.tr-bub{max-width:82%;padding:9px 13px;border-radius:14px;margin:6px 0;line-height:1.8;white-space:pre-wrap}.tr-a{background:#eef2ff;border:1px solid #c7d2fe;margin-inline-end:auto}.tr-u{background:#dcfce7;border:1px solid #bbf7d0;margin-inline-start:auto}.tr-chat{display:flex;flex-direction:column;min-height:240px;max-height:52vh;overflow:auto;padding:6px}.tr-bar{height:9px;background:#e5e7eb;border-radius:6px;overflow:hidden}.tr-bar i{display:block;height:100%}.tr-q{border-inline-start:4px solid #dc2626;background:#fef2f2;padding:6px 10px;margin:6px 0;border-radius:6px}.tr-g{border-inline-start:4px solid #16a34a;background:#f0fdf4;padding:6px 10px;margin:6px 0;border-radius:6px}</style>`;
  async function loadKb() { try { const k = await NG.getKb(); S.kb = k.text || ''; S.approved = !!k.approved && S.kb.trim().length >= 20; } catch (e) {} }
  async function loadSessions() { try { S.sessions = await NG.listSessions(); } catch (e) { S.sessions = []; } }
  const opts = a => a.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('');
  function kbCard() {
    if (!mgr()) return '';
    return `<div class="card"><h3 style="margin-top:0"><i class="fa-solid fa-book"></i> قاعدة معلومات التدريب <span class="small muted">(للمدير فقط)</span></h3>
      <div class="small muted" style="margin-bottom:6px">هي المرجع الوحيد للعميل المحاكى وللتقييم. لا يبدأ التدريب للموظفين إلا بعد اعتمادها. ${S.approved ? '<b style="color:#166534">✓ معتمدة</b>' : '<b style="color:#b45309">غير معتمدة</b>'}</div>
      <textarea id="trKb" rows="10" placeholder="${esc(KB_HINT)}" style="width:100%">${esc(S.kb)}</textarea>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="trKbSave"><i class="fa-solid fa-check"></i> حفظ واعتماد</button><button class="btn line" id="trKbUnapprove">إلغاء الاعتماد</button></div></div>`;
  }
  function setupCard() {
    if (!S.approved) return `<div class="card"><div class="empty">${mgr() ? 'اكتب قاعدة المعلومات أعلاه ثم اضغط «حفظ واعتماد» ليبدأ التدريب.' : 'التدريب غير متاح حاليًا؛ لم تُعتمد معلومات التدريب بعد من الإدارة.'}</div></div>`;
    return `<div class="card"><h3 style="margin-top:0"><i class="fa-solid fa-user-graduate"></i> مكالمة تدريبية</h3>
      <div class="small muted" style="margin-bottom:8px">ستتصل بعميل محاكى وتعرض عليه الانضمام إلى نبضي. تكلّم أو اكتب كما في مكالمة حقيقية، وفي النهاية يظهر تقييمك مع الأخطاء وكيف تصحّحها. لا يتأثر أي عميل حقيقي.</div>
      <div class="row2"><div><label>نوع العميل</label><select id="trScen">${opts(SCEN)}</select></div><div><label>المستوى</label><select id="trLev">${opts(LEV)}</select></div></div>
      <div style="margin-top:10px"><button class="btn" id="trStart"><i class="fa-solid fa-phone"></i> ابدأ المكالمة</button></div></div>`;
  }
  function chatCard() {
    return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b><i class="fa-solid fa-phone-volume"></i> ${esc(SCEN.find(x => x[0] === S.scen)[1])} · ${esc(LEV.find(x => x[0] === S.lev)[1])}</b>
      <label class="small"><input type="checkbox" id="trSpeak" ${S.voice ? 'checked' : ''}> قراءة رد العميل بصوت</label></div>
      <div class="tr-chat" id="trChat"></div><div id="trMsg" class="small muted" style="min-height:20px"></div>
      <div style="display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap"><textarea id="trIn" rows="2" placeholder="اكتب ردّك للعميل…" style="flex:1;min-width:200px"></textarea>
      <button class="btn line" id="trMic" title="تحدّث"><i class="fa-solid fa-microphone"></i></button><button class="btn" id="trSend"><i class="fa-solid fa-paper-plane"></i> إرسال</button></div>
      <div style="margin-top:8px"><button class="btn line" id="trEnd"><i class="fa-solid fa-flag-checkered"></i> إنهاء المكالمة وعرض التقييم</button> <button class="btn line" id="trCancel">إلغاء</button></div></div>`;
  }
  function draw() { root.innerHTML = css + kbCard() + (S.inCall ? chatCard() : (S.result ? '' : setupCard())) + '<div id="trResult"></div>' + (mgr() ? sessionsCard() : mine()); if (S.inCall) paintChat(); if (S.result) paintResult(S.result); wire(); }
  function sessionsCard() { return histTable(S.sessions, true); }
  function mine() { return histTable(S.sessions.filter(x => x.employeeId === NG.meId()), false); }
  function histTable(list, all) {
    const rows = list.slice(0, 60).map(s => `<tr><td>${esc(s.date || '')}</td>${all ? `<td>${esc(s.employee || '')}</td>` : ''}<td>${esc(s.scenarioLabel || '')}</td><td>${esc(s.levelLabel || '')}</td><td><b>${esc(String(s.overall))}</b>/100</td><td>${esc(s.outcome || '')}</td></tr>`).join('');
    return `<div class="card"><h3 style="margin-top:0">${all ? 'جلسات التدريب للفريق' : 'جلساتي السابقة'}</h3>${rows ? `<table class="tbl" style="width:100%"><tr><th>التاريخ</th>${all ? '<th>الموظف</th>' : ''}<th>النوع</th><th>المستوى</th><th>الدرجة</th><th>النتيجة</th></tr>${rows}</table>` : '<div class="empty small">لا توجد جلسات بعد</div>'}</div>`;
  }
  function paintChat() { const c = $('trChat'); if (!c) return; c.innerHTML = S.hist.map(h => `<div class="tr-bub ${h.r === 'a' ? 'tr-a' : 'tr-u'}">${esc(h.t)}</div>`).join(''); c.scrollTop = c.scrollHeight; }
  function msg(t, err) { const m = $('trMsg'); if (m) { m.textContent = t || ''; m.style.color = err ? '#b91c1c' : ''; } }
  function say(t) { if (!S.voice || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'ar-SA'; speechSynthesis.speak(u); } catch (e) {} }
  const payload = () => ({ scenario: S.scen, level: S.lev, kb: S.kb });
  async function start() {
    S.scen = $('trScen').value; S.lev = $('trLev').value; S.hist = []; S.ended = false; S.result = null; S.inCall = true; draw(); msg('جارٍ الاتصال…');
    try { const r = await NG.aiCall('trainTurn', { ...payload(), start: true }); S.hist.push({ r: 'a', t: r.reply }); paintChat(); msg(''); say(r.reply); }
    catch (e) { S.inCall = false; draw(); const m = document.createElement('div'); m.className = 'card'; m.innerHTML = '<div style="color:#b91c1c">' + esc(e.message || 'تعذّر بدء المكالمة') + '</div>'; $('trResult').appendChild(m); }
  }
  async function send() {
    if (S.busy || S.ended) return; const inp = $('trIn'), t = (inp.value || '').trim(); if (t.length < 2) { msg('اكتب أو قل شيئًا أولًا', true); return; }
    S.busy = true; const before = S.hist.slice(); S.hist.push({ r: 'u', t }); inp.value = ''; paintChat(); msg('العميل يرد…');
    try { const r = await NG.aiCall('trainTurn', { ...payload(), history: before, message: t }); S.hist.push({ r: 'a', t: r.reply }); paintChat(); msg(''); say(r.reply); if (r.ended) { S.ended = true; msg('انتهت المكالمة من جهة العميل. اضغط «إنهاء المكالمة وعرض التقييم».'); } }
    catch (e) { S.hist.pop(); inp.value = t; paintChat(); msg(e.message || 'تعذّر الرد، أعد المحاولة', true); }
    S.busy = false;
  }
  async function endCall() {
    if (S.busy) return; S.busy = true; msg('جارٍ تقييم المكالمة…');
    try {
      const r = await NG.aiCall('trainEval', { ...payload(), transcript: S.hist });
      if (r.tooShort) { msg(r.message, true); S.busy = false; return; }
      S.result = r; S.inCall = false; S.busy = false;
      try { await NG.saveSession({ scenario: S.scen, level: S.lev, scenarioLabel: SCEN.find(x => x[0] === S.scen)[1], levelLabel: LEV.find(x => x[0] === S.lev)[1], overall: r.overall, outcome: r.outcome, dims: r.dims.map(d => ({ k: d.k, score: d.score })), turns: S.hist.filter(h => h.r === 'u').length }); await loadSessions(); } catch (e) {}
      draw();
    } catch (e) { msg(e.message || 'تعذّر التقييم، أعد المحاولة', true); S.busy = false; }
  }
  function paintResult(r) {
    const col = v => v >= 75 ? '#16a34a' : v >= 50 ? '#d97706' : '#dc2626';
    const el = $('trResult'); if (!el) return;
    el.innerHTML = `<div class="card"><h3 style="margin-top:0"><i class="fa-solid fa-ranking-star"></i> تقييم المكالمة: <span style="color:${col(r.overall)}">${r.overall}/100</span> <span class="pill">${esc(r.outcome)}</span></h3>
      ${r.dims.map(d => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><b>${esc(d.label)}</b><span>${d.score}/10</span></div><div class="tr-bar"><i style="width:${d.score * 10}%;background:${col(d.score * 10)}"></i></div>${d.note ? `<div class="small muted">${esc(d.note)}</div>` : ''}</div>`).join('')}
      ${r.strengths.length ? `<h4>نقاط القوة</h4>${r.strengths.map(x => `<div class="tr-g">${esc(x)}</div>`).join('')}` : ''}
      ${r.mistakes.length ? `<h4>أخطاء وكيف تصحّحها</h4>${r.mistakes.map(m => `<div class="tr-q"><div>قلتَ: «${esc(m.said)}»</div><div><b>المشكلة:</b> ${esc(m.issue)}</div><div><b>الأفضل:</b> ${esc(m.better)}</div></div>`).join('')}` : ''}
      ${r.kbConflicts.length ? `<h4>معلومات تخالف المعتمد</h4>${r.kbConflicts.map(m => `<div class="tr-q"><div>قلتَ: «${esc(m.said)}»</div><div><b>المعتمد:</b> ${esc(m.kb)}</div></div>`).join('')}` : ''}
      ${r.nextSteps.length ? `<h4>تمرين مقترح</h4><ul>${r.nextSteps.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div style="margin-top:10px"><button class="btn" id="trAgain"><i class="fa-solid fa-rotate"></i> مكالمة جديدة</button></div></div>`;
  }
  function wire() {
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('trStart', start); on('trSend', send); on('trEnd', endCall);
    on('trCancel', () => { try { S.stt && S.stt.stop(); } catch (e) {} S.inCall = false; S.hist = []; draw(); });
    on('trAgain', () => { S.result = null; draw(); });
    on('trKbSave', async () => { const t = ($('trKb').value || '').trim(); if (t.length < 20) { NG.toast('اكتب المعلومات أولًا (20 حرفًا على الأقل)', 'err'); return; } try { await NG.saveKb({ text: t, approved: true }); S.kb = t; S.approved = true; NG.toast('✓ تم حفظ واعتماد قاعدة المعلومات', 'ok'); draw(); } catch (e) { NG.toast('تعذّر الحفظ: ' + e.message, 'err'); } });
    on('trKbUnapprove', async () => { try { await NG.saveKb({ text: ($('trKb').value || '').trim(), approved: false }); S.kb = ($('trKb').value || '').trim(); S.approved = false; draw(); } catch (e) { NG.toast('تعذّر الحفظ', 'err'); } });
    const sp = $('trSpeak'); if (sp) sp.onchange = () => { S.voice = sp.checked; };
    const inp = $('trIn'); if (inp) inp.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); };
    const mic = $('trMic'); if (mic) mic.onclick = () => {
      if (S.stt && S.stt.active) { S.stt.stop(); return; }
      S.stt = makeSTT({ transcribe: b => NG.transcribe(b, []), onState: l => { mic.innerHTML = l ? '<i class="fa-solid fa-stop"></i> إيقاف' : '<i class="fa-solid fa-microphone"></i>'; if (l) msg('أتكلّم… (يتوقف تلقائيًا بعد صمت قصير)'); },
        onBusy: b => { if (b) msg('جارٍ تحويل الصوت إلى نص…'); }, onFinal: t => { $('trIn').value = (($('trIn').value || '') + ' ' + t).trim(); msg('راجع النص ثم اضغط إرسال'); }, onError: m => msg(m, true) });
      S.stt.start('');
    };
  }
  NG.onShow(async () => { await Promise.all([loadKb(), loadSessions()]); if (!S.inCall) draw(); });
  draw();
}
