// تسجيل صوتي + تعرّف احترافي على الكلام (عبر خدمة نبضي الذكية) مع احتياط تعرّف المتصفح
// - أثناء الكلام: يظهر نص مبدئي من المتصفح (إن وُجد).
// - عند الانتهاء: يُرسَل التسجيل للخدمة فيعود نص أدق، وإن تعذّر أو لم تُفعَّل الخدمة يُستخدم نص المتصفح.
const SRC = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const OFF_KEY = 'nabdiSttOff';
const sttOff = () => { try { return sessionStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } };
const setOff = () => { try { sessionStorage.setItem(OFF_KEY, '1'); } catch (e) {} };

/** opts: { transcribe(blob)->Promise<string>, continuous, onInterim(text), onState(listening), onBusy(b), onFinal(text, from), onError(msg) } */
export function makeSTT(opts) {
  let rec = null, mr = null, stream = null, chunks = [], live = '', timer = null, done = true, active = false, ac = null, vad = null, lastErr = '';
  const cleanup = () => { clearTimeout(timer); clearInterval(vad); try { ac && ac.close(); } catch (e) {} ac = null; try { stream && stream.getTracks().forEach(t => t.stop()); } catch (e) {} stream = null; };
  async function finish() {
    if (done) return; done = true; active = false; opts.onState && opts.onState(false);
    let blob = null;
    if (mr && mr.state !== 'inactive') { await new Promise(res => { mr.onstop = res; try { mr.stop(); } catch (e) { res(); } }); }
    if (mr && chunks.length) blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
    cleanup();
    lastErr = ''; let text = live.trim(), from = 'browser';
    if (blob && blob.size > 1500 && opts.transcribe && !sttOff()) {
      opts.onBusy && opts.onBusy(true);
      try { const t = await opts.transcribe(blob); if (t && t.trim()) { text = t.trim(); from = 'server'; } }
      catch (e) { lastErr = String(e && e.message || ''); if (lastErr === 'STT_OFF') setOff(); }
      opts.onBusy && opts.onBusy(false);
    }
    if (!text) { opts.onError && opts.onError(lastErr && lastErr !== 'STT_OFF' ? lastErr : (lastErr === 'STT_OFF' ? 'خدمة تحويل الصوت غير مفعّلة بعد، ولا يدعم متصفحك التعرّف المباشر.' : 'لم أسمع صوتًا واضحًا، حاول مرة أخرى.')); return; }
    opts.onFinal && opts.onFinal(text, from);
  }
  async function start(baseText) {
    if (active) return; chunks = []; live = ''; done = false; active = true; let any = false;
    const wantRec = !!(opts.transcribe && !sttOff() && navigator.mediaDevices && window.MediaRecorder);
    if (wantRec) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
        mr = mt ? new MediaRecorder(stream, { mimeType: mt }) : new MediaRecorder(stream);
        mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        mr.start(); any = true;
        // إنهاء تلقائي بعد توقف الكلام (بدل الاعتماد على المتصفح)
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)(); const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
          const buf = new Uint8Array(an.fftSize); let spoke = false, quiet = 0, t0 = Date.now();
          vad = setInterval(() => { an.getByteTimeDomainData(buf); let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128)); const loud = m > 14;
            if (loud) { spoke = true; quiet = 0; } else quiet += 100;
            if ((spoke && quiet >= 1800 && !opts.continuous) || (!spoke && Date.now() - t0 > 9000)) stop(); }, 100);
        } catch (e) {}
      } catch (e) {
        mr = null; cleanup();
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { done = true; active = false; opts.onError && opts.onError('لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.'); return; }
      }
    }
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const R = (mr && iOS) ? null : SRC();
    if (R) {
      try {
        rec = new R(); rec.lang = 'ar-EG'; rec.interimResults = true; rec.continuous = !!opts.continuous;
        rec.onresult = ev => { let s = ''; for (let i = 0; i < ev.results.length; i++) s += ev.results[i][0].transcript; live = ((baseText ? baseText.trim() + ' ' : '') + s).trim(); opts.onInterim && opts.onInterim(live); };
        rec.onerror = ev => { if (ev.error === 'not-allowed') { done = true; active = false; cleanup(); opts.onState && opts.onState(false); opts.onError && opts.onError('لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.'); } };
        rec.onend = () => { if (!mr) finish(); };
        rec.start(); any = true;
      } catch (e) { rec = null; }
    }
    if (!any) { done = true; active = false; opts.onError && opts.onError('المتصفح لا يدعم التسجيل الصوتي. استخدم Google Chrome، أو اكتب الطلب في الخانة.'); return; }
    opts.onState && opts.onState(true);
    timer = setTimeout(stop, 60000);
  }
  function stop() { if (!active) return; try { rec && rec.stop(); } catch (e) {} finish(); }
  return { start, stop, get active() { return active; } };
}

/** تحويل Blob إلى base64 (بدون ترويسة data:) */
export function blobToBase64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('تعذّر قراءة التسجيل')); r.readAsDataURL(blob); });
}
