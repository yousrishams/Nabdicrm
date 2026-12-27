// نبضي CRM — النسخة 2 (تجريبية): شاشة المبيعات السريعة
// بتشتغل على نفس قاعدة البيانات ونفس شكل البيانات بتاع النسخة الحالية،
// بس كل موظف بيسحب عملاءه وإجراءاته هو بس، وبعدها التغييرات الجديدة بس.
import {
  initializeApp, getAuth, signInAnonymously, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithPopup,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, setDoc as rawSetDoc, getDoc, getDocs, onSnapshot,
  query, where, serverTimestamp, getDocsFromCache, Timestamp, CACHE_SIZE_UNLIMITED,
  updatePassword, getStorage, storageRef, uploadBytesResumable, getDownloadURL
} from '../firebase-11.6.1-b3.bundle.js';
import { phoneCheck, crCheck, vatCheck, ibanCheck, stageGaps, gapLabels, toEn } from './guard.js?v=20261220a';
import { LOST_CAT, LOST_OTHER, LOST_REASONS, LOST_NO_ANSWER, LOST_FIELDS, isLost, lostHint, autoNumber, autoShouldClose, noAnswerStreak, closePatch, reopenPatch, closuresIn } from './lost.js?v=20261227a';

const firebaseConfig = {
  apiKey: 'AIzaSyDI1SJ696IKaAk8567rXWeyDRz6Yjv94Nc',
  authDomain: 'nabdi-crm.firebaseapp.com',
  projectId: 'nabdi-crm',
  storageBucket: 'nabdi-crm.firebasestorage.app',
  messagingSenderId: '538603219867',
  appId: '1:538603219867:web:c4989edca28c37f3e24f3e'
};
const APP_ID = 'cs-shifts-app';
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED }) });
} catch (e) {
  db = initializeFirestore(app, {});
}
const col = name => collection(db, 'artifacts', APP_ID, 'public', 'data', name);
const setDoc = (ref, data, opts) => opts ? rawSetDoc(ref, { ...data, _syncAt: serverTimestamp() }, opts) : rawSetDoc(ref, { ...data, _syncAt: serverTimestamp() });

// ---------------- ثوابت مطابقة للنسخة الحالية ----------------
const STAGES = ['مكالمة هاتفية', 'مكالمة لم يتم الرد عليها', 'إرسال واتساب', 'عميل مهتم', 'الاتفاق على الاجتماع', 'ما قبل عقد الاجتماع', 'عقد اجتماع', 'الاتفاق على التعاقد', 'ما قبل كتابة العقد', 'إرسال العقد', 'توقيع العقد', 'تفعيل الجهة', 'الحصول على البيانات', 'إرسال البيانات إلى الدعم الفني', 'إرفاق رابط Google Drive بالبيانات'];
const LEGACY = { 'تم اتصال مكتمل': 'مكالمة هاتفية', 'مكالمة (تم الرد)': 'مكالمة هاتفية', 'مكالمة (لم يرد)': 'مكالمة لم يتم الرد عليها', 'مهتم': 'عميل مهتم', 'اجتماع محدد': 'الاتفاق على الاجتماع', 'الاجتماع تم': 'عقد اجتماع', 'اجتماع': 'عقد اجتماع', 'العرض أُرسل': 'الاتفاق على التعاقد', 'تفاوض': 'الاتفاق على التعاقد', 'العقد أُرسل': 'إرسال العقد', 'عقد (طرف نبضي)': 'إرسال العقد', 'عقد موقع': 'توقيع العقد', 'عقد (الطرفين)': 'توقيع العقد' };
const CITIES = ['الرياض', 'جدة', 'مكة المكرمة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الأحساء / الهفوف', 'الطائف', 'تبوك', 'حائل', 'بريدة (القصيم)', 'عنيزة', 'خميس مشيط', 'أبها', 'جازان', 'نجران', 'الباحة', 'حفر الباطن', 'ينبع', 'القطيف', 'الظهران', 'الجبيل', 'رأس تنورة', 'سيهات', 'صفوى', 'عنك', 'الخفجي', 'بقيق', 'النعيرية', 'القرية العليا', 'المبرز', 'الدرعية', 'الخرج', 'الدلم', 'الأفلاج (ليلى)', 'وادي الدواسر', 'السليل', 'المجمعة', 'الزلفي', 'شقراء', 'عفيف', 'الدوادمي', 'القويعية', 'حوطة بني تميم', 'الحريق', 'الحوطة', 'ثادق', 'حريملاء', 'ضرما', 'المزاحمية', 'الرين', 'رماح', 'الغاط', 'الدرب', 'الرس', 'البكيرية', 'المذنب', 'الخبراء', 'رياض الخبراء', 'البدائع', 'عيون الجواء', 'النبهانية', 'الأسياح', 'ضرية', 'بيشة', 'النماص', 'تنومة', 'المجاردة', 'محايل عسير', 'سراة عبيدة', 'رجال ألمع', 'ظهران الجنوب', 'أحد رفيدة', 'بارق', 'تثليث', 'البشائر', 'بلقرن', 'بلجرشي', 'المخواة', 'المندق', 'العقيق', 'قلوة', 'غامد الزناد', 'الحجرة', 'صبيا', 'أبو عريش', 'ضمد', 'بيش', 'الدرب (جازان)', 'فرسان', 'صامطة', 'العارضة', 'الريث', 'الداير', 'أحد المسارحة', 'شرورة', 'ثار', 'يدمة', 'بدر الجنوب', 'خباش', 'رابغ', 'الليث', 'القنفذة', 'الجموم', 'الكامل', 'خليص', 'عسفان', 'ثول', 'أضم', 'تربة', 'رنية', 'الخرمة', 'ميسان', 'العلا', 'الحناكية', 'خيبر', 'المهد', 'بدر', 'وادي الفرع', 'عيص', 'سكاكا', 'دومة الجندل', 'القريات', 'طبرجل', 'رفحاء', 'عرعر', 'طريف', 'العويقيلة', 'الشعبة', 'ضباء', 'الوجه', 'أملج', 'حقل', 'دباء', 'تيماء', 'البدع', 'شرما', 'جدة - أبحر', 'حفر الباطن - القيصومة', 'المدينة - العوالي', 'الخفجي - الكويت', 'الحديثة', 'زلوم', 'الأحمدي', 'مدينة أخرى'];
const ENTITIES = ['عيادة', 'مركز طبي', 'صيدلية', 'متجر', 'مستشفى', 'معامل تحاليل/أشعة', 'منشأة أخرى'];
const CHANNELS = ['مكالمة هاتفية', 'واتساب', 'اجتماع مباشر', 'بريد إلكتروني'];
const PRIORITIES = ['عادية', 'متوسطة', 'عالية جداً'];
const STATUSES = ['مكتمل', 'قيد المعالجة', 'تصعيد للمدير'];
const normStage = v => { const n = LEGACY[v] || v; return STAGES.includes(n) ? n : STAGES[0]; };
const stageFor = (cat, cur) => (!cat || cat === 'تسجيل جهة جديدة') ? normStage(cur) : normStage(cat);
const normName = v => String(v || '').normalize('NFKC').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
const plain = v => String(v || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const digits = v => String(v || '').replace(/\D/g, '');
function canonicalClientId(name, phone, city) {
  const source = `${plain(name)}|${String(city || '').normalize('NFKC').trim().toLowerCase()}|${digits(phone)}`;
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) { hash ^= source.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return `lead_entity_${(hash >>> 0).toString(36)}`;
}
const TZ = 'Africa/Cairo';
function cairoDate(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).filter(x => x.type !== 'literal').map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const cairoTime = (d = new Date()) => new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true }).format(d);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const fillCityList = () => { const dl = $('cityList'); if (dl && !dl.options.length) dl.innerHTML = CITIES.map(v => `<option value="${esc(v)}"></option>`).join(''); };
const fillSelect = (id, list, first) => { $(id).innerHTML = (first ? `<option value="">${first}</option>` : '') + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); };
function toast(msg, kind = '') { const t = $('toast'); t.textContent = msg; t.className = 'toast ' + kind; clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 4500); }
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

// ---------------- الحالة ----------------
const state = { employees: [], me: null, tasks: new Map(), clients: new Map(), tab: 'today', actionClient: null, synced: { tasks: false, clients: false } };

// ---------------- الدخول ----------------
const STAFF_EMAIL_DOMAIN = 'staff.nabdicrm.app';
const staffEmailFor = emp => `${String(emp?.id || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '_')}@${STAFF_EMAIL_DOMAIN}`;
const BAD_CRED = ['auth/user-not-found', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password'];
async function staffSignIn(emp, pin) {
  const email = staffEmailFor(emp), password = `nb-${String(pin).trim()}`;
  let cred;
  try { cred = await signInWithEmailAndPassword(auth, email, password); }
  catch (e) {
    if (!BAD_CRED.includes(e?.code)) throw e;
    // مرحلة انتقالية: إنشاء الحساب لأول مرة فقط إذا طابق الرمز المسجّل القديم
    if (!String(emp.pin || '').trim() || String(emp.pin).trim() !== String(pin).trim()) { const er = new Error('رمز الدخول غير صحيح'); er.code = 'nb/bad-pin'; throw er; }
    try { cred = await createUserWithEmailAndPassword(auth, email, password); }
    catch (e2) { if (e2?.code === 'auth/email-already-in-use') { const er = new Error('حسابك مسجّل برمز مختلف، يرجى التواصل مع الإدارة لإعادة تعيينه'); er.code = 'nb/mismatch'; throw er; } throw e2; }
  }
  try { await setDoc(doc(col('authAccounts'), emp.id), { empId: emp.id, name: emp.name || '', uid: cred.user.uid, email, lastLoginAt: Date.now() }, { merge: true }); } catch (e) {}
}
function authReady() {
  return new Promise(resolve => {
    let done = false;
    // ننتظر استرجاع الجلسة المحفوظة أولًا، ولا ندخل دخولًا مؤقتًا إلا إذا لم يوجد أي حساب
    // (الدخول المؤقت المبكر كان يستبدل حساب الموظف/الإدارة بعد تحديث الصفحة)
    const stop = onAuthStateChanged(auth, user => {
      if (user && !done) { done = true; stop(); resolve(user); }
      else if (!user) signInAnonymously(auth).catch(err => { $('loginMsg').textContent = 'تعذّر الاتصال: ' + err.message; $('loginMsg').className = 'msg err'; });
    });
  });
}

async function loadEmployees() {
  let snap = null;
  try { snap = await getDocs(col('employees')); } catch (e) { try { snap = await getDocsFromCache(col('employees')); } catch (e2) { snap = null; } }
  const list = [];
  if (snap) snap.forEach(d => { const e = { ...d.data(), id: d.data().id || d.id, _docId: d.id }; if (!e.deletedAt && e.name) list.push(e); });
  list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  state.employees = list;
  $('loginEmp').innerHTML = '<option value="">— اختر اسمك —</option>' + list.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
}

async function login() {
  const emp = state.employees.find(e => e.id === $('loginEmp').value);
  const pin = $('loginPin').value.trim().replace(/^nb-/i, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const msg = $('loginMsg');
  if (!emp) { msg.textContent = 'يرجى اختيار اسمك أولًا'; msg.className = 'msg err'; return; }
  if (!/^\d{4,12}$/.test(pin)) { msg.textContent = pin ? 'رمز الدخول أرقام فقط (من 4 إلى 12 رقمًا). يُرجى مسح الخانة وكتابة الرمز يدويًا' : 'يرجى إدخال رمز الدخول'; msg.className = 'msg err'; $('loginPin').value = ''; $('loginPin').focus(); return; }
  $('loginBtn').disabled = true; msg.className = 'msg'; msg.textContent = 'جارٍ التحقق…';
  try { await staffSignIn(emp, pin); }
  catch (e) {
    $('loginBtn').disabled = false; msg.className = 'msg err';
    msg.textContent = e?.code === 'auth/too-many-requests' ? 'محاولات كثيرة غير صحيحة، يرجى المحاولة بعد قليل' : (e?.code === 'nb/bad-pin' || e?.code === 'nb/mismatch') ? e.message : 'تعذّر تسجيل الدخول: ' + (e?.code || e?.message || e);
    return;
  }
  $('loginBtn').disabled = false; msg.textContent = '';
  $('loginPin').value = '';
  sessionStorage.setItem('v2_emp', emp.id);
  startApp(emp);
}

const MANAGER_EMAIL = 'yousri.shams@gmail.com';
const MANAGER_ME = { id: 'manager', name: 'المدير العام', accessLevel: 'manager', department: '' };
async function googleLogin() {
  const msg = $('loginMsg');
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    if (String(cred.user.email || '').toLowerCase() !== MANAGER_EMAIL) { await signOut(auth); msg.textContent = 'هذا الحساب غير مصرّح له بدخول الإدارة'; msg.className = 'msg err'; return; }
    sessionStorage.setItem('v2_emp', 'manager');
    startApp(MANAGER_ME);
  } catch (e) { msg.textContent = 'تعذّر الدخول بحساب Google: ' + (e.code || e.message); msg.className = 'msg err'; }
}
async function logout() { sessionStorage.removeItem('v2_emp'); try { await signOut(auth); } catch (e) {} location.reload(); }

// ---------------- المزامنة ----------------
const WEEK = 7 * 24 * 3600 * 1000;
function owns(name, d) {
  const me = state.me;
  if (name === 'tasks') return (d.agentId && d.agentId === me.id) || normName(d.agent) === normName(me.name);
  return (d.addedById && d.addedById === me.id) || normName(d.addedBy) === normName(me.name) || (d._ownerRefs || []).some(o => o.id === me.id || normName(o.name) === normName(me.name));
}
function ownerQueries(name) {
  const me = state.me, base = col(name);
  const pairs = name === 'tasks' ? [['agentId', me.id], ['agent', me.name]] : [['addedById', me.id], ['addedBy', me.name]];
  return pairs.filter(p => p[1]).map(([k, v]) => query(base, where(k, '==', v)));
}
// إقفال سجّله الإشراف على عميل موظف آخر: يظهر الاسم للمدير وصاحب الإجراء فقط، ولغيرهما «الإشراف»
const veilAgent = t => t.lostBy === 'supervisor' && state.me && !isMgr() && t.agentId !== state.me.id ? { ...t, agent: 'الإشراف' } : t;
function putDoc(map, d) { const data = veilAgent(d.data()); map.set(d.id, { ...data, id: data.id || d.id, _docId: d.id }); }
function syncMsg() {
  const bar = $('syncBar');
  if (bar.classList.contains('err')) return;
  bar.textContent = (state.synced.tasks && state.synced.clients) ? `تمت المزامنة — ${state.clients.size} عميل، ${state.tasks.size} إجراء` : 'جارٍ تحميل بياناتك…';
}
async function syncCollection(name) {
  const map = state[name];
  const qs = ownerQueries(name);
  for (const q of qs) { try { (await getDocsFromCache(q)).forEach(d => putDoc(map, d)); } catch (e) { /* مفيش نسخة على الجهاز */ } }
  render();
  const metaKey = `v2meta_${name}_${state.me.id}`;
  let meta = null; try { meta = JSON.parse(localStorage.getItem(metaKey) || 'null'); } catch (e) { meta = null; }
  let marker = meta?.marker || 0;
  if (!meta || !map.size || Date.now() - (meta.fullAt || 0) > WEEK) {
    for (const q of qs) {
      const snap = await getDocs(q);
      snap.forEach(d => { putDoc(map, d); const t = d.get('_syncAt'); if (t?.toMillis) marker = Math.max(marker, t.toMillis()); });
    }
    if (!marker) marker = Date.now() - 3600 * 1000;
    meta = { marker, fullAt: Date.now() };
    localStorage.setItem(metaKey, JSON.stringify(meta));
  }
  state.synced[name] = true; syncMsg(); render();
  // التغييرات الجديدة بس (من كل الموظفين) ونحتفظ باللي يخصني
  onSnapshot(query(col(name), where('_syncAt', '>', Timestamp.fromMillis(Math.max(0, marker - 15 * 60 * 1000)))), snap => {
    let changed = false;
    snap.docChanges().forEach(ch => {
      if (ch.type === 'removed') return;
      const data = ch.doc.data();
      if (owns(name, data)) { putDoc(map, ch.doc); changed = true; } else if (map.has(ch.doc.id)) { map.delete(ch.doc.id); changed = true; }
      const t = data._syncAt; if (t?.toMillis) marker = Math.max(marker, t.toMillis());
    });
    if (!snap.metadata.fromCache) localStorage.setItem(metaKey, JSON.stringify({ marker, fullAt: meta.fullAt }));
    $('syncBar').classList.remove('err'); syncMsg();
    if (changed) render();
  }, err => { $('syncBar').textContent = 'انقطع الاتصال بقاعدة البيانات، وقد يتأخر الحفظ: ' + err.message; $('syncBar').classList.add('err'); });
}

// ---------------- المنطق ----------------
const liveTasks = () => [...state.tasks.values()].filter(t => !t.deletedAt && t.taskType !== 'internal' && t.category !== 'مهمة داخلية');
const liveClients = () => [...state.clients.values()].filter(c => !c.deletedAt);
function clientKeyOfTask(t) { return t.clientId ? 'id:' + t.clientId : 'n:' + plain(t.customer); }
function tasksOfClient(c) {
  const ids = new Set([c.id, c._docId, ...(c._duplicateIds || [])].filter(Boolean).map(String));
  return liveTasks().filter(t => t.clientId ? ids.has(String(t.clientId)) : (plain(t.customer) && plain(t.customer) === plain(c.name))).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
function latestByClient() {
  const m = new Map();
  for (const t of liveTasks()) {
    if (t.affectsFollowUp === false) continue;
    const k = clientKeyOfTask(t); const cur = m.get(k);
    if (!cur || (t.createdAt || 0) > (cur.createdAt || 0)) m.set(k, t);
  }
  // الملف المقفول (غير مهتم) لا متابعات له؛ وتعود كما كانت عند إعادة فتحه
  if ([...state.clients.values()].some(isLost)) for (const [k, t] of [...m]) if (isLost(findClientForTask(t))) m.delete(k);
  return m;
}
function findClientForTask(t) {
  if (t.clientId) { for (const c of state.clients.values()) if (c.id === t.clientId || c._docId === t.clientId) return c; }
  const n = plain(t.customer); for (const c of state.clients.values()) if (plain(c.name) === n) return c;
  return null;
}

// ---------------- العرض ----------------
let renderQueued = false;
function render() { try { updateBell(); } catch (e) {} if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; if (!state.me) return; if (state.tab === 'today') renderToday(); else if (state.tab === 'clients') renderClients(); else renderLog(); }); }

function itemHtml(t, extra = '') {
  return `<div class="item" data-task="${esc(t.id)}"><div class="t">${esc(t.customer || 'بدون اسم')} <span class="tag">${esc(t.category || '')}</span></div><div class="s">${esc(t.phone || '')} · ${esc(t.city || '')} ${extra}</div>${tNote(t) ? `<div class="s">${esc(tNote(t)).slice(0, 120)}</div>` : ''}</div>`;
}
function renderToday() {
  const today = cairoDate();
  const todays = liveTasks().filter(t => t.date === today);
  const k = (label, v) => `<div class="kpi"><b>${v}</b><span>${label}</span></div>`;
  const newClients = liveClients().filter(c => c.createdAt && cairoDate(new Date(c.createdAt)) === today).length;
  $('kpis').innerHTML = k('إجراءات اليوم', todays.length) + k('مكالمات تم الرد عليها', todays.filter(t => t.category === 'مكالمة هاتفية').length) + k('لم يتم الرد', todays.filter(t => t.category === 'مكالمة لم يتم الرد عليها').length) + k('واتساب', todays.filter(t => t.category === 'إرسال واتساب').length) + k('اجتماعات', todays.filter(t => t.category === 'عقد اجتماع').length) + k('عملاء جدد', newClients);
  const late = [], due = [], next = [], noAns = [];
  const in14 = cairoDate(new Date(Date.now() + 14 * 864e5));
  for (const t of latestByClient().values()) {
    const d = t.nextFollowUpDate;
    if (d) { if (d < today) late.push(t); else if (d === today) due.push(t); else if (d <= in14) next.push(t); }
    else if (t.category === 'مكالمة لم يتم الرد عليها') noAns.push(t);
  }
  const by = f => (a, b) => String(f(a)).localeCompare(String(f(b)));
  late.sort(by(t => t.nextFollowUpDate)); due.sort(by(t => t.nextFollowUpTime || '99')); next.sort(by(t => t.nextFollowUpDate)); noAns.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const fill = (id, cid, arr, f) => { $(cid).textContent = arr.length; $(id).innerHTML = arr.length ? arr.slice(0, 200).map(t => itemHtml(t, f(t))).join('') : '<div class="empty">لا يوجد</div>'; };
  fill('listLate', 'cLate', late, t => `· كان موعدها ${esc(t.nextFollowUpDate)}`);
  fill('listToday', 'cToday', due, t => t.nextFollowUpTime ? `· الساعة ${esc(t.nextFollowUpTime)}` : '');
  fill('listNoAnswer', 'cNoAnswer', noAns, t => `· آخر محاولة ${esc(t.date || '')}`);
  renderMyItasks(); updateBell(); renderActionCenter(); try { renderSmartReview(); } catch (e) {} loadFinanceAll(); loadMeetings(); loadContracts();
  renderAssistant({ late, due, noAns });
  renderSupDaily();
  fill('listNext', 'cNext', next, t => `· ${esc(t.nextFollowUpDate)} ${esc(t.nextFollowUpTime || '')}`);
}
// ===== التقرير اليومي للمشرف (تجريبي) =====
const SD = { busy: false, date: '', auto: null, list: null };
// أقسام المشرف: القسم الأساسي + قسم إضافي اختياري (مشرف على قسمين)
// القسم الإضافي يُحفظ في مجموعة منفصلة (supScope) لا يقرؤها إلا المدير والمشرف نفسه
const SCOPE = {};
async function loadScope() {
  try {
    if (isMgr()) { const sn = await getDocs(col('supScope')); sn.forEach(x => { SCOPE[x.id] = x.data().dept || ''; }); }
    else if (accessOf(state.me) === 'supervisor') { const d = await getDoc(doc(col('supScope'), state.me.id)); if (d.exists()) SCOPE[state.me.id] = d.data().dept || ''; }
  } catch (e) {}
}
const supDepts = e => [e?.department, SCOPE[e?.id]].filter(Boolean);
const inMyDepts = (x, me) => supDepts(me).includes(x.department);
function supTeamOf(sup) { return state.employees.filter(e => !e.deletedAt && e.id !== sup.id && accessOf(e) === 'employee' && inMyDepts(e, sup)); }
async function supDailyAuto(sup, d) {
  const [ts, at] = await Promise.all([getDocs(query(col('tasks'), where('date', '==', d))), getDocs(query(col('attendance'), where('date', '==', d)))]);
  const team = supTeamOf(sup), ids = new Set(team.map(e => e.id)), names = new Set(team.map(e => normName(e.name)));
  const tasks = []; ts.forEach(x => { const t = x.data(); if (!t.deletedAt && t.taskType !== 'internal' && (ids.has(t.agentId) || names.has(normName(t.agent)))) tasks.push(t); });
  const present = new Set(); at.forEach(x => { const r = x.data(); if (r.checkInAt && (ids.has(r.employeeId) || names.has(normName(r.employeeName)))) present.add(r.employeeId || normName(r.employeeName)); });
  const c = k => tasks.filter(t => normStage(t.category) === k).length;
  const absent = team.filter(e => !present.has(e.id) && !present.has(normName(e.name))).map(e => e.name);
  return { team: team.length, present: team.length - absent.length, absent, actions: tasks.length, calls: c('مكالمة هاتفية'), na: c('مكالمة لم يتم الرد عليها'), interested: c('عميل مهتم'), meetings: c('عقد اجتماع'), sent: c('إرسال العقد'), signed: c('توقيع العقد') };
}
const sdTxt = (l, t) => t ? `<div style="margin-top:10px"><div class="small" style="color:#5b21b6"><b>${l}</b></div><div style="white-space:pre-wrap;background:#f8f7fc;border-radius:8px;padding:8px 10px;line-height:1.9;font-size:13px;margin-top:3px">${esc(t)}</div></div>` : '';
const sdAutoHtml = a => a ? `<div class="rkpis" style="margin:8px 0">${[['الحضور', `${a.present} من ${a.team}`], ['الإجراءات', a.actions], ['مكالمات تم الرد', a.calls], ['لم يتم الرد', a.na], ['عملاء مهتمون', a.interested], ['اجتماعات منعقدة', a.meetings]].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>${a.absent?.length ? `<div class="small"><b>الغائبون:</b> ${esc(a.absent.join('، '))}</div>` : ''}` : '';
// دقائق اليوم بتوقيت القاهرة؛ نهاية الشفت الصباحي 15:00 (900 دقيقة)، والمسائي 21:00 (1260 دقيقة)
function cairoNowMin() { const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo', hour12: false }).split(':'); return (+t[0]) * 60 + (+t[1]); }
async function renderSupDaily(force) {
  // المدير يرى تقارير المشرفين في لوحة المتابعة (حسابه لا يعرض تبويب مهام اليوم)
  const el = isMgr() ? $('supDailyDash') : $('supDaily'); if (!el) return;
  if (!supFeat('daily')) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const me = state.me, d = cairoDate(), mgr = isMgr();
  // لا يُعاد الرسم مع كل تحديث للبيانات حتى لا يُمسح ما يكتبه المشرف
  if (!force && SD.date === d + '|' + me.id && el.innerHTML) return;
  if (SD.busy) return; SD.busy = true; SD.date = d + '|' + me.id;
  try {
    if (mgr) {
      const sups = state.employees.filter(e => !e.deletedAt && accessOf(e) === 'supervisor');
      const day = $('sdDate')?.value || d;
      const sn = await getDocs(query(col('supReports'), where('date', '==', day))); const reps = new Map(); sn.forEach(x => reps.set(x.data().supId, x.data()));
      el.innerHTML = `<div class="frow" style="justify-content:space-between;align-items:center"><h3 style="margin:0"><i class="fa-solid fa-clipboard-list"></i> التقارير اليومية للمشرفين <span class="pill" style="background:#fef3c7;color:#92400e">تجريبي</span></h3><input type="date" id="sdDate" value="${day}"></div>
        ${sups.map(e => { const r = reps.get(e.id); return `<div class="item" style="margin-top:8px"><div class="t">${esc(e.name)} ${r ? `<span class="tag" style="background:#dcfce7;color:#166534">رُفع ${new Date(r.submittedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })}</span>` : `<span class="tag" style="background:${(day < d || (day === d && cairoNowMin() > (e.shift === 'شفت مسائي' ? 1260 : 900))) ? '#fee2e2;color:#991b1b">متأخر - لم يُرفع' : '#f1f5f9;color:#64748b">لم يُرفع بعد'}</span>`}</div>${r ? `${sdAutoHtml(r.auto)}${sdTxt('العقود المتوقفة', r.stalled)}${sdTxt('المشكلات', r.problems)}${sdTxt('خطة الغد', r.plan)}` : ''}</div>`; }).join('') || '<div class="small muted">لا يوجد مشرفون.</div>'}
        <div class="small muted" style="margin-top:8px">هذه القائمة تظهر لك فقط. التقرير الذي يكتبه المشرف يظهر له في صفحة اليوم بعد تفعيل الأداة له.</div>`;
      $('sdDate').onchange = () => renderSupDaily(true);
      return;
    }
    const id = me.id + '_' + d;
    const [ex, auto] = await Promise.all([getDoc(doc(col('supReports'), id)).catch(() => null), supDailyAuto(me, d)]);
    const r = ex && ex.exists() ? ex.data() : {};
    el.innerHTML = `<h3 style="margin:0"><i class="fa-solid fa-clipboard-list"></i> التقرير اليومي — ${d} <span class="pill" style="background:#fef3c7;color:#92400e">تجريبي</span> ${r.submittedAt ? '<span class="tag" style="background:#dcfce7;color:#166534">تم الإرسال، ويمكن تعديله حتى نهاية اليوم</span>' : ''}</h3>
      <div class="small muted">الأرقام التالية مُعدّة تلقائيًا من إجراءات فريقك اليوم وحضورهم:</div>${sdAutoHtml(auto)}
      <label class="small"><b>العقود المتوقفة</b> (اسم العميل، وسبب التوقف، والإجراء المتخذ)</label><textarea id="sdStalled" rows="5" style="width:100%;min-height:120px;resize:vertical;line-height:1.8">${esc(r.stalled || '')}</textarea>
      <label class="small"><b>المشكلات</b> (ما يحتاج تدخل الإدارة)</label><textarea id="sdProblems" rows="5" style="width:100%;min-height:120px;resize:vertical;line-height:1.8">${esc(r.problems || '')}</textarea>
      <label class="small"><b>خطة الغد</b> (اجتماعات الغد، والعملاء ذوو الأولوية)</label><textarea id="sdPlan" rows="5" style="width:100%;min-height:120px;resize:vertical;line-height:1.8">${esc(r.plan || '')}</textarea>
      <button class="btn primary" id="sdSend" style="margin-top:8px"><i class="fa-solid fa-paper-plane"></i> ${r.submittedAt ? 'تحديث التقرير' : 'إرسال التقرير للإدارة'}</button>`;
    ['sdStalled', 'sdProblems', 'sdPlan'].forEach(k => { const t = $(k); const fit = () => { t.style.height = 'auto'; t.style.height = Math.max(120, t.scrollHeight + 4) + 'px'; }; t.addEventListener('input', fit); fit(); });
    $('sdSend').onclick = async () => {
      try {
        const a2 = await supDailyAuto(me, d);
        await setDoc(doc(col('supReports'), id), { id, date: d, supId: me.id, supName: me.name, dept: me.department || '', auto: a2, stalled: $('sdStalled').value.trim(), problems: $('sdProblems').value.trim(), plan: $('sdPlan').value.trim(), submittedAt: Date.now() }, { merge: true });
        toast('✓ تم إرسال التقرير اليومي للإدارة', 'ok'); SD.busy = false; renderSupDaily(true);
      } catch (e) { toast('تعذّر الإرسال: ' + e.message, 'err'); }
    };
  } catch (e) { el.innerHTML = '<div class="small muted">تعذّر تحميل التقرير اليومي: ' + esc(e.message) + '</div>'; }
  finally { SD.busy = false; }
}
// ===== المساعد اليومي: قائمة واحدة بمن يُتواصل معه اليوم، مرتبة حسب القرب من التعاقد =====
// المصادر: آخر إجراء لكل عميل (متابعة متأخرة أو مستحقة اليوم، أو مكالمة لم يتم الرد عليها بلا موعد فتعود تلقائيًا)،
// والعملاء المهتمون الذين لم يُتواصل معهم منذ عدد أيام يحدده المدير من «إطلاق المميزات» (DA_CFG.days).
const DA = { last: null, all: false };
const DA_CFG = { days: 5 }; // القيمة المعمول بها سابقًا في الكارت، ويعدّلها المدير
const DA_RS = { late: { t: 'متابعة متأخرة', c: '#dc2626', p: 0 }, due: { t: 'متابعة اليوم', c: '#7c3aed', p: 1 }, quiet: { t: 'بلا تواصل', c: '#ea580c', p: 2 }, noans: { t: 'لم يرد — أعد الاتصال', c: '#64748b', p: 3 } };
const daDays = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
function dailyPlan(clients, tasks, today = cairoDate(), quietDays = DA_CFG.days) {
  const live = clients.filter(c => !c.deletedAt).sort((a, b) => isLost(b) - isLost(a)); // المفتوح يغلب المقفول عند تشابه الاسم
  const ck = new Map(); live.forEach(c => { [c.id, c._docId, ...(c._duplicateIds || [])].filter(Boolean).forEach(k => ck.set('id:' + k, c)); ck.set('n:' + plain(c.name), c); });
  const latest = new Map();
  for (const t of tasks) {
    if (t.deletedAt || t.taskType === 'internal' || t.category === 'مهمة داخلية' || t.affectsFollowUp === false) continue;
    const c = (t.clientId && ck.get('id:' + t.clientId)) || ck.get('n:' + plain(t.customer));
    if (isLost(c)) continue; // ملف مقفول: لا يظهر في الخطة
    const k = c ? 'c:' + (c._docId || c.id) : clientKeyOfTask(t); const cur = latest.get(k);
    if (!cur || (t.createdAt || 0) > (cur.t.createdAt || 0)) latest.set(k, { t, c });
  }
  const items = new Map();
  const put = (k, c, t, r) => { let it = items.get(k); if (!it) { const st = c ? jStage(c) : normStage(t && t.category); it = { key: k, c, t, name: (c && c.name) || (t && t.customer) || 'بدون اسم', stage: st, si: STAGES.indexOf(st), reasons: [] }; items.set(k, it); } it.reasons.push(r); };
  latest.forEach(({ t, c }, k) => {
    if (c && c.supportPackage) return;
    const d = t.nextFollowUpDate;
    if (d && d < today) put(k, c, t, { k: 'late', n: daDays(d, today), txt: `كان موعدها ${d}` });
    else if (d === today) put(k, c, t, { k: 'due', time: t.nextFollowUpTime || '', txt: t.nextFollowUpTime ? `الساعة ${t.nextFollowUpTime}` : 'اليوم' });
    else if (!d && t.category === 'مكالمة لم يتم الرد عليها') put(k, c, t, { k: 'noans', txt: `آخر محاولة ${t.date || ''}` });
  });
  if (quietDays > 0) {
    const iA = SI('عميل مهتم'), iS = SI('توقيع العقد');
    live.forEach(c => {
      const i = jSI(c); if (i < iA || i >= iS || c.supportPackage || isLost(c)) return;
      const k = 'c:' + (c._docId || c.id); if (items.has(k)) return;
      const t = latest.get(k)?.t; if (t && t.nextFollowUpDate && t.nextFollowUpDate >= today) return;
      const last = t ? (t.date || '') : (c.createdAt ? cairoDate(new Date(+c.createdAt)) : '');
      const n = last ? daDays(last, today) : null;
      if (n == null || n >= quietDays) put(k, c, t || null, { k: 'quiet', n, txt: n == null ? 'لم يُسجَّل أي تواصل' : t ? `آخر تواصل منذ ${n} يوم` : `مسجّل منذ ${n} يوم ولم يُسجَّل معه أي إجراء` });
    });
  }
  const iS = SI('توقيع العقد'), pr = it => Math.min(...it.reasons.map(r => DA_RS[r.k].p));
  const list = [...items.values()];
  list.forEach(it => { it.pr = pr(it); it.after = it.si >= iS; it.age = Math.max(0, ...it.reasons.map(r => r.n || 0)); });
  // قبل التوقيع: الأعلى مرحلة (الأقرب للتعاقد) أولًا، ثم العملاء بعد التوقيع (استكمال البيانات)
  return list.sort((a, b) => (a.after - b.after) || (b.si - a.si) || (a.pr - b.pr) || (b.age - a.age) || String((a.reasons[0] || {}).time || '99').localeCompare(String((b.reasons[0] || {}).time || '99')) || String(a.name).localeCompare(String(b.name), 'ar'));
}
function daSummary(list) { const n = {}; list.forEach(it => it.reasons.forEach(r => { n[r.k] = (n[r.k] || 0) + 1; })); return Object.keys(DA_RS).filter(k => n[k]).map(k => `<span class="tag" style="background:#fff;border:1px solid ${DA_RS[k].c};color:${DA_RS[k].c}">${DA_RS[k].t}: ${n[k]}</span>`).join(' '); }
function daRowsHtml(list, opts = {}) {
  const max = opts.all ? 300 : (opts.max || 15), iS = SI('توقيع العقد');
  let out = '', sep = false;
  list.slice(0, max).forEach((it, i) => {
    if (it.after && !sep) { sep = true; out += `<div class="small muted" style="margin:10px 0 4px;font-weight:700">عملاء بعد التوقيع (استكمال البيانات والإحالة)</div>`; }
    const open = it.c ? `data-aopen="${esc(it.c._docId || it.c.id)}"` : (opts.team || !it.t ? '' : `data-task="${esc(it.t.id)}"`);
    out += `<div class="acrow" ${open}><div><b>${i + 1}. ${esc(it.name)}</b> <span class="tag">${esc(it.stage)}</span>
      <div class="small" style="margin-top:3px;display:flex;flex-wrap:wrap;gap:6px">${it.reasons.map(r => `<span style="color:${DA_RS[r.k].c};font-weight:700">${DA_RS[r.k].t}</span><span class="muted">${esc(r.txt)}</span>`).join(' · ')}</div></div></div>`;
  });
  if (list.length > max) out += `<div class="small muted" style="margin-top:6px">و${list.length - max} عميل آخر في القائمة.</div>`;
  return out;
}
function renderAssistant(d) {
  const el = $('dailyAssist'); if (!el) return;
  DA.last = d || DA.last || {};
  if (!feat('assistant')) { el.classList.add('hidden'); return; }
  const today = cairoDate();
  let hidden = false; try { hidden = localStorage.getItem('nb_da_hide') === today; } catch (e) {}
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }).format(new Date()));
  const greet = h < 12 ? 'صباح الخير' : h < 17 ? 'نهارك سعيد' : 'مساء الخير';
  const name = String(state.me?.name || '').trim().split(' ')[0];
  const meet = feat('meetings') && MT.loaded ? MT.meetings.filter(m => m.date === today && myMeeting(m) && !meetEnded(m) && !/ملغ/.test(m.status || '')).sort((a, b) => String(a.timeEg).localeCompare(String(b.timeEg))) : [];
  const list = dailyPlan(liveClients(), [...state.tasks.values()], today);
  el.classList.remove('hidden');
  if (hidden) { el.innerHTML = `<div class="frow" style="justify-content:space-between"><span class="small muted"><i class="fa-solid fa-wand-magic-sparkles"></i> خطة اليوم مخفية (${list.length} عميل)</span><button class="btn line sm" id="daShow">إظهار</button></div>`; $('daShow').onclick = () => { try { localStorage.removeItem('nb_da_hide'); } catch (e) {} renderAssistant(); }; return; }
  el.innerHTML = `<div class="frow" style="justify-content:space-between;align-items:center"><h3 style="margin:0"><i class="fa-solid fa-wand-magic-sparkles"></i> ${greet} يا ${esc(name)} — خطة يومك ${list.length ? `<span class="pill">${list.length}</span>` : ''}</h3><button class="btn line sm" id="daHide">إخفاء اليوم</button></div>
    ${meet.length ? `<div class="small" style="margin:8px 0"><i class="fa-solid fa-video" style="color:#0891b2"></i> <b>اجتماعاتك اليوم:</b> ${meet.map(m => `<b>${esc(m.timeEg)}</b> ${esc(m.org)}${meetLostTag(m, liveClients())}${m.link ? ` <a href="${esc(m.link)}" target="_blank" rel="noopener">دخول</a>` : ''}`).join(' · ')}</div>` : ''}
    ${list.length ? `<div class="small muted" style="margin:6px 0">تواصلي مع العملاء بهذا الترتيب: الأقرب للتعاقد أولًا. ${daSummary(list)}</div><div class="aclist">${daRowsHtml(list, { all: DA.all })}</div>${list.length > 15 ? `<button class="btn line sm" id="daAll" style="margin-top:6px">${DA.all ? 'عرض أول 15 فقط' : `عرض الكل (${list.length})`}</button>` : ''}`
      : '<div class="empty small">لا يوجد عملاء مطلوب التواصل معهم اليوم — وقت مناسب للتواصل مع عملاء جدد.</div>'}`;
  $('daHide').onclick = () => { try { localStorage.setItem('nb_da_hide', today); } catch (e) {} renderAssistant(); };
  if ($('daAll')) $('daAll').onclick = () => { DA.all = !DA.all; renderAssistant(); };
}
// عرض المشرف والمدير: خطة اليوم لأي موظفة في فريقه (تُحمَّل عند الطلب)
const DAT = { emp: '', loading: false, loaded: false, list: [], err: '', all: false, at: 0 };
function daTeamEmps() {
  if (!state.me) return [];
  if (isMgr()) return state.employees.filter(e => !e.deletedAt && ['employee', 'supervisor'].includes(accessOf(e)));
  if (accessOf(state.me) === 'supervisor') return supTeamOf(state.me);
  return [];
}
function ownsAs(emp, name, d) {
  if (name === 'tasks') return (d.agentId && d.agentId === emp.id) || normName(d.agent) === normName(emp.name);
  return (d.addedById && d.addedById === emp.id) || normName(d.addedBy) === normName(emp.name) || (d._ownerRefs || []).some(o => o.id === emp.id || normName(o.name) === normName(emp.name));
}
async function loadTeamAssist() {
  const emp = daTeamEmps().find(e => e.id === DAT.emp); if (!emp || DAT.loading) return;
  DAT.loading = true; DAT.err = ''; renderTeamAssist();
  try {
    const qs = [['agentId', emp.id], ['agent', emp.name]].filter(p => p[1]).map(([k, v]) => getDocs(query(col('tasks'), where(k, '==', v))));
    const [cs, ...ts] = await Promise.all([all.loaded ? Promise.resolve(null) : getDocs(col('clients')), ...qs]);
    if (cs) { cs.forEach(d => putDoc(all.clients, d)); all.loaded = true; }
    const tm = new Map(); ts.forEach(sn => sn.forEach(d => { const t = d.data(); if (ownsAs(emp, 'tasks', t)) tm.set(d.id, { ...t, id: t.id || d.id, _docId: d.id }); }));
    const clients = [...all.clients.values()].filter(c => ownsAs(emp, 'clients', c));
    DAT.list = dailyPlan(clients, [...tm.values()]); DAT.loaded = true; DAT.at = Date.now();
  } catch (e) { DAT.err = e.message || String(e); }
  DAT.loading = false; renderTeamAssist();
}
function renderTeamAssist() {
  const el = $('assistTeam'); if (!el) return;
  const emps = daTeamEmps();
  if (!state.me || accessOf(state.me) === 'employee' || !emps.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  if (document.activeElement && document.activeElement.id === 'datEmp') return;
  el.classList.remove('hidden');
  const emp = emps.find(e => e.id === DAT.emp);
  const head = `<div class="ac-head"><h3><i class="fa-solid fa-wand-magic-sparkles"></i> خطة اليوم لكل موظفة ${DAT.loaded && emp ? `<span class="pill">${DAT.list.length}</span>` : ''}</h3></div>
    <div class="frow" style="margin:4px 0 8px"><label>الموظفة</label><select id="datEmp"><option value="">— اختر الموظفة —</option>${emps.map(e => `<option value="${esc(e.id)}" ${e.id === DAT.emp ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select><button class="btn line sm" id="datLoad" ${!emp || DAT.loading ? 'disabled' : ''}><i class="fa-solid fa-rotate"></i> ${DAT.loaded && emp ? 'تحديث' : 'عرض الخطة'}</button></div>`;
  if (!emp) { el.innerHTML = head + '<div class="small muted">اختر موظفة لعرض قائمة العملاء المطلوب أن تتواصل معهم اليوم، مرتبة حسب القرب من التعاقد، كما تظهر لها في صفحة اليوم.</div>'; return; }
  if (DAT.loading) { el.innerHTML = head + '<div class="small muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ تجهيز خطة اليوم…</div>'; return; }
  if (DAT.err) { el.innerHTML = head + `<div class="msg err">تعذّر التحميل: ${esc(DAT.err)}</div>`; return; }
  if (!DAT.loaded) { el.innerHTML = head + '<div class="small muted">اضغط «عرض الخطة».</div>'; return; }
  const list = DAT.list;
  el.innerHTML = head + (list.length ? `<div class="small muted" style="margin-bottom:6px">${daSummary(list)}</div><div class="aclist">${daRowsHtml(list, { all: DAT.all, team: true })}</div>${list.length > 15 ? `<button class="btn line sm" id="datAll" style="margin-top:6px">${DAT.all ? 'عرض أول 15 فقط' : `عرض الكل (${list.length})`}</button>` : ''}`
    : '<div class="empty small">لا يوجد عملاء مطلوب التواصل معهم اليوم لهذه الموظفة.</div>');
}
document.addEventListener('change', e => { if (e.target && e.target.id === 'datEmp') { DAT.emp = e.target.value; DAT.loaded = false; DAT.list = []; DAT.all = false; e.target.blur(); if (DAT.emp) loadTeamAssist(); else renderTeamAssist(); } });
document.addEventListener('click', e => {
  if (e.target.closest('#datLoad')) { loadTeamAssist(); return; }
  if (e.target.closest('#datAll')) { DAT.all = !DAT.all; renderTeamAssist(); return; }
  if (e.target.closest('#daCfgSave')) {
    if (!isMgr()) { toast('هذا الإعداد للمدير فقط', 'err'); return; }
    const v = Math.round(Number(enDigitsDa($('daCfgDays').value)));
    if (!(v >= 1 && v <= 90)) { toast('اكتب عدد أيام من 1 إلى 90', 'err'); return; }
    setDoc(doc(col('settings'), 'features'), { id: 'features', assistantDays: v, updatedAt: Date.now(), updatedBy: actor() }, { merge: true })
      .then(() => { DA_CFG.days = v; toast('✓ تم حفظ عدد الأيام', 'ok'); applyFeatures(); if (state.tab === 'today') renderAssistant(); if (DAT.loaded) loadTeamAssist(); })
      .catch(err => toast('تعذّر الحفظ: ' + err.message, 'err'));
  }
});
const enDigitsDa = v => String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const FEAT_LIST = [
  ['assistant', 'المساعد اليومي', 'كارت «خطة يومك» أعلى صفحة اليوم: قائمة واحدة بالعملاء المطلوب التواصل معهم اليوم (متابعات متأخرة ومستحقة، ومهتمون بلا تواصل، ومن لم يرد) مرتبة حسب القرب من التعاقد، واجتماعات اليوم. ويرى المشرف والمدير خطة كل موظفة من لوحة التحكم'],
  ['meetings', 'الاجتماعات', 'زر «حجز اجتماع» في بطاقة العميل، وعرض اجتماعات العميل والبريف والخطوة التالية'],
  ['autoRead', 'القراءة التلقائية للمستندات', 'عند رفع السجل التجاري أو الشهادة الضريبية تُكتب أرقامهما تلقائيًا'],
  ['reviewer', 'المراجع الذكي', 'لوحة في صفحة اليوم تبيّن للموظف ما كان يجب تسجيله وما ينقص من إجراءاته وعملائه مع زر «استكمال» وتحديد الفترة من تاريخ إلى تاريخ، وتنبيه عند الحفظ بلا ملاحظة'],
  ['actionCenter', 'لوحة «مطلوب الآن»', 'لوحة في صفحة اليوم: عملاء يحتاجون عقدًا، ومتابعة التعاقدات حتى الرفع على المنصة'],
  ['contract', 'زر إنشاء العقد', 'زر «إنشاء عقد الانضمام» في بطاقة العميل يفتح نظام العقود بالبيانات جاهزة'],
  ['finance', 'الحركة المالية', 'عرض حجوزات العميل ومبيعاته والمستحق له داخل بطاقة العميل'],
  ['coldClients', 'عملاء بردوا (لم يُتابَعوا)', 'صندوق في «مطلوب الآن» بالعملاء المهتمين الذين مرّ على آخر نشاط معهم 10 أيام أو أكثر'],
  ['dataCheck', 'فحص صحة البيانات', 'تنبيه في بطاقة العميل و«مطلوب الآن» عند وجود رقم جوال أو سجل تجاري أو رقم ضريبي أو آيبان غير صحيح، قبل كتابة العقد'],
  ['guard', 'منع أخطاء الإدخال', 'لا يُنقل العميل إلى مرحلة جديدة قبل استكمال بياناتها، ويوقف البرنامج حفظ رقم جوال أو سجل تجاري أو رقم ضريبي أو آيبان غير صحيح أو سجل تجاري مكرر، ويذكّر بنواقص العملاء القدامى دون منعهم'],
  ['lost', 'عميل غير مهتم (إقفال الملف)', 'إجراء «عميل غير مهتم» بسبب وملاحظة يقفل ملف العميل، فتتوقف متابعاته ويخرج من «خطة يومك» و«عملاء بردوا» و«مطلوب الآن»، وينتقل إلى تبويب «غير مهتم». ويطلب من الموظف إقفال الملف إذا كتب أن العميل غير مهتم. إعادة الفتح للمشرفين والإدارة'],
  ['readiness', 'جاهزية بيانات العقد', 'شريط في بطاقة العميل وصندوق في «مطلوب الآن» يوضّحان ما ينقص من بيانات التعاقد قبل إنشاء العقد'],
  ['voiceCrm', 'التسجيل الصوتي للإجراءات والعملاء (تجريبي)', 'زر ميكروفون داخل «تسجيل إجراء» و«تسجيل عميل جديد»: يتكلم الموظف فتُملأ الخانات للمراجعة، ولا يُحفظ شيء إلا بعد ضغطه زر الحفظ'],
  ['voice', 'المساعد الصوتي (تجريبي)', 'زر ميكروفون: يقول الموظف «اعملي اجتماع…» فيُجهَّز الاجتماع للمراجعة، ولا يُنشأ إلا بعد ضغط «تأكيد وإنشاء»'],
];
const FEAT = {};
// أدوات المشرفين: تظهر للمدير دائمًا، وللمشرفين فقط بعد تفعيلها
const SUP_LIST = [
  ['targets', 'مستهدفات المشرف', 'في صفحة تقييم الأداء: مستهدف المشرف الشخصي (نصف مستهدف الموظف) ومستهدف الفريق كاملًا'],
  ['live', 'متابعة المكالمات لحظيًا', 'في لوحة الفريق: مكالمات كل موظف اليوم مقابل المطلوب يوميًا، بالألوان'],
  ['daily', 'التقرير اليومي للمشرف', 'في صفحة اليوم: تقرير يُجهَّز تلقائيًا، يضيف إليه المشرف المشكلات وخطة الغد ويرسله للإدارة'],
];
function supFeat(k) { return !!state.me && (accessOf(state.me) === 'manager' || (accessOf(state.me) === 'supervisor' && FEAT['sup_' + k] === true)); }
function feat(k) { return !state.me || accessOf(state.me) !== 'employee' || FEAT[k] === true; }
async function loadFeatures() {
  try { const s = await getDoc(doc(col('settings'), 'features')); Object.assign(FEAT, s.exists() ? (s.data().flags || {}) : {}); const dd = s.exists() ? Number(s.data().assistantDays) : 0; if (dd >= 1) DA_CFG.days = dd; LOST.auto = s.exists() ? autoNumber(s.data().lostAutoAttempts) : null; } catch (e) {}
  applyFeatures();
}
function applyFeatures() {
  const ac = $('actionCenter'); if (ac) ac.classList.toggle('hidden', !feat('actionCenter'));
  if (feat('actionCenter')) renderActionCenter();
  try { renderSmartReview(); } catch (e) {} try { renderLost(); } catch (e) {}
  const box = $('featList'); if (!box) return;
  const sw = on => `<span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;${on ? 'background:#dcfce7;color:#166534' : 'background:#f1f5f9;color:#64748b'}">${on ? '✓ ظاهرة للموظفين' : 'مخفية عن الموظفين'}</span>`;
  const supTbl = `<h4 style="margin:16px 0 6px">أدوات المشرفين <span class="pill" style="background:#fef3c7;color:#92400e">تجريبي</span></h4><div class="small muted" style="margin-bottom:6px">تظهر لك دائمًا للتجربة، ولا تظهر للمشرفين إلا بعد وضع علامة ✓.</div><table class="tbl" style="width:100%"><tr><th style="text-align:right">الأداة</th><th style="text-align:right">ماذا تفعل</th><th>المدير</th><th>المشرفون</th></tr>${SUP_LIST.map(([k, t, d]) => `<tr><td><b>${t}</b></td><td class="small">${d}</td><td style="text-align:center"><span style="color:#166534;font-weight:700">✓ تظهر دائمًا</span></td><td style="text-align:center"><label style="display:inline-flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" data-feat="sup_${k}" ${FEAT['sup_' + k] ? 'checked' : ''}> <span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;${FEAT['sup_' + k] ? 'background:#dcfce7;color:#166534">✓ ظاهرة للمشرفين' : 'background:#f1f5f9;color:#64748b">مخفية عن المشرفين'}</span></label></td></tr>`).join('')}</table>`;
  box.innerHTML = `<table class="tbl" style="width:100%"><tr><th style="text-align:right">الميزة</th><th style="text-align:right">ماذا تفعل</th><th>الإدارة والمشرفون</th><th>الموظفون</th></tr>${FEAT_LIST.map(([k, t, d]) => `<tr><td><b>${t}</b></td><td class="small">${d}</td><td style="text-align:center"><span style="color:#166534;font-weight:700">✓ تظهر دائمًا</span></td><td style="text-align:center"><label style="display:inline-flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" data-feat="${k}" ${FEAT[k] ? 'checked' : ''}> ${sw(FEAT[k])}</label></td></tr>`).join('')}</table>` + supTbl + `<div class="fdbox small" style="margin-top:12px"><b><i class="fa-solid fa-wand-magic-sparkles"></i> إعداد المساعد اليومي</b><div class="frow" style="margin-top:6px"><label>يظهر العميل المهتم في «خطة يومك» إذا لم يُتواصل معه منذ</label><input id="daCfgDays" type="number" min="1" max="90" style="width:80px" value="${esc(DA_CFG.days)}"><label>يوم أو أكثر</label><button class="btn line sm" id="daCfgSave">حفظ</button></div></div>`;
}
document.addEventListener('change', async e => {
  const c = e.target.closest('[data-feat]'); if (!c) return;
  if (accessOf(state.me) !== 'manager') { c.checked = !c.checked; toast('هذا الإعداد للمدير فقط', 'err'); return; }
  const flags = { ...FEAT, [c.dataset.feat]: c.checked };
  try { await setDoc(doc(col('settings'), 'features'), { id: 'features', flags, updatedAt: Date.now(), updatedBy: actor() }, { merge: true }); Object.assign(FEAT, flags); applyFeatures(); toast(c.checked ? '✓ تم إطلاق الميزة للموظفين' : '✓ تم إخفاء الميزة عن الموظفين', 'ok'); }
  catch (err) { c.checked = !c.checked; toast('تعذّر الحفظ: ' + err.message, 'err'); }
});
function clientFlags(c) {
  if (isLost(c)) return '<span class="flag f-lost">غير مهتم</span>';
  const i = SI(c.stage), out = [];
  if (i >= 0 && i < SI('إرسال العقد') && (i >= SI('الاتفاق على التعاقد') || hasContractData(c))) out.push('<span class="flag f-contract">يحتاج عقد</span>');
  if (i === SI('إرسال العقد')) out.push('<span class="flag f-sign">بانتظار التوقيع</span>');
  if (i >= SI('توقيع العقد') && i < SI('إرسال البيانات إلى الدعم الفني') && !c.supportPackage) out.push('<span class="flag f-sup">لم يُحَل للدعم</span>');
  const f = feat('finance') && typeof finOf === 'function' ? finOf(c) : null; if (f) out.push(`<span class="flag f-money">💰 ${f.count} حجز</span>`);
  return out.join('');
}
function lastActionAt(c) { const t = tasksOfClient(c)[0]; return t ? (t.createdAt || 0) : (c.updatedAt || c.createdAt || 0); }
function renderClients() {
  const q = plain($('clientSearch').value), qd = digits($('clientSearch').value);
  let list = liveClients();
  const per = $('cPeriod').value;
  if (per !== 'all') {
    const t = cairoDate(); let from = t, to = t;
    if (per === '7') from = addDays(t, -6);
    else if (per === 'month') from = t.slice(0, 8) + '01';
    else if (per === 'last') { to = addDays(t.slice(0, 8) + '01', -1); from = to.slice(0, 8) + '01'; }
    else if (per === 'custom') { from = $('cFrom').value || t; to = $('cTo').value || from; if (from > to) [from, to] = [to, from]; }
    if ($('cBasis').value === 'touched') {
      const last = new Map(); for (const tk of liveTasks()) { const c = findClientForTask(tk); if (c && (!last.has(c._docId) || tk.date > last.get(c._docId))) last.set(c._docId, tk.date); }
      list = list.filter(c => { const d = last.get(c._docId); return d && d >= from && d <= to; });
    } else list = list.filter(c => { const ts = c.createdAt || c.registeredAt; if (!ts) return false; const d = cairoDate(new Date(ts)); return d >= from && d <= to; });
  }
  const lostList = list.filter(isLost); list = list.filter(c => !isLost(c)); // المقفولون في تبويبهم فقط
  const touched = new Set(); for (const t of liveTasks()) if (t.category !== 'تسجيل جهة جديدة') touched.add(clientKeyOfTask(t));
  const isNewC = c => !touched.has('id:' + c.id) && !touched.has('id:' + c._docId) && !touched.has('n:' + plain(c.name));
  const nNew = list.filter(isNewC).length;
  const cnt = new Map(); list.forEach(c => { const s = jStage(c); cnt.set(s, (cnt.get(s) || 0) + 1); });
  const sel = window._cStage || '';
  $('clientStageSeg').innerHTML = `<button data-cst="" class="${sel ? '' : 'on'}">الكل (${list.length})</button>` + (nNew ? `<button data-cst="__new" class="${sel === '__new' ? 'on' : ''}" style="border-color:#16a34a;color:#166534">🆕 جهات جديدة لم يُتواصل معها (${nNew})</button>` : '') + STAGES.filter(s => cnt.get(s)).map(s => `<button data-cst="${esc(s)}" class="${sel === s ? 'on' : ''}">${esc(s)} (${cnt.get(s)})</button>`).join('') + (lostList.length ? `<button data-cst="__lost" class="${sel === '__lost' ? 'on' : ''}" style="color:#475569"><i class="fa-solid fa-lock"></i> غير مهتم (${lostList.length})</button>` : '');
  if (sel === '__lost') list = lostList; else if (sel === '__new') list = list.filter(isNewC); else if (sel) list = list.filter(c => jStage(c) === sel);
  if (q && !sel) list = list.concat(lostList); // البحث يصل إلى الملفات المقفولة أيضًا
  if (q) list = list.filter(c => plain(c.name).includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd)));
  list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  $('clientCount').textContent = `${list.length} عميل`;
  $('clientList').innerHTML = list.length ? list.slice(0, 300).map(c => `<div class="item" data-client="${esc(c._docId)}"><div class="t">${esc(c.name)} <span class="tag">${esc(jStage(c))}</span>${normStage(c.stage) !== jStage(c) ? ` <span class="small muted">· آخر إجراء: ${esc(normStage(c.stage))}</span>` : ''}${clientFlags(c)}</div><div class="s">${esc(c.phone || '')} · ${esc(c.city || '')} · ${esc(c.entityType || '')}</div>${isLost(c) ? `<div class="s lostline">${lostLine(c)}</div>` : c.statusNote ? `<div class="s">${esc(c.statusNote)}</div>` : ''}</div>`).join('') : '<div class="empty">لا يوجد عملاء</div>';
}
function renderLog() {
  if (!$('logDate').value) $('logDate').value = cairoDate();
  const d = $('logDate').value;
  const list = liveTasks().filter(t => t.date === d).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  $('logList').innerHTML = list.length ? list.map(t => itemHtml(t, `· ${esc(t.time || '')}`)).join('') : '<div class="empty">لا توجد إجراءات في هذا اليوم</div>';
}

function openClient(c) {
  if (!c) return;
  const ts = tasksOfClient(c);
  const ph = digits(c.phone);
  const wa = ph ? `https://wa.me/${ph.startsWith('0') ? '966' + ph.slice(1) : ph}` : '';
  $('clientBody').innerHTML = `<h2>${esc(c.name)}</h2>
    <div class="muted">${esc(c.entityType || '')} · ${esc(c.specialty || '')} · ${esc(c.city || '')}</div>${lostBannerHtml(c)}
    <p><span class="tag">${esc(normStage(c.stage))}</span> ${c.statusNote ? esc(c.statusNote) : ''}</p>
    <p>${c.phone ? `<a href="tel:${esc(c.phone)}" class="btn line sm"><i class="fa-solid fa-phone"></i> ${esc(c.phone)}</a>` : ''} ${wa ? `<a href="${esc(wa)}" target="_blank" class="btn line sm"><i class="fa-brands fa-whatsapp"></i> واتساب</a>` : ''}
    <button class="btn primary sm${isLost(c) ? ' hidden' : ''}" id="clientAction">تسجيل إجراء</button> ${canLose(c) ? '<button class="btn line sm" id="clientLost"><i class="fa-solid fa-user-xmark"></i> عميل غير مهتم</button>' : ''} <button class="btn line sm" id="clientEdit"><i class="fa-solid fa-pen-to-square"></i> البيانات الكاملة والمرفقات</button> <button class="btn line sm${feat('meetings') && !isLost(c) ? '' : ' hidden'}" id="clientMeeting"><i class="fa-solid fa-video"></i> حجز اجتماع</button> <button class="btn line sm${feat('contract') && !isLost(c) ? '' : ' hidden'}" id="clientContract"><i class="fa-solid fa-file-signature"></i> إنشاء عقد الانضمام</button> <button class="btn line sm${isLost(c) ? ' hidden' : ''}" id="clientHandoff"><i class="fa-solid fa-headset"></i> ${c.supportPackage ? 'تحديث بيانات الدعم' : 'إحالة إلى الدعم الفني'}</button></p>
    ${Object.entries(c.docs || {}).filter(([, d]) => d?.url).length ? `<div class="pact">${Object.entries(c.docs || {}).filter(([, d]) => d?.url).map(([k, d]) => `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(d.url)}"><i class="fa-solid fa-paperclip"></i> ${esc((DOC_KEYS.find(x => x[0] === k) || [k, k])[1])}</a>`).join('')}</div>` : ''}
    <div id="clientFolderBox"></div>
    <div id="clientSupBox"></div>
    <div id="clientReadyBox"></div><div id="clientCtBox"></div>
    <div id="clientMeetBox"></div>
    <div id="clientFinanceBox"></div><div id="clientBvBox"></div>
    <h3>سجل الإجراءات (${ts.length})</h3>
    <div class="list timeline">${ts.length ? ts.map(t => `<div class="item"><div class="t">${esc(t.category)} <span class="tag">${esc(t.date || '')} ${esc(t.time || '')}</span></div>${tNote(t) ? `<div class="s">${esc(tNote(t))}</div>` : ''}${t.nextFollowUpDate ? `<div class="s">موعد المتابعة التالية: ${esc(t.nextFollowUpDate)} ${esc(t.nextFollowUpTime || '')}</div>` : ''}<div class="s">${esc(t.agent || '')}</div>${t.isClientRegistration ? '' : `<div class="tl-act"><button class="btn line sm" data-tedit="${esc(t._docId || t.id)}"><i class="fa-solid fa-pen"></i> تعديل</button>${t.category === LOST_CAT ? '' : `<button class="btn danger sm" data-tdel="${esc(t._docId || t.id)}"><i class="fa-solid fa-trash"></i> حذف</button>`}</div>`}</div>`).join('') : '<div class="empty">لا توجد إجراءات بعد</div>'}</div>${lostLogHtml(c)}
    <p style="margin-top:14px"><button class="btn danger sm" id="clientDelete"><i class="fa-solid fa-trash"></i> حذف العميل</button></p>`;
  $('clientModal').classList.remove('hidden');
  $('clientAction').onclick = () => { $('clientModal').classList.add('hidden'); openAction(c); };
  $('clientHandoff').onclick = () => openHandoff(c);
  wireLostCard(c);
  $('clientEdit').onclick = () => openClientForm(c);
  $('clientContract').onclick = () => openContractFor(c);
  $('clientMeeting').onclick = () => openMeetingFor(c);
  $('clientDelete').onclick = () => deleteClient(c);
  fdClientBox(c); supClientBox(c);
  finClientBox(c); bvClientBox(c);
  meetClientBox(c);
  ctClientBox(c);
}

// ---------------- تسجيل إجراء ----------------
function setChosen(c) {
  state.actionClient = c;
  $('chosenClient').classList.toggle('hidden', !c);
  $('newClientFields').classList.toggle('hidden', Boolean(c));
  $('clientPick').classList.toggle('hidden', Boolean(c));
  fillCats();
  if (c) $('chosenClient').innerHTML = `<span>${esc(c.name)} — ${esc(c.phone || '')} <span class="tag">${esc(normStage(c.stage))}</span></span><button class="btn line sm" id="unchoose">تغيير</button>`;
  if (c) $('unchoose').onclick = () => setChosen(null);
  try { updateGuardBox(); updateLostUi(); } catch (e) {}
}
function openAction(client = null) {
  ['aSearch', 'aName', 'aPhone', 'aContact', 'aSpecialty', 'aNotes', 'aStatusNote', 'aLoss', 'aLossSel', 'aNextDate', 'aNextTime'].forEach(id => { $(id).value = ''; });
  state.editTask = null; state.lostTaskId = ''; fillCats();
  $('aCity').value = ''; $('aEntity').value = ENTITIES[0]; $('aCategory').value = STAGES[0]; $('aChannel').value = CHANNELS[0]; $('aStatus').value = STATUSES[0]; $('aPriority').value = PRIORITIES[0];
  $('aNameWarn').innerHTML = ''; gMark('a', []); $('aAlsoWa').checked = false; $('aAlsoCall').checked = false; $('aMatches').innerHTML = ''; $('aMsg').textContent = ''; $('aPhoneChk').textContent = '';
  state.editTask = null; $('actionTitle').textContent = 'تسجيل إجراء'; fillLossList();
  setChosen(client);
  try { updateActionGuide(); } catch (e) {}
  $('actionModal').classList.remove('hidden');
}
function searchMatches() {
  const q = plain($('aSearch').value), qd = digits($('aSearch').value);
  if (q.length < 2) { $('aMatches').innerHTML = ''; return; }
  const list = liveClients().filter(c => plain(c.name).includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd))).slice(0, 8);
  $('aMatches').innerHTML = list.map(c => `<div class="item" data-pick="${esc(c._docId)}"><div class="t">${esc(c.name)}${isLost(c) ? clientFlags(c) : ''}</div><div class="s">${esc(c.phone || '')} · ${esc(c.city || '')}</div></div>`).join('') || '<div class="empty">لا يوجد عميل بهذا الاسم لديك — أدخل بياناته أدناه كعميل جديد</div>';
}
function phoneVariants(p) {
  const d = digits(p); if (!d) return [];
  const last9 = d.slice(-9);
  return [...new Set([String(p).trim(), d, '0' + last9, '966' + last9, '+966' + last9, '00966' + last9].filter(Boolean))].slice(0, 10);
}
// مفاتيح ثابتة للكشف عن التكرار: آخر 9 أرقام من الجوال + الاسم بعد توحيد الإملاء
const keyFields = (name, phone) => { const p9 = digits(enDigits(phone)).slice(-9), nk = normName(name).replace(/^(ال)/, '').replace(/\s+/g, ' '); return { phone9: p9.length === 9 ? p9 : '', nameKey: nk.length > 3 ? nk : '' }; };
async function findExistingClient(name, phone) {
  const found = new Map(), add = s => s.forEach(d => { if (!found.has(d.id)) found.set(d.id, { ...d.data(), id: d.data().id || d.id, _docId: d.id }); });
  const vs = phoneVariants(phone), k = keyFields(name, phone);
  if (vs.length) add(await getDocs(query(col('clients'), where('phone', 'in', vs))));
  add(await getDocs(query(col('clients'), where('name', '==', String(name).trim()))));
  if (k.phone9) add(await getDocs(query(col('clients'), where('phone9', '==', k.phone9))));
  if (k.nameKey) add(await getDocs(query(col('clients'), where('nameKey', '==', k.nameKey))));
  return [...found.values()].filter(c => !c.deletedAt);
}
// تنبيه فوري عند كتابة اسم يوجد عميل بنفس الاسم (أو اسم قريب منه) في البرنامج
const nameMatchesOf = (list, name, phone) => { const k = keyFields(name, phone); return list.filter(c => !c.deletedAt && ((k.phone9 && keyFields(c.name, c.phone).phone9 === k.phone9) || (k.nameKey && keyFields(c.name, c.phone).nameKey === k.nameKey))); };
const dupWarnHtml = list => `<div class="chkres-box taken" style="margin-top:6px"><i class="fa-solid fa-triangle-exclamation"></i><div><b>انتبه: يوجد في البرنامج عميل بنفس الاسم</b>${list.slice(0, 3).map(c => `<div class="s">«${esc(c.name)}» · ${esc(c.phone || 'بلا جوال')} · ${esc(normStage(c.stage))}${isLost(c) ? ' · <b>ملفه مقفول: غير مهتم</b>' : ''} · مسجّل باسم ${esc(c.addedBy || 'موظف')}</div>`).join('')}<div class="s">تأكد أنه ليس نفس العميل قبل التسجيل.</div></div></div>`;
function wireNameWarn(inputId, warnId, selfOf) {
  const el = $(inputId); if (!el || el._nw) return; el._nw = 1; let tm = 0, seq = 0;
  el.addEventListener('input', () => { clearTimeout(tm); const my = ++seq, w = $(warnId); const v = el.value.trim(); if (keyFields(v, '').nameKey.length < 4) { w.innerHTML = ''; return; }
    tm = setTimeout(async () => { try { const self = selfOf && selfOf(); const r = (await findExistingClient(v, '')).filter(c => !self || c._docId !== self._docId); if (my === seq) w.innerHTML = r.length ? dupWarnHtml(r) : ''; } catch (e) {} }, 500); });
}
// ---------- منع أخطاء الإدخال (يعمل للمدير والمشرفين دائمًا، وللموظفين بعد تفعيله من «الميزات») ----------
const gOn = () => feat('guard');
const G_IDS = {
  a: { name: 'aName', phone: 'aPhone', city: 'aCity', realCity: 'aCity', specialty: 'aSpecialty', contactPerson: 'aContact' },
  cf: { name: 'cfName', phone: 'cfPhone', city: 'cfCity', realCity: 'cfCity', specialty: 'cfSpecialty', contactPerson: 'cfContact', contractCrNumber: 'cfCr', contractVatNumber: 'cfVat', contractSignerName: 'cfSigner', iban: 'cfIban', commission: 'cfCommission' }
};
class GuardStop extends Error { constructor(html, text) { super(text); this.html = html; } }
function gMark(form, keys) {
  const box = $(form === 'a' ? 'actionModal' : 'cfModal'); if (box) box.querySelectorAll('.gerr').forEach(x => x.classList.remove('gerr'));
  keys.forEach(k => { const el = $(G_IDS[form][k]); if (el) el.classList.add('gerr'); });
}
function freshClient(c) { const id = c && (c._docId || c.id); return (id && (state.clients.get(id) || all.clients.get(id))) || c; }
const gItems = list => list.map(g => g.items.map(i => `<li>${esc(i.label)}${i.invalid ? ' — المكتوب غير صحيح' : ''}</li>`).join('')).join('');
function gBlockHtml(block, c, stage) {
  const fix = c && canEditClient(c) ? `<button type="button" class="btn primary sm" data-gfix="${esc(c._docId || c.id)}"><i class="fa-solid fa-pen-to-square"></i> استكمال بيانات العميل</button>` : '';
  return `<div class="gbox stop"><b><i class="fa-solid fa-ban"></i> لا يمكن نقل العميل إلى «${esc(stage)}» قبل استكمال هذه البيانات:</b><ul>${gItems(block)}</ul>${fix || (c ? '<div class="small">العميل تابع لموظف آخر؛ يرجى الرجوع إلى المشرف.</div>' : '<div class="small">أكملها في الخانات المحددة باللون الأحمر ثم اضغط «حفظ الإجراء».</div>')}</div>`;
}
// صندوق تنبيه داخل «تسجيل إجراء» يبيّن قبل الحفظ ما يلزم للمرحلة المختارة
function aNewData() { return { name: $('aName').value.trim(), phone: $('aPhone').value.trim(), city: $('aCity').value.trim(), specialty: $('aSpecialty').value.trim(), contactPerson: ($('aContact').value || '').trim() }; }
function updateGuardBox() {
  const b = $('aGuardBox'); if (!b) return;
  const hide = () => { b.innerHTML = ''; b.classList.add('hidden'); };
  if (!state.me || !gOn() || state.editTask || $('aCategory').value === LOST_CAT || isLost(state.actionClient && freshClient(state.actionClient))) return hide();
  const cat = $('aCategory').value, c = state.actionClient ? freshClient(state.actionClient) : null;
  const to = STAGES.indexOf(stageFor(cat, c ? c.stage : STAGES[0]));
  const g = stageGaps(c || aNewData(), STAGES, c ? jSI(c) : -1, to);
  const block = c ? g.block : g.block.filter(x => x.stage); // العميل الجديد: الخانات الأساسية تُفحص عند الحفظ
  const fix = c && canEditClient(c) ? `<button type="button" class="btn line sm" data-gfix="${esc(c._docId || c.id)}"><i class="fa-solid fa-pen-to-square"></i> استكمال بيانات العميل</button>` : '';
  if (block.length) { b.className = 'gbox warn'; b.innerHTML = `<b><i class="fa-solid fa-clipboard-list"></i> للانتقال إلى «${esc(STAGES[to])}» يلزم أولًا:</b><ul>${gItems(block)}</ul>${fix}`; return; }
  if (c && g.remind.length) { b.className = 'gbox info'; b.innerHTML = `<b><i class="fa-solid fa-circle-info"></i> تذكير: بيانات ناقصة لهذا العميل (لا تمنع الحفظ):</b><ul>${gItems(g.remind)}</ul>${fix}`; return; }
  hide();
}
// بحث عن السجل التجاري في كل العملاء (لمنع تكراره)
async function findByCr(cr) {
  const found = new Map(), add = s => s.forEach(d => { const x = d.data(); if (!x.deletedAt && !found.has(d.id)) found.set(d.id, { ...x, id: x.id || d.id, _docId: d.id }); });
  const ar = cr.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  add(await getDocs(query(col('clients'), where('cr10', '==', cr))));
  add(await getDocs(query(col('clients'), where('contractCrNumber', 'in', [cr, ar]))));
  [...state.clients.values(), ...all.clients.values()].forEach(x => { if (!x.deletedAt && x._docId && !found.has(x._docId) && digits(toEn(x.contractCrNumber)) === cr) found.set(x._docId, x); });
  return [...found.values()];
}
// فحص فوري للخانة عند الخروج منها
function wireLiveCheck(id, fn) {
  const el = $(id); if (!el || el._gl) return; el._gl = 1;
  let out = $(id + 'Chk'); if (!out) { out = document.createElement('div'); out.id = id + 'Chk'; out.className = 'small gchk'; el.insertAdjacentElement('afterend', out); }
  const run = () => { if (!gOn() || !el.value.trim()) { out.textContent = ''; return; } const r = fn(el.value); out.textContent = r.ok ? '' : '⛔ ' + r.msg; if (!r.ok) el.classList.add('gerr'); };
  el.addEventListener('blur', run); el.addEventListener('input', () => { clearTimeout(el._glt); el._glt = setTimeout(run, 900); });
}
document.addEventListener('input', e => { const t = e.target; if (t && t.classList && t.classList.contains('gerr')) t.classList.remove('gerr'); if (t && ['aContact', 'aSpecialty', 'aCity', 'aName', 'aPhone'].includes(t.id)) { clearTimeout(window._ggb); window._ggb = setTimeout(() => { try { updateGuardBox(); } catch (er) {} }, 400); } }, true);
document.addEventListener('click', e => {
  const f = e.target.closest('[data-gfix]'); if (!f) return;
  const c = findAnyClient(f.dataset.gfix) || freshClient(state.actionClient); if (c) openClientForm(c);
});
// العميل المختار في «تسجيل إجراء» أو تسجيله جديدًا بعد فحص التكرار
async function resolveActionClient(category, statusNote, now) {
  const me = state.me;
  let client = state.actionClient ? { ...state.actionClient } : null;
  let isNew = false;
  if (!client) {
    const name = $('aName').value.trim(), phone = $('aPhone').value.trim();
    if (!name || digits(phone).length < 8) throw new Error('يرجى إدخال اسم الجهة ورقم جوال صحيح، أو اختيار عميل من قائمتك');
    if (gOn()) { const pc = phoneCheck(phone); if (!pc.ok) { gMark('a', ['phone']); throw new Error(pc.msg); } }
    const existing = await withTimeout(findExistingClient(name, phone), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
    const k0 = keyFields(name, phone), byPhone = existing.filter(c => k0.phone9 && keyFields(c.name, c.phone).phone9 === k0.phone9), nameOnly = existing.filter(c => !byPhone.includes(c));
    if (!byPhone.length && nameOnly.length && !confirm(`يوجد في البرنامج عميل بنفس الاسم:\n${nameOnly.slice(0, 3).map(c => `«${c.name}» · ${c.phone || 'بلا جوال'} · باسم ${c.addedBy || 'موظف'}${isLost(c) ? ' · ملفه مقفول (غير مهتم)' : ''}`).join('\n')}\n\nهل هو عميل مختلف فعلًا وتريد تسجيله كعميل جديد؟`)) throw new Error('لم يُسجَّل العميل. اختره من قائمتك أو راجع الاسم.');
    const shut = byPhone.find(isLost); if (shut) throw new Error(lostStopText(shut));
    const mine = byPhone.find(c => owns('clients', c));
    const other = byPhone.find(c => !owns('clients', c));
    if (mine) client = { ...mine };
    else if (other) throw new Error(`هذا العميل مسجّل مسبقًا باسم ${other.addedBy || 'موظف آخر'}، ولا يمكن تسجيله أو إضافة إجراء عليه.`);
    else {
      isNew = true;
      const city = $('aCity').value.trim();
      if (!city) throw new Error('اختر المدينة من القائمة أو اكتب اسمها');
      client = { id: canonicalClientId(name, phone, city), ...keyFields(name, phone), name, phone, contactPerson: ($('aContact').value || '').trim(), city, entityType: $('aEntity').value, specialty: $('aSpecialty').value.trim(), stage: stageFor(category, STAGES[0]), statusNote, statusUpdatedAt: statusNote ? now : null, statusUpdatedBy: statusNote ? me.name : '', addedBy: me.name, addedById: me.id, createdAt: now, registeredAt: now, docs: {} };
    }
  }
  return { client, isNew };
}
async function saveAction() {
  if (state.editTask) return saveEditedTask();
  const btn = $('aSave'), msg = $('aMsg');
  const me = state.me, now = Date.now(), today = cairoDate();
  const category = $('aCategory').value, notes = $('aNotes').value.trim(), statusNote = $('aStatusNote').value.trim();
  const nextDate = $('aNextDate').value, nextTime = $('aNextTime').value;
  msg.className = 'msg err';
  if (state.actionClient && isLost(freshClient(state.actionClient)) && !(state.lostTaskId && freshClient(state.actionClient).closeTaskId === state.lostTaskId)) { msg.textContent = lostStopText(freshClient(state.actionClient)); return; }
  if (category === LOST_CAT) return saveLost();
  if (nextTime && !nextDate) { msg.textContent = 'يرجى تحديد تاريخ المتابعة أولًا'; return; }
  if (nextDate && nextDate < today) { msg.textContent = 'لا يمكن أن يكون تاريخ المتابعة قبل اليوم'; return; }
  if (feat('reviewer')) {
    const lack = (category === 'مكالمة هاتفية' && !notes && !statusNote) ? 'لم تكتب ملخص المكالمة' : (REV_NOTE_STAGES.includes(category) && (!notes && !statusNote || !nextDate)) ? `ينقص: ${[!notes && !statusNote ? 'الملاحظة' : '', !nextDate ? 'موعد المتابعة' : ''].filter(Boolean).join(' و')}` : '';
    if (lack && !confirm(`${lack}.\nالمطلوب: ${REV_GUIDE[category]}\n\nاضغط «إلغاء» لتستكملها، أو «موافق» للحفظ كما هو.`)) return;
  }
  btn.disabled = true; btn.textContent = 'جارٍ الحفظ…'; msg.textContent = '';
  try {
    let { client, isNew } = await resolveActionClient(category, statusNote, now);
    // منع النقل إلى مرحلة جديدة قبل استكمال بياناتها
    let gRemind = [];
    if (gOn()) {
      const cur = isNew ? client : freshClient(client);
      const to = STAGES.indexOf(isNew ? client.stage : stageFor(category, cur.stage));
      const g = stageGaps(cur, STAGES, isNew ? -1 : jSI(cur), to);
      if (g.block.length) { gMark('a', g.block.flatMap(x => x.items.map(i => i.key))); throw new GuardStop(gBlockHtml(g.block, isNew ? null : cur, STAGES[to]), 'بيانات العميل ناقصة'); }
      gRemind = gapLabels(g.remind);
    }
    const taskId = 'task_' + now, lossR = feat('lost') ? '' : ($('aLoss').value || '').trim().slice(0, 80);
    const task = { id: taskId, clientId: client.id, time: cairoTime(), date: today, shift: me.shift || '', agent: me.name, agentId: me.id, customer: client.name, phone: client.phone || '', entityType: client.entityType || '', specialty: client.specialty || '', city: client.city || '', category, channel: $('aChannel').value, priority: $('aPriority').value, status: $('aStatus').value, notes, clientStatusNote: statusNote, nextFollowUpDate: nextDate, nextFollowUpTime: nextTime, ...(lossR ? { lossReason: lossR } : {}), createdAt: now, updatedAt: now, source: 'v2' };
    // الإجراء الأول — ده الأهم
    await withTimeout(setDoc(doc(col('tasks'), taskId), task), 12000, 'تأخر الحفظ ولم يُحفظ الإجراء، يرجى التأكد من الاتصال بالإنترنت والمحاولة مرة أخرى.');
    state.tasks.set(taskId, { ...task, _docId: taskId });
    // تحديث مرحلة العميل
    const newStage = stageFor(category, client.stage);
    const history = Array.isArray(client.stageHistory) ? client.stageHistory.slice() : [];
    if (!history.some(h => normStage(typeof h === 'string' ? h : h?.stage) === newStage)) history.push({ stage: newStage, at: new Date(now).toISOString(), taskId });
    // التنبيه التلقائي: الملاحظة تقول إن العميل غير مهتم والملف ما زال مفتوحًا
    const hint = lostHintPatch({ ...client, stage: newStage, stageHistory: history }, task);
    const clientUpdate = isNew ? { ...client, ...(lossR ? { lossReason: lossR, lossAt: now } : {}), ...hint, stage: newStage, stageHistory: history, stageUpdatedAt: new Date(now).toISOString(), updatedAt: now }
      : { id: client.id, ...(lossR ? { lossReason: lossR, lossAt: now } : {}), ...hint, stage: newStage, stageHistory: history, stageUpdatedAt: new Date(now).toISOString(), updatedAt: now, ...(statusNote && statusNote !== String(client.statusNote || '').trim() ? { statusNote, statusUpdatedAt: now, statusUpdatedBy: me.name } : {}) };
    const clientDocId = client._docId || client.id;
    let clientOk = true;
    try { await withTimeout(setDoc(doc(col('clients'), clientDocId), clientUpdate, { merge: true }), 12000, 'timeout'); state.clients.set(clientDocId, { ...client, ...clientUpdate, _docId: clientDocId }); } catch (e) { clientOk = false; }
    if (clientOk) { syncAllCopy(clientDocId, state.clients.get(clientDocId)); fdEnsureFromClient({ ...client, ...clientUpdate }, newStage); }
    if ($('aAlsoWa').checked && category === 'مكالمة هاتفية') {
      const wid = `task_${now + 1}_wa_${Math.random().toString(36).slice(2, 7)}`;
      const wa = { ...task, id: wid, createdAt: now + 1, updatedAt: now + 1, category: 'إرسال واتساب', channel: 'واتساب', status: 'مكتمل', notes: `واتساب إضافي بعد المكالمة — ${notes}`, clientStatusNote: '', affectsFunnel: false, affectsFollowUp: false, relatedTaskId: taskId, nextFollowUpDate: '', nextFollowUpTime: '' };
      try { await withTimeout(setDoc(doc(col('tasks'), wid), wa), 12000, 'timeout'); state.tasks.set(wid, { ...wa, _docId: wid }); } catch (e) { toast('تم حفظ المكالمة، لكن لم يُحفظ إجراء الواتساب الإضافي، يرجى تسجيله مرة أخرى', 'err'); }
    }
    $('actionModal').classList.add('hidden');
    toast((clientOk ? '✓ تم حفظ الإجراء' : '✓ تم حفظ الإجراء، ولم تُحدَّث مرحلة العميل وستُحدَّث مع الإجراء التالي') + (gRemind.length ? `. تذكير: ينقص من بيانات العميل ${gRemind.join('، ')}` : '') + (hint.lostHint ? '. الملاحظة تفيد بأن العميل غير مهتم: أقفل ملفه من صفحة «مهام اليوم»' : ''), 'ok');
    render(); try { renderLost(); } catch (e) {}
    if (clientOk && category === 'مكالمة لم يتم الرد عليها') await lostAutoClose(state.clients.get(clientDocId));
  } catch (e) {
    if (e.html) msg.innerHTML = e.html; else msg.textContent = e.message || 'تعذّر الحفظ، والبيانات ما زالت في النموذج، يرجى المحاولة مرة أخرى';
  } finally { btn.disabled = false; btn.textContent = 'حفظ الإجراء'; }
}


// ---------------- الحضور والانصراف (نفس شكل سجلات النسخة الحالية) ----------------
const ATT_LABEL = { working: 'على رأس العمل', break: 'في استراحة', checked_out: 'تم الانصراف', not_started: 'لم يبدأ الدوام' };
let attRecord = null;
const attId = date => `attendance_${String(state.me.id || '').replace(/[^a-zA-Z0-9_-]/g, '_')}_${date}`;
async function loadAttendance() {
  try { const snap = await getDoc(doc(col('attendance'), attId(cairoDate()))); attRecord = snap.exists() ? snap.data() : null; } catch (e) { attRecord = attRecord || null; }
  renderAttendance();
}
const ATT_STD = 6 * 3600 * 1000;
function attMetrics(r, now = Date.now()) {
  if (!r) return { work: 0, brk: 0 };
  let sessions = Array.isArray(r.sessions) ? r.sessions : []; if (!sessions.length && r.checkInAt) sessions = [{ checkInAt: r.checkInAt, checkOutAt: r.checkOutAt || null }];
  // الدوام الرسمي 6 ساعات؛ ما زاد عليه يُحتسب ساعات إضافية. الجلسة المفتوحة (نسيان الانصراف) تُقفل حسابيًا بعد 12 ساعة
  const limit = 12 * 3600 * 1000;
  const s = sessions.reduce((t, x) => { const st = Number(x?.checkInAt || 0); const le = Number(x?.checkOutAt || (r.status === 'checked_out' ? r.checkOutAt : now)); const en = x?.checkOutAt ? le : Math.min(le, st + limit); return t + (st && en >= st ? en - st : 0); }, 0);
  const b = (r.breaks || []).reduce((t, x) => { const st = Number(x?.startAt || 0); const en = Number(x?.endAt || (r.status === 'break' ? now : st)); return t + (st && en >= st ? en - st : 0); }, 0);
  const work = Math.max(0, s - b);
  return { work, brk: Math.min(limit, b), extra: Math.max(0, work - ATT_STD) };
}
const dur = ms => { const m = Math.floor(ms / 60000), h = Math.floor(m / 60); return h ? `${h} س ${m % 60} د` : `${m % 60} د`; };
function renderAttendance() {
  const st = attRecord?.status || 'not_started';
  const btn = $('attBtn'); btn.className = 'btn att sm ' + st; btn.textContent = st === 'not_started' ? 'تسجيل الحضور' : ATT_LABEL[st];
  const m = attMetrics(attRecord);
  $('attInfo').innerHTML = `الحالة: <b>${ATT_LABEL[st]}</b> · ساعات العمل: <b>${dur(m.work)}</b>${m.extra ? ` <span class="amber">(إضافي ${dur(m.extra)})</span>` : ''} · الاستراحة: <b>${dur(m.brk)}</b>${attRecord?.checkInAt ? ` · الحضور: ${esc(cairoTime(new Date(attRecord.checkInAt)))}` : ''}`;
  $('attIn').disabled = st === 'working' || st === 'break';
  $('attBreak').disabled = st !== 'working';
  $('attBack').disabled = st !== 'break';
  $('attOut').disabled = !(st === 'working' || st === 'break');
}
async function attAction(kind) {
  const msg = $('attMsg'); msg.className = 'msg err'; msg.textContent = '';
  const buttons = ['attIn', 'attBreak', 'attBack', 'attOut'].map($); buttons.forEach(b => { b.disabled = true; });
  try {
    const today = cairoDate(), now = Date.now(), me = state.me;
    const ref = doc(col('attendance'), attId(today));
    const snap = await withTimeout(getDoc(ref), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
    let r = snap.exists() ? snap.data() : null;
    if (kind === 'in') {
      if (r && (r.status === 'working' || r.status === 'break')) throw new Error('تم تسجيل الحضور مسبقًا');
      r = r || { id: attId(today), employeeId: me.id, employeeName: me.name, department: me.department || '', shift: me.shift || 'غير محدد', date: today, sessions: [], breaks: [], createdAt: now };
      r.sessions = Array.isArray(r.sessions) ? r.sessions : []; r.breaks = Array.isArray(r.breaks) ? r.breaks : [];
      r.sessions.push({ checkInAt: now, checkOutAt: null }); r.checkInAt = r.checkInAt || now; r.checkOutAt = null; r.status = 'working';
    } else if (kind === 'break') {
      if (!r || r.status !== 'working') throw new Error('يرجى تسجيل الحضور أولًا');
      r.breaks = Array.isArray(r.breaks) ? r.breaks : []; r.breaks.push({ startAt: now, endAt: null }); r.status = 'break';
    } else if (kind === 'back') {
      if (!r || r.status !== 'break') throw new Error('لا توجد استراحة مفتوحة');
      const ob = [...(r.breaks || [])].reverse().find(x => x && !x.endAt); if (ob) ob.endAt = now; r.status = 'working';
    } else if (kind === 'out') {
      if (!r || !['working', 'break'].includes(r.status)) throw new Error('لا يوجد دوام مفتوح');
      const ob = [...(r.breaks || [])].reverse().find(x => x && !x.endAt); if (ob) ob.endAt = now;
      const os = [...(r.sessions || [])].reverse().find(x => x && !x.checkOutAt); if (os) os.checkOutAt = now;
      r.checkOutAt = now; r.status = 'checked_out';
    }
    r.lastActivityAt = now; r.updatedAt = now; r.employeeName = me.name; r.shift = me.shift || r.shift || 'غير محدد';
    await withTimeout(setDoc(ref, JSON.parse(JSON.stringify(r)), { merge: true }), 12000, 'تأخر الحفظ ولم يُسجَّل، يرجى المحاولة مرة أخرى');
    attRecord = r; msg.className = 'msg ok'; msg.textContent = '✓ تم التسجيل';
    toast({ in: '✓ تم تسجيل الحضور', break: '✓ بداية الاستراحة', back: '✓ تم إنهاء الاستراحة', out: '✓ تم تسجيل الانصراف' }[kind], 'ok');
  } catch (e) { msg.textContent = e.message; }
  finally { renderAttendance(); }
}
setInterval(() => { if (state.me && attRecord) renderAttendance(); }, 60000);


// ---------------- لوحة الفريق (مدير / مشرف) ----------------
const accessOf = e => e?.accessLevel === 'manager' ? 'manager' : ((e?.accessLevel === 'supervisor' || e?.isSupervisor === true) ? 'supervisor' : 'employee');
let teamUnsubs = [];
function teamEmployees() {
  const me = state.me, lvl = accessOf(me);
  const dept = $('teamDept').value;
  return state.employees.filter(e => accessOf(e) !== 'manager' && (lvl === 'manager' ? (!dept || e.department === dept) : inMyDepts(e, me)));
}
function startTeam() {
  teamUnsubs.forEach(u => u()); teamUnsubs = [];
  const d = $('teamDate').value || cairoDate();
  const data = { tasks: new Map(), att: new Map() };
  const draw = () => renderTeam(data, d);
  teamUnsubs.push(onSnapshot(query(col('tasks'), where('date', '==', d)), snap => { data.tasks.clear(); snap.forEach(x => { const t = x.data(); if (!t.deletedAt) data.tasks.set(x.id, t); }); draw(); }, err => { $('teamNote').textContent = 'تعذّر التحميل: ' + err.message; }));
  teamUnsubs.push(onSnapshot(query(col('attendance'), where('date', '==', d)), snap => { data.att.clear(); snap.forEach(x => data.att.set(x.id, x.data())); draw(); }, () => {}));
}
function dailyCallTarget(e) {
  const m = cairoDate().slice(0, 7), from = m + '-01', last = addDays(addDays(from, 32).slice(0, 8) + '01', -1);
  const wd = workDays(from, last) || 25;
  return Math.round((+KP.targets.calls || 600) / wd * (accessOf(e) === 'supervisor' ? 0.5 : 1));
}
function renderTeam(data, d) {
  const live = supFeat('live');
  if (live && !KP._tLoaded) { KP._tLoaded = true; loadKpiSettings(cairoDate().slice(0, 7)).then(() => renderTeam(data, d)); }
  const emps = teamEmployees();
  const tasks = [...data.tasks.values()].filter(t => t.taskType !== 'internal' && t.category !== 'مهمة داخلية');
  const mine = e => tasks.filter(t => (t.agentId && t.agentId === e.id) || normName(t.agent) === normName(e.name));
  const attOf = e => [...data.att.values()].find(r => r.employeeId === e.id || normName(r.employeeName) === normName(e.name));
  const rows = emps.map(e => {
    const ts = mine(e), a = attOf(e), st = a?.status || 'not_started', m = attMetrics(a);
    const c = cat => ts.filter(t => t.category === cat).length;
    return { e, ts, st, m, calls: c('مكالمة هاتفية'), na: c('مكالمة لم يتم الرد عليها'), wa: c('إرسال واتساب'), interested: c('عميل مهتم') + c('مهتم'), meet: c('عقد اجتماع'), contract: c('إرسال العقد') + c('توقيع العقد') };
  }).sort((x, y) => y.ts.length - x.ts.length);
  const tot = k => rows.reduce((s, r) => s + (typeof r[k] === 'number' ? r[k] : r[k].length), 0);
  $('teamNote').textContent = `تاريخ ${d} — ${rows.length} موظف — ${tot('ts')} إجراء`;
  const liveCell = r => { if (!live || deptKey(r.e) !== 'خدمات العملاء') return '<td>—</td>'; const n = r.calls + (KP.callsBasis === 'answered' ? 0 : r.na), tg = dailyCallTarget(r.e), p = tg ? n / tg : 0, c = p >= 1 ? '#16a34a' : p >= 0.5 ? '#d97706' : '#dc2626'; return `<td><b style="color:${c}">${n} / ${tg}</b><div style="height:5px;background:#eee;border-radius:3px;margin-top:3px"><div style="height:5px;width:${Math.min(100, Math.round(p * 100))}%;background:${c};border-radius:3px"></div></div></td>`; };
  $('teamTable').innerHTML = `<tr><th>الموظف</th><th>الحضور</th><th>ساعات العمل</th>${live ? '<th>المكالمات / الهدف اليومي</th>' : ''}<th>الإجراءات</th><th>تم الرد</th><th>لم يتم الرد</th><th>واتساب</th><th>مهتمون</th><th>اجتماعات</th><th>عقود</th></tr>` +
    rows.map(r => `<tr data-emp="${esc(r.e.id)}" style="cursor:pointer"><td><b>${esc(r.e.name)}</b><div class="small muted">${esc(r.e.department || '')} · ${esc(r.e.shift || '')}</div></td><td><span class="st ${r.st}">${ATT_LABEL[r.st]}</span></td><td>${dur(r.m.work)}${r.m.extra ? ` <span class="amber small">+${dur(r.m.extra)}</span>` : ''}</td>${live ? liveCell(r) : ''}<td><b>${r.ts.length}</b></td><td>${r.calls}</td><td>${r.na}</td><td>${r.wa}</td><td>${r.interested}</td><td>${r.meet}</td><td>${r.contract}</td></tr>`).join('') +
    `<tr><th>الإجمالي</th><th></th><th></th>${live ? '<th></th>' : ''}<th>${tot('ts')}</th><th>${tot('calls')}</th><th>${tot('na')}</th><th>${tot('wa')}</th><th>${tot('interested')}</th><th>${tot('meet')}</th><th>${tot('contract')}</th></tr>`;
}


// ---------------- شاشات المدير: كل العملاء وسجل الإجراءات ----------------
const all = { clients: new Map(), loaded: false, dayTasks: new Map(), dayUnsub: null };
async function loadAllClients() {
  if (all.loaded) return renderAllClients();
  $('allCount').textContent = 'جارٍ التحميل…';
  try { (await getDocsFromCache(col('clients'))).forEach(d => putDoc(all.clients, d)); } catch (e) {}
  renderAllClients();
  try { (await getDocs(col('clients'))).forEach(d => putDoc(all.clients, d)); all.loaded = true; } catch (e) { $('allCount').textContent = 'تعذّر التحميل: ' + e.message; }
  renderAllClients();
}
function renderAllClients() {
  const q = plain($('allSearch').value), qd = digits($('allSearch').value);
  let list = [...all.clients.values()].filter(c => !c.deletedAt);
  const nl = list.filter(isLost).length, sg = $('allSeg'), sl = nl && LOST.allSel; // تبويب «غير مهتم» يظهر عند وجود ملفات مقفولة فقط
  if (sg) { sg.classList.toggle('hidden', !nl); sg.innerHTML = `<button data-alls="" class="${sl ? '' : 'on'}">الكل (${list.length})</button><button data-alls="1" class="${sl ? 'on' : ''}"><i class="fa-solid fa-lock"></i> غير مهتم (${nl})</button>`; }
  if (sl) list = list.filter(isLost);
  if (q) list = list.filter(c => plain(c.name).includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd)));
  list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  $('allCount').textContent = `${list.length} عميل`;
  $('allList').innerHTML = list.slice(0, 200).map(c => `<div class="item" data-allclient="${esc(c._docId)}"><div class="t">${esc(c.name)} <span class="tag">${esc(normStage(c.stage))}</span>${isLost(c) ? clientFlags(c) : ''}</div><div class="s">${esc(c.phone || '')} · ${esc(c.city || '')} · المسؤول: <b>${esc(c.addedBy || '—')}</b></div>${isLost(c) ? `<div class="s lostline">${lostLine(c)}</div>` : c.statusNote ? `<div class="s">${esc(c.statusNote)}</div>` : ''}</div>`).join('') || '<div class="empty">لا توجد نتائج</div>';
}
async function openAnyClient(c) {
  if (!c) return;
  const ids = [...new Set([c.id, c._docId].filter(Boolean))];
  const found = new Map();
  for (const id of ids) { try { (await getDocs(query(col('tasks'), where('clientId', '==', id)))).forEach(d => putDoc(found, d)); } catch (e) {} }
  const ts = [...found.values()].filter(t => !t.deletedAt).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const ph = digits(c.phone); const wa = ph ? `https://wa.me/${ph.startsWith('0') ? '966' + ph.slice(1) : ph}` : '';
  $('clientBody').innerHTML = `<h2>${esc(c.name)}</h2><div class="muted">${esc(c.entityType || '')} · ${esc(c.specialty || '')} · ${esc(c.city || '')} · المسؤول: <b>${esc(c.addedBy || '—')}</b></div>${lostBannerHtml(c)}
    <p><span class="tag">${esc(normStage(c.stage))}</span> ${c.statusNote ? esc(c.statusNote) : ''}</p>
    <p>${c.phone ? `<a href="tel:${esc(c.phone)}" class="btn line sm">${esc(c.phone)}</a>` : ''} ${wa ? `<a href="${esc(wa)}" target="_blank" class="btn line sm">واتساب</a>` : ''} ${canLose(c) ? '<button class="btn line sm" id="clientLost"><i class="fa-solid fa-user-xmark"></i> عميل غير مهتم</button>' : ''} ${isMgr() ? `<button class="btn line sm" id="anyEdit"><i class="fa-solid fa-pen-to-square"></i> البيانات الكاملة والمرفقات</button> ${feat('meetings') && !isLost(c) ? '<button class="btn line sm" id="anyMeeting"><i class="fa-solid fa-video"></i> حجز اجتماع</button>' : ''} ${feat('contract') && !isLost(c) ? '<button class="btn line sm" id="anyContract"><i class="fa-solid fa-file-signature"></i> إنشاء عقد الانضمام</button>' : ''} <button class="btn danger sm" id="anyDel"><i class="fa-solid fa-trash"></i> حذف</button>` : ''}</p>
    ${c.accountNumber || c.iban || c.commission || c.contractCrNumber ? `<div class="pkg">${c.contactPerson ? `<div><b>المسؤول</b>${esc(c.contactPerson)}</div>` : ''}${c.iban ? `<div><b>الآيبان</b>${esc(c.iban)}</div>` : ''}${c.commission ? `<div><b>العمولة</b>${esc(c.commission)}</div>` : ''}${c.contractCrNumber ? `<div><b>السجل التجاري</b>${esc(c.contractCrNumber)}</div>` : ''}${c.contractVatNumber ? `<div><b>الرقم الضريبي</b>${esc(c.contractVatNumber)}</div>` : ''}</div>` : ''}
    ${Object.entries(c.docs || {}).filter(([, d]) => d?.url).length ? `<div class="pact">${Object.entries(c.docs || {}).filter(([, d]) => d?.url).map(([k, d]) => `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(d.url)}"><i class="fa-solid fa-paperclip"></i> ${esc((DOC_KEYS.find(x => x[0] === k) || [k, k])[1])}</a>`).join('')}</div>` : ''}
    <div id="clientReadyBox"></div><div id="clientCtBox"></div><div id="clientMeetBox"></div><div id="clientFinanceBox"></div><div id="clientBvBox"></div>
    <h3>سجل الإجراءات (${ts.length})</h3><div class="list timeline">${ts.map(t => `<div class="item"><div class="t">${esc(t.category)} <span class="tag">${esc(t.date || '')} ${esc(t.time || '')}</span></div>${tNote(t) ? `<div class="s">${esc(tNote(t))}</div>` : ''}${t.nextFollowUpDate ? `<div class="s">المتابعة: ${esc(t.nextFollowUpDate)} ${esc(t.nextFollowUpTime || '')}</div>` : ''}<div class="s">${esc(t.agent || '')}</div></div>`).join('') || '<div class="empty">لا توجد إجراءات</div>'}</div>${lostLogHtml(c)}`;
  $('clientModal').classList.remove('hidden');
  wireLostCard(c);
  if ($('anyEdit')) { $('anyEdit').onclick = () => openClientForm(c); $('anyDel').onclick = () => deleteClient(c); }
  if ($('anyContract')) $('anyContract').onclick = () => openContractFor(c);
  if ($('anyMeeting')) $('anyMeeting').onclick = () => openMeetingFor(c);
  ctClientBox(c); meetClientBox(c); finClientBox(c); bvClientBox(c);
}
function startAllLog() {
  if (all.dayUnsub) all.dayUnsub();
  const d = $('allLogDate').value || cairoDate();
  $('allLogNote').textContent = 'جارٍ التحميل…';
  all.dayUnsub = onSnapshot(query(col('tasks'), where('date', '==', d)), snap => { all.dayTasks.clear(); snap.forEach(x => putDoc(all.dayTasks, x)); renderAllLog(); }, e => { $('allLogNote').textContent = 'تعذّر التحميل: ' + e.message; });
}
function renderAllLog() {
  const empId = $('allLogEmp').value; const e = state.employees.find(x => x.id === empId);
  let list = [...all.dayTasks.values()].filter(t => !t.deletedAt && t.taskType !== 'internal' && t.category !== 'مهمة داخلية');
  if (e) list = list.filter(t => (t.agentId && t.agentId === e.id) || normName(t.agent) === normName(e.name));
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  $('allLogNote').textContent = `${list.length} إجراء`;
  $('allLogList').innerHTML = list.map(t => `<div class="item" data-logtask="${esc(t._docId)}"><div class="t">${esc(t.customer || '')} <span class="tag">${esc(t.category || '')}</span></div><div class="s">${esc(t.agent || '')} · ${esc(t.time || '')} · ${esc(t.phone || '')}</div>${tNote(t) ? `<div class="s">${esc(tNote(t))}</div>` : ''}${t.nextFollowUpDate ? `<div class="s">المتابعة: ${esc(t.nextFollowUpDate)} ${esc(t.nextFollowUpTime || '')}</div>` : ''}</div>`).join('') || '<div class="empty">لا توجد إجراءات</div>';
}
function showEmployeeDay(empId) {
  if (accessOf(state.me) === 'employee') { $('logDate').value = D.last?.to || cairoDate(); setTab('log'); return; }
  $('allLogDate').value = (state.tab === 'dash' && D.last ? D.last.to : $('teamDate').value) || cairoDate();
  $('allLogEmp').value = empId;
  setTab('alllog');
}


// ---------------- لوحة التحكم (مدير / مشرف) ----------------
const D = { range: 'today', cache: new Map(), data: null, busy: 0 };
const addDays = (ds, n) => { const d = new Date(ds + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d); return out; };
const fmt = n => Number(n || 0).toLocaleString('en-US');
const hrsTxt = ms => { const h = Math.floor(ms / 36e5), m = Math.round((ms % 36e5) / 6e4); return h ? (m ? `${h} س ${m} د` : `${h} ساعة`) : `${m} د`; };
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
function dashPeriod() {
  const t = cairoDate();
  switch (D.range) {
    case 'yest': return [addDays(t, -1), addDays(t, -1)];
    case '7': return [addDays(t, -6), t];
    case 'month': return [t.slice(0, 8) + '01', t];
    case 'last': { const f = addDays(t.slice(0, 8) + '01', -1); return [f.slice(0, 8) + '01', f]; }
    case 'custom': { let f = $('dashFrom').value || t, to = $('dashTo').value || f; if (f > to) [f, to] = [to, f]; return [f, to]; }
    default: return [t, t];
  }
}
const ccat = t => LEGACY[t.category] || t.category;
const CAT = { call: 'مكالمة هاتفية', na: 'مكالمة لم يتم الرد عليها', wa: 'إرسال واتساب', meet: 'عقد اجتماع', meetSet: 'الاتفاق على الاجتماع', sent: 'إرسال العقد', signed: 'توقيع العقد', interested: 'عميل مهتم' };
function dashEmployees(dept = $('dashDept').value) {
  const lvl = accessOf(state.me);
  if (lvl === 'employee') return [state.me];
  return state.employees.filter(e => accessOf(e) !== 'manager' && (lvl === 'manager' ? (!dept || e.department === dept) : inMyDepts(e, state.me)));
}
async function loadPack(from, to) {
  const key = from + '_' + to;
  let pack = D.cache.get(key);
  const live = to >= cairoDate();
  if (pack && accessOf(state.me) !== 'employee' && !(live && Date.now() - pack.at > 120000)) return pack;
  pack = { at: Date.now(), tasks: [], att: [], clients: [] };
  if (accessOf(state.me) === 'employee') {
    pack.tasks = liveTasks().filter(t => t.date >= from && t.date <= to);
    pack.clients = liveClients().filter(c => c.createdAt && cairoDate(new Date(c.createdAt)) >= from && cairoDate(new Date(c.createdAt)) <= to);
    const at = await getDocs(query(col('attendance'), where('employeeId', '==', state.me.id))).catch(() => null);
    at?.forEach(d => { const r = d.data(); if (r.date >= from && r.date <= to) pack.att.push(r); });
  } else {
    const [ts, at, cs] = await Promise.all([
      getDocs(query(col('tasks'), where('date', '>=', from), where('date', '<=', to))),
      getDocs(query(col('attendance'), where('date', '>=', from), where('date', '<=', to))).catch(() => null),
      getDocs(query(col('clients'), where('createdAt', '>=', new Date(from + 'T00:00:00+02:00').getTime()), where('createdAt', '<=', new Date(to + 'T23:59:59+02:00').getTime()))).catch(() => null)
    ]);
    ts.forEach(d => { const t = d.data(); if (!t.deletedAt && t.taskType !== 'internal' && t.category !== 'مهمة داخلية') pack.tasks.push(t); });
    at?.forEach(d => pack.att.push(d.data()));
    cs?.forEach(d => { const c = d.data(); if (!c.deletedAt) pack.clients.push(c); });
  }
  D.cache.set(key, pack);
  return pack;
}
async function loadDash() {
  const [from, to] = dashPeriod();
  const n = daysBetween(from, to).length, pTo = addDays(from, -1), pFrom = addDays(from, -n);
  const myRun = ++D.busy;
  $('dashNote').textContent = 'جارٍ تحميل البيانات…';
  try {
    const [pack, prev] = await Promise.all([loadPack(from, to), loadPack(pFrom, pTo).catch(() => null)]);
    if (myRun !== D.busy) return;
    D.data = { from, to, ...pack };
    D.prev = prev ? { from: pFrom, to: pTo, ...prev } : null;
    renderDash();
  } catch (e) { $('dashNote').textContent = 'تعذّر تحميل البيانات: ' + e.message; }
}
function empMatcher() {
  const byId = new Map(), byName = new Map();
  for (const e of state.employees) { byId.set(e.id, e); byName.set(normName(e.name), e); }
  return (id, name) => (id && byId.get(id)) || byName.get(normName(name)) || null;
}
function computeDash(data = D.data, dept = $('dashDept').value, empSel = $('dashEmp').value) {
  const { from, to, tasks, att, clients } = data;
  const emps = dashEmployees(dept), allowed = new Set(emps.map(e => e.id));
  const match = empMatcher();
  const keep = e => e && allowed.has(e.id) && (!empSel || e.id === empSel);
  const T = tasks.filter(t => keep(match(t.agentId, t.agent)));
  const A = att.filter(r => keep(match(r.employeeId, r.employeeName)));
  const C = clients.filter(c => keep(match(c.addedById, c.addedBy)));
  const count = (arr, cat) => arr.filter(t => ccat(t) === cat).length;
  const uniq = (arr, cat) => new Set(arr.filter(t => ccat(t) === cat).map(t => (t.clientId || plain(t.customer)) + '|' + t.date)).size;
  const uniqC = (arr, cat) => new Set(arr.filter(t => ccat(t) === cat).map(t => t.clientId || plain(t.customer))).size;
  const days = daysBetween(from, to);
  const rows = emps.filter(e => !empSel || e.id === empSel).map(e => {
    const ts = T.filter(t => match(t.agentId, t.agent)?.id === e.id);
    const as = A.filter(r => match(r.employeeId, r.employeeName)?.id === e.id);
    const work = as.reduce((s, r) => s + attMetrics(r).work, 0);
    const calls = count(ts, CAT.call), na = count(ts, CAT.na);
    return { e, n: ts.length, calls, na, rate: pct(calls, calls + na), wa: count(ts, CAT.wa), interested: uniqC(ts, CAT.interested), meet: uniq(ts, CAT.meet), meetSet: uniq(ts, CAT.meetSet), sent: uniq(ts, CAT.sent), signed: uniq(ts, CAT.signed), newC: C.filter(c => match(c.addedById, c.addedBy)?.id === e.id).length, daysP: as.filter(r => r.checkInAt).length, work, clientsTouched: new Set(ts.map(t => t.clientId || plain(t.customer))).size };
  }).sort((x, y) => y.n - x.n || y.signed - x.signed);
  const byDay = days.map(d => { const ts = T.filter(t => t.date === d); return { d, n: ts.length, calls: count(ts, CAT.call), na: count(ts, CAT.na), wa: count(ts, CAT.wa) }; });
  const funnel = STAGES.map(s => ({ s, n: T.filter(t => normStage(t.category) === s && (LEGACY[t.category] || t.category) === s).length })).concat({ s: LOST_CAT, n: T.filter(t => t.category === LOST_CAT).length }).filter(x => x.n);
  const cityMap = new Map(); T.forEach(t => { const c = t.city || 'غير محدد'; cityMap.set(c, (cityMap.get(c) || 0) + 1); });
  const cities = [...cityMap].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const calls = count(T, CAT.call), na = count(T, CAT.na);
  const activeEmps = rows.filter(r => r.n).length;
  return { from, to, days, T, A, C, match, rows, byDay, funnel, cities, k: { n: T.length, calls, na, rate: pct(calls, calls + na), wa: count(T, CAT.wa), interested: uniqC(T, CAT.interested), meet: uniq(T, CAT.meet), meetSet: uniq(T, CAT.meetSet), sent: uniq(T, CAT.sent), signed: uniq(T, CAT.signed), newC: C.length, touched: new Set(T.map(t => t.clientId || plain(t.customer))).size, avg: activeEmps ? Math.round(T.length / activeEmps / Math.max(1, days.length) * 10) / 10 : 0, activeEmps } };
}
function trendSvg(byDay) {
  const W = 640, H = 220, pl = 34, pb = 26, pt = 10, n = byDay.length;
  const max = Math.max(5, ...byDay.map(x => x.n));
  const step = Math.ceil(max / 4); const top = step * 4;
  const bw = (W - pl - 8) / n, y = v => pt + (H - pt - pb) * (1 - v / top);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = step * i; g += `<line x1="${pl}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" stroke="#eee9f5"/><text x="${pl - 6}" y="${y(v) + 4}" font-size="10" fill="#8a85a0" text-anchor="end">${v}</text>`; }
  const lblEvery = Math.ceil(n / 10);
  byDay.forEach((x, i) => {
    const x0 = pl + i * bw + bw * 0.15, w = Math.max(2, bw * 0.7);
    const seg = [[x.calls, '#16a34a'], [x.na, '#f59e0b'], [x.wa, '#2563eb'], [x.n - x.calls - x.na - x.wa, '#7c5cc4']];
    let acc = 0;
    seg.forEach(([v, c]) => { if (v > 0) { g += `<rect x="${x0}" y="${y(acc + v)}" width="${w}" height="${y(acc) - y(acc + v)}" fill="${c}" rx="1.5"><title>${x.d}: ${v}</title></rect>`; acc += v; } });
    if (n <= 14 && x.n) g += `<text x="${x0 + w / 2}" y="${y(x.n) - 4}" font-size="10" text-anchor="middle" fill="#4b4863" font-weight="700">${x.n}</text>`;
    if (i % lblEvery === 0) g += `<text x="${x0 + w / 2}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#8a85a0">${x.d.slice(8)}/${x.d.slice(5, 7)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" direction="ltr">${g}</svg><div class="legend"><span style="--c:#16a34a">مكالمات رد</span><span style="--c:#f59e0b">لم يرد</span><span style="--c:#2563eb">واتساب</span><span style="--c:#7c5cc4">باقي الإجراءات</span></div>`;
}
const barsHtml = (items, color = 'var(--p2)') => { const max = Math.max(1, ...items.map(x => x.v)); return `<div class="bars">${items.map(x => `<div class="bar"><span class="n" title="${esc(x.l)}">${esc(x.l)}</span><span class="tr"><i style="width:${x.v * 100 / max}%;background:${x.c || color}"></i></span><span class="v">${fmt(x.v)}</span></div>`).join('') || '<div class="empty">لا توجد بيانات</div>'}</div>`; };
const rateCls = r => r >= 60 ? 'good' : r >= 40 ? 'mid' : 'low';
function renderDash() {
  renderMgrActionCenter(); loadFinanceAll(); loadMeetings(); loadContracts(); renderSupDaily();
  if (!D.data) return;
  const r = computeDash(); D.last = r;
  const k = r.k, pk = D.prev ? computeDash(D.prev).k : null;
  const dl = f => { if (!pk) return ''; const a = k[f], b = pk[f]; if (!b && !a) return ''; if (!b) return '<span class="delta up">جديد</span>'; const d = Math.round((a - b) * 100 / b); return d ? `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}%</span>` : '<span class="delta">=</span>'; };
  const kp = (label, v, c, sub = '', f = '') => `<div class="kpi" style="--c:${c}"><span>${label}</span><b>${v}${f ? dl(f) : ''}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  $('dashNote').textContent = r.from === r.to ? `تاريخ ${r.from}` : `من ${r.from} إلى ${r.to} (${r.days.length} يوم)`;
  if (pk) $('dashNote').textContent += ` · المقارنة بالفترة السابقة (${D.prev.from === D.prev.to ? D.prev.from : D.prev.from + ' إلى ' + D.prev.to})`;
  $('dashKpis').innerHTML = KPI_LIST.map(x => kp(x.l, x.k === 'rate' ? k.rate + '%' : fmt(k[x.k]), x.c, x.k === 'n' ? (accessOf(state.me) === 'employee' ? `بمتوسط ${Math.round(k.n / Math.max(1, r.days.length) * 10) / 10} يوميًا` : `${k.activeEmps} موظف نشط · بمتوسط ${k.avg} لكل موظف يوميًا`) : '', x.k).replace('<div class="kpi"', `<div class="kpi click" data-kpi="${x.k}" data-src="dash" title="اضغط لعرض التفاصيل"`)).join('');
  $('dashTrend').innerHTML = r.byDay.some(x => x.n) ? trendSvg(r.byDay) : '<div class="empty">لا توجد إجراءات في الفترة دي</div>';
  $('dashFunnel').innerHTML = barsHtml(r.funnel.map((x, i) => ({ l: x.s, v: x.n, c: `hsl(${265 - i * 14} 55% ${48 + i * 2}%)` })));
  $('dashEmpBars').innerHTML = barsHtml(r.rows.filter(x => x.n).map(x => ({ l: x.e.name, v: x.n })));
  $('dashCities').innerHTML = barsHtml(r.cities.map(([l, v]) => ({ l, v })), '#0d9488');
  const tot = f => r.rows.reduce((s, x) => s + x[f], 0);
  const tCalls = tot('calls'), tNa = tot('na');
  $('dashTable').innerHTML = '<tr><th>الموظف</th><th>أيام الحضور</th><th>ساعات العمل</th><th>الإجراءات</th><th>عملاء تم التواصل معهم</th><th>تم الرد</th><th>لم يتم الرد</th><th>نسبة الرد</th><th>واتساب</th><th>عملاء مهتمون</th><th>اجتماعات محددة</th><th>اجتماعات تمت</th><th>عقود مُرسلة</th><th>عقود موقّعة</th><th>عملاء جدد</th></tr>' +
    r.rows.map((x, i) => `<tr data-emp="${esc(x.e.id)}" style="cursor:pointer"><td><span class="medal ${x.n && i < 3 ? 'm' + (i + 1) : ''}">${i + 1}</span><b>${esc(x.e.name)}</b><div class="small muted">${esc(x.e.department || '')}</div></td><td>${x.daysP}</td><td>${hrsTxt(x.work)}</td><td><b>${fmt(x.n)}</b></td><td>${x.clientsTouched}</td><td>${x.calls}</td><td>${x.na}</td><td><span class="rate ${rateCls(x.rate)}">${x.calls + x.na ? x.rate + '%' : '—'}</span></td><td>${x.wa}</td><td>${x.interested}</td><td>${x.meetSet}</td><td>${x.meet}</td><td>${x.sent}</td><td><b>${x.signed}</b></td><td>${x.newC}</td></tr>`).join('') +
    `<tr class="tot"><th>الإجمالي</th><th>${tot('daysP')}</th><th>${hrsTxt(tot('work'))}</th><th>${fmt(tot('n'))}</th><th>${k.touched}</th><th>${tCalls}</th><th>${tNa}</th><th>${pct(tCalls, tCalls + tNa)}%</th><th>${tot('wa')}</th><th>${tot('interested')}</th><th>${tot('meetSet')}</th><th>${tot('meet')}</th><th>${tot('sent')}</th><th>${tot('signed')}</th><th>${tot('newC')}</th></tr>`;
}
function dashExcel() {
  const r = D.last; if (!r) return;
  const cell = v => `<td>${esc(v)}</td>`, head = v => `<th style="background:#5A3B8B;color:#fff">${esc(v)}</th>`;
  const hrs = ms => Math.round(ms / 36e5 * 10) / 10;
  const sum = `<table border="1"><tr><th colspan="15" style="font-size:16px">تقرير أداء الفريق — ${esc(r.from)} إلى ${esc(r.to)}</th></tr><tr>${['الموظف', 'القسم', 'أيام الحضور', 'ساعات العمل', 'الإجراءات', 'عملاء تم التواصل معهم', 'تم الرد', 'لم يتم الرد', 'نسبة الرد %', 'واتساب', 'عملاء مهتمون', 'اجتماعات محددة', 'اجتماعات تمت', 'عقود مُرسلة', 'عقود موقّعة'].map(head).join('')}</tr>` +
    r.rows.map(x => `<tr>${[x.e.name, x.e.department || '', x.daysP, hrs(x.work), x.n, x.clientsTouched, x.calls, x.na, x.rate, x.wa, x.interested, x.meetSet, x.meet, x.sent, x.signed].map(cell).join('')}</tr>`).join('') + '</table>';
  const det = `<br><table border="1"><tr><th colspan="11" style="font-size:16px">تفاصيل الإجراءات</th></tr><tr>${['التاريخ', 'الوقت', 'الموظف', 'العميل', 'الجوال', 'المدينة', 'الإجراء', 'القناة', 'الملاحظات', 'موعد المتابعة التالية', 'ساعة المتابعة'].map(head).join('')}</tr>` +
    [...r.T].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map(t => `<tr>${[t.date, t.time, t.agent, t.customer, t.phone, t.city, t.category, t.channel, tNote(t), t.nextFollowUpDate, t.nextFollowUpTime].map(v => `<td style="mso-number-format:'\\@'">${esc(v || '')}</td>`).join('')}</tr>`).join('') + '</table>';
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>التقرير</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body dir="rtl" style="font-family:Arial">${sum}${det}</body></html>`;
  const blob = new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `تقرير-نبضي-${r.from}_${r.to}.xls`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function setupDash() {
  const lvl = accessOf(state.me);
  if (lvl === 'employee') { $('dashDept').closest('.frow').querySelectorAll('#dashDept,#dashEmp').forEach(x => x.classList.add('hidden')); $('dashDept').previousElementSibling.classList.add('hidden'); $('dashEmp').previousElementSibling.classList.add('hidden'); document.querySelector('#tab-dash h1').textContent = 'تقرير أدائي'; $('dashEmpBars').closest('.card').classList.add('hidden'); $('dashTable').closest('.card').querySelector('h3').lastChild.textContent = ' تفاصيل أدائي'; }
  const depts = [...new Set(state.employees.map(e => e.department).filter(Boolean))];
  $('dashDept').innerHTML = lvl === 'manager' ? '<option value="">جميع الأقسام</option>' + depts.map(d => `<option>${esc(d)}</option>`).join('') : `<option>${esc(state.me.department || '')}</option>`;
  const fillEmp = () => { $('dashEmp').innerHTML = '<option value="">جميع الموظفين</option>' + dashEmployees().map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join(''); };
  fillEmp();
  $('dashFrom').value = $('dashTo').value = cairoDate();
  $('dashRange').onclick = e => { const b = e.target.closest('button[data-r]'); if (!b) return; D.range = b.dataset.r; $('dashRange').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('dashCustom').classList.toggle('hidden', D.range !== 'custom'); loadDash(); };
  $('dashFrom').onchange = $('dashTo').onchange = loadDash;
  $('dashDept').onchange = () => { fillEmp(); renderDash(); };
  $('dashEmp').onchange = renderDash;
  $('dashXls').onclick = dashExcel;
  $('dashPrint').onclick = () => window.print();
}


// ---------------- الدعم الفني (نفس بيانات supportProjects بتاعة النسخة الحالية) ----------------
const deptOf = e => { const s = String(e?.department || e?.roleDepartment || ''); if (s.includes('الدعم') || String(e?.name || '').includes('دعم فني')) return 'الدعم الفني'; return s; };
const isSupport = e => deptOf(e) === 'الدعم الفني';
// صلاحيات الدعم الفني: القسم الأساسي، أو القسم الإضافي للمشرف (supScope)
const hasSupport = e => isSupport(e) || (accessOf(e) === 'supervisor' && SCOPE[e?.id] === 'الدعم الفني');
const SUP_STEPS = ['مراجعة البيانات', 'طلب واستكمال البيانات الناقصة', 'تجهيز ورفع المنتجات والخدمات', 'رفع بيانات الدكاترة والصور', 'إدخال مواعيد الدكاترة', 'مراجعة الجودة', 'إرسال النسخة للعميل للمراجعة', 'تنفيذ تعديلات العميل', 'النشر والتسليم النهائي'];
const ST_STATUSES = ['جديدة', 'جاري التنفيذ', 'انتظار العميل', 'مكتملة'];
const ST_PRIORITY = ['عادية', 'عالية', 'عاجلة'];
const HS = { 'بانتظار رابط البيانات': 'wait', 'بانتظار الاستلام': 'wait', 'تم إرسال رابط البيانات': 'sent', 'تم الاستلام': 'recv', 'تم الرفع بنجاح': 'done', 'مرتجع لخدمات العملاء': 'ret' };
const isDoneSt = s => ['مكتمل', 'مكتملة', 'مكتمله', 'تم', 'تم الانجاز', 'تم الرفع بنجاح', 'منتهي'].includes(String(s || '').trim());
const S = { projects: new Map(), unsub: null, scope: 'active', open: new Set() };
// الحذف للمدير ولمشرفة الدعم الفني أماني
const canDeleteFiles = () => isMgr() || (accessOf(state.me) === 'supervisor' && normName(state.me?.name).split(' ')[0] === 'اماني');
const canManageSupport = () => { const lvl = accessOf(state.me); return lvl === 'manager' || (lvl === 'supervisor' && hasSupport(state.me)); };
const actor = () => state.me?.id === 'manager' ? 'المدير العام' : state.me?.name || '';
function startSupport() {
  if (S.unsub) return;
  S.unsub = onSnapshot(col('supportProjects'), snap => {
    snap.docChanges().forEach(ch => { if (ch.type === 'removed') S.projects.delete(ch.doc.id); else { const d = ch.doc.data(); S.projects.set(ch.doc.id, { ...d, id: d.id || ch.doc.id, _docId: ch.doc.id }); } });
    supBadge(); try { updateBell(); } catch (e) {}
    if (state.tab === 'support') { renderSupport(); if (FD.view === 'acts') renderActs(); }
  }, e => { $('supList').innerHTML = `<div class="card empty">تعذّر تحميل ملفات الدعم: ${esc(e.message)}</div>`; });
}
const HS_RANK = { 'تم الرفع بنجاح': 4, 'تم الاستلام': 3, 'تم إرسال رابط البيانات': 2, 'بانتظار الاستلام': 1, 'بانتظار رابط البيانات': 0 };
// ملف واحد لكل عميل: لو فيه نسخ مكررة نعرض الأحسن حالة بس
const liveProjects = () => {
  const best = new Map();
  for (const p of S.projects.values()) {
    if (p.deletedAt) continue;
    const k = p.clientId || plain(p.clientName);
    const cur = best.get(k);
    if (!cur || (HS_RANK[p.handoffStatus] ?? -1) > (HS_RANK[cur.handoffStatus] ?? -1) || ((HS_RANK[p.handoffStatus] ?? -1) === (HS_RANK[cur.handoffStatus] ?? -1) && liveSTasks(p).length > liveSTasks(cur).length)) best.set(k, p);
  }
  return [...best.values()];
};
const liveSTasks = p => (p.tasks || []).filter(t => !t.deletedAt);
const taskLate = t => t.due && !isDoneSt(t.status) && t.due < cairoDate();
function supBadge() {
  const n = liveProjects().filter(p => p.handoffStatus === 'تم إرسال رابط البيانات').length;
  $('supBadge').textContent = n; $('supBadge').classList.toggle('hidden', !n);
}
function renderSupport() {
  const all = liveProjects(), me = actor(), today = cairoDate();
  const mineP = p => normName(p.receivedBy) === normName(me) || liveSTasks(p).some(t => normName(t.agent) === normName(me) && !isDoneSt(t.status));
  const k = { wait: all.filter(p => p.handoffStatus === 'تم إرسال رابط البيانات').length, recv: all.filter(p => p.handoffStatus === 'تم الاستلام').length, done: all.filter(p => p.handoffStatus === 'تم الرفع بنجاح').length, ret: all.filter(p => p.handoffStatus === 'مرتجع لخدمات العملاء').length, late: all.reduce((s, p) => s + (p.handoffStatus === 'تم الاستلام' ? liveSTasks(p).filter(taskLate).length : 0), 0) };
  const kp = (l, v, c) => `<div class="kpi" style="--c:${c}"><span>${l}</span><b>${v}</b></div>`;
  $('supKpis').innerHTML = kp('بانتظار الاستلام', k.wait, '#2563eb') + kp('تحت التنفيذ', k.recv, '#7c3aed') + kp('مهام متأخرة', k.late, '#dc2626') + kp('مُعادة للمبيعات', k.ret, '#f59e0b') + kp('تم التسليم للعميل', k.done, '#16a34a');
  const q = plain($('supSearch').value), qd = digits($('supSearch').value);
  let list = all.filter(p => {
    switch (S.scope) {
      case 'waiting': return ['تم إرسال رابط البيانات', 'بانتظار رابط البيانات', 'بانتظار الاستلام'].includes(p.handoffStatus);
      case 'mine': return mineP(p) && p.handoffStatus !== 'تم الرفع بنجاح';
      case 'late': return p.handoffStatus === 'تم الاستلام' && liveSTasks(p).some(taskLate);
      case 'done': return p.handoffStatus === 'تم الرفع بنجاح';
      case 'returned': return p.handoffStatus === 'مرتجع لخدمات العملاء';
      default: return !['تم الرفع بنجاح', 'مرتجع لخدمات العملاء'].includes(p.handoffStatus);
    }
  });
  if (q) list = list.filter(p => plain(p.clientName).includes(q) || (qd.length >= 3 && digits(p.phone).includes(qd)) || liveSTasks(p).some(t => plain(t.title).includes(q)));
  const order = { 'تم إرسال رابط البيانات': 0, 'تم الاستلام': 1, 'بانتظار رابط البيانات': 2, 'مرتجع لخدمات العملاء': 3, 'تم الرفع بنجاح': 4 };
  list.sort((x, y) => (order[x.handoffStatus] ?? 5) - (order[y.handoffStatus] ?? 5) || String(y.sentAt || '').localeCompare(String(x.sentAt || '')));
  $('supAddTask').classList.toggle('hidden', !canManageSupport() || FD.view !== 'work');
  $('supList').innerHTML = list.length ? list.slice(0, 150).map(projHtml).join('') : '<div class="card empty">لا توجد ملفات</div>';
  // لوحة الإنجاز
  const board = new Map();
  for (const p of all) for (const t of liveSTasks(p)) {
    const n = t.agent || 'غير مُسندة'; const r = board.get(n) || { n, done: 0, open: 0, late: 0 };
    if (isDoneSt(t.status)) r.done++; else { r.open++; if (taskLate(t)) r.late++; } board.set(n, r);
  }
  const rows = [...board.values()].sort((a, b) => b.done - a.done);
  $('supBoard').innerHTML = rows.length ? rows.map(r => `<div class="item" style="cursor:default"><div class="t">${esc(r.n)}</div><div class="s">منجزة <b class="rate good">${r.done}</b> · مفتوحة <b>${r.open}</b> · متأخرة <b class="rate low">${r.late}</b> · الإنجاز <b>${pct(r.done, r.done + r.open)}%</b></div></div>`).join('') : '<div class="empty">لا توجد مهام بعد</div>';
}
function projHtml(p) {
  const ts = liveSTasks(p), done = ts.filter(t => isDoneSt(t.status)).length, cls = HS[p.handoffStatus] || 'wait';
  const open = S.open.has(p._docId), me = actor(), mgr = canManageSupport();
  const pk = p.supportPackage || {};
  const canEditTask = t => mgr || normName(t.agent) === normName(me);
  const late = ts.filter(taskLate).length;
  let body = '';
  if (open) {
    body = `<div class="pb">
      <div class="pkg">${pk.driveLink ? `<div><b>ملفات العميل</b><a href="${esc(pk.driveLink)}" target="_blank" rel="noopener" class="btn line sm"><i class="fa-brands fa-google-drive"></i> فتح الملفات</a></div>` : ''}${pk.products ? `<div><b>المنتجات والخدمات</b>${esc(pk.products)}</div>` : ''}${pk.doctors ? `<div><b>الدكاترة والصور</b>${esc(pk.doctors)}</div>` : ''}${pk.schedules ? `<div><b>المواعيد</b>${esc(pk.schedules)}</div>` : ''}${pk.notes ? `<div><b>ملاحظات التسليم</b>${esc(pk.notes)}</div>` : ''}${p.returnedReason ? `<div><b>سبب الإرجاع</b>${esc(p.returnedReason)}</div>` : ''}</div>
      ${ts.length ? ts.map(t => `<div class="stask"><div><div class="tt ${isDoneSt(t.status) ? 'done' : ''}">${esc(t.title)}</div><div class="small muted">${esc(t.agent || 'غير مُسندة')}${t.due ? ` · التسليم ${esc(t.due)}` : ''}${taskLate(t) ? ' · <b class="red">متأخرة</b>' : ''}${t.priority && t.priority !== 'عادية' ? ` · <b class="amber">${esc(t.priority)}</b>` : ''}${t.notes ? ` · ${esc(t.notes)}` : ''}</div></div>
        <select data-stst="${esc(p._docId)}|${esc(t.id)}" ${canEditTask(t) && p.handoffStatus === 'تم الاستلام' ? '' : 'disabled'}>${[...new Set([...ST_STATUSES, t.status || 'جديدة'])].map(s => `<option ${s === (t.status || 'جديدة') ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        ${mgr ? `<button class="iconbtn" data-stedit="${esc(p._docId)}|${esc(t.id)}" title="تعديل"><i class="fa-solid fa-pen"></i></button>` : '<span></span>'}</div>`).join('') : '<div class="empty">ستظهر المهام بعد استلام الملف</div>'}
      <div class="pact">
        ${p.handoffStatus === 'تم إرسال رابط البيانات' ? `<button class="btn primary sm" data-pact="accept|${esc(p._docId)}"><i class="fa-solid fa-hand"></i> استلام الملف</button><button class="btn danger sm" data-pact="return|${esc(p._docId)}"><i class="fa-solid fa-rotate-left"></i> إعادة للمبيعات (بيانات ناقصة)</button>` : ''}
        ${p.handoffStatus === 'تم الاستلام' && mgr ? `<button class="btn line sm" data-pact="addtask|${esc(p._docId)}"><i class="fa-solid fa-plus"></i> مهمة</button>` : ''}
        ${p.handoffStatus === 'تم الاستلام' && (mgr || normName(p.receivedBy) === normName(me)) ? `<button class="btn ok sm" data-pact="complete|${esc(p._docId)}"><i class="fa-solid fa-circle-check"></i> تم التسليم للعميل</button><button class="btn danger sm" data-pact="return|${esc(p._docId)}"><i class="fa-solid fa-rotate-left"></i> إعادة للمبيعات</button>` : ''}
        ${p.handoffStatus === 'تم الرفع بنجاح' && mgr ? `<button class="btn line sm" data-pact="reopen|${esc(p._docId)}"><i class="fa-solid fa-lock-open"></i> إعادة فتح</button>` : ''}
        ${mgr && feat('meetings') ? `<button class="btn line sm" data-pact="meet|${esc(p._docId)}"><i class="fa-solid fa-video"></i> جدولة اجتماع</button>` : ''}
        ${mgr && canDeleteFiles() ? `<button class="btn danger sm" data-pact="delete|${esc(p._docId)}"><i class="fa-solid fa-trash"></i> حذف الملف</button>` : ''}
      </div></div>`;
  }
  const nb = 'font-size:12.5px;border-radius:8px;padding:6px 8px;margin-top:6px;line-height:1.7;white-space:pre-wrap';
  const note = (p.handoffStatus === 'مرتجع لخدمات العملاء' && p.returnedReason ? `<div style="${nb};background:#fef2f2;color:#991b1b"><b>سبب الإعادة إلى خدمة العملاء:</b> ${esc(p.returnedReason)}${p.returnedBy ? ` — ${esc(p.returnedBy)}` : ''}</div>` : '')
    + (p.handoffStatus === 'تم إرسال رابط البيانات' && p.prevReturn ? `<div style="${nb};background:#fffbeb;color:#92400e"><b>سبب الإعادة السابقة:</b> ${esc(p.prevReturn)}</div>` : '')
    + (['تم إرسال رابط البيانات', 'تم الاستلام'].includes(p.handoffStatus) && pk.notes ? `<div style="${nb};background:#f5f3ff;color:#4c1d95"><b>ملاحظات خدمة العملاء:</b> ${esc(pk.notes)}</div>` : '');
  return `<div class="proj"><div class="ph" data-ptoggle="${esc(p._docId)}"><div><h4>${esc(p.clientName || 'عميل')} <span class="hs ${cls}">${esc(p.handoffStatus || '—')}</span>${p.handoffStatus === 'تم إرسال رابط البيانات' && Date.now() - (Date.parse(p.sentAt) || 0) < 3 * 864e5 ? ' <span class="hs ret">جديد</span>' : ''}${late ? ` <span class="hs ret">${late} متأخرة</span>` : ''}</h4>
    <div class="small muted">${esc(p.phone || '')} · المُرسِل: ${esc(p.sender || '—')}${p.sentAt ? ` · ${esc(String(p.sentAt).slice(0, 10))}` : ''}${p.receivedBy ? ` · المستلم: <b>${esc(p.receivedBy)}</b>` : ''}${p.completedAt ? ` · سُلّم للعميل في ${esc(String(p.completedAt).slice(0, 10))}` : ''}</div>
    ${note}${ts.length ? `<div class="prog"><i style="width:${pct(done, ts.length)}%"></i></div><div class="small muted">${done} من ${ts.length} مهام</div>` : ''}</div>
    <i class="fa-solid fa-chevron-${open ? 'up' : 'down'} grey"></i></div>${body}</div>`;
}
async function mutateProject(docId, fn) {
  const ref = doc(col('supportProjects'), docId);
  const snap = await withTimeout(getDoc(ref), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
  const cur = snap.exists() ? snap.data() : S.projects.get(docId);
  if (!cur) throw new Error('الملف غير موجود');
  const p = JSON.parse(JSON.stringify(cur)); p.tasks = Array.isArray(p.tasks) ? p.tasks : [];
  if (fn(p) === false) return;
  delete p._docId; delete p._syncAt;
  await withTimeout(setDoc(ref, p), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
  S.projects.set(docId, { ...p, _docId: docId });
  renderSupport();
}
function recordStatus(t, status) {
  const now = new Date().toISOString(), prev = t.status;
  t.createdAt = t.createdAt || now; t.updatedAt = now; t.status = status;
  if (isDoneSt(status)) { t.completedAt = t.completedAt || now; t.completedBy = t.completedBy || actor(); } else { t.completedAt = ''; t.completedBy = ''; }
  if (prev !== status) t.activityLog = [...(t.activityLog || []), { at: now, by: actor(), type: 'تغيير الحالة', comment: (prev || 'جديدة') + ' ← ' + status }];
}
async function projAction(kind, id) {
  try {
    const now = new Date().toISOString(), me = actor();
    if (kind === 'accept') {
      if (!hasSupport(state.me) && accessOf(state.me) !== 'manager') throw new Error('الاستلام متاح لموظفي الدعم الفني فقط');
      await mutateProject(id, p => { if (p.handoffStatus !== 'تم إرسال رابط البيانات') throw new Error('تم استلام الملف أو تغيرت حالته، يرجى تحديث الصفحة'); p.handoffStatus = 'تم الاستلام'; p.receivedBy = me; p.receivedAt = now; if (!(p.tasks || []).filter(t => !t.deletedAt).length) p.tasks = SUP_STEPS.map((title, i) => ({ id: 'st_' + Date.now() + '_' + i, title, agent: me, due: '', status: 'جديدة', priority: 'عادية', notes: '', createdAt: now })); });
      S.open.add(id); toast('✓ تم استلام الملف وفتح مهامه', 'ok');
    } else if (kind === 'return') {
      const reason = prompt('يرجى كتابة البيانات الناقصة المطلوبة من فريق المبيعات:'); if (!reason || !reason.trim()) return;
      await mutateProject(id, p => { p.handoffStatus = 'مرتجع لخدمات العملاء'; p.returnedReason = reason.trim(); p.returnedBy = me; p.returnedAt = now; });
      toast('✓ تمت إعادة الملف إلى المبيعات', 'ok');
    } else if (kind === 'complete') {
      if (!confirm('هل تؤكد رفع جميع بيانات العميل وتسليمها؟')) return;
      await mutateProject(id, p => { p.handoffStatus = 'تم الرفع بنجاح'; p.completedBy = me; p.completedAt = now; (p.tasks || []).filter(t => !t.deletedAt).forEach(t => recordStatus(t, 'مكتملة')); });
      toast('✓ تم إغلاق الملف ونقله إلى المكتملة', 'ok');
    } else if (kind === 'reopen') {
      await mutateProject(id, p => { p.handoffStatus = 'تم الاستلام'; p.completedAt = ''; p.completedBy = ''; });
    } else if (kind === 'meet') {
      const pr = S.projects.get(id); if (pr) openMeetingFor({ name: pr.clientName, phone: pr.phone, addedBy: pr.sender });
    } else if (kind === 'delete') {
      if (!canDeleteFiles()) throw new Error('غير مصرّح بالحذف');
      const pr = S.projects.get(id); if (!confirm(`هل تريد حذف ملف «${pr?.clientName || ''}» من قائمة الدعم الفني؟ يمكن استرجاعه من الإدارة التقنية عند الحاجة.`)) return;
      await mutateProject(id, p => { p.deletedAt = now; p.deletedBy = me; });
      toast('✓ تم حذف الملف', 'ok');
    } else if (kind === 'addtask') openSupTask(id, '');
  } catch (e) { toast(e.message, 'err'); }
}
function supAgents() { return ['غير مُسندة', ...state.employees.filter(isSupport).map(e => e.name)]; }
function openSupTask(projectId, taskId) {
  const ps = liveProjects().filter(p => p.handoffStatus !== 'تم الرفع بنجاح').sort((a, b) => String(a.clientName).localeCompare(String(b.clientName), 'ar'));
  $('stProject').innerHTML = ps.map(p => `<option value="${esc(p._docId)}">${esc(p.clientName)}</option>`).join('');
  $('stClientWrap').classList.toggle('hidden', !!projectId);
  const p = projectId && S.projects.get(projectId), t = p && liveSTasks(p).find(x => x.id === taskId);
  if (projectId) $('stProject').innerHTML = `<option value="${esc(projectId)}">${esc(p?.clientName || '')}</option>`;
  fillSelect('stAgent', supAgents()); fillSelect('stStatus', ST_STATUSES); fillSelect('stPriority', ST_PRIORITY);
  $('stTitleH').textContent = t ? 'تعديل مهمة' : 'مهمة دعم جديدة';
  $('stTitle').value = t?.title || ''; $('stAgent').value = t?.agent || 'غير مُسندة'; $('stDue').value = t?.due || ''; $('stStatus').value = ST_STATUSES.includes(t?.status) ? t.status : 'جديدة'; $('stPriority').value = t?.priority || 'عادية'; $('stNotes').value = t?.notes || '';
  $('stSave').dataset.task = taskId || ''; $('stMsg').textContent = '';
  $('supTaskModal').classList.remove('hidden');
}
async function saveSupTask() {
  const pid = $('stProject').value, tid = $('stSave').dataset.task, title = $('stTitle').value.trim();
  const msg = $('stMsg'); msg.className = 'msg err';
  if (!pid) { msg.textContent = 'يرجى اختيار العميل'; return; }
  if (!title) { msg.textContent = 'يرجى كتابة عنوان المهمة'; return; }
  $('stSave').disabled = true;
  try {
    await mutateProject(pid, p => {
      const data = { title, agent: $('stAgent').value, due: $('stDue').value, priority: $('stPriority').value, notes: $('stNotes').value.trim() };
      let t = tid && p.tasks.find(x => x.id === tid);
      if (!t) { t = { id: 'st_' + Date.now(), status: 'جديدة', createdAt: new Date().toISOString() }; p.tasks.push(t); }
      Object.assign(t, data); recordStatus(t, $('stStatus').value);
      if (p.handoffStatus !== 'تم الاستلام') { p.handoffStatus = 'تم الاستلام'; p.receivedBy = p.receivedBy || (data.agent !== 'غير مُسندة' ? data.agent : actor()); p.receivedAt = p.receivedAt || new Date().toISOString(); }
    });
    S.open.add(pid); $('supTaskModal').classList.add('hidden'); toast('✓ تم حفظ المهمة', 'ok');
  } catch (e) { msg.textContent = e.message; } finally { $('stSave').disabled = false; }
}
async function setSupTaskStatus(pid, tid, status) {
  try { await mutateProject(pid, p => { const t = p.tasks.find(x => x.id === tid); if (!t) return false; recordStatus(t, status); }); toast('✓ تم التحديث', 'ok'); }
  catch (e) { toast(e.message, 'err'); renderSupport(); }
}
// إرسال العميل للدعم من شاشة المبيعات
let hoClient = null;
function openHandoff(c) {
  hoClient = c; const pk = c.supportPackage || {};
  $('hoClient').textContent = `${c.name} — ${c.phone || ''}`;
  $('hoLink').value = pk.driveLink || ''; $('hoProducts').value = pk.products || ''; $('hoDoctors').value = pk.doctors || ''; $('hoSchedules').value = pk.schedules || ''; $('hoNotes').value = pk.notes || ''; $('hoMsg').textContent = '';
  $('clientModal').classList.add('hidden'); $('handoffModal').classList.remove('hidden');
}
async function saveHandoff() {
  const c = hoClient, msg = $('hoMsg'); msg.className = 'msg err'; if (!c) return;
  const link = $('hoLink').value.trim();
  try { const u = new URL(link); if (!['http:', 'https:'].includes(u.protocol)) throw 0; } catch (e) { msg.textContent = 'يرجى إدخال رابط صحيح يبدأ بـ https://'; return; }
  const btn = $('hoSave'); btn.disabled = true;
  try {
    const now = new Date().toISOString(), me = actor();
    const pack = { driveLink: link, products: $('hoProducts').value.trim(), doctors: $('hoDoctors').value.trim(), schedules: $('hoSchedules').value.trim(), notes: $('hoNotes').value.trim(), sentBy: me, sentAt: now };
    await withTimeout(setDoc(doc(col('clients'), c._docId || c.id), { supportPackage: pack, updatedAt: Date.now() }, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    let snap = null; try { snap = await getDocs(query(col('supportProjects'), where('clientId', '==', c.id))); } catch (e) {}
    let existing = null; snap?.forEach(d => { const x = d.data(); if (x.deletedAt) return; if (!existing || (HS_RANK[x.handoffStatus] ?? -1) > (HS_RANK[existing.handoffStatus] ?? -1)) existing = { ...x, _docId: d.id }; });
    if (existing?.handoffStatus === 'تم الرفع بنجاح' && !confirm('ملف هذا العميل مكتمل لدى الدعم الفني. هل تريد إعادة إرساله لتحديث بياناته؟')) { btn.disabled = false; return; }
    const pid = existing?._docId || ('sp_' + Date.now());
    const base = existing ? (({ _docId, _syncAt, ...r }) => r)(existing) : { id: pid, clientId: c.id, clientName: c.name, phone: c.phone || '', createdAt: now, tasks: [] };
    Object.assign(base, { clientName: c.name, phone: c.phone || '', sender: me, sentAt: now, handoffStatus: 'تم إرسال رابط البيانات', receivedBy: '', receivedAt: '', prevReturn: existing?.handoffStatus === 'مرتجع لخدمات العملاء' ? (existing.returnedReason || '') : '', returnedReason: '', supportPackage: pack, tasks: existing?.handoffStatus === 'تم الاستلام' ? base.tasks : [] });
    await withTimeout(setDoc(doc(col('supportProjects'), pid), base), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    const local = state.clients.get(c._docId); if (local) local.supportPackage = pack;
    fdEnsureFromClient({ ...c, supportPackage: pack }, FD_FROM_STAGE);
    $('handoffModal').classList.add('hidden'); toast('✓ تمت إحالة الملف إلى فريق الدعم الفني', 'ok');
  } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
}

// ---------------- ملفات العملاء (الدعم الفني) — بنفس شكل شيت متابعة العملاء ----------------
const FD_DOCS = [['cr', 'السجل التجاري'], ['vat', 'الشهادة الضريبية'], ['license', 'الترخيص'], ['address', 'العنوان الوطني'], ['iban', 'الآيبان'], ['logo', 'اللوجو'], ['media', 'صور الباقات والعروض والمنتجات'], ['doctors', 'صور الأطباء']];
const FD_UP = [['done', 'تم الرفع بالكامل', '#16a34a'], ['progress', 'جاري الرفع', '#7c3aed'], ['basic', 'رفع البيانات الأساسية', '#2563eb'], ['none', 'لم يتم الرفع', '#dc2626']];
const fdUpLabel = k => (FD_UP.find(x => x[0] === k) || FD_UP[3])[1];
const FD = { map: new Map(), unsub: null, view: 'work', f: { q: '', spec: '', miss: '', up: '', stat: '' }, cur: null, docs: {}, steps: {}, tgt: {}, hand: {} };
// خطوات الدعم الفني الثابتة، والمدة المستهدفة لكل خطوة (يحددها المدير، وتبقى فارغة حتى يحددها)
const FD_STEPS = [['recv', 'استلام الملف من المبيعات'], ['docs', 'مراجعة المستندات'], ['upload', 'رفع البيانات على المنصة'], ['review', 'مراجعة الرفع'], ['activate', 'تفعيل الجهة'], ['train', 'تدريب العميل'], ['handover', 'التسليم النهائي']];
const FD_BLOCKS = ['مستند ناقص', 'العميل لا يرد', 'مشكلة في المنصة', 'بانتظار قرار الإدارة', 'أخرى'];
const DAY_MS = 864e5;
// التتبع يبدأ فقط حين يُسجَّل «استلام الملف»؛ لذلك لا يظهر تأخير على الملفات القديمة
const fdTracked = f => !!f?.steps?.recv?.at;
function fdStepState(f, tgt) {
  const steps = f?.steps || {}; if (!fdTracked(f)) return { tracked: false };
  let base = steps.recv.at, cur = null, due = null, late = false;
  for (let i = 1; i < FD_STEPS.length; i++) {
    const k = FD_STEPS[i][0];
    if (steps[k]?.at) { base = steps[k].at; continue; }
    cur = FD_STEPS[i]; const d = Number(tgt?.[k]);
    if (d > 0) { due = base + d * DAY_MS; late = Date.now() > due; }
    break;
  }
  return { tracked: true, cur, due, late, finished: !cur };
}
const fdBlocked = f => !!f?.block?.reason;
const FD_WAYS = ['اتصال', 'واتساب', 'اجتماع', 'أخرى'];
const FD_TKS = [['new', 'جديد'], ['prog', 'جاري الحل'], ['done', 'تم الحل']];
const FD_HAND = [['works', 'حساب العميل على المنصة يعمل'], ['trained', 'تم تدريب العميل على استخدامه'], ['booking', 'تمّ أول حجز عبر المنصة']];
const fdOpenTk = f => (f?.tickets || []).filter(t => t.status !== 'done');
const fdHandOk = h => FD_HAND.every(([k]) => h?.[k]);
const fdDur = ms => { const h = Math.round(ms / 36e5); return h < 24 ? `${Math.max(1, h)} ساعة` : `${Math.round(h / 24)} يوم`; };
// فحص جاهزية الملف قبل الإرسال إلى المنصة: يرجع قائمة النواقص
function fdReadyGaps(f) {
  const g = [];
  if (!String(f.clientName || '').trim()) g.push('اسم العميل');
  if (!String(f.ownerName || '').trim()) g.push('اسم المسؤول لدى العميل');
  if (!String(f.ownerPhone || '').trim()) g.push('رقم المسؤول');
  if (!String(f.specialty || '').trim()) g.push('التخصص');
  if (!fdComplete(f)) g.push('العقد غير مكتمل'); else { if (!yes(f.signClient)) g.push('توقيع العميل'); if (!yes(f.signMgmt)) g.push('توقيع الإدارة'); }
  for (const [k, l] of fdNeeded(f)) if (fdMissing(f, k)) g.push('مستند ناقص: ' + l);
  return g;
}

const yes = v => String(v || '').trim() === 'نعم';
const fdMissing = (f, k) => { const v = String(f.docs?.[k] || '').trim(); return v !== 'نعم' && v !== 'لا يوجد'; };
const fdNeeded = f => FD_DOCS.filter(([k]) => String(f.docs?.[k] || '').trim() !== 'لا يوجد');
const fdDoneDocs = f => FD_DOCS.filter(([k]) => yes(f.docs?.[k])).length;
const fdComplete = f => f.contractStatus === 'مكتمل';
const fdLive = () => [...FD.map.values()].filter(f => !f.deletedAt);
const canEditFolders = () => canManageSupport();
const fdMine = f => !!f && !!state.me && normName(f.agent) === normName(state.me.name);
const fdCanDocs = f => canEditFolders() || fdMine(f);
const canSeeFolders = () => canManageSupport();
function startFolders() {
  if (FD.unsub) return;
  getDoc(doc(col('settings'), 'supportSteps')).then(s => { FD.tgt = s.exists() ? (s.data().days || {}) : {}; if (FD.view === 'folders') renderFolders(); }).catch(() => {});
  FD.unsub = onSnapshot(col('clientFolders'), snap => {
    snap.docChanges().forEach(ch => { if (ch.type === 'removed') FD.map.delete(ch.doc.id); else FD.map.set(ch.doc.id, { ...ch.doc.data(), _docId: ch.doc.id }); });
    if (state.tab === 'support' && FD.view === 'folders') renderFolders();
    if (state.tab === 'support' && FD.view === 'acts') renderActs();
  }, e => { $('fdGrid').innerHTML = `<div class="card empty">تعذّر تحميل ملفات العملاء: ${esc(e.message)}</div>`; });
}
function setSupView(v) {
  if (!canSeeFolders()) v = 'work';
  FD.view = v;
  $('supView').classList.toggle('hidden', !canSeeFolders());
  $('supView').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('supWork').classList.toggle('hidden', v !== 'work'); $('supFolders').classList.toggle('hidden', v !== 'folders'); $('supActs').classList.toggle('hidden', v !== 'acts');
  $('supAddTask').classList.toggle('hidden', v !== 'work' || !canManageSupport());
  if (v === 'folders') { startFolders(); renderFolders(); }
  if (v === 'acts') { startFolders(); startSupport(); renderActs(); }
}
// الفلاتر السريعة من لوحة المتابعة (نفس بنود لوحة التحكم في الشيت)
let FD_DUP = new Set(), FD_DKEY = new Map();
// مفتاح تشابه الاسم: الجزء قبل (/ - ( ،) بعد حذف الكلمات العامة، ويُعتمد أول كلمتين مميزتين
const FD_GENERIC = new Set(['مختبر', 'مختبرات', 'مركز', 'مجمع', 'عيادات', 'عياده', 'عيادة', 'مستوصف', 'مستشفى', 'صيدلية', 'صيدليه', 'الطبي', 'الطبيه', 'الطبية', 'طبي', 'شركة', 'شركه', 'مؤسسة', 'مؤسسه', 'للتحاليل', 'التحاليل', 'الطبيه', 'ال', 'و']);
function fdNameKey(n) {
  const head = normName(n).split(/[\/\\\-(،,]/)[0] || '';
  const tk = head.split(/\s+/).filter(w => w && !FD_GENERIC.has(w));
  return tk.length >= 2 ? tk.slice(0, 2).join(' ') : (tk.length === 1 && tk[0].length >= 5 ? tk[0] : '');
}
let FD_DWHY = new Map();
function fdComputeDups(all) {
  const by = new Map(), add = (k, f) => { if (!k) return; const a = by.get(k) || []; a.push(f); by.set(k, a); };
  for (const f of all) { const nk = fdNameKey(f.clientName); if (nk) add('n:' + nk, f); const d = digits(f.ownerPhone); if (d.length >= 9 && !/^(\d)\1+$/.test(d)) add('p:' + d.slice(-9), f); }
  FD_DUP = new Set(); FD_DKEY = new Map(); FD_DWHY = new Map();
  for (const [k, a] of by) {
    if (a.length < 2) continue;
    if (k[0] === 'p' && a.length > 3) continue; // جوال مشترك بين عدة ملفات: غالبًا رقم عام وليس تكرارًا
    for (const f of a) {
      FD_DUP.add(f._docId); if (!FD_DKEY.has(f._docId)) FD_DKEY.set(f._docId, k);
      const others = a.filter(x => x._docId !== f._docId).map(x => x.clientName).join('، ');
      FD_DWHY.set(f._docId, [...(FD_DWHY.get(f._docId) || []), `${k[0] === 'n' ? 'اسم متقارب' : 'نفس الجوال'} مع: ${others}`]);
    }
  }
}
const FD_STATS = [
  ['all', 'إجمالي العملاء', () => true, '#5A3B8B'],
  ['c_done', 'حالة العقد (مكتمل)', f => fdComplete(f), '#16a34a'],
  ['c_wait_client', 'بانتظار توقيع العميل', f => !yes(f.signClient), '#f59e0b'],
  ['c_wait_mgmt', 'بانتظار توقيع الإدارة', f => !yes(f.signMgmt), '#f59e0b'],
  ['u_done', 'تم الرفع بالكامل', f => f.uploadStatus === 'done', '#16a34a'],
  ...FD_DOCS.map(([k, l]) => ['m_' + k, l + ' الناقص', f => fdMissing(f, k), '#dc2626']),
  ['dash', 'تسليم الداش بورد', f => f.dashboard === 'تم', '#0891b2'],
  ['u_none', 'لم يتم رفعه', f => f.uploadStatus === 'none', '#dc2626'],
  ['u_basic', 'رفع البيانات الأساسية', f => f.uploadStatus === 'basic', '#2563eb'],
  ['u_progress', 'جاري الرفع', f => f.uploadStatus === 'progress', '#7c3aed'],
  ['remind', 'تحتاج تذكيرًا الآن', f => fdNeedsRemind(f), '#e11d48'],
  ['st_late', 'متأخرة عن مدة الخطوة', f => fdStepState(f, FD.tgt).late, '#dc2626'],
  ['st_block', 'ملفات متعطلة', f => fdBlocked(f), '#e11d48'],
  ['tk_open', 'بلاغات ما بعد التفعيل المفتوحة', f => fdOpenTk(f).length > 0, '#f59e0b'],
  ['handed', 'تم التسليم النهائي', f => !!f.steps?.handover?.at, '#16a34a'],
  ['fromsales', 'ملفات جديدة من المبيعات', f => f.source === 'sales' && f.uploadStatus === 'none', '#0891b2'],
  ['expiring', 'مستندات تنتهي خلال 30 يومًا', f => fdExpSoon(f).length > 0, '#d97706'],
  ['dups', 'ملفات متكررة (نفس الاسم أو الجوال)', f => FD_DUP.has(f._docId), '#be123c']
];
const specKey = v => normName(v).replace(/\s+/g, ' ');
const FD_SPECS = ['أسنان', 'جلدية وتجميل', 'طب عام', 'علاج طبيعي', 'علاج طبيعي وتأهيل', 'رعاية صحية وتأهيل', 'رعاية منزلية', 'طب نفسي', 'عيون وبصريات', 'مختبرات', 'أشعة وتشخيص', 'تغذية', 'مجمع متكامل', 'مركز طبي شامل', 'متعدد التخصصات', 'صيدليات', 'أدوية', 'مستلزمات طبية', 'أخرى'];
function fdCanonSpec(v) {
  const s = normName(v); if (!s) return '';
  const has = w => s.includes(normName(w));
  if (has('مستلزمات')) return 'مستلزمات طبية';
  if (has('صيدل')) return 'صيدليات';
  if (has('ادوي') || has('دواء')) return 'أدوية';
  if (has('متعدد')) return 'متعدد التخصصات';
  if (has('مجمع متكامل')) return 'مجمع متكامل';
  if (has('مركز طبي شامل')) return 'مركز طبي شامل';
  const parts = ['اسنان', 'جلدي', 'طب عام'].filter(has).length;
  if (parts > 1) return 'متعدد التخصصات';
  if (has('اسنان')) return 'أسنان';
  if (has('جلدي') || has('تجميل')) return 'جلدية وتجميل';
  if (has('طب عام')) return 'طب عام';
  if (has('علاج طبيعي') && has('تاهيل')) return 'علاج طبيعي وتأهيل';
  if (has('علاج طبيعي') || has('حجام')) return 'علاج طبيعي';
  if (has('منزلي')) return 'رعاية منزلية';
  if (has('رعاي') && has('تاهيل')) return 'رعاية صحية وتأهيل';
  if (has('نفسي')) return 'طب نفسي';
  if (has('عيون') || has('بصري')) return 'عيون وبصريات';
  if (has('مختبر') || has('معمل')) return 'مختبرات';
  if (has('اشع') || has('تشخيص')) return 'أشعة وتشخيص';
  if (has('تغذي')) return 'تغذية';
  const exact = FD_SPECS.find(x => normName(x) === s); return exact || String(v).trim();
}
async function fdTidy() {
  if (!isMgr() && !canManageSupport()) return;
  const sup = 'اماني', list = fdLive(); let n = 0;
  for (const f of list) {
    const spec = fdCanonSpec(f.specialty), agent = String(f.agent || '').trim() || sup;
    if (spec === f.specialty && agent === f.agent) continue;
    const ch = []; if (spec !== f.specialty) ch.push(`التخصص: ${spec}`); if (agent !== f.agent) ch.push(`الموظف المسؤول: ${agent}`);
    const patch = { specialty: spec, agent, log: [...(f.log || []), fdLogEntry('توحيد البيانات — ' + ch.join(' · '))], updatedAt: Date.now(), updatedBy: actor() };
    await withTimeout(setDoc(doc(col('clientFolders'), f._docId), patch, { merge: true }), 12000, 'تأخر الحفظ');
    FD.map.set(f._docId, { ...f, ...patch }); n++;
  }
  renderFolders(); return n;
}
function fdFiltered(all) {
  const F = FD.f, q = plain(F.q), qd = digits(F.q), st = FD_STATS.find(x => x[0] === F.stat);
  return all.filter(f => {
    if (st && !st[2](f)) return false;
    if (F.spec && specKey(f.specialty) !== F.spec) return false;
    if (F.miss && !fdMissing(f, F.miss)) return false;
    if (F.up && f.uploadStatus !== F.up) return false;
    if (q && ![f.clientName, f.centerName, f.ownerName, f.agent, f.specialty].some(v => plain(v).includes(q)) && !(qd.length >= 3 && digits(f.ownerPhone).includes(qd))) return false;
    return true;
  });
}
function renderFolders() {
  const all = fdLive(); fdComputeDups(all);
  $('fdImport').classList.toggle('hidden', !canManageSupport());
  $('fdTidy').classList.toggle('hidden', !isMgr());
  $('fdAdd').classList.toggle('hidden', !canEditFolders());
  $('fdStats').innerHTML = FD_STATS.map(([k, l, fn, c]) => `<div class="fstat ${k === 'all' ? 'tot' : ''} ${FD.f.stat === k && k !== 'all' ? 'on' : ''}" style="--c:${c}" data-fdstat="${k}"><span>${esc(l)}</span><b>${all.filter(fn).length}</b></div>`).join('');
  const specs = new Map();
  for (const f of all) { const k = specKey(f.specialty); if (!k) continue; const r = specs.get(k) || { l: String(f.specialty).trim(), n: 0 }; r.n++; specs.set(k, r); }
  const sl = [...specs.entries()].sort((a, b) => b[1].n - a[1].n);
  { const br = new Map(); for (const f of all) if (fdBlocked(f)) br.set(f.block.reason, (br.get(f.block.reason) || 0) + 1);
    $('fdBlockRep').innerHTML = br.size ? [...br.entries()].sort((x, y) => y[1] - x[1]).map(([r, n]) => `<div class="fstat"><span>${esc(r)}</span><b>${n}</b></div>`).join('') : '<div class="empty">لا توجد ملفات متعطلة</div>'; }
  $('fdTgt').classList.toggle('hidden', !isMgr());
  $('fdSpec').innerHTML = sl.length ? sl.map(([k, r]) => `<div class="fstat ${FD.f.spec === k ? 'on' : ''}" data-fdspec="${esc(k)}"><span>${esc(r.l)}</span><b>${r.n}</b></div>`).join('') + `<div class="fstat tot"><span>الإجمالي</span><b>${all.length}</b></div>` : '<div class="empty">لا توجد بيانات</div>';
  // قوائم الفلاتر
  const keep = (id, html) => { const v = $(id).value; $(id).innerHTML = html; $(id).value = v; };
  keep('fdSpecF', '<option value="">كل التخصصات</option>' + sl.map(([k, r]) => `<option value="${esc(k)}">${esc(r.l)}</option>`).join(''));
  $('fdSpecF').value = FD.f.spec;
  keep('fdMissF', '<option value="">كل المستندات</option>' + FD_DOCS.map(([k, l]) => `<option value="${k}">ناقص: ${esc(l)}</option>`).join(''));
  $('fdMissF').value = FD.f.miss;
  keep('fdUpF', '<option value="">كل حالات الرفع</option>' + FD_UP.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join(''));
  $('fdUpF').value = FD.f.up;
  const list = fdFiltered(all).sort((a, b) => (FD.f.stat === 'dups' ? String(FD_DKEY.get(a._docId) || '').localeCompare(String(FD_DKEY.get(b._docId) || ''), 'ar') : 0) || (+a.no || 1e9) - (+b.no || 1e9) || String(a.clientName).localeCompare(String(b.clientName), 'ar'));
  $('fdCount').textContent = `المعروض: ${list.length} من ${all.length}`;
  $('fdGrid').innerHTML = list.length ? list.map(fdCard).join('') : `<div class="card empty" style="grid-column:1/-1">${all.length ? 'لا توجد ملفات مطابقة للبحث' : 'لا توجد ملفات بعد. ابدأ بإضافة ملف عميل أو استيراد بيانات الشيت.'}</div>`;
}
function fdStepHtml(f) {
  const s = fdStepState(f, FD.tgt), out = [];
  if (fdOpenTk(f).length) out.push(`<div class="small amber" style="font-weight:700;margin-top:3px"><i class="fa-solid fa-life-ring"></i> ${fdOpenTk(f).length} بلاغ مفتوح</div>`);
  if (fdBlocked(f)) out.push(`<div class="small" style="background:#fff1f2;color:#9f1239;border-radius:8px;padding:5px 8px;margin-top:4px"><b>متعطل:</b> ${esc(f.block.reason)}${f.block.note ? ' — ' + esc(f.block.note) : ''}</div>`);
  if (s.tracked && !s.finished) out.push(`<div class="small ${s.late ? 'red' : 'muted'}" style="font-weight:700;margin-top:3px"><i class="fa-solid fa-list-check"></i> الخطوة الحالية: ${esc(s.cur[1])}${s.late ? ` — متأخرة ${Math.max(1, Math.floor((Date.now() - s.due) / DAY_MS))} يوم` : (s.due ? ` — المطلوب قبل ${esc(new Date(s.due).toLocaleDateString('ar-EG'))}` : '')}</div>`);
  else if (s.tracked) out.push('<div class="small" style="color:var(--grn);font-weight:700;margin-top:3px"><i class="fa-solid fa-circle-check"></i> اكتملت كل الخطوات</div>');
  return out.join('');
}
function fdCard(f) {
  const need = fdNeeded(f), done = fdDoneDocs(f), p = pct(done, need.length);
  const miss = need.filter(([k]) => fdMissing(f, k)).map(([, l]) => l);
  const up = FD_UP.find(x => x[0] === f.uploadStatus) || FD_UP[3];
  const color = f.uploadStatus === 'done' && !miss.length ? '#16a34a' : (fdComplete(f) ? '#f59e0b' : '#94a3b8');
  return `<div class="fcard ${fdNeedsRemind(f) && fdLastRemind(f) ? 'late' : ''}" data-fdopen="${esc(f._docId)}">
    <div class="fh"><i class="fa-solid fa-folder${f.uploadStatus === 'done' ? '-closed' : '-open'} fic" style="--fc:${color}"></i>
      <div style="flex:1;min-width:0"><h4>${f.no ? `<span class="muted">${esc(f.no)}.</span> ` : ''}${esc(f.clientName || 'عميل')}</h4>
      <div class="sub">${esc(f.specialty || 'بدون تخصص')}${f.agent ? ` · الموظف: <b>${esc(f.agent)}</b>` : ''}</div></div>${canDeleteFiles() ? `<button class="iconbtn" data-fddel="${esc(f._docId)}" title="حذف الملف (مكرر)"><i class="fa-solid fa-trash" style="color:#dc2626"></i></button>` : ''}</div>
    <div class="tags">${f.source === 'sales' && f.uploadStatus === 'none' ? '<span class="hs ret">جديد من المبيعات</span>' : ''}<span class="hs ${fdComplete(f) ? 'done' : 'wait'}">العقد: ${esc(f.contractStatus || 'غير مكتمل')}</span><span class="hs" style="background:${up[2]}1a;color:${up[2]}">${esc(up[1])}</span>${f.dashboard === 'تم' ? '<span class="hs sent">تم تسليم الداش بورد</span>' : ''}</div>
    <div class="prog"><i style="width:${p}%"></i></div><div class="small muted">المستندات: ${done} من ${need.length}</div>
    ${fdStepHtml(f)}
    ${miss.length ? `<div class="miss">${miss.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : '<div class="small" style="color:var(--grn);font-weight:700"><i class="fa-solid fa-circle-check"></i> جميع المستندات مكتملة</div>'}
    ${FD_DWHY.has(f._docId) ? `<div class="small" style="background:#fff1f2;color:#9f1239;border-radius:8px;padding:5px 8px;margin-top:4px"><b>مشتبه بتكراره:</b> ${esc(FD_DWHY.get(f._docId).join(' | '))}</div>` : ''}
    ${f.lastUpdate ? `<div class="small muted">آخر تحديث: ${esc(f.lastUpdate)}</div>` : ''}
    ${fdFileCount(f) ? `<div class="small" style="color:var(--p2);font-weight:700"><i class="fa-solid fa-paperclip"></i> ${fdFileCount(f)} ملف مرفق</div>` : ''}
    ${fdExpSoon(f).map(x => `<div class="small ${daysTo(x.d) < 0 ? 'red' : 'amber'}" style="font-weight:700"><i class="fa-solid fa-hourglass-end"></i> ${esc(x.l)} ${daysTo(x.d) < 0 ? 'منتهي' : `ينتهي خلال ${daysTo(x.d)} يوم`}</div>`).join('')}
    ${(miss.length || !yes(f.signClient)) ? `<div class="frow" style="justify-content:space-between"><span class="small ${fdNeedsRemind(f) && fdLastRemind(f) ? 'red' : 'muted'}">${fdLastRemind(f) ? `آخر تذكير منذ ${fdRemindAge(f)} يوم (${(f.reminders || []).length} مرة)` : 'لم يُرسل تذكير بعد'}</span>${canEditFolders() ? `<button class="btn line sm wa" data-fdwa="${esc(f._docId)}"><i class="fa-brands fa-whatsapp"></i> تذكير</button>` : ''}</div>` : ''}
  </div>`;
}
const fdFilesOf = k => { const f = FD.cur && FD.map.get(FD.cur); return Array.isArray(f?.files?.[k]) ? f.files[k] : []; };
const fdFileCount = f => Object.values(f?.files || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
function fdFilesHtml(k) {
  const list = fdFilesOf(k), ed = fdCanDocs(FD.cur ? FD.map.get(FD.cur) : null) || (!FD.cur && canEditFolders());
  return `<div class="fdfiles">${list.map((x, i) => `<div class="fdfile"><a href="${esc(x.url)}" target="_blank" rel="noopener" title="${esc(x.name)}"><i class="fa-solid ${/pdf/i.test(x.type || x.name) ? 'fa-file-pdf' : /image/i.test(x.type || '') ? 'fa-file-image' : 'fa-file-lines'}"></i> ${esc(x.name)}</a>${ed ? `<button type="button" class="iconbtn" data-fdfdel="${k}|${i}" title="إزالة"><i class="fa-solid fa-xmark"></i></button>` : ''}</div>`).join('')}
    ${ed && AI_DOCS.includes(k) && list.length ? `<button type="button" class="btn line sm" data-fdai="${k}|${list.length - 1}"><i class="fa-solid fa-wand-magic-sparkles"></i> مراجعة ذكية</button>` : ''}${fdAiHtml(k)}
    ${ed ? `<label class="btn line sm fdup"><i class="fa-solid fa-paperclip"></i> ${FD.cur ? 'إرفاق ملف' : 'احفظ الملف أولًا للإرفاق'}<input type="file" multiple data-fdup="${k}" ${FD.cur ? '' : 'disabled'} accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"></label>` : ''}</div>`;
}
const FD_BASIC = ['cr', 'vat', 'license', 'address', 'iban'];
function renderFdDocs() {
  const slot = ([k, l]) => { const v = FD.docs[k] || ''; return `<div class="fddoc"><b>${esc(l)}</b><div class="seg">${[['نعم', 'y', 'متوفر'], ['لا', 'n', 'ناقص'], ['لا يوجد', 'na', 'غير مطلوب']].map(([val, c, t]) => `<button type="button" class="${c} ${v === val ? 'on' : ''}" data-fddoc="${k}|${val}">${t}</button>`).join('')}</div>${fdFilesHtml(k)}</div>`; };
  const sec = (t, d, arr) => `<div class="fddoc" style="grid-column:1/-1;background:#f5f3fa;border:none"><b><i class="fa-solid ${t[0]}"></i> ${t[1]}</b><div class="small muted">${d}</div></div>` + arr.map(slot).join('');
  $('fdDocs').innerHTML = sec(['fa-id-card', 'الملف الأساسي — الأوراق الثبوتية'], 'السجل التجاري، الشهادة الضريبية، الترخيص، العنوان الوطني، الآيبان', FD_DOCS.filter(([k]) => FD_BASIC.includes(k)))
    + sec(['fa-layer-group', 'ملف البيانات الإضافية — بيانات العرض على المنصة'], 'الشعار، الخدمات والباقات والأسعار، الأطباء، وأي بيانات ستُرفع على المنصة', FD_DOCS.filter(([k]) => !FD_BASIC.includes(k))) + ''
    + `<div class="fddoc" style="grid-column:1/-1"><b>ملفات أخرى (عقد موقّع، قائمة خدمات، أسعار…)</b>${fdFilesHtml('other')}</div>`;
}
function renderFdSteps() {
  const f = FD.cur ? FD.map.get(FD.cur) : null, ed = fdCanDocs(f) || (!FD.cur && canEditFolders());
  const tmp = { steps: FD.steps }, s = fdStepState(tmp, FD.tgt), fmt = t => new Date(t).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
  $('fdStepsHint').textContent = s.tracked ? '' : '— يبدأ التتبع عند تسجيل «استلام الملف»';
  $('fdSteps').innerHTML = FD_STEPS.map(([k, l], i) => {
    const d = FD.steps[k], isCur = s.tracked && s.cur && s.cur[0] === k, days = Number(FD.tgt[k]);
    const info = d ? `<span class="muted small">${esc(d.by || '')} · ${esc(fmt(d.at))}</span>` : (isCur && s.due ? `<span class="small ${s.late ? 'red' : 'muted'}">${s.late ? 'متأخرة — ' : ''}المطلوب قبل ${esc(new Date(s.due).toLocaleDateString('ar-EG'))}</span>` : (days > 0 && i > 0 ? `<span class="muted small">المدة: ${days} يوم</span>` : ''));
    return `<div class="fdstep ${d ? 'done' : ''}" style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 8px;border:1px solid #e5e0f0;border-radius:8px;margin-bottom:4px"><div><b>${i + 1}. ${esc(l)}</b> ${info}</div>${ed ? `<button type="button" class="btn line sm" data-fdstep="${k}">${d ? 'تراجع' : 'تم'}</button>` : ''}</div>`;
  }).join('');
}
function renderFdExtra() {
  const f = FD.cur ? FD.map.get(FD.cur) : null, ed = !!f && fdCanDocs(f), when = t => new Date(t).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
  ['fdCtWay', 'fdCtNote', 'fdCtAdd', 'fdTkTitle', 'fdTkAdd'].forEach(i => { $(i).disabled = !ed; });
  const ct = (f?.contacts || []).slice(-10).reverse();
  $('fdCtList').innerHTML = !FD.cur ? '<div class="muted small">احفظ الملف أولًا لتسجيل التواصل</div>' : ct.length ? ct.map(x => `<div class="fdlog"><b>${esc(x.by || '')}</b> <span class="muted">${esc(when(x.at))} · ${esc(x.way || '')}</span><div>${esc(x.note || '')}</div></div>`).join('') : '<div class="muted small">لا يوجد تواصل مسجل بعد</div>';
  const tk = (f?.tickets || []).slice().reverse();
  $('fdTkList').innerHTML = !FD.cur ? '' : tk.length ? tk.map(t => `<div class="fdlog"><b>${esc(t.title)}</b> <span class="muted">${esc(t.by || '')} · ${esc(when(t.at))}</span>
    <div class="frow" style="gap:6px;margin-top:4px">${FD_TKS.map(([k, l]) => `<button type="button" class="btn ${t.status === k ? 'primary' : 'line'} sm" data-fdtk="${esc(t.id)}|${k}" ${ed ? '' : 'disabled'}>${l}</button>`).join('')}${t.status === 'done' && t.doneAt ? `<span class="small" style="color:var(--grn)">مدة الحل: ${esc(fdDur(t.doneAt - t.at))}</span>` : ''}</div></div>`).join('') : '<div class="muted small">لا توجد بلاغات</div>';
  const edh = fdCanDocs(f) || (!FD.cur && canEditFolders());
  $('fdHand').innerHTML = FD_HAND.map(([k, l]) => `<div class="frow" style="justify-content:space-between;margin:4px 0"><span>${esc(l)}</span><button type="button" class="btn ${FD.hand[k] ? 'primary' : 'line'} sm" data-fdhand="${k}" ${edh ? '' : 'disabled'}>${FD.hand[k] ? 'تم ✓' : 'لم يتم'}</button></div>`).join('');
}
async function fdPatch(patch, what) {
  const id = FD.cur, cur = id && FD.map.get(id); if (!cur || !fdCanDocs(cur)) return false;
  const rec = { ...patch, updatedAt: Date.now(), updatedBy: actor(), log: [...(cur.log || []), fdLogEntry(what)].slice(-200) };
  try { await withTimeout(setDoc(doc(col('clientFolders'), id), rec, { merge: true }), 12000, 'تأخر الحفظ'); FD.map.set(id, { ...cur, ...rec, _docId: id }); renderFdExtra(); renderFdLog(FD.map.get(id)); renderFolders(); return true; }
  catch (e) { toast(e.message, 'err'); return false; }
}
function renderFdLog(f) {
  const log = (f?.log || []).slice(-15).reverse();
  $('fdLog').innerHTML = log.length ? log.map(x => `<div class="fdlog"><b>${esc(x.by || '')}</b> <span class="muted">${esc(new Date(x.at).toLocaleString('ar-EG'))}</span><div>${esc(x.what || '')}</div></div>`).join('') : '<div class="muted small">لا يوجد سجل بعد</div>';
}
const fdLogEntry = what => ({ at: Date.now(), by: actor(), what });
async function fdUpload(k, files) {
  const id = FD.cur; if (!id || !files.length) return;
  const label = k === 'other' ? 'ملفات أخرى' : (FD_DOCS.find(x => x[0] === k) || [, k])[1];
  const msg = $('fdMsg'); msg.className = 'msg'; 
  try {
    const up = [];
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) throw new Error(`الملف ${file.name} أكبر من 20 ميجابايت`);
      msg.textContent = `جارٍ رفع ${file.name}…`;
      up.push({ ...(await uploadDoc(file, 'folder_' + id, k)), by: actor() });
    }
    const cur = FD.map.get(id) || {}; const files0 = { ...(cur.files || {}) }; files0[k] = [...(files0[k] || []), ...up];
    const patch = { files: files0, log: [...(cur.log || []), fdLogEntry(`إرفاق ${up.length} ملف في «${label}»`)], updatedAt: Date.now(), updatedBy: actor() };
    if (k !== 'other') { FD.docs[k] = 'نعم'; patch.docs = { ...(cur.docs || {}), [k]: 'نعم' }; }
    await withTimeout(setDoc(doc(col('clientFolders'), id), patch, { merge: true }), 15000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    FD.map.set(id, { ...cur, ...patch, _docId: id });
    msg.className = 'msg ok'; msg.textContent = `✓ تم رفع ${up.length} ملف${k !== 'other' ? ` وتم تعليم «${label}» كمتوفر` : ''}`;
    renderFdDocs(); renderFdLog(FD.map.get(id)); renderFolders();
  } catch (e) { msg.className = 'msg err'; msg.textContent = /unauthorized|permission/i.test(e.message || e.code || '') ? 'لا توجد صلاحية لرفع الملفات' : (e.message || 'تعذّر رفع الملف'); }
}
async function fdRemoveFile(k, i) {
  const id = FD.cur, cur = id && FD.map.get(id); if (!cur) return;
  const arr = [...(cur.files?.[k] || [])], x = arr[i]; if (!x || !confirm(`إزالة الملف «${x.name}» من ملف العميل؟`)) return;
  arr.splice(i, 1);
  const patch = { files: { ...(cur.files || {}), [k]: arr }, log: [...(cur.log || []), fdLogEntry(`إزالة الملف «${x.name}»`)], updatedAt: Date.now(), updatedBy: actor() };
  try { await withTimeout(setDoc(doc(col('clientFolders'), id), patch, { merge: true }), 12000, 'تأخر الحفظ'); FD.map.set(id, { ...cur, ...patch, _docId: id }); renderFdDocs(); renderFdLog(FD.map.get(id)); renderFolders(); }
  catch (e) { toast(e.message, 'err'); }
}
function openFolder(id) {
  const f = id ? FD.map.get(id) : null; FD.cur = f ? f._docId : null; FD.docs = { ...(f?.docs || {}) }; FD.steps = JSON.parse(JSON.stringify(f?.steps || {})); FD.hand = { ...(f?.hand || {}) };
  const ro = !canEditFolders();
  $('fdTitle').innerHTML = `<i class="fa-solid fa-folder-open"></i> ${f ? esc(f.clientName) : 'ملف عميل جديد'}`;
  const set = (i, v) => { $(i).value = v || ''; };
  set('fdName', f?.clientName); set('fdCenter', f?.centerName); set('fdOwner', f?.ownerName); set('fdPhone', f?.ownerPhone); set('fdAgent', f?.agent);
  $('fdContract').value = f?.contractStatus === 'مكتمل' ? 'مكتمل' : 'غير مكتمل'; set('fdSentAt', f?.contractSentAt); set('fdSignC', f?.signClient); set('fdSignM', f?.signMgmt);
  $('fdUpload').innerHTML = FD_UP.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join(''); $('fdUpload').value = f?.uploadStatus || 'none';
  $('fdDash').value = f?.dashboard === 'تم' ? 'تم' : ''; set('fdStatus', f?.clientStatus); set('fdLast', f?.lastUpdate); set('fdFile', f?.file); set('fdNotes', f?.notes);
  { const cur = String(f?.specialty || '').trim(); $('fdSpec1').innerHTML = '<option value="">— اختر التخصص —</option>' + [...new Set([...FD_SPECS, ...(cur ? [cur] : [])])].map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); $('fdSpec1').value = cur; }
  $('fdAgentList').innerHTML = state.employees.map(e => `<option value="${esc(e.name)}">`).join('');
  const link = /^https?:\/\//i.test(f?.file || '') ? ` · <a href="${esc(f.file)}" target="_blank" rel="noopener"><i class="fa-brands fa-google-drive"></i> فتح الملف</a>` : '';
  $('fdMeta').innerHTML = f ? `${f.updatedBy ? `آخر تعديل بواسطة ${esc(f.updatedBy)}` : ''}${f.updatedAt ? ` في ${esc(new Date(f.updatedAt).toLocaleString('ar-EG'))}` : ''}${link}` : '';
  $('fdDel').classList.toggle('hidden', !f || !canDeleteFiles());
  $('fdMeet').classList.toggle('hidden', !f || !feat('meetings'));
  $('fdRemind').classList.toggle('hidden', !f || !canEditFolders() || !(fdNeeded(f).some(([k]) => fdMissing(f, k)) || !yes(f.signClient)));
  $('fdSave').classList.toggle('hidden', ro && !fdCanDocs(f));
  $('fdModal').querySelectorAll('input,select,textarea').forEach(x => { x.disabled = ro; });
  if (ro && fdCanDocs(f)) ['fdBlock', 'fdBlockNote'].forEach(i => { $(i).disabled = false; });
  { const cur = f?.block?.reason || ''; $('fdBlock').innerHTML = '<option value="">— غير متعطل —</option>' + [...new Set([...FD_BLOCKS, ...(cur ? [cur] : [])])].map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); $('fdBlock').value = cur; set('fdBlockNote', f?.block?.note); }
  $('fdCtWay').innerHTML = FD_WAYS.map(w => `<option>${w}</option>`).join(''); $('fdCtNote').value = ''; $('fdTkTitle').value = ''; $('fdReadyOut').innerHTML = '';
  renderFdSteps(); renderFdExtra();
  $('fdMsg').textContent = ''; renderFdDocs(); renderFdLog(f);
  $('fdModal').classList.remove('hidden');
}
function fdDiff(a, b) {
  const out = [], L = { contractStatus: 'حالة العقد', signClient: 'توقيع العميل', signMgmt: 'توقيع الإدارة', dashboard: 'الداش بورد', agent: 'الموظف المسؤول', specialty: 'التخصص', clientStatus: 'حالة العميل', lastUpdate: 'آخر تحديث' };
  if (a.uploadStatus !== b.uploadStatus) out.push(`حالة الرفع: ${fdUpLabel(b.uploadStatus)}`);
  for (const [k, l] of Object.entries(L)) if (String(a[k] || '') !== String(b[k] || '')) out.push(k === 'clientStatus' || k === 'lastUpdate' ? `تحديث ${l}` : `${l}: ${b[k] || '—'}`);
  for (const [k, l] of FD_DOCS) if (String(a.docs?.[k] || '') !== String(b.docs?.[k] || '')) out.push(`${l}: ${b.docs?.[k] === 'نعم' ? 'متوفر' : b.docs?.[k] === 'لا' ? 'ناقص' : b.docs?.[k] === 'لا يوجد' ? 'غير مطلوب' : '—'}`);
  for (const [k, l] of FD_STEPS) { const x = a.steps?.[k]?.at, y = b.steps?.[k]?.at; if (!x && y) out.push(`خطوة «${l}»: تمت`); else if (x && !y) out.push(`خطوة «${l}»: تراجع`); }
  if (String(a.block?.reason || '') !== String(b.block?.reason || '')) out.push(b.block?.reason ? `تعطّل الملف: ${b.block.reason}${b.block.note ? ' — ' + b.block.note : ''}` : 'زال التعطّل');
  return out.length ? out.join(' · ') : 'تعديل البيانات';
}
async function saveFolder() {
  const msg = $('fdMsg'); msg.className = 'msg err';
  const name = $('fdName').value.trim(); if (!name) { msg.textContent = 'يرجى كتابة اسم العميل'; return; }
  const dup = fdLive().find(x => x._docId !== FD.cur && normName(x.clientName) === normName(name) && normName(x.centerName) === normName($('fdCenter').value));
  if (dup && !confirm('يوجد ملف آخر بنفس اسم العميل. هل تريد الحفظ على أي حال؟')) return;
  const old = FD.cur ? FD.map.get(FD.cur) : null, id = FD.cur || ('fd_' + Date.now());
  const rec = { ...(old ? (({ _docId, _syncAt, ...r }) => r)(old) : { id, no: String(Math.max(0, ...fdLive().map(x => +x.no || 0)) + 1), createdAt: Date.now(), createdBy: actor() }),
    clientName: name, centerName: $('fdCenter').value.trim(), specialty: $('fdSpec1').value.trim(), ownerName: $('fdOwner').value.trim(), ownerPhone: $('fdPhone').value.trim(), agent: $('fdAgent').value.trim(),
    contractStatus: $('fdContract').value, contractSentAt: $('fdSentAt').value.trim(), signClient: $('fdSignC').value, signMgmt: $('fdSignM').value,
    docs: { ...FD.docs }, uploadStatus: $('fdUpload').value, dashboard: $('fdDash').value, clientStatus: $('fdStatus').value.trim(), lastUpdate: $('fdLast').value.trim(), file: $('fdFile').value.trim(), notes: $('fdNotes').value.trim(),
    steps: FD.steps, hand: FD.hand, block: $('fdBlock').value ? { reason: $('fdBlock').value, note: $('fdBlockNote').value.trim(), at: (old?.block?.reason === $('fdBlock').value ? old.block.at : Date.now()), by: (old?.block?.reason === $('fdBlock').value ? old.block.by : actor()) } : null,
    updatedAt: Date.now(), updatedBy: actor() };
  if (rec.block?.reason === 'أخرى' && !rec.block.note) { msg.textContent = 'اكتب تفاصيل سبب التعطّل عند اختيار «أخرى»'; return; }
  rec.log = [...(old?.log || []), fdLogEntry(old ? fdDiff(old, rec) : 'إنشاء ملف العميل')].slice(-200);
  if (old && rec.uploadStatus === 'done' && old.uploadStatus !== 'done') rec.uploadDoneAt = Date.now();
  if (old && rec.contractStatus === 'مكتمل' && old.contractStatus !== 'مكتمل') rec.contractDoneAt = Date.now();
  $('fdSave').disabled = true;
  try {
    await withTimeout(setDoc(doc(col('clientFolders'), id), rec), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    FD.map.set(id, { ...rec, _docId: id }); $('fdModal').classList.add('hidden'); toast('✓ تم حفظ ملف العميل', 'ok'); renderFolders();
  } catch (e) { msg.textContent = /permission/i.test(e.message) ? 'لا توجد صلاحية للحفظ، يرجى التواصل مع المدير' : e.message; } finally { $('fdSave').disabled = false; }
}
async function deleteFolder() {
  const f = FD.cur && FD.map.get(FD.cur); if (!f || !canDeleteFiles()) return;
  if (!confirm(`هل تريد حذف ملف «${f.clientName}»؟`)) return;
  try { await withTimeout(setDoc(doc(col('clientFolders'), f._docId), { deletedAt: Date.now(), deletedBy: actor() }, { merge: true }), 12000, 'تأخر الحذف'); f.deletedAt = Date.now(); $('fdModal').classList.add('hidden'); toast('✓ تم حذف الملف', 'ok'); renderFolders(); }
  catch (e) { toast(e.message, 'err'); }
}
// قراءة البيانات المنسوخة من Google Sheets (مفصولة بـ Tab، والخلايا متعددة الأسطر بين علامات تنصيص)
function parseTsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}
const FD_COLS = { no: ['رقم'], clientName: ['اسم العميل'], centerName: ['اسم المركز'], specialty: ['التخصص'], ownerName: ['المسؤول', 'المسئول'], agent: ['الموظف المسئول', 'الموظف المسؤول'], ownerPhone: ['رقم المسئول', 'رقم المسؤول'], clientStatus: ['حالة العميل'], contractStatus: ['حالة العقد'], contractSentAt: ['تاريخ إرسال العقد'], signClient: ['توقيع العميل'], signMgmt: ['توقيع الإدارة'], d_cr: ['السجل التجاري'], d_vat: ['الشهادة الضريبية'], d_license: ['الترخيص'], d_address: ['العنوان الوطني'], d_iban: ['الآيبان', 'الايبان'], d_logo: ['اللوجو'], d_media: ['صور الباقات والعروض والمنتجات'], d_doctors: ['صور الأطباء', 'صور الاطباء'], uploadStatus: ['رفع على النظام بالكامل'], lastUpdate: ['آخر تحديث', 'اخر تحديث'], dashboard: ['تسليم الداش بورد'], file: ['الملف'], notes: ['ملاحظات'] };
const upKey = v => { const s = normName(v); if (!s || s.includes('لم')) return 'none'; if (s.includes('جاري')) return 'progress'; if (s.includes('اساسي')) return 'basic'; if (s === 'تم' || s.includes('تم')) return 'done'; return 'none'; };
const ynv = v => { const s = normName(v); if (!s) return ''; if (s.startsWith('نعم')) return 'نعم'; if (s.includes('لا يوجد')) return 'لا يوجد'; if (s.startsWith('لا')) return 'لا'; return ''; };
function fdParseImport(text) {
  const rows = parseTsv(text); const hi = rows.findIndex(r => r.some(c => normName(c) === normName('اسم العميل')));
  if (hi < 0) throw new Error('لم يتم العثور على صف العناوين (اسم العميل). يرجى نسخ الورقة كاملة مع العناوين');
  const head = rows[hi].map(c => normName(c)), idx = {};
  for (const [k, names] of Object.entries(FD_COLS)) { const i = head.findIndex(h => names.some(n => h === normName(n))); if (i >= 0) idx[k] = i; }
  // «المسؤول» ممكن يطابق «الموظف المسئول» بالغلط — نتأكد إنه عمود مختلف
  if (idx.ownerName === idx.agent) delete idx.ownerName;
  const get = (r, k) => idx[k] == null ? '' : String(r[idx[k]] || '').trim();
  return rows.slice(hi + 1).filter(r => get(r, 'clientName')).map(r => ({
    no: get(r, 'no'), clientName: get(r, 'clientName'), centerName: get(r, 'centerName'), specialty: fdCanonSpec(get(r, 'specialty')), ownerName: get(r, 'ownerName'), agent: get(r, 'agent'), ownerPhone: get(r, 'ownerPhone'),
    clientStatus: get(r, 'clientStatus'), contractStatus: normName(get(r, 'contractStatus')) === normName('مكتمل') ? 'مكتمل' : 'غير مكتمل', contractSentAt: get(r, 'contractSentAt'), signClient: ynv(get(r, 'signClient')), signMgmt: ynv(get(r, 'signMgmt')),
    docs: Object.fromEntries(FD_DOCS.map(([k]) => [k, ynv(get(r, 'd_' + k))])), uploadStatus: upKey(get(r, 'uploadStatus')), lastUpdate: get(r, 'lastUpdate'), dashboard: normName(get(r, 'dashboard')).startsWith('تم') ? 'تم' : '', file: get(r, 'file'), notes: get(r, 'notes')
  }));
}
function fdImpPreview() {
  const t = $('fdImpText').value; if (!t.trim()) { $('fdImpPrev').textContent = ''; return; }
  try { const l = fdParseImport(t); const ex = l.filter(r => fdLive().some(x => normName(x.clientName) === normName(r.clientName) && normName(x.centerName) === normName(r.centerName))).length; $('fdImpPrev').textContent = `تمت قراءة ${l.length} عميل — منهم ${ex} موجودون مسبقًا.`; }
  catch (e) { $('fdImpPrev').textContent = e.message; }
}
async function fdDoImport() {
  const msg = $('fdImpMsg'); msg.className = 'msg err';
  let list; try { list = fdParseImport($('fdImpText').value); } catch (e) { msg.textContent = e.message; return; }
  if (!list.length) { msg.textContent = 'لا توجد بيانات للاستيراد'; return; }
  const upd = $('fdImpUpd').checked, me = actor(); let added = 0, updated = 0, skipped = 0, failed = 0;
  $('fdImpGo').disabled = true;
  for (const r of list) {
    const ex = fdLive().find(x => normName(x.clientName) === normName(r.clientName) && normName(x.centerName) === normName(r.centerName));
    if (ex && !upd) { skipped++; continue; }
    const id = ex?._docId || ('fd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
    const rec = ex ? { ...(({ _docId, _syncAt, ...x }) => x)(ex), ...r, updatedAt: Date.now(), updatedBy: me } : { id, ...r, createdAt: Date.now(), createdBy: me, source: 'sheet', updatedAt: Date.now(), updatedBy: me };
    try { await withTimeout(setDoc(doc(col('clientFolders'), id), rec), 12000, 'تأخر الحفظ'); FD.map.set(id, { ...rec, _docId: id }); ex ? updated++ : added++; msg.className = 'msg'; msg.textContent = `جاري الاستيراد… ${added + updated} من ${list.length}`; }
    catch (e) { failed++; if (failed === 1 && /permission/i.test(e.message)) { msg.className = 'msg err'; msg.textContent = 'لا توجد صلاحية للحفظ في قاعدة البيانات'; break; } }
  }
  $('fdImpGo').disabled = false;
  msg.className = failed ? 'msg err' : 'msg ok';
  msg.textContent = `✓ تمت إضافة ${added} وتحديث ${updated} وتخطي ${skipped}${failed ? ` وتعذّر حفظ ${failed}` : ''}`;
  renderFolders();
}

// ---------- (2) تذكير النواقص بالواتساب ----------
const FD_REMIND_DAYS = 3;
const waPhone = v => { const all = String(v || '').split(/[-–,/|]| و /).map(digits).filter(Boolean); const pick = all.find(d => /^(9665|05|5)\d{8}$/.test(d)) || all[0] || ''; let d = pick; if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('9660')) d = '966' + d.slice(4); if (d.startsWith('05')) d = '966' + d.slice(1); else if (/^5\d{8}$/.test(d)) d = '966' + d; return d; };
const fdLastRemind = f => Math.max(0, ...(f.reminders || []).map(r => r.at || 0));
const fdNeedsRemind = f => { const miss = fdNeeded(f).some(([k]) => fdMissing(f, k)) || !yes(f.signClient); if (!miss) return false; const l = fdLastRemind(f); return !l || Date.now() - l > FD_REMIND_DAYS * 864e5; };
const fdRemindAge = f => { const l = fdLastRemind(f); return l ? Math.floor((Date.now() - l) / 864e5) : null; };
function fdRemindText(f) {
  const miss = fdNeeded(f).filter(([k]) => fdMissing(f, k)).map(([, l]) => l);
  const name = String(f.centerName || f.clientName || '').trim();
  const lines = [`السادة/ ${name} المحترمين،`, 'السلام عليكم ورحمة الله وبركاته،', '', 'نشكر لكم انضمامكم إلى منصة نبضي. ولاستكمال ملفكم وتفعيل خدماتكم على المنصة، نأمل التكرم بتزويدنا بما يلي:'];
  if (!yes(f.signClient)) lines.push('• توقيع العقد وإعادة إرساله');
  miss.forEach(m => lines.push('• ' + m));
  lines.push('', 'ويمكنكم إرسالها عبر هذه المحادثة، ونحن في خدمتكم لأي استفسار.', '', 'مع خالص التحية،', 'فريق الدعم الفني — منصة نبضي');
  return lines.join('\n');
}
async function fdRemind(id) {
  const f = FD.map.get(id); if (!f) return;
  const ph = waPhone(f.ownerPhone);
  if (!ph || ph.length < 11) { toast('لا يوجد رقم جوال صالح للواتساب في ملف هذا العميل', 'err'); return; }
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(fdRemindText(f))}`, '_blank', 'noopener');
  const r = { at: Date.now(), by: actor() };
  const patch = { reminders: [...(f.reminders || []), r].slice(-50), log: [...(f.log || []), fdLogEntry('إرسال تذكير بالنواقص عبر واتساب')], updatedAt: Date.now(), updatedBy: actor() };
  try { await withTimeout(setDoc(doc(col('clientFolders'), id), patch, { merge: true }), 12000, 'تأخر الحفظ'); FD.map.set(id, { ...f, ...patch }); renderFolders(); if (FD.cur === id) renderFdLog(FD.map.get(id)); }
  catch (e) { toast('تم فتح الواتساب، لكن تعذّر تسجيل التذكير', 'err'); }
}

// ---------- (3) ربط المبيعات بالدعم ----------
const FD_FROM_STAGE = 'توقيع العقد';
const CLIENT_DOC_MAP = { docCr: 'cr', docVat: 'vat', docIban: 'iban' };
async function fdFindForClient(c) {
  const out = [];
  try { (await getDocs(query(col('clientFolders'), where('clientId', '==', c.id)))).forEach(d => { const x = d.data(); if (!x.deletedAt) out.push({ ...x, _docId: d.id }); }); } catch (e) {}
  if (!out.length && c.name) { try { (await getDocs(query(col('clientFolders'), where('clientName', '==', String(c.name).trim())))).forEach(d => { const x = d.data(); if (!x.deletedAt) out.push({ ...x, _docId: d.id }); }); } catch (e) {} }
  return out[0] || null;
}
async function fdEnsureFromClient(c, stage, k) {
  try {
    if (!c || (!k && STAGES.indexOf(normStage(stage)) < STAGES.indexOf(FD_FROM_STAGE))) return;
    const ex = await fdFindForClient(c);
    if (ex) {
      const up = {}; if (!ex.clientId) up.clientId = c.id;
      if (c.supportPackage?.driveLink && !ex.file) up.file = c.supportPackage.driveLink;
      if (k && !yes(ex.signMgmt)) { up.signMgmt = 'نعم'; up.log = [...(ex.log || []), { at: Date.now(), by: 'نظام العقود', what: `اعتماد العقد ${k.no} من نبضي` }]; }
      if (k && !ex.contractNo) { up.contractNo = k.no; up.contractPdf = k.url || ''; }
      if (Object.keys(up).length) await setDoc(doc(col('clientFolders'), ex._docId), up, { merge: true });
      return;
    }
    const id = 'fd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), now = Date.now();
    const docs = {}, files = {};
    for (const [ck, fk] of Object.entries(CLIENT_DOC_MAP)) { const d = c.docs?.[ck]; if (d?.url) { docs[fk] = 'نعم'; files[fk] = [{ ...d, by: c.addedBy || '' }]; } }
    const rec = { id, clientId: c.id, no: '', clientName: String(c.name || '').trim(), centerName: String(c.contractTradeName || c.name || '').trim(), specialty: fdCanonSpec(c.specialty), ownerName: c.contactPerson || '', ownerPhone: c.phone || '', agent: c.addedBy || actor(),
      contractStatus: 'غير مكتمل', contractSentAt: k ? String(k.approvedAt || k.created || '').slice(0, 10) : '', signClient: k ? '' : 'نعم', signMgmt: k ? 'نعم' : '', contractNo: k ? k.no : '', contractPdf: k ? (k.url || '') : '', docs, files, uploadStatus: 'none', dashboard: '', clientStatus: k ? 'تم اعتماد العقد من نبضي — بانتظار توقيع العميل واستكمال المستندات' : 'تم توقيع العقد من العميل — بانتظار استكمال المستندات', lastUpdate: '', file: c.supportPackage?.driveLink || '', notes: '',
      source: 'sales', createdAt: now, createdBy: actor(), updatedAt: now, updatedBy: actor(), log: [{ at: now, by: 'النظام', what: k ? `إنشاء الملف تلقائيًا بعد اعتماد العقد ${k.no} من نبضي` : `إنشاء الملف تلقائيًا من المبيعات بعد «${FD_FROM_STAGE}»` }] };
    await setDoc(doc(col('clientFolders'), id), rec);
    if (FD.unsub) FD.map.set(id, { ...rec, _docId: id });
    toast('✓ تم إنشاء ملف العميل لدى الدعم الفني تلقائيًا', 'ok');
  } catch (e) { /* لا نوقف عمل المبيعات لو فشل الإنشاء */ }
}
function supClientBox(c) {
  const box = $('clientSupBox'); if (!box) return;
  const p = liveProjects().find(x => x.clientId === c.id); if (!p) { box.innerHTML = ''; return; }
  const ret = p.handoffStatus === 'مرتجع لخدمات العملاء';
  box.innerHTML = `<div class="fdbox" style="margin-top:8px"><div><b><i class="fa-solid fa-headset"></i> حالة الملف لدى الدعم الفني:</b> <span class="hs ${HS[p.handoffStatus] || 'wait'}">${esc(p.handoffStatus || '—')}</span></div>
    ${ret ? `<div class="small" style="color:#991b1b;background:#fef2f2;border-radius:8px;padding:6px 8px;margin-top:6px;white-space:pre-wrap"><b>سبب الإعادة:</b> ${esc(p.returnedReason || '—')}${p.returnedBy ? ` — ${esc(p.returnedBy)}` : ''}</div><button class="btn primary sm" id="supResend" style="margin-top:6px"><i class="fa-solid fa-paper-plane"></i> استكمال البيانات وإعادة الإرسال</button>` : ''}</div>`;
  if (ret && $('supResend')) $('supResend').onclick = () => openHandoff(c);
}
async function fdClientBox(c) {
  const box = $('clientFolderBox'); if (!box) return;
  const f = await fdFindForClient(c);
  if (!$('clientFolderBox') || $('clientFolderBox') !== box) return;
  if (!f) { box.innerHTML = STAGES.indexOf(normStage(c.stage)) >= STAGES.indexOf(FD_FROM_STAGE) ? '<div class="small muted"><i class="fa-solid fa-folder"></i> لا يوجد ملف لدى الدعم الفني بعد</div>' : ''; return; }
  const need = fdNeeded(f), done = fdDoneDocs(f), miss = need.filter(([k]) => fdMissing(f, k)).map(([, l]) => l);
  FD.map.set(f._docId, { ...(FD.map.get(f._docId) || {}), ...f });
  box.innerHTML = `<div class="fdbox"><div><b><i class="fa-solid fa-folder-open"></i> ملف العميل</b> <button class="btn primary sm" data-fdopen="${esc(f._docId)}"><i class="fa-solid fa-folder-open"></i> فتح الملف واستكمال البيانات</button> <span class="hs ${fdComplete(f) ? 'done' : 'wait'}">العقد: ${esc(f.contractStatus || '')}</span> <span class="hs sent">${esc(fdUpLabel(f.uploadStatus))}</span></div>
    <div class="prog" style="width:100%"><i style="width:${pct(done, need.length)}%"></i></div><div class="small muted">المستندات: ${done} من ${need.length}${!yes(f.signClient) ? ' · بانتظار توقيع العميل' : ''}</div>
    ${miss.length ? `<div class="small"><b class="red">المطلوب من العميل:</b> ${esc(miss.join('، '))}</div>` : '<div class="small" style="color:var(--grn);font-weight:700">جميع المستندات مكتملة</div>'}</div>`;
}

// ---------- (4) مراجعة Claude للمستندات ----------
const AI_URL = 'https://script.google.com/macros/s/AKfycbz9PeKsCkoi1Ep7s09Wj53R2eYDeyEowCZ_lvkIi1H6Y8G_ROLyR1k0dAL1w3XtAB1p/exec';
const AI_DOCS = ['cr', 'vat', 'license', 'address', 'iban'];
const fdExpiry = f => Object.entries(f.ai || {}).map(([k, a]) => ({ k, l: (FD_DOCS.find(x => x[0] === k) || [, k])[1], d: a?.expiryDate })).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d || ''));
const daysTo = d => Math.round((new Date(d + 'T12:00:00Z') - new Date(cairoDate() + 'T12:00:00Z')) / 864e5);
const fdExpSoon = f => fdExpiry(f).filter(x => daysTo(x.d) <= 30);
async function fdAiReview(k, i) {
  const id = FD.cur, f = id && FD.map.get(id), file = f?.files?.[k]?.[i];
  if (!file) return;
  const msg = $('fdMsg');
  if (!AI_URL) { msg.className = 'msg err'; msg.textContent = 'خدمة المراجعة الذكية لم تُفعّل بعد'; return; }
  msg.className = 'msg'; msg.textContent = `جارٍ مراجعة «${file.name}» بواسطة Claude…`;
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'review', idToken, fileUrl: file.url, mimeType: file.type || '', docKey: k, docLabel: (FD_DOCS.find(x => x[0] === k) || [, k])[1], clientName: f.clientName, centerName: f.centerName }) }).then(r => r.json()), 90000, 'استغرقت المراجعة وقتًا أطول من المتوقع');
    if (!res.ok) throw new Error(res.error || 'تعذّرت المراجعة');
    const a = { ...res.result, at: Date.now(), by: actor(), fileName: file.name };
    const cur = FD.map.get(id);
    const patch = { ai: { ...(cur.ai || {}), [k]: a }, log: [...(cur.log || []), fdLogEntry(`مراجعة ذكية لـ«${file.name}»${a.expiryDate ? ` — ينتهي في ${a.expiryDate}` : ''}`)], updatedAt: Date.now(), updatedBy: actor() };
    await withTimeout(setDoc(doc(col('clientFolders'), id), patch, { merge: true }), 12000, 'تأخر الحفظ');
    FD.map.set(id, { ...cur, ...patch }); renderFdDocs(); renderFdLog(FD.map.get(id)); renderFolders();
    msg.className = a.problems?.length ? 'msg err' : 'msg ok'; msg.textContent = a.problems?.length ? `⚠ ملاحظات: ${a.problems.join(' · ')}` : '✓ تمت المراجعة ولا توجد ملاحظات';
  } catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
}
function fdAiHtml(k) {
  const f = FD.cur && FD.map.get(FD.cur), a = f?.ai?.[k]; if (!a) return '';
  const exp = a.expiryDate ? daysTo(a.expiryDate) : null;
  return `<div class="fdai"><b><i class="fa-solid fa-wand-magic-sparkles"></i> مراجعة Claude</b>
    ${a.entityName ? `<div>الاسم: ${esc(a.entityName)} ${a.nameMatches === false ? '<b class="red">(غير مطابق لاسم العميل)</b>' : a.nameMatches ? '<span style="color:var(--grn)">✓ مطابق</span>' : ''}</div>` : ''}
    ${a.number ? `<div>الرقم: <b dir="ltr">${esc(a.number)}</b></div>` : ''}
    ${a.expiryDate ? `<div>تاريخ الانتهاء: <b class="${exp < 0 ? 'red' : exp <= 30 ? 'amber' : ''}">${esc(fmtDate(a.expiryDate))}</b> ${exp < 0 ? '<b class="red">— منتهي</b>' : exp <= 30 ? `<b class="amber">— باقي ${exp} يوم</b>` : ''}</div>` : ''}
    ${(a.problems || []).length ? `<div class="red">⚠ ${esc(a.problems.join(' · '))}</div>` : ''}</div>`;
}

function fdExcel() {
  const list = fdFiltered(fdLive()).sort((a, b) => (+a.no || 1e9) - (+b.no || 1e9));
  const cols = ['رقم', 'اسم العميل', 'اسم المركز', 'التخصص', 'المسؤول', 'الموظف المسؤول', 'رقم المسؤول', 'حالة العميل', 'حالة العقد', 'تاريخ إرسال العقد', 'توقيع العميل', 'توقيع الإدارة', ...FD_DOCS.map(x => x[1]), 'رفع على النظام', 'آخر تحديث', 'تسليم الداش بورد', 'الملف', 'ملاحظات'];
  const rows = list.map(f => [f.no, f.clientName, f.centerName, f.specialty, f.ownerName, f.agent, f.ownerPhone, f.clientStatus, f.contractStatus, f.contractSentAt, f.signClient, f.signMgmt, ...FD_DOCS.map(([k]) => f.docs?.[k] || ''), fdUpLabel(f.uploadStatus), f.lastUpdate, f.dashboard, f.file, f.notes]);
  const t = `<table border="1"><tr>${cols.map(c => `<th style="background:#5A3B8B;color:#fff">${esc(c)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(v => `<td style="mso-number-format:'\\@'">${esc(v || '')}</td>`).join('')}</tr>`).join('')}</table>`;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>ملفات العملاء</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body dir="rtl" style="font-family:Arial">${t}</body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' })); a.download = `ملفات-العملاء-${cairoDate()}.xls`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('supView').onclick = e => { const b = e.target.closest('button[data-v]'); if (b) setSupView(b.dataset.v); };
$('fdSearch').addEventListener('input', e => { FD.f.q = e.target.value; renderFolders(); });
$('fdSpecF').onchange = e => { FD.f.spec = e.target.value; renderFolders(); };
$('fdMissF').onchange = e => { FD.f.miss = e.target.value; renderFolders(); };
$('fdUpF').onchange = e => { FD.f.up = e.target.value; renderFolders(); };
$('fdClear').onclick = () => { FD.f = { q: '', spec: '', miss: '', up: '', stat: '' }; $('fdSearch').value = ''; renderFolders(); };
$('fdAdd').onclick = () => openFolder(null);
$('fdTidy').onclick = async () => { const b = $('fdTidy'); b.disabled = true; try { const n = await fdTidy(); toast(`✓ تم توحيد بيانات ${n} ملف`, 'ok'); } catch (e) { toast(e.message, 'err'); } finally { b.disabled = false; } };
$('fdSave').onclick = saveFolder;
$('fdTgt').onclick = () => { $('fdTgtBody').innerHTML = FD_STEPS.slice(1).map(([k, l]) => `<div class="frow" style="justify-content:space-between;margin:6px 0"><span>${esc(l)}</span><input type="number" min="0" step="1" data-tgt="${k}" value="${esc(FD.tgt[k] || '')}" style="width:90px" placeholder="أيام"></div>`).join(''); $('fdTgtMsg').textContent = ''; $('fdTgtModal').classList.remove('hidden'); };
$('fdTgtSave').onclick = async () => { const days = {}; $('fdTgtBody').querySelectorAll('[data-tgt]').forEach(i => { const n = Math.floor(Number(i.value)); if (n > 0) days[i.dataset.tgt] = n; });
  try { await withTimeout(setDoc(doc(col('settings'), 'supportSteps'), { id: 'supportSteps', days, updatedAt: Date.now(), updatedBy: actor() }), 10000, 'تأخر الحفظ'); FD.tgt = days; $('fdTgtModal').classList.add('hidden'); toast('✓ تم حفظ المدد', 'ok'); renderFolders(); }
  catch (e) { $('fdTgtMsg').className = 'msg err'; $('fdTgtMsg').textContent = e.message; } };
$('fdDel').onclick = deleteFolder;
$('fdMeet').onclick = () => { const f = FD.cur && FD.map.get(FD.cur); if (f) openMeetingFor({ name: f.clientName, phone: f.ownerPhone, contactPerson: f.ownerName, addedBy: f.agent }); };
if ($('dashMeet')) $('dashMeet').onclick = () => { window.open(MEETINGS_URL, '_blank', 'noopener'); };
$('fdXls').onclick = fdExcel;
$('fdImport').onclick = () => { $('fdImpText').value = ''; $('fdImpPrev').textContent = ''; $('fdImpMsg').textContent = ''; $('fdImpModal').classList.remove('hidden'); };
$('fdImpText').addEventListener('input', fdImpPreview);
$('fdImpGo').onclick = fdDoImport;
document.addEventListener('click', e => { const op = e.target.closest('#clientFolderBox [data-fdopen]'); if (op) openFolder(op.dataset.fdopen); });
$('supFolders').addEventListener('click', e => {
  const st = e.target.closest('[data-fdstat]'); if (st) { const k = st.dataset.fdstat; FD.f.stat = (k === 'all' || FD.f.stat === k) ? '' : k; renderFolders(); return; }
  const sp = e.target.closest('[data-fdspec]'); if (sp) { const k = sp.dataset.fdspec; FD.f.spec = FD.f.spec === k ? '' : k; renderFolders(); return; }
  const dl = e.target.closest('[data-fddel]'); if (dl) { e.stopPropagation(); FD.cur = dl.dataset.fddel; deleteFolder(); return; }
  const wa = e.target.closest('[data-fdwa]'); if (wa) { e.stopPropagation(); fdRemind(wa.dataset.fdwa); return; }
  const op = e.target.closest('[data-fdopen]'); if (op) openFolder(op.dataset.fdopen);
});
$('fdDocs').addEventListener('change', e => { const inp = e.target.closest('[data-fdup]'); if (inp) { const fl = [...inp.files]; inp.value = ''; fdUpload(inp.dataset.fdup, fl); } });
$('fdRepStaff').onclick = () => setSupView('acts');
$('saEmp').onchange = e => { SA.emp = e.target.value; renderActs(); }; $('saType').onchange = e => { SA.type = e.target.value; renderActs(); };
$('saRange').onchange = e => { SA.range = e.target.value; renderActs(); }; $('saFrom').onchange = e => { SA.from = e.target.value; renderActs(); }; $('saTo').onchange = e => { SA.to = e.target.value; renderActs(); };
$('saQ').oninput = e => { SA.q = e.target.value; renderActs(); }; $('saXls').onclick = saExcel;
$('saClear').onclick = () => { Object.assign(SA, { emp: '', type: '', range: 'month', from: '', to: '', q: '' }); $('saQ').value = ''; renderActs(); };
$('supActs').addEventListener('click', e => { const t = e.target.closest('[data-satype]'); if (t) { SA.type = t.dataset.satype; renderActs(); return; } const m = e.target.closest('[data-saemp]'); if (m) { SA.emp = SA.emp === m.dataset.saemp ? '' : m.dataset.saemp; renderActs(); } });
$('fdRep').onclick = () => { setTab('reports'); RP.type = 'folders'; const b = document.querySelector('#repTypes [data-rtype="folders"]'); if (b) b.click(); runReport(); };
$('fdDocs').addEventListener('click', e => { const ai = e.target.closest('[data-fdai]'); if (ai) { const [k, i] = ai.dataset.fdai.split('|'); fdAiReview(k, +i); return; } });
$('fdRemind').onclick = () => { if (FD.cur) fdRemind(FD.cur); };
$('fdDocs').addEventListener('click', e => { const rm = e.target.closest('[data-fdfdel]'); if (rm) { const [k, i] = rm.dataset.fdfdel.split('|'); fdRemoveFile(k, +i); return; } });
$('fdSteps').addEventListener('click', e => { const b = e.target.closest('[data-fdstep]'); if (!b) return; const k = b.dataset.fdstep;
  if (!FD.steps[k] && k === 'handover' && !fdHandOk(FD.hand)) { toast('أكّد بنود التسليم النهائي الثلاثة أولًا', 'err'); return; }
  if (FD.steps[k]) delete FD.steps[k]; else FD.steps[k] = { at: Date.now(), by: actor() };
  renderFdSteps(); });
$('fdCtAdd').onclick = async () => { const note = $('fdCtNote').value.trim(); if (!note) { toast('اكتب ما تم مع العميل', 'err'); return; } const cur = FD.map.get(FD.cur);
  if (await fdPatch({ contacts: [...(cur?.contacts || []), { at: Date.now(), by: actor(), way: $('fdCtWay').value, note }].slice(-200) }, `تواصل مع العميل (${$('fdCtWay').value})`)) $('fdCtNote').value = ''; };
$('fdTkAdd').onclick = async () => { const title = $('fdTkTitle').value.trim(); if (!title) { toast('اكتب وصف المشكلة', 'err'); return; } const cur = FD.map.get(FD.cur);
  if (await fdPatch({ tickets: [...(cur?.tickets || []), { id: 't' + Date.now(), at: Date.now(), by: actor(), title, status: 'new' }] }, `بلاغ جديد: ${title}`)) $('fdTkTitle').value = ''; };
$('fdTkList').addEventListener('click', async e => { const b = e.target.closest('[data-fdtk]'); if (!b) return; const [tid, st] = b.dataset.fdtk.split('|'), cur = FD.map.get(FD.cur); if (!cur) return;
  const list = (cur.tickets || []).map(t => t.id !== tid || t.status === st ? t : { ...t, status: st, doneAt: st === 'done' ? Date.now() : null, doneBy: st === 'done' ? actor() : null });
  const t = list.find(x => x.id === tid); await fdPatch({ tickets: list }, `بلاغ «${t?.title || ''}»: ${(FD_TKS.find(x => x[0] === st) || [])[1]}`); });
$('fdHand').addEventListener('click', e => { const b = e.target.closest('[data-fdhand]'); if (!b) return; const k = b.dataset.fdhand; FD.hand[k] = !FD.hand[k]; if (!fdHandOk(FD.hand) && FD.steps.handover) delete FD.steps.handover; renderFdExtra(); renderFdSteps(); });
$('fdReady').onclick = () => { const f = FD.cur ? FD.map.get(FD.cur) : null; if (!f) { $('fdReadyOut').innerHTML = '<span class="red">احفظ الملف أولًا ثم افحص جاهزيته</span>'; return; }
  const g = fdReadyGaps(f); $('fdReadyOut').innerHTML = g.length ? `<div style="background:#fff1f2;color:#9f1239;border-radius:8px;padding:8px"><b>الملف غير جاهز للإرسال. الناقص:</b><br>${g.map(x => '• ' + esc(x)).join('<br>')}</div>` : '<div style="background:#ecfdf5;color:#166534;border-radius:8px;padding:8px"><b>الملف جاهز للإرسال إلى المنصة ✓</b></div>'; };
$('fdDocs').addEventListener('click', e => { const b = e.target.closest('[data-fddoc]'); if (!b || !fdCanDocs(FD.map.get(FD.cur))) return; const [k, v] = b.dataset.fddoc.split('|'); FD.docs[k] = FD.docs[k] === v ? '' : v; renderFdDocs(); });


// ---------- الحركة المالية للعميل على نبضي (من «قيود نبضي المتكامل») ----------
const sar = n => `${Number(n || 0).toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ر.س`;
async function finClientBox(c) {
  const box = $('clientFinanceBox'); if (!box || !AI_URL || !feat('finance')) return;
  if (STAGES.indexOf(normStage(c.stage)) < STAGES.indexOf(FD_FROM_STAGE) && !finOf(c)) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="fdbox small muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ تحميل الحركة المالية…</div>';
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'finance', idToken, name: c.name, tradeName: c.contractTradeName || '' }) }).then(r => r.json()), 30000, 'تأخر التحميل');
    if ($('clientFinanceBox') !== box) return;
    if (!res.ok) throw new Error(res.error);
    const f = res.result;
    if (!f.found) { box.innerHTML = '<div class="fdbox small muted"><i class="fa-solid fa-sack-dollar"></i> لا توجد حجوزات مسجلة لهذا العميل على نبضي حتى الآن</div>'; return; }
    box.innerHTML = `<div class="fdbox" style="cursor:pointer" data-afin="${esc(c._docId)}"><b><i class="fa-solid fa-sack-dollar"></i> الحركة المالية على نبضي</b> <span class="small" style="color:var(--p2)">(اضغط لعرض كل الحجوزات)</span>
      <div class="finrow"><div><span>عدد الحجوزات</span><b>${f.count}</b></div><div><span>إجمالي المبيعات</span><b>${sar(f.sales)}</b></div><div><span>عمولة نبضي</span><b>${sar(f.commission)}</b></div><div><span>مستحق للمزود لم يُسدَّد</span><b class="${f.unpaid ? 'amber' : ''}">${sar(f.unpaid)}</b></div></div>
      <div class="small muted">أول حجز: ${esc(f.first ? fmtDate(f.first) : '—')} · آخر حجز: ${esc(f.last ? fmtDate(f.last) : '—')}</div>
      ${(f.vouchers || []).length ? `<div class="small">آخر سندات الصرف: ${f.vouchers.map(v => `${esc(v.no)} (${sar(v.net)} — ${esc(v.status)})`).join('، ')}</div>` : ''}</div>`;
  } catch (e) { if ($('clientFinanceBox') === box) box.innerHTML = `<div class="fdbox small muted">تعذّر تحميل الحركة المالية: ${esc(e.message || e)}</div>`; }
}


// ---------- فتح محادثة العميل في بيفاتيل (قراءة فقط) ----------
async function bvClientBox(c) {
  const box = $('clientBvBox'); if (!box || !AI_URL || !c.phone) return;
  box.innerHTML = `<button class="btn line sm" id="bvOpen"><i class="fa-solid fa-comments"></i> افتح محادثة العميل في بيفاتيل</button>`;
  $('bvOpen').onclick = async () => {
    const b = $('bvOpen'); b.disabled = true;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'bevatelLink', idToken, phone: c.phone }) }).then(r => r.json()), 30000, 'تأخر الرد');
      if (!res.ok) throw new Error(res.error);
      if (!res.result.found) { toast(res.result.reason || 'العميل غير مسجّل في بيفاتيل', 'err'); return; }
      window.open(res.result.url, '_blank', 'noopener');
    } catch (e) { toast('تعذّر فتح بيفاتيل: ' + (e.message || e), 'err'); } finally { b.disabled = false; }
  };
}

// ================= مركز «مطلوب الآن» — كل ما يحتاج تصرّفًا ظاهر مباشرة =================
const SI = s => STAGES.indexOf(normStage(s));
// أعلى مرحلة وصل لها العميل في رحلته (لا تتراجع بإجراء متابعة مثل مكالمة أو واتساب)
function jStage(c) {
  const h = (Array.isArray(c.stageHistory) ? c.stageHistory : []).map(x => normStage(typeof x === 'string' ? x : x?.stage));
  h.push(normStage(c.stage));
  return h.reduce((a, b) => STAGES.indexOf(b) > STAGES.indexOf(a) ? b : a, h[0] || STAGES[0]);
}
const jSI = c => STAGES.indexOf(jStage(c));
const daysSince = ms => ms ? Math.floor((Date.now() - ms) / 864e5) : null;
const stageAge = c => { const v = c.stageAt || c.stageUpdatedAt || c.updatedAt || c.createdAt; return daysSince(typeof v === 'number' ? v : Date.parse(v || '') || 0); };
const hasContractData = c => !!(String(c.contractCrNumber || '').trim() && String(c.contractVatNumber || '').trim());
// الحركة المالية لكل العملاء (تُحمّل مرة كل 10 دقائق)
const FIN = { map: new Map(), byName: new Map(), loaded: false, loading: null, unmatched: [], totals: null };
function loadFinanceAll(force) {
  if (!AI_URL || !auth.currentUser || auth.currentUser.isAnonymous || !feat('finance')) return Promise.resolve();
  if (FIN.loading && !force) return FIN.loading;
  FIN.loading = (async () => {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'financeAll', idToken }) }).then(r => r.json()), 30000, 'timeout');
      if (!res.ok) throw new Error(res.error);
      FIN.byName.clear(); (res.result.providers || []).forEach(p => FIN.byName.set(normName(p.prov), p));
      FIN.totals = res.result.totals; FIN.loaded = true; FIN.at = Date.now();
      refreshActionCenters();
    } catch (e) { FIN.err = e.message; }
    setTimeout(() => { FIN.loading = null; }, 10 * 60 * 1000);
  })();
  return FIN.loading;
}
function finOf(c) {
  if (!FIN.loaded) return null;
  // مطابقة تامة للاسم فقط (لا مطابقة جزئية) حتى لا تُنسب حركة مالية لعميل غير صاحبها
  for (const n of [c.contractTradeName, c.name].map(normName).filter(Boolean)) if (FIN.byName.has(n)) return FIN.byName.get(n);
  return null;
}
// ===== ربط برنامج الاجتماعات (قراءة فقط) =====
const MT = { meetings: [], briefs: [], held: null, scope: '', loaded: false, loading: null };
function loadMeetings(force) {
  if (!AI_URL || !auth.currentUser || auth.currentUser.isAnonymous || !(feat('meetings') || briefsOn())) return Promise.resolve();
  if (MT.loading && !force) return MT.loading;
  MT.loading = (async () => {
    try {
      if (!MTMAP.loaded) await loadMeetStaffMap();
      const idToken = await auth.currentUser.getIdToken();
      const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'meetingsAll', idToken }) }).then(r => r.json()), 30000, 'تأخر التحميل');
      if (!res.ok) throw new Error(res.error);
      MT.meetings = res.result.meetings || []; MT.briefs = res.result.briefs || []; MT.held = res.result.held || null; MT.scope = res.result.scope || ''; MT.loaded = true; MT.err = null;
      refreshActionCenters(); updateBell();
    } catch (e) { MT.err = e.message; try { renderBriefs(); } catch (e2) {} }
    setTimeout(() => { MT.loading = null; }, 5 * 60 * 1000);
  })();
  return MT.loading;
}
const nmExact = (a, b) => { a = normName(a); b = normName(b); return !!a && !!b && a === b; };
const nmMatch = (a, b) => { a = normName(a); b = normName(b); return !!a && !!b && (a === b || (Math.min(a.length, b.length) > 4 && (a.includes(b) || b.includes(a)))); };
function meetOf(c) {
  if (!MT.loaded) return { meetings: [], briefs: [] };
  const ph = digits(c.phone).slice(-9), names = [c.name, c.contractTradeName].filter(Boolean);
  const meetings = MT.meetings.filter(m => (ph.length === 9 && m.phone === ph) || names.some(n => nmExact(n, m.org)));
  const briefs = MT.briefs.filter(b => names.some(n => nmExact(n, b.client)) || meetings.some(m => briefOfMeeting(b, m)));
  return { meetings, briefs };
}
function meetClientOf(m, clients) { const ph = m.phone; return clients.find(c => (ph && ph.length === 9 && digits(c.phone).slice(-9) === ph) || nmExact(c.name, m.org) || nmExact(c.contractTradeName, m.org)); }
// دقائق اليوم لوقت مكتوب بالعربية مثل «10:00 صباحًا» أو «4:30 مساءً» (بتوقيت مصر)
function arTimeMin(t) {
  const m = String(t || '').match(/(\d{1,2})[:٫.](\d{2})/); if (!m) return null;
  let h = +m[1]; const mi = +m[2], s = String(t);
  if (/صباح|ص\b/.test(s)) { if (h === 12) h = 0; } else if (/ظهر/.test(s)) { if (h < 11) h += 12; } else if (/عصر|مساء|م\b/.test(s)) { if (h < 12) h += 12; }
  return h * 60 + mi;
}
// الاجتماع انتهى: موعده اليوم ومرّ وقت بدايته + مدته (أو ساعة إن لم تُحدد)
function briefOfMeeting(b, m) { const o = normName(m.org); return b.date === m.date && !!o && (nmExact(b.client, m.org) || (o.length > 4 && normName(b.title).includes(o))); }
function meetEnded(m) {
  if ((MT.held || MT.briefs).some(b => briefOfMeeting(b, m))) return true;
  const today = cairoDate(); if (m.date < today) return true; if (m.date > today) return false;
  const st = arTimeMin(m.timeEg); if (st == null) return false;
  const now = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }).format(new Date())) * 60 + new Date().getMinutes();
  return now > st + (Number(m.dur) || 60);
}
function myMeeting(m, team) { if (team && accessOf(state.me) !== 'employee') return true; const s = normName(m.staff), n = normName(state.me.name); return !!s && (n.startsWith(s) || n.split(' ')[0] === s.split(' ')[0]); }
function meetPanelHtml(clients, showOwner) {
  if (!feat('meetings')) return '';
  if (!MT.loaded) return MT.err ? `<div class="small muted" style="margin-bottom:8px">تعذّر تحميل الاجتماعات: ${esc(MT.err)}</div>` : '';
  const today = cairoDate(), tmr = cairoDate(new Date(Date.now() + 864e5)), old = cairoDate(new Date(Date.now() - 14 * 864e5));
  const mine = MT.meetings.filter(m => myMeeting(m, showOwner));
  const upcoming = mine.filter(m => (m.date === today || m.date === tmr) && !meetEnded(m) && !/ملغ/.test(m.status || '')).sort((a, b) => (a.date + a.timeEg).localeCompare(b.date + b.timeEg));
  const iMeet = SI('عقد اجتماع');
  const stale = mine.filter(m => m.date < today && m.date >= old && !/ملغ/.test(m.status || '')).map(m => ({ m, c: meetClientOf(m, clients) })).filter(x => x.c && !isLost(x.c) && SI(x.c.stage) < iMeet)
    .map(x => ({ ...x, held: (MT.held || MT.briefs).some(b => b.date === x.m.date && (nmMatch(b.client, x.m.org) || normName(b.title).includes(normName(x.m.org)))) }));
  const seen = new Set(), staleU = stale.filter(x => !seen.has(x.c._docId) && seen.add(x.c._docId));
  const mRow = m => { const c = meetClientOf(m, clients); return `<div class="acrow" ${c ? `data-aopen="${esc(c._docId)}"` : ''}><div><b>${esc(m.org)}</b> <span class="tag">${esc(m.type || 'اجتماع')}</span>${c && isLost(c) ? meetLostTag(m, [c]) : ''}${showOwner && m.staff ? ` <span class="muted small">· ${esc(m.staff)}</span>` : ''}<div class="small muted">${m.date === today ? 'اليوم' : 'غدًا'} ${esc(m.timeEg)} (مصر) · ${esc(m.timeSa)} (الرياض)${m.contact ? ' · ' + esc(m.contact) : ''}</div></div>${m.link ? `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(m.link)}" onclick="event.stopPropagation()"><i class="fa-solid fa-video"></i> دخول</a>` : ''}</div>`; };
  const sRow = x => `<div class="acrow" data-aopen="${esc(x.c._docId)}"><div><b>${esc(x.c.name)}</b>${showOwner && x.c.addedBy ? ` <span class="muted small">· ${esc(x.c.addedBy)}</span>` : ''}<div class="small muted">${x.held ? `<b style="color:#16a34a">انعقد</b> بتاريخ ${esc(x.m.date)} (يوجد بريف للاجتماع)` : `كان مجدولًا بتاريخ ${esc(x.m.date)} — <b class="amber">لم يُتأكد من انعقاده</b>`} · المرحلة الآن: ${esc(normStage(x.c.stage))}</div></div></div>`;
  return `<div class="acgrid" style="margin-bottom:10px">
    <div class="acbox" style="--c:#0891b2"><div class="acbox-h"><i class="fa-solid fa-calendar-check"></i> اجتماعات اليوم وغدًا <span class="pill">${upcoming.length}</span></div><div class="small muted">من برنامج اجتماعات نبضي</div><div class="aclist">${upcoming.length ? upcoming.map(mRow).join('') : '<div class="empty small">لا توجد اجتماعات</div>'}</div></div>
  </div>`;
}
// ===== حالة العقود من «نظام عقود نبضي» (قراءة فقط) =====
const CT = { list: [], loaded: false, loading: null };
function loadContracts(force) {
  if (!AI_URL || !auth.currentUser || auth.currentUser.isAnonymous || !feat('contract')) return Promise.resolve();
  if (CT.loading && !force) return CT.loading;
  CT.loading = (async () => {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'contractsAll', idToken }) }).then(r => r.json()), 30000, 'تأخر التحميل');
      if (!res.ok) throw new Error(res.error);
      CT.list = res.result.contracts || []; CT.loaded = true; CT.err = null; refreshActionCenters(); ctAutoStage();
    } catch (e) { CT.err = e.message; }
    setTimeout(() => { CT.loading = null; }, 2 * 60 * 1000);
  })();
  return CT.loading;
}
const ctApproved = k => /معتمد/.test(k.status) && !/غير/.test(k.status);
const ctRejected = k => /مرفوض|ملغ/.test(k.status);
function contractOf(c) {
  if (!CT.loaded) return null;
  const cr = digits(c.contractCrNumber || ''), names = [c.name, c.contractTradeName].filter(Boolean);
  const hits = CT.list.filter(k => (cr.length >= 8 && digits(k.crNo) === cr) || names.some(n => nmMatch(n, k.name) || nmMatch(n, k.trade)));
  return hits.length ? hits[hits.length - 1] : null;
}
function ctClientOf(k, clients) { return clients.find(c => (digits(c.contractCrNumber || '').length >= 8 && digits(c.contractCrNumber) === digits(k.crNo)) || nmMatch(c.name, k.name) || nmMatch(c.name, k.trade) || nmMatch(c.contractTradeName, k.name)); }
// عند اعتماد العقد: تُنقل مرحلة العميل تلقائيًا إلى «إرسال العقد» (مطابقة دقيقة فقط بالسجل التجاري أو الاسم)
function ctStrictClient(k, pool) {
  const cr = digits(k.crNo), nm = [k.name, k.trade].map(normName).filter(Boolean);
  return pool.find(c => (cr.length >= 8 && digits(c.contractCrNumber) === cr)) || pool.find(c => nm.includes(normName(c.name)) || (c.contractTradeName && nm.includes(normName(c.contractTradeName))));
}
const CT_FOLDER_DONE = new Set();
async function ctAutoStage() {
  return; // أُوقف: المطابقة بالاسم ربطت عقودًا بعملاء خطأ — لا تحديث تلقائي للمراحل أو الملفات
  if (!feat('contract')) return;
  const pool = [...new Map([...(all.clients ? all.clients : new Map()), ...state.clients]).values()].filter(c => !c.deletedAt);
  const target = SI('إرسال العقد');
  for (const k of CT.list.filter(ctApproved)) {
    const c = ctStrictClient(k, pool);
    if (c && !CT_FOLDER_DONE.has(k.no)) { CT_FOLDER_DONE.add(k.no); fdEnsureFromClient(c, null, k); }
    if (!c || c.contractNo === k.no || SI(c.stage) >= target) continue;
    const at = new Date().toISOString(), h = Array.isArray(c.stageHistory) ? c.stageHistory.slice() : [];
    h.push({ stage: 'إرسال العقد', at, by: 'نظام العقود', contractNo: k.no });
    const upd = { id: c.id, stage: 'إرسال العقد', stageHistory: h, stageUpdatedAt: at, updatedAt: Date.now(), contractNo: k.no, contractApprovedAt: k.approvedAt || '', contractPdf: k.url || '' };
    const docId = c._docId || c.id;
    try {
      await setDoc(doc(col('clients'), docId), upd, { merge: true });
      const m = { ...c, ...upd, _docId: docId };
      if (state.clients.has(docId)) state.clients.set(docId, m);
      if (all.clients && all.clients.has(docId)) all.clients.set(docId, m);
    } catch (e) {}
  }
  refreshActionCenters();
}
// ===== لوحة متابعة التعاقدات: من التوقيع حتى الرفع على المنصة =====
const PB = { loading: false };
function pbEnsure() {
  if (FD.map.size || PB.loading || !auth.currentUser || auth.currentUser.isAnonymous) return;
  PB.loading = true;
  getDocs(col('clientFolders')).then(sn => { sn.forEach(d => putDoc(FD.map, d)); refreshActionCenters(); }).catch(() => {}).finally(() => { PB.loading = false; });
}
function pbStage(f) {
  if (f.uploadStatus === 'done') return 'done';
  const m = yes(f.signMgmt), c = yes(f.signClient);
  if (m && !c) return 'sign';
  if (!m && !c) return 'none';
  return fdNeeded(f).some(([k]) => fdMissing(f, k)) ? 'docs' : 'upload';
}
const pbAge = f => { const d = arDate(f.contractSentAt) || (f.createdAt ? cairoDate(new Date(f.createdAt)) : ''); return d ? Math.max(0, Math.floor((Date.parse(cairoDate()) - Date.parse(d)) / 864e5)) : null; };
function pbSignText(f) {
  const name = String(f.centerName || f.clientName || '').trim();
  return [`السادة/ ${name} المحترمين،`, 'السلام عليكم ورحمة الله وبركاته،', '', 'نود إفادتكم بأن عقد انضمامكم إلى منصة نبضي قد اعتُمد وخُتم من جهتنا، ونأمل التكرم بتوقيعه وإعادة إرساله، إلى جانب المستندات المطلوبة، لنتمكن من تفعيل حسابكم وعرض خدماتكم على المنصة في أقرب وقت.', '', 'ونحن في خدمتكم لأي استفسار.', '', 'مع خالص التحية،', 'فريق منصة نبضي'].join('\n');
}
function pipeBoardHtml(team) {
  if (!feat('contract') || !state.me) return '';
  if (!FD.map.size) { pbEnsure(); return ''; }
  const seeAll = team && accessOf(state.me) !== 'employee';
  const shut = lostIds(), list = fdLive().filter(f => (seeAll || fdMine(f)) && !(f.clientId && shut.has(String(f.clientId))));
  if (!list.length) return '';
  const G = [
    { k: 'sign', t: 'موقّع من نبضي — بانتظار توقيع العميل', c: '#d97706', i: 'fa-signature', d: 'العقد معتمد من جهتنا ولم يوقّعه العميل بعد' },
    { k: 'docs', t: 'موقّع من الطرفين — البيانات لم تكتمل', c: '#dc2626', i: 'fa-file-circle-exclamation', d: 'وقّع العميل ولم تصل كل مستنداته' },
    { k: 'upload', t: 'البيانات مكتملة — لم تُرفع على المنصة', c: '#7c3aed', i: 'fa-cloud-arrow-up', d: 'جاهز للرفع لدى الدعم الفني' },
    { k: 'done', t: 'مرفوع بالكامل على المنصة', c: '#16a34a', i: 'fa-circle-check', d: 'تم التفعيل' }
  ].map(g => ({ ...g, list: list.filter(f => pbStage(f) === g.k).map(f => ({ f, age: pbAge(f) })).sort((a, b) => (b.age ?? -1) - (a.age ?? -1)) }));
  const row = (g, x) => { const f = x.f, miss = fdNeeded(f).filter(([k]) => fdMissing(f, k)).map(([, l]) => l), ph = waPhone(f.ownerPhone);
    const act = g.k === 'sign' && ph && ph.length >= 11 ? `<a class="btn line sm" target="_blank" rel="noopener" href="https://wa.me/${ph}?text=${encodeURIComponent(pbSignText(f))}" onclick="event.stopPropagation()"><i class="fa-brands fa-whatsapp"></i> تذكير بالتوقيع</a>`
      : g.k === 'docs' ? `<button class="btn line sm" data-fdwa2="${esc(f._docId)}"><i class="fa-brands fa-whatsapp"></i> تذكير بالنواقص</button>` : '';
    return `<div class="acrow" data-pbopen="${esc(f._docId)}"><div><b>${esc(f.centerName || f.clientName)}</b>${f.agent ? ` <span class="muted small">· ${esc(f.agent)}</span>` : ''}<div class="small muted">${x.age != null ? `<b class="${x.age > 14 ? 'red' : x.age > 7 ? 'amber' : ''}">منذ ${x.age} يوم</b>` : 'بدون تاريخ عقد'}${g.k === 'docs' && miss.length ? ` · ناقص: ${esc(miss.slice(0, 3).join('، '))}${miss.length > 3 ? '…' : ''}` : ''}${g.k === 'upload' ? ` · ${esc(fdUpLabel(f.uploadStatus))}` : ''}</div></div>${act}</div>`; };
  const open = G.slice(0, 3).reduce((s, g) => s + g.list.length, 0);
  return `<div class="ac-head" style="margin-top:4px"><h3><i class="fa-solid fa-route"></i> متابعة التعاقدات حتى الرفع على المنصة <span class="pill">${open}</span> <span class="pill" style="background:#fef3c7;color:#92400e">تجريبي — قيد المراجعة</span></h3><span class="small muted">الأقدم أولًا — الأحمر متأخر أكثر من 14 يومًا</span></div>
  <div class="acgrid" style="margin-bottom:10px">${G.map(g => `<div class="acbox" style="--c:${g.c}"><div class="acbox-h"><i class="fa-solid ${g.i}"></i> ${g.t} <span class="pill">${g.list.length}</span></div><div class="small muted">${g.d}</div><div class="aclist">${g.k === 'done' ? `<div class="small muted" style="padding:6px">${g.list.length} جهة مفعّلة</div>` : g.list.length ? g.list.slice(0, 60).map(x => row(g, x)).join('') : '<div class="empty small">لا يوجد</div>'}</div></div>`).join('')}</div>`;
}
document.addEventListener('click', e => {
  const w = e.target.closest('[data-fdwa2]'); if (w) { e.stopPropagation(); fdRemind(w.dataset.fdwa2); return; }
  const o = e.target.closest('[data-pbopen]'); if (o && !e.target.closest('a,button')) openFolder(o.dataset.pbopen);
});
function contractPanelHtml(clients, team) {
  if (!team || !feat('contract') || !state.me || accessOf(state.me) === 'employee' || !CT.loaded) return '';
  const pending = CT.list.filter(k => !ctApproved(k) && !ctRejected(k)), since = cairoDate(new Date(Date.now() - 3 * 864e5));
  const recent = CT.list.filter(k => ctApproved(k) && (k.updated || k.approvedAt || '').slice(0, 10) >= since).slice(-20).reverse();
  const row = (k, done) => { return `<div class="acrow" data-actr="${esc(k.no)}"><div><b>${esc(k.trade || k.name)}</b> <span class="tag">${esc(k.no)}</span><div class="small muted">${esc(k.status)} · ${esc(k.staff)} · ${esc(k.type)} · ${done ? 'اعتُمد ' + esc(k.approvedAt) : 'أُنشئ ' + esc(k.created)}</div></div>${done && k.url ? `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(k.url)}" onclick="event.stopPropagation()"><i class="fa-solid fa-file-pdf"></i> العقد</a>` : `<a class="btn primary sm" target="_blank" rel="noopener" href="${esc(CONTRACTS_URL)}" onclick="event.stopPropagation()"><i class="fa-solid fa-stamp"></i> مراجعة واعتماد</a>`}</div>`; };
  return `<div class="acgrid" style="margin-bottom:10px">
    <div class="acbox" style="--c:#7c3aed"><div class="acbox-h"><i class="fa-solid fa-stamp"></i> عقود بانتظار الاعتماد <span class="pill">${pending.length}</span></div><div class="small muted">من نظام عقود نبضي</div><div class="aclist">${pending.length ? pending.map(k => row(k, false)).join('') : '<div class="empty small">لا توجد عقود معلّقة</div>'}</div></div>
    <div class="acbox" style="--c:#16a34a"><div class="acbox-h"><i class="fa-solid fa-circle-check"></i> اعتُمدت مؤخرًا <span class="pill">${recent.length}</span></div><div class="small muted">آخر 3 أيام</div><div class="aclist">${recent.length ? recent.map(k => row(k, true)).join('') : '<div class="empty small">لا يوجد</div>'}</div></div>
  </div>`;
}
function contractStatusHtml(c) {
  const k = contractOf(c); if (!k) return '';
  const ok = ctApproved(k), wait = ok && SI(c.stage) < SI('توقيع العقد');
  return `${wait ? '<div class="msg small" style="margin:6px 0;background:#fef3c7;color:#92400e">العقد معتمد ومُرسَل للعميل — بانتظار توقيعه. سجّل إجراء «توقيع العقد» عند التوقيع.</div>' : ''}<div class="fdbox small" style="border-color:${ok ? '#16a34a' : '#7c3aed'}"><b><i class="fa-solid fa-file-signature"></i> عقد الانضمام ${esc(k.no)}:</b> <span class="flag ${ok ? 'f-sup' : 'f-contract'}" style="${ok ? 'background:#dcfce7;color:#166534' : ''}">${esc(k.status)}</span> · ${esc(k.staff)}${ok && k.approvedAt ? ' · اعتُمد ' + esc(k.approvedAt) : ''}${ok && k.url ? ` · <a target="_blank" rel="noopener" href="${esc(k.url)}">فتح العقد المعتمد</a>` : ''}${k.note && !ok ? `<div>ملاحظة المدير: ${esc(k.note)}</div>` : ''}</div>`;
}
function openContractDetails(no) {
  const k = CT.list.find(x => x.no === no); if (!k) return;
  const pool = [...(all.clients ? all.clients.values() : []), ...state.clients.values()].filter(x => !x.deletedAt);
  const c = ctClientOf(k, pool), ok = ctApproved(k);
  $('finTitle').textContent = 'عقد الانضمام ' + k.no;
  $('finBody').innerHTML = `<div class="finrow"><div><span>المنشأة</span><b>${esc(k.trade || k.name)}</b></div><div><span>الحالة</span><b class="${ok ? '' : 'amber'}">${esc(k.status)}</b></div><div><span>نوع العقد</span><b>${esc(k.type)}</b></div><div><span>أنشأه</span><b>${esc(k.staff)}</b></div></div>
    <table class="tbl" style="margin-top:8px"><tr><th>الاسم القانوني</th><td>${esc(k.name)}</td></tr><tr><th>السجل التجاري</th><td>${esc(k.crNo)}</td></tr><tr><th>تاريخ الإنشاء</th><td>${esc(k.created)}</td></tr><tr><th>تاريخ الاعتماد</th><td>${esc(k.approvedAt || '—')}</td></tr><tr><th>ملاحظة الاعتماد</th><td>${esc(k.note || '—')}</td></tr><tr><th>آخر تعديل</th><td>${esc(k.updated || '—')}</td></tr></table>
    ${c ? `<div class="small" style="margin-top:8px">العميل في الـCRM: <b>${esc(c.name)}</b> — المرحلة الحالية: <span class="tag">${esc(normStage(c.stage))}</span>${c.addedBy ? ' · المسؤول: ' + esc(c.addedBy) : ''}</div>${ok && SI(c.stage) < SI('توقيع العقد') ? '<div class="msg small" style="margin-top:6px;background:#fef3c7;color:#92400e">العقد معتمد — بانتظار توقيع العميل.</div>' : ''}` : '<div class="small muted" style="margin-top:8px">لم يُعثر على العميل في الـCRM بنفس الاسم أو رقم السجل.</div>'}
    <p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${ok && k.url ? `<a class="btn primary sm" target="_blank" rel="noopener" href="${esc(k.url)}"><i class="fa-solid fa-file-pdf"></i> فتح العقد المعتمد</a>` : `<a class="btn primary sm" target="_blank" rel="noopener" href="${esc(CONTRACTS_URL)}"><i class="fa-solid fa-stamp"></i> مراجعة واعتماد في نظام العقود</a>`}${c ? `<button class="btn line sm" data-aopen="${esc(c._docId)}"><i class="fa-solid fa-user"></i> فتح بطاقة العميل</button>` : ''}</p>`;
  $('finModal').classList.remove('hidden');
}
document.addEventListener('click', e => { const r = e.target.closest('[data-actr]'); if (r && !e.target.closest('a')) openContractDetails(r.dataset.actr); });
function ctClientBox(c) {
  readyClientBox(c);
  const box = $('clientCtBox'); if (!box || !feat('contract')) return;
  const draw = () => { if ($('clientCtBox') === box) box.innerHTML = contractStatusHtml(c); };
  draw(); if (!CT.loaded) loadContracts().then(draw);
}
function meetClientBox(c) {
  const box = $('clientMeetBox'); if (!box || !feat('meetings')) return;
  const draw = () => {
    if ($('clientMeetBox') !== box) return;
    const { meetings, briefs } = meetOf(c);
    if (!meetings.length && !briefs.length) { box.innerHTML = MT.loaded ? '' : '<div class="fdbox small muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ تحميل الاجتماعات…</div>'; return; }
    box.innerHTML = `<div class="fdbox"><div class="fsec" style="margin-top:0"><i class="fa-solid fa-calendar-check"></i> الاجتماعات (${meetings.length})${briefs.length ? ` · البريفات (${briefs.length})` : ''}</div>
      ${meetings.slice().sort((a, b) => b.date.localeCompare(a.date)).map(m => `<div class="small" style="margin:4px 0"><b>${esc(m.type || 'اجتماع')}</b> · ${esc(m.date)} · ${esc(m.timeEg)} (مصر) / ${esc(m.timeSa)} (الرياض) · ${esc(m.staff || '')}${m.contact ? ' · ' + esc(m.contact) : ''} ${m.link && m.date >= cairoDate() ? `<a target="_blank" rel="noopener" href="${esc(m.link)}">رابط الاجتماع</a>` : ''}</div>`).join('')}
      ${briefs.slice().reverse().map(b => `<div class="small" style="margin:8px 0;padding-top:6px;border-top:1px dashed #ddd"><b>بريف ${esc(b.date)}</b>${b.staff ? ' · ' + esc(b.staff) : ''}${b.brief ? `<div>${esc(b.brief)}</div>` : ''}${b.next ? `<div><b>الخطوة التالية:</b> ${esc(b.next)}</div>` : ''}${b.ff ? `<a target="_blank" rel="noopener" href="${esc(b.ff)}">التسجيل الكامل</a>` : ''}</div>`).join('')}</div>`;
  };
  draw(); if (!MT.loaded) loadMeetings().then(draw);
}
// ===== بريفات الاجتماعات: تصل للموظفة صاحبة الاجتماع ومشرفتها =====
// المصدر: سجل بريفات اجتماعات نبضي (عبر خدمة نبضي الذكية). صاحبة البريف = الموظفة المكتوب اسمها في الاجتماع،
// وإن تعذّر التعرف عليها فصاحب العميل في الـCRM. الموظفة ترى بريفاتها فقط، والمدير يرى الكل، ومن المشرفين يمنى فقط ترى الكل
// (يحدد الخادم النطاق ويرسله: all / own؛ وباقي المشرفين يرون بريفات اجتماعاتهم هم فقط).
const BRF_DAYS = 30;
const MTMAP = { map: {}, loaded: false };
function briefsOn() { return !!state.me; }
async function loadMeetStaffMap() {
  try { const s = await getDoc(doc(col('settings'), 'meetStaff')); MTMAP.map = s.exists() ? (s.data().map || {}) : {}; } catch (e) {}
  MTMAP.loaded = true;
}
const briefKey = b => 'brf:' + (b.ff || (b.date + '|' + normName(b.title || b.client)));
// تحديد الموظفة من الاسم المكتوب في سجل الاجتماعات: ربط يدوي من المدير أولًا، ثم الاسم الكامل، ثم الاسم الأول إن كان لموظفة واحدة فقط
function staffEmp(name) {
  const s = normName(name); if (!s || s === '—' || s === '-') return null;
  const emps = state.employees.filter(e => !e.deletedAt);
  const mapped = MTMAP.map[s]; if (mapped) return emps.find(e => e.id === mapped) || null;
  const ex = emps.filter(e => normName(e.name) === s); if (ex.length === 1) return ex[0];
  const f = s.split(' ')[0], fm = emps.filter(e => normName(e.name).split(' ')[0] === f); if (fm.length === 1) return fm[0];
  return null;
}
function briefClient(b, clients) {
  const m = MT.meetings.find(x => briefOfMeeting(b, x));
  return (m && meetClientOf(m, clients)) || clients.find(c => nmExact(c.name, b.client) || nmExact(c.contractTradeName, b.client)) || null;
}
function briefOwner(b, clients) {
  if (b.ownerId) { const o = state.employees.find(x => x.id === b.ownerId); if (o) return o; }
  const e = staffEmp(b.staff); if (e) return e;
  const c = briefClient(b, clients); if (!c) return null;
  return state.employees.find(x => (c.addedById && x.id === c.addedById) || (!c.addedById && normName(x.name) === normName(c.addedBy))) || null;
}
function briefClients() { return accessOf(state.me) === 'employee' ? liveClients() : (all.clients.size ? [...all.clients.values()] : liveClients()); }
// نطاق البريفات كما حدده الخادم: all (المدير ومن سمح لها المدير) / own (بريفاتي فقط) / team (نسخة الخادم القديمة)
function briefScope() { const lvl = state.me ? accessOf(state.me) : ''; return lvl === 'manager' ? 'all' : (MT.scope || (lvl === 'supervisor' ? 'team' : 'own')); }
function myBriefs() {
  if (!state.me || !MT.loaded || !briefsOn()) return [];
  const since = cairoDate(new Date(Date.now() - BRF_DAYS * 864e5)), sc = briefScope(), clients = briefClients();
  const team = sc === 'team' ? new Set(supTeamOf(state.me).map(e => e.id)) : null;
  return MT.briefs.filter(b => b.date >= since).map(b => ({ b, o: briefOwner(b, clients) })).filter(x => {
    if (sc === 'all') return true;
    if (!x.o) return false;
    return x.o.id === state.me.id || (team && team.has(x.o.id));
  }).sort((a, b) => (b.b.date + arTimeKey(b.b.timeEg)).localeCompare(a.b.date + arTimeKey(a.b.timeEg)));
}
const arTimeKey = t => { const m = arTimeMin(t); return m == null ? '0000' : String(m).padStart(4, '0'); };
const isEmptyBrief = b => /فاضي|لم يُسجَّل|بدون تسجيل/.test(b.rec || '') || /^التسجيل فاضي/.test(b.brief || '');
const briefHtml = t => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
function briefsCardHtml(list, showOwner) {
  const read = getRead(), fresh = list.filter(x => !read.has(briefKey(x.b))).length;
  const lvl = accessOf(state.me), sc = briefScope();
  const head = sc === 'own' ? 'بريفات اجتماعاتي' : lvl === 'manager' ? 'بريفات الاجتماعات' : 'بريفات اجتماعات الفريق';
  const row = (x, i) => { const b = x.b, empty = isEmptyBrief(b), nw = !read.has(briefKey(b));
    return `<div class="acrow" data-brf="${i}"><div><b>${esc(b.client || b.title)}</b>${nw ? ' <span class="tag" style="background:#dcfce7;color:#166534">جديد</span>' : ''}${empty ? ' <span class="tag" style="background:#fef3c7;color:#92400e">بدون تسجيل</span>' : ''}${showOwner ? ` <span class="muted small">· ${esc(x.o ? x.o.name : (b.staff || '—'))}</span>` : ''}
      <div class="small muted">${esc(fmtDate(b.date))}${b.timeEg ? ' · ' + esc(b.timeEg) + ' (مصر)' : ''}${b.next ? ' · <b>الخطوة التالية:</b> ' + esc(b.next) : ''}</div></div><button class="btn line sm" data-brf="${i}"><i class="fa-solid fa-file-lines"></i> عرض البريف</button></div>`; };
  return `<div class="ac-head"><h3><i class="fa-solid fa-file-lines"></i> ${head} ${fresh ? `<span class="pill">${fresh} جديد</span>` : ''}</h3><span class="small muted">آخر ${BRF_DAYS} يومًا · من تسجيلات الاجتماعات</span></div>
    <div class="aclist" style="max-height:340px;overflow:auto">${list.length ? list.slice(0, 60).map(row).join('') : '<div class="empty small">لا توجد بريفات اجتماعات في هذه الفترة</div>'}</div>`;
}
const BRF = { list: [] };
function renderBriefs() {
  const targets = [['briefsCard', false], ['briefsCardMgr', true]];
  const lvl = state.me ? accessOf(state.me) : '';
  for (const [id, mgrBox] of targets) {
    const el = $(id); if (!el) continue;
    const sc = briefScope();
    // لوحة المتابعة: للمدير ولمن ترى بريفات الفريق فقط؛ وصفحة اليوم: لغير المدير
    let show = briefsOn() && (mgrBox ? (lvl === 'manager' || (lvl !== 'employee' && MT.loaded && sc !== 'own')) : lvl !== 'manager');
    // المشرف الذي يرى بريفاته فقط ولا يوجد له بريف: لا يُعرض صندوق فارغ
    if (show && !mgrBox && lvl === 'supervisor' && MT.loaded && sc === 'own' && !myBriefs().length) show = false;
    if (!show) { el.classList.add('hidden'); el.innerHTML = ''; continue; }
    el.classList.remove('hidden');
    if (!MT.loaded) { el.innerHTML = MT.err ? `<div class="small muted">تعذّر تحميل بريفات الاجتماعات: ${esc(MT.err)}</div>` : '<div class="small muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ تحميل بريفات الاجتماعات…</div>'; continue; }
    BRF.list = myBriefs();
    el.innerHTML = briefsCardHtml(BRF.list, sc !== 'own') + (mgrBox && lvl === 'manager' ? staffMapHtml() : '');
  }
}
function openBrief(x) {
  const b = x.b, c = briefClient(b, briefClients());
  $('brfTitle').textContent = b.client || b.title || '';
  $('brfBody').innerHTML = `<div class="small muted" style="margin-bottom:8px">${esc(fmtDate(b.date))}${b.timeEg ? ' · ' + esc(b.timeEg) + ' (مصر)' : ''} · الموظفة: <b>${esc(x.o ? x.o.name : (b.staff || '—'))}</b>${b.title ? ' · ' + esc(b.title) : ''}</div>
    ${isEmptyBrief(b) ? '<div class="small" style="margin-bottom:8px;color:#92400e;background:#fef3c7;border-radius:8px;padding:6px 10px;font-weight:700">لم يُسجَّل محتوى لهذا الاجتماع؛ يُرجى التأكد من انعقاده مع العميل.</div>' : ''}
    <div style="white-space:pre-wrap;line-height:1.9;background:#faf9fd;border:1px solid #eee;border-radius:10px;padding:10px">${b.brief ? briefHtml(b.brief) : '—'}</div>
    ${b.next ? `<div style="margin-top:10px"><b>الخطوة التالية:</b> ${esc(b.next)}</div>` : ''}
    <p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${c ? `<button class="btn primary sm" data-aopen="${esc(c._docId)}"><i class="fa-solid fa-user"></i> فتح بطاقة العميل</button>` : ''}${/^https:\/\/app\.fireflies\.ai\//.test(b.ff || '') ? `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(b.ff)}"><i class="fa-solid fa-headphones"></i> التسجيل الكامل</a>` : ''}</p>`;
  $('brfModal').classList.remove('hidden');
  markRead(briefKey(b)); renderBriefs();
}
// ربط الأسماء المكتوبة في سجل الاجتماعات بحسابات الموظفين (للمدير فقط، يظهر عند وجود اسم لم يُتعرَّف عليه)
function staffMapHtml() {
  const since = cairoDate(new Date(Date.now() - 60 * 864e5));
  const names = [...new Set(MT.briefs.concat(MT.meetings).filter(b => b.date >= since).map(b => String(b.staff || '').trim()).filter(n => n && n !== '—' && n !== '-'))];
  const rows = names.map(n => ({ n, k: normName(n), e: staffEmp(n) })).filter(x => !x.e || MTMAP.map[x.k]);
  if (!rows.length) return '';
  const emps = state.employees.filter(e => !e.deletedAt);
  return `<div class="fdbox" style="margin-top:10px"><div class="fsec" style="margin-top:0"><i class="fa-solid fa-link"></i> ربط أسماء الموظفات في برنامج الاجتماعات</div>
    <div class="small muted" style="margin-bottom:6px">هذه الأسماء مكتوبة في الاجتماعات ولم يتعرف النظام على صاحبتها تلقائيًا (أو رُبطت يدويًا). اختر الموظفة لكل اسم حتى يصلها بريف اجتماعها ويصل لمشرفها.</div>
    ${rows.map(x => `<div class="frow" style="align-items:center;gap:8px;margin:4px 0"><b style="min-width:110px">${esc(x.n)}</b><select data-mtmap="${esc(x.k)}"><option value="">— اختر —</option>${emps.map(e => `<option value="${esc(e.id)}" ${MTMAP.map[x.k] === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></div>`).join('')}</div>`;
}
document.addEventListener('change', async e => {
  const s = e.target.closest('[data-mtmap]'); if (!s) return;
  if (!isMgr()) { toast('هذا الإعداد للمدير فقط', 'err'); return; }
  const map = { ...MTMAP.map }; if (s.value) map[s.dataset.mtmap] = s.value; else delete map[s.dataset.mtmap];
  try { await withTimeout(setDoc(doc(col('settings'), 'meetStaff'), { map, updatedAt: Date.now(), updatedBy: actor() }), 10000, 'تأخر الحفظ'); MTMAP.map = map; toast('✓ تم الحفظ', 'ok'); refreshActionCenters(); updateBell(); }
  catch (err) { toast(err.message, 'err'); }
});
document.addEventListener('click', e => {
  const t = e.target.closest('[data-brf]'); if (!t) return;
  const x = BRF.list[+t.dataset.brf]; if (x) openBrief(x);
});
// العملاء الذين وقّعوا قبل هذا التاريخ سبق التعامل معهم ورفعهم، فلا يظهرون في «وقّع ولم يُحَل»
const HANDOFF_SINCE = '2026-12-05';
// ---------- جاهزية بيانات العقد + اختناقات القمع ----------
// البيانات المطلوبة قبل إنشاء عقد الانضمام (تُعرض بأسمائها للموظف)
const CONTRACT_REQ = [
  ['contractCrNumber', 'السجل التجاري'], ['contractVatNumber', 'الرقم الضريبي'], ['contractSignerName', 'اسم المفوض بالتوقيع'],
  ['iban', 'الآيبان'], ['commission', 'العمولة المتفق عليها']
];
const contractMissing = c => CONTRACT_REQ.filter(([k]) => !String(c?.[k] ?? '').trim()).map(([, l]) => l);
// العملاء الذين تنطبق عليهم الجاهزية: من «الاتفاق على التعاقد» وحتى قبل «توقيع العقد»
const needsReadiness = c => { if (!c || c.deletedAt || isLost(c) || c.supportPackage || c.contractNo) return false; const i = jSI(c); return i >= SI('الاتفاق على التعاقد') && i < SI('توقيع العقد'); };
function readinessHtml(c) {
  if (!feat('readiness') || !needsReadiness(c)) return '';
  const miss = contractMissing(c), done = CONTRACT_REQ.length - miss.length;
  const pct = Math.round(done / CONTRACT_REQ.length * 100);
  return `<div class="fdbox small" style="border-color:${miss.length ? '#d97706' : '#16a34a'};margin:6px 0"><b><i class="fa-solid fa-clipboard-check"></i> جاهزية بيانات العقد: ${pct}%</b>
    <div style="height:7px;background:#eee;border-radius:6px;margin:6px 0;overflow:hidden"><div style="height:100%;width:${pct}%;background:${miss.length ? '#d97706' : '#16a34a'}"></div></div>
    ${miss.length ? `<div class="amber">ناقص: ${miss.map(esc).join('، ')}</div><div class="muted">أكملها من «البيانات الكاملة والمرفقات» قبل إنشاء العقد.</div>` : '<div style="color:#166534">البيانات مكتملة — يمكن إنشاء العقد.</div>'}</div>`;
}
function readyClientBox(c) { const b = $('clientReadyBox'); if (b) b.innerHTML = dataCheckHtml(c) + readinessHtml(c); }
// ---------- فحص صحة البيانات + العملاء الذين بردوا ----------
const COLD_DAYS = 10;
// جوال سعودي: 9 أرقام بعد حذف 966 والصفر الأول
const enDigits = v => String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const phoneNorm = v => { let d = digits(enDigits(v)); if (d.startsWith('00966')) d = d.slice(5); else if (d.startsWith('966')) d = d.slice(3); if (d.startsWith('0')) d = d.slice(1); return d; };
function ibanOk(v) {
  const s = enDigits(v).replace(/\s+/g, '').toUpperCase(); if (!/^SA\d{4}[A-Z0-9]{18}$/.test(s)) return false;
  const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, ch => ch.charCodeAt(0) - 55); let rem = 0;
  for (const ch of r) rem = (rem * 10 + Number(ch)) % 97; return rem === 1;
}
// يرجع قائمة بما هو مكتوب وغير صحيح فقط (الخانة الفارغة ليست خطأ هنا؛ تظهر في «جاهزية العقد»)
function dataIssues(c) {
  const out = [], t = v => String(v == null ? '' : v).trim();
  if (t(c.phone) && phoneNorm(c.phone).length !== 9) out.push('رقم الجوال غير مكتمل أو زائد (المطلوب 9 أرقام بعد 966)');
  if (t(c.contractCrNumber) && !/^\d{10}$/.test(digits(enDigits(c.contractCrNumber)))) out.push('السجل التجاري يجب أن يكون 10 أرقام');
  if (t(c.contractVatNumber)) { const v = digits(enDigits(c.contractVatNumber)); if (!/^3\d{13}3$/.test(v)) out.push('الرقم الضريبي يجب أن يكون 15 رقمًا يبدأ وينتهي بـ 3'); }
  if (t(c.iban) && !ibanOk(c.iban)) out.push('الآيبان غير صحيح (يجب أن يبدأ بـ SA ويتكوّن من 24 خانة وأن يجتاز الفحص)');
  return out;
}
function dataCheckHtml(c) {
  if (!feat('dataCheck') || !c || isLost(c)) return '';
  const is = dataIssues(c); if (!is.length) return '';
  return `<div class="fdbox small" style="border-color:#dc2626;margin:6px 0"><b style="color:#b91c1c"><i class="fa-solid fa-triangle-exclamation"></i> بيانات تحتاج مراجعة</b>${is.map(x => `<div>• ${esc(x)}</div>`).join('')}<div class="muted">صحّحها من «البيانات الكاملة والمرفقات» قبل إنشاء العقد.</div></div>`;
}
const daysIdle = c => { const v = lastTouch(c); return v ? Math.floor((Date.now() - v) / 864e5) : null; };
const isCold = c => { if (!c || c.deletedAt || isLost(c) || c.supportPackage) return false; const i = jSI(c); if (i < SI('عميل مهتم') || i >= SI('توقيع العقد')) return false; const d = daysIdle(c); return d != null && d >= COLD_DAYS; };
function actionGroups(clients) {
  const live = clients.filter(c => !c.deletedAt && !isLost(c));
  const iC = SI('الاتفاق على التعاقد'), iSend = SI('إرسال العقد'), iSign = SI('توقيع العقد'), iSup = SI('إرسال البيانات إلى الدعم الفني');
  return [
    { k: 'contract', icon: 'fa-file-signature', c: '#7c3aed', t: 'يحتاج عقد انضمام', d: 'اتُّفق على التعاقد أو اكتملت بيانات العقد، ولم يُرسل العقد بعد',
      list: live.filter(c => { const i = jSI(c); if (!(i >= iC && i < iSend) || c.supportPackage || c.contractNo) return false;
        if (fdLive().some(f => f.clientId === c.id || normName(f.clientName) === normName(c.name) || normName(f.centerName) === normName(c.name))) return false;
        return !(CT.loaded && CT.list.some(k => normName(k.name) === normName(c.name) || normName(k.trade) === normName(c.name))); }), btn: 'contract' },
    { k: 'sign', icon: 'fa-pen-nib', c: '#d97706', t: 'بانتظار توقيع العميل', d: 'أُرسل العقد ولم يُوقّع بعد',
      list: live.filter(c => jSI(c) === iSend && !c.supportPackage) },
    { k: 'handoff', icon: 'fa-headset', c: '#0891b2', t: 'وقّع ولم يُحَل إلى الدعم الفني', d: 'العقد موقّع، والمطلوب استكمال البيانات وإحالتها للدعم',
      list: live.filter(c => { const i = jSI(c); if (!(i >= iSign && i < iSup && !c.supportPackage)) return false;
        const v = c.stageAt || c.stageUpdatedAt || c.updatedAt || c.createdAt, ms = typeof v === 'number' ? v : Date.parse(v || ''); if (!ms || ms < Date.parse(HANDOFF_SINCE + 'T00:00:00+02:00')) return false;
        return !fdLive().some(f => f.clientId === c.id || nmMatch(f.clientName, c.name)); }), btn: 'handoff' },
    { k: 'ready', icon: 'fa-clipboard-check', c: '#d97706', t: 'بيانات العقد غير مكتملة', d: 'اتُّفق على التعاقد وتنقص بيانات لازمة لإنشاء العقد', ready: true,
      list: feat('readiness') ? live.filter(c => needsReadiness(c) && contractMissing(c).length).sort((a, b) => contractMissing(b).length - contractMissing(a).length) : [] },
    { k: 'cold', icon: 'fa-snowflake', c: '#0284c7', t: 'عملاء بردوا', d: 'عملاء مهتمون لم يحدث معهم نشاط منذ ' + COLD_DAYS + ' أيام أو أكثر', cold: true,
      list: feat('coldClients') ? live.filter(isCold).sort((a, b) => lastTouch(a) - lastTouch(b)) : [] },
    { k: 'bad', icon: 'fa-triangle-exclamation', c: '#dc2626', t: 'بيانات تحتاج مراجعة', d: 'رقم أو بيان مكتوب بشكل غير صحيح', bad: true,
      list: feat('dataCheck') ? live.filter(c => !c.deletedAt && dataIssues(c).length) : [] },
    { k: 'money', icon: 'fa-sack-dollar', c: '#16a34a', t: 'عملاء لديهم حركة مالية', d: 'عملاء مسجّل لهم حجوزات على نبضي',
      list: FIN.loaded ? (() => { const seen = new Set(); return live.filter(c => { const f = finOf(c); if (!f || seen.has(f)) return false; seen.add(f); return true; }); })() : [], fin: true }
  ];
}
function actionCenterHtml(clients, showOwner) {
  const groups = actionGroups(clients);
  const total = groups.filter(g => g.k !== 'money').reduce((s, g) => s + g.list.length, 0);
  const row = (g, c) => {
    const f = g.fin ? finOf(c) : null, age = stageAge(c);
    const extra = g.cold ? `${esc(normStage(c.stage))} · آخر نشاط منذ ${daysIdle(c)} يوم` : g.bad ? dataIssues(c).map(esc).join('، ') : g.ready ? `ناقص: ${contractMissing(c).map(esc).join('، ')}` : f ? `${f.count} حجز · مبيعات ${sar(f.sales)} · عمولة ${sar(f.commission)}${f.unpaid ? ` · <b class="amber">مستحق للمزود ${sar(f.unpaid)}</b>` : ''}` : `${esc(normStage(c.stage))}${age != null ? ` · منذ ${age} يوم` : ''}`;
    const act = g.btn === 'contract' ? `<button class="btn primary sm" data-acontract="${esc(c._docId)}"><i class="fa-solid fa-file-signature"></i> إنشاء العقد</button>`
      : (g.ready || g.bad) ? `<button class="btn line sm" data-aready="${esc(c._docId)}"><i class="fa-solid fa-pen-to-square"></i> استكمال البيانات</button>`
      : g.btn === 'handoff' ? `<button class="btn line sm" data-ahandoff="${esc(c._docId)}"><i class="fa-solid fa-headset"></i> إحالة للدعم</button>` : '';
    return `<div class="acrow" ${g.fin ? `data-afin="${esc(c._docId)}"` : `data-aopen="${esc(c._docId)}"`}><div><b>${esc(c.name)}</b>${showOwner && c.addedBy ? ` <span class="muted small">· ${esc(c.addedBy)}</span>` : ''}<div class="small muted">${extra}</div></div>${act}</div>`;
  };
  return `<div class="ac-head"><h3><i class="fa-solid fa-bell"></i> مطلوب الآن ${total ? `<span class="pill">${total}</span>` : ''}</h3>${!FIN.loaded && AI_URL && feat('finance') ? '<span class="small muted">جارٍ تحميل الحركة المالية…</span>' : ''}</div>
  ${contractPanelHtml(clients, showOwner)}${pipeBoardHtml(showOwner)}${meetPanelHtml(clients, showOwner)}<div class="acgrid">${groups.map(g => `<div class="acbox" style="--c:${g.c}"><div class="acbox-h"><i class="fa-solid ${g.icon}"></i> ${g.t} <span class="pill">${g.list.length}</span></div><div class="small muted">${g.d}</div>
    <div class="aclist">${g.list.length ? g.list.slice(0, 50).map(c => row(g, c)).join('') : '<div class="empty small">لا يوجد</div>'}</div></div>`).join('')}</div>`;
}
const AC = { lastClients: null };
async function openFinanceDetails(c) {
  const m = $('finModal'); $('finTitle').textContent = c.name; $('finBody').innerHTML = '<div class="muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ التحميل…</div>'; m.classList.remove('hidden');
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'finance', idToken, name: c.name, tradeName: c.contractTradeName || '', full: true }) }).then(r => r.json()), 30000, 'تأخر التحميل');
    if (!res.ok) throw new Error(res.error);
    const f = res.result;
    if (!f.found) { $('finBody').innerHTML = '<div class="empty">لا توجد حجوزات مسجلة لهذا العميل</div>'; return; }
    $('finBody').innerHTML = `<div class="finrow"><div><span>عدد الحجوزات</span><b>${f.count}</b></div><div><span>إجمالي المبيعات</span><b>${sar(f.sales)}</b></div><div><span>عمولة نبضي</span><b>${sar(f.commission)}</b></div><div><span>مستحق للمزود لم يُسدَّد</span><b class="${f.unpaid ? 'amber' : ''}">${sar(f.unpaid)}</b></div></div>
      <div class="small muted" style="margin:6px 0">اسم المزود في سجل الحجوزات: <b>${esc(f.prov || '')}</b> · أول حجز ${esc(f.first ? fmtDate(f.first) : '—')} · آخر حجز ${esc(f.last ? fmtDate(f.last) : '—')}</div>
      <div class="fsec">الحجوزات</div><div style="overflow:auto"><table class="tbl"><tr><th>رقم الحجز</th><th>التاريخ</th><th>الخدمة</th><th>المبلغ</th><th>عمولة نبضي</th><th>مستحق المزود</th><th>المرحلة</th></tr>${(f.all || f.recent || []).map(b => `<tr><td>${esc(b.no)}</td><td>${esc(b.date ? fmtDate(b.date) : '')}</td><td>${esc(b.service || '')}</td><td>${sar(b.total)}</td><td>${sar(b.comm)}</td><td>${sar(b.due)}${b.paid ? ' ✓' : ''}</td><td class="small">${esc(b.stage || '')}</td></tr>`).join('')}</table></div>
      ${(f.vouchers || []).length ? `<div class="fsec">سندات الصرف</div><table class="tbl"><tr><th>رقم السند</th><th>التاريخ</th><th>الصافي</th><th>الحالة</th></tr>${f.vouchers.map(v => `<tr><td>${esc(v.no)}</td><td>${esc(v.date ? fmtDate(v.date) : '')}</td><td>${sar(v.net)}</td><td>${esc(v.status)}</td></tr>`).join('')}</table>` : ''}`;
  } catch (e) { $('finBody').innerHTML = `<div class="msg err">تعذّر التحميل: ${esc(e.message || e)}</div>`; }
}
function renderActionCenter() {
  const el = $('actionCenter'); if (!el) return;
  if (!feat('actionCenter')) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.innerHTML = actionCenterHtml(liveClients(), false);
}
function renderMgrActionCenter() {
  try { renderSmartReview(); } catch (e) {}
  try { renderTeamAssist(); } catch (e) {}
  try { renderLost(); } catch (e) {}
  const el = $('mgrActionCenter'); if (!el) return;
  if (!state.me || accessOf(state.me) === 'employee') { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  if (!all.loaded && !all.clients.size) { el.innerHTML = '<div class="small muted">جارٍ تحميل العملاء…</div>'; loadAllClientsQuiet(); return; }
  el.innerHTML = actionCenterHtml([...all.clients.values()], true);
}
async function loadAllClientsQuiet() {
  if (AC.loadingAll) return; AC.loadingAll = true;
  try { (await getDocs(col('clients'))).forEach(d => putDoc(all.clients, d)); all.loaded = true; } catch (e) {}
  AC.loadingAll = false; renderMgrActionCenter(); if (state.tab === 'allclients') renderAllClients();
}
function refreshActionCenters() { try { renderLost(); } catch (e) {} renderActionCenter(); renderMgrActionCenter(); try { renderSmartReview(); } catch (e) {} try { renderBriefs(); } catch (e) {} if (state.tab === 'today' && DA.last) renderAssistant(DA.last); }

// ===== عميل غير مهتم: إقفال ملف العميل وإعادة فتحه =====
// القفل حالة على سجل العميل (closedAt) ولا تغيّر مرحلته ولا إجراءاته السابقة، فتتوقف متابعاته أثناء القفل وتعود كما كانت عند إعادة الفتح.
// التسجيل للموظف على عملائه، وللمشرف على فريقه، وللمدير. وإعادة الفتح للمشرف والمدير فقط. ولا يتاح القفل بعد توقيع العقد.
const LOST = { auto: null, allSel: '', emp: '', reason: '', typed: null };
const tNote = t => t.category === LOST_CAT && t.lossReason ? `السبب: ${t.lossReason}${t.notes ? ' — ' + t.notes : ''}` : (t.notes || '');
const lostIds = (list = [...state.clients.values(), ...all.clients.values()]) => new Set(list.filter(isLost).flatMap(c => [c.id, c._docId]).filter(Boolean).map(String));
const syncAllCopy = (docId, c) => { if (c && all.clients.has(docId)) all.clients.set(docId, c); D.cache.delete('allClients'); };
const lostSigned = c => jSI(c) >= SI('توقيع العقد') || !!c.supportPackage || [...FD.map.values()].some(f => !f.deletedAt && f.clientId && (f.clientId === c.id || f.clientId === c._docId) && yes(f.signClient));
const supOver = c => isSup() && (owns('clients', c) || supTeamOf(state.me).some(e => ownsAs(e, 'clients', c)));
const canTouchLost = c => !!state.me && (isMgr() || supOver(c) || owns('clients', c));
const canLose = c => !!c && feat('lost') && !c.deletedAt && !isLost(c) && !lostSigned(c) && canTouchLost(c);
const canReopen = c => isLost(c) && (isMgr() || supOver(c));
// اسم من قفل أو فتح: الموظف باسمه، أما المشرف والإدارة فيظهر اسمهما للمدير فقط
function lostWho(r) {
  if (r.auto || r.role === 'auto') return 'النظام تلقائيًا';
  if (r.role === 'employee' || isMgr() || r.byId === state.me?.id) return r.by || '—';
  return r.role === 'manager' ? 'الإدارة' : 'الإشراف';
}
const lostDay = at => at ? fmtDate(cairoDate(new Date(at))) : '—';
const lostNow = c => ({ auto: c.closedAuto, role: c.closedRole, by: c.closedBy, byId: c.closedById });
const lostLine = c => `السبب: <b>${esc(c.lossReason || 'غير مكتوب')}</b> · أُقفل في ${lostDay(c.closedAt)} · بواسطة ${esc(lostWho(lostNow(c)))} · توقف عند «${esc(c.closedStage || jStage(c))}»`;
const lostStopText = c => `ملف العميل «${c.name}» مقفول (غير مهتم) منذ ${lostDay(c.closedAt)}، والسبب: ${c.lossReason || 'غير مكتوب'}.${owns('clients', c) ? '' : ` وهو مسجّل باسم ${c.addedBy || 'موظف آخر'}.`} ${canReopen(c) ? 'يمكنك إعادة فتحه من بطاقة العميل.' : 'لإعادة فتحه يرجى الرجوع إلى المشرف.'}`;
const lostReopenBtn = c => canReopen(c) ? `<button type="button" class="btn primary sm" data-lreopen="${esc(c._docId || c.id)}"><i class="fa-solid fa-lock-open"></i> إعادة فتح الملف</button>` : '';
function lostBannerHtml(c) {
  if (isLost(c)) return `<div class="lostbox"><b><i class="fa-solid fa-lock"></i> ملف مقفول: عميل غير مهتم</b><div>${lostLine(c)}</div>${c.closedNote ? `<div>الملاحظة: ${esc(c.closedNote)}</div>` : ''}${lostReopenBtn(c) || '<div class="small muted">لإعادة فتح الملف يرجى الرجوع إلى المشرف.</div>'}</div>`;
  if (c.lostHint && canLose(c)) return `<div class="gbox warn"><b><i class="fa-solid fa-triangle-exclamation"></i> الملاحظة الأخيرة تفيد بأن العميل غير مهتم، وملفه ما زال مفتوحًا</b><div>«${esc(c.lostHint.txt || '')}»</div>${lostHintBtns(c)}</div>`;
  return '';
}
const lostHintBtns = c => `<div class="pact" style="margin-top:6px"><button type="button" class="btn primary sm" data-lopen="${esc(c._docId || c.id)}"><i class="fa-solid fa-lock"></i> إقفال الملف</button><button type="button" class="btn line sm" data-lkeep="${esc(c._docId || c.id)}">ما زال مهتمًا</button></div>`;
function lostLogHtml(c) {
  const l = Array.isArray(c.closeLog) ? c.closeLog : []; if (l.length < 2 && isLost(c) || !l.length) return '';
  return `<h3 style="margin-top:14px">سجل إقفال الملف</h3><div class="list timeline">${[...l].reverse().map(x => `<div class="item"><div class="t">${x.t === 'close' ? 'إقفال الملف: عميل غير مهتم' : 'إعادة فتح الملف'} <span class="tag">${lostDay(x.at)}</span></div>${x.t === 'close' ? `<div class="s">السبب: ${esc(x.reason || '—')}${x.note ? ' — ' + esc(x.note) : ''}</div>` : ''}<div class="s">${esc(lostWho(x))}</div></div>`).join('')}</div>`;
}
function wireLostCard(c) { const b = $('clientLost'); if (b) b.onclick = () => openLost(c); }
function openLost(c) { $('clientModal').classList.add('hidden'); openAction(freshClient(c)); $('aCategory').value = LOST_CAT; updateActionGuide(); }
function meetLostTag(m, clients) { const c = meetClientOf(m, clients); return c && isLost(c) ? ' <span class="flag f-lost">العميل غير مهتم — يلزم إلغاء الاجتماع</span>' : ''; }
// قائمة الإجراءات: يُضاف «عميل غير مهتم» بعد «عميل مهتم» ما دام القفل متاحًا لهذا العميل
function fillCats() {
  const el = $('aCategory'); if (!el || !state.me) return;
  const cur = el.value, t = state.editTask, c = state.actionClient && freshClient(state.actionClient);
  const list = STAGES.slice(); if (!t && (c ? canLose(c) : feat('lost'))) list.splice(STAGES.indexOf('عميل مهتم') + 1, 0, LOST_CAT);
  fillSelect('aCategory', t && t.category === LOST_CAT ? [LOST_CAT] : list);
  el.value = [...el.options].some(o => o.value === cur) ? cur : el.options[0].value;
}
function setLossReason(r) { r = String(r || '').trim(); const known = !r || LOST_REASONS.includes(r); $('aLossSel').value = known ? r : LOST_OTHER; $('aLoss').value = known ? '' : r; }
const lossReasonVal = () => $('aLossSel').value === LOST_OTHER ? $('aLoss').value.trim().slice(0, 80) : $('aLossSel').value;
function updateLostUi() {
  const t = state.editTask, c = state.actionClient && freshClient(state.actionClient), lost = $('aCategory').value === LOST_CAT, shut = !t && isLost(c), old = !t && !feat('lost');
  // قبل إطلاق الميزة للموظفين تبقى لهم خانة السبب الاختيارية كما كانت
  const tg = (id, on) => $(id).classList.toggle('hidden', !on);
  tg('aLossWrap', lost || old); tg('aLossPick', lost); tg('aLossOther', old || (lost && $('aLossSel').value === LOST_OTHER)); $('aLossLbl').textContent = lost ? 'اكتب السبب *' : 'سبب عدم الاستمرار أو الرفض (اختياري — اكتبه فقط إن ذكره العميل)'; tg('aFollowWrap', !lost); tg('aStatusNoteWrap', !lost); tg('aAlsoWaWrap', !lost); tg('aStPrWrap', !lost); tg('aLostInfo', lost && !t); tg('aAlsoCallWrap', lost && !t);
  $('aNotesLbl').textContent = lost ? 'ملاحظة قصيرة: ماذا قال العميل؟ *' : 'ملاحظات الإجراء';
  tg('aShut', shut); $('aShut').innerHTML = shut ? `<b><i class="fa-solid fa-lock"></i> ملف هذا العميل مقفول، ولا يمكن تسجيل إجراء عليه</b><div>${lostLine(c)}</div>${lostReopenBtn(c) || '<div>لإعادة فتح الملف يرجى الرجوع إلى المشرف.</div>'}` : '';
  tg('aBody', !shut);
  $('aSave').textContent = lost ? (t ? 'حفظ السبب والملاحظة' : 'إقفال ملف العميل') : 'حفظ الإجراء';
  updateHintBox();
}
function updateHintBox() {
  const b = $('aLostHint'), c = state.actionClient && freshClient(state.actionClient);
  const on = !state.editTask && $('aCategory').value !== LOST_CAT && [...$('aCategory').options].some(o => o.value === LOST_CAT) && !isLost(c) && lostHint(`${$('aNotes').value} . ${$('aStatusNote').value}`);
  b.classList.toggle('hidden', !on);
}
document.addEventListener('input', e => { if (e.target && ['aNotes', 'aStatusNote'].includes(e.target.id)) updateHintBox(); });
document.addEventListener('change', e => { if (e.target && e.target.id === 'aLossSel') { updateLostUi(); if ($('aLossSel').value === LOST_OTHER) $('aLoss').focus(); } });
async function readClient(c) {
  const s = await withTimeout(getDoc(doc(col('clients'), c._docId || c.id)), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
  return s.exists() ? { ...c, ...s.data(), _docId: c._docId || c.id } : c;
}
function keepClient(docId, c) { if (owns('clients', c) || state.clients.has(docId)) state.clients.set(docId, c); syncAllCopy(docId, c); }
function afterLost() { fillLossList(); render(); refreshActionCenters(); if (state.tab === 'allclients') renderAllClients(); }
async function saveLost() {
  const btn = $('aSave'), msg = $('aMsg'), me = state.me, now = Date.now(), reason = lossReasonVal(), note = $('aNotes').value.trim();
  msg.className = 'msg err'; ['aLossSel', 'aLoss', 'aNotes'].forEach(i => $(i).classList.remove('gerr'));
  if (!reason) { $($('aLossSel').value === LOST_OTHER ? 'aLoss' : 'aLossSel').classList.add('gerr'); msg.textContent = $('aLossSel').value === LOST_OTHER ? 'اكتب سبب عدم الاهتمام' : 'اختر سبب عدم الاهتمام'; return; }
  if (!note) { $('aNotes').classList.add('gerr'); msg.textContent = 'اكتب ملاحظة قصيرة توضح ما قاله العميل'; return; }
  btn.disabled = true; btn.textContent = 'جارٍ إقفال الملف…'; msg.textContent = '';
  try {
    let { client, isNew } = await resolveActionClient(LOST_CAT, '', now);
    const taskId = state.lostTaskId || (state.lostTaskId = `task_${now}_lost`);
    if (!isNew) {
      client = await readClient(client);
      if (isLost(client) && client.closeTaskId !== taskId) throw new Error(lostStopText(client));
      if (lostSigned(client)) throw new Error('وقّع هذا العميل العقد، وإلغاء التعاقد يحتاج إلى قرار الإدارة، ولا يُسجَّل من هنا.');
      if (!canTouchLost(client)) throw new Error('هذا العميل تابع لموظف آخر، ولا يمكنك إقفال ملفه.');
    } else if (gOn()) { // العميل الجديد: البيانات الأساسية فقط
      const g = stageGaps(client, STAGES, -1, 0); if (g.block.length) { gMark('a', g.block.flatMap(x => x.items.map(i => i.key))); throw new GuardStop(gBlockHtml(g.block, null, STAGES[0]), 'بيانات العميل ناقصة'); }
    }
    const stage = jStage(client), docId = client._docId || client.id;
    const patch = { ...closePatch(client, { reason, note, stage, by: actor(), byId: me.id, role: accessOf(me), at: now, taskId }), updatedAt: now };
    const data = isNew ? { ...client, ...patch, stageHistory: [{ stage: client.stage, at: new Date(now).toISOString(), taskId }], stageUpdatedAt: new Date(now).toISOString() } : { id: client.id, ...patch };
    await withTimeout(setDoc(doc(col('clients'), docId), data, { merge: true }), 12000, 'تأخر الحفظ ولم يُقفل الملف، يرجى التأكد من الاتصال بالإنترنت والمحاولة مرة أخرى.');
    const saved = { ...client, ...data, _docId: docId }; keepClient(docId, saved); state.actionClient = saved;
    const base = { clientId: client.id, time: cairoTime(), date: cairoDate(), shift: me.shift || '', agent: me.name, agentId: me.id, customer: client.name, phone: client.phone || '', entityType: client.entityType || '', specialty: client.specialty || '', city: client.city || '', channel: $('aChannel').value, priority: 'عادية', status: 'مكتمل', notes: note, clientStatusNote: '', nextFollowUpDate: '', nextFollowUpTime: '', affectsFunnel: false, affectsFollowUp: false, lostBy: accessOf(me), createdAt: now, updatedAt: now, source: 'v2' };
    const put = async t => { await withTimeout(setDoc(doc(col('tasks'), t.id), t), 12000, 'أُقفل الملف، لكن تأخر تسجيل الإجراء في السجل. اضغط الزر مرة أخرى لاستكماله.'); state.tasks.set(t.id, { ...t, _docId: t.id }); };
    if ($('aAlsoCall').checked) await put({ ...base, id: taskId + '_call', category: 'مكالمة هاتفية', channel: 'مكالمة هاتفية', relatedTaskId: taskId });
    await put({ ...base, id: taskId, category: LOST_CAT, lossReason: reason, closedStage: stage, createdAt: now + 1, updatedAt: now + 1 });
    state.lostTaskId = '';
    const next = meetOf(saved).meetings.filter(m => m.date >= cairoDate() && !meetEnded(m) && !/ملغ/.test(m.status || ''))[0];
    $('actionModal').classList.add('hidden');
    toast(`✓ أُقفل ملف «${client.name}» وتوقفت متابعاته${next ? `. له اجتماع في ${fmtDate(next.date)}، يلزم إلغاؤه من برنامج الاجتماعات` : ''}`, 'ok');
    afterLost();
  } catch (e) { if (e.html) msg.innerHTML = e.html; else msg.textContent = e.message || 'تعذّر الحفظ، يرجى المحاولة مرة أخرى'; }
  finally { btn.disabled = false; btn.textContent = 'إقفال ملف العميل'; }
}
async function reopenClient(id) {
  const c0 = findAnyClient(id) || (state.actionClient && freshClient(state.actionClient)); if (!c0) return;
  if (!canReopen(c0)) { toast('إعادة فتح الملف متاحة للمشرف والإدارة', 'err'); return; }
  if (!confirm(`هل تريد إعادة فتح ملف «${c0.name}»؟\nسيعود إلى مرحلة «${jStage(c0)}» وتعود متابعاته كما كانت.`)) return;
  try {
    const c = await readClient(c0); if (!isLost(c)) { keepClient(c._docId, c); afterLost(); toast('هذا الملف مفتوح بالفعل', 'ok'); return; }
    const now = Date.now(), patch = { ...reopenPatch(c, { by: actor(), byId: state.me.id, role: accessOf(state.me), at: now }), updatedAt: now };
    await withTimeout(setDoc(doc(col('clients'), c._docId), { id: c.id, ...patch }, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    const saved = { ...c, ...patch }; keepClient(c._docId, saved);
    $('clientModal').classList.add('hidden');
    if (!$('actionModal').classList.contains('hidden') && state.actionClient) { setChosen(saved); updateActionGuide(); }
    toast(`✓ أُعيد فتح ملف «${c.name}» في مرحلة «${jStage(saved)}»`, 'ok'); afterLost();
  } catch (e) { toast('تعذّرت إعادة الفتح: ' + (e.message || e), 'err'); }
}
// التنبيه التلقائي: يُحفظ على سجل العميل ليظهر للموظف وللمشرف. النص وحده لا يقفل ملفًا
function lostHintPatch(c, t) {
  if (!feat('lost') || lostSigned(c)) return c.lostHint ? { lostHint: null } : {};
  const txt = [t.notes, t.clientStatusNote].map(v => String(v || '').trim()).filter(Boolean);
  if (txt.some(lostHint)) return { lostHint: { taskId: t.id, at: t.createdAt || Date.now(), by: t.agent || '', txt: txt.find(lostHint).slice(0, 160) } };
  return c.lostHint && !['مكالمة لم يتم الرد عليها', 'إرسال واتساب'].includes(t.category) ? { lostHint: null } : {};
}
async function setHint(c, p) { const id = c._docId || c.id; await withTimeout(setDoc(doc(col('clients'), id), { id: c.id, ...p }, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى'); keepClient(id, { ...freshClient(c), ...p, _docId: id }); }
async function lostRecheck(old, t) { // بعد تعديل ملاحظة إجراء
  try {
    const c = findClientForTask(t) || [...all.clients.values()].find(x => x.id === t.clientId || x._docId === t.clientId); if (!c || isLost(c)) return;
    const id = t._docId || t.id, had = c.lostHint && c.lostHint.taskId === id, changed = tNote(old) !== tNote(t) || old.clientStatusNote !== t.clientStatusNote;
    const newest = !tasksOfClient(c).some(x => (x.createdAt || 0) > (t.createdAt || 0) && x.category !== LOST_CAT);
    if (!changed || !(had || newest)) return;
    const p = lostHintPatch(had ? c : { ...c, lostHint: null }, { ...t, id }); if (Object.keys(p).length) { await setHint(c, p); afterLost(); }
  } catch (e) {}
}
async function lostKeep(id) {
  const c = findAnyClient(id); if (!c) return;
  try { await setHint(c, { lostHint: null }); toast('✓ بقي ملف العميل مفتوحًا', 'ok'); if (!$('clientModal').classList.contains('hidden')) $('clientModal').classList.add('hidden'); afterLost(); } catch (e) { toast('تعذّر الحفظ: ' + (e.message || e), 'err'); }
}
async function saveLostEdit(t) {
  const msg = $('aMsg'), btn = $('aSave'), reason = lossReasonVal(), note = $('aNotes').value.trim(); msg.className = 'msg err';
  if (!reason || !note) { msg.textContent = !reason ? 'اختر سبب عدم الاهتمام أو اكتبه' : 'اكتب ملاحظة قصيرة توضح ما قاله العميل'; return; }
  btn.disabled = true;
  try {
    const id = t._docId || t.id, now = Date.now(), c0 = state.actionClient;
    if (id && !t._noTask) { const upd = { lossReason: reason, notes: note, channel: $('aChannel').value, updatedAt: now, editedBy: actor(), editedAt: new Date(now).toISOString() }; await withTimeout(setDoc(doc(col('tasks'), id), upd, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى'); if (state.tasks.has(id)) state.tasks.set(id, { ...state.tasks.get(id), ...upd }); }
    if (c0 && (c0._docId || c0.id)) {
      const c = await readClient(c0), cur = isLost(c) && (c.closeTaskId || '') === (id || '');
      const log = (c.closeLog || []).map((x, i, a) => x.t === 'close' && (id ? x.taskId === id : cur && i === a.length - 1) ? { ...x, reason, note } : x);
      const p = { closeLog: log, ...(cur ? { lossReason: reason, closedNote: note } : {}), updatedAt: now };
      if (Array.isArray(c.closeLog) || cur) { await withTimeout(setDoc(doc(col('clients'), c._docId), { id: c.id, ...p }, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى'); keepClient(c._docId, { ...c, ...p }); }
    }
    $('actionModal').classList.add('hidden'); state.editTask = null; toast('✓ تم حفظ السبب والملاحظة', 'ok'); afterLost();
  } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
}
function openLostFix(c) {
  const id = c.closeTaskId || '', t = state.tasks.get(id) || REVM.tasks.get(id);
  openAction(c); state.editTask = { ...(t || {}), id, _docId: id, _noTask: !id, clientId: c.id, category: LOST_CAT, lossReason: c.lossReason };
  fillCats(); $('actionTitle').textContent = 'استكمال سبب عدم الاهتمام'; $('aCategory').value = LOST_CAT; setLossReason(c.lossReason); $('aNotes').value = c.closedNote || ''; if (t && CHANNELS.includes(t.channel)) $('aChannel').value = t.channel;
  updateActionGuide();
}
// القفل التلقائي «لم يرد»: لا يعمل إلا إذا كتب المدير عددًا. يُقرأ العدد من جديد قبل كل قفل، وعند أي شك لا يُقفل شيء
async function lostAutoClose(c0) {
  if (!c0 || isLost(c0) || !feat('lost') || lostSigned(c0)) return false;
  try {
    const s = await withTimeout(getDoc(doc(col('settings'), 'features')), 10000, 'timeout'), n = s.exists() ? autoNumber(s.data().lostAutoAttempts) : null; LOST.auto = n;
    if (n == null) return false;
    const m = new Map(); for (const id of new Set([c0.id, c0._docId].filter(Boolean))) (await withTimeout(getDocs(query(col('tasks'), where('clientId', '==', id))), 12000, 'timeout')).forEach(d => m.set(d.id, d.data()));
    const c = await readClient(c0), list = [...m.values()]; if (isLost(c) || lostSigned(c) || !autoShouldClose(list, n, c.reopenedAt)) return false;
    const now = Date.now(), patch = { ...closePatch(c, { reason: LOST_NO_ANSWER, note: `أُقفل الملف تلقائيًا بعد عدد محاولات متتالية دون رد: ${noAnswerStreak(list, c.reopenedAt)}`, stage: jStage(c), by: 'النظام', byId: 'auto', role: 'auto', at: now, auto: true }), updatedAt: now };
    await withTimeout(setDoc(doc(col('clients'), c._docId), { id: c.id, ...patch }, { merge: true }), 12000, 'timeout');
    // المتابعات القادمة أُلغيت مع القفل، فلا تُحسب على الموظف متابعةً فائتة
    for (const [tid, t] of m) if (!t.deletedAt && t.nextFollowUpDate && t.nextFollowUpDate >= cairoDate()) setDoc(doc(col('tasks'), tid), { followUpCancelled: true }, { merge: true }).catch(() => {});
    keepClient(c._docId, { ...c, ...patch }); toast(`أُقفل ملف «${c.name}» تلقائيًا: لم يرد`, 'ok'); afterLost(); return true;
  } catch (e) { return false; }
}
async function saveLostAuto() {
  if (!isMgr()) { toast('هذا الإعداد للمدير فقط', 'err'); return; }
  const raw = $('lostAutoN').value.trim(), n = autoNumber(raw);
  if (raw && n == null) { toast('اكتب عدد المحاولات رقمًا صحيحًا، أو اترك الخانة فارغة لإيقاف القفل التلقائي', 'err'); return; }
  if (n != null && !confirm(`عند تسجيل ${n} من المكالمات المتتالية دون رد لأي عميل لم يوقّع، يُقفل ملفه تلقائيًا بسبب «لم يرد».\nهل تريد التفعيل؟`)) return;
  try { await withTimeout(setDoc(doc(col('settings'), 'features'), { id: 'features', lostAutoAttempts: n, updatedAt: Date.now(), updatedBy: actor() }, { merge: true }), 12000, 'تأخر الحفظ'); LOST.auto = n; LOST.typed = null; renderLost(); toast(n == null ? '✓ القفل التلقائي متوقف' : `✓ تم التفعيل: يُقفل الملف بعد ${n} من المحاولات المتتالية دون رد`, 'ok'); }
  catch (e) { toast('تعذّر الحفظ: ' + e.message, 'err'); }
}
// صفحة «مهام اليوم»: ما ينتظر من الموظف إقفاله. ولوحة التحكم: ما ينتظر الإقفال لدى الفريق، والملفات المقفولة، وإعادة الفتح
const lostHintRow = (c, owner) => `<div class="acrow" data-aopen="${esc(c._docId || c.id)}"><div><b>${esc(c.name)}</b> <span class="tag">${esc(jStage(c))}</span>${owner ? ` <span class="muted small">· ${esc(c.addedBy || '')}</span>` : ''}<div class="small muted">${lostDay(c.lostHint.at)}: «${esc(c.lostHint.txt || '')}»</div></div>${canLose(c) ? lostHintBtns(c).replace('margin-top:6px', 'margin:0;flex:none') : ''}</div>`;
function renderLost() {
  if (!state.me) return;
  const day = $('lostToday'), my = state.me.id === 'manager' || !feat('lost') ? [] : liveClients().filter(c => c.lostHint && !isLost(c) && !lostSigned(c)).sort((a, b) => b.lostHint.at - a.lostHint.at);
  day.classList.toggle('hidden', !my.length);
  day.innerHTML = my.length ? `<div class="ac-head"><h3><i class="fa-solid fa-user-xmark"></i> هل تُقفل ملفات هؤلاء العملاء؟ <span class="pill">${my.length}</span></h3></div><div class="small muted">الملاحظة المكتوبة تفيد بأن العميل غير مهتم، وملفه ما زال مفتوحًا.</div><div class="aclist">${my.slice(0, 50).map(c => lostHintRow(c)).join('')}</div>` : '';
  const el = $('lostMgr'), ae = document.activeElement; if (ae && el.contains(ae) && /^(INPUT|SELECT)$/.test(ae.tagName)) return;
  const mg = isMgr(); if (!mg && !isSup() || !all.loaded) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  const scope = [...all.clients.values()].filter(c => !c.deletedAt && (mg || ((c.closedAt || c.lostHint) && supOver(c))));
  const hints = scope.filter(c => c.lostHint && !isLost(c) && !lostSigned(c)).sort((a, b) => b.lostHint.at - a.lostHint.at), shut = scope.filter(isLost).sort((a, b) => b.closedAt - a.closedAt);
  if (!mg && !hints.length && !shut.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  const uniq = f => [...new Set(shut.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')), emps = uniq(c => c.addedBy), rs = uniq(c => c.lossReason);
  if (!emps.includes(LOST.emp)) LOST.emp = ''; if (!rs.includes(LOST.reason)) LOST.reason = '';
  const list = shut.filter(c => (!LOST.emp || c.addedBy === LOST.emp) && (!LOST.reason || c.lossReason === LOST.reason));
  const opts = (first, a, v) => `<option value="">${first}</option>` + a.map(x => `<option value="${esc(x)}" ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  el.innerHTML = `<div class="ac-head"><h3><i class="fa-solid fa-user-xmark"></i> عملاء غير مهتمين <span class="pill">${shut.length}</span></h3><button class="btn line sm" id="lostLoadBtn"><i class="fa-solid fa-rotate"></i> تحديث</button></div>
  <div class="acgrid"><div class="acbox" style="--c:#d97706"><div class="acbox-h"><i class="fa-solid fa-triangle-exclamation"></i> ملفات تنتظر الإقفال <span class="pill">${hints.length}</span></div><div class="small muted">كتب الموظف أن العميل غير مهتم ولم يقفل ملفه</div><div class="aclist">${hints.length ? hints.slice(0, 50).map(c => lostHintRow(c, true)).join('') : '<div class="empty small">لا يوجد</div>'}</div></div>
  <div class="acbox" style="--c:#475569"><div class="acbox-h"><i class="fa-solid fa-lock"></i> ملفات مقفولة <span class="pill">${list.length}</span></div><div class="frow" style="margin-top:6px"><select id="lostEmp">${opts('كل الموظفين', emps, LOST.emp)}</select><select id="lostReason">${opts('كل الأسباب', rs, LOST.reason)}</select></div>
  <div class="aclist">${list.length ? list.slice(0, 50).map(c => `<div class="acrow" data-aopen="${esc(c._docId)}"><div><b>${esc(c.name)}</b> <span class="muted small">· ${esc(c.addedBy || '')}</span><div class="small muted">${lostLine(c)}</div></div>${lostReopenBtn(c).replace('btn primary', 'btn line')}</div>`).join('') + (list.length > 50 ? `<div class="small muted">و${list.length - 50} ملفًا آخر، اختر موظفًا أو سببًا لتضييق القائمة</div>` : '') : '<div class="empty small">لا يوجد</div>'}</div></div></div>
  ${mg ? `<div class="fdbox small" style="margin-top:10px"><b><i class="fa-solid fa-clock-rotate-left"></i> القفل التلقائي «لم يرد»: ${LOST.auto == null ? '<span class="muted">متوقف</span>' : `<span style="color:#166534">يعمل بعد ${LOST.auto} من المحاولات المتتالية دون رد</span>`}</b><div class="frow"><label>عدد المحاولات المتتالية دون رد</label><input id="lostAutoN" inputmode="numeric" maxlength="3" autocomplete="off" style="width:90px;min-width:90px" value="${esc(LOST.typed ?? LOST.auto ?? '')}"><button class="btn line sm" id="lostAutoSave">حفظ</button></div><div class="muted">إذا بقيت الخانة فارغة فلن يُقفل أي ملف تلقائيًا. تُحسب كل مكالمة مسجّلة «لم يتم الرد عليها» منذ آخر تواصل فعلي، ويشمل ذلك كل المراحل قبل توقيع العقد. ولا يعمل لدى الموظفين إلا بعد إطلاق ميزة «عميل غير مهتم» لهم.</div></div>` : ''}`;
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'lostAutoN') LOST.typed = e.target.value; });
document.addEventListener('change', e => { const id = e.target && e.target.id; if (id === 'lostEmp' || id === 'lostReason') { LOST[id === 'lostEmp' ? 'emp' : 'reason'] = e.target.value; e.target.blur(); renderLost(); } });
document.addEventListener('click', e => {
  const t = e.target, hit = a => { const x = t.closest(`[data-${a}]`); if (x) { e.stopImmediatePropagation(); e.preventDefault(); } return x && x.dataset[a]; }; let id;
  if ((id = hit('lopen'))) { const c = findAnyClient(id); if (c) openLost(c); return; }
  if ((id = hit('lkeep'))) { lostKeep(id); return; }
  if ((id = hit('lreopen'))) { reopenClient(id); return; }
  if (t.closest('#aLostGo')) { $('aAlsoCall').checked = $('aCategory').value === 'مكالمة هاتفية'; $('aCategory').value = LOST_CAT; updateActionGuide(); return; }
  if (t.closest('#lostLoadBtn')) { all.loaded = false; loadAllClientsQuiet(); return; }
  if (t.closest('#lostAutoSave')) { saveLostAuto(); return; }
  const sg = t.closest('[data-alls]'); if (sg) { LOST.allSel = sg.dataset.alls; renderAllClients(); }
}, true);
// تقرير العملاء غير المهتمين: يُحتسب الملف لصاحب العميل، حتى لو أقفله النظام أو الإشراف
function repLost(clients, from, to, dept, empSel) {
  RP.sheet = null; RP.rows = null;
  const allowed = new Set(dashEmployees(dept).map(e => e.id)), match = empMatcher(), whole = isMgr() && !dept && !empSel;
  const rows = closuresIn(clients, from, to, at => cairoDate(new Date(at))).map(r => { const e = match(r.c.addedById, r.c.addedBy); return { ...r, e, who: e ? e.name : (r.c.addedBy || 'غير محدد') }; }).filter(r => whole || (r.e && allowed.has(r.e.id) && (!empSel || r.e.id === empSel)));
  const base = [...LOST_REASONS, LOST_NO_ANSWER], colOf = r => base.find(b => normName(b) === normName(r.x.reason)) || 'أسباب أخرى', cols = [...base, 'أسباب أخرى'].filter(k => rows.some(r => colOf(r) === k));
  const group = f => { const m = new Map(); rows.forEach(r => { const k = f(r); m.set(k, [...(m.get(k) || []), r]); }); return [...m].sort((a, b) => b[1].length - a[1].length); };
  const n = rows.length, still = rows.filter(r => !r.open).length, auto = rows.filter(r => r.x.auto).length;
  if (!n) return '<div class="rsec"><div class="rempty">لم يُقفل أي ملف بسبب عدم الاهتمام خلال الفترة</div></div>';
  return `<div class="rsec"><h3>المؤشرات الرئيسية</h3><div class="rkpis">${rk('ملفات أُقفلت خلال الفترة', fmt(n))}${rk('ما زالت مقفولة', fmt(still))}${rk('أُعيد فتحها', fmt(n - still))}${rk('أُقفلت تلقائيًا (لم يرد)', fmt(auto))}</div></div>
  <div class="rsec"><h3>أسباب عدم الاهتمام</h3><table class="rtbl"><thead><tr><th class="l">السبب</th><th>العدد</th><th>النسبة</th></tr></thead><tbody>${group(r => r.x.reason || 'غير مكتوب').map(([k, a]) => `<tr><td class="l"><b>${esc(k)}</b></td><td>${a.length}</td><td>${pct(a.length, n)}%</td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td><td>${n}</td><td>100%</td></tr></tbody></table></div>
  <div class="rsec"><h3>حسب الموظف والسبب</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>${group(r => r.who).map(([k, a]) => `<tr><td class="l"><b>${esc(k)}</b></td>${cols.map(c => `<td>${a.filter(r => colOf(r) === c).length || '—'}</td>`).join('')}<td><b>${a.length}</b></td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td>${cols.map(c => `<td>${rows.filter(r => colOf(r) === c).length}</td>`).join('')}<td>${n}</td></tr></tbody></table></div>
  <div class="rsec"><h3>قائمة الملفات (${n})</h3><table class="rtbl"><thead><tr><th>#</th><th>تاريخ الإقفال</th><th class="l">العميل</th><th>الجوال</th><th class="l">الموظف</th><th>المرحلة التي توقف عندها</th><th>السبب</th><th class="l">الملاحظة</th><th>حالة الملف الآن</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${fmtDate(r.day)}</td><td class="l">${esc(r.c.name || '')}</td><td dir="ltr">${esc(r.c.phone || '')}</td><td class="l">${esc(r.who)}</td><td>${esc(r.x.stage || '')}</td><td>${esc(r.x.reason || '')}</td><td class="l" style="white-space:normal;max-width:260px">${esc(r.x.note || '')}</td><td>${r.open ? 'أُعيد فتحه' : 'مقفول'}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------- المراجع الذكي: ما كان يجب تسجيله وما ينقص من إجراءات الموظف وعملائه ----------
// القواعد مأخوذة من ملف «مراجعة الجودة والمتابعة» المعتمد (قواعد 1 و2 و5 و7 و8 و10 و12 و13 و14) إضافة إلى فحص البيانات وجاهزية العقد
const REV_NOTE_STAGES = ['عميل مهتم', 'الاتفاق على الاجتماع', 'الاتفاق على التعاقد', 'إرسال العقد'];
const REV_PRIOR = { 'عقد اجتماع': 'الاتفاق على الاجتماع', 'الاتفاق على التعاقد': 'عقد اجتماع', 'إرسال العقد': 'الاتفاق على التعاقد', 'توقيع العقد': 'إرسال العقد' };
const REV_GUIDE = {
  'مكالمة هاتفية': 'اكتب ملخص المكالمة: مع مَن تحدثت، وماذا قال العميل، وما الخطوة التالية.',
  'عميل مهتم': 'اكتب سبب اهتمام العميل وما طلبه، وحدّد موعد المتابعة.',
  'الاتفاق على الاجتماع': 'اكتب موعد الاجتماع ومع مَن، وحدّد موعد المتابعة.',
  'الاتفاق على التعاقد': 'اكتب ما اتُّفق عليه مع العميل وما تبقّى من بياناته، وحدّد موعد المتابعة.',
  'إرسال العقد': 'اكتب طريقة إرسال العقد وموعد استلام الرد، وحدّد موعد المتابعة.'
};
const REV_KINDS = {
  overdue: ['متابعة متأخرة', 1], follow: ['موعد متابعة ناقص', 2], note: ['ملاحظة ناقصة', 3], skip: ['مرحلة ناقصة', 4], stage: ['المرحلة لا تطابق الواقع', 5],
  ready: ['بيانات العقد', 6], bad: ['بيانات غير صحيحة', 7], lost: ['سبب عدم الاهتمام ناقص', 3], shut: ['ملف يحتاج إلى إقفال', 2], cold: ['عميل برد', 8], contact: ['اسم المسؤول', 9], info: ['بيانات العميل', 10]
};
const REV_SINCE = '2026-12-17'; // المراجعة على الإجراءات تبدأ من هذا التاريخ، وما قبله لا يُحتسب
const REV = { list: [], filter: '', loaded: false, from: '', to: '', appliedFrom: '', appliedTo: '', err: '' };
// فلتر الفترة: كل ملاحظة تحمل الأيام التي وقع فيها الخطأ (يوم الإجراء، أو يوم استحقاق المتابعة، أو أيام نشاط العميل)
const revDay = v => { if (v == null || v === '') return ''; const ms = typeof v === 'number' ? v : (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? Date.parse(v + 'T12:00:00+02:00') : Date.parse(v)); return ms ? cairoDate(new Date(ms)) : ''; };
const revIn = (d, from, to) => !!d && (!from || d >= from) && (!to || d <= to);
function revFilter(list, from, to) {
  if (!from && !to) return list.slice();
  return list.filter(f => (f.days || []).some(d => revIn(d, from, to))).map(f => ({ ...f, date: (f.days || []).filter(d => revIn(d, from, to)).sort().pop() || f.date }));
}
function revRangeErr(from, to) { return from && to && from > to ? 'تاريخ البداية بعد تاريخ النهاية، يرجى تصحيح الفترة.' : ''; }
function revRangeHtml(p, from, to) {
  return `<div class="frow" style="margin:4px 0 6px"><label>من تاريخ</label><input type="date" id="${p}From" value="${esc(from)}" max="${cairoDate()}"><label>إلى تاريخ</label><input type="date" id="${p}To" value="${esc(to)}" max="${cairoDate()}"><span class="small muted">اترك الخانتين فارغتين لعرض كل الملاحظات، ثم اضغط زر العرض أو «تحديث».</span></div>`;
}
function revRangeNote(from, to, n) {
  if (!from && !to) return '';
  const txt = from && to ? `من ${from} إلى ${to}` : from ? `من ${from} حتى اليوم` : `حتى ${to}`;
  return `<div class="small" style="color:#0369a1;margin-bottom:4px">الملاحظات المعروضة للفترة ${esc(txt)}: ${n} ملاحظة.${from && from < REV_SINCE ? ` فحص الملاحظات ومواعيد المتابعة يبدأ من ${REV_SINCE}، وما قبله لا يُحتسب.` : ''}</div>`;
}
function reviewFindings(clients, tasks, today = cairoDate()) {
  const out = [], from = REV_SINCE;
  const tk = tasks.filter(t => !t.deletedAt && t.category && t.taskType !== 'internal' && t.category !== 'مهمة داخلية');
  const byC = new Map();
  tk.forEach(t => { const k = t.clientId || normName(t.customer); if (!byC.has(k)) byC.set(k, []); byC.get(k).push(t); });
  byC.forEach(a => a.sort((x, y) => (+x.createdAt || 0) - (+y.createdAt || 0) || String(x.date).localeCompare(String(y.date))));
  const cmap = new Map(clients.map(c => [c.id, c]));
  // الملف المقفول (غير مهتم) لا يُطلب منه شيء سوى سبب القفل وملاحظته
  const shutKeys = new Set(), openNames = new Set(clients.filter(c => !c.deletedAt && !isLost(c)).map(c => normName(c.name)));
  clients.filter(isLost).forEach(c => { [c.id, c._docId].filter(Boolean).forEach(k => shutKeys.add(String(k))); if (!openNames.has(normName(c.name))) shutKeys.add(normName(c.name)); });
  const tnote = t => !String(t.notes || '').trim() && !String(t.clientStatusNote || '').trim();
  const add = (kind, o) => out.push({ kind, pr: REV_KINDS[kind][1], label: REV_KINDS[kind][0], ...o });
  const cl = t => cmap.get(t.clientId) || null;
  byC.forEach((a0, key) => {
    if (shutKeys.has(String(key))) return;
    const a = a0.filter(t => t.category !== LOST_CAT); if (!a.length) return;
    const latest = a[a.length - 1];
    a.forEach(t => {
      if (t.date < from) return;
      const c = t.category, miss = [];
      if (c === 'مكالمة هاتفية' && tnote(t)) miss.push('ملخص المكالمة');
      if (REV_NOTE_STAGES.includes(c)) { if (tnote(t)) miss.push('الملاحظة'); if (t === latest && !t.nextFollowUpDate) miss.push('موعد المتابعة'); }
      if (miss.length) add(miss.includes('موعد المتابعة') && miss.length === 1 ? 'follow' : 'note', { who: t.agent, name: t.customer, miss, guide: REV_GUIDE[c] || '', fix: { type: 'task', id: t._docId || t.id }, date: t.date, days: [t.date], stage: c });
    });
    if (latest.date >= from && latest.nextFollowUpDate && latest.nextFollowUpDate < today) {
      const d = Math.round((Date.parse(today) - Date.parse(latest.nextFollowUpDate)) / 864e5);
      const c = cl(latest); if (c) add('overdue', { who: latest.agent, name: latest.customer, miss: [`موعد المتابعة مرّ منذ ${d} يوم ولم تُسجَّل حركة بعده`], guide: 'اتصل بالعميل وسجّل نتيجة الاتصال.', fix: { type: 'new', id: c._docId || c.id }, date: latest.nextFollowUpDate, days: [latest.nextFollowUpDate] });
    }
  });
  clients.filter(c => !c.deletedAt).forEach(c => {
    const id = c._docId || c.id, a = (byC.get(c.id) || byC.get(normName(c.name)) || []).filter(t => t.category !== LOST_CAT);
    const seen = new Set(a.map(t => normStage(t.category))), hist = Array.isArray(c.stageHistory) ? c.stageHistory : []; hist.forEach(x => seen.add(normStage(typeof x === 'string' ? x : x?.stage))); seen.add(normStage(c.stage));
    // أيام نشاط العميل: إجراءاته منذ بدء المراجعة + يوم تسجيله + أيام تغيّر مرحلته
    const cd = new Set(a.filter(t => t.date >= from).map(t => t.date)); [c.createdAt, c.registeredAt, c.stageUpdatedAt].forEach(v => cd.add(revDay(v))); hist.forEach(x => cd.add(revDay(x?.at)));
    cd.delete(''); const cdays = [...cd];
    const addC = (kind, o) => add(kind, { days: cdays, ...o });
    if (isLost(c)) {
      const lk = [!String(c.lossReason || '').trim() ? 'سبب عدم الاهتمام' : '', !c.closedAuto && !String(c.closedNote || '').trim() ? 'الملاحظة' : ''].filter(Boolean);
      if (lk.length) add('lost', { who: c.addedBy, name: c.name, miss: lk, guide: 'اكتب سبب عدم اهتمام العميل وملاحظة قصيرة.', fix: { type: 'lost', id }, date: revDay(c.closedAt), days: [revDay(c.closedAt)] });
      return;
    }
    if (c.lostHint && feat('lost')) add('shut', { who: c.addedBy, name: c.name, miss: [`إقفال الملف؛ الملاحظة تفيد بأن العميل غير مهتم: «${String(c.lostHint.txt || '').slice(0, 80)}»`], guide: 'سجّل «عميل غير مهتم» بالسبب، أو اختر «ما زال مهتمًا» من صفحة «مهام اليوم».', fix: { type: 'new', id, cat: LOST_CAT }, date: revDay(c.lostHint.at), days: [revDay(c.lostHint.at)] });
    Object.keys(REV_PRIOR).forEach(st => { if (seen.has(st) && !seen.has(REV_PRIOR[st])) { const sd = new Set(cdays); a.filter(t => normStage(t.category) === st).forEach(t => sd.add(t.date)); hist.filter(x => normStage(x?.stage) === st).forEach(x => sd.add(revDay(x.at))); sd.delete(''); add('skip', { who: c.addedBy, name: c.name, miss: [`سُجّلت «${st}» دون تسجيل «${REV_PRIOR[st]}» قبلها`], guide: `سجّل «${REV_PRIOR[st]}» بملاحظة توضح ما حدث.`, fix: { type: 'new', id, cat: REV_PRIOR[st] }, days: [...sd] }); } });
    if ((c.contractNo || c.supportPackage) && jSI(c) < SI('توقيع العقد')) addC('stage', { who: c.addedBy, name: c.name, miss: [`مرحلة العميل «${jStage(c)}» بينما للعميل عقد أو ملف دعم فني`], guide: 'حدّث مرحلة العميل بتسجيل إجراء «توقيع العقد».', fix: { type: 'new', id, cat: 'توقيع العقد' } });
    if (needsReadiness(c) && contractMissing(c).length) addC('ready', { who: c.addedBy, name: c.name, miss: contractMissing(c), guide: 'استكمل بيانات العقد من بطاقة العميل.', fix: { type: 'client', id } });
    const di = dataIssues(c); if (di.length) addC('bad', { who: c.addedBy, name: c.name, miss: di, guide: 'صحّح البيان المكتوب.', fix: { type: 'client', id } });
    if (isCold(c)) addC('cold', { who: c.addedBy, name: c.name, miss: [`لا نشاط منذ ${daysIdle(c)} يوم`], guide: 'تواصل مع العميل المهتم وسجّل النتيجة.', fix: { type: 'new', id } });
    if (jSI(c) >= SI('عميل مهتم') && !String(c.contactPerson || '').trim()) addC('contact', { who: c.addedBy, name: c.name, miss: ['اسم المسؤول / جهة الاتصال'], guide: 'اسأل العميل عن اسم المسؤول واكتبه.', fix: { type: 'client', id } });
    const im = []; if (!String(c.specialty || '').trim()) im.push('التخصص'); const ci = String(c.city || '').trim(); if (!ci) im.push('المدينة'); else if (ci === 'مدينة أخرى') im.push('المدينة الفعلية (مكتوب «مدينة أخرى»)');
    if (im.length) addC('info', { who: c.addedBy, name: c.name, miss: im, guide: 'استكمل البيانات من بطاقة العميل.', fix: { type: 'client', id } });
  });
  return out.sort((x, y) => x.pr - y.pr || String(y.date || '').localeCompare(String(x.date || '')));
}
function renderSmartReview() {
  const ae = document.activeElement; if (ae && /^revm?(From|To)$/.test(ae.id || '')) return; // لا نعيد الرسم أثناء كتابة التاريخ
  const el = $('smartReview'), mg = !!state.me && accessOf(state.me) !== 'employee';
  if (mg) { const m = $('smartReviewMgr'); if (m) { if (feat('reviewer')) renderTeamReview(m); else { m.classList.add('hidden'); m.innerHTML = ''; } } }
  if (!el) return;
  if (!state.me || !feat('reviewer') || state.me.id === 'manager') { el.classList.add('hidden'); el.innerHTML = ''; return; }
  if (!(state.synced.tasks && state.synced.clients)) { el.classList.add('hidden'); return; }
  const head = n => `<div class="ac-head"><h3><i class="fa-solid fa-user-check"></i> المراجع الذكي ${n == null ? '' : `<span class="pill">${n}</span>`}</h3><button class="btn line sm" id="revMyLoad"><i class="fa-solid fa-rotate"></i> ${REV.loaded ? 'تحديث' : 'عرض المراجعة'}</button></div>`;
  el.classList.remove('hidden');
  const rng = revRangeHtml('rev', REV.from, REV.to);
  if (REV.err) { el.innerHTML = head(REV.loaded ? REV.list.length : null) + rng + `<div class="msg err">${esc(REV.err)}</div>`; return; }
  if (!REV.loaded) { el.innerHTML = head(null) + rng + '<div class="small muted">اضغط «عرض المراجعة» لمعرفة ما كان يجب تسجيله وما ينقص من إجراءاتك وعملائك، ويمكنك تحديد الفترة من تاريخ إلى تاريخ.</div>'; return; }
  const list = REV.list, note = revRangeNote(REV.appliedFrom, REV.appliedTo, list.length);
  if (!list.length) { el.innerHTML = head(0) + rng + note + `<div class="empty small">${REV.appliedFrom || REV.appliedTo ? 'لا توجد ملاحظات في هذه الفترة.' : 'لا توجد ملاحظات — ما سجّلته مكتمل.'}</div>`; return; }
  const counts = {}; list.forEach(f => { counts[f.kind] = (counts[f.kind] || 0) + 1; });
  const shown = list.filter(f => !REV.filter || f.kind === REV.filter);
  const chips = Object.keys(REV_KINDS).filter(k => counts[k]).map(k => `<button class="btn ${REV.filter === k ? 'primary' : 'line'} sm" data-revf="${k}">${REV_KINDS[k][0]} (${counts[k]})</button>`).join(' ');
  el.innerHTML = head(list.length) + rng + note + `
  <div style="margin:6px 0;display:flex;flex-wrap:wrap;gap:6px">${REV.filter ? `<button class="btn line sm" data-revf="">الكل</button> ` : ''}${chips}</div>
  <div class="aclist">${shown.slice(0, 40).map(f => { const i = list.indexOf(f); return `<div class="acrow"><div><b>${esc(f.name || 'بدون اسم')}</b> <span class="tag">${esc(f.label)}</span>${f.date ? ` <span class="small muted">${esc(f.date)}</span>` : ''}<div class="small muted">ينقص: ${f.miss.map(esc).join('، ')}</div>${f.guide ? `<div class="small" style="color:#0369a1">المطلوب: ${esc(f.guide)}</div>` : ''}</div><button class="btn line sm" data-rev="${i}"><i class="fa-solid fa-pen-to-square"></i> استكمال</button></div>`; }).join('')}${shown.length > 40 ? `<div class="small muted">و${shown.length - 40} ملاحظة أخرى — أكملها وستظهر البقية</div>` : ''}</div>`;
}
// عرض المدير: مراجعة الفريق كله (تُحمَّل عند الطلب: إجراءات الفترة منذ بدء المراجعة وكل العملاء)
const REVM = { loaded: false, loading: false, tasks: new Map(), list: [], who: '', kind: '', err: '', from: '', to: '', appliedFrom: '', appliedTo: '' };
async function loadTeamReview() {
  if (REVM.loading) return;
  const re = revRangeErr(REVM.from, REVM.to); if (re) { REVM.err = re; renderSmartReview(); return; }
  REVM.loading = true; REVM.err = ''; renderSmartReview();
  try {
    const from = REV_SINCE;
    const [ts, cs] = await Promise.all([getDocs(query(col('tasks'), where('date', '>=', from))), all.loaded ? Promise.resolve(null) : getDocs(col('clients'))]);
    REVM.tasks.clear(); ts.forEach(d => { const t = d.data(); REVM.tasks.set(d.id, { ...t, _docId: d.id }); });
    if (cs) { cs.forEach(d => putDoc(all.clients, d)); all.loaded = true; }
    REVM.list = revFilter(reviewFindings([...all.clients.values()], [...REVM.tasks.values()]), REVM.from, REVM.to);
    REVM.appliedFrom = REVM.from; REVM.appliedTo = REVM.to; if (REVM.who && !REVM.list.some(f => (f.who || 'غير محدد') === REVM.who)) REVM.who = '';
    if (accessOf(state.me) === 'supervisor') { const mine = new Set(supTeamOf(state.me).map(e => normName(e.name))); REVM.list = REVM.list.filter(f => mine.has(normName(f.who))); }
    REVM.loaded = true;
  } catch (e) { REVM.err = e.message || String(e); }
  REVM.loading = false; renderSmartReview();
}
function renderTeamReview(el) {
  el.classList.remove('hidden');
  const head = `<div class="ac-head"><h3><i class="fa-solid fa-user-check"></i> المراجع الذكي — مراجعة الفريق ${REVM.loaded ? `<span class="pill">${REVM.list.length}</span>` : ''}</h3><button class="btn line sm" id="revLoad"${REVM.loading ? ' disabled' : ''}><i class="fa-solid fa-rotate"></i> ${REVM.loaded ? 'تحديث' : 'تحميل المراجعة'}</button></div>`;
  const rng = revRangeHtml('revm', REVM.from, REVM.to);
  if (REVM.loading) { el.innerHTML = head + rng + '<div class="small muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ مراجعة إجراءات الفريق وعملائه…</div>'; return; }
  if (REVM.err) { el.innerHTML = head + rng + `<div class="msg err">${revRangeErr(REVM.from, REVM.to) ? '' : 'تعذّر التحميل: '}${esc(REVM.err)}</div>`; return; }
  if (!REVM.loaded) { el.innerHTML = head + rng + '<div class="small muted">اضغط «تحميل المراجعة» لمراجعة إجراءات الفريق وعملائه موزّعة على الموظفين، ويمكنك تحديد الفترة من تاريخ إلى تاريخ.</div>'; return; }
  const list = REVM.list, byWho = {}, byKind = {}; list.forEach(f => { const w = f.who || 'غير محدد'; byWho[w] = (byWho[w] || 0) + 1; });
  const sub = list.filter(f => !REVM.who || (f.who || 'غير محدد') === REVM.who); sub.forEach(f => { byKind[f.kind] = (byKind[f.kind] || 0) + 1; });
  const shown = sub.filter(f => !REVM.kind || f.kind === REVM.kind);
  const whoChips = Object.entries(byWho).sort((a, b) => b[1] - a[1]).map(([w, n]) => `<button class="btn ${REVM.who === w ? 'primary' : 'line'} sm" data-revmw="${esc(w)}">${esc(w)} (${n})</button>`).join(' ');
  const kindChips = Object.keys(REV_KINDS).filter(k => byKind[k]).map(k => `<button class="btn ${REVM.kind === k ? 'primary' : 'line'} sm" data-revmk="${k}">${REV_KINDS[k][0]} (${byKind[k]})</button>`).join(' ');
  el.innerHTML = head + rng + revRangeNote(REVM.appliedFrom, REVM.appliedTo, list.length) + `<div style="margin:6px 0;display:flex;flex-wrap:wrap;gap:6px">${REVM.who ? '<button class="btn line sm" data-revmw="">كل الموظفين</button> ' : ''}${whoChips}</div>
  <div style="margin:6px 0;display:flex;flex-wrap:wrap;gap:6px">${REVM.kind ? '<button class="btn line sm" data-revmk="">كل الأنواع</button> ' : ''}${kindChips}</div>
  <div class="aclist">${shown.slice(0, 60).map(f => `<div class="acrow"><div><b>${esc(f.name || 'بدون اسم')}</b> <span class="tag">${esc(f.label)}</span> <span class="small muted">${esc(f.who || 'غير محدد')}${f.date ? ' · ' + esc(f.date) : ''}</span><div class="small muted">ينقص: ${f.miss.map(esc).join('، ')}</div></div><button class="btn line sm" data-revm="${REVM.list.indexOf(f)}"><i class="fa-solid fa-pen-to-square"></i> فتح</button></div>`).join('') || '<div class="empty small">لا توجد ملاحظات</div>'}${shown.length > 60 ? `<div class="small muted">و${shown.length - 60} ملاحظة أخرى — اختر موظفًا أو نوعًا لتضييق القائمة</div>` : ''}</div>`;
}
function reviewGoMgr(f) {
  const x = f.fix;
  if (x.type === 'task') { const t = REVM.tasks.get(x.id); if (t) editTask(t); return; }
  const c = all.clients.get(x.id) || findAnyClient(x.id); if (!c) return;
  if (x.type === 'client') { openClientForm(c); return; }
  if (x.type === 'lost') { openLostFix(c); return; }
  openAction(c); if (x.cat) { $('aCategory').value = x.cat; updateActionGuide(); }
}
document.addEventListener('click', e => {
  if (e.target.closest('#revLoad')) { loadTeamReview(); return; }
  const w = e.target.closest('[data-revmw]'); if (w) { REVM.who = w.dataset.revmw; REVM.kind = ''; renderSmartReview(); return; }
  const k = e.target.closest('[data-revmk]'); if (k) { REVM.kind = k.dataset.revmk; renderSmartReview(); return; }
  const g = e.target.closest('[data-revm]'); if (g) { const it = REVM.list[+g.dataset.revm]; if (it) reviewGoMgr(it); }
});
function reviewGo(f) {
  const x = f.fix;
  if (x.type === 'task') { const t = state.tasks.get(x.id); if (t) editTask({ ...t, _docId: t._docId || x.id }); return; }
  const c = state.clients.get(x.id); if (!c) return;
  if (x.type === 'client') { openClientForm(c); return; }
  if (x.type === 'lost') { openLostFix(c); return; }
  openAction(c); if (x.cat) { $('aCategory').value = x.cat; updateActionGuide(); }
}
function updateActionGuide() {
  const g = $('aGuide'); if (!g) return;
  const t = feat('reviewer') && REV_GUIDE[$('aCategory').value];
  g.textContent = t ? 'المطلوب: ' + t : ''; g.classList.toggle('hidden', !t);
  try { updateLostUi(); } catch (e) {}
  try { updateGuardBox(); } catch (e) {}
}
document.addEventListener('click', e => {
  if (e.target.closest('#revMyLoad')) {
    REV.err = revRangeErr(REV.from, REV.to);
    if (!REV.err) { REV.list = revFilter(reviewFindings(liveClients(), [...state.tasks.values()]), REV.from, REV.to); REV.appliedFrom = REV.from; REV.appliedTo = REV.to; REV.loaded = true; REV.filter = ''; }
    renderSmartReview(); return;
  }
  const f = e.target.closest('[data-revf]'); if (f) { REV.filter = f.dataset.revf; renderSmartReview(); return; }
  const b = e.target.closest('[data-rev]'); if (b) { const it = REV.list[+b.dataset.rev]; if (it) reviewGo(it); }
});
// حفظ الفترة المكتوبة دون إعادة الرسم؛ تُطبَّق عند الضغط على زر العرض أو «تحديث»
['input', 'change'].forEach(ev => document.addEventListener(ev, e => {
  const id = e.target && e.target.id; if (!/^revm?(From|To)$/.test(id || '')) return;
  const o = id.startsWith('revm') ? REVM : REV; o[id.endsWith('From') ? 'from' : 'to'] = e.target.value || '';
}));
function findAnyClient(id) { return state.clients.get(id) || all.clients.get(id); }
document.addEventListener('click', e => {
  const ct = e.target.closest('[data-acontract]'); if (ct) { e.stopPropagation(); const c = findAnyClient(ct.dataset.acontract); if (c) openContractFor(c); return; }
  const rd = e.target.closest('[data-aready]'); if (rd) { e.stopPropagation(); const c = findAnyClient(rd.dataset.aready); if (c) { if (canEditClient(c)) openClientForm(c); else (state.clients.has(rd.dataset.aready) ? openClient(c) : openAnyClient(c)); } return; }
  const ho = e.target.closest('[data-ahandoff]'); if (ho) { e.stopPropagation(); const c = findAnyClient(ho.dataset.ahandoff); if (c) openHandoff(c); return; }
  const fm = e.target.closest('[data-afin]'); if (fm) { e.stopPropagation(); const c = findAnyClient(fm.dataset.afin); if (c) openFinanceDetails(c); return; }
  const op = e.target.closest('[data-aopen]'); if (op && op.closest('#finModal')) $('finModal').classList.add('hidden'); if (op && op.closest('#brfModal')) $('brfModal').classList.add('hidden');
  if (op) { const c = findAnyClient(op.dataset.aopen); if (c) (state.clients.has(op.dataset.aopen) ? openClient(c) : openAnyClient(c)); }
}, true);

// ---------- فتح نظام عقود نبضي ببيانات العميل جاهزة ----------
const CONTRACTS_URL = 'https://script.google.com/macros/s/AKfycbzteBXdCQTm7jGsJO8HwfXt3FDBOWmVmXN0wrNw5rgKl93dOMA3Q4yRgzlCyaQlNkDS/exec';
const MEETINGS_URL = 'https://script.google.com/macros/s/AKfycbx7LbdNqiwMZ0PnWL7UxtlIpKqv93um8y-CXWjXjOOLg9gcNFBOADHGJUKDD1fH7BGBWQ/exec';
function openMeetingFor(c) {
  const emp = accessOf(state.me) === 'employee' ? state.me.name : (c.addedBy || state.me.name);
  const P = { org: String(c.name || '').trim(), contact: c.contactPerson || '', city: c.city || '', phone: c.phone || '', employee: emp || '' };
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(P))));
  window.open(`${MEETINGS_URL}#crm=${encodeURIComponent(enc)}`, '_blank', 'noopener');
  toast('تم فتح برنامج الاجتماعات وبيانات العميل معبّأة — اختر التاريخ والوقت ثم «إنشاء الاجتماع»', 'ok');
}
function openContractFor(c) {
  const trade = String(c.contractTradeName || c.name || '').trim();
  const P = { legalName: trade, tradeName: trade, crNo: c.contractCrNumber || '', vatNo: c.contractVatNumber || '', city: c.city || '', repName: c.contractSignerName || c.contactPerson || '', phone: c.phone || '', specialty: c.specialty || '', commission: String(c.commission || '').replace(/[^\d.]/g, '') };
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(P))));
  window.open(`${CONTRACTS_URL}#crm=${encodeURIComponent(enc)}`, '_blank', 'noopener');
  toast('تم فتح نظام العقود — ادخل برمزك ثم اختر «عقد جديد» وستجد بيانات العميل معبّأة', 'ok');
}

// ---------------- حسابات الموظفين (للمدير) ----------------
const ACC = { map: new Map(), loaded: false };
async function loadAccounts() {
  $('accTable').innerHTML = '<tr><td class="empty">جاري التحميل…</td></tr>';
  try { const s = await getDocs(col('authAccounts')); ACC.map.clear(); s.forEach(d => ACC.map.set(d.id, d.data())); ACC.loaded = true; }
  catch (e) { $('accTable').innerHTML = `<tr><td class="empty">تعذر التحميل: ${esc(e.message)}</td></tr>`; return; }
  renderAccounts();
}
function accEmployees() { return state.employees; }
function renderAccounts() {
  const emps = accEmployees();
  const has = e => ACC.map.has(e.id);
  const missing = emps.filter(e => !has(e));
  $('accBadge').textContent = missing.length; $('accBadge').classList.toggle('hidden', !missing.length);
  $('accKpis').innerHTML = `<div class="kpi" style="--c:#5A3B8B"><span>جميع الموظفين</span><b>${emps.length}</b></div><div class="kpi" style="--c:#16a34a"><span>لديهم حساب</span><b>${emps.length - missing.length}</b></div><div class="kpi" style="--c:#dc2626"><span>لم يسجلوا الدخول بعد</span><b>${missing.length}</b></div>`;
  const rows = [...emps].sort((a, b) => has(a) - has(b) || String(a.name).localeCompare(String(b.name), 'ar'));
  $('accTable').innerHTML = '<tr><th>الموظف</th><th>القسم</th><th>الصلاحية</th><th>الشفت</th><th>حالة الحساب</th><th>آخر دخول</th><th></th></tr>' + rows.map(e => {
    const a = ACC.map.get(e.id);
    return `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.department || '')}</td><td>${{ manager: 'مدير متابعة', supervisor: 'مشرف', employee: 'موظف' }[accessOf(e)]}</td><td>${esc(e.shift || '')}</td><td>${a ? '<span class="st working">لديه حساب ✓</span>' : '<span class="st not_started">لم يسجل الدخول بعد</span>'}</td><td>${a?.lastLoginAt ? esc(new Date(a.lastLoginAt).toLocaleString('ar-EG', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })) : '—'}</td><td style="white-space:nowrap">${a ? `<button class="btn line sm" data-mkacc="${esc(e.id)}" title="تعيين رمز دخول جديد"><i class="fa-solid fa-key"></i> رمز جديد</button> ` : `<button class="btn primary sm" data-mkacc="${esc(e.id)}"><i class="fa-solid fa-user-plus"></i> إنشاء حساب</button> `}<button class="iconbtn" data-emedit="${esc(e.id)}" title="تعديل"><i class="fa-solid fa-pen"></i></button><button class="iconbtn" data-emdel="${esc(e.id)}" title="حذف"><i class="fa-solid fa-trash"></i></button></td></tr>`;
  }).join('');
}
let adminAuth = null;
// فحص جاهزية قفل الأمان: هل يطابق رمز كل موظف حسابه الآمن؟
async function checkLockReady() {
  const out = $('lockOut'), btn = $('lockCheck'); btn.disabled = true;
  if (!adminAuth) adminAuth = getAuth(initializeApp(firebaseConfig, 'nabdi-admin'));
  const emps = state.employees.filter(e => !e.deletedAt && e.accessLevel !== 'gm'); const res = [];
  for (const e of emps) {
    const a = ACC.map.get(e.id), pin = String(e.pin || '').trim();
    out.innerHTML = `<div class="muted small">جارٍ فحص ${esc(e.name)}…</div>`;
    if (!pin) { res.push({ e, ok: !!a, why: a ? 'مُفعّل (لا يوجد رمز محفوظ)' : 'لا يوجد حساب' }); continue; }
    try { await signInWithEmailAndPassword(adminAuth, staffEmailFor(e), `nb-${pin}`); res.push({ e, ok: true, why: 'الرمز يطابق الحساب' }); try { await signOut(adminAuth); } catch (x) {} }
    catch (x) { res.push({ e, ok: false, why: x?.code === 'auth/too-many-requests' ? 'محاولات كثيرة — أعد الفحص بعد دقائق' : a ? 'الحساب مسجّل برمز مختلف — يحتاج إعادة تعيين' : 'لم يسجّل الدخول بعد — أنشئ له حسابًا' }); }
  }
  const bad = res.filter(r => !r.ok);
  out.innerHTML = `<div class="${bad.length ? 'msg err' : 'msg ok'}" style="margin:8px 0">${bad.length ? `يوجد ${bad.length} موظف يحتاجون معالجة قبل القفل` : '✓ جميع الموظفين جاهزون لقفل الأمان'}</div>`
    + `<table class="tbl"><tr><th>الموظف</th><th>النتيجة</th></tr>${res.map(r => `<tr><td>${esc(r.e.name)}</td><td class="${r.ok ? '' : 'red'}">${r.ok ? '✓ ' : '✗ '}${esc(r.why)}</td></tr>`).join('')}</table>`;
  $('lockWipe').classList.toggle('hidden', !!bad.length || !res.some(r => String(r.e.pin || '').trim()));
  btn.disabled = false;
}
async function wipePins() {
  if (!confirm('سيتم حذف رموز الدخول من قاعدة البيانات، وسيعتمد الدخول على الحسابات الآمنة فقط. هل تريد المتابعة؟')) return;
  let n = 0;
  for (const e of state.employees) { if (!String(e.pin || '').trim()) continue; await setDoc(doc(col('employees'), e._docId || e.id), { pin: '', updatedAt: Date.now() }, { merge: true }); e.pin = ''; n++; }
  toast(`✓ تم حذف ${n} رمز من قاعدة البيانات`, 'ok'); $('lockWipe').classList.add('hidden');
}
async function makeAccount(empId) {
  const emp = state.employees.find(e => e.id === empId); if (!emp) return;
  const pin = (prompt(`أدخل رمز دخول جديدًا للموظف ${emp.name} (من 4 إلى 8 أرقام):`) || '').trim();
  if (!pin) return;
  if (!/^\d{4,8}$/.test(pin)) { toast('يجب أن يتكون الرمز من 4 إلى 8 أرقام', 'err'); return; }
  const btn = document.querySelector(`[data-mkacc="${CSS.escape(empId)}"]`); if (btn) { btn.disabled = true; btn.textContent = 'جارٍ…'; }
  try {
    if (!adminAuth) adminAuth = getAuth(initializeApp(firebaseConfig, 'nabdi-admin'));
    const email = staffEmailFor(emp), password = `nb-${pin}`;
    let uid = '';
    try { uid = (await createUserWithEmailAndPassword(adminAuth, email, password)).user.uid; }
    catch (e) {
      if (e?.code !== 'auth/email-already-in-use') throw e;
      try { uid = (await signInWithEmailAndPassword(adminAuth, email, password)).user.uid; }
      catch (e2) { throw new Error('لهذا الموظف حساب دخول قائم برمز مختلف. لتعيين رمز جديد يلزم حذف حساب الدخول القديم أولًا — تواصل مع الدعم التقني'); }
    }
    try { await signOut(adminAuth); } catch (e) {}
    await setDoc(doc(col('employees'), emp._docId || emp.id), { pin: '', updatedAt: Date.now() }, { merge: true });
    emp.pin = '';
    await setDoc(doc(col('authAccounts'), emp.id), { empId: emp.id, name: emp.name || '', uid, email, createdByManagerAt: Date.now(), verified: true }, { merge: true });
    ACC.map.set(emp.id, { empId: emp.id, uid, email, verified: true });
    renderAccounts();
    toast(`✓ تم إنشاء حساب ${emp.name} — رمز الدخول الجديد: ${pin}`, 'ok');
  } catch (e) { toast(e.message || 'تعذّر إنشاء الحساب', 'err'); if (btn) { btn.disabled = false; btn.textContent = 'إنشاء حساب'; } }
}


// ---------------- التقارير الاحترافية ----------------
const REP_TYPES = [
  { id: 'team', icon: 'fa-people-group', t: 'تقرير أداء الفريق', d: 'المؤشرات والمقارنة وأداء كل موظف' },
  { id: 'emp', icon: 'fa-id-badge', t: 'تقرير موظف تفصيلي', d: 'أداء موظف واحد وحضوره وإجراءاته', needEmp: true },
  { id: 'actions', icon: 'fa-list-ol', t: 'سجل الإجراءات التفصيلي', d: 'جميع الإجراءات مع إمكانية التصفية', cat: true },
  { id: 'att', icon: 'fa-user-clock', t: 'تقرير الحضور والانصراف', d: 'أيام وساعات العمل لكل موظف' },
  { id: 'conv', icon: 'fa-filter-circle-dollar', t: 'تقرير التحويل والمبيعات', d: 'نسب تحول العملاء من التواصل إلى الاهتمام ثم التعاقد، ومصير العملاء المهتمين' },
  { id: 'pipe', icon: 'fa-bars-progress', t: 'تقرير خط المبيعات الحالي', d: 'توزيع كل العملاء على المراحل الآن، والعملاء الراكدون بدون متابعة' },
  { id: 'lost', icon: 'fa-user-xmark', t: 'تقرير العملاء غير المهتمين', d: 'عدد الملفات المقفولة وأسبابها لكل موظف خلال الفترة' },
  { id: 'monthly', icon: 'fa-chart-column', t: 'المقارنة الشهرية', d: 'نفس المؤشرات لعدة شهور جنبًا إلى جنب لمتابعة تطور الفريق' },
  { id: 'clients', icon: 'fa-user-plus', t: 'تقرير العملاء الجدد', d: 'العملاء المسجلون خلال الفترة' },
  { id: 'support', icon: 'fa-headset', t: 'تقرير الدعم الفني', d: 'الملفات المستلمة والمنجزة والمتأخرة' },
  { id: 'folders', icon: 'fa-folder-open', t: 'تقرير ملفات العملاء', d: 'العقود والمستندات الناقصة وحالة الرفع لكل عميل، وما تم إنجازه خلال الفترة', sup: true },
  { id: 'contracts', icon: 'fa-file-signature', t: 'تقرير متابعة التعاقدات (تجريبي)', d: 'العقود الموقّعة من الطرفين أو من نبضي فقط، ومرحلة رفع البيانات على المنصة لكل جهة', mgr: true },
  { id: 'kpi', icon: 'fa-trophy', t: 'تقييم الأداء الشهري', d: 'درجات الموظفين والموظف المثالي (اختر موظفًا أو الكل)' }
];
const RP = { type: 'team', range: 'month', last: null };
function repPeriod() {
  const saved = D.range; D.range = RP.range;
  const fromEl = $('dashFrom'), toEl = $('dashTo'), sf = fromEl.value, st = toEl.value;
  fromEl.value = $('repFrom').value; toEl.value = $('repTo').value;
  const p = dashPeriod(); D.range = saved; fromEl.value = sf; toEl.value = st; return p;
}
const fmtDate = ds => { if (!ds) return '—'; const [y, m, d] = ds.split('-'); return `${d}/${m}/${y}`; };
const fmtTime = ms => ms ? new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(ms)) : '—';
const dayName = ds => new Intl.DateTimeFormat('ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(new Date(ds + 'T12:00:00Z'));
const REP_HINT = { pipe: 'هذا التقرير يعرض وضع العملاء الآن، ولا يعتمد على الفترة المختارة.', monthly: 'تُعرض الشهور المنتهية بشهر تاريخ «إلى» في الفترة المختارة (الشهر الحالي افتراضيًا).' };
function repTypeUi() {
  $('repCatWrap').classList.toggle('hidden', RP.type !== 'actions');
  $('repStaleWrap').classList.toggle('hidden', RP.type !== 'pipe');
  $('repMonthsWrap').classList.toggle('hidden', RP.type !== 'monthly');
  $('repHint').textContent = REP_HINT[RP.type] || ''; $('repHint').classList.toggle('hidden', !REP_HINT[RP.type]);
  $('repRange').classList.toggle('dim', RP.type === 'pipe');
}
function setupReports() {
  $('repTypes').innerHTML = REP_TYPES.filter(x => (!x.sup || canSeeFolders()) && (!x.mgr || accessOf(state.me) !== 'employee')).map(x => `<button class="rtype ${x.id === RP.type ? 'on' : ''}" data-rtype="${x.id}"><i class="fa-solid ${x.icon}"></i><b>${x.t}</b><span>${x.d}</span></button>`).join('');
  const lvl = accessOf(state.me);
  const depts = [...new Set(state.employees.map(e => e.department).filter(Boolean))];
  $('repDept').innerHTML = lvl === 'manager' ? '<option value="">جميع الأقسام</option>' + depts.map(d => `<option>${esc(d)}</option>`).join('') : `<option>${esc(state.me.department || '')}</option>`;
  const fillEmp = () => { $('repEmp').innerHTML = '<option value="">جميع الموظفين</option>' + dashEmployees($('repDept').value).map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join(''); };
  fillEmp();
  $('repCat').innerHTML = '<option value="">جميع الإجراءات</option>' + [...STAGES, LOST_CAT].map(s => `<option>${esc(s)}</option>`).join('');
  $('repFrom').value = $('repTo').value = cairoDate();
  $('repTypes').onclick = e => { const b = e.target.closest('[data-rtype]'); if (!b) return; RP.type = b.dataset.rtype; $('repTypes').querySelectorAll('.rtype').forEach(x => x.classList.toggle('on', x === b)); repTypeUi(); $('repMsg').textContent = ''; };
  $('repRange').onclick = e => { const b = e.target.closest('button[data-r]'); if (!b) return; RP.range = b.dataset.r; $('repRange').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('repCustom').classList.toggle('hidden', RP.range !== 'custom'); };
  $('repDept').onchange = fillEmp;
  $('repRun').onclick = runReport;
  $('repPrint').onclick = () => { document.body.classList.add('printrep'); setTimeout(() => { window.print(); }, 50); };
  window.addEventListener('afterprint', () => document.body.classList.remove('printrep'));
  $('repXls').onclick = repExcel;
  $('repClose').onclick = () => { $('repOut').classList.add('hidden'); document.querySelector('.repbuilder').classList.remove('hidden'); };
}
async function runReport() {
  const type = REP_TYPES.find(x => x.id === RP.type);
  const empId = $('repEmp').value, dept = $('repDept').value;
  if (type.needEmp && !empId) { $('repMsg').innerHTML = '<b class="red">يرجى اختيار الموظف لهذا التقرير</b>'; return; }
  const [from, to] = repPeriod();
  const btn = $('repRun'); btn.disabled = true; $('repMsg').textContent = 'جارٍ إعداد التقرير…';
  try {
    let html = '';
    if (type.id === 'kpi') {
      if (isSup() && !supIsCS(state.me)) throw new Error('تقييم الأداء متاح لمشرفي خدمات العملاء والإدارة فقط');
      $('kpiMonth').value = from.slice(0, 7); await loadKpi();
      if (!KP.last) throw new Error('تعذّر حساب التقييم');
      if (empId) { if (!KP.last.rows.some(r => r.e.id === empId)) throw new Error('هذا الموظف ليس ضمن فريق خدمة العملاء المشمول بالتقييم'); kpiEmpDetail(empId); } else kpiReport();
      $('repMsg').textContent = ''; return;
    }
    if (type.id === 'contracts') {
      if (accessOf(state.me) === 'employee') throw new Error('هذا التقرير متاح للإدارة والمشرفين');
      $('repMsg').textContent = 'جارٍ تحميل العقود والملفات…';
      html = await repContracts(from, to, dept, empId);
      const emp = state.employees.find(e => e.id === empId);
      RP.last = { type, from, to, scope: emp ? emp.name : (dept || 'جميع الأقسام') };
      $('repDoc').innerHTML = repWrap(type.t, from, to, RP.last.scope, html);
      document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden'); $('repMsg').textContent = '';
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (type.id === 'pipe') {
      const today = cairoDate();
      html = repPipe(await loadPipeClients(), dept, empId, Math.max(1, +$('repStale').value || 7));
      const emp = state.employees.find(e => e.id === empId);
      RP.last = { type, from: today, to: today, scope: emp ? emp.name : (dept || 'جميع الأقسام') };
      $('repDoc').innerHTML = repWrap(type.t, today, today, RP.last.scope, html);
      document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden'); $('repMsg').textContent = '';
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (type.id === 'lost') {
      D.cache.delete('allClients');
      html = repLost(await loadPipeClients(), from, to, dept, empId);
      const emp = state.employees.find(e => e.id === empId);
      RP.last = { type, from, to, scope: emp ? emp.name : (dept || 'جميع الأقسام') };
      $('repDoc').innerHTML = repWrap(type.t, from, to, RP.last.scope, html);
      document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden'); $('repMsg').textContent = '';
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (type.id === 'monthly') {
      const nM = +$('repMonths').value || 6, endM = to.slice(0, 7);
      const months = []; for (let i = nM - 1; i >= 0; i--) { const d = new Date(endM + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - i); months.push(d.toISOString().slice(0, 7)); }
      const today = cairoDate(), lastDay = m => addDays(addDays(m + '-01', 32).slice(0, 8) + '01', -1);
      const ranges = months.map(m => [m + '-01', lastDay(m) > today ? today : lastDay(m)]).filter(([f]) => f <= today);
      $('repMsg').textContent = `جارٍ تحميل بيانات ${ranges.length} شهور…`;
      const packs = await Promise.all(ranges.map(([f, t]) => loadPack(f, t)));
      const rs = packs.map((pk, i) => computeDash({ from: ranges[i][0], to: ranges[i][1], ...pk }, dept, empId));
      html = repMonthly(rs);
      const emp = state.employees.find(e => e.id === empId);
      RP.last = { type, from: ranges[0][0], to: ranges[ranges.length - 1][1], scope: emp ? emp.name : (dept || 'جميع الأقسام') };
      $('repDoc').innerHTML = repWrap(type.t, RP.last.from, RP.last.to, RP.last.scope, html);
      document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden'); $('repMsg').textContent = '';
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (type.id === 'conv') {
      const today = cairoDate(), n = daysBetween(from, to).length;
      const [pack, packAll, prev] = await Promise.all([loadPack(from, to), to >= today ? null : loadPack(from, today), loadPack(addDays(from, -n), addDays(from, -1)).catch(() => null)]);
      const r = computeDash({ from, to, ...pack }, dept, empId); RP.cur = r;
      const rAll = packAll ? computeDash({ from, to: today, ...packAll }, dept, empId) : r;
      const pr = prev ? computeDash({ from: addDays(from, -n), to: addDays(from, -1), ...prev }, dept, empId) : null; RP.prev = pr;
      const shut = lostIds(await loadPipeClients().catch(() => []));
      html = repConv(r, rAll, pr, shut);
    } else if (type.id === 'folders') { if (!canSeeFolders()) throw new Error('هذا التقرير متاح للإدارة ومشرفي الدعم الفني'); startFolders(); await new Promise(r => setTimeout(r, FD.map.size ? 0 : 2500)); html = repFolders(from, to, $('repEmp').value); }
    else if (type.id === 'support') { startSupport(); await new Promise(r => setTimeout(r, S.projects.size ? 0 : 1500)); html = repSupport(from, to, empId); }
    else {
      const n = daysBetween(from, to).length;
      const [pack, prev] = await Promise.all([loadPack(from, to), loadPack(addDays(from, -n), addDays(from, -1)).catch(() => null)]);
      const r = computeDash({ from, to, ...pack }, dept, empId); RP.cur = r;
      const pr = prev ? computeDash({ from: addDays(from, -n), to: addDays(from, -1), ...prev }, dept, empId) : null;
      RP.prev = pr;
      html = { team: repTeam, emp: repEmp, actions: repActions, att: repAtt, clients: repClients }[type.id](r, pr, empId);
    }
    const emp = state.employees.find(e => e.id === empId);
    const scope = emp ? emp.name : (dept || 'جميع الأقسام');
    RP.last = { type, from, to, scope };
    $('repDoc').innerHTML = repWrap(type.t, from, to, scope, html);
    document.querySelector('.repbuilder').classList.add('hidden');
    $('repOut').classList.remove('hidden'); $('repMsg').textContent = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { $('repMsg').innerHTML = `<b class="red">تعذّر إعداد التقرير: ${esc(e.message)}</b>`; }
  finally { btn.disabled = false; }
}
function repWrap(title, from, to, scope, body) {
  const now = new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, dateStyle: 'long', timeStyle: 'short' }).format(new Date());
  const no = 'RPT-' + cairoDate().replace(/-/g, '') + '-' + String(Date.now()).slice(-4);
  return `<div class="rhead"><div class="org"><span class="logo"><i class="fa-solid fa-heart-pulse"></i></span><div><h2>${esc(title)}</h2><div class="sub">منصة نبضي — نظام إدارة علاقات العملاء</div></div></div>
    <div class="rmeta">رقم التقرير: <b>${no}</b><br>تاريخ الإصدار: ${esc(now)}<br>أعدّه: ${esc(actor())}</div></div>
    <div class="rinfo"><div>الفترة: <b>${from === to ? fmtDate(from) : `من ${fmtDate(from)} إلى ${fmtDate(to)}`}</b></div><div>عدد الأيام: <b>${daysBetween(from, to).length}</b></div><div>النطاق: <b>${esc(scope)}</b></div></div>
    ${body}
    <div class="rsign"><div>إعداد</div><div>مراجعة</div><div>اعتماد الإدارة</div></div>
    <div class="rfoot"><span>منصة نبضي — تقرير سري للاستخدام الداخلي</span><span>${no}</span></div>`;
}
const rk = (l, v, d = '') => `<div class="rkpi"><span>${l}</span><b>${v}</b>${d}</div>`;
function rdelta(a, b) { if (b == null) return ''; if (!b && !a) return '<em>—</em>'; if (!b) return '<em style="color:#16a34a">جديد</em>'; const d = Math.round((a - b) * 100 / b); return `<em style="color:${d >= 0 ? '#16a34a' : '#dc2626'}">${d > 0 ? '▲' : d < 0 ? '▼' : ''} ${Math.abs(d)}% عن الفترة السابقة</em>`; }
function kpiBlock(r, pr) {
  const k = r.k, p = pr?.k;
  return `<div class="rsec"><h3>المؤشرات الرئيسية <span class="muted small noprint" style="font-weight:600">(اضغط على أي مؤشر لعرض تقريره التفصيلي)</span></h3><div class="rkpis">${KPI_LIST.map(x => `<div class="rkpi click" data-kpi="${x.k}" data-src="rep"><span>${x.l}</span><b>${x.k === 'rate' ? k.rate + '%' : fmt(k[x.k])}</b>${rdelta(k[x.k], p?.[x.k])}</div>`).join('')}</div></div>`;
}
function summaryNote(r, pr) {
  const k = r.k, best = r.rows.find(x => x.n), parts = [];
  parts.push(`سُجِّل خلال الفترة <b>${fmt(k.n)}</b> إجراءً، بنسبة رد على المكالمات بلغت <b>${k.rate}%</b>`);
  if (pr) { const d = pr.k.n ? Math.round((k.n - pr.k.n) * 100 / pr.k.n) : null; if (d != null) parts.push(`${d >= 0 ? 'بزيادة' : 'بانخفاض'} قدرها <b>${Math.abs(d)}%</b> مقارنة بالفترة السابقة`); }
  if (best && r.rows.length > 1) parts.push(`وجاء <b>${esc(best.e.name)}</b> في المركز الأول بعدد <b>${fmt(best.n)}</b> إجراءً`);
  if (k.interested) parts.push(`وأبدى <b>${fmt(k.interested)}</b> عميلًا اهتمامهم`);
  if (k.signed) parts.push(`وتم توقيع <b>${k.signed}</b> عقدًا`);
  return `<div class="rsec"><h3>الملخص التنفيذي</h3><div class="rnote">${parts.join('، ')}.</div></div>`;
}
function empTable(r) {
  const tot = f => r.rows.reduce((s, x) => s + x[f], 0), tc = tot('calls'), tn = tot('na');
  return `<div class="rsec"><h3>أداء الموظفين</h3><table class="rtbl"><thead><tr><th>#</th><th class="l">الموظف</th><th>القسم</th><th>أيام الحضور</th><th>ساعات العمل</th><th>الإجراءات</th><th>تم الرد</th><th>لم يُرد</th><th>نسبة الرد</th><th>واتساب</th><th>عملاء مهتمون</th><th>اجتماعات محددة</th><th>اجتماعات تمت</th><th>عقود مُرسلة</th><th>عقود موقّعة</th><th>عملاء جدد</th></tr></thead><tbody>
    ${r.rows.map((x, i) => `<tr><td>${i + 1}</td><td class="l"><b>${esc(x.e.name)}</b></td><td>${esc(x.e.department || '')}</td><td>${x.daysP}</td><td>${hrsTxt(x.work)}</td><td><b>${x.n}</b></td><td>${x.calls}</td><td>${x.na}</td><td>${x.calls + x.na ? x.rate + '%' : '—'}</td><td>${x.wa}</td><td>${x.interested}</td><td>${x.meetSet}</td><td>${x.meet}</td><td>${x.sent}</td><td>${x.signed}</td><td>${x.newC}</td></tr>`).join('')}
    <tr class="tot"><td></td><td class="l">الإجمالي</td><td></td><td>${tot('daysP')}</td><td>${hrsTxt(tot('work'))}</td><td>${tot('n')}</td><td>${tc}</td><td>${tn}</td><td>${pct(tc, tc + tn)}%</td><td>${tot('wa')}</td><td>${tot('interested')}</td><td>${tot('meetSet')}</td><td>${tot('meet')}</td><td>${tot('sent')}</td><td>${tot('signed')}</td><td>${tot('newC')}</td></tr></tbody></table></div>`;
}
function dailyTable(r) {
  const rows = r.byDay.filter(x => x.n || r.days.length <= 31);
  const T = r.T, c = (d, cat) => new Set(T.filter(t => t.date === d && ccat(t) === cat).map(t => t.clientId || plain(t.customer))).size;
  return `<div class="rsec"><h3>التوزيع اليومي</h3>${r.byDay.some(x => x.n) ? trendSvg(r.byDay) : ''}<table class="rtbl" style="margin-top:10px"><thead><tr><th class="l">اليوم</th><th>التاريخ</th><th>الإجراءات</th><th>تم الرد</th><th>لم يُرد</th><th>واتساب</th><th>عملاء مهتمون</th><th>اجتماعات تمت</th><th>عقود مُرسلة</th><th>عقود موقّعة</th></tr></thead><tbody>
    ${rows.map(x => `<tr><td class="l">${dayName(x.d)}</td><td>${fmtDate(x.d)}</td><td><b>${x.n}</b></td><td>${x.calls}</td><td>${x.na}</td><td>${x.wa}</td><td>${c(x.d, CAT.interested)}</td><td>${c(x.d, CAT.meet)}</td><td>${c(x.d, CAT.sent)}</td><td>${c(x.d, CAT.signed)}</td></tr>`).join('')}</tbody></table></div>`;
}
function funnelTable(r) {
  const tot = r.funnel.reduce((s, x) => s + x.n, 0);
  return `<div class="rsec"><h3>الإجراءات حسب مرحلة البيع</h3>${r.funnel.length ? `<table class="rtbl"><thead><tr><th class="l">المرحلة</th><th>العدد</th><th>النسبة</th></tr></thead><tbody>${r.funnel.map(x => `<tr><td class="l">${esc(x.s)}</td><td>${x.n}</td><td>${pct(x.n, tot)}%</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا توجد بيانات</div>'}</div>`;
}
function cityTable(r) {
  return `<div class="rsec"><h3>أكثر المدن نشاطًا</h3>${r.cities.length ? `<table class="rtbl"><thead><tr><th class="l">المدينة</th><th>عدد الإجراءات</th><th>النسبة</th></tr></thead><tbody>${r.cities.map(([l, v]) => `<tr><td class="l">${esc(l)}</td><td>${v}</td><td>${pct(v, r.k.n)}%</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا توجد بيانات</div>'}</div>`;
}
function actionsTable(T, title = 'تفاصيل الإجراءات') {
  const list = [...T].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  RP.rows = list;
  return `<div class="rsec"><h3>${title} (${list.length})</h3>${list.length ? `<table class="rtbl"><thead><tr><th>#</th><th>التاريخ</th><th>الوقت</th><th class="l">الموظف</th><th class="l">العميل</th><th>الجوال</th><th>المدينة</th><th>الإجراء</th><th class="l">الملاحظات</th><th>المتابعة التالية</th></tr></thead><tbody>${list.map((t, i) => `<tr><td>${i + 1}</td><td>${fmtDate(t.date)}</td><td>${esc(t.time || '')}</td><td class="l">${esc(t.agent || '')}</td><td class="l">${esc(t.customer || '')}</td><td dir="ltr">${esc(t.phone || '')}</td><td>${esc(t.city || '')}</td><td>${esc(t.category || '')}</td><td class="note">${esc(tNote(t))}</td><td>${t.nextFollowUpDate ? fmtDate(t.nextFollowUpDate) + ' ' + esc(t.nextFollowUpTime || '') : '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا توجد إجراءات خلال الفترة</div>'}</div>`;
}
function repTeam(r, pr) { RP.rows = null; RP.sheet = r; return summaryNote(r, pr) + kpiBlock(r, pr) + empTable(r) + convFunnelSec(convCompute(r.T), convCompute(pr?.T || []), 'قمع التحويل خلال الفترة') + dailyTable(r) + funnelTable(r) + cityTable(r); }
function repEmp(r, pr, empId) {
  const x = r.rows[0]; RP.sheet = r;
  const att = r.A.filter(a => r.match(a.employeeId, a.employeeName)?.id === empId).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const attHtml = `<div class="rsec"><h3>سجل الحضور</h3>${att.length ? `<table class="rtbl"><thead><tr><th class="l">اليوم</th><th>التاريخ</th><th>الحضور</th><th>الانصراف</th><th>الاستراحة</th><th>ساعات العمل</th></tr></thead><tbody>${att.map(a => { const m = attMetrics(a); return `<tr><td class="l">${dayName(a.date)}</td><td>${fmtDate(a.date)}</td><td>${fmtTime(a.checkInAt)}</td><td>${fmtTime(a.checkOutAt)}</td><td>${hrsTxt(m.brk)}</td><td><b>${hrsTxt(m.work)}${m.extra ? ` <span class="amber">(+${hrsTxt(m.extra)} إضافي)</span>` : ''}</b></td></tr>`; }).join('')}<tr class="tot"><td class="l" colspan="5">الإجمالي (${att.length} يوم)</td><td>${hrsTxt(att.reduce((s, a) => s + attMetrics(a).work, 0))}</td></tr></tbody></table>` : '<div class="rempty">لا توجد سجلات حضور</div>'}</div>`;
  return summaryNote(r, pr) + kpiBlock(r, pr) + (x ? `<div class="rinfo"><div>القسم: <b>${esc(x.e.department || '—')}</b></div><div>أيام الحضور: <b>${x.daysP}</b></div><div>إجمالي ساعات العمل: <b>${hrsTxt(x.work)}</b></div><div>متوسط الإجراءات يوميًا: <b>${Math.round(x.n / Math.max(1, x.daysP || r.days.length) * 10) / 10}</b></div></div>` : '') + dailyTable(r) + attHtml + funnelTable(r) + actionsTable(r.T);
}
function repActions(r) { RP.sheet = null; const cat = $('repCat').value; const T = cat ? r.T.filter(t => (LEGACY[t.category] || t.category) === cat) : r.T; return actionsTable(T, cat ? `إجراءات «${cat}»` : 'تفاصيل الإجراءات'); }
function repAtt(r) {
  RP.sheet = null; RP.rows = null;
  const wd = r.days.filter(d => d <= cairoDate() && new Date(d + 'T12:00:00Z').getUTCDay() !== 5).length;
  const sum = `<div class="rsec"><h3>ملخص الحضور</h3><div class="rnote" style="margin-bottom:8px">أيام العمل المحتسبة خلال الفترة: <b>${wd}</b> يوم (باستثناء أيام الجمعة)</div><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>القسم</th><th>أيام الحضور</th><th>أيام الغياب</th><th>إجمالي ساعات العمل</th><th>متوسط الساعات يوميًا</th></tr></thead><tbody>${r.rows.map(x => `<tr><td class="l"><b>${esc(x.e.name)}</b></td><td>${esc(x.e.department || '')}</td><td>${x.daysP}</td><td><b style="color:${wd - x.daysP > 0 ? '#dc2626' : 'inherit'}">${Math.max(0, wd - x.daysP)}</b></td><td>${hrsTxt(x.work)}</td><td>${x.daysP ? hrsTxt(x.work / x.daysP) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  const recs = [...r.A].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.employeeName).localeCompare(String(b.employeeName), 'ar'));
  RP.att = recs;
  const det = `<div class="rsec"><h3>السجل اليومي</h3>${recs.length ? `<table class="rtbl"><thead><tr><th>التاريخ</th><th class="l">الموظف</th><th>الحضور</th><th>الانصراف</th><th>الاستراحة</th><th>ساعات العمل</th></tr></thead><tbody>${recs.map(a => { const m = attMetrics(a); return `<tr><td>${fmtDate(a.date)}</td><td class="l">${esc(a.employeeName || '')}</td><td>${fmtTime(a.checkInAt)}</td><td>${fmtTime(a.checkOutAt)}</td><td>${hrsTxt(m.brk)}</td><td><b>${hrsTxt(m.work)}${m.extra ? ` <span class="amber">(+${hrsTxt(m.extra)} إضافي)</span>` : ''}</b></td></tr>`; }).join('')}</tbody></table>` : '<div class="rempty">لا توجد سجلات</div>'}</div>`;
  return sum + det;
}
function repClients(r) {
  RP.sheet = null; RP.rows = null;
  const list = [...r.C].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); RP.clients = list;
  const by = new Map(); list.forEach(c => by.set(c.addedBy || '—', (by.get(c.addedBy || '—') || 0) + 1));
  return `<div class="rsec"><h3>العملاء الجدد حسب الموظف</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>العدد</th></tr></thead><tbody>${[...by].sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td class="l">${esc(n)}</td><td>${v}</td></tr>`).join('') || '<tr><td colspan="2">لا يوجد</td></tr>'}<tr class="tot"><td class="l">الإجمالي</td><td>${list.length}</td></tr></tbody></table></div>
  <div class="rsec"><h3>قائمة العملاء (${list.length})</h3>${list.length ? `<table class="rtbl"><thead><tr><th>#</th><th>تاريخ التسجيل</th><th class="l">اسم الجهة</th><th>الجوال</th><th>المدينة</th><th>نوع الجهة</th><th>المرحلة الحالية</th><th class="l">سجّله</th></tr></thead><tbody>${list.map((c, i) => `<tr><td>${i + 1}</td><td>${fmtDate(cairoDate(new Date(c.createdAt)))}</td><td class="l">${esc(c.name)}</td><td dir="ltr">${esc(c.phone || '')}</td><td>${esc(c.city || '')}</td><td>${esc(c.entityType || '')}</td><td>${esc(normStage(c.stage))}${isLost(c) ? ' (غير مهتم)' : ''}</td><td class="l">${esc(c.addedBy || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا يوجد عملاء جدد خلال الفترة</div>'}</div>`;
}
// ---------- تقرير التحويل والمبيعات ----------
// المرحلة تُحسب من سجل الإجراءات (مش من المرحلة الحالية للعميل)، فالعميل المهتم يفضل محسوب حتى لو اتعمل بعده إجراء
const SIDX = s => STAGES.indexOf(s);
const CONV_STEPS = [
  { k: 'touched', l: 'تم التواصل', i: 0 },
  { k: 'interested', l: 'عميل مهتم', i: SIDX('عميل مهتم') },
  { k: 'meetSet', l: 'اتفاق على اجتماع', i: SIDX('الاتفاق على الاجتماع') },
  { k: 'meet', l: 'اجتماع تم', i: SIDX('عقد اجتماع') },
  { k: 'sent', l: 'عقد مُرسل', i: SIDX('إرسال العقد') },
  { k: 'signed', l: 'عقد موقّع (مبيعات)', i: SIDX('توقيع العقد') },
  { k: 'active', l: 'جهة مفعّلة', i: SIDX('تفعيل الجهة') }
];
const CONV_OUT = [
  { k: 'won', l: 'تحوّل إلى تعاقد', c: '#16a34a', min: SIDX('توقيع العقد') },
  { k: 'contract', l: 'في مرحلة التعاقد', c: '#ea580c', min: SIDX('الاتفاق على التعاقد') },
  { k: 'meeting', l: 'في مرحلة الاجتماعات', c: '#7c3aed', min: SIDX('الاتفاق على الاجتماع') },
  { k: 'only', l: 'مهتم فقط', c: '#d946ef', min: SIDX('عميل مهتم') }
];
// من أُقفل ملفه قبل التوقيع يُحتسب «غير مهتم» لا «مهتم فقط يحتاج إلى متابعة»
const CONV_LOST = { k: 'lost', l: 'غير مهتم (ملف مقفول)', c: '#64748b' };
const convOutcome = (idx, lost) => { const o = CONV_OUT.find(o => idx >= o.min) || CONV_OUT[CONV_OUT.length - 1]; return lost && o.k !== 'won' ? CONV_LOST : o; };
function convCompute(T) {
  const m = new Map();
  [...T].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(t => {
    const key = t.clientId || plain(t.customer); if (!key) return;
    const idx = t.affectsFunnel === false ? 0 : Math.max(0, SIDX(normStage(t.category)));
    let c = m.get(key);
    if (!c) { c = { key, name: t.customer || '', phone: t.phone || '', city: t.city || 'غير محدد', entity: t.entityType || 'غير محدد', agent: t.agent || '—', max: -1, firstAt: t.date, last: t, stageAt: {} }; m.set(key, c); }
    if (idx > c.max) c.max = idx;
    CONV_STEPS.forEach(s => { if (idx >= s.i && !c.stageAt[s.k]) c.stageAt[s.k] = t.date; });
    c.last = t; c.agent = t.agent || c.agent;
    if (t.city) c.city = t.city; if (t.entityType) c.entity = t.entityType;
  });
  const list = [...m.values()];
  const cnt = Object.fromEntries(CONV_STEPS.map(s => [s.k, list.filter(c => c.max >= s.i).length]));
  return { list, cnt };
}
const convRate = (a, b) => b ? Math.round(a * 1000 / b) / 10 : 0;
function convFunnelSec(cv, pcv, title) {
  const c = cv.cnt, p = pcv?.list.length ? pcv.cnt : null, base = c.touched;
  const W = 640, rowH = 34, H = CONV_STEPS.length * rowH + 6;
  const bars = CONV_STEPS.map((s, i) => {
    const v = c[s.k], w = base ? Math.max(4, (W - 230) * v / base) : 4, y = i * rowH + 4;
    return `<text x="${W - 4}" y="${y + 20}" font-size="12" font-weight="700" fill="#333" text-anchor="end">${s.l}</text><rect x="${W - 140 - w}" y="${y + 4}" width="${w}" height="${rowH - 10}" rx="5" fill="hsl(${290 - i * 22} 55% ${50 + i * 2}%)"/><text x="${W - 146 - w}" y="${y + 21}" font-size="12" font-weight="700" fill="#333" text-anchor="end">${fmt(v)} · ${convRate(v, base)}%</text>`;
  }).join('');
  const svg = base ? `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;display:block;margin:0 auto 10px;direction:ltr" direction="ltr">${bars}</svg>` : '';
  return `<div class="rsec"><h3>${title}</h3>${base ? svg + `<table class="rtbl"><thead><tr><th class="l">المرحلة</th><th>عدد العملاء</th><th>النسبة من المرحلة السابقة</th><th>النسبة من إجمالي من تم التواصل معهم</th>${p ? '<th>الفترة السابقة</th>' : ''}</tr></thead><tbody>${CONV_STEPS.map((s, i) => `<tr><td class="l"><b>${s.l}</b></td><td><b>${fmt(c[s.k])}</b></td><td>${i ? convRate(c[s.k], c[CONV_STEPS[i - 1].k]) + '%' : '—'}</td><td>${convRate(c[s.k], base)}%</td>${p ? `<td>${fmt(p[s.k])}</td>` : ''}</tr>`).join('')}</tbody></table><div class="rnote" style="margin-top:8px">يُحتسب العميل مرة واحدة في كل مرحلة وصل إليها أو تجاوزها خلال الفترة، حتى لو انتقل بعدها إلى مرحلة أخرى. مثال: العميل الذي أبدى اهتمامه ثم حُدد له اجتماع يُحتسب في «عميل مهتم» وفي «اتفاق على اجتماع» معًا.</div>` : '<div class="rempty">لا توجد بيانات خلال الفترة</div>'}</div>`;
}
function convGroupTable(list, by, title, label) {
  const g = new Map();
  list.forEach(c => { const k = by(c) || 'غير محدد'; const x = g.get(k) || { t: 0, i: 0, m: 0, s: 0 }; x.t++; if (c.max >= CONV_STEPS[1].i) x.i++; if (c.max >= CONV_STEPS[2].i) x.m++; if (c.max >= CONV_STEPS[5].i) x.s++; g.set(k, x); });
  const rows = [...g].sort((a, b) => b[1].s - a[1].s || b[1].i - a[1].i || b[1].t - a[1].t);
  if (!rows.length) return '';
  const T = rows.reduce((a, [, x]) => ({ t: a.t + x.t, i: a.i + x.i, m: a.m + x.m, s: a.s + x.s }), { t: 0, i: 0, m: 0, s: 0 });
  const tr = (n, x, cls = '') => `<tr${cls}><td class="l">${cls ? n : `<b>${esc(n)}</b>`}</td><td>${x.t}</td><td>${x.i}</td><td>${convRate(x.i, x.t)}%</td><td>${x.m}</td><td>${x.s}</td><td>${convRate(x.s, x.i)}%</td><td><b>${convRate(x.s, x.t)}%</b></td></tr>`;
  return `<div class="rsec"><h3>${title}</h3><table class="rtbl"><thead><tr><th class="l">${label}</th><th>تم التواصل</th><th>مهتمون</th><th>نسبة الاهتمام</th><th>وصلوا لاجتماع</th><th>عقود موقّعة</th><th>من مهتم إلى تعاقد</th><th>التحويل الكلي</th></tr></thead><tbody>${rows.map(([n, x]) => tr(n, x)).join('')}${tr('الإجمالي', T, ' class="tot"')}</tbody></table></div>`;
}
function repConv(r, rAll, pr, shut = new Set()) {
  RP.sheet = null; RP.rows = null;
  const cv = convCompute(r.T), pcv = pr ? convCompute(pr.T) : null;
  const allMap = new Map(convCompute(rAll.T).list.map(c => [c.key, c]));
  // العملاء اللي أبدوا اهتمامهم خلال الفترة ومصيرهم حتى اليوم
  const coh = cv.list.filter(c => c.max >= CONV_STEPS[1].i).map(c => { const a = allMap.get(c.key) || c; return { ...c, now: a.max, nowLast: a.last, out: convOutcome(a.max, shut.has(String(c.key))), signedAt: a.stageAt.signed, intAt: c.stageAt.interested }; });
  const OUTS = coh.some(c => c.out === CONV_LOST) ? [...CONV_OUT, CONV_LOST] : CONV_OUT;
  const oc = Object.fromEntries(OUTS.map(o => [o.k, coh.filter(c => c.out.k === o.k).length]));
  const won = coh.filter(c => c.out.k === 'won' && c.signedAt && c.intAt);
  const avgDays = won.length ? Math.round(won.reduce((s, c) => s + Math.max(0, daysBetween(c.intAt, c.signedAt).length - 1), 0) / won.length * 10) / 10 : null;
  const c = cv.cnt, pc = pcv?.cnt;
  const lateNote = rAll !== r ? `حتى تاريخ ${fmtDate(rAll.to)}` : 'حتى نهاية الفترة';
  const kp = `<div class="rsec"><h3>المؤشرات الرئيسية</h3><div class="rkpis">${rk('عملاء تم التواصل معهم', fmt(c.touched), rdelta(c.touched, pc?.touched))}${rk('عملاء مهتمون', fmt(c.interested), rdelta(c.interested, pc?.interested))}${rk('نسبة الاهتمام', convRate(c.interested, c.touched) + '%', '<em>من تم التواصل معهم</em>')}${rk('وصلوا لاجتماع', fmt(c.meetSet), rdelta(c.meetSet, pc?.meetSet))}${rk('عقود موقّعة', fmt(c.signed), rdelta(c.signed, pc?.signed))}${rk('من مهتم إلى تعاقد', convRate(c.signed, c.interested) + '%', '<em>خلال الفترة</em>')}${rk('التحويل الكلي', convRate(c.signed, c.touched) + '%', '<em>من التواصل إلى التعاقد</em>')}${rk('متوسط مدة التحويل', avgDays == null ? '—' : avgDays + ' يوم', '<em>من الاهتمام إلى التوقيع</em>')}</div></div>`;
  const parts = [`تم التواصل مع <b>${fmt(c.touched)}</b> عميلًا خلال الفترة`, `أبدى منهم <b>${fmt(c.interested)}</b> اهتمامهم (<b>${convRate(c.interested, c.touched)}%</b>)`];
  if (coh.length) parts.push(`ومن بين العملاء المهتمين، تحوّل <b>${oc.won}</b> إلى تعاقد (<b>${convRate(oc.won, coh.length)}%</b>) ${lateNote}، بينما بقي <b>${oc.only}</b> في مرحلة «مهتم فقط» (<b>${convRate(oc.only, coh.length)}%</b>) ويحتاجون إلى متابعة`);
  const sum = `<div class="rsec"><h3>الملخص التنفيذي</h3><div class="rnote">${parts.join('، ')}.</div></div>`;
  const outBar = coh.length ? `<div style="display:flex;height:22px;border-radius:6px;overflow:hidden;margin:4px 0 10px">${OUTS.filter(o => oc[o.k]).map(o => `<div title="${o.l}" style="background:${o.c};width:${oc[o.k] * 100 / coh.length}%;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center">${convRate(oc[o.k], coh.length)}%</div>`).join('')}</div>` : '';
  const outSec = `<div class="rsec"><h3>مصير العملاء المهتمين (${coh.length}) — ${lateNote}</h3>${coh.length ? outBar + `<table class="rtbl"><thead><tr><th class="l">النتيجة</th><th>عدد العملاء</th><th>النسبة</th></tr></thead><tbody>${OUTS.map(o => `<tr><td class="l"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${o.c};margin-left:6px"></span><b>${o.l}</b></td><td>${oc[o.k]}</td><td>${convRate(oc[o.k], coh.length)}%</td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td><td>${coh.length}</td><td>100%</td></tr></tbody></table>` : '<div class="rempty">لا يوجد عملاء مهتمون خلال الفترة</div>'}</div>`;
  const empSec = convGroupTable(cv.list, x => x.agent, 'التحويل حسب الموظف', 'الموظف');
  const citySec = convGroupTable(cv.list, x => x.city, 'التحويل حسب المدينة', 'المدينة');
  const entSec = convGroupTable(cv.list, x => x.entity, 'التحويل حسب نوع الجهة', 'نوع الجهة');
  const order = { lost: -1, ...Object.fromEntries(CONV_OUT.map((o, i) => [o.k, i])) };
  const lst = [...coh].sort((a, b) => order[b.out.k] - order[a.out.k] || String(a.intAt).localeCompare(String(b.intAt)));
  RP.conv = lst;
  const listSec = `<div class="rsec"><h3>قائمة العملاء المهتمين ومتابعتهم (${lst.length})</h3>${lst.length ? `<table class="rtbl"><thead><tr><th>#</th><th class="l">العميل</th><th>الجوال</th><th>المدينة</th><th class="l">الموظف</th><th>تاريخ الاهتمام</th><th>أبعد مرحلة وصل لها</th><th>النتيجة</th><th>آخر إجراء</th><th>المتابعة التالية</th></tr></thead><tbody>${lst.map((x, i) => `<tr><td>${i + 1}</td><td class="l">${esc(x.name)}</td><td dir="ltr">${esc(x.phone)}</td><td>${esc(x.city)}</td><td class="l">${esc(x.agent)}</td><td>${fmtDate(x.intAt)}</td><td>${esc(STAGES[x.now] || '')}</td><td><b style="color:${x.out.c}">${x.out.l}</b></td><td>${esc(ccat(x.nowLast) || '')}<div class="small muted">${fmtDate(x.nowLast?.date)}</div></td><td>${x.nowLast?.nextFollowUpDate && x.out !== CONV_LOST ? fmtDate(x.nowLast.nextFollowUpDate) : x.out === CONV_LOST ? '—' : '<span class="red">لا توجد</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا يوجد</div>'}</div>`;
  return sum + kp + convFunnelSec(cv, pcv, 'قمع التحويل') + outSec + empSec + citySec + entSec + listSec;
}
// ---------- تقرير خط المبيعات الحالي ----------
// ===== تقرير متابعة التعاقدات (يجمع نظام العقود + ملفات العملاء + الـCRM) =====
const CS = { both: ['موقّع من الطرفين', '#16a34a'], client: ['موقّع من نبضي — بانتظار توقيع الجهة', '#d97706'], approval: ['بانتظار اعتماد نبضي', '#7c3aed'], none: ['لم يُوقَّع بعد', '#94a3b8'] };
const DS = { done: ['تم رفع البيانات بالكامل على المنصة', '#16a34a'], basic: ['تم رفع البيانات الأساسية', '#2563eb'], progress: ['جاري رفع البيانات', '#7c3aed'], none: ['لم تُرفع البيانات بعد', '#dc2626'] };
const AR_MONTHS = [['يناير'], ['فبراير'], ['مارس'], ['ابريل', 'أبريل', 'إبريل'], ['مايو'], ['يونيو', 'يونية'], ['يوليو', 'يوليه'], ['اغسطس', 'أغسطس'], ['سبتمبر'], ['اكتوبر', 'أكتوبر'], ['نوفمبر'], ['ديسمبر']];
function arDate(t) {
  t = String(t || '').trim(); if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  let m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?/);
  let d, mo, y;
  if (m) { d = +m[1]; mo = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0; }
  else { m = t.match(/(\d{1,2})\s*([؀-ۿ]+)(?:\s*(\d{4}))?/); if (!m) return ''; d = +m[1]; mo = AR_MONTHS.findIndex(a => a.includes(m[2])) + 1; y = m[3] ? +m[3] : 0; if (!mo) return ''; }
  if (!y) { const now = cairoDate(); y = +now.slice(0, 4); if (mo > +now.slice(5, 7)) y--; }
  if (mo > 12 && d <= 12) [d, mo] = [mo, d];
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
async function repContracts(from, to, dept, empId) {
  if (!FD.map.size) { try { (await getDocs(col('clientFolders'))).forEach(d => putDoc(FD.map, d)); } catch (e) {} }
  await loadContracts(true).catch(() => {});
  const clients = (await loadPipeClients()).filter(c => !c.deletedAt);
  const iSign = SI('توقيع العقد'), inR = d => d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  const ownerOf = (...names) => { for (const n of names.filter(Boolean)) { const c = clients.find(x => nmMatch(x.name, n) || nmMatch(x.contractTradeName, n)); if (c) return c; } return null; };
  const items = [], usedCt = new Set();
  for (const f of fdLive()) {
    const nm = String(f.centerName || f.clientName || '').trim(); if (!nm) continue;
    const k = CT.list.find(x => nmMatch(nm, x.name) || nmMatch(nm, x.trade) || nmMatch(f.clientName, x.name) || nmMatch(f.clientName, x.trade)); if (k) usedCt.add(k.no);
    const c = ownerOf(nm, f.clientName), m = yes(f.signMgmt) || !!(k && ctApproved(k)), cl = yes(f.signClient);
    items.push({ name: nm, emp: String(f.agent || '').trim() || (c && c.addedBy) || (k && k.staff) || 'غير محدد', sign: m && cl ? 'both' : m ? 'client' : (k && !ctApproved(k) && !ctRejected(k)) ? 'approval' : 'none', data: FD_UP.some(x => x[0] === f.uploadStatus) ? f.uploadStatus : 'none', no: k ? k.no : '', date: arDate(f.contractSentAt) || (k && (k.approvedAt || k.created) || '').slice(0, 10) });
  }
  for (const k of CT.list) {
    if (usedCt.has(k.no) || ctRejected(k)) continue;
    const c = ownerOf(k.trade, k.name), ok = ctApproved(k), cl = c && SI(c.stage) >= iSign;
    items.push({ name: k.trade || k.name, emp: (c && c.addedBy) || k.staff || 'غير محدد', sign: ok ? (cl ? 'both' : 'client') : 'approval', data: ok && cl ? 'none' : '', no: k.no, date: String(k.approvedAt || k.created || '').slice(0, 10) });
  }
  const emp = state.employees.find(e => e.id === empId);
  const deptNames = dept ? new Set(state.employees.filter(e => e.department === dept).map(e => normName(e.name))) : null;
  const undated = items.filter(x => !x.date);
  let list = items.filter(x => x.date && inR(x.date)).filter(x => !emp || nmMatch(x.emp, emp.name)).filter(x => !deptNames || [...deptNames].some(n => nmMatch(n, x.emp)));
  list.forEach(x => { x.emp = String(x.emp).trim(); const e = state.employees.find(y => nmMatch(y.name, x.emp)); if (e) x.emp = e.name; });
  const n = list.length, cnt = k => list.filter(x => x.sign === k).length, both = cnt('both'), wait = cnt('client'), appr = cnt('approval');
  const signedAll = list.filter(x => x.sign === 'both'), dc = k => signedAll.filter(x => x.data === k);
  const by = new Map(); list.forEach(x => { const r = by.get(x.emp) || { both: 0, client: 0, approval: 0, none: 0, n: 0 }; r[x.sign]++; r.n++; by.set(x.emp, r); });
  const emps = [...by.entries()].sort((a, b) => b[1].both - a[1].both || b[1].n - a[1].n);
  const bar = r => `<div style="display:flex;height:10px;border-radius:5px;overflow:hidden;background:#eee;min-width:120px">${['both', 'client', 'approval', 'none'].map(k => r[k] ? `<span style="width:${r[k] * 100 / r.n}%;background:${CS[k][1]}"></span>` : '').join('')}</div>`;
  const tag = ([t, c]) => `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;background:${c}1a;color:${c};font-weight:600">${esc(t)}</span>`;
  const names = arr => arr.length ? `<ul style="margin:6px 0;padding-inline-start:20px;columns:2">${arr.map(x => `<li>${esc(x.name)}</li>`).join('')}</ul>` : '<div class="rempty">لا يوجد</div>';
  const order = { both: 0, client: 1, approval: 2, none: 3 };
  let i = 0;
  const detail = emps.map(([e, r]) => `<tr><td colspan="4" style="background:#f5f3fa;font-weight:700">${esc(e)} — ${r.n} ${r.n === 1 ? 'عقد' : r.n === 2 ? 'عقدان' : 'عقود'}</td></tr>` + list.filter(x => x.emp === e).sort((a, b) => order[a.sign] - order[b.sign]).map(x => `<tr><td>${++i}</td><td class="l"><b>${esc(x.name)}</b>${x.no ? ` <span class="muted small">${esc(x.no)}</span>` : ''}</td><td>${tag(CS[x.sign])}</td><td>${x.data ? tag(DS[x.data]) : '—'}</td></tr>`).join('')).join('');
  return `<div class="rnote">يعرض التقرير العقود المرسلة خلال الفترة المختارة (حسب «تاريخ إرسال العقد» في ملف العميل، أو تاريخ إنشائه في نظام العقود)، وحالتها الحالية. «موقّع من نبضي» يعني أن العقد معتمد ومختوم من الإدارة، و«من الطرفين» يعني أن الجهة وقّعت أيضًا.</div>
  <div class="rsec"><h3>نظرة عامة على حالة العقود</h3><div class="rkpis">${rk('إجمالي العقود', n)}${rk('موقّعة من الطرفين', both, `<em>${pct(both, n)}%</em>`)}${rk('بانتظار توقيع الجهة', wait, `<em>${pct(wait, n)}%</em>`)}${rk('بانتظار اعتماد نبضي', appr)}${rk('نسبة إتمام التوقيع', pct(both, n) + '%')}</div></div>
  <div class="rsec"><h3>مرحلة رفع البيانات للعقود الموقّعة من الطرفين (${both})</h3><div class="rkpis">${rk('رفع البيانات بالكامل', dc('done').length)}${rk('رفع البيانات الأساسية', dc('basic').length)}${rk('جاري الرفع', dc('progress').length)}${rk('لم تُرفع بعد', dc('none').length)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px"><div><b style="color:${DS.done[1]}">تم رفع البيانات بالكامل (${dc('done').length})</b>${names(dc('done'))}</div><div><b style="color:${DS.basic[1]}">تم رفع البيانات الأساسية فقط (${dc('basic').length})</b>${names(dc('basic'))}</div></div></div>
  <div class="rsec"><h3>أداء الفريق حسب عدد العقود</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>موقّع من الطرفين</th><th>بانتظار توقيع الجهة</th><th>بانتظار الاعتماد</th><th>الإجمالي</th><th>نسبة التوقيع</th><th>التوزيع</th></tr></thead><tbody>${emps.map(([e, r]) => `<tr><td class="l"><b>${esc(e)}</b></td><td>${r.both}</td><td>${r.client}</td><td>${r.approval}</td><td><b>${r.n}</b></td><td>${pct(r.both, r.n)}%</td><td>${bar(r)}</td></tr>`).join('')}</tbody></table>
    <div class="rnote" style="margin-top:6px">نسبة التوقيع = العقود الموقّعة من الطرفين ÷ إجمالي عقود الموظف. الألوان: <span style="color:${CS.both[1]}">■</span> من الطرفين <span style="color:${CS.client[1]}">■</span> بانتظار الجهة <span style="color:${CS.approval[1]}">■</span> بانتظار الاعتماد</div></div>
  <div class="rsec"><h3>الإجراءات المقبلة</h3><table class="rtbl"><thead><tr><th class="l">الإجراء</th><th>العدد</th></tr></thead><tbody>
    <tr><td class="l">متابعة توقيع الجهات على العقود الموقّعة من نبضي، ثم استلام بياناتها</td><td>${wait}</td></tr>
    <tr><td class="l">استكمال رفع البيانات الكاملة للجهات التي رُفعت بياناتها الأساسية فقط</td><td>${dc('basic').length}</td></tr>
    <tr><td class="l">بدء رفع بيانات الجهات الموقّعة التي لم تُرفع بياناتها بعد</td><td>${dc('none').length + dc('progress').length}</td></tr>
    <tr><td class="l">مراجعة العقود بانتظار اعتماد الإدارة</td><td>${appr}</td></tr></tbody></table></div>
  <div class="rsec"><h3>تفاصيل العقود حسب الموظف (${n})</h3><table class="rtbl"><thead><tr><th>#</th><th class="l">الجهة</th><th>حالة العقد</th><th>حالة البيانات</th></tr></thead><tbody>${detail}</tbody></table></div>
  ${undated.length ? `<div class="rsec"><h3>ملفات بدون تاريخ إرسال عقد (${undated.length})</h3><div class="rnote">هذه الملفات لم تُحتسب في التقرير لعدم تسجيل «تاريخ إرسال العقد» في ملف العميل لدى الدعم الفني. يُرجى استكماله ليظهر العقد في الشهر الصحيح.</div>${names(undated)}</div>` : ''}`;
}
async function loadPipeClients() {
  if (accessOf(state.me) === 'employee') return liveClients();
  const hit = D.cache.get('allClients');
  if (hit && Date.now() - hit.at < 300000) return hit.list;
  const snap = await getDocs(col('clients')); const list = [];
  snap.forEach(d => { const c = d.data(); if (!c.deletedAt) list.push({ ...c, id: c.id || d.id, _docId: d.id }); });
  D.cache.set('allClients', { at: Date.now(), list });
  return list;
}
const PIPE_GROUPS = [
  { k: 'early', l: 'تواصل أولي', c: '#64748b', from: 0 },
  { k: 'hot', l: 'خط المبيعات النشط (مهتم حتى قبل التوقيع)', c: '#7c3aed', from: SIDX('عميل مهتم') },
  { k: 'won', l: 'متعاقدون (توقيع العقد فما بعده)', c: '#16a34a', from: SIDX('توقيع العقد') }
];
const pipeGroup = i => [...PIPE_GROUPS].reverse().find(g => i >= g.from);
const lastTouch = c => Math.max(+c.updatedAt || 0, Date.parse(c.stageUpdatedAt || '') || 0, Date.parse(c.lastActionAt || '') || 0, +c.createdAt || 0);
function repPipe(all0, dept, empSel, staleDays) {
  RP.sheet = null; RP.rows = null;
  const all = all0.filter(c => !isLost(c)); // الملفات المقفولة خارج خط المبيعات وتُعرض بعددها فقط
  const emps = dashEmployees(dept), allowed = new Set(emps.map(e => e.id)), match = empMatcher();
  const now = Date.now(), dayMs = 864e5;
  const list = all.map(c => { const e = match(c.addedById, c.addedBy); const i = SIDX(normStage(c.stage)); const lt = lastTouch(c); return { c, e, i, g: pipeGroup(i), lt, idle: lt ? Math.floor((now - lt) / dayMs) : null }; })
    .filter(x => x.e && allowed.has(x.e.id) && (!empSel || x.e.id === empSel));
  const shutN = all0.filter(isLost).filter(c => { const e = match(c.addedById, c.addedBy); return e && allowed.has(e.id) && (!empSel || e.id === empSel); }).length;
  const hot = list.filter(x => x.g.k === 'hot'), won = list.filter(x => x.g.k === 'won');
  const stale = hot.filter(x => x.idle == null || x.idle >= staleDays);
  const avgIdle = hot.length ? Math.round(hot.reduce((s, x) => s + (x.idle || 0), 0) / hot.length) : 0;
  const kp = `<div class="rsec"><h3>المؤشرات الرئيسية</h3><div class="rkpis">${rk('إجمالي العملاء', fmt(list.length))}${rk('في التواصل الأولي', fmt(list.length - hot.length - won.length))}${rk('في خط المبيعات النشط', fmt(hot.length), '<em>من «عميل مهتم» حتى قبل التوقيع</em>')}${rk('متعاقدون', fmt(won.length))}${rk('عملاء راكدون', `<em style="display:inline;font-size:20px;font-weight:800;color:${stale.length ? '#dc2626' : 'inherit'}">${fmt(stale.length)}</em>`, `<em>بدون إجراء منذ ${staleDays} أيام أو أكثر</em>`)}${rk('نسبة الركود', convRate(stale.length, hot.length) + '%', '<em>من خط المبيعات النشط</em>')}${rk('متوسط أيام آخر إجراء', avgIdle + ' يوم', '<em>للعملاء في خط المبيعات</em>')}${shutN ? rk('ملفات مقفولة: غير مهتم', fmt(shutN), '<em>غير محتسبة في الأرقام الأخرى</em>') : ''}</div></div>`;
  const sum = `<div class="rsec"><h3>الملخص التنفيذي</h3><div class="rnote">يوجد حاليًا <b>${fmt(list.length)}</b> عميلًا، منهم <b>${fmt(hot.length)}</b> في خط المبيعات النشط و<b>${fmt(won.length)}</b> متعاقدًا. ${stale.length ? `يحتاج <b style="color:#dc2626">${fmt(stale.length)}</b> عميلًا من خط المبيعات إلى متابعة عاجلة، إذ لم يُسجَّل عليهم أي إجراء منذ ${staleDays} أيام أو أكثر.` : 'جميع عملاء خط المبيعات تمت متابعتهم مؤخرًا.'}</div></div>`;
  const byStage = STAGES.map((s, i) => { const xs = list.filter(x => x.i === i); return { s, i, n: xs.length, st: xs.filter(x => x.g.k === 'hot' && (x.idle == null || x.idle >= staleDays)).length }; });
  const max = Math.max(1, ...byStage.map(x => x.n));
  const stageSec = `<div class="rsec"><h3>توزيع العملاء على المراحل الآن</h3><table class="rtbl"><thead><tr><th class="l">المرحلة</th><th>عدد العملاء</th><th>النسبة</th><th class="l" style="width:35%">الحجم</th><th>منهم راكدون</th></tr></thead><tbody>${byStage.map(x => `<tr><td class="l"><b>${esc(x.s)}</b></td><td>${fmt(x.n)}</td><td>${convRate(x.n, list.length)}%</td><td class="l"><div style="height:12px;border-radius:4px;background:${pipeGroup(x.i).c};width:${Math.max(x.n ? 2 : 0, x.n * 100 / max)}%"></div></td><td>${x.st ? `<b class="red">${x.st}</b>` : '—'}</td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td><td>${fmt(list.length)}</td><td>100%</td><td></td><td>${stale.length}</td></tr></tbody></table></div>`;
  const per = new Map(); list.forEach(x => { const r = per.get(x.e.id) || { e: x.e, t: 0, early: 0, hot: 0, won: 0, st: 0 }; r.t++; r[x.g.k]++; if (x.g.k === 'hot' && (x.idle == null || x.idle >= staleDays)) r.st++; per.set(x.e.id, r); });
  const pr = [...per.values()].sort((a, b) => b.hot - a.hot || b.won - a.won);
  const P = pr.reduce((a, r) => ({ t: a.t + r.t, early: a.early + r.early, hot: a.hot + r.hot, won: a.won + r.won, st: a.st + r.st }), { t: 0, early: 0, hot: 0, won: 0, st: 0 });
  const empSec = pr.length ? `<div class="rsec"><h3>خط المبيعات حسب الموظف</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>إجمالي العملاء</th><th>تواصل أولي</th><th>خط المبيعات النشط</th><th>متعاقدون</th><th>راكدون</th><th>نسبة الركود</th></tr></thead><tbody>${pr.map(r => `<tr><td class="l"><b>${esc(r.e.name)}</b></td><td>${r.t}</td><td>${r.early}</td><td>${r.hot}</td><td>${r.won}</td><td>${r.st ? `<b class="red">${r.st}</b>` : 0}</td><td>${convRate(r.st, r.hot)}%</td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td><td>${P.t}</td><td>${P.early}</td><td>${P.hot}</td><td>${P.won}</td><td>${P.st}</td><td>${convRate(P.st, P.hot)}%</td></tr></tbody></table></div>` : '';
  const sl = [...stale].sort((a, b) => b.i - a.i || (b.idle ?? 1e9) - (a.idle ?? 1e9));
  RP.pipe = sl;
  const staleSec = `<div class="rsec"><h3>العملاء الراكدون — يحتاجون متابعة (${sl.length})</h3><div class="rnote" style="margin-bottom:8px">مرتبون من الأقرب إلى التعاقد، ثم الأطول مدة بدون إجراء.</div>${sl.length ? `<table class="rtbl"><thead><tr><th>#</th><th class="l">العميل</th><th>الجوال</th><th>المدينة</th><th>نوع الجهة</th><th class="l">الموظف</th><th>المرحلة الحالية</th><th>آخر نشاط</th><th>أيام بدون إجراء</th></tr></thead><tbody>${sl.map((x, i) => `<tr><td>${i + 1}</td><td class="l">${esc(x.c.name || '')}</td><td dir="ltr">${esc(x.c.phone || '')}</td><td>${esc(x.c.city || '')}</td><td>${esc(x.c.entityType || '')}</td><td class="l">${esc(x.e.name)}</td><td>${esc(STAGES[x.i])}</td><td>${x.lt ? fmtDate(cairoDate(new Date(x.lt))) : '—'}</td><td><b class="red">${x.idle ?? '—'}</b></td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا يوجد عملاء راكدون 👏</div>'}</div>`;
  return sum + kp + stageSec + empSec + staleSec;
}

// ---------- المقارنة الشهرية ----------
function monthsChart(rs, series) {
  const W = 640, H = 230, pl = 34, pb = 30, pt = 12, n = rs.length;
  const max = Math.max(4, ...rs.flatMap(r => series.map(s => s.v(r))));
  const step = Math.ceil(max / 4), top = step * 4, gw = (W - pl - 8) / n, bw = gw * 0.8 / series.length;
  const y = v => pt + (H - pt - pb) * (1 - v / top);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = step * i; g += `<line x1="${pl}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" stroke="#eee9f5"/><text x="${pl - 6}" y="${y(v) + 4}" font-size="10" fill="#8a85a0" text-anchor="end">${v}</text>`; }
  rs.forEach((r, i) => {
    series.forEach((s, j) => { const v = s.v(r), x = pl + i * gw + gw * 0.1 + j * bw; g += `<rect x="${x}" y="${y(v)}" width="${Math.max(2, bw - 2)}" height="${H - pb - y(v)}" rx="2" fill="${s.c}"/>${v ? `<text x="${x + bw / 2 - 1}" y="${y(v) - 3}" font-size="9" fill="#555" text-anchor="middle">${v}</text>` : ''}`; });
    g += `<text x="${pl + i * gw + gw / 2}" y="${H - 10}" font-size="10" fill="#555" text-anchor="middle">${monthName(r.from.slice(0, 7))}</text>`;
  });
  const legend = `<div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap;font-size:11px;margin-top:4px">${series.map(s => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${s.c};margin-left:4px"></i>${s.l}</span>`).join('')}</div>`;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;display:block;margin:auto;direction:ltr" direction="ltr">${g}</svg>${legend}`;
}
function repMonthly(rs) {
  RP.sheet = null; RP.rows = null;
  const cvs = rs.map(r => convCompute(r.T).cnt);
  const M = [
    ['إجمالي الإجراءات', (r) => r.k.n], ['مكالمات تم الرد عليها', r => r.k.calls], ['مكالمات لم يُرد عليها', r => r.k.na], ['نسبة الرد', r => r.k.rate, '%'], ['رسائل واتساب', r => r.k.wa],
    ['عملاء تم التواصل معهم', r => r.k.touched], ['عملاء جدد', r => r.k.newC], ['عملاء مهتمون', r => r.k.interested], ['نسبة الاهتمام', (r, i) => convRate(cvs[i].interested, cvs[i].touched), '%'],
    ['اجتماعات تم الاتفاق عليها', r => r.k.meetSet], ['اجتماعات تمت', r => r.k.meet], ['عقود مُرسلة', r => r.k.sent], ['عقود موقّعة', r => r.k.signed],
    ['من مهتم إلى تعاقد', (r, i) => convRate(cvs[i].signed, cvs[i].interested), '%'], ['التحويل الكلي', (r, i) => convRate(cvs[i].signed, cvs[i].touched), '%'], ['أيام حضور الفريق', r => r.rows.reduce((s, x) => s + x.daysP, 0)]
  ];
  const last = rs.length - 1, cur = rs[last], partial = cur.to < addDays(addDays(cur.from, 32).slice(0, 8) + '01', -1);
  const chg = (a, b, unit) => { if (b == null) return '—'; if (unit === '%') { const d = Math.round((a - b) * 10) / 10; return `<b style="color:${d >= 0 ? '#16a34a' : '#dc2626'}">${d > 0 ? '▲' : d < 0 ? '▼' : ''} ${Math.abs(d)} نقطة</b>`; } return rdelta(a, b).replace(' عن الفترة السابقة', '') || '—'; };
  const tbl = `<div class="rsec"><h3>جدول المقارنة</h3><table class="rtbl"><thead><tr><th class="l">المؤشر</th>${rs.map((r, i) => `<th>${monthName(r.from.slice(0, 7))}${i === last && partial ? '<div style="font-size:9px;font-weight:400">(حتى ' + fmtDate(r.to) + ')</div>' : ''}</th>`).join('')}<th>التغير عن الشهر السابق</th><th>المتوسط الشهري</th></tr></thead><tbody>${M.map(([l, f, u = '']) => { const vs = rs.map((r, i) => f(r, i)); const avg = Math.round(vs.reduce((a, b) => a + b, 0) / vs.length * 10) / 10; return `<tr><td class="l"><b>${l}</b></td>${vs.map(v => `<td>${fmt(v)}${u}</td>`).join('')}<td>${chg(vs[last], last ? vs[last - 1] : null, u)}</td><td>${avg}${u}</td></tr>`; }).join('')}</tbody></table>${partial ? `<div class="rnote" style="margin-top:8px">الشهر الأخير لم يكتمل بعد (حتى ${fmtDate(cur.to)})، لذا قد تكون أرقامه أقل من الشهور المكتملة.</div>` : ''}</div>`;
  const ch1 = `<div class="rsec"><h3>تطور نتائج المبيعات</h3>${monthsChart(rs, [{ l: 'عملاء مهتمون', c: '#d946ef', v: r => r.k.interested }, { l: 'اجتماعات تمت', c: '#7c3aed', v: r => r.k.meet }, { l: 'عقود موقّعة', c: '#16a34a', v: r => r.k.signed }])}</div>`;
  const ch2 = `<div class="rsec"><h3>تطور حجم النشاط</h3>${monthsChart(rs, [{ l: 'مكالمات تم الرد عليها', c: '#0d9488', v: r => r.k.calls }, { l: 'لم يُرد', c: '#f59e0b', v: r => r.k.na }, { l: 'واتساب', c: '#2563eb', v: r => r.k.wa }])}</div>`;
  const emps = new Map(); rs.forEach((r, i) => r.rows.forEach(x => { const e = emps.get(x.e.id) || { e: x.e, v: rs.map(() => null) }; e.v[i] = x; emps.set(x.e.id, e); }));
  const EL = [...emps.values()].filter(e => e.v.some(x => x && x.n));
  const empTbl = (title, f) => EL.length ? `<div class="rsec"><h3>${title}</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th>${rs.map(r => `<th>${monthName(r.from.slice(0, 7))}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>${[...EL].sort((a, b) => b.v.reduce((s, x) => s + (x ? f(x) : 0), 0) - a.v.reduce((s, x) => s + (x ? f(x) : 0), 0)).map(e => `<tr><td class="l"><b>${esc(e.e.name)}</b></td>${e.v.map(x => `<td>${x ? f(x) : '—'}</td>`).join('')}<td><b>${e.v.reduce((s, x) => s + (x ? f(x) : 0), 0)}</b></td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td>${rs.map(r => `<td>${r.rows.reduce((s, x) => s + f(x), 0)}</td>`).join('')}<td>${rs.reduce((s, r) => s + r.rows.reduce((a, x) => a + f(x), 0), 0)}</td></tr></tbody></table></div>` : '';
  const first = rs[0].k, k = cur.k;
  const best = [...rs].sort((a, b) => b.k.signed - a.k.signed || b.k.interested - a.k.interested)[0];
  const note = `<div class="rsec"><h3>الملخص التنفيذي</h3><div class="rnote">خلال <b>${rs.length}</b> شهور، سجّل الفريق <b>${fmt(rs.reduce((s, r) => s + r.k.n, 0))}</b> إجراءً، وأبدى <b>${fmt(rs.reduce((s, r) => s + r.k.interested, 0))}</b> عميلًا اهتمامهم، وتم توقيع <b>${fmt(rs.reduce((s, r) => s + r.k.signed, 0))}</b> عقدًا. ${best.k.signed || best.k.interested ? `أفضل شهر كان <b>${monthName(best.from.slice(0, 7))}</b> بعدد <b>${best.k.signed}</b> عقدًا و<b>${best.k.interested}</b> عميلًا مهتمًا.` : ''} ${rs.length > 1 ? `مقارنةً بـ${monthName(rs[0].from.slice(0, 7))}، ${k.interested >= first.interested ? 'ارتفع' : 'انخفض'} عدد العملاء المهتمين من <b>${first.interested}</b> إلى <b>${k.interested}</b>.` : ''}</div></div>`;
  return note + tbl + ch1 + ch2 + empTbl('العملاء المهتمون حسب الموظف شهريًا', x => x.interested) + empTbl('العقود الموقّعة حسب الموظف شهريًا', x => x.signed) + empTbl('إجمالي الإجراءات حسب الموظف شهريًا', x => x.n);
}
function repSupport(from, to, empId) {
  RP.sheet = null; RP.rows = null;
  const emp = state.employees.find(e => e.id === empId);
  const inR = iso => { if (!iso) return false; const d = cairoDate(new Date(iso)); return d >= from && d <= to; };
  const ps = liveProjects();
  const recv = ps.filter(p => inR(p.receivedAt) && (!emp || normName(p.receivedBy) === normName(emp.name)));
  const sent = ps.filter(p => inR(p.sentAt));
  const done = ps.filter(p => inR(p.completedAt) && (!emp || normName(p.completedBy) === normName(emp.name) || normName(p.receivedBy) === normName(emp.name)));
  const tasks = ps.flatMap(p => liveSTasks(p).map(t => ({ ...t, client: p.clientName })));
  const tDone = tasks.filter(t => isDoneSt(t.status) && inR(t.completedAt) && (!emp || normName(t.agent) === normName(emp.name)));
  const late = tasks.filter(t => taskLate(t) && (!emp || normName(t.agent) === normName(emp.name)));
  const board = new Map(); tDone.forEach(t => board.set(t.agent || '—', (board.get(t.agent || '—') || 0) + 1));
  RP.sup = { recv, done, late };
  const pRows = list => list.map((p, i) => `<tr><td>${i + 1}</td><td class="l">${esc(p.clientName || '')}</td><td>${esc(p.sender || '')}</td><td>${p.sentAt ? fmtDate(cairoDate(new Date(p.sentAt))) : '—'}</td><td>${esc(p.receivedBy || '—')}</td><td>${p.completedAt ? fmtDate(cairoDate(new Date(p.completedAt))) : '—'}</td><td>${esc(p.handoffStatus || '')}</td></tr>`).join('');
  const head = '<thead><tr><th>#</th><th class="l">العميل</th><th>أرسله</th><th>تاريخ الإرسال</th><th>المستلم</th><th>تاريخ التسليم</th><th>الحالة</th></tr></thead>';
  return `<div class="rsec"><h3>المؤشرات الرئيسية</h3><div class="rkpis">${rk('ملفات وردت للدعم', sent.length)}${rk('ملفات تم استلامها', recv.length)}${rk('ملفات تم تسليمها', done.length)}${rk('مهام منجزة', tDone.length)}${rk('مهام متأخرة حاليًا', late.length)}</div></div>
    <div class="rsec"><h3>إنجاز فريق الدعم (المهام المنجزة)</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>المهام المنجزة</th></tr></thead><tbody>${[...board].sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td class="l">${esc(n)}</td><td>${v}</td></tr>`).join('') || '<tr><td colspan="2">لا يوجد</td></tr>'}</tbody></table></div>
    <div class="rsec"><h3>الملفات المسلّمة للعملاء (${done.length})</h3>${done.length ? `<table class="rtbl">${head}<tbody>${pRows(done)}</tbody></table>` : '<div class="rempty">لا يوجد</div>'}</div>
    <div class="rsec"><h3>الملفات المستلمة (${recv.length})</h3>${recv.length ? `<table class="rtbl">${head}<tbody>${pRows(recv)}</tbody></table>` : '<div class="rempty">لا يوجد</div>'}</div>
    <div class="rsec"><h3>المهام المتأخرة (${late.length})</h3>${late.length ? `<table class="rtbl"><thead><tr><th>#</th><th class="l">العميل</th><th class="l">المهمة</th><th>المسؤول</th><th>تاريخ التسليم</th><th>الحالة</th></tr></thead><tbody>${late.map((t, i) => `<tr><td>${i + 1}</td><td class="l">${esc(t.client)}</td><td class="l">${esc(t.title)}</td><td>${esc(t.agent || '')}</td><td>${fmtDate(t.due)}</td><td>${esc(t.status || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="rempty">لا توجد مهام متأخرة</div>'}</div>`;
}
const SA_TYPES = ['رفع مستند', 'خطوة دعم', 'تواصل مع العميل', 'حل بلاغ', 'استلام ملف من المبيعات', 'تسليم الملف للعميل', 'مهمة منجزة', 'تذكير العميل', 'تعطّل', 'تحديث الملف', 'إنشاء ملف', 'بلاغ'];
// كل إجراءات الدعم الفني المسجلة (بدون تصفية بالتاريخ): [{by, at, client, type, what}]
function supActsAll() {
  const acts = [];
  const ms = v => !v ? 0 : (typeof v === 'number' ? v : (new Date(v).getTime() || 0));
  const add = (by, at, client, type, what) => { at = ms(at); if (!at) return; acts.push({ by: String(by || '').trim() || 'غير مسجّل', at, client: client || '—', type, what: what || '' }); };
  for (const f of fdLive()) {
    const cn = f.clientName;
    for (const x of (f.log || [])) {
      const w = String(x.what || '');
      if (/^إرفاق \d+ ملف/.test(w) || w.startsWith('تواصل مع العميل')) continue;
      if (w.startsWith('إنشاء الملف تلقائيًا')) continue; // حدث آلي من النظام عند توقيع العقد، وليس إجراءً لموظف الدعم
      const type = /^خطوة «/.test(w) ? 'خطوة دعم' : /^بلاغ/.test(w) ? 'بلاغ' : /^تعطّل|^زال التعطّل/.test(w) ? 'تعطّل' : /تذكير/.test(w) ? 'تذكير العميل' : w.startsWith('إنشاء') ? 'إنشاء ملف' : 'تحديث الملف';
      add(x.by, x.at, cn, type, w);
    }
    for (const [k, arr] of Object.entries(f.files || {})) {
      const lab = k === 'other' ? 'ملفات أخرى' : (FD_DOCS.find(z => z[0] === k) || [, k])[1];
      for (const x of (Array.isArray(arr) ? arr : [])) add(x.by || f.updatedBy, x.uploadedAt, cn, 'رفع مستند', `${lab}: ${x.name || ''}`);
    }
    for (const c of (f.contacts || [])) add(c.by, c.at, cn, 'تواصل مع العميل', `${c.way || ''}: ${c.note || ''}`);
    for (const t of (f.tickets || [])) if (t.status === 'done' && t.doneAt) add(t.doneBy || t.by, t.doneAt, cn, 'حل بلاغ', t.title);
  }
  for (const p of liveProjects()) {
    add(p.receivedBy, p.receivedAt, p.clientName, 'استلام ملف من المبيعات', '');
    add(p.completedBy || p.receivedBy, p.completedAt, p.clientName, 'تسليم الملف للعميل', '');
    for (const t of liveSTasks(p)) if (isDoneSt(t.status)) add(t.agent, t.completedAt, p.clientName, 'مهمة منجزة', t.title);
  }
  const sup = new Set(state.employees.filter(hasSupport).map(e => normName(e.name)));
  return acts.filter(x => sup.has(normName(x.by)));
}
// ---------- شاشة «متابعة الإجراءات» داخل صفحة الدعم الفني ----------
const SA = { emp: '', type: '', range: 'month', from: '', to: '', q: '' };
function saPeriod() {
  const t = cairoDate(), m = t.slice(0, 7);
  switch (SA.range) {
    case 'today': return [t, t];
    case 'yest': { const y = addDays(t, -1); return [y, y]; }
    case '7': return [addDays(t, -6), t];
    case 'month': return [m + '-01', t];
    case 'last': { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); const lm = d.toISOString().slice(0, 7); const e = new Date(m + '-01T12:00:00Z'); e.setUTCDate(0); return [lm + '-01', e.toISOString().slice(0, 10)]; }
    case 'custom': return [SA.from || '2000-01-01', SA.to || t];
    default: return ['2000-01-01', '2999-12-31'];
  }
}
function saFiltered(skip) {
  const [from, to] = saPeriod(), q = plain(SA.q);
  return supActsAll().filter(x => { const d = cairoDate(new Date(x.at)); return d >= from && d <= to; })
    .filter(x => (skip === 'emp' || !SA.emp || x.by === SA.emp) && (skip === 'type' || !SA.type || x.type === SA.type) && (!q || plain(x.client).includes(q) || plain(x.what).includes(q)))
    .sort((a, b) => b.at - a.at);
}
function renderActs() {
  if (!$('supActs') || $('supActs').classList.contains('hidden')) return;
  const keep = (id, html, v) => { $(id).innerHTML = html; $(id).value = v; };
  const base = saFiltered('emp'), byEmp = new Map(); base.forEach(x => byEmp.set(x.by, (byEmp.get(x.by) || 0) + 1));
  if (SA.emp && !byEmp.has(SA.emp)) byEmp.set(SA.emp, 0);
  const names = [...byEmp.keys()].sort((x, y) => byEmp.get(y) - byEmp.get(x));
  keep('saEmp', '<option value="">كل الموظفين</option>' + names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''), SA.emp);
  keep('saType', '<option value="">كل أنواع الإجراءات</option>' + SA_TYPES.map(t => `<option>${t}</option>`).join(''), SA.type);
  $('saRange').value = SA.range; $('saFrom').classList.toggle('hidden', SA.range !== 'custom'); $('saTo').classList.toggle('hidden', SA.range !== 'custom');
  const noType = saFiltered('type'), list = saFiltered('');
  $('saKpis').innerHTML = SA_TYPES.map(t => { const n = noType.filter(x => x.type === t).length; return n || SA.type === t ? `<div class="fstat ${SA.type === t ? 'on' : ''}" data-satype="${esc(t)}"><span>${esc(t)}</span><b>${n}</b></div>` : ''; }).join('') + `<div class="fstat tot ${SA.type ? '' : 'on'}" data-satype=""><span>إجمالي الإجراءات</span><b>${noType.length}</b></div>`;
  $('saEmps').innerHTML = names.length ? names.map(n => `<div class="fstat ${SA.emp === n ? 'on' : ''}" data-saemp="${esc(n)}"><span>${esc(n)}</span><b>${byEmp.get(n)}</b></div>`).join('') : '<div class="empty">لا توجد إجراءات في هذه الفترة</div>';
  const when = at => `${fmtDate(cairoDate(new Date(at)))} ${fmtTime(at)}`, cap = 400;
  $('saCount').textContent = `المعروض: ${Math.min(list.length, cap)} من ${list.length}`;
  $('saTable').innerHTML = list.length ? `<table class="rtbl"><thead><tr><th>#</th><th>التاريخ والوقت</th><th class="l">الموظف</th><th class="l">العميل</th><th>الإجراء</th><th class="l">التفاصيل</th></tr></thead><tbody>${list.slice(0, cap).map((x, i) => `<tr><td>${i + 1}</td><td>${esc(when(x.at))}</td><td class="l">${esc(x.by)}</td><td class="l">${esc(x.client)}</td><td>${esc(x.type)}</td><td class="l note">${esc(x.what)}</td></tr>`).join('')}</tbody></table>${list.length > cap ? '<div class="small muted" style="margin-top:6px">ضيّق الفترة أو اختر موظفًا لعرض باقي الإجراءات</div>' : ''}` : '<div class="card empty">لا توجد إجراءات مطابقة</div>';
}
function saExcel() {
  const list = saFiltered(''), [from, to] = saPeriod();
  const rows = list.map(x => `<tr><td>${esc(fmtDate(cairoDate(new Date(x.at))))}</td><td>${esc(fmtTime(x.at))}</td><td>${esc(x.by)}</td><td>${esc(x.client)}</td><td>${esc(x.type)}</td><td>${esc(x.what)}</td></tr>`).join('');
  const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body><table border="1"><tr><td colspan="6"><b>متابعة إجراءات الدعم الفني — ${esc(fmtDate(from))} إلى ${esc(fmtDate(to))}${SA.emp ? ' — ' + esc(SA.emp) : ''}</b></td></tr><tr><th>التاريخ</th><th>الوقت</th><th>الموظف</th><th>العميل</th><th>الإجراء</th><th>التفاصيل</th></tr>${rows}</table></body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' })); a.download = 'إجراءات-الدعم-الفني.xls'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function repFolders(from, to, empId) {
  RP.sheet = null; RP.rows = null;
  const emp = state.employees.find(e => e.id === empId);
  const inR = ms => { if (!ms) return false; const d = cairoDate(new Date(ms)); return d >= from && d <= to; };
  let all = fdLive();
  if (emp) all = all.filter(f => normName(f.agent) === normName(emp.name));
  const n = all.length, P = v => `${pct(v, n)}%`;
  const cDone = all.filter(fdComplete).length, uDone = all.filter(f => f.uploadStatus === 'done').length;
  const needT = all.reduce((s, f) => s + fdNeeded(f).length, 0), haveT = all.reduce((s, f) => s + fdDoneDocs(f), 0);
  const ready = all.filter(f => fdComplete(f) && f.uploadStatus === 'done' && !fdNeeded(f).some(([k]) => fdMissing(f, k)));
  const tbl = (head, rows, empty = 'لا يوجد') => rows.length ? `<table class="rtbl"><thead><tr>${head.map((h, i) => `<th${i === 1 ? ' class="l"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<div class="rempty">${empty}</div>`;
  const missOf = f => fdNeeded(f).filter(([k]) => fdMissing(f, k)).map(([, l]) => l);
  const sortNo = l => l.slice().sort((a, b) => (+a.no || 1e9) - (+b.no || 1e9));
  // نشاط الفترة من سجل التعديلات
  const acts = all.flatMap(f => (f.log || []).filter(x => inR(x.at)).map(x => ({ ...x, client: f.clientName })));
  const actBy = new Map(); acts.forEach(x => actBy.set(x.by || '—', (actBy.get(x.by || '—') || 0) + 1));
  const upNow = all.filter(f => inR(f.uploadDoneAt)), cNow = all.filter(f => inR(f.contractDoneAt));
  const filesNow = all.flatMap(f => Object.values(f.files || {}).flat().filter(x => inR(x.uploadedAt)));
  // حسب الموظف
  const byAgent = new Map();
  for (const f of all) { const k = String(f.agent || '').trim() || 'غير محدد'; const r = byAgent.get(k) || { n: 0, c: 0, u: 0, m: 0, need: 0, have: 0 }; r.n++; if (fdComplete(f)) r.c++; if (f.uploadStatus === 'done') r.u++; if (missOf(f).length) r.m++; r.need += fdNeeded(f).length; r.have += fdDoneDocs(f); byAgent.set(k, r); }
  // حسب التخصص
  const bySpec = new Map();
  for (const f of all) { const k = specKey(f.specialty) || 'غير محدد'; const r = bySpec.get(k) || { l: String(f.specialty || 'غير محدد').trim(), n: 0, c: 0, u: 0 }; r.n++; if (fdComplete(f)) r.c++; if (f.uploadStatus === 'done') r.u++; bySpec.set(k, r); }
  const docBars = FD_DOCS.map(([k, l]) => ({ l, v: all.filter(f => fdMissing(f, k)).length, c: '#dc2626' })).sort((a, b) => b.v - a.v);
  const upBars = FD_UP.map(([k, l, c]) => ({ l, v: all.filter(f => f.uploadStatus === k).length, c }));
  const waitC = sortNo(all.filter(f => !yes(f.signClient))), waitM = sortNo(all.filter(f => !yes(f.signMgmt)));
  const missList = sortNo(all.filter(f => missOf(f).length));
  const notUp = sortNo(all.filter(f => fdComplete(f) && f.uploadStatus !== 'done'));
  return `<div class="rnote">هذا التقرير يعرض الوضع الحالي لملفات العملاء لدى الدعم الفني${emp ? ` للموظف ${esc(emp.name)}` : ''}، أما قسم «الإنجاز خلال الفترة» فيعتمد على الفترة المختارة.</div>
  <div class="rsec"><h3>المؤشرات الرئيسية</h3><div class="rkpis">${rk('إجمالي العملاء', n)}${rk('عقود مكتملة', cDone, `<em>${P(cDone)}</em>`)}${rk('تم الرفع بالكامل', uDone, `<em>${P(uDone)}</em>`)}${rk('ملفات جاهزة 100%', ready.length, `<em>${P(ready.length)}</em>`)}${rk('نسبة اكتمال المستندات', `${pct(haveT, needT)}%`)}${rk('بانتظار توقيع العميل', waitC.length)}${rk('بانتظار توقيع الإدارة', waitM.length)}${rk('عملاء لديهم نواقص', missList.length)}${rk('تعاقدوا ولم يُرفعوا بالكامل', notUp.length)}${rk('تسليم الداش بورد', all.filter(f => f.dashboard === 'تم').length)}</div></div>
  <div class="rsec"><h3>الإنجاز خلال الفترة</h3><div class="rkpis">${rk('تحديثات على الملفات', acts.length)}${rk('عملاء اكتمل رفعهم', upNow.length)}${rk('عقود اكتملت', cNow.length)}${rk('مستندات مرفوعة', filesNow.length)}</div>
    ${tbl(['#', 'الموظف', 'عدد التحديثات'], [...actBy].sort((a, b) => b[1] - a[1]).map(([k, v], i) => `<tr><td>${i + 1}</td><td class="l">${esc(k)}</td><td>${v}</td></tr>`), 'لا توجد تحديثات مسجلة خلال الفترة')}</div>
  <div class="rsec"><h3>المستندات الناقصة حسب النوع</h3>${barsHtml(docBars, '#dc2626')}
    ${tbl(['#', 'المستند', 'عدد العملاء الناقص لديهم', 'النسبة'], docBars.map((x, i) => `<tr><td>${i + 1}</td><td class="l">${esc(x.l)}</td><td>${x.v}</td><td>${P(x.v)}</td></tr>`))}</div>
  <div class="rsec"><h3>حالة الرفع على المنصة</h3>${barsHtml(upBars)}</div>
  <div class="rsec"><h3>الأداء حسب الموظف المسؤول</h3>${tbl(['#', 'الموظف', 'العملاء', 'عقود مكتملة', 'تم الرفع بالكامل', 'عملاء بنواقص', 'اكتمال المستندات'], [...byAgent].sort((a, b) => b[1].n - a[1].n).map(([k, r], i) => `<tr><td>${i + 1}</td><td class="l">${esc(k)}</td><td>${r.n}</td><td>${r.c}</td><td>${r.u}</td><td>${r.m}</td><td>${pct(r.have, r.need)}%</td></tr>`))}</div>
  <div class="rsec"><h3>العملاء حسب التخصص</h3>${tbl(['#', 'التخصص', 'العملاء', 'عقود مكتملة', 'تم الرفع بالكامل'], [...bySpec.values()].sort((a, b) => b.n - a.n).map((r, i) => `<tr><td>${i + 1}</td><td class="l">${esc(r.l)}</td><td>${r.n}</td><td>${r.c}</td><td>${r.u}</td></tr>`))}</div>
  <div class="rsec"><h3>العملاء الذين لديهم مستندات ناقصة (${missList.length})</h3>${tbl(['#', 'العميل', 'التخصص', 'الموظف', 'حالة العقد', 'حالة الرفع', 'المستندات الناقصة', 'آخر تحديث'], missList.map((f, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(f.specialty || '')}</td><td>${esc(f.agent || '—')}</td><td>${esc(f.contractStatus || '')}</td><td>${esc(fdUpLabel(f.uploadStatus))}</td><td class="note">${esc(missOf(f).join('، '))}</td><td class="note">${esc(f.lastUpdate || '')}</td></tr>`))}</div>
  <div class="rsec"><h3>تم التعاقد ولم يكتمل الرفع (${notUp.length})</h3>${tbl(['#', 'العميل', 'الموظف', 'حالة الرفع', 'حالة العميل'], notUp.map((f, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(f.agent || '—')}</td><td>${esc(fdUpLabel(f.uploadStatus))}</td><td class="note">${esc(f.clientStatus || '')}</td></tr>`))}</div>
  <div class="rsec"><h3>بانتظار توقيع العميل (${waitC.length})</h3>${tbl(['#', 'العميل', 'الموظف', 'تاريخ إرسال العقد', 'حالة العميل'], waitC.map((f, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(f.agent || '—')}</td><td>${esc(f.contractSentAt || '—')}</td><td class="note">${esc(f.clientStatus || '')}</td></tr>`))}</div>
  <div class="rsec"><h3>بانتظار توقيع الإدارة (${waitM.length})</h3>${tbl(['#', 'العميل', 'الموظف', 'تاريخ إرسال العقد'], waitM.map((f, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(f.agent || '—')}</td><td>${esc(f.contractSentAt || '—')}</td></tr>`))}</div>
  <div class="rsec"><h3>مستندات منتهية أو تنتهي خلال 30 يومًا</h3>${tbl(['#', 'العميل', 'المستند', 'تاريخ الانتهاء', 'المتبقي'], all.flatMap(f => fdExpSoon(f).map(x => ({ f, x }))).sort((a, b) => a.x.d.localeCompare(b.x.d)).map(({ f, x }, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(x.l)}</td><td>${fmtDate(x.d)}</td><td>${daysTo(x.d) < 0 ? 'منتهي' : daysTo(x.d) + ' يوم'}</td></tr>`), 'لا توجد مستندات قريبة الانتهاء (من المستندات التي تمت مراجعتها)')}</div>
  <div class="rsec"><h3>متابعة التذكيرات</h3><div class="rkpis">${rk('تذكيرات خلال الفترة', all.reduce((s, f) => s + (f.reminders || []).filter(r => inR(r.at)).length, 0))}${rk('عملاء تحتاج تذكيرًا الآن', all.filter(fdNeedsRemind).length)}${rk('لم يُرسل لهم تذكير مطلقًا', all.filter(f => missOf(f).length && !fdLastRemind(f)).length)}</div></div>
  <div class="rsec"><h3>الملفات الجاهزة بالكامل (${ready.length})</h3>${tbl(['#', 'العميل', 'التخصص', 'الموظف'], sortNo(ready).map((f, i) => `<tr><td>${i + 1}</td><td class="l">${esc(f.clientName)}</td><td>${esc(f.specialty || '')}</td><td>${esc(f.agent || '—')}</td></tr>`))}</div>
  <div class="rsign"><div>توقيع مشرف الدعم الفني: ....................</div><div>اعتماد الإدارة: ....................</div></div>`;
}
function repExcel() {
  const L = RP.last; if (!L) return;
  // Excel = نفس جداول التقرير المعروض
  const doc = $('repDoc').cloneNode(true);
  doc.querySelectorAll('svg,.legend,.rsign').forEach(x => x.remove());
  doc.querySelectorAll('.rkpis').forEach(box => { const t = document.createElement('table'); t.className = 'rtbl'; t.innerHTML = '<tr>' + [...box.children].map(k => `<th>${k.querySelector('span')?.textContent || ''}</th>`).join('') + '</tr><tr>' + [...box.children].map(k => `<td>${k.querySelector('b')?.textContent || ''}</td>`).join('') + '</tr>'; box.replaceWith(t); });
  let out = `<table><tr><td colspan="8" style="font-size:18px;font-weight:bold;color:#5A3B8B">${esc(L.type.t)}</td></tr><tr><td colspan="8">الفترة: ${fmtDate(L.from)} - ${fmtDate(L.to)} · النطاق: ${esc(L.scope)}</td></tr></table>`;
  doc.querySelectorAll('.rsec').forEach(sec => { const h = sec.querySelector('h3')?.textContent || ''; out += `<br><table><tr><td colspan="8" style="font-size:14px;font-weight:bold;color:#5A3B8B">${esc(h)}</td></tr></table>`; const n = sec.querySelector('.rnote'); if (n) out += `<table><tr><td colspan="10">${esc(n.textContent)}</td></tr></table>`; sec.querySelectorAll('table.rtbl').forEach(t => { t.setAttribute('border', '1'); t.querySelectorAll('th').forEach(th => th.setAttribute('style', 'background:#5A3B8B;color:#fff')); t.querySelectorAll('td').forEach(td => td.setAttribute('style', "mso-number-format:'\\@'")); out += t.outerHTML; }); });
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>التقرير</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body dir="rtl" style="font-family:Arial">${out}</body></html>`;
  const blob = new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${L.type.t}-${L.from}_${L.to}.xls`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}


// ================= مميزات منقولة من النسخة السابقة =================
const isMgr = () => accessOf(state.me) === 'manager';
const isSup = () => accessOf(state.me) === 'supervisor';
const sameEmp = (aName, aId, e) => (aId && e?.id && aId === e.id) || normName(aName) === normName(e?.name);
let storage = null; const getSt = () => storage || (storage = getStorage(app));

// ---------- 1) بيانات العميل الكاملة + المرفقات ----------
const DOC_KEYS = [['docMainName', 'مستند المنشأة / الاسم'], ['docContactPerson', 'مستند الشخص المسؤول'], ['docPhone', 'مستند رقم الجوال'], ['docAccountNum', 'مستند الحساب البنكي'], ['docIban', 'شهادة الآيبان'], ['docCommission', 'مستند العمولة'], ['docTradeName', 'العقد / الاسم التجاري'], ['docCr', 'السجل التجاري'], ['docVat', 'الشهادة الضريبية'], ['docSigner', 'تفويض التوقيع']];
const CF = { client: null, docs: {}, files: {} };
const canEditClient = c => !c || isMgr() || owns('clients', c);
function openClientForm(c = null) {
  if (c && !canEditClient(c)) { toast('هذا العميل تابع لموظف آخر ولا يمكن تعديله من حسابك', 'err'); return; }
  CF.client = c; { const w = $('cfNameWarn'); if (w) w.innerHTML = ''; } gMark('cf', []); document.querySelectorAll('#cfModal .gchk').forEach(x => { x.textContent = ''; }); CF.docs = JSON.parse(JSON.stringify(c?.docs || {})); CF.files = {};
  fillSelect('cfEntity', ENTITIES); fillCityList(); fillSelect('cfStage', STAGES);
  const v = (id, val) => { $(id).value = val || ''; };
  $('cfTitle').textContent = c ? `تعديل بيانات: ${c.name}` : 'تسجيل عميل جديد';
  v('cfName', c?.name); v('cfContact', c?.contactPerson); v('cfPhone', c?.phone); v('cfNid', c?.nationalId); v('cfSpecialty', c?.specialty); v('cfStatusNote', c?.statusNote); v('cfAddress', c?.address); v('cfNotes', c?.notes);
  v('cfAccount', c?.accountNumber); v('cfIban', c?.iban); v('cfCommission', c?.commission); v('cfTrade', c?.contractTradeName); v('cfCr', c?.contractCrNumber); v('cfVat', c?.contractVatNumber); v('cfSigner', c?.contractSignerName);
  $('cfEntity').value = c?.entityType && ENTITIES.includes(c.entityType) ? c.entityType : ENTITIES[0];
  $('cfCity').value = c?.city || '';
  $('cfStage').value = normStage(c?.stage); $('cfStage').disabled = isLost(c); // المقفول يعود لنفس مرحلته عند إعادة فتحه
  $('cfMsg').textContent = '';
  renderDocSlots();
  $('clientModal').classList.add('hidden');
  $('cfModal').classList.remove('hidden');
}
function renderDocSlots() {
  $('cfDocs').innerHTML = DOC_KEYS.map(([k, label]) => {
    const d = CF.docs[k], f = CF.files[k];
    const st = f ? `<span class="amber">سيُرفع عند الحفظ: ${esc(f.name)}</span>` : d?.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener" class="btn line sm"><i class="fa-solid fa-eye"></i> عرض ${esc(d.name || '')}</a>` : d?.localId ? `<span class="muted">${esc(d.name || 'ملف')} — محفوظ على جهاز آخر ولم يُرفع بعد</span>` : '<span class="muted">لا يوجد ملف</span>';
    return `<div class="docitem"><b>${label}</b><div class="row">${st}</div><div class="row"><label class="btn line sm" style="margin:0"><i class="fa-solid fa-paperclip"></i> ${d || f ? 'استبدال' : 'إرفاق'}<input type="file" data-docf="${k}" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"></label>${d || f ? `<button class="btn danger sm" data-docdel="${k}">إزالة</button>` : ''}</div></div>`;
  }).join('');
}
// ---------- قراءة السجل التجاري والشهادة الضريبية تلقائيًا (Claude) ----------
const AUTO_READ = { docCr: { key: 'cr', label: 'السجل التجاري', field: 'cfCr' }, docVat: { key: 'vat', label: 'الشهادة الضريبية', field: 'cfVat' } };
async function autoReadDoc(k) {
  const cfg = AUTO_READ[k], file = CF.files[k], msg = $('cfMsg'); if (!cfg || !file || !AI_URL) return;
  if (!/pdf|image\/(png|jpe?g|webp|gif)/i.test(file.type || '')) return;
  msg.className = 'msg'; msg.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> جارٍ قراءة ${cfg.label} تلقائيًا…`;
  try {
    const cid = CF.client?.id || ('new_' + digits($('cfPhone').value || '') || Date.now());
    const up = await uploadDoc(file, cid, k); CF.docs[k] = up; delete CF.files[k]; renderDocSlots();
    const idToken = await auth.currentUser.getIdToken();
    const res = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'review', idToken, fileUrl: up.url, mimeType: up.type, docKey: cfg.key, docLabel: cfg.label, clientName: $('cfName').value.trim(), centerName: $('cfTrade').value.trim() }) }).then(r => r.json()), 90000, 'استغرقت القراءة وقتًا أطول من المتوقع');
    if (!res.ok) throw new Error(res.error);
    const a = res.result, filled = [];
    const num = String(a.number || '').replace(/\s+/g, '');
    if (num && $(cfg.field).value.trim() !== num) { $(cfg.field).value = num; filled.push(`${cfg.label === 'السجل التجاري' ? 'رقم السجل' : 'الرقم الضريبي'}: ${num}`); }
    if (a.entityName && !$('cfTrade').value.trim()) { $('cfTrade').value = a.entityName; filled.push(`الاسم التجاري: ${a.entityName}`); }
    const warn = [...(a.problems || []), a.isExpectedType === false ? `المستند المرفوع لا يبدو ${cfg.label}` : ''].filter(Boolean);
    msg.className = warn.length ? 'msg err' : 'msg ok';
    msg.innerHTML = (filled.length ? `✓ تمت قراءة ${cfg.label} وتعبئة: ${esc(filled.join(' · '))}` : `تمت قراءة ${cfg.label}`) + (a.expiryDate ? ` · ينتهي في ${esc(fmtDate(a.expiryDate))}` : '') + (warn.length ? `<br>⚠ ${esc(warn.join(' · '))}` : '') + '<br><span class="small">يرجى مراجعة البيانات ثم الضغط على «حفظ بيانات العميل».</span>';
  } catch (e) { msg.className = 'msg err'; msg.textContent = `تعذّرت القراءة التلقائية: ${e.message || e} — يمكنك كتابة البيانات يدويًا، وسيُرفع الملف عند الحفظ.`; }
}
async function uploadDoc(file, clientId, key) {
  const seg = s => String(s || '').replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80);
  const path = `artifacts/${APP_ID}/clients/${seg(clientId)}/${key}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${seg(file.name)}`;
  const ref = storageRef(getSt(), path);
  const task = uploadBytesResumable(ref, file, { contentType: file.type || 'application/octet-stream', customMetadata: { clientId: String(clientId), fieldKey: key, uploadedBy: auth.currentUser?.uid || '' } });
  await new Promise((res, rej) => { const to = setTimeout(() => { try { task.cancel(); } catch (e) {} rej(new Error('استغرق رفع الملف وقتًا أطول من المسموح')); }, 60000); task.on('state_changed', null, e => { clearTimeout(to); rej(e); }, () => { clearTimeout(to); res(); }); });
  const url = await getDownloadURL(task.snapshot.ref);
  const kb = file.size / 1024;
  return { name: file.name, size: kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB', sizeBytes: file.size, type: file.type || 'application/octet-stream', url, storagePath: path, uploadedAt: Date.now() };
}
async function saveClientForm() {
  const msg = $('cfMsg'); msg.className = 'msg err';
  const c = CF.client, me = state.me, now = Date.now();
  const name = $('cfName').value.trim(), phone = $('cfPhone').value.trim(), nid = digits($('cfNid').value);
  if (!name || digits(phone).length < 8) { msg.textContent = 'يرجى إدخال اسم المنشأة ورقم جوال صحيح'; return; }
  if (nid && !/^[12]\d{9}$/.test(nid)) { msg.textContent = 'رقم الهوية / الإقامة يجب أن يتكون من 10 أرقام ويبدأ بـ 1 أو 2'; return; }
  // منع أخطاء الإدخال: يُفحص ما كُتب جديدًا أو عُدّل فقط، والقيم القديمة التي لم تتغير لا تمنع الحفظ
  let gRemind = [];
  if (gOn()) {
    const t = v => String(v == null ? '' : v).trim(), chg = (k, v) => !c || t(v) !== t(c[k]);
    const ibanV = $('cfIban').value.trim().replace(/\s+/g, '').toUpperCase(), errs = [], keys = [];
    const chk = (k, v, fn) => { if (chg(k, v)) { const r = fn(v); if (!r.ok) { errs.push(r.msg); keys.push(k); } } };
    chk('phone', phone, phoneCheck); chk('contractCrNumber', $('cfCr').value, crCheck); chk('contractVatNumber', $('cfVat').value, vatCheck); chk('iban', ibanV, ibanCheck);
    if (errs.length) { gMark('cf', keys); msg.innerHTML = `<div class="gbox stop"><b><i class="fa-solid fa-ban"></i> لم يُحفظ — يرجى تصحيح ما يلي:</b><ul>${errs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`; return; }
    const gd = { name, phone, city: $('cfCity').value.trim(), contactPerson: $('cfContact').value.trim(), specialty: $('cfSpecialty').value.trim(), contractCrNumber: $('cfCr').value.trim(), contractVatNumber: $('cfVat').value.trim(), contractSignerName: $('cfSigner').value.trim(), iban: ibanV, commission: $('cfCommission').value.trim() };
    const to = SI($('cfStage').value), g = stageGaps(gd, STAGES, c ? jSI(c) : -1, to);
    if (g.block.length) { gMark('cf', g.block.flatMap(x => x.items.map(i => i.key))); msg.innerHTML = `<div class="gbox stop"><b><i class="fa-solid fa-ban"></i> لا يمكن ${c ? 'نقل العميل إلى' : 'تسجيل العميل في'} مرحلة «${esc(STAGES[to])}» قبل استكمال هذه البيانات:</b><ul>${gItems(g.block)}</ul><div class="small">الخانات المطلوبة محددة باللون الأحمر.</div></div>`; return; }
    gRemind = gapLabels(g.remind);
  }
  const btn = $('cfSave'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
  try {
    const city = $('cfCity').value.trim();
    if (!c && !city) throw new Error('اختر المدينة من القائمة أو اكتب اسمها');
    if (!c) {
      const existing = await withTimeout(findExistingClient(name, phone), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
      const k1 = keyFields(name, phone), byPhone = existing.filter(c => k1.phone9 && keyFields(c.name, c.phone).phone9 === k1.phone9), nameOnly = existing.filter(c => !byPhone.includes(c));
      const shut = byPhone.find(isLost); if (shut) throw new Error(lostStopText(shut));
      if (byPhone.length) throw new Error(`هذا الرقم مسجّل مسبقًا للعميل «${byPhone[0].name}» باسم ${byPhone[0].addedBy || 'موظف آخر'}`);
      if (nameOnly.length && !confirm(`يوجد في البرنامج عميل بنفس الاسم:\n${nameOnly.slice(0, 3).map(c => `«${c.name}» · ${c.phone || 'بلا جوال'} · باسم ${c.addedBy || 'موظف'}`).join('\n')}\n\nهل هو عميل مختلف فعلًا وتريد تسجيله كعميل جديد؟`)) throw new Error('لم يُسجَّل العميل. راجع الاسم أولًا.');
    }
    if (c && keyFields(name, phone).phone9 !== keyFields(c.name, c.phone).phone9) {
      const ex = (await withTimeout(findExistingClient(name, phone), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى')).filter(x => x._docId !== c._docId);
      if (ex.length) throw new Error(`هذا الرقم مسجّل مسبقًا للعميل «${ex[0].name}» باسم ${ex[0].addedBy || 'موظف آخر'}${isLost(ex[0]) ? '، وملفه مقفول (غير مهتم)' : ''}`);
    }
    // منع تكرار السجل التجاري: عميل موظف آخر يُمنع، وعميل لنفس الموظف (أو للمدير) يُسأل هل هو فرع آخر
    if (gOn()) {
      const crc = crCheck($('cfCr').value);
      if (crc.ok && !crc.empty && (!c || digits(toEn(c.contractCrNumber)) !== crc.norm)) {
        const dups = (await withTimeout(findByCr(crc.norm), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى')).filter(x => !c || x._docId !== c._docId);
        const other = dups.find(x => !owns('clients', x));
        if (other && accessOf(me) === 'employee') { gMark('cf', ['contractCrNumber']); throw new Error(`السجل التجاري ${crc.norm} مسجّل مسبقًا للعميل «${other.name}» لدى الموظف ${other.addedBy || 'آخر'}، ولا يمكن تسجيله مرة أخرى. يرجى الرجوع إلى المشرف.`); }
        if (dups.length && !confirm(`السجل التجاري ${crc.norm} مسجّل مسبقًا للعميل «${dups[0].name}» لدى ${dups[0].addedBy || 'موظف'}.\n\nهل هو فرع آخر لنفس المنشأة وتريد الحفظ؟`)) { gMark('cf', ['contractCrNumber']); throw new Error('لم يُحفظ. راجع السجل التجاري.'); }
      }
    }
    const id = c?.id || canonicalClientId(name, phone, city), docId = c?._docId || id;
    const docs = { ...CF.docs };
    for (const [k, f] of Object.entries(CF.files)) { btn.textContent = `جارٍ رفع ${f.name}…`; docs[k] = await uploadDoc(f, id, k); }
    const stage = $('cfStage').value;
    const data = { id, ...keyFields(name, phone), name, contactPerson: $('cfContact').value.trim(), phone, nationalId: nid, entityType: $('cfEntity').value, specialty: $('cfSpecialty').value.trim(), city, stage, address: $('cfAddress').value.trim(), notes: $('cfNotes').value.trim(), statusNote: $('cfStatusNote').value.trim(), accountNumber: $('cfAccount').value.trim(), iban: $('cfIban').value.trim().replace(/\s+/g, '').toUpperCase(), commission: $('cfCommission').value.trim(), contractTradeName: $('cfTrade').value.trim(), contractCrNumber: $('cfCr').value.trim(), cr10: crCheck($('cfCr').value).norm || '', contractVatNumber: $('cfVat').value.trim(), contractSignerName: $('cfSigner').value.trim(), docs, updatedAt: now };
    if (c && data.statusNote !== String(c.statusNote || '').trim()) { data.statusUpdatedAt = now; data.statusUpdatedBy = actor(); }
    if (c && normStage(c.stage) !== stage) { const h = Array.isArray(c.stageHistory) ? c.stageHistory.slice() : []; h.push({ stage, at: new Date(now).toISOString(), by: actor() }); data.stageHistory = h; data.stageUpdatedAt = new Date(now).toISOString(); }
    if (!c) Object.assign(data, { addedBy: me.name, addedById: me.id, createdAt: now, registeredAt: now, stageHistory: [{ stage, at: new Date(now).toISOString() }] });
    await withTimeout(setDoc(doc(col('clients'), docId), data, { merge: true }), 15000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    const merged = { ...(c || {}), ...data, _docId: docId };
    if (state.clients.has(docId) || !c) state.clients.set(docId, merged);
    if (all.clients.has(docId)) all.clients.set(docId, merged);
    if (!c) {
      const tid = `task_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const t = { id: tid, clientId: id, time: cairoTime(), date: cairoDate(), shift: me.shift || '', agent: me.name, agentId: me.id, customer: name, phone, entityType: data.entityType, specialty: data.specialty, city, category: 'تسجيل جهة جديدة', channel: 'نظام نبضي', priority: 'عادية', status: 'مكتمل', activityType: 'client_registration', isClientRegistration: true, createdAt: now, updatedAt: now, affectsFunnel: false, affectsFollowUp: false, clientStatusNote: data.statusNote, notes: 'تم تسجيل بيانات الجهة في النظام.' + (data.notes ? ' ملاحظات: ' + data.notes : ''), source: 'v2' };
      setDoc(doc(col('tasks'), tid), t).then(() => { state.tasks.set(tid, { ...t, _docId: tid }); render(); }).catch(() => {});
    }
    $('cfModal').classList.add('hidden');
    toast((c ? '✓ تم حفظ بيانات العميل' : '✓ تم تسجيل العميل بنجاح') + (gRemind.length ? `. تذكير: ينقص ${gRemind.join('، ')}` : ''), 'ok');
    if (!$('actionModal').classList.contains('hidden') && state.actionClient && (state.actionClient._docId || state.actionClient.id) === docId) setChosen(merged);
    render(); if (state.tab === 'allclients') renderAllClients();
    fdEnsureFromClient(merged, stage);
    if (stage === 'إرفاق رابط Google Drive بالبيانات' || stage === 'إرسال البيانات إلى الدعم الفني') setTimeout(() => openHandoff(merged), 200);
  } catch (e) { msg.textContent = e.message || 'تعذّر الحفظ'; }
  finally { btn.disabled = false; btn.textContent = 'حفظ بيانات العميل'; }
}
async function deleteClient(c) {
  if (!c) return;
  if (!canEditClient(c)) { toast('لا يمكنك حذف عميل تابع لموظف آخر', 'err'); return; }
  if (!confirm(`هل تريد حذف العميل «${c.name}» وجميع إجراءاته نهائيًا؟`)) return;
  const deletedAt = new Date().toISOString(), upd = Date.now(), by = actor();
  try {
    const ids = [...new Set([c.id, c._docId].filter(Boolean))];
    const ts = new Map();
    for (const id of ids) { try { (await getDocs(query(col('tasks'), where('clientId', '==', id)))).forEach(d => ts.set(d.id, 1)); } catch (e) {} }
    for (const tid of ts.keys()) { await setDoc(doc(col('tasks'), tid), { id: tid, deletedAt, updatedAt: upd, deletedBy: by }, { merge: true }); const t = state.tasks.get(tid); if (t) t.deletedAt = deletedAt; }
    try { (await getDocs(query(col('supportProjects'), where('clientId', '==', c.id)))).forEach(d => setDoc(doc(col('supportProjects'), d.id), { id: d.id, deletedAt, updatedAt: upd, deletedBy: by }, { merge: true })); } catch (e) {}
    await setDoc(doc(col('clients'), c._docId || c.id), { id: c.id, deletedAt, updatedAt: upd, deletedBy: by }, { merge: true });
    state.clients.delete(c._docId); all.clients.delete(c._docId);
    $('clientModal').classList.add('hidden'); toast('✓ تم حذف العميل', 'ok'); render(); if (state.tab === 'allclients') renderAllClients();
  } catch (e) { toast('تعذّر الحذف: ' + e.message, 'err'); }
}
// ---------- أدوات المدير: المكررون + أسباب الرفض ----------
function fillLossList() {
  try { const dl = $('lossList'); if (!dl) return; const seen = new Map(); for (const c of [...state.clients.values(), ...all.clients.values()]) { const r = String(c.lossReason || '').trim(); if (r && !seen.has(normName(r))) seen.set(normName(r), r); } dl.innerHTML = [...seen.values()].slice(0, 40).map(r => `<option value="${esc(r)}">`).join(''); } catch (e) {}
}
const EMPTYV = v => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
const NOMERGE = new Set(['id', '_docId', 'deletedAt', 'deletedBy', 'updatedAt', 'createdAt', 'stage', 'stageHistory', 'stageUpdatedAt', 'stageAt', 'addedBy', 'addedById', 'ownerId', 'mergedInto', 'mergedTasks', ...LOST_FIELDS]);
const filled = c => Object.keys(c).filter(k => !NOMERGE.has(k) && !EMPTYV(c[k])).length;
function dupGroups() {
  const list = [...all.clients.values()].filter(c => !c.deletedAt), parent = list.map((_, i) => i);
  const f = i => parent[i] === i ? i : (parent[i] = f(parent[i])), u = (a, b) => { parent[f(a)] = f(b); };
  const byKey = new Map(); list.forEach((c, i) => { const ks = []; const ph = phoneNorm(c.phone); if (ph.length === 9) ks.push('p' + ph); const nm = normName(c.name); if (nm.length > 3) ks.push('n' + nm); ks.forEach(k => { if (byKey.has(k)) u(i, byKey.get(k)); else byKey.set(k, i); }); });
  const g = new Map(); list.forEach((c, i) => { const r = f(i); if (!g.has(r)) g.set(r, []); g.get(r).push(c); });
  return [...g.values()].filter(a => a.length > 1).map(a => a.sort((x, y) => (isLost(x) - isLost(y)) || (jSI(y) - jSI(x)) || (filled(y) - filled(x)) || ((x.createdAt || 0) - (y.createdAt || 0))));
}
// تجهيز السجلات القديمة لمنع التكرار مستقبلًا: يعمل في الخلفية دفعات متوازية ولا يؤخر ظهور النتائج
let BACKFILLING = false;
async function backfillKeys() {
  if (BACKFILLING) return; BACKFILLING = true;
  try {
    const todo = []; for (const c of all.clients.values()) { if (c.deletedAt) continue; const k = keyFields(c.name, c.phone); if ((k.phone9 && c.phone9 !== k.phone9) || (k.nameKey && c.nameKey !== k.nameKey)) todo.push([c, k]); }
    for (let i = 0; i < todo.length; i += 25) await Promise.all(todo.slice(i, i + 25).map(([c, k]) => setDoc(doc(col('clients'), c._docId), { id: c.id, ...k }, { merge: true }).then(() => Object.assign(c, k)).catch(() => {})));
    if (todo.length) toast('✓ تم تجهيز ' + todo.length + ' سجل لمنع التكرار مستقبلًا', 'ok');
  } catch (e) {}
  BACKFILLING = false;
}
let DUPS = [];
async function scanDups() {
  const box = $('dupList'); if (!isMgr()) return; box.innerHTML = '<div class="muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ الفحص…</div>';
  try { (await getDocs(col('clients'))).forEach(d => putDoc(all.clients, d)); all.loaded = true; } catch (e) { box.innerHTML = '<div class="msg err">تعذّر التحميل: ' + esc(e.message) + '</div>'; return; }
  DUPS = dupGroups();
  backfillKeys();
  if (!DUPS.length) { box.innerHTML = '<div class="empty small">لا يوجد عملاء مكررون</div>'; return; }
  box.innerHTML = `<div class="small muted" style="margin-bottom:6px">وُجدت ${DUPS.length} مجموعة. الأول في كل مجموعة هو المقترح كأساسي (الأعلى مرحلة ثم الأكثر بيانات)، ويمكنك اختيار غيره.</div>` + DUPS.map((g, gi) => `<div class="fdbox" style="margin-bottom:8px" data-dg="${gi}">${g.map((c, ci) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:4px 0"><input type="radio" name="dp${gi}" value="${esc(c._docId)}" ${ci === 0 ? 'checked' : ''}><span><b>${esc(c.name)}</b> <span class="muted small">· ${esc(c.phone || 'بلا جوال')} · ${esc(normStage(c.stage))}${isLost(c) ? ' · <b>غير مهتم (ملف مقفول)</b>' : ''} · ${esc(c.addedBy || '')} · ${filled(c)} بيانات</span></span></label>`).join('')}<button class="btn sm primary" data-dmerge="${gi}" style="margin-top:6px"><i class="fa-solid fa-code-merge"></i> دمج الكل في الأساسي</button> <span class="small muted" id="dm${gi}"></span></div>`).join('');
}
async function mergeDup(gi, btn) {
  const g = DUPS[gi]; if (!g || !isMgr()) return;
  const pid = document.querySelector(`input[name="dp${gi}"]:checked`)?.value, P = g.find(c => c._docId === pid); if (!P) return;
  const others = g.filter(c => c !== P);
  if (!confirm(`دمج ${others.length} سجل مكرر في «${P.name}»؟ ستُنقل الإجراءات والملفات إلى الأساسي، وتُخفى السجلات المكررة (يمكن استرجاعها من «المحذوفات»).`)) return;
  btn.disabled = true; const msg = $(`dm${gi}`); msg.textContent = 'جارٍ الدمج…';
  const upd = Date.now(), by = actor(), at = new Date().toISOString(); let moved = 0;
  try {
    let patch = {}, hist = Array.isArray(P.stageHistory) ? P.stageHistory.slice() : [], best = P;
    for (const D of others) {
      const ids = [...new Set([D.id, D._docId].filter(Boolean))], tids = [];
      for (const id of ids) {
        (await getDocs(query(col('tasks'), where('clientId', '==', id)))).forEach(d => tids.push(d.id));
        try { (await getDocs(query(col('supportProjects'), where('clientId', '==', id)))).forEach(d => setDoc(doc(col('supportProjects'), d.id), { id: d.id, clientId: P.id, updatedAt: upd, mergedFromClient: D.id }, { merge: true })); } catch (e) {}
        try { (await getDocs(query(col('clientFolders'), where('clientId', '==', id)))).forEach(d => setDoc(doc(col('clientFolders'), d.id), { clientId: P.id, updatedAt: upd }, { merge: true })); } catch (e) {}
      }
      for (const t of tids) { await setDoc(doc(col('tasks'), t), { id: t, clientId: P.id, updatedAt: upd, mergedFromClient: D.id }, { merge: true }); moved++; }
      for (const k of Object.keys(D)) if (!NOMERGE.has(k) && !(isLost(D) && (k === 'lossReason' || k === 'lossAt')) && EMPTYV(P[k]) && EMPTYV(patch[k]) && !EMPTYV(D[k])) patch[k] = D[k];
      (Array.isArray(D.stageHistory) ? D.stageHistory : []).forEach(h => { const st = normStage(typeof h === 'string' ? h : h?.stage); if (!hist.some(x => normStage(typeof x === 'string' ? x : x?.stage) === st)) hist.push(h); });
      if (jSI(D) > jSI(best)) best = D;
      await setDoc(doc(col('clients'), D._docId), { id: D.id, deletedAt: at, updatedAt: upd, deletedBy: by, mergedInto: P.id, mergedTasks: tids }, { merge: true });
      all.clients.delete(D._docId); state.clients.delete(D._docId);
    }
    if (best !== P) { patch.stage = best.stage; patch.stageUpdatedAt = best.stageUpdatedAt || at; }
    patch.stageHistory = hist;
    await setDoc(doc(col('clients'), P._docId), { id: P.id, ...patch, updatedAt: upd, mergeLog: [...(P.mergeLog || []), { at: upd, by, from: others.map(c => c.name + ' / ' + (c.phone || '')) }] }, { merge: true });
    all.clients.set(P._docId, { ...P, ...patch, _docId: P._docId });
    msg.textContent = `✓ تم الدمج، ونُقل ${moved} إجراء`; btn.remove(); toast('✓ تم دمج المكررين', 'ok'); refreshActionCenters();
  } catch (e) { btn.disabled = false; msg.textContent = 'تعذّر الدمج: ' + e.message; }
}
async function loadLoss() {
  const box = $('lossList2'); if (!isMgr()) return; box.innerHTML = '<div class="muted"><i class="fa-solid fa-spinner fa-spin"></i> جارٍ التحميل…</div>';
  try { (await getDocs(col('clients'))).forEach(d => putDoc(all.clients, d)); all.loaded = true; } catch (e) { box.innerHTML = '<div class="msg err">تعذّر التحميل: ' + esc(e.message) + '</div>'; return; }
  const m = new Map(); for (const c of all.clients.values()) { if (c.deletedAt) continue; const r = String(c.lossReason || '').trim(); if (!r) continue; const k = normName(r); if (!m.has(k)) m.set(k, { label: r, list: [] }); m.get(k).list.push(c); }
  const rows = [...m.values()].sort((a, b) => b.list.length - a.list.length), tot = rows.reduce((s, x) => s + x.list.length, 0);
  if (!rows.length) { box.innerHTML = '<div class="empty small">لم يسجّل الموظفون أي سبب بعد. ستظهر الأسباب هنا بمجرد تسجيل إجراء «عميل غير مهتم».</div>'; return; }
  box.innerHTML = `<div class="small muted" style="margin-bottom:6px">إجمالي العملاء الذين سُجّل لهم سبب: ${tot}، منهم ${rows.reduce((s, x) => s + x.list.filter(isLost).length, 0)} ملف مقفول</div>` + rows.map(x => `<details style="margin:6px 0"><summary><b>${esc(x.label)}</b> <span class="pill">${x.list.length}</span> <span class="small muted">${Math.round(x.list.length / tot * 100)}%</span></summary>${x.list.map(c => `<div class="small" style="padding:3px 12px">${esc(c.name)} <span class="muted">· ${esc(c.addedBy || '')} · ${esc(normStage(c.stage))} · ${isLost(c) ? 'ملف مقفول' : 'ملف مفتوح'}</span></div>`).join('')}</details>`).join('');
}
document.addEventListener('click', e => {
  if (e.target.closest('#dupScan')) { scanDups(); return; }
  const dm = e.target.closest('[data-dmerge]'); if (dm) { mergeDup(+dm.dataset.dmerge, dm); return; }
  if (e.target.closest('#lossLoad')) { loadLoss(); return; }
});
// ---------- المحذوفات: استرجاع عميل حُذف بالخطأ (للمدير) ----------
const TRASH = new Map();
async function loadTrash() {
  const box = $('trashList'); if (!box) return;
  if (!isMgr()) { box.innerHTML = '<div class="empty small">هذه الأداة للمدير فقط</div>'; return; }
  box.innerHTML = '<div class="muted small">جارٍ التحميل…</div>';
  try {
    const s = await withTimeout(getDocs(query(col('clients'), where('deletedAt', '>', ''))), 15000, 'تأخر التحميل، حاول مرة أخرى');
    TRASH.clear(); const list = [];
    s.forEach(d => { const c = { ...d.data(), id: d.data().id || d.id, _docId: d.id }; TRASH.set(d.id, c); list.push(c); });
    list.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
    const fm = v => { try { return new Date(v).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(v); } };
    box.innerHTML = list.length ? `<table class="tbl" style="width:100%"><tr><th style="text-align:right">العميل</th><th style="text-align:right">الجوال</th><th style="text-align:right">حذفه</th><th style="text-align:right">وقت الحذف</th><th></th></tr>${list.slice(0, 40).map(c => `<tr><td><b>${esc(c.name || '—')}</b><div class="small muted">${esc(c.city || '')}</div></td><td dir="ltr">${esc(c.phone || '')}</td><td>${esc(c.deletedBy || '')}</td><td class="small">${esc(fm(c.deletedAt))}</td><td><button class="btn primary sm" data-restore="${esc(c._docId)}">استرجاع</button></td></tr>`).join('')}</table>${list.length > 40 ? `<div class="small muted">يظهر أحدث 40 من ${list.length}</div>` : ''}` : '<div class="empty small">لا توجد عملاء محذوفون</div>';
  } catch (e) { box.innerHTML = `<div class="msg err">${esc(e.message || 'تعذّر التحميل')}</div>`; }
}
async function restoreClient(docId, btn) {
  const c = TRASH.get(docId); if (!c || !isMgr()) return;
  if (!confirm(`استرجاع العميل «${c.name}» وإجراءاته؟`)) return;
  btn.disabled = true; btn.textContent = 'جارٍ الاسترجاع…';
  const at = c.deletedAt, upd = Date.now(), by = actor();
  try {
    const ids = [...new Set([c.id, c._docId].filter(Boolean))], tids = new Set(), pids = new Set();
    for (const id of ids) {
      (await getDocs(query(col('tasks'), where('clientId', '==', id)))).forEach(d => { if (d.data().deletedAt === at) tids.add(d.id); });
      try { (await getDocs(query(col('supportProjects'), where('clientId', '==', id)))).forEach(d => { if (d.data().deletedAt === at) pids.add(d.id); }); } catch (e) {}
    }
    for (const t of tids) await setDoc(doc(col('tasks'), t), { id: t, deletedAt: null, updatedAt: upd, restoredBy: by }, { merge: true });
    for (const p of pids) await setDoc(doc(col('supportProjects'), p), { id: p, deletedAt: null, updatedAt: upd, restoredBy: by }, { merge: true });
    await setDoc(doc(col('clients'), docId), { id: c.id, deletedAt: null, updatedAt: upd, restoredBy: by }, { merge: true });
    toast(`✓ تم استرجاع «${c.name}» و${tids.size} إجراء`, 'ok');
    await loadTrash();
  } catch (e) { toast('تعذّر الاسترجاع: ' + (e.message || e), 'err'); btn.disabled = false; btn.textContent = 'استرجاع'; }
}
document.addEventListener('click', e => {
  if (e.target.closest('#trashLoad')) { loadTrash(); return; }
  const b = e.target.closest('[data-restore]'); if (b) restoreClient(b.dataset.restore, b);
});
async function deleteTask(t) {
  if (!t) return;
  if (!isMgr() && !sameEmp(t.agent, t.agentId, state.me)) { toast('يمكنك حذف الإجراءات المسجلة باسمك فقط', 'err'); return; }
  if (t.category === LOST_CAT) { toast('إجراء «عميل غير مهتم» لا يُحذف؛ يُلغى القفل من زر «إعادة فتح الملف»', 'err'); return; }
  if (!confirm('هل تريد حذف هذا الإجراء نهائيًا؟')) return;
  try {
    const id = t._docId || t.id;
    await setDoc(doc(col('tasks'), id), { id: t.id, deletedAt: new Date().toISOString(), updatedAt: Date.now(), deletedBy: actor() }, { merge: true });
    const lt = state.tasks.get(id); if (lt) lt.deletedAt = new Date().toISOString();
    toast('✓ تم حذف الإجراء', 'ok'); $('clientModal').classList.add('hidden'); render();
  } catch (e) { toast('تعذّر الحذف: ' + e.message, 'err'); }
}
function editTask(t) {
  if (!t) return;
  if (!isMgr() && !sameEmp(t.agent, t.agentId, state.me)) { toast('يمكنك تعديل الإجراءات المسجلة باسمك فقط', 'err'); return; }
  const c = findClientForTask(t) || { id: t.clientId, _docId: t.clientId, name: t.customer, phone: t.phone, stage: t.category };
  openAction(c);
  state.editTask = t; fillCats();
  $('actionTitle').textContent = 'تعديل إجراء';
  $('aCategory').value = t.category === LOST_CAT ? LOST_CAT : STAGES.includes(normStage(t.category)) ? normStage(t.category) : STAGES[0];
  if (t.category === LOST_CAT) setLossReason(t.lossReason);
  $('aChannel').value = CHANNELS.includes(t.channel) ? t.channel : CHANNELS[0];
  $('aStatus').value = STATUSES.includes(t.status) ? t.status : STATUSES[0];
  $('aPriority').value = PRIORITIES.includes(t.priority) ? t.priority : PRIORITIES[0];
  $('aNotes').value = t.notes || ''; $('aStatusNote').value = t.clientStatusNote || ''; $('aNextDate').value = t.nextFollowUpDate || ''; $('aNextTime').value = t.nextFollowUpTime || '';
  $('clientModal').classList.add('hidden'); try { updateActionGuide(); } catch (e) {}
}
async function saveEditedTask() {
  const t = state.editTask, msg = $('aMsg'); msg.className = 'msg err';
  const nextDate = $('aNextDate').value, nextTime = $('aNextTime').value;
  if (t.category === LOST_CAT) return saveLostEdit(t);
  if (nextTime && !nextDate) { msg.textContent = 'يرجى تحديد تاريخ المتابعة أولًا'; return; }
  const btn = $('aSave'); btn.disabled = true;
  try {
    const id = t._docId || t.id;
    const upd = { category: $('aCategory').value, channel: $('aChannel').value, status: $('aStatus').value, priority: $('aPriority').value, notes: $('aNotes').value.trim(), clientStatusNote: $('aStatusNote').value.trim(), nextFollowUpDate: nextDate, nextFollowUpTime: nextTime, updatedAt: Date.now(), editedBy: actor(), editedAt: new Date().toISOString() };
    await withTimeout(setDoc(doc(col('tasks'), id), upd, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    state.tasks.set(id, { ...t, ...upd });
    await lostRecheck(t, { ...t, ...upd });
    $('actionModal').classList.add('hidden'); toast('✓ تم تعديل الإجراء', 'ok'); render();
  } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; state.editTask = null; }
}

// ---------- 2) إدارة الموظفين ----------
let EM = null;
function openEmp(e = null) {
  EM = e;
  $('emTitle').textContent = e ? `تعديل: ${e.name}` : 'إضافة موظف';
  $('emName').value = e?.name || ''; $('emDept').value = deptOf(e) === 'الدعم الفني' ? 'الدعم الفني' : (String(e?.department || '').includes('إدارة') ? 'الإدارة' : 'خدمات العملاء');
  $('emDept2').value = (e && SCOPE[e.id]) || ''; $('emLevel').value = e ? accessOf(e) : 'employee'; $('emShift').value = e?.shift === 'شفت مسائي' ? 'شفت مسائي' : 'شفت صباحي';
  $('emPin').value = ''; $('emPinWrap').classList.toggle('hidden', !!e); $('emMsg').textContent = '';
  $('empModal').classList.remove('hidden');
}
async function saveEmp() {
  const msg = $('emMsg'); msg.className = 'msg err';
  const name = $('emName').value.trim(), pin = $('emPin').value.trim();
  if (!name) { msg.textContent = 'يرجى كتابة اسم الموظف'; return; }
  if (!EM && !/^\d{6,12}$/.test(pin)) { msg.textContent = 'رمز الدخول يجب أن يتكون من 6 أرقام على الأقل'; return; }
  if (!EM && state.employees.some(x => normName(x.name) === normName(name))) { msg.textContent = 'يوجد موظف مسجّل بنفس الاسم'; return; }
  const level = $('emLevel').value;
  const data = EM ? { ...EM, name, shift: $('emShift').value, department: level === 'manager' ? 'الإدارة' : $('emDept').value, accessLevel: level, updatedAt: Date.now() } : { id: 'emp_' + Date.now(), name, shift: $('emShift').value, department: level === 'manager' ? 'الإدارة' : $('emDept').value, accessLevel: level, pin, createdAt: Date.now(), updatedAt: Date.now() };
  delete data._docId; delete data._syncAt; delete data.extraDept;
  const extra = (level === 'supervisor' && $('emDept2').value && $('emDept2').value !== $('emDept').value) ? $('emDept2').value : '';
  $('emSave').disabled = true;
  try {
    const docId = EM?._docId || data.id;
    if (!EM) {
      delete data.pin;
      if (!adminAuth) adminAuth = getAuth(initializeApp(firebaseConfig, 'nabdi-admin'));
      const email = staffEmailFor(data), uid = (await createUserWithEmailAndPassword(adminAuth, email, `nb-${pin}`)).user.uid;
      try { await signOut(adminAuth); } catch (e) {}
      await setDoc(doc(col('authAccounts'), data.id), { empId: data.id, name, uid, email, createdByManagerAt: Date.now(), verified: true }, { merge: true });
      ACC.map.set(data.id, { empId: data.id, uid, email, verified: true });
    }
    await withTimeout(setDoc(doc(col('employees'), docId), data, { merge: true }), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    if (extra || SCOPE[data.id]) { await setDoc(doc(col('supScope'), data.id), { id: data.id, dept: extra, updatedAt: Date.now() }, { merge: true }); SCOPE[data.id] = extra; }
    const i = state.employees.findIndex(x => x.id === data.id);
    if (i >= 0) state.employees[i] = { ...data, _docId: docId }; else state.employees.push({ ...data, _docId: docId });
    $('empModal').classList.add('hidden'); toast(EM ? '✓ تم حفظ بيانات الموظف' : `✓ تمت إضافة ${name}`, 'ok'); renderAccounts();
  } catch (e) { msg.textContent = e.message; } finally { $('emSave').disabled = false; }
}
async function deleteEmp(e) {
  if (!e || !confirm(`هل تريد حذف الموظف «${e.name}»؟ لن تُحذف إجراءاته السابقة.`)) return;
  try {
    await setDoc(doc(col('employees'), e._docId || e.id), { id: e.id, deletedAt: new Date().toISOString(), updatedAt: Date.now(), deletedBy: actor() }, { merge: true });
    state.employees = state.employees.filter(x => x.id !== e.id); toast('✓ تم حذف الموظف', 'ok'); renderAccounts();
  } catch (er) { toast('تعذّر الحذف: ' + er.message, 'err'); }
}

// ---------- 3) تغيير رمز الدخول ----------
async function savePin() {
  const msg = $('pnMsg'); msg.className = 'msg err';
  const me = state.employees.find(e => e.id === state.me.id) || state.me;
  const cur = $('pnCur').value.trim(), nw = $('pnNew').value.trim(), cf = $('pnConf').value.trim();
  if (!/^\d{6,12}$/.test(nw)) { msg.textContent = 'الرمز الجديد يجب أن يتكون من 6 أرقام على الأقل'; return; }
  if (nw !== cf) { msg.textContent = 'تأكيد الرمز غير مطابق'; return; }
  $('pnSave').disabled = true;
  try {
    try { await signInWithEmailAndPassword(auth, staffEmailFor(me), `nb-${cur}`); }
    catch (e) { if (BAD_CRED.includes(e?.code)) { msg.textContent = 'الرمز الحالي غير صحيح'; return; } throw e; }
    await updatePassword(auth.currentUser, `nb-${nw}`);
    if (me.pin) { await setDoc(doc(col('employees'), me._docId || me.id), { pin: '', updatedAt: Date.now() }, { merge: true }); me.pin = ''; state.me.pin = ''; }
    $('pinModal').classList.add('hidden'); toast('✓ تم تغيير رمز الدخول', 'ok');
  } catch (e) { msg.textContent = e?.code === 'auth/requires-recent-login' ? 'لأسباب أمنية، يرجى تسجيل الخروج ثم الدخول مرة أخرى قبل تغيير الرمز' : ('تعذّر تغيير الرمز: ' + (e.message || e)); }
  finally { $('pnSave').disabled = false; }
}

// ---------- 4) المهام المسندة ----------
const IT = { map: new Map(), unsub: null, scope: 'open', editing: null, actOn: null };
const isInternal = t => t && t.taskType === 'internal' && !t.deletedAt;
const curLog = t => (t.activityLog || []).filter(l => !t.assignmentStartedAt || Date.parse(l.at) >= Date.parse(t.assignmentStartedAt));
const itAccepted = t => Boolean(t.acceptedAt || curLog(t).some(l => !['تعديل الإسناد', 'إعادة إسناد المهمة'].includes(l.type)));
function itState(t) {
  if (t.status === 'مكتمل' || t.status === 'مكتملة' || t.completedAt) return 'مكتملة';
  if (t.date && t.date < cairoDate()) return 'متأخرة';
  return itAccepted(t) ? 'جاري التنفيذ' : 'جديدة';
}
const IT_CLS = { 'مكتملة': 'done', 'متأخرة': 'ret', 'جاري التنفيذ': 'recv', 'جديدة': 'wait' };
function myInternalTasks() { return [...state.tasks.values()].filter(t => isInternal(t) && sameEmp(t.agent, t.agentId, state.me)); }
function startItasks() {
  if (IT.unsub) return;
  IT.unsub = onSnapshot(query(col('tasks'), where('taskType', '==', 'internal')), snap => {
    snap.docChanges().forEach(ch => { if (ch.type === 'removed') IT.map.delete(ch.doc.id); else { const d = ch.doc.data(); IT.map.set(ch.doc.id, { ...d, id: d.id || ch.doc.id, _docId: ch.doc.id }); } });
    if (state.tab === 'itasks') renderItasks(); updateBell();
  }, () => {});
}
function itScopeEmployees() {
  const me = state.me;
  if (isMgr()) return state.employees.filter(e => !e.deletedAt && e.id !== me.id);
  return state.employees.filter(e => !e.deletedAt && e.id !== me.id && deptOf(e) === deptOf(me) && accessOf(e) !== 'manager');
}
const DEPTS = ['خدمات العملاء', 'الدعم الفني', 'الإدارة'];
const supIsCS = e => deptKey(e) === 'خدمات العملاء' || SCOPE[e?.id] === 'خدمات العملاء';
const deptKey = e => { const d = deptOf(e) || e.department || ''; return d.includes('الدعم') ? 'الدعم الفني' : (d.includes('إدارة') || accessOf(e) === 'manager') ? 'الإدارة' : 'خدمات العملاء'; };
function renderPick(sel) {
  const emps = itScopeEmployees(), one = !!IT.editing;
  $('itPick').innerHTML = DEPTS.map(dp => {
    const list = emps.filter(e => deptKey(e) === dp).sort((a, b) => (accessOf(b) === 'supervisor') - (accessOf(a) === 'supervisor') || String(a.name).localeCompare(String(b.name), 'ar'));
    if (!list.length) return '';
    return `<div class="grp">${dp} <span>${one ? '' : `<button type="button" data-pickall="${dp}">تحديد الكل</button>`}</span></div>` + list.map(e => `<label><input type="${one ? 'radio' : 'checkbox'}" name="itp" value="${esc(e.id)}" ${sel.has(e.id) ? 'checked' : ''}> ${esc(e.name)} ${accessOf(e) === 'supervisor' ? '<span class="sv">مشرف</span>' : accessOf(e) === 'manager' ? '<span class="sv">مدير</span>' : ''}</label>`).join('');
  }).join('') || '<div class="empty">لا يوجد موظفون</div>';
  pickCount();
}
const pickedIds = () => [...document.querySelectorAll('#itPick input[name=itp]:checked')].map(x => x.value);
function pickCount() { const n = pickedIds().length; $('itPickCount').textContent = n ? `تم اختيار ${n} — ستُرسل مهمة مستقلة لكل شخص` : 'لم يتم اختيار أحد'; }
function quickPick(kind) {
  const emps = itScopeEmployees(); let ids = [];
  if (kind === 'cs') ids = emps.filter(e => deptKey(e) === 'خدمات العملاء').map(e => e.id);
  else if (kind === 'ts') ids = emps.filter(e => deptKey(e) === 'الدعم الفني').map(e => e.id);
  else if (kind === 'sup') ids = emps.filter(e => accessOf(e) === 'supervisor').map(e => e.id);
  else if (kind === 'supcs') ids = emps.filter(e => accessOf(e) === 'supervisor' && deptKey(e) === 'خدمات العملاء').map(e => e.id);
  else if (kind === 'supts') ids = emps.filter(e => accessOf(e) === 'supervisor' && deptKey(e) === 'الدعم الفني').map(e => e.id);
  else if (kind === 'all') ids = emps.map(e => e.id);
  renderPick(new Set(ids));
}
function itCard(t, mine) {
  const st = itState(t), log = curLog(t);
  const nFiles = (t.activityLog || []).reduce((s, l) => s + (l.files || []).length, 0);
  const btns = [];
  if (mine && st !== 'مكتملة') {
    if (!itAccepted(t)) btns.push(`<button class="btn primary sm" data-itact="accept|${esc(t._docId)}"><i class="fa-solid fa-hand"></i> استلام المهمة</button>`);
    else { btns.push(`<button class="btn line sm" data-itact="act|${esc(t._docId)}"><i class="fa-solid fa-comment-dots"></i> إضافة إجراء</button>`); btns.push(`<button class="btn ok sm" data-itact="done|${esc(t._docId)}"><i class="fa-solid fa-circle-check"></i> إنهاء المهمة</button>`); }
  }
  if (!mine && (isMgr() || isSup())) { if (st !== 'مكتملة') btns.push(`<button class="btn line sm" data-itact="act|${esc(t._docId)}"><i class="fa-solid fa-reply"></i> رد / تعليق</button>`); btns.push(`<button class="btn line sm" data-itact="edit|${esc(t._docId)}"><i class="fa-solid fa-pen"></i> تعديل</button>`); btns.push(`<button class="btn danger sm" data-itact="del|${esc(t._docId)}"><i class="fa-solid fa-trash"></i> حذف</button>`); }
  return `<div class="it" data-itopen="${esc(t._docId)}"><div class="ih"><div><h4>${esc(t.title || t.notes || 'مهمة')}</h4><div class="small muted">${mine ? `من: ${esc(t.assignedBy || 'الإدارة')}` : `المستلم: <b>${esc(t.agent || '')}</b> · ${esc(t.department || '')}`} · التسليم: ${fmtDate(t.date)}${t.priority && t.priority !== 'عادية' ? ` · <b class="amber">${esc(t.priority)}</b>` : ''}</div></div><span class="hs ${IT_CLS[st]}">${st}</span></div>${nFiles ? `<div class="small" style="color:var(--p);margin-top:4px"><i class="fa-solid fa-paperclip"></i> ${nFiles} مرفقات</div>` : ''}
    ${t.description ? `<div class="small" style="margin-top:6px;white-space:pre-wrap">${esc(t.description)}</div>` : ''}
    ${log.length ? `<div class="log">${log.length > 2 ? `<div class="muted">… و${log.length - 2} إجراءات سابقة — اضغط على المهمة لعرض السجل كاملًا</div>` : ''}${log.slice(-2).map(l => `<div><b>${esc(l.type)}</b> — ${esc(l.comment || '')} <span class="muted">(${esc(l.by || '')} · ${l.at ? esc(new Date(l.at).toLocaleString('ar-EG', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })) : ''})</span></div>`).join('')}</div>` : ''}
    ${t.finalResult ? `<div class="rnote" style="margin-top:6px"><b>النتيجة النهائية:</b> ${esc(t.finalResult)}</div>` : ''}
    ${btns.length ? `<div class="pact">${btns.join('')}</div>` : ''}</div>`;
}
function renderMyItasks() {
  const list = myInternalTasks().sort((a, b) => (itState(a) === 'مكتملة') - (itState(b) === 'مكتملة') || String(a.date).localeCompare(String(b.date)));
  const open = list.filter(t => itState(t) !== 'مكتملة');
  $('cMyIt').textContent = open.length;
  $('myItList').innerHTML = list.length ? list.slice(0, 30).map(t => itCard(t, true)).join('') : '<div class="empty">لا توجد مهام مسندة إليك</div>';
}
function renderItasks() {
  const emps = itScopeEmployees(), allowed = new Set(emps.map(e => e.id));
  const empSel = $('itEmp').value, q = plain($('itSearch').value);
  let list = [...IT.map.values()].filter(t => isInternal(t) && (isMgr() || emps.some(e => sameEmp(t.agent, t.agentId, e))));
  const k = { all: list.length, nw: list.filter(t => itState(t) === 'جديدة').length, run: list.filter(t => itState(t) === 'جاري التنفيذ').length, late: list.filter(t => itState(t) === 'متأخرة').length, done: list.filter(t => itState(t) === 'مكتملة').length };
  const kp = (l, v, c) => `<div class="kpi" style="--c:${c}"><span>${l}</span><b>${v}</b></div>`;
  $('itKpis').innerHTML = kp('إجمالي المهام', k.all, '#5A3B8B') + kp('لم تُستلم', k.nw, '#f59e0b') + kp('جاري التنفيذ', k.run, '#7c3aed') + kp('متأخرة', k.late, '#dc2626') + kp('مكتملة', k.done, '#16a34a') + kp('نسبة الإنجاز', pct(k.done, k.all) + '%', '#0d9488');
  const dSel = $('itDept').value; if (dSel) list = list.filter(t => { const e = state.employees.find(x => sameEmp(t.agent, t.agentId, x)); return e ? deptKey(e) === dSel : String(t.department || '').includes(dSel.split(' ')[0]); });
  if (empSel) { const e = state.employees.find(x => x.id === empSel); list = list.filter(t => sameEmp(t.agent, t.agentId, e)); }
  if (q) list = list.filter(t => plain(t.title).includes(q) || plain(t.description).includes(q) || plain(t.agent).includes(q));
  list = list.filter(t => { const st = itState(t); return IT.scope === 'all' || (IT.scope === 'open' && st !== 'مكتملة') || (IT.scope === 'new' && st === 'جديدة') || (IT.scope === 'late' && st === 'متأخرة') || (IT.scope === 'done' && st === 'مكتملة'); });
  list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  $('itList').innerHTML = list.length ? list.slice(0, 200).map(t => itCard(t, false)).join('') : '<div class="card empty">لا توجد مهام</div>';
}
function openItask(t = null) {
  IT.editing = t;
  const one = !!t;
  const opts = isMgr() ? [['cs', 'فريق خدمات العملاء'], ['ts', 'فريق الدعم الفني'], ['sup', 'كل المشرفين'], ['supcs', 'مشرفو خدمات العملاء'], ['supts', 'مشرفو الدعم الفني'], ['all', 'الجميع'], ['none', 'مسح الاختيار']] : [['all', 'كل فريقي'], ['none', 'مسح الاختيار']];
  $('itQuick').innerHTML = one ? '' : opts.map(([k, l]) => `<button type="button" data-quick="${k}">${l}</button>`).join('');
  const ae = t && state.employees.find(e => sameEmp(t.agent, t.agentId, e));
  renderPick(new Set(ae ? [ae.id] : []));
  $('itTitleH').textContent = t ? 'تعديل المهمة المسندة' : 'إسناد مهمة';
  $('itTitle').value = t?.title || ''; $('itDesc').value = t?.description || ''; $('itDue').value = t?.date || cairoDate(); $('itPriority').value = t?.priority || 'عادية'; $('itMsg').textContent = '';
  $('itModal').classList.remove('hidden');
}

function openItDetail(id) {
  const t = IT.map.get(id) || state.tasks.get(id) || [...IT.map.values(), ...state.tasks.values()].find(x => x.id === id);
  if (!t) { toast('لم يتم العثور على المهمة', 'err'); return; }
  const mine = sameEmp(t.agent, t.agentId, state.me), st = itState(t);
  const fmtAt = v => v ? new Date(v).toLocaleString('ar-EG', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const log = (t.activityLog || []);
  const card = itCard({ ...t, _docId: t._docId || id }, mine);
  const actions = (card.match(/<div class="pact">[\s\S]*<\/div><\/div>$/) || [''])[0].replace(/<\/div>$/, '');
  $('itDetBody').innerHTML = `<h2>${esc(t.title || 'مهمة')} <span class="hs ${IT_CLS[st]}">${st}</span></h2>
    <div class="dgrid"><div><b>المستلم</b>${esc(t.agent || '')}</div><div><b>القسم</b>${esc(t.department || '')}</div><div><b>أسندها</b>${esc(t.assignedBy || '—')}</div><div><b>تاريخ الإسناد</b>${fmtAt(t.createdAt)}</div><div><b>تاريخ التسليم</b>${fmtDate(t.date)}</div><div><b>الأولوية</b>${esc(t.priority || 'عادية')}</div><div><b>تاريخ الاستلام</b>${fmtAt(t.acceptedAt)}</div><div><b>تاريخ الإنهاء</b>${fmtAt(t.completedAt)}</div></div>
    ${t.description ? `<div class="fsec">تفاصيل المهمة</div><div style="white-space:pre-wrap;font-size:14px">${esc(t.description)}</div>` : ''}
    <div class="fsec">سجل الإجراءات (${log.length})</div>
    ${log.length ? `<div class="tline">${log.map((l, i) => `<div class="tl ${l.type === 'إنهاء المهمة' ? 'done' : i === 0 ? 'first' : ''}"><div class="h">${esc(l.type || 'إجراء')} — ${esc(l.by || '')}<span>${fmtAt(l.at)}</span></div>${l.comment ? `<div class="c">${esc(l.comment)}</div>` : ''}${(l.files || []).length ? `<div class="pact" style="margin-top:6px">${l.files.map(f => `<a class="btn line sm" target="_blank" rel="noopener" href="${esc(f.url)}"><i class="fa-solid ${String(f.type || '').startsWith('image') ? 'fa-image' : 'fa-paperclip'}"></i> ${esc(f.name)}</a>`).join('')}</div>` : ''}</div>`).join('')}</div>` : '<div class="empty">لم يُسجَّل أي إجراء على هذه المهمة بعد</div>'}
    ${t.finalResult ? `<div class="fsec">النتيجة النهائية</div><div class="rnote">${esc(t.finalResult)}</div>` : ''}
    ${actions}`;
  $('itDetModal').classList.remove('hidden');
}
async function saveItask() {
  const msg = $('itMsg'); msg.className = 'msg err';
  const ids = pickedIds(), title = $('itTitle').value.trim(), date = $('itDue').value, desc = $('itDesc').value.trim();
  if (!ids.length || !title || !date) { msg.textContent = 'يرجى اختيار المستلم وكتابة عنوان المهمة وتاريخ التسليم'; return; }
  const old = IT.editing, now = new Date().toISOString();
  if (!old && ids.length > 1) {
    const group = 'grp_' + Date.now(); $('itSave').disabled = true; let ok = 0;
    try {
      for (const eid of ids) {
        const e = state.employees.find(x => x.id === eid); if (!e) continue;
        const dp = deptOf(e) || e.department || 'خدمات العملاء';
        const nt = { id: 'task_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '_' + ok), taskType: 'internal', department: dp, agent: e.name, agentId: e.id, date, time: cairoTime(), shift: e.shift || 'شفت صباحي', customer: 'مهمة داخلية — ' + dp, phone: '-', entityType: 'مهمة داخلية', specialty: dp, city: '-', category: 'مهمة داخلية', channel: 'نظام نبضي', priority: $('itPriority').value, title, description: desc, notes: title + (desc ? ' — ' + desc : ''), status: 'جديدة', activityLog: [], assignedBy: actor(), assignedById: state.me.id, assignGroup: group, createdAt: Date.now(), updatedAt: Date.now() };
        await withTimeout(setDoc(doc(col('tasks'), nt.id), nt), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
        IT.map.set(nt.id, { ...nt, _docId: nt.id }); ok++;
      }
      $('itModal').classList.add('hidden'); toast(`✓ تم إرسال المهمة إلى ${ok} شخص`, 'ok'); renderItasks();
    } catch (e) { msg.textContent = `تم الإرسال إلى ${ok} فقط — ` + e.message; } finally { $('itSave').disabled = false; }
    return;
  }
  const emp = state.employees.find(e => e.id === ids[0]);
  const same = old && sameEmp(old.agent, old.agentId, emp);
  if (old && !same && itState(old) === 'مكتملة') { msg.textContent = 'المهمة مكتملة؛ لإسناد عمل جديد أنشئ مهمة جديدة'; return; }
  const dept = deptOf(emp) || emp.department || 'خدمات العملاء';
  const t = { ...(old || {}), id: old?.id || 'task_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()), taskType: 'internal', department: dept, agent: emp.name, agentId: emp.id, date, time: old?.time || cairoTime(), shift: emp.shift || 'شفت صباحي', customer: 'مهمة داخلية — ' + dept, phone: '-', entityType: 'مهمة داخلية', specialty: dept, city: '-', category: 'مهمة داخلية', channel: 'نظام نبضي', priority: $('itPriority').value, title, description: desc, notes: title + (desc ? ' — ' + desc : ''), status: old?.status || 'جديدة', activityLog: [...(old?.activityLog || [])], updatedAt: Date.now() };
  if (!old) { t.assignedBy = actor(); t.assignedById = state.me.id; t.createdAt = Date.now(); }
  else { t.activityLog.push({ type: same ? 'تعديل الإسناد' : 'إعادة إسناد المهمة', comment: same ? 'تم تعديل تفاصيل المهمة' : `تم تغيير المستلم من ${old.agent} إلى ${emp.name}`, by: actor(), at: now }); if (!same) { t.status = 'جديدة'; t.assignmentStartedAt = now; ['acceptedAt', 'acceptedBy', 'startedAt', 'completedAt', 'completedBy', 'finalResult'].forEach(k => delete t[k]); } }
  delete t._docId; delete t._syncAt;
  $('itSave').disabled = true;
  try {
    const id = old?._docId || t.id;
    await withTimeout(setDoc(doc(col('tasks'), id), t), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
    IT.map.set(id, { ...t, _docId: id }); $('itModal').classList.add('hidden'); toast(old ? '✓ تم حفظ التعديل' : `✓ تم إسناد المهمة إلى ${emp.name}`, 'ok'); renderItasks();
  } catch (e) { msg.textContent = e.message; } finally { $('itSave').disabled = false; }
}
async function mutateTask(id, fn) {
  const ref = doc(col('tasks'), id);
  const snap = await withTimeout(getDoc(ref), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
  if (!snap.exists()) throw new Error('المهمة غير موجودة');
  const t = JSON.parse(JSON.stringify(snap.data())); if (fn(t) === false) return;
  delete t._syncAt; t.updatedAt = Date.now();
  await withTimeout(setDoc(ref, t), 12000, 'تأخر الحفظ، يرجى المحاولة مرة أخرى');
  const v = { ...t, id: t.id || id, _docId: id };
  if (state.tasks.has(id)) state.tasks.set(id, v); if (IT.map.has(id)) IT.map.set(id, v);
  renderMyItasks(); if (state.tab === 'itasks') renderItasks(); updateBell();
}
async function itAction(kind, id) {
  const t = state.tasks.get(id) || IT.map.get(id); if (!t) return;
  try {
    const now = new Date().toISOString(), by = actor();
    if (kind === 'accept') { await mutateTask(id, x => { x.activityLog = [...(x.activityLog || []), { type: 'استلام المهمة', comment: 'تم استلام المهمة', by, at: now }]; x.acceptedAt = now; x.acceptedBy = by; x.status = 'تم الاستلام'; }); markRead('it:' + id); toast('✓ تم استلام المهمة', 'ok'); }
    else if (kind === 'act') { IT.actOn = id; $('iaTask').textContent = t.title || ''; $('iaComment').value = ''; $('iaFiles').value = ''; $('iaFileList').textContent = ''; $('iaMsg').textContent = ''; $('itActModal').classList.remove('hidden'); }
    else if (kind === 'done') {
      if (!(t.activityLog || []).length) { toast('يرجى إضافة إجراء على المهمة قبل إنهائها', 'err'); return; }
      const res = prompt('اكتب النتيجة النهائية للمهمة:'); if (!res || !res.trim()) return;
      await mutateTask(id, x => { x.activityLog = [...(x.activityLog || []), { type: 'إنهاء المهمة', comment: res.trim(), by, at: now }]; x.finalResult = res.trim(); x.status = 'مكتمل'; x.completedBy = by; x.completedAt = now; });
      toast('✓ تم إنهاء المهمة', 'ok');
    }
    else if (kind === 'edit') openItask(t);
    else if (kind === 'del') { if (!confirm('هل تريد حذف المهمة المسندة نهائيًا؟')) return; await setDoc(doc(col('tasks'), id), { id: t.id, deletedAt: now, updatedAt: Date.now(), deletedBy: by }, { merge: true }); IT.map.delete(id); renderItasks(); toast('✓ تم حذف المهمة', 'ok'); }
  } catch (e) { toast(e.message, 'err'); }
}
async function saveItAct() {
  const c = $('iaComment').value.trim(); if (!c) { $('iaMsg').className = 'msg err'; $('iaMsg').textContent = 'يرجى كتابة التعليق'; return; }
  const files = [...($('iaFiles').files || [])];
  if (files.some(f => f.size > 15 * 1024 * 1024)) { $('iaMsg').className = 'msg err'; $('iaMsg').textContent = 'حجم الملف أكبر من 15 ميجابايت'; return; }
  $('iaSave').disabled = true;
  try {
    const att = [];
    for (const f of files) { $('iaSave').textContent = `جارٍ رفع ${f.name}…`; const u = await uploadDoc(f, 'itask_' + IT.actOn, 'attachments'); att.push({ name: u.name, url: u.url, size: u.size, type: u.type, storagePath: u.storagePath }); }
    await mutateTask(IT.actOn, x => { x.activityLog = [...(x.activityLog || []), { type: $('iaType').value, comment: c, by: actor(), at: new Date().toISOString(), ...(att.length ? { files: att } : {}) }]; x.status = 'قيد المعالجة'; x.startedAt = x.startedAt || new Date().toISOString(); });
    $('itActModal').classList.add('hidden'); toast('✓ تم حفظ الإجراء', 'ok');
    if (!$('itDetModal').classList.contains('hidden')) openItDetail(IT.actOn);
  } catch (e) { $('iaMsg').className = 'msg err'; $('iaMsg').textContent = 'تعذّر الحفظ: ' + e.message; } finally { $('iaSave').disabled = false; $('iaSave').textContent = 'حفظ الإجراء'; }
}

// ---------- 5) ملاحظات يومي ----------
const NT = { doc: null };
const noteId = () => `${String(state.me.id).replace(/[^a-zA-Z0-9_-]/g, '_')}_${cairoDate()}`;
async function loadNotes() { try { const s = await getDoc(doc(col('dailyNotes'), noteId())); NT.doc = s.exists() ? s.data() : { items: [] }; } catch (e) { NT.doc = NT.doc || { items: [] }; } renderNotes(); }
function renderNotes() {
  const items = (NT.doc?.items || []).filter(i => !i.deletedAt), done = items.filter(i => i.done).length;
  $('cNotes').textContent = `${done}/${items.length}`;
  $('noteList').innerHTML = items.length ? items.map(i => `<div class="note ${i.done ? 'done' : ''}"><button class="iconbtn" data-note="toggle|${esc(i.id)}" title="تم"><i class="fa-solid ${i.done ? 'fa-square-check' : 'fa-square'}"></i></button><span>${esc(i.text)}</span><button class="iconbtn" data-note="edit|${esc(i.id)}" title="تعديل"><i class="fa-solid fa-pen"></i></button><button class="iconbtn" data-note="del|${esc(i.id)}" title="حذف"><i class="fa-solid fa-trash"></i></button></div>`).join('') : '<div class="empty">لا توجد ملاحظات لليوم</div>';
}
async function saveNotes(items) {
  const payload = { ...(NT.doc || {}), items, id: noteId(), ownerId: state.me.id, ownerName: state.me.name, date: cairoDate(), updatedAt: new Date().toISOString() };
  delete payload._syncAt;
  await withTimeout(setDoc(doc(col('dailyNotes'), noteId()), payload), 10000, 'تأخر الحفظ'); NT.doc = payload; renderNotes();
}
async function noteAction(kind, id) {
  const items = (NT.doc?.items || []).slice();
  try {
    if (kind === 'add') { const v = $('noteInput').value.trim(); if (!v) return; items.push({ id: 'note_' + Date.now(), text: v, done: false, createdAt: new Date().toISOString() }); await saveNotes(items); $('noteInput').value = ''; }
    else if (kind === 'toggle') await saveNotes(items.map(i => i.id === id ? { ...i, done: !i.done, completedAt: !i.done ? new Date().toISOString() : '' } : i));
    else if (kind === 'edit') { const it = items.find(i => i.id === id); const v = prompt('تعديل الملاحظة:', it?.text || ''); if (v === null || !v.trim()) return; await saveNotes(items.map(i => i.id === id ? { ...i, text: v.trim(), editedAt: new Date().toISOString() } : i)); }
    else if (kind === 'del') { if (!confirm('هل تريد حذف هذه الملاحظة؟')) return; await saveNotes(items.map(i => i.id === id ? { ...i, deletedAt: new Date().toISOString() } : i)); }
  } catch (e) { toast('تعذّر الحفظ: ' + e.message, 'err'); }
}

// ---------- 6) نشرات الدعم ----------
const BL = { list: [], unsub: null };
const canSeeBulletins = () => isMgr() || hasSupport(state.me);
const canPublish = () => isMgr() || (isSup() && hasSupport(state.me));
function startBulletins() {
  if (BL.unsub || !canSeeBulletins()) return;
  BL.unsub = onSnapshot(query(col('tasks'), where('taskType', '==', 'support_bulletin')), s => { BL.list = []; s.forEach(d => { const x = d.data(); if (!x.deletedAt) BL.list.push({ ...x, _docId: d.id }); }); BL.list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); renderBulletins(); updateBell(); }, () => {});
}
function renderBulletins() {
  if (!$('bulList')) return;
  $('bulForm').classList.toggle('hidden', !canPublish());
  $('bulList').innerHTML = BL.list.length ? BL.list.slice(0, 30).map(b => `<div class="item" style="cursor:default"><div class="t">${esc(b.title)}</div><div class="s" style="white-space:pre-wrap">${esc(b.message)}</div><div class="s">${esc(b.assignedBy || '')} · ${b.createdAt ? esc(new Date(b.createdAt).toLocaleString('ar-EG', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })) : ''}</div></div>`).join('') : '<div class="empty">لا توجد نشرات</div>';
}
async function publishBulletin() {
  const title = $('bulTitle').value.trim(), message = $('bulMsg').value.trim(); if (!title || !message) { toast('يرجى كتابة العنوان والنص', 'err'); return; }
  const r = { id: 'bulletin_' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()), taskType: 'support_bulletin', department: 'الدعم الفني', title, message, assignedBy: actor(), createdAt: Date.now() };
  try { await withTimeout(setDoc(doc(col('tasks'), r.id), r), 10000, 'تأخر الحفظ'); $('bulTitle').value = ''; $('bulMsg').value = ''; toast('✓ تم نشر التعميم', 'ok'); } catch (e) { toast(e.message, 'err'); }
}

// ---------- 7) الإشعارات ----------
const readKey = () => `v2_read_${state.me?.id}`;
const getRead = () => { try { return new Set(JSON.parse(localStorage.getItem(readKey()) || '[]')); } catch (e) { return new Set(); } };
function markRead(k) { const s = getRead(); s.add(k); localStorage.setItem(readKey(), JSON.stringify([...s].slice(-500))); updateBell(); }
function bellItems() {
  const out = [];
  if (state.me?.id !== 'manager') for (const t of myInternalTasks()) if (itState(t) !== 'مكتملة') out.push({ key: 'it:' + t._docId, title: `مهمة مسندة: ${t.title || ''}`, sub: `من ${t.assignedBy || 'الإدارة'} · التسليم ${fmtDate(t.date)}`, at: t.createdAt || 0, go: () => { setTab('today'); openItDetail(t._docId); } });
  if (isMgr() || isSup()) for (const t of IT.map.values()) if (isInternal(t)) { const l = (t.activityLog || []).slice(-1)[0]; if (l && !['تعديل الإسناد', 'إعادة إسناد المهمة'].includes(l.type) && Date.now() - Date.parse(l.at) < 7 * 864e5) out.push({ key: 'itl:' + t._docId + ':' + l.at, title: `${l.type}: ${t.title || ''}`, sub: `${l.by || ''} — ${l.comment || ''}`, at: Date.parse(l.at), go: () => { setTab('itasks'); openItDetail(t._docId); } }); }
  try { if (MT.loaded && accessOf(state.me) !== 'manager') { const since = cairoDate(new Date(Date.now() - 3 * 864e5)); for (const x of myBriefs()) if (x.b.date >= since) out.push({ key: briefKey(x.b), title: `بريف اجتماع: ${x.b.client || x.b.title || ''}`, sub: `${fmtDate(x.b.date)}${x.o && x.o.id !== state.me.id ? ' · ' + x.o.name : ''}${x.b.next ? ' — ' + x.b.next : ''}`, at: Date.parse(x.b.date + 'T12:00:00+02:00') + (arTimeMin(x.b.timeEg) || 0) * 6e4, go: () => openBrief(x) }); } } catch (e) {}
  if (state.me?.id !== 'manager') for (const c of state.clients.values()) if (!c.deletedAt && !isLost(c) && c.reopenedAt && c.reopenedById !== state.me.id && Date.now() - c.reopenedAt < 3 * 864e5) out.push({ key: 'reop:' + c._docId + ':' + c.reopenedAt, title: `أُعيد فتح ملف العميل: ${c.name || ''}`, sub: `عاد إلى مرحلة «${jStage(c)}»، يرجى متابعته`, at: c.reopenedAt, go: () => openClient(state.clients.get(c._docId) || c) });
  if (canSeeBulletins()) for (const b of BL.list.slice(0, 10)) out.push({ key: 'bul:' + b._docId, title: `تعميم: ${b.title}`, sub: b.assignedBy || '', at: b.createdAt || 0, go: () => setTab('support') });
  if (S.projects.size) {
    const recent = t => Date.now() - (Date.parse(t) || 0) < 3 * 864e5, mineName = normName(actor());
    for (const p of liveProjects()) {
      if (canManageSupport() || hasSupport(state.me)) {
        if (p.handoffStatus === 'تم إرسال رابط البيانات' && recent(p.sentAt)) out.push({ key: 'sp:' + p._docId + ':' + (p.sentAt || ''), title: `ملف عميل جديد: ${p.clientName || ''}`, sub: `أرسلته ${p.sender || 'خدمة العملاء'} — بانتظار الاستلام`, at: Date.parse(p.sentAt) || 0, go: () => { S.open.add(p._docId); setTab('support'); } });
      }
      if (p.handoffStatus === 'مرتجع لخدمات العملاء' && recent(p.returnedAt) && (normName(p.sender) === mineName || accessOf(state.me) !== 'employee')) out.push({ key: 'spr:' + p._docId + ':' + (p.returnedAt || ''), title: `أعاد الدعم الفني ملف: ${p.clientName || ''}`, sub: `السبب: ${p.returnedReason || '—'}`, at: Date.parse(p.returnedAt) || 0, go: () => { const c = [...state.clients.values()].find(x => x.id === p.clientId); if (c) openClient(c); } });
    }
  }
  return out.sort((a, b) => b.at - a.at).slice(0, 40);
}
function updateBell() {
  if (!state.me) return;
  const r = getRead(), items = bellItems(), n = items.filter(i => !r.has(i.key)).length;
  $('bellCount').textContent = n; $('bellCount').classList.toggle('hidden', !n);
  if (!$('bellPanel').classList.contains('hidden')) $('bellList').innerHTML = items.length ? items.map((i, x) => `<div class="bitem ${r.has(i.key) ? '' : 'unread'}" data-bell="${x}"><div><b>${esc(i.title)}</b></div><div class="s">${esc(i.sub)}</div></div>`).join('') : '<div class="empty">لا توجد إشعارات</div>';
  BELL_ITEMS = items;
  alertNew(items.filter(i => !r.has(i.key)));
}
let BELL_ITEMS = [];

// ---------- التنبيه الصوتي وإشعارات سطح المكتب ----------
const SND = { ctx: null, notified: new Set(), last: 0 };
function unlockAudio() {
  try { if (!SND.ctx) SND.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (SND.ctx.state === 'suspended') SND.ctx.resume(); } catch (e) {}
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
}
function chime() {
  try {
    unlockAudio(); const c = SND.ctx; if (!c) return;
    const t0 = c.currentTime;
    [[880, 0], [1175, 0.18], [1568, 0.36]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.5);
      o.start(t0 + d); o.stop(t0 + d + 0.55);
    });
  } catch (e) {}
}
function alertNew(unread) {
  const fresh = unread.filter(i => !SND.notified.has(i.key));
  if (!fresh.length) return;
  fresh.forEach(i => SND.notified.add(i.key));
  chime(); SND.last = Date.now();
  const first = fresh[0];
  toast(fresh.length > 1 ? `🔔 لديك ${fresh.length} إشعارات جديدة` : `🔔 ${first.title}`, 'ok');
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) { const n = new Notification('نبضي CRM', { body: fresh.length > 1 ? `لديك ${fresh.length} إشعارات جديدة` : first.title, tag: 'nabdi-' + first.key }); n.onclick = () => { window.focus(); first.go(); n.close(); }; } } catch (e) {}
}
// تذكير متكرر كل 5 دقائق طالما توجد مهام مسندة لم تُستلم
setInterval(() => {
  if (!state.me || state.me.id === 'manager') return;
  const pending = myInternalTasks().filter(t => itState(t) === 'جديدة' || (itState(t) === 'متأخرة' && !itAccepted(t)));
  if (pending.length && Date.now() - SND.last > 4.5 * 60000) { chime(); SND.last = Date.now(); toast(`🔔 لديك ${pending.length} مهمة مسندة لم تستلمها بعد`, 'err'); }
}, 60000);
document.addEventListener('click', unlockAudio, { once: false, capture: true });


const KPI_LIST = [
  { k: 'n', l: 'إجمالي الإجراءات', c: '#5A3B8B', f: () => true },
  { k: 'calls', l: 'مكالمات تم الرد عليها', c: '#16a34a', f: t => ccat(t) === CAT.call },
  { k: 'na', l: 'مكالمات لم يُرد عليها', c: '#f59e0b', f: t => ccat(t) === CAT.na },
  { k: 'rate', l: 'نسبة الرد', c: '#0d9488', f: t => ccat(t) === CAT.call || ccat(t) === CAT.na },
  { k: 'wa', l: 'رسائل واتساب', c: '#2563eb', f: t => ccat(t) === CAT.wa },
  { k: 'interested', l: 'عملاء مهتمون', c: '#d946ef', f: t => ccat(t) === CAT.interested, uniqC: true },
  { k: 'meetSet', l: 'اجتماعات تم الاتفاق عليها', c: '#a855f7', f: t => ccat(t) === CAT.meetSet, uniq: true },
  { k: 'meet', l: 'اجتماعات تمت', c: '#7c3aed', f: t => ccat(t) === CAT.meet, uniq: true },
  { k: 'sent', l: 'عقود مُرسلة', c: '#ea580c', f: t => ccat(t) === CAT.sent, uniq: true },
  { k: 'signed', l: 'عقود موقّعة', c: '#dc2626', f: t => ccat(t) === CAT.signed, uniq: true },
  { k: 'newC', l: 'عملاء جدد', c: '#0891b2', clients: true },
  { k: 'touched', l: 'عملاء تم التواصل معهم', c: '#64748b', touched: true }
];
function dedupe(list) { const seen = new Set(); return list.filter(t => { const key = (t.clientId || plain(t.customer)) + '|' + t.date; if (seen.has(key)) return false; seen.add(key); return true; }); }
function kpiReportHtml(def, r, pr) {
  const k = r.k, p = pr?.k;
  const head = `<div class="rsec"><h3>الملخص</h3><div class="rkpis">${rk(def.l, def.k === 'rate' ? k.rate + '%' : fmt(k[def.k]), rdelta(k[def.k], p?.[def.k]))}${p ? rk('الفترة السابقة', def.k === 'rate' ? p.rate + '%' : fmt(p[def.k])) : ''}${def.uniq ? rk('ملاحظة', '<span style="font-size:12px">يُحتسب العميل مرة واحدة في اليوم</span>') : ''}${def.uniqC ? rk('ملاحظة', '<span style="font-size:12px">يُحتسب العميل مرة واحدة خلال الفترة، ويظل محسوبًا حتى إذا انتقل بعدها إلى مرحلة أخرى</span>') : ''}</div></div>`;
  if (def.clients) return head + repClients(r);
  const byEmp = new Map();
  let list;
  if (def.touched) {
    const m = new Map(); [...r.T].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(t => m.set(t.clientId || plain(t.customer), t));
    list = [...m.values()];
    list.forEach(t => byEmp.set(t.agent || '—', (byEmp.get(t.agent || '—') || 0) + 1));
    const empT = `<div class="rsec"><h3>حسب الموظف</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>عدد العملاء</th><th>النسبة</th></tr></thead><tbody>${[...byEmp].sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td class="l">${esc(n)}</td><td>${v}</td><td>${pct(v, list.length)}%</td></tr>`).join('')}</tbody></table></div>`;
    RP.rows = list;
    return head + empT + `<div class="rsec"><h3>قائمة العملاء (${list.length}) — آخر إجراء خلال الفترة</h3><table class="rtbl"><thead><tr><th>#</th><th class="l">العميل</th><th>الجوال</th><th>المدينة</th><th class="l">الموظف</th><th>آخر إجراء</th><th>التاريخ</th></tr></thead><tbody>${list.map((t, i) => `<tr><td>${i + 1}</td><td class="l">${esc(t.customer || '')}</td><td dir="ltr">${esc(t.phone || '')}</td><td>${esc(t.city || '')}</td><td class="l">${esc(t.agent || '')}</td><td>${esc(t.category || '')}</td><td>${fmtDate(t.date)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  list = r.T.filter(def.f); if (def.uniq) list = dedupe(list); if (def.uniqC) { const sn = new Set(); list = [...list].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).filter(t => { const key = t.clientId || plain(t.customer); if (sn.has(key)) return false; sn.add(key); return true; }); }
  list.forEach(t => byEmp.set(t.agent || '—', (byEmp.get(t.agent || '—') || 0) + 1));
  const empRows = [...byEmp].sort((a, b) => b[1] - a[1]);
  let empT;
  if (def.k === 'rate') {
    const per = new Map(); list.forEach(t => { const x = per.get(t.agent || '—') || { c: 0, n: 0 }; ccat(t) === CAT.call ? x.c++ : x.n++; per.set(t.agent || '—', x); });
    empT = `<div class="rsec"><h3>نسبة الرد حسب الموظف</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>تم الرد</th><th>لم يُرد</th><th>إجمالي المكالمات</th><th>نسبة الرد</th></tr></thead><tbody>${[...per].sort((a, b) => pct(b[1].c, b[1].c + b[1].n) - pct(a[1].c, a[1].c + a[1].n)).map(([n, x]) => `<tr><td class="l">${esc(n)}</td><td>${x.c}</td><td>${x.n}</td><td>${x.c + x.n}</td><td><b>${pct(x.c, x.c + x.n)}%</b></td></tr>`).join('')}</tbody></table></div>`;
  } else empT = `<div class="rsec"><h3>حسب الموظف</h3><table class="rtbl"><thead><tr><th class="l">الموظف</th><th>العدد</th><th>النسبة من الإجمالي</th></tr></thead><tbody>${empRows.map(([n, v]) => `<tr><td class="l">${esc(n)}</td><td>${v}</td><td>${pct(v, list.length)}%</td></tr>`).join('') || '<tr><td colspan="3">لا يوجد</td></tr>'}<tr class="tot"><td class="l">الإجمالي</td><td>${list.length}</td><td>100%</td></tr></tbody></table></div>`;
  let dayT = '';
  if (r.days.length > 1) { const dm = new Map(); list.forEach(t => dm.set(t.date, (dm.get(t.date) || 0) + 1)); dayT = `<div class="rsec"><h3>حسب اليوم</h3><table class="rtbl"><thead><tr><th class="l">اليوم</th><th>التاريخ</th><th>العدد</th></tr></thead><tbody>${r.days.filter(d => dm.get(d)).map(d => `<tr><td class="l">${dayName(d)}</td><td>${fmtDate(d)}</td><td>${dm.get(d)}</td></tr>`).join('') || '<tr><td colspan="3">لا يوجد</td></tr>'}</tbody></table></div>`; }
  return head + empT + dayT + actionsTable(list, `تفاصيل ${def.l}`);
}
function openKpiReport(key, src) {
  const def = KPI_LIST.find(x => x.k === key); if (!def) return;
  const r = src === 'dash' ? D.last : RP.cur, pr = src === 'dash' ? (D.prev ? computeDash(D.prev) : null) : RP.prev;
  if (!r) return;
  const scope = src === 'dash' ? (state.employees.find(e => e.id === $('dashEmp').value)?.name || $('dashDept').value || (accessOf(state.me) === 'employee' ? state.me.name : 'جميع الأقسام')) : (RP.last?.scope || '');
  const title = `تقرير ${def.l}`;
  RP.last = { type: { t: title }, from: r.from, to: r.to, scope };
  $('repDoc').innerHTML = repWrap(title, r.from, r.to, scope, kpiReportHtml(def, r, pr));
  if (state.tab !== 'reports') { window._keepRep = true; setTab('reports'); window._keepRep = false; }
  document.querySelector('.repbuilder').classList.add('hidden');
  $('repOut').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}


// ---------- التحقق من رقم قبل التواصل ----------
async function lookupPhone(phone) {
  const vs = phoneVariants(phone); if (!vs.length) return [];
  const s = await withTimeout(getDocs(query(col('clients'), where('phone', 'in', vs))), 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
  const out = []; s.forEach(d => { const c = d.data(); if (!c.deletedAt) out.push({ ...c, id: c.id || d.id, _docId: d.id }); });
  return out;
}
async function checkPhone(box) {
  const q0 = box.querySelector('.chkPhone').value.trim();
  if (q0 && !/^[\d\s+\-()٠-٩]+$/.test(q0)) return checkByName(box, q0);
  const inp = box.querySelector('.chkPhone'), res = box.querySelector('.chkRes'), phone = inp.value.trim();
  if (digits(enDigits(phone)).length < 9) { res.innerHTML = '<div class="chkres-box taken"><i class="fa-solid fa-circle-exclamation"></i><div>يرجى كتابة رقم جوال صحيح</div></div>'; return; }
  res.innerHTML = '<div class="muted small" style="margin-top:8px">جارٍ البحث في جميع عملاء الشركة…</div>';
  try {
    const found = await lookupPhone(phone);
    const mine = found.find(c => owns('clients', c)), other = found.find(c => !owns('clients', c));
    if (isMgr() && found.length) { res.innerHTML = found.map(c => `<div class="chkres-box mine"><i class="fa-solid fa-circle-info"></i><div>الرقم مسجّل للعميل «${esc(c.name)}» لدى الموظف <b>${esc(c.addedBy || '—')}</b><div class="s">المرحلة: ${esc(normStage(c.stage))}${c.createdAt ? ' · تاريخ التسجيل: ' + fmtDate(cairoDate(new Date(c.createdAt))) : ''}</div>${isLost(c) ? `<div class="s"><b>ملفه مقفول (غير مهتم):</b> ${lostLine(c)}</div>` : ''}</div></div>`).join(''); return; }
    if (mine) { res.innerHTML = `<div class="chkres-box mine"><i class="fa-solid fa-user-check"></i><div>هذا الرقم من عملائك: «${esc(mine.name)}»<div class="s">المرحلة الحالية: ${esc(normStage(mine.stage))}</div>${isLost(mine) ? `<div class="s"><b>ملفه مقفول (غير مهتم):</b> ${lostLine(mine)}</div>` : ''}<button class="btn primary sm" style="margin-top:6px" data-chkopen="${esc(mine._docId)}">فتح ملف العميل</button></div></div>`; state.clients.has(mine._docId) || state.clients.set(mine._docId, mine); return; }
    if (other) { res.innerHTML = `<div class="chkres-box taken"><i class="fa-solid fa-ban"></i><div>هذا الرقم مسجّل لدى الموظف <b>${esc(other.addedBy || 'موظف آخر')}</b>${other.createdAt ? ' منذ ' + fmtDate(cairoDate(new Date(other.createdAt))) : ''}<div class="s">لا يمكنك التواصل معه أو تسجيله باسمك. إذا كان هناك سبب للتحويل، يرجى الرجوع إلى المشرف.</div>${isLost(other) ? `<div class="s"><b>ملفه مقفول (غير مهتم):</b> ${lostLine(other)}</div>` : ''}</div></div>`; return; }
    res.innerHTML = `<div class="chkres-box ok"><i class="fa-solid fa-circle-check"></i><div>الرقم غير مسجّل لدى أي موظف — يمكنك التواصل معه<div class="s">بعد التواصل، سجّل الإجراء ليُحفظ العميل باسمك.</div><button class="btn primary sm" style="margin-top:6px" data-chknew="${esc(phone)}">تسجيل إجراء لهذا الرقم</button></div></div>`;
  } catch (e) { res.innerHTML = `<div class="chkres-box taken"><i class="fa-solid fa-triangle-exclamation"></i><div>${esc(e.message)}</div></div>`; }
}
// بحث بالاسم: مطابقة تامة أو بداية الاسم، مع ذكر الموظف المسجَّل له العميل ليسأله الموظف قبل التسجيل
async function lookupByName(q) {
  const k = keyFields(q, '').nameKey, raw = String(q).trim(), out = new Map();
  const add = sn => sn.forEach(d => { const c = d.data(); if (!c.deletedAt && !out.has(d.id)) out.set(d.id, { ...c, id: c.id || d.id, _docId: d.id }); });
  const T = p => withTimeout(p, 10000, 'الاتصال بطيء، يرجى المحاولة مرة أخرى');
  if (k) { add(await T(getDocs(query(col('clients'), where('nameKey', '==', k))))); add(await T(getDocs(query(col('clients'), where('nameKey', '>=', k), where('nameKey', '<=', k + '\uf8ff'))))); }
  add(await T(getDocs(query(col('clients'), where('name', '==', raw))))); add(await T(getDocs(query(col('clients'), where('name', '>=', raw), where('name', '<=', raw + '\uf8ff')))));
  return [...out.values()].slice(0, 12);
}
async function checkByName(box, q) {
  const res = box.querySelector('.chkRes');
  if (keyFields(q, '').nameKey.length < 3 && q.length < 3) { res.innerHTML = '<div class="chkres-box taken"><i class="fa-solid fa-circle-exclamation"></i><div>اكتب رقم الجوال، أو 3 أحرف على الأقل من اسم العميل</div></div>'; return; }
  res.innerHTML = '<div class="muted small" style="margin-top:8px">جارٍ البحث في جميع عملاء الشركة…</div>';
  try {
    const found = await lookupByName(q);
    if (!found.length) { res.innerHTML = '<div class="chkres-box ok"><i class="fa-solid fa-circle-check"></i><div>لا يوجد عميل بهذا الاسم لدى أي موظف<div class="s">جرّب البحث أيضًا برقم الجوال قبل التسجيل، فقد يكون مكتوبًا باسم مختلف.</div></div></div>'; return; }
    res.innerHTML = `<div class="small" style="margin:8px 0;color:#92400e"><b>انتبه:</b> يوجد في البرنامج ${found.length > 1 ? found.length + ' عملاء بهذا الاسم أو قريب منه' : 'عميل بهذا الاسم'}. اسأل الموظف المسجَّل له قبل التسجيل.</div>` + found.map(c => { const mine = owns('clients', c); return `<div class="chkres-box ${mine ? 'mine' : 'taken'}"><i class="fa-solid ${mine ? 'fa-user-check' : 'fa-user-lock'}"></i><div><b>${esc(c.name)}</b> · ${esc(c.phone || 'بلا جوال')}<div class="s">${mine ? 'من عملائك' : `مسجّل لدى الموظف <b>${esc(c.addedBy || 'موظف آخر')}</b> — اسأله قبل التسجيل`} · المرحلة: ${esc(normStage(c.stage))}${c.createdAt ? ' · منذ ' + fmtDate(cairoDate(new Date(c.createdAt))) : ''}</div>${isLost(c) ? `<div class="s"><b>ملفه مقفول (غير مهتم):</b> ${lostLine(c)}</div>` : ''}${mine ? `<button class="btn primary sm" style="margin-top:6px" data-chkopen="${esc(c._docId)}">فتح ملف العميل</button>` : ''}</div></div>`; }).join('');
    found.forEach(c => { if (owns('clients', c) && !state.clients.has(c._docId)) state.clients.set(c._docId, c); });
  } catch (e) { res.innerHTML = `<div class="chkres-box taken"><i class="fa-solid fa-triangle-exclamation"></i><div>${esc(e.message)}</div></div>`; }
}
async function checkActionPhone() {
  const el = $('aPhoneChk'), phone = $('aPhone').value.trim();
  if (state.actionClient || digits(phone).length < 9) { el.textContent = ''; return; }
  if (gOn()) { const pc = phoneCheck(phone); if (!pc.ok) { el.className = 'small'; el.style.color = '#be123c'; el.textContent = '⛔ ' + pc.msg; $('aPhone').classList.add('gerr'); return; } }
  el.className = 'small muted'; el.textContent = 'جارٍ التحقق من الرقم…';
  try {
    const found = await lookupPhone(phone);
    const mine = found.find(c => owns('clients', c)), other = found.find(c => !owns('clients', c));
    const shut = found.find(isLost);
    if (shut) { el.className = 'small'; el.style.color = '#be123c'; el.textContent = '⛔ ' + lostStopText(shut); }
    else if (mine) { el.className = 'small'; el.style.color = '#1e40af'; el.textContent = `هذا الرقم من عملائك: «${mine.name}» — اختره من البحث بالأعلى`; }
    else if (other) { el.className = 'small'; el.style.color = '#be123c'; el.textContent = `⛔ هذا الرقم مسجّل لدى الموظف ${other.addedBy || 'آخر'} — لا يمكن تسجيله باسمك`; }
    else { el.className = 'small'; el.style.color = '#15803d'; el.textContent = '✓ الرقم غير مسجّل لدى أي موظف'; }
  } catch (e) { el.textContent = ''; }
}


// ================= تقييم أداء فريق خدمة العملاء =================
const KPI_DEF = [
  { k: 'signed', l: 'العقود الموقعة', w: 30, m: 'العقود الموقعة ÷ المستهدف', t: true },
  { k: 'meet', l: 'الاجتماعات المنعقدة', w: 20, m: 'الاجتماعات الفعلية ÷ المستهدف', t: true },
  { k: 'leads', l: 'العملاء المحتملون (Leads)', w: 15, m: 'العملاء المؤهلون ÷ المستهدف', t: true },
  { k: 'calls', l: 'عدد المكالمات', w: 10, m: 'المكالمات المنفذة ÷ المستهدف', t: true },
  { k: 'quality', l: 'جودة المكالمات', w: 10, m: 'نتيجة تقييم جودة المكالمات (يدوي)' },
  { k: 'commit', l: 'الالتزام بالمهام والمتابعات', w: 10, m: 'المهام المنجزة في موعدها ÷ المهام المطلوبة' },
  { k: 'disc', l: 'الانضباط الوظيفي', w: 5, m: 'الحضور والالتزام بمواعيد العمل' }
];
const KP = { targets: { signed: 4, meet: 12, leads: 40, calls: 600 }, weights: {}, callsBasis: 'all', manual: {}, last: null, busy: 0 };
const KPI_W0 = Object.fromEntries(KPI_DEF.map(d => [d.k, d.w]));
const kw = d => KP.weights[d.k] ?? KPI_W0[d.k];
const CALL_BASIS = { all: 'كل المكالمات (تم الرد + لم يتم الرد)', answered: 'المكالمات التي تم الرد عليها فقط' };
const QUAL_FROM = STAGES.indexOf('عميل مهتم');
const kpiEmps = () => state.employees.filter(e => !e.deletedAt && deptKey(e) === 'خدمات العملاء' && (accessOf(e) === 'employee' || ($('kpiSup').checked && accessOf(e) === 'supervisor')));
function kpiRange() {
  const m = $('kpiMonth').value || cairoDate().slice(0, 7);
  const from = m + '-01', last = addDays(addDays(from, 32).slice(0, 8) + '01', -1);
  const today = cairoDate(); const to = last > today ? today : last;
  return { m, from, to, last };
}
const workDays = (from, to) => daysBetween(from, to).filter(d => new Date(d + 'T12:00:00Z').getUTCDay() !== 5).length;
async function loadKpiSettings(m) {
  try { const s = await getDoc(doc(col('settings'), 'kpiTargets')); if (s.exists()) { const d = s.data(); KP.targets = { ...KP.targets, ...(d.targets || {}) }; KP.weights = d.weights || {}; KP.callsBasis = d.callsBasis || 'all'; } } catch (e) {}
  try { const s = await getDoc(doc(col('kpiScores'), m)); KP.manual = s.exists() ? (s.data().scores || {}) : {}; } catch (e) { KP.manual = {}; }
}
async function loadKpi() {
  const run = ++KP.busy; const { m, from, to, last } = kpiRange();
  if (from > cairoDate()) { $('kpiNote').textContent = 'هذا الشهر لم يبدأ بعد'; return; }
  $('kpiNote').textContent = 'جارٍ حساب التقييم…';
  try {
    await loadKpiSettings(m);
    const [pack, fu] = await Promise.all([loadPack(from, to), getDocs(query(col('tasks'), where('nextFollowUpDate', '>=', from), where('nextFollowUpDate', '<=', to))).catch(() => null)]);
    startItasks();
    if (run !== KP.busy) return;
    const fus = []; fu?.forEach(d => { const t = d.data(); if (!t.deletedAt && t.taskType !== 'internal' && !t.followUpCancelled) fus.push(t); });
    KP.last = computeKpi({ m, from, to, last, pack, fus }); KP.ctx = { m, from, to, last, pack, fus };
    renderKpi();
  } catch (e) { $('kpiNote').textContent = 'تعذّر حساب التقييم: ' + e.message; }
}
function computeKpi({ m, from, to, last, pack, fus, emps: only }) {
  const match = empMatcher(), emps = only || kpiEmps();
  const wdAll = workDays(from, last), wdNow = workDays(from, to), factor = wdAll ? wdNow / wdAll : 1;
  const today = cairoDate();
  const uniqDay = (ts, cat) => new Set(ts.filter(t => ccat(t) === cat).map(t => (t.clientId || plain(t.customer)) + '|' + t.date)).size;
  const rows = emps.map(e => {
    const ts = pack.tasks.filter(t => match(t.agentId, t.agent)?.id === e.id);
    const att = pack.att.filter(r => match(r.employeeId, r.employeeName)?.id === e.id && r.checkInAt);
    const v = {};
    v.signed = uniqDay(ts, CAT.signed);
    v.meet = uniqDay(ts, CAT.meet);
    v.leads = new Set(ts.filter(t => { const i = STAGES.indexOf(ccat(t)); return i >= QUAL_FROM && ccat(t) !== CAT.wa; }).map(t => t.clientId || plain(t.customer))).size;
    v.calls = ts.filter(t => ccat(t) === CAT.call || (KP.callsBasis !== 'answered' && ccat(t) === CAT.na)).length;
    // الالتزام: المتابعات المستحقة حتى اليوم + المهام المسندة المستحقة
    const myFu = fus.filter(t => match(t.agentId, t.agent)?.id === e.id && t.nextFollowUpDate <= today);
    let req = 0, ok = 0;
    for (const f of myFu) {
      req++;
      const key = f.clientId || plain(f.customer);
      if (pack.tasks.some(x => (x.clientId || plain(x.customer)) === key && (x.createdAt || 0) > (f.createdAt || 0) && x.date <= f.nextFollowUpDate)) ok++;
    }
    for (const it of IT.map.values()) if (isInternal(it) && sameEmp(it.agent, it.agentId, e) && it.date >= from && it.date <= to && it.date <= today) { req++; if (it.completedAt && cairoDate(new Date(it.completedAt)) <= it.date) ok++; }
    v.commitReq = req; v.commitOk = ok;
    v.commit = req ? Math.round(ok * 100 / req) : null;
    const days = new Set(att.map(r => r.date)).size;
    v.daysP = days; v.wd = wdNow;
    const man = KP.manual[e.id] || {};
    v.disc = man.disc != null && man.disc !== '' ? +man.disc : (wdNow ? Math.min(100, Math.round(days * 100 / wdNow)) : null);
    v.discManual = man.disc != null && man.disc !== '';
    v.quality = man.quality != null && man.quality !== '' ? +man.quality : null;
    const sc = {}; let total = 0;
    for (const d of KPI_DEF) {
      let ratio;
      if (d.t) { const tgt = (+KP.targets[d.k] || 0) * factor; ratio = tgt > 0 ? Math.min(1, v[d.k] / tgt) : 0; sc[d.k + 'T'] = Math.round(tgt * 10) / 10; }
      else ratio = v[d.k] == null ? 0 : Math.min(1, v[d.k] / 100);
      sc[d.k] = Math.round(ratio * kw(d) * 10) / 10; sc[d.k + 'R'] = Math.round(ratio * 100); total += ratio * kw(d);
    }
    return { e, v, sc, total: Math.round(total * 10) / 10 };
  }).sort((a, b) => b.total - a.total || b.v.signed - a.v.signed);
  return { m, from, to, last, rows, factor, wdNow, wdAll };
}
function kpiDetailHtml(r, L) {
  return `<table class="rtbl"><thead><tr><th class="l">المعيار</th><th>الوزن</th><th>المحقق</th><th>المستهدف</th><th>نسبة التحقيق</th><th>الدرجة</th></tr></thead><tbody>${KPI_DEF.map(d => `<tr><td class="l">${d.l}</td><td>${kw(d)}%</td><td>${d.t ? r.v[d.k] : d.k === 'commit' ? (r.v.commitReq ? `${r.v.commitOk} من ${r.v.commitReq}` : '—') : d.k === 'disc' ? `${r.v.disc ?? '—'}%${r.v.discManual ? ' (يدوي)' : ` (${r.v.daysP} من ${r.v.wd} يوم)`}` : (r.v.quality == null ? 'لم يُقيَّم' : r.v.quality + '%')}</td><td>${d.t ? r.sc[d.k + 'T'] : '100%'}</td><td>${r.sc[d.k + 'R']}%</td><td><b>${r.sc[d.k]}</b></td></tr>`).join('')}<tr class="tot"><td class="l">الإجمالي</td><td>100%</td><td></td><td></td><td></td><td>${r.total}</td></tr></tbody></table>`;
}
const MEDAL = ['🥇', '🥈', '🥉'];
const monthName = m => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m + '-15T12:00:00Z'));
function supKpiHtml(L) {
  if (!supFeat('targets') || !KP.ctx) return '';
  const sups = state.employees.filter(e => !e.deletedAt && supIsCS(e) && accessOf(e) === 'supervisor' && (isMgr() || e.id === state.me.id));
  if (!sups.length) return '<div class="small muted">لا يوجد مشرفون في قسم خدمات العملاء.</div>';
  const S = computeKpi({ ...KP.ctx, emps: sups }), keys = KPI_DEF.filter(d => d.t);
  const team = L.rows.filter(r => accessOf(r.e) === 'employee'), n = team.length;
  const cell = (v, t) => { const p = t ? Math.round(v * 100 / t) : 0, c = p >= 90 ? '#16a34a' : p >= 60 ? '#d97706' : '#dc2626'; return `<td><b>${v}</b> / ${Math.round(t * 10) / 10}<div class="small" style="color:${c};font-weight:700">${p}%</div></td>`; };
  const tSum = k => team.reduce((a, r) => a + (+r.v[k] || 0), 0), tTgt = k => (+KP.targets[k] || 0) * L.factor * n;
  return `<table class="tbl" style="width:100%"><tr><th style="text-align:right">المشرف</th>${keys.map(d => `<th>${d.l}<div class="small" style="font-weight:400">شخصي (نصف مستهدف الموظف)</div></th>`).join('')}</tr>${S.rows.map(r => `<tr><td><b>${esc(r.e.name)}</b></td>${keys.map(d => cell(r.v[d.k], (+KP.targets[d.k] || 0) * 0.5 * L.factor)).join('')}</tr>`).join('')}
  <tr style="background:#f5f3fa"><td><b>الفريق كاملًا</b><div class="small muted">${n} موظف — المستهدف 90% من مجموع مستهدفاتهم</div></td>${keys.map(d => cell(tSum(d.k), tTgt(d.k) * 0.9)).join('')}</tr></table>
  <div class="small muted" style="margin-top:6px">المحقق محسوب من الإجراءات المسجلة بنفس طريقة تقييم الموظفين، والمستهدف بنسبة أيام العمل المنقضية من الشهر.</div>`;
}
function renderKpi() {
  const L = KP.last; if (!L) return;
  let sc = $('kpiSupCard');
  if (supFeat('targets')) {
    if (!sc) { sc = document.createElement('div'); sc.className = 'card'; sc.id = 'kpiSupCard'; $('kpiTable').closest('.card').after(sc); }
    sc.innerHTML = `<h3><i class="fa-solid fa-user-tie"></i> مستهدفات المشرفين <span class="pill" style="background:#fef3c7;color:#92400e">تجريبي</span></h3><div style="overflow:auto">${supKpiHtml(L)}</div>`;
  } else if (sc) sc.remove();
  $('kpiNote').textContent = `${monthName(L.m)} — أيام العمل المحتسبة: ${L.wdNow} من ${L.wdAll}${L.factor < 1 ? ' (المستهدف محسوب بنسبة الأيام المنقضية)' : ''}`;
  const top = L.rows.filter(r => r.total > 0).slice(0, 3);
  const pod = i => { const r = top[i]; if (!r) return '<div></div>'; return `<div class="pod p${i + 1}" data-kpiemp="${esc(r.e.id)}"><div class="md">${MEDAL[i]}</div><b>${esc(r.e.name)}</b><div class="sc">${r.total}</div><div class="s">من 100 درجة</div>${i === 0 ? '<span class="crown">الموظف المثالي</span>' : `<div class="s">المركز ${i === 1 ? 'الثاني' : 'الثالث'}</div>`}</div>`; };
  $('kpiPodium').innerHTML = top.length ? pod(1) + pod(0) + pod(2) : '';
  $('kpiTable').innerHTML = `<tr><th>الترتيب</th><th>الموظف</th>${KPI_DEF.map(d => `<th>${d.l}<div class="small" style="font-weight:400">${kw(d)}%</div></th>`).join('')}<th>الإجمالي</th><th></th></tr>` + L.rows.map((r, i) => `<tr data-kpiemp="${esc(r.e.id)}" style="cursor:pointer"><td>${r.total > 0 && i < 3 ? MEDAL[i] : i + 1}</td><td><b>${esc(r.e.name)}</b></td>${KPI_DEF.map(d => `<td title="${d.t ? `المحقق ${r.v[d.k]} من ${r.sc[d.k + 'T']}` : ''}">${r.sc[d.k]}<div class="small muted">${d.t ? r.v[d.k] : d.k === 'quality' && r.v.quality == null ? 'لم يُقيَّم' : r.sc[d.k + 'R'] + '%'}</div></td>`).join('')}<td><b style="font-size:16px">${r.total}</b></td><td><div class="scorebar"><i style="width:${r.total}%"></i></div></td></tr>`).join('');
  const canEditT = isMgr();
  $('kpiTargets').innerHTML = KPI_DEF.filter(d => d.t).map(d => `<div><label>${d.l} (شهريًا)</label><input type="number" min="0" id="kpiT_${d.k}" value="${esc(KP.targets[d.k] ?? '')}" ${canEditT ? '' : 'disabled'}></div>`).join('');
  $('kpiSaveTargets').classList.toggle('hidden', !canEditT);
  $('kpiManual').innerHTML = '<tr><th>الموظف</th><th>جودة المكالمات (0-100)</th><th>الانضباط (0-100)</th></tr>' + L.rows.map(r => { const m = KP.manual[r.e.id] || {}; return `<tr><td><b>${esc(r.e.name)}</b></td><td><input type="number" min="0" max="100" data-kq="${esc(r.e.id)}" value="${esc(m.quality ?? '')}" placeholder="—"></td><td><input type="number" min="0" max="100" data-kd="${esc(r.e.id)}" value="${esc(m.disc ?? '')}" placeholder="تلقائي ${r.v.discManual ? '' : r.v.disc ?? ''}"></td></tr>`; }).join('');
  const mg = isMgr(), sumW = KPI_DEF.reduce((s, d) => s + (+kw(d) || 0), 0);
  $('kpiCriteria').innerHTML = '<tr><th>م</th><th>معيار الأداء KPI</th><th>الوزن النسبي</th><th>آلية القياس</th><th>مصدر البيانات</th></tr>' + KPI_DEF.map((d, i) => `<tr><td>${i + 1}</td><td><b>${d.l}</b></td><td>${mg ? `<input type="number" min="0" max="100" data-kw="${d.k}" value="${kw(d)}" style="width:70px;padding:5px;text-align:center">%` : kw(d) + '%'}</td><td>${d.k === 'calls' ? (KP.callsBasis === 'answered' ? 'المكالمات التي تم الرد عليها ÷ المستهدف' : 'المكالمات المنفذة ÷ المستهدف') : d.m}</td><td class="small">${d.k === 'calls' && mg ? `<select id="kpiCallBasis" style="padding:5px">${Object.entries(CALL_BASIS).map(([k, l]) => `<option value="${k}" ${KP.callsBasis === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : { signed: 'إجراءات «توقيع العقد» (العميل مرة واحدة في اليوم)', meet: 'إجراءات «عقد اجتماع»', leads: 'العملاء الذين وصلوا لمرحلة «عميل مهتم» أو ما بعدها', calls: CALL_BASIS[KP.callsBasis] || CALL_BASIS.all, quality: 'تقييم المشرف اليدوي', commit: 'المتابعات المستحقة التي نُفذت في موعدها + المهام المسندة المنجزة في موعدها', disc: 'أيام الحضور ÷ أيام العمل (باستثناء الجمعة)، أو تقييم يدوي' }[d.k]}</td></tr>`).join('') + `<tr class="tot"><th></th><th>الإجمالي</th><th id="kpiSumW" style="color:${sumW === 100 ? 'inherit' : '#dc2626'}">${sumW}%</th><th colspan="2">${mg ? '<button class="btn primary sm" id="kpiSaveCrit">حفظ المعايير</button> <button class="btn line sm" id="kpiResetCrit">استعادة الأوزان الأصلية</button>' : ''}</th></tr>`;
  if (mg) {
    $('kpiCriteria').querySelectorAll('[data-kw]').forEach(i => i.oninput = () => { const s = [...$('kpiCriteria').querySelectorAll('[data-kw]')].reduce((a, x) => a + (+x.value || 0), 0); $('kpiSumW').textContent = s + '%'; $('kpiSumW').style.color = s === 100 ? 'inherit' : '#dc2626'; });
    $('kpiSaveCrit').onclick = saveKpiCriteria;
    $('kpiResetCrit').onclick = () => { $('kpiCriteria').querySelectorAll('[data-kw]').forEach(i => { i.value = KPI_W0[i.dataset.kw]; }); $('kpiCriteria').querySelector('[data-kw]').oninput(); };
  }
}
async function saveKpiTargets() {
  const t = {}; KPI_DEF.filter(d => d.t).forEach(d => { t[d.k] = +$('kpiT_' + d.k).value || 0; });
  try { await setDoc(doc(col('settings'), 'kpiTargets'), { id: 'kpiTargets', targets: t, updatedAt: Date.now(), updatedBy: actor() }, { merge: true }); KP.targets = t; toast('✓ تم حفظ المستهدفات', 'ok'); loadKpi(); } catch (e) { toast('تعذّر الحفظ: ' + e.message, 'err'); }
}
async function saveKpiCriteria() {
  const w = {}; let sum = 0;
  $('kpiCriteria').querySelectorAll('[data-kw]').forEach(i => { const v = +i.value || 0; w[i.dataset.kw] = v; sum += v; });
  if (sum !== 100) { toast(`مجموع الأوزان يجب أن يساوي 100% (الحالي ${sum}%)`, 'err'); return; }
  const basis = $('kpiCallBasis')?.value || 'all';
  try { await setDoc(doc(col('settings'), 'kpiTargets'), { id: 'kpiTargets', weights: w, callsBasis: basis, updatedAt: Date.now(), updatedBy: actor() }, { merge: true }); KP.weights = w; KP.callsBasis = basis; toast('✓ تم حفظ المعايير وإعادة حساب التقييم', 'ok'); loadKpi(); } catch (e) { toast('تعذّر الحفظ: ' + e.message, 'err'); }
}
async function saveKpiManual() {
  const { m } = kpiRange(); const scores = { ...KP.manual };
  let bad = false;
  document.querySelectorAll('[data-kq]').forEach(i => { const v = i.value.trim(); if (v !== '' && (+v < 0 || +v > 100)) bad = true; scores[i.dataset.kq] = { ...(scores[i.dataset.kq] || {}), quality: v === '' ? null : +v }; });
  document.querySelectorAll('[data-kd]').forEach(i => { const v = i.value.trim(); if (v !== '' && (+v < 0 || +v > 100)) bad = true; scores[i.dataset.kd] = { ...(scores[i.dataset.kd] || {}), disc: v === '' ? null : +v }; });
  if (bad) { toast('الدرجات يجب أن تكون بين 0 و100', 'err'); return; }
  try { await setDoc(doc(col('kpiScores'), m), { id: m, scores, updatedAt: Date.now(), updatedBy: actor() }, { merge: true }); KP.manual = scores; toast('✓ تم حفظ التقييمات', 'ok'); loadKpi(); } catch (e) { toast('تعذّر الحفظ: ' + e.message, 'err'); }
}
function kpiEmpDetail(id) {
  const L = KP.last, r = L?.rows.find(x => x.e.id === id); if (!r) return;
  const rank = L.rows.indexOf(r) + 1;
  RP.last = { type: { t: `تقييم أداء — ${r.e.name}` }, from: L.from, to: L.to, scope: r.e.name };
  $('repDoc').innerHTML = repWrap(`تقييم أداء الموظف — ${r.e.name}`, L.from, L.to, r.e.name, `<div class="rsec"><h3>النتيجة</h3><div class="rkpis">${rk('الدرجة الإجمالية', r.total + ' / 100')}${rk('الترتيب', rank + ' من ' + L.rows.length)}${rk('شهر التقييم', monthName(L.m))}</div></div><div class="rsec"><h3>تفاصيل الدرجات</h3>${kpiDetailHtml(r, L)}</div>`);
  window._keepRep = true; setTab('reports'); window._keepRep = false; document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden');
}
function kpiReport() {
  const L = KP.last; if (!L) return;
  const top = L.rows.filter(r => r.total > 0).slice(0, 3);
  const body = `${top.length ? `<div class="rsec"><h3>الموظف المثالي والمراكز الأولى</h3><div class="rkpis">${top.map((r, i) => rk(`${MEDAL[i]} المركز ${['الأول', 'الثاني', 'الثالث'][i]}${i === 0 ? ' — الموظف المثالي' : ''}`, `${esc(r.e.name)}<div style="font-size:14px;color:#5A3B8B">${r.total} درجة</div>`)).join('')}</div></div>` : ''}
    <div class="rsec"><h3>جدول الترتيب</h3><table class="rtbl"><thead><tr><th>الترتيب</th><th class="l">الموظف</th>${KPI_DEF.map(d => `<th>${d.l} (${kw(d)}%)</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>${L.rows.map((r, i) => `<tr><td>${r.total > 0 && i < 3 ? MEDAL[i] : i + 1}</td><td class="l"><b>${esc(r.e.name)}</b></td>${KPI_DEF.map(d => `<td>${r.sc[d.k]}</td>`).join('')}<td><b>${r.total}</b></td></tr>`).join('')}</tbody></table></div>
    <div class="rsec"><h3>المستهدفات الشهرية المعتمدة</h3><table class="rtbl"><thead><tr>${KPI_DEF.filter(d => d.t).map(d => `<th>${d.l}</th>`).join('')}</tr></thead><tbody><tr>${KPI_DEF.filter(d => d.t).map(d => `<td>${KP.targets[d.k] ?? 0}</td>`).join('')}</tr></tbody></table>${L.factor < 1 ? `<div class="rnote" style="margin-top:6px">التقييم لجزء من الشهر (${L.wdNow} من ${L.wdAll} يوم عمل)، والمستهدف محسوب بنفس النسبة.</div>` : ''}</div>
    ${L.rows.map(r => `<div class="rsec"><h3>${esc(r.e.name)} — ${r.total} درجة</h3>${kpiDetailHtml(r, L)}</div>`).join('')}`;
  RP.last = { type: { t: 'تقييم أداء فريق خدمة العملاء' }, from: L.from, to: L.to, scope: 'فريق خدمة العملاء' };
  $('repDoc').innerHTML = repWrap(`تقييم أداء فريق خدمة العملاء — ${monthName(L.m)}`, L.from, L.to, 'فريق خدمة العملاء', body);
  window._keepRep = true; setTab('reports'); window._keepRep = false; document.querySelector('.repbuilder').classList.add('hidden'); $('repOut').classList.remove('hidden');
}

// ---------------- المساعد الصوتي (تجريبي) ----------------
let VOICE_ON = false;
function initVoice() {
  if (VOICE_ON) return; VOICE_ON = true;
  const aiCall = async (action, extra = {}) => {
    const idToken = await auth.currentUser.getIdToken();
    const r = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, idToken, ...extra }) }).then(x => x.json()), 90000, 'تأخرت الخدمة في الرد، حاول مرة أخرى');
    if (!r.ok) throw new Error(r.error || 'تعذّر الاتصال بالخدمة');
    return r.result;
  };
  import('../admin/voice.js?v=20261216d').then(m => m.init({ transcribe: async (blob, hints) => { const { blobToBase64 } = await import('../admin/stt.js?v=20261216d'); const r = await aiCall('transcribe', { audio: await blobToBase64(blob), mime: blob.type, hints: hints || [] }); return r.text; }, $, esc, aiCall, cairoDate: () => cairoDate(), meName: () => state.me?.name || '',
    voiceOk: () => !!state.me && !$('appView').classList.contains('hidden') && feat('voice'),
    alertMsg: (t, ok) => toast(t, ok ? 'ok' : 'err'), onMeetingCreated: () => { try { loadMeetings(true); } catch (e) {} } })).catch(() => { VOICE_ON = false; });
}
let VOICE_CRM_ON = false;
// توحيد الإملاء العربي للمطابقة: أ/إ/آ=ا، ى=ي، ة=ه، حذف التشكيل و«ال» التعريف والرموز
const arNorm = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064Aa-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean).map(w => w.length > 3 && w.startsWith('ال') ? w.slice(2) : w);
function voiceMatch(org, phone) {
  const list = liveClients(), d9 = digits(phone).slice(-9);
  if (d9.length >= 8) { const hit = list.filter(c => digits(c.phone).slice(-9) === d9); if (hit.length === 1) return { exact: hit[0], cands: [] }; }
  const q = arNorm(org); if (!q.length || q.join('').length < 2) return { exact: null, cands: [] };
  const qs = q.join(' '), scored = [];
  for (const c of list) {
    const t = arNorm(c.name), ts = t.join(' '); if (!t.length) continue;
    if (ts === qs) { scored.push({ c, sc: 1 }); continue; }
    const inter = q.filter(w => t.includes(w)).length, sc = inter / Math.max(q.length, t.length);
    if (ts.includes(qs) || qs.includes(ts) || (inter >= 2 && sc >= 0.5) || (inter >= 1 && q.length === 1 && t.includes(q[0]))) scored.push({ c, sc: Math.max(sc, 0.5) });
  }
  scored.sort((a, b) => b.sc - a.sc);
  const top = scored.filter(x => x.sc === 1);
  if (top.length === 1) return { exact: top[0].c, cands: [] };
  return { exact: null, cands: scored.slice(0, 8).map(x => x.c) };
}
function initVoiceCrm() {
  if (VOICE_CRM_ON) return; VOICE_CRM_ON = true;
  const aiCall = async (action, extra = {}) => {
    const idToken = await auth.currentUser.getIdToken();
    const r = await withTimeout(fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, idToken, ...extra }) }).then(x => x.json()), 90000, 'تأخرت الخدمة في الرد، حاول مرة أخرى');
    if (!r.ok) throw new Error(r.error || 'تعذّر الاتصال بالخدمة');
    return r.result;
  };
  import('./voice-crm.js?v=20261227a').then(m => m.init({ $, esc, aiCall, cairoTime: () => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()),
    transcribe: async (blob, hints) => { const { blobToBase64 } = await import('../admin/stt.js?v=20261216d'); const r = await aiCall('transcribe', { audio: await blobToBase64(blob), mime: blob.type, hints: hints || [] }); return r.text; },
    hints: () => liveClients().slice(0, 40).map(c => c.name), cairoDate: () => cairoDate(),
    voiceOk: () => !!state.me && !$('appView').classList.contains('hidden') && feat('voiceCrm'),
    lists: () => ({ stages: feat('lost') ? [...STAGES, LOST_CAT] : STAGES, channels: CHANNELS, statuses: STATUSES, priorities: PRIORITIES, entities: ENTITIES, cities: CITIES }),
    afterFill: () => updateActionGuide(), match: voiceMatch, choose: c => setChosen(c), search: () => searchMatches(),
    actionIsNew: () => !state.editTask, clientIsNew: () => !CF.client })).catch(() => { VOICE_CRM_ON = false; });
}
// ---------------- التشغيل ----------------
function startApp(emp) {
  state.me = emp;
  initVoice();
  initVoiceCrm(); wireNameWarn('aName', 'aNameWarn', () => null); wireNameWarn('cfName', 'cfNameWarn', () => CF.client);
  wireLiveCheck('cfPhone', phoneCheck); wireLiveCheck('cfCr', crCheck); wireLiveCheck('cfVat', vatCheck); wireLiveCheck('cfIban', ibanCheck);
  loadFeatures();
  try { startSupport(); } catch (e) {}
  loadScope().then(() => { try { if (accessOf(emp) === 'supervisor' && supIsCS(emp)) document.querySelector('[data-tab="kpi"]')?.classList.remove('hidden'); if (hasSupport(emp)) { document.querySelector('.supnav')?.classList.remove('hidden'); startSupport(); } setTab(state.tab); } catch (e) {} });
  $('loginView').classList.add('hidden'); $('appView').classList.remove('hidden');
  $('whoName').textContent = emp.name;
  $('whoAvatar').textContent = String(emp.name || '؟').trim().charAt(0);
  const lvl = accessOf(emp);
  if (lvl !== 'employee') {
    $('teamTabBtn').classList.remove('hidden');
    document.querySelectorAll('.mgrsup,.mgrsec').forEach(b => b.classList.remove('hidden'));
    if (lvl === 'supervisor' && !supIsCS(emp)) document.querySelector('[data-tab="kpi"]').classList.add('hidden');
    document.querySelector('.agentrep').classList.add('hidden');
    if (lvl === 'manager' || hasSupport(emp)) { document.querySelector('.supnav').classList.remove('hidden'); startSupport(); }
    setupDash();
    setupReports();
    startItasks();
    $('itEmp').innerHTML = '<option value="">جميع الموظفين</option>' + itScopeEmployees().map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
    const depts = [...new Set(state.employees.map(e => e.department).filter(Boolean))];
    $('teamDept').innerHTML = lvl === 'manager' ? '<option value="">جميع الأقسام</option>' + depts.map(d => `<option>${esc(d)}</option>`).join('') : `<option>${esc(emp.department || '')}</option>`;
    $('teamDate').value = cairoDate();
    $('allLogDate').value = cairoDate();
    $('allLogEmp').innerHTML = '<option value="">جميع الموظفين</option>' + state.employees.filter(e => lvl === 'manager' || inMyDepts(e, emp)).map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
    if (lvl === 'manager') document.querySelectorAll('.tab.mgr').forEach(b => b.classList.remove('hidden'));
  }
  if (emp.id === 'manager') {
    document.querySelectorAll('.tab').forEach(b => { if (!['dash', 'kpi', 'reports', 'itasks', 'support', 'accounts', 'team', 'allclients', 'alllog'].includes(b.dataset.tab) || b.classList.contains('agentrep')) b.classList.add('hidden'); });
    document.querySelector('.agentsec').classList.add('hidden');
    $('attBtn').classList.add('hidden'); $('pinBtn').classList.add('hidden'); $('syncBar').textContent = '';
    startBulletins();
    setTab('dash');
    getDocs(col('authAccounts')).then(s => { s.forEach(d => ACC.map.set(d.id, d.data())); renderAccounts(); }).catch(() => {});
    return;
  }
  if (lvl === 'employee') setupDash();
  loadNotes(); startBulletins();
  if (isSupport(emp)) { document.querySelector('.supnav').classList.remove('hidden'); startSupport(); setTab('support'); } else setTab('today');
  syncMsg();
  loadAttendance();
  syncCollection('clients').catch(e => { $('syncBar').textContent = 'تعذر تحميل العملاء: ' + e.message; $('syncBar').classList.add('err'); });
  syncCollection('tasks').catch(e => { $('syncBar').textContent = 'تعذر تحميل الإجراءات: ' + e.message; $('syncBar').classList.add('err'); });
}
function setTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  document.body.classList.remove('menu');
  ['dash', 'kpi', 'reports', 'itasks', 'support', 'accounts', 'today', 'clients', 'log', 'team', 'allclients', 'alllog'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== tab));
  if (tab === 'team') startTeam(); else { teamUnsubs.forEach(u => u()); teamUnsubs = []; }
  if (tab === 'allclients') loadAllClients(); if (tab === 'dash') renderLost();
  if (tab === 'dash') loadDash();
  if (tab === 'reports' && !window._keepRep) { $('repOut').classList.add('hidden'); document.querySelector('.repbuilder').classList.remove('hidden'); }
  if (tab === 'kpi' && isSup() && !supIsCS(state.me)) { setTab('dash'); return; }
  if (tab === 'kpi') { if (!$('kpiMonth').value) $('kpiMonth').value = cairoDate().slice(0, 7); loadKpi(); }
  if (tab === 'accounts') loadAccounts();
  if (tab === 'itasks') { startItasks(); renderItasks(); }
  if (tab === 'support') { startBulletins(); renderBulletins(); }
  if (tab === 'support') { startSupport(); renderSupport(); setSupView(FD.view); }
  if (tab === 'alllog') startAllLog(); else if (all.dayUnsub) { all.dayUnsub(); all.dayUnsub = null; }
  render();
}

fillCityList(); fillSelect('aEntity', ENTITIES); fillSelect('aCategory', STAGES); fillSelect('aLossSel', [...LOST_REASONS, LOST_OTHER], '— اختر السبب —'); $('aCategory').addEventListener('change', () => updateActionGuide()); fillSelect('aChannel', CHANNELS); fillSelect('aStatus', STATUSES); fillSelect('aPriority', PRIORITIES);
$('loginBtn').onclick = login;
$('lockCheck').onclick = checkLockReady;
$('lockWipe').onclick = wipePins;
$('googleBtn').onclick = googleLogin;
$('loginPin').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
$('logoutBtn').onclick = logout;
$('menuBtn').onclick = () => document.body.classList.toggle('menu');
$('backdrop').onclick = () => document.body.classList.remove('menu');
document.querySelectorAll('.tab').forEach(b => { b.onclick = () => setTab(b.dataset.tab); });
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => $(b.dataset.close).classList.add('hidden'); });
$('newActionBtn').onclick = () => openAction(null);
$('fabAction').onclick = () => openAction(null);
setInterval(() => { const f = $('fabAction'); if (f) f.classList.toggle('hidden', !state.me || $('appView').classList.contains('hidden') || !$('actionModal').classList.contains('hidden')); }, 700);
$('attBtn').onclick = () => { $('attMsg').textContent = ''; renderAttendance(); $('attModal').classList.remove('hidden'); loadAttendance(); };
$('attIn').onclick = () => attAction('in');
$('attBreak').onclick = () => attAction('break');
$('attBack').onclick = () => attAction('back');
$('attOut').onclick = () => { if (confirm('هل تريد تأكيد تسجيل الانصراف وإنهاء الدوام؟')) attAction('out'); };
$('aSearch').addEventListener('input', searchMatches);
$('aSave').onclick = saveAction;
$('clientSearch').addEventListener('input', render);
$('logDate').addEventListener('change', render);
$('teamDate').addEventListener('change', startTeam);
$('teamDept').addEventListener('change', startTeam);
$('allSearch').addEventListener('input', renderAllClients);
$('allLogDate').addEventListener('change', startAllLog);
$('allLogEmp').addEventListener('change', renderAllLog);
$('supSearch').addEventListener('input', renderSupport);
$('supScope').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; S.scope = b.dataset.s; $('supScope').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderSupport(); };
$('supAddTask').onclick = () => openSupTask('', '');
$('stSave').onclick = saveSupTask;
$('hoSave').onclick = saveHandoff;
$('cfSave').onclick = saveClientForm;
$('kpiMonth').onchange = loadKpi; $('kpiSup').onchange = loadKpi;
$('kpiSaveTargets').onclick = saveKpiTargets; $('kpiSaveManual').onclick = saveKpiManual; $('kpiPrint').onclick = kpiReport;
['cPeriod', 'cBasis', 'cFrom', 'cTo'].forEach(id => $(id).addEventListener('change', () => { $('cCustom').classList.toggle('hidden', $('cPeriod').value !== 'custom'); renderClients(); }));
document.querySelectorAll('.chkcard').forEach(box => { box.querySelector('.chkBtn').onclick = () => checkPhone(box); box.querySelector('.chkPhone').addEventListener('keydown', e => { if (e.key === 'Enter') checkPhone(box); }); });
$('aPhone').addEventListener('blur', checkActionPhone);
$('aPhone').addEventListener('input', () => { clearTimeout(window._apt); window._apt = setTimeout(checkActionPhone, 700); });
$('newClientBtn').onclick = () => openClientForm(null);
$('empAdd').onclick = () => openEmp(null);
$('emSave').onclick = saveEmp;
$('pinBtn').onclick = () => { ['pnCur', 'pnNew', 'pnConf'].forEach(i => { $(i).value = ''; }); $('pnMsg').textContent = ''; $('pinModal').classList.remove('hidden'); };
$('pnSave').onclick = savePin;
$('itNew').onclick = () => openItask(null);
$('itSave').onclick = saveItask;
$('iaSave').onclick = saveItAct;
$('iaFiles').onchange = () => { const f = [...$('iaFiles').files]; $('iaFileList').textContent = f.length ? f.map(x => x.name).join('، ') : ''; };
$('itScope').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; IT.scope = b.dataset.s; $('itScope').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderItasks(); };
$('itEmp').onchange = renderItasks; $('itDept').onchange = renderItasks;
$('itQuick').onclick = e => { const b = e.target.closest('[data-quick]'); if (b) quickPick(b.dataset.quick); };
$('itPick').addEventListener('change', pickCount);
$('itPick').addEventListener('click', e => { const b = e.target.closest('[data-pickall]'); if (!b) return; const dp = b.dataset.pickall; document.querySelectorAll('#itPick input[name=itp]').forEach(x => { const em = state.employees.find(y => y.id === x.value); if (em && deptKey(em) === dp) x.checked = true; }); pickCount(); }); $('itSearch').oninput = renderItasks;
$('noteAdd').onclick = () => noteAction('add');
$('noteInput').addEventListener('keydown', e => { if (e.key === 'Enter') noteAction('add'); });
$('bulSave').onclick = publishBulletin;
$('bellBtn').onclick = e => { e.stopPropagation(); $('bellPanel').classList.toggle('hidden'); updateBell(); };
$('bellRead').onclick = () => { const s = getRead(); BELL_ITEMS.forEach(i => s.add(i.key)); localStorage.setItem(readKey(), JSON.stringify([...s].slice(-500))); updateBell(); };
document.addEventListener('change', e => { const f = e.target.closest('[data-docf]'); if (f && f.files[0]) { if (f.files[0].size > 15 * 1024 * 1024) { toast('حجم الملف أكبر من 15 ميجابايت', 'err'); return; } CF.files[f.dataset.docf] = f.files[0]; renderDocSlots(); if (AUTO_READ[f.dataset.docf] && feat('autoRead')) autoReadDoc(f.dataset.docf); } });
document.addEventListener('change', e => { const s = e.target.closest('[data-stst]'); if (s) { const [pid, tid] = s.dataset.stst.split('|'); setSupTaskStatus(pid, tid, s.value); } });
document.addEventListener('click', e => {
  if (!e.target.closest('#bellPanel') && !e.target.closest('#bellBtn')) $('bellPanel').classList.add('hidden');
  const bi = e.target.closest('[data-bell]'); if (bi) { const it = BELL_ITEMS[+bi.dataset.bell]; if (it) { markRead(it.key); $('bellPanel').classList.add('hidden'); it.go(); } return; }
  const dd = e.target.closest('[data-docdel]'); if (dd) { delete CF.docs[dd.dataset.docdel]; delete CF.files[dd.dataset.docdel]; renderDocSlots(); return; }
  const te = e.target.closest('[data-tedit]'); if (te) { editTask(state.tasks.get(te.dataset.tedit) || [...state.tasks.values()].find(t => t.id === te.dataset.tedit)); return; }
  const td = e.target.closest('[data-tdel]'); if (td) { deleteTask(state.tasks.get(td.dataset.tdel) || [...state.tasks.values()].find(t => t.id === td.dataset.tdel)); return; }
  const ia = e.target.closest('[data-itact]'); if (ia) { const [k, id] = ia.dataset.itact.split('|'); if (k !== 'act') $('itDetModal').classList.add('hidden'); itAction(k, id); return; }
  const io = e.target.closest('[data-itopen]'); if (io && !e.target.closest('#itDetModal')) { openItDetail(io.dataset.itopen); return; }
  const nt = e.target.closest('[data-note]'); if (nt) { const [k, id] = nt.dataset.note.split('|'); noteAction(k, id); return; }
  const ee = e.target.closest('[data-emedit]'); if (ee) { openEmp(state.employees.find(x => x.id === ee.dataset.emedit)); return; }
  const ed = e.target.closest('[data-emdel]'); if (ed) { deleteEmp(state.employees.find(x => x.id === ed.dataset.emdel)); return; }
  const ke = e.target.closest('[data-kpiemp]'); if (ke) { kpiEmpDetail(ke.dataset.kpiemp); return; }
  const cst = e.target.closest('[data-cst]'); if (cst) { window._cStage = cst.dataset.cst; renderClients(); return; }
  const co = e.target.closest('[data-chkopen]'); if (co) { openClient(state.clients.get(co.dataset.chkopen)); return; }
  const cn = e.target.closest('[data-chknew]'); if (cn) { openAction(null); $('aPhone').value = cn.dataset.chknew; checkActionPhone(); return; }
  const kc = e.target.closest('[data-kpi]'); if (kc) { openKpiReport(kc.dataset.kpi, kc.dataset.src); return; }
  const mk = e.target.closest('[data-mkacc]'); if (mk) { makeAccount(mk.dataset.mkacc); return; }
  const pt = e.target.closest('[data-ptoggle]'); if (pt) { const id = pt.dataset.ptoggle; S.open.has(id) ? S.open.delete(id) : S.open.add(id); renderSupport(); return; }
  const pa = e.target.closest('[data-pact]'); if (pa) { const [k, id] = pa.dataset.pact.split('|'); projAction(k, id); return; }
  const se = e.target.closest('[data-stedit]'); if (se) { const [pid, tid] = se.dataset.stedit.split('|'); openSupTask(pid, tid); return; }
  const er = e.target.closest('[data-emp]'); if (er) { showEmployeeDay(er.dataset.emp); return; }
  const ac = e.target.closest('[data-allclient]'); if (ac) { openAnyClient(all.clients.get(ac.dataset.allclient)); return; }
  const lt = e.target.closest('[data-logtask]'); if (lt) { const t = all.dayTasks.get(lt.dataset.logtask); if (t) { const c = [...all.clients.values()].find(c => c.id === t.clientId || c._docId === t.clientId); if (c) openAnyClient(c); else if (t.clientId) getDocs(query(col('clients'), where('id', '==', t.clientId))).then(s => { s.forEach(d => putDoc(all.clients, d)); openAnyClient([...all.clients.values()].find(c => c.id === t.clientId)); }).catch(() => {}); } return; }
  const pick = e.target.closest('[data-pick]'); if (pick) { setChosen(state.clients.get(pick.dataset.pick)); return; }
  const ci = e.target.closest('[data-client]'); if (ci) { openClient(state.clients.get(ci.dataset.client)); return; }
  const ti = e.target.closest('[data-task]'); if (ti) { const t = state.tasks.get(ti.dataset.task) || [...state.tasks.values()].find(x => x.id === ti.dataset.task); const c = t && findClientForTask(t); if (c) openClient(c); else if (t) openAction(null); }
});

(async () => {
  await authReady();
  await loadEmployees();
  const saved = sessionStorage.getItem('v2_emp');
  if (saved === 'manager' && String(auth.currentUser?.email || '').toLowerCase() === MANAGER_EMAIL) { startApp(MANAGER_ME); return; }
  const emp = saved && state.employees.find(e => e.id === saved);
  if (emp && String(auth.currentUser?.email || '').toLowerCase() === staffEmailFor(emp)) startApp(emp);
})();



// ===== تنبيه بوجود تحديث جديد (يعمل على الكمبيوتر والموبايل) =====
(function watchUpdates() {
  const cur = (new URL(import.meta.url)).searchParams.get('v') || '';
  const check = async () => {
    try {
      const h = await fetch('./?u=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
      const v = (h.match(/app\.js\?v=([\w.-]+)/) || [])[1];
      const busy = () => !!document.querySelector('.modal:not(.hidden)') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (v && cur && v !== cur && !busy() && sessionStorage.getItem('auto_upd') !== v) { sessionStorage.setItem('auto_upd', v); location.href = location.pathname + '?v=' + v; return; }
      if (v && cur && v !== cur && !document.getElementById('updBar')) {
        const b = document.createElement('div'); b.id = 'updBar';
        b.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9999;background:#5b2a86;color:#fff;padding:12px 18px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.25);font-weight:700;display:flex;gap:12px;align-items:center;direction:rtl';
        b.innerHTML = 'يتوفر تحديث جديد للنظام <button style="background:#fff;color:#5b2a86;border:0;border-radius:8px;padding:6px 14px;font-weight:800;cursor:pointer">تحديث الآن</button>';
        b.querySelector('button').onclick = () => { location.href = location.pathname + '?v=' + v; };
        document.body.appendChild(b);
      }
    } catch (e) {}
  };
  setTimeout(check, 3000); setInterval(check, 2 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
})();
