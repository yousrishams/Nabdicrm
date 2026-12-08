// المدخل الإداري لنبضي — المرحلة الأولى
// يقرأ بيانات نبضي CRM للعرض فقط، ولا يكتب في أي مجموعة بيانات قائمة.
// يعمل بتطبيق Firebase منفصل الاسم حتى لا يؤثر على جلسة الـCRM في المتصفح نفسه.
import {
  initializeApp, getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, signInAnonymously, signInWithEmailAndPassword,
  initializeFirestore, collection, getDocs, getDoc, setDoc, doc, query, where
} from '../firebase-11.6.1-b3.bundle.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDI1SJ696IKaAk8567rXWeyDRz6Yjv94Nc',
  authDomain: 'nabdi-crm.firebaseapp.com',
  projectId: 'nabdi-crm',
  storageBucket: 'nabdi-crm.firebasestorage.app',
  messagingSenderId: '538603219867',
  appId: '1:538603219867:web:c4989edca28c37f3e24f3e'
};
const APP_ID = 'cs-shifts-app';
const MANAGER_EMAIL = 'yousri.shams@gmail.com';
const app = initializeApp(firebaseConfig, 'nabdi-gateway');
const auth = getAuth(app);
const db = initializeFirestore(app, {});
const col = name => collection(db, 'artifacts', APP_ID, 'public', 'data', name);

const STAGES = ['مكالمة هاتفية', 'مكالمة لم يتم الرد عليها', 'إرسال واتساب', 'عميل مهتم', 'الاتفاق على الاجتماع', 'ما قبل عقد الاجتماع', 'عقد اجتماع', 'الاتفاق على التعاقد', 'ما قبل كتابة العقد', 'إرسال العقد', 'توقيع العقد', 'تفعيل الجهة', 'الحصول على البيانات', 'إرسال البيانات إلى الدعم الفني', 'إرفاق رابط Google Drive بالبيانات'];
const LEGACY = { 'تم اتصال مكتمل': 'مكالمة هاتفية', 'مكالمة (تم الرد)': 'مكالمة هاتفية', 'مكالمة (لم يرد)': 'مكالمة لم يتم الرد عليها' };
const normStage = v => { const n = LEGACY[v] || v; return STAGES.includes(n) ? n : STAGES[0]; };
const TZ = 'Africa/Cairo';
const cairoDate = (d = new Date()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).filter(x => x.type !== 'literal').map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const tm = ms => ms ? new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(ms)) : '—';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n || 0).toLocaleString('en-US');
const yes = v => String(v || '').trim() === 'نعم';
const $ = id => document.getElementById(id);
const normName = v => String(v || '').normalize('NFKC').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();

// ---------------- الصلاحيات ----------------
const STAFF_DOMAIN = 'staff.nabdicrm.app';
const accId = emp => String(emp?.id || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
const DEF_COS = [['nabdi', 'نبضي', ['خدمة العملاء', 'الدعم الفني', 'المبيعات الميدانية', 'الإدارة', 'الحسابات']], ['tech', 'نبضي تك', ['المبيعات', 'التقنية']], ['fullix', 'فوليكس', ['التشغيل', 'الحسابات']], ['imp', 'شركة الاستيراد', ['المشتريات والشحن', 'المبيعات والتوزيع']]];
let COMPANIES = DEF_COS.map(c => [...c]);
const CO = { loaded: false, cur: (() => { try { return localStorage.getItem('nabdiGwCo') || 'all'; } catch (e) { return 'all'; } })() };
const LV = ['لا يرى', 'يرى فقط', 'يعدّل', 'يعتمد'];
const ME = { mgr: false, emp: null, acc: null, name: '' };
const CRM_PAGES = ['home', 'team', 'contracts', 'sales', 'settle', 'meetings'];
function lv(k) {
  if (ME.mgr) return 3;
  if (k === 'perms' || k === 'next' || k === 'companies') return 0;
  if (k === 'myreq') return ME.emp ? 1 : 0;
  const a = ME.acc; if (!a || a.active === false) return 0;
  if ((k === 'hr' || k === 'payroll') && !a.sal) return 0;
  if (CRM_PAGES.includes(k) && !(a.cos || []).includes('nabdi')) return 0;
  return +((a.perms || {})[k] || 0);
}
const scopeDeps = () => ME.mgr ? [] : (ME.acc?.deps || []);
const empInScope = e => { const d = scopeDeps(); return !d.length || d.includes(e.department || 'غير محدد'); };
const scopedNames = () => new Set(S.employees.filter(empInScope).map(e => normName(e.name)));
const byScope = name => !scopeDeps().length || scopedNames().has(normName(name));
async function audit(what) {
  try { const id = 'a_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7); await setDoc(doc(col('adm_audit'), id), { id, at: Date.now(), who: ME.name || '', whoId: ME.mgr ? 'manager' : (ME.emp?.id || ''), what }); } catch (e) { /* السجل لا يوقف العمل */ }
}

// ---------------- الشركات ----------------
const allowedCos = () => ME.mgr ? COMPANIES.map(c => c[0]) : (ME.acc?.cos || []).filter(id => COMPANIES.some(c => c[0] === id));
async function loadCompanies() {
  try {
    const s = await getDocs(col('adm_companies')); const arr = []; s.forEach(d => arr.push(d.data()));
    if (arr.length) COMPANIES = arr.filter(c => c.active !== false && c.id !== 'soie').sort((a, b) => (a.order || 0) - (b.order || 0)).map(c => [c.id, c.name, c.deps || []]);
    else if (ME.mgr) { for (let i = 0; i < DEF_COS.length; i++) { const c = DEF_COS[i]; await setDoc(doc(col('adm_companies'), c[0]), { id: c[0], name: c[1], deps: c[2], order: i, active: true, createdAt: Date.now() }); } }
  } catch (e) { /* تبقى القائمة الافتراضية */ }
  CO.loaded = true; if (CO.cur !== 'all' && !allowedCos().includes(CO.cur)) CO.cur = 'all'; render();
}
const coOk = id => (CO.cur === 'all' || id === CO.cur) && allowedCos().includes(id || 'nabdi');
const companiesView = () => head('الشركات والأقسام', 'أضف شركة أو قسمًا، فيظهر فورًا في اختيار الشركة أعلى الصفحات وفي الصلاحيات وملفات الموظفين والمالية.') + `
  <div class="grid two"><div class="card"><h3>شركات المجموعة (${COMPANIES.length})</h3>${COMPANIES.map(c => `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${esc(c[1])}</b>${c[0] === 'nabdi' ? '<span class="tag">مرتبطة ببيانات الـCRM</span>' : `<button class="btn g" data-coarch="${esc(c[0])}" style="min-height:32px;color:var(--bad)">إخفاء</button>`}</div><div class="chips" style="margin-top:6px">${(c[2] || []).map(d => `<span class="tag">${esc(d)}</span>`).join('') || '<small style="color:var(--mute)">لا أقسام بعد</small>'}</div></div>`).join('')}</div>
  <div class="grid" style="align-content:start"><div class="card"><h3>إضافة شركة</h3><form id="coAdd" style="display:grid;gap:10px"><input id="coN" required placeholder="اسم الشركة" style="${inp}"><input id="coD" placeholder="الأقسام، مفصولة بفاصلة (اختياري)" style="${inp}"><button class="btn" style="justify-content:center;min-height:44px">إضافة الشركة</button></form></div>
  <div class="card"><h3>إضافة قسم</h3><form id="depAdd" style="display:grid;gap:10px"><select id="depC" style="${inp}">${COMPANIES.map(c => `<option value="${esc(c[0])}">${esc(c[1])}</option>`).join('')}</select><input id="depN" required placeholder="اسم القسم" style="${inp}"><button class="btn" style="justify-content:center;min-height:44px">إضافة القسم</button></form></div></div></div>`;
async function saveCompany(id, patch, what) {
  const c = COMPANIES.find(x => x[0] === id), idx = COMPANIES.findIndex(x => x[0] === id);
  const rec = { id, name: c ? c[1] : patch.name, deps: c ? c[2] : [], order: idx < 0 ? COMPANIES.length : idx, active: true, ...patch, updatedAt: Date.now() };
  try { await setDoc(doc(col('adm_companies'), id), rec); audit(what); await loadCompanies(); alertMsg('حُفظ', true); } catch (e) { alertMsg('تعذّر الحفظ: ' + (e?.code || '')); }
}

// ---------------- الأيقونات ----------------
const IC = {
  home: 'r:3,3,7,9|r:14,3,7,5|r:14,12,7,9|r:3,16,7,5',
  team: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|c:9,7,4|M22 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75',
  contracts: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|m9 15 2 2 4-4',
  sales: 'M22 7 13.5 15.5 8.5 10.5 2 17|M16 7h6v6',
  apps: 'r:3,3,7,7|r:14,3,7,7|r:3,14,7,7|r:14,14,7,7',
  crm: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z',
  money: 'r:2,6,20,12|c:12,12,2.5',
  sheet: 'r:3,3,18,18|M3 9h18|M3 15h18|M9 3v18',
  tasks: 'r:3,3,18,18|M8 7v7|M12 7v4|M16 7v9',
  meet: 'r:3,4,18,18|M16 2v4|M8 2v4|M3 10h18',
  portal: 'c:12,12,9|M3 12h18|M12 3a14 14 0 0 1 0 18|M12 3a14 14 0 0 0 0 18',
  spark: 'M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z',
  next: 'M5 12h14|m12 5 7 7-7 7',
  perms: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z|m9 12 2 2 4-4',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  req: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M12 18v-6|M9 15h6',
  card: 'r:2,5,20,14|c:8,11,2|M5 16c.5-1.5 1.7-2 3-2s2.5.5 3 2|M14 10h5|M14 14h4',
  pay: 'r:2,6,20,12|c:12,12,2.5|M6 12h.01|M18 12h.01'
};
const ic = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[k] || '').split('|').map(s => s.startsWith('c:') ? (a => `<circle cx="${a[0]}" cy="${a[1]}" r="${a[2]}"/>`)(s.slice(2).split(',')) : s.startsWith('r:') ? (a => `<rect x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" rx="2"/>`)(s.slice(2).split(',')) : `<path d="${s}"/>`).join('') + '</svg>';

// ---------------- البيانات ----------------
const S = { employees: [], att: [], tasks: [], clients: [], folders: [], loaded: false, loading: false, err: '', at: null, dep: '' };
async function loadAll() {
  if (S.loading) return; S.loading = true; S.err = ''; setSync(); render();
  const today = cairoDate();
  try {
    const [em, at, tk, cl, fd] = await Promise.all([
      getDocs(col('employees')),
      getDocs(query(col('attendance'), where('date', '==', today))),
      getDocs(query(col('tasks'), where('date', '==', today))),
      getDocs(col('clients')),
      getDocs(col('clientFolders'))
    ]);
    S.employees = []; em.forEach(d => { const e = { ...d.data(), id: d.data().id || d.id }; if (!e.deletedAt && e.name && e.accessLevel !== 'gm') S.employees.push(e); });
    S.employees.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    S.att = []; at.forEach(d => S.att.push(d.data()));
    S.tasks = []; tk.forEach(d => S.tasks.push(d.data()));
    S.clients = []; cl.forEach(d => { const c = d.data(); if (!c.deletedAt) S.clients.push(c); });
    S.folders = []; fd.forEach(d => { const f = d.data(); if (!f.deletedAt) S.folders.push(f); });
    S.loaded = true; S.at = new Date();
  } catch (e) { S.err = e?.code === 'permission-denied' ? 'لا تملك صلاحية قراءة البيانات' : 'تعذّر تحميل البيانات: ' + (e?.code || e?.message || ''); }
  S.loading = false; setSync(); render();
}
function setSync() { $('sync').innerHTML = S.loading ? '<span class="spin"></span> جارٍ تحميل البيانات…' : S.err ? `<span class="tag bad">${esc(S.err)}</span>` : S.at ? `بيانات مباشرة من نبضي CRM — آخر تحديث ${tm(S.at.getTime())}` : ''; }

// ---------------- الحسابات المشتقة ----------------
const deps = () => [...new Set(S.employees.filter(empInScope).map(e => e.department || 'غير محدد'))];
const inDep = e => empInScope(e) && (!S.dep || (e.department || 'غير محدد') === S.dep);
const cairoHour = () => +new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date());
const shiftStarted = e => !/مسائ/.test(String(e.shift || '')) || cairoHour() >= 15;
function attOf(e) { return S.att.find(a => a.employeeId === e.id) || null; }
function statusOf(a, e) { if (!a) return e && !shiftStarted(e) ? ['لم تبدأ ورديته', ''] : ['لم يسجّل حضورًا', 'bad']; if (a.status === 'working') return ['في العمل', 'ok']; if (a.status === 'break') return ['في استراحة', 'warn']; if (a.status === 'checked_out') return ['انصرف', '']; return [a.status || '—', '']; }
function hoursOf(a) {
  if (!a) return 0; const now = Date.now(); let w = 0, b = 0;
  for (const s of a.sessions || []) if (s && s.checkInAt) w += (s.checkOutAt || now) - s.checkInAt;
  for (const x of a.breaks || []) if (x && x.startAt) b += (x.endAt || now) - x.startAt;
  return Math.max(0, (w - b) / 3600000);
}
const tasksOf = e => S.tasks.filter(t => (t.agentId && t.agentId === e.id) || normName(t.agent) === normName(e.name));
function folderBuckets() {
  const f = S.folders.filter(x => byScope(x.agent));
  return [
    ['بانتظار توقيع العميل', f.filter(x => !yes(x.signClient)), 'warn'],
    ['بانتظار اعتماد نبضي', f.filter(x => yes(x.signClient) && !yes(x.signMgmt)), 'warn'],
    ['موقّع من الطرفين — لم تصل البيانات', f.filter(x => yes(x.signClient) && yes(x.signMgmt) && (x.uploadStatus || 'none') === 'none'), 'bad'],
    ['بيانات أساسية فقط', f.filter(x => yes(x.signClient) && yes(x.signMgmt) && x.uploadStatus === 'basic'), 'warn'],
    ['مكتمل ومرفوع على المنصة', f.filter(x => x.uploadStatus === 'done'), 'ok']
  ];
}

// ---------------- البرامج ----------------
const LINKS_KEY = 'nabdiGatewayLinks';
let LINKS = {}; try { LINKS = JSON.parse(localStorage.getItem(LINKS_KEY) || '{}') || {}; } catch (e) { LINKS = {}; }
const APPS = [
  ['crm', 'crm', 'نبضي CRM', 'المبيعات والعملاء والحضور والمهام وملفات العملاء.', '../v2/'],
  ['settle', 'spark', 'تسويات مقدمي الخدمة', 'شاشة التسويات المرتبطة بجدول القيود (على Claude).', 'https://claude.ai/artifact/NGuMpGkohLGt1rSeHQrNZ8'],
  ['journal', 'sheet', 'جدول قيود نبضي المتكامل', 'الحجوزات والقيود وسجل السندات.', 'https://docs.google.com/spreadsheets/d/18vVSscT63hzKSEkQAjrc8Vq7ZN-1XkijRJnDiPjwdRI/edit'],
  ['centers', 'money', 'حسابات المراكز', 'بيانات مقدمي الخدمة ونسب العمولة والحسابات البنكية.', 'https://script.google.com/macros/s/AKfycbwAxfFy0VUuRx-esOxphM302t_PEZ3HdrCrZzn7FMsSzc_QWjh2_NgIvrjoGnElnZKiwg/exec'],
  ['vouchers', 'money', 'سندات الصرف', 'إصدار سندات صرف مستحقات مقدمي الخدمة.', 'https://script.google.com/macros/s/AKfycbygVPt6MxN9BKT1yaBNFo3WcJC58XoFdhBxFn6kX65JNavwN5qZZXG9fUX_GjF_W7ddkQ/exec'],
  ['teamtasks', 'tasks', 'مهام الفريق', 'توزيع المهام اليومية على الفريق ومتابعتها.', 'https://script.google.com/macros/s/AKfycbwrTy4OENX_aNeyaWpMGR9H5BjEsQN8Zm0bWpDMqI53Mhsu06IIRB_F-EQpGqu3GNkV/exec'],
  ['contracts', 'contracts', 'نظام عقود الانضمام', 'إعداد عقود مقدمي الخدمة واعتمادها.', 'https://script.google.com/macros/s/AKfycbzteBXdCQTm7jGsJO8HwfXt3FDBOWmVmXN0wrNw5rgKl93dOMA3Q4yRgzlCyaQlNkDS/exec'],
  ['portal', 'portal', 'بوابة مقدمي الخدمة', 'إدخال الخدمات والمنتجات ومراجعتها ورفعها على المنصة.', ''],
  ['meetings', 'meet', 'برنامج اجتماعات نبضي', 'جدولة الاجتماعات وملخصاتها.', 'https://script.google.com/macros/s/AKfycbx7LbdNqiwMZ0PnWL7UxtlIpKqv93um8y-CXWjXjOOLg9gcNFBOADHGJUKDD1fH7BGBWQ/exec']
];
const linkOf = a => LINKS[a[0]] || a[4];

// ---------------- الصفحات ----------------
const PAGES = [['g', 'اليومي'], ['home', 'لوحة القيادة', 'home'], ['team', 'الفريق والحضور', 'team'], ['contracts', 'متابعة العقود', 'contracts'], ['sales', 'مسار المبيعات', 'sales'], ['meetings', 'الاجتماعات', 'meet'], ['g', 'المالية'], ['finance', 'مالية الشركات', 'sales'], ['settle', 'تسويات مقدمي الخدمة', 'money'], ['g', 'الموارد البشرية'], ['approvals', 'مركز الموافقات', 'inbox'], ['myreq', 'طلباتي', 'req'], ['hr', 'ملفات الموظفين', 'card'], ['payroll', 'الرواتب', 'pay'], ['g', 'الأنظمة'], ['docs', 'المستندات الذكية', 'spark'], ['apps', 'جميع البرامج', 'apps'], ['g', 'الإدارة'], ['companies', 'الشركات والأقسام', 'apps'], ['perms', 'الصلاحيات والسجل', 'perms'], ['next', 'المراحل القادمة', 'next']];
const V = {};
V.companies = companiesView;
const loadingCard = () => S.err ? `<div class="card empty">${esc(S.err)}</div>` : '<div class="card empty"><span class="spin"></span> جارٍ تحميل البيانات من نبضي CRM…</div>';

V.home = () => {
  if (CO.cur === 'all') return groupHome();
  if (CO.cur !== 'nabdi') return coHome();
  if (!S.loaded) return (canFin() ? `<div class="ttl"><div><h1>نبضي</h1></div></div>` + coFin('nabdi') : '') + loadingCard();
  const em = S.employees.filter(empInScope), present = em.filter(e => { const a = attOf(e); return a && (a.status === 'working' || a.status === 'break'); }).length;
  const fb = folderBuckets(), pend = fb.slice(0, 4).reduce((a, b) => a + b[1].length, 0);
  const absent = em.filter(e => !attOf(e) && shiftStarted(e));
  const topAgents = em.map(e => [e, tasksOf(e).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<div class="ttl"><div><h1>نبضي</h1><p>الأداء المالي ثم التشغيل اليومي.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${canFin() ? monthPick() : ''}${addBtn()}</div></div>` + (canFin() ? coFin('nabdi') : '') + `<h2 class="sec">التشغيل اليوم</h2><p style="color:var(--mute);margin:-6px 0 12px">${fmt(S.tasks.filter(t => byScope(t.agent)).length)} إجراءً مسجّلًا اليوم، و${fmt(pend)} عقدًا تحتاج متابعة.</p>` + finForm() + `
  <div class="grid k4">
   <div class="card kpi hero"><div class="l">الحاضرون الآن</div><div class="v">${present} / ${em.length}</div><div class="d">${em.length ? Math.round(present / em.length * 100) : 0}% من الفريق</div></div>
   <div class="card kpi"><div class="l">إجراءات اليوم</div><div class="v">${fmt(S.tasks.filter(t => byScope(t.agent)).length)}</div><div class="d">مكالمات ورسائل واجتماعات</div></div>
   <div class="card kpi"><div class="l">عقود تحتاج متابعة</div><div class="v">${fmt(pend)}</div><div class="d">من أصل ${fmt(S.folders.filter(x => byScope(x.agent)).length)} ملف عميل</div></div>
   <div class="card kpi"><div class="l">إجمالي العملاء</div><div class="v">${fmt(S.clients.filter(c => byScope(c.addedBy)).length)}</div><div class="d">في جميع مراحل البيع</div></div>
  </div>
  <div class="grid two" style="margin-top:16px">
   <div class="card"><h3>متابعة العقود <a class="tag" href="#contracts" style="text-decoration:none">التفاصيل</a></h3>${fb.map(b => bar(b[0], b[1].length, S.folders.filter(x => byScope(x.agent)).length)).join('')}</div>
   <div class="card"><h3>الأكثر إنجازًا اليوم</h3>${topAgents.length ? topAgents.map(([e, n]) => bar(e.name, n, topAgents[0][1])).join('') : '<div class="empty">لم تُسجَّل إجراءات اليوم بعد.</div>'}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>لم يسجّلوا حضورًا اليوم <span class="tag ${absent.length ? 'bad' : 'ok'}">${absent.length}</span></h3>${absent.length ? `<div class="chips">${absent.map(e => `<span class="tag">${esc(e.name)} — ${esc(e.shift || 'بدون وردية')}</span>`).join('')}</div>` : '<div class="empty">الجميع سجّلوا حضورهم.</div>'}</div>`;
};
V.team = () => {
  if (!S.loaded) return head('الفريق والحضور', '') + loadingCard();
  const em = S.employees.filter(inDep);
  return head('الفريق والحضور', 'حضور اليوم وساعات العمل الفعلية والإجراءات المسجّلة لكل موظف.') + `
  <div class="chips" style="margin-bottom:14px"><button data-dep="" class="${!S.dep ? 'on' : ''}">كل الأقسام</button>${deps().map(d => `<button data-dep="${esc(d)}" class="${S.dep === d ? 'on' : ''}">${esc(d)}</button>`).join('')}</div>
  <div class="card scroll"><table class="stack"><thead><tr><th>الموظف</th><th>القسم</th><th>الوردية</th><th>الحالة</th><th>الحضور</th><th>ساعات العمل</th><th>إجراءات اليوم</th></tr></thead><tbody>
  ${em.map(e => { const a = attOf(e), [st, k] = statusOf(a, e); return `<tr><td data-l="الموظف"><b>${esc(e.name)}</b>${e.accessLevel === 'supervisor' || e.isSupervisor ? ' <span class="tag">مشرف</span>' : ''}</td><td data-l="القسم">${esc(e.department || '—')}</td><td data-l="الوردية">${esc(e.shift || '—')}</td><td data-l="الحالة"><span class="tag ${k}">${st}</span></td><td data-l="الحضور" class="num">${a ? tm(a.checkInAt) : '—'}</td><td data-l="ساعات العمل" class="num">${a ? hoursOf(a).toFixed(1) : '—'}</td><td data-l="إجراءات اليوم" class="num">${tasksOf(e).length}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">لا يوجد موظفون في هذا القسم.</td></tr>'}
  </tbody></table></div>`;
};
V.contracts = () => {
  if (!S.loaded) return head('متابعة العقود', '') + loadingCard();
  svc('contractsAll');
  const fb = folderBuckets();
  return head('متابعة العقود', 'حالة ملفات العملاء: التوقيع من الطرفين، واستلام البيانات، والرفع على المنصة.') + `
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${fb.map(b => `<div class="card kpi"><div class="l">${b[0]}</div><div class="v">${b[1].length}</div></div>`).join('')}</div>
  ${ctrSection()}
  ${fb.slice(0, 4).map(b => b[1].length ? `<div class="card scroll" style="margin-top:16px"><h3>${b[0]} <span class="tag ${b[2]}">${b[1].length}</span></h3><table class="stack"><thead><tr><th>العميل</th><th>الموظف</th><th>رقم العقد</th><th>حالة العميل</th></tr></thead><tbody>${b[1].slice(0, 60).map(f => `<tr><td data-l="العميل"><b>${esc(f.centerName || f.clientName || '—')}</b></td><td data-l="الموظف">${esc(f.agent || '—')}</td><td data-l="رقم العقد">${esc(f.contractNo || '—')}</td><td data-l="حالة العميل" style="color:var(--mute)">${esc(f.clientStatus || '—')}</td></tr>`).join('')}</tbody></table>${b[1].length > 60 ? `<p style="color:var(--mute);font-size:13px">يُعرض أول 60 ملفًا من ${b[1].length}.</p>` : ''}</div>` : '').join('')}`;
};
V.sales = () => {
  if (!S.loaded) return head('مسار المبيعات', '') + loadingCard();
  const cl = S.clients.filter(c => byScope(c.addedBy)); const cnt = STAGES.map(s => [s, cl.filter(c => normStage(c.stage) === s).length]); const mx = Math.max(1, ...cnt.map(x => x[1]));
  return head('مسار المبيعات', 'توزيع جميع العملاء على مراحل البيع في نبضي CRM.') + `<div class="card">${cnt.map(([s, n]) => bar(s, n, mx)).join('')}</div>`;
};
V.apps = () => head('جميع البرامج', 'كل أنظمة العمل في مكان واحد. البرامج التي لا يظهر رابطها يمكنك إضافة رابطها مرة واحدة فيُحفظ على جهازك.') + `
  <div class="apps">${APPS.map(a => { const u = linkOf(a); return `<div class="card appc"><div class="ic">${ic(a[1])}</div><b>${a[2]}</b><p>${a[3]}</p>${u ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">فتح البرنامج</a>${!a[4] ? `<button class="btn g" data-unlink="${a[0]}">تغيير الرابط</button>` : ''}</div>` : `<input placeholder="الصق رابط البرنامج هنا" data-link="${a[0]}"><button class="btn g" data-save="${a[0]}">حفظ الرابط</button>`}</div>`; }).join('')}</div>`;
V.next = () => head('المراحل القادمة', 'هذه هي المرحلة الأولى من المنصة الموحّدة، وتعمل للقراءة فقط دون أي تعديل على بيانات العمل الحالية.') + `
  <div class="card"><h3>خطة التنفيذ</h3>
  ${[['المرحلة الأولى — المدخل الإداري', 'لوحة قيادة حية، الفريق والحضور، متابعة العقود، مسار المبيعات، وروابط جميع البرامج.', 'ok', 'متاحة الآن'],
     ['المرحلة الثانية — الصلاحيات', 'دخول المحاسبين والمشرفين بحساباتهم في الـCRM، مع تحديد الشركات والأقسام والصفحات، وسجل نشاط لا يُحذف.', 'ok', 'متاحة الآن'],
     ['المرحلة الثالثة — نقل الأقسام', 'التسويات والاجتماعات ونظام العقود (متاحة الآن)، ثم الموافقات وطلبات الموظفين، والموظفين والرواتب، والمستندات الذكية.', 'warn', 'قيد التنفيذ'],
     ['المرحلة الرابعة — الربط المحكم', 'ربط العقود والبوابة وحسابات المراكز وسندات الصرف ووافق، ثم واتساب ومنصات التواصل.', '', 'لاحقًا']]
    .map(x => `<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line2)"><span class="tag ${x[2]}">${x[3]}</span><div><b>${x[0]}</b><div style="color:var(--mute);font-size:13.5px">${x[1]}</div></div></div>`).join('')}</div>`;


// ---------------- الصلاحيات (للمدير العام) ----------------
const P = { list: null, audit: null, sel: '', err: '' };
const PERM_PAGES = [['home', 'لوحة القيادة'], ['team', 'الفريق والحضور'], ['contracts', 'متابعة العقود'], ['sales', 'مسار المبيعات'], ['meetings', 'الاجتماعات'], ['settle', 'تسويات مقدمي الخدمة'], ['approvals', 'مركز الموافقات'], ['hr', 'ملفات الموظفين'], ['payroll', 'الرواتب'], ['docs', 'المستندات الذكية'], ['finance', 'مالية الشركات'], ['apps', 'جميع البرامج']];
async function loadPerms() {
  try {
    const [a, l] = await Promise.all([getDocs(col('adm_access')), getDocs(col('adm_audit')).catch(() => null)]);
    P.list = {}; a.forEach(d => { P.list[d.id] = d.data(); });
    P.audit = []; if (l) l.forEach(d => P.audit.push(d.data())); P.audit.sort((x, y) => (y.at || 0) - (x.at || 0)); P.audit = P.audit.slice(0, 80);
  } catch (e) { P.err = 'تعذّر تحميل الصلاحيات: ' + (e?.code || e?.message || ''); }
  if (location.hash.slice(1) === 'perms') render();
}
const RULES_URL = 'https://console.firebase.google.com/project/nabdi-crm/firestore/rules';
V.perms = () => {
  if (!ME.mgr) return head('الصلاحيات', '') + '<div class="card empty">هذه الصفحة للمدير العام فقط.</div>';
  if (!P.list && !P.err) { loadPerms(); return head('الصلاحيات والسجل', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const emps = S.employees, sel = emps.find(e => accId(e) === P.sel), A = sel ? (P.list[accId(sel)] || { perms: {}, cos: [], deps: [] }) : null;
  const active = emps.filter(e => P.list[accId(e)] && P.list[accId(e)].active !== false);
  return head('الصلاحيات والسجل', 'امنح أي موظف من موظفي نبضي CRM دخولًا للمدخل الإداري، وحدّد الشركات والأقسام والصفحات التي يراها. يدخل الموظف باسمه ورمزه نفسيهما في الـCRM.') + `
  ${P.err ? `<div class="note">${esc(P.err)}</div>` : ''}
  <div class="grid two">
   <div class="card scroll"><h3>موظفو نبضي CRM <span class="tag ${active.length ? 'ok' : ''}">${active.length} لديهم دخول</span></h3>
    <table class="stack"><thead><tr><th>الموظف</th><th>القسم</th><th>الدخول</th><th></th></tr></thead><tbody>
    ${emps.map(e => { const a = P.list[accId(e)], on = a && a.active !== false; return `<tr><td data-l="الموظف"><b>${esc(e.name)}</b></td><td data-l="القسم">${esc(e.department || '—')}</td><td data-l="الدخول">${on ? `<span class="tag ok">مسموح — ${(a.cos || []).length ? (a.cos || []).map(c => esc((COMPANIES.find(x => x[0] === c) || [c, c])[1])).join('، ') : 'بلا شركات'}</span>` : '<span class="tag">لا يوجد</span>'}</td><td><button class="btn g" data-psel="${esc(accId(e))}" style="min-height:34px">${on ? 'تعديل' : 'منح دخول'}</button></td></tr>`; }).join('')}
    </tbody></table></div>
   <div class="card" id="pEdit">${sel ? `<h3>صلاحيات: ${esc(sel.name)}</h3>
    <fieldset class="cbx"><legend>نطاق الشركات (إلزامي)</legend>${COMPANIES.map(c => `<label><input type="checkbox" name="pCo" value="${c[0]}" ${(A.cos || []).includes(c[0]) ? 'checked' : ''}> ${c[1]}</label>`).join('')}</fieldset>
    <fieldset class="cbx"><legend>الأقسام (اتركها فارغة لكل الأقسام)</legend>${[...new Set([...emps.map(e => e.department || 'غير محدد'), ...COMPANIES.flatMap(c => c[2] || [])])].map(d => `<label><input type="checkbox" name="pDep" value="${esc(d)}" ${(A.deps || []).includes(d) ? 'checked' : ''}> ${esc(d)}</label>`).join('')}</fieldset>
    <label style="display:flex;gap:8px;align-items:center;margin:0 0 10px;font-size:14px"><input type="checkbox" id="pSal" ${A.sal ? 'checked' : ''} style="width:18px;height:18px"> يرى الرواتب وبيانات الموظفين المالية</label>
    <table class="pm"><tbody>${PERM_PAGES.map(p => `<tr><td style="padding:6px 0">${p[1]}</td><td style="padding:6px 0"><select name="pPerm" data-k="${p[0]}">${(['approvals', 'hr', 'payroll', 'docs'].includes(p[0]) ? LV : LV.slice(0, 2)).map((l, i) => `<option value="${i}" ${(+((A.perms || {})[p[0]] || 0)) === i ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
    <p style="color:var(--mute);font-size:12.5px">مركز الموافقات: «يعتمد» تتيح قبول الطلبات ورفضها. ملفات الموظفين والرواتب: لا تظهر إلا مع تفعيل «يرى الرواتب»، و«يعدّل» تتيح التعديل. صفحات الـCRM تتطلب وجود «نبضي» ضمن نطاق الشركات.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="pSave">حفظ الصلاحيات</button>${P.list[accId(sel)] && P.list[accId(sel)].active !== false ? '<button class="btn g" id="pOff" style="color:var(--bad)">إيقاف الدخول</button>' : ''}<button class="btn g" data-psel="">إغلاق</button></div>`
    : '<h3>تعديل الصلاحيات</h3><div class="empty">اختر موظفًا من القائمة لمنحه دخولًا أو تعديل صلاحياته.</div>'}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>سجل النشاط <span class="tag">لا يُعدَّل ولا يُحذف</span></h3>${(P.audit || []).length ? `<ul class="feed">${P.audit.map(x => `<li><div>${esc(x.what)}<small>${esc(x.who || '')} — ${new Date(x.at).toLocaleString('ar-EG-u-nu-latn', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })}</small></div></li>`).join('')}</ul>` : '<div class="empty">لا يوجد نشاط مسجّل بعد.</div>'}</div>`;
};
async function savePerms(off) {
  const e = S.employees.find(x => accId(x) === P.sel); if (!e) return;
  const id = accId(e), old = P.list[id] || {};
  let rec;
  if (off) rec = { ...old, active: false, updatedAt: Date.now(), updatedBy: ME.name };
  else {
    const cos = [...document.querySelectorAll('input[name=pCo]:checked')].map(x => x.value);
    if (!cos.length) { alertMsg('حدّد شركة واحدة على الأقل في نطاق الموظف'); return; }
    const deps = [...document.querySelectorAll('input[name=pDep]:checked')].map(x => x.value);
    const perms = {}; document.querySelectorAll('select[name=pPerm]').forEach(s => { perms[s.dataset.k] = +s.value; });
    rec = { empId: e.id, name: e.name, email: id + '@' + STAFF_DOMAIN, cos, deps, perms, sal: !!($('pSal') && $('pSal').checked), active: true, updatedAt: Date.now(), updatedBy: ME.name };
  }
  try {
    await setDoc(doc(col('adm_access'), id), rec);
    P.list[id] = rec;
    await audit(off ? `إيقاف دخول ${e.name} إلى المدخل الإداري` : `تحديث صلاحيات ${e.name}: الشركات (${rec.cos.map(c => (COMPANIES.find(x => x[0] === c) || [c, c])[1]).join('، ')})${rec.deps.length ? '، الأقسام (' + rec.deps.join('، ') + ')' : ''}، الصفحات (${PERM_PAGES.filter(p => rec.perms[p[0]]).map(p => p[1]).join('، ') || 'لا شيء'})`);
    P.audit = null; P.list = null; await loadPerms(); alertMsg(off ? 'أُوقف الدخول' : 'حُفظت الصلاحيات', true);
  } catch (err) { alertMsg('تعذّر الحفظ: ' + (err?.code || err?.message || '')); }
}

// ---------------- خدمات نبضي (العقود، الاجتماعات، الحسابات) ----------------
const AI_URL = 'https://script.google.com/macros/s/AKfycbz9PeKsCkoi1Ep7s09Wj53R2eYDeyEowCZ_lvkIi1H6Y8G_ROLyR1k0dAL1w3XtAB1p/exec';
const X = {};
async function svc(action, extra = {}, key = action) {
  if (X[key] && (X[key].loading || X[key].data)) return;
  X[key] = { loading: true }; render();
  try {
    const idToken = await auth.currentUser.getIdToken();
    const r = await Promise.race([fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, idToken, ...extra }) }).then(x => x.json()), new Promise((_, rej) => setTimeout(() => rej(new Error('تأخر الرد من الخدمة')), 45000))]);
    X[key] = r.ok ? { data: r.result, at: Date.now() } : { err: r.error || 'تعذّر التحميل' };
  } catch (e) { X[key] = { err: e.message || 'تعذّر الاتصال بالخدمة' }; }
  render();
}
const svcBox = key => { const s = X[key]; if (!s || s.loading) return '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; if (s.err) return `<div class="card empty">${esc(s.err)} <button class="btn g" data-retry="${esc(key)}">إعادة المحاولة</button></div>`; return ''; };
const sar = v => (Math.round((+v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SET = { open: '', q: '' };

V.settle = () => {
  svc('financeAll');
  const box = svcBox('financeAll'); if (box) return head('تسويات مقدمي الخدمة', 'من جدول «قيود نبضي المتكامل» مباشرة.') + box;
  const d = X.financeAll.data, t = d.totals || {};
  const list = (d.providers || []).filter(p => !SET.q || normName(p.prov).includes(normName(SET.q))).sort((a, b) => b.unpaid - a.unpaid);
  const st = SET.open ? X['fin:' + SET.open] : null;
  return head('تسويات مقدمي الخدمة', 'ملخص الحجوزات والعمولات والمستحقات لكل مقدم خدمة من جدول «قيود نبضي المتكامل». التسجيل والسداد يتمّان من الجدول وبرنامج سندات الصرف.') + `
  <div class="grid k4">
   <div class="card kpi hero"><div class="l">مستحق للمقدمين لم يُسدَّد</div><div class="v">${sar(t.unpaid)}</div><div class="d">ريال سعودي</div></div>
   <div class="card kpi"><div class="l">إجمالي المبيعات</div><div class="v">${sar(t.sales)}</div><div class="d">${bkN(t.count)}</div></div>
   <div class="card kpi"><div class="l">عمولة نبضي</div><div class="v">${sar(t.commission)}</div><div class="d">شاملة الضريبة</div></div>
   <div class="card kpi"><div class="l">عدد مقدمي الخدمة</div><div class="v">${fmt((d.providers || []).length)}</div><div class="d">لديهم حجوزات</div></div>
  </div>
  <div class="card scroll" style="margin-top:16px"><h3>المستحقات حسب مقدم الخدمة <input id="setQ" value="${esc(SET.q)}" placeholder="بحث باسم المقدم" style="border:1px solid var(--line);border-radius:9px;padding:6px 10px;min-height:36px;font-size:14px;width:min(220px,100%)"></h3>
   <table class="stack"><thead><tr><th>مقدم الخدمة</th><th>الحجوزات</th><th>المبيعات</th><th>العمولة</th><th>غير المسدَّد</th><th>آخر حجز</th><th></th></tr></thead><tbody>
   ${list.map(p => `<tr><td data-l="مقدم الخدمة"><b>${esc(p.prov)}</b></td><td data-l="الحجوزات" class="num">${fmt(p.count)}</td><td data-l="المبيعات" class="num">${sar(p.sales)}</td><td data-l="العمولة" class="num">${sar(p.commission)}</td><td data-l="غير المسدَّد" class="num"><b>${sar(p.unpaid)}</b></td><td data-l="آخر حجز" class="num">${esc(p.last || '—')}</td><td><button class="btn g" data-stmt="${esc(p.prov)}" style="min-height:34px">الكشف</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">لا توجد نتائج.</td></tr>'}
   </tbody></table></div>
  <div id="stmt">${SET.open ? (st && st.data ? stmtHtml(SET.open, st.data) : svcBox('fin:' + SET.open)) : ''}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><a class="btn g" target="_blank" rel="noopener" href="https://docs.google.com/spreadsheets/d/18vVSscT63hzKSEkQAjrc8Vq7ZN-1XkijRJnDiPjwdRI/edit">فتح جدول القيود</a><a class="btn g" target="_blank" rel="noopener" href="${esc(linkOf(APPS.find(a => a[0] === 'vouchers')))}">برنامج سندات الصرف</a></div>`;
};
function stmtHtml(n, f) {
  if (!f.found) return `<div class="card empty" style="margin-top:16px">لا توجد حركة لـ${esc(n)}.</div>`;
  const all = f.all || [], un = all.filter(x => !x.paid);
  return `<div class="card scroll" style="margin-top:16px"><h3>كشف حساب: ${esc(f.prov || n)} <button class="btn g" data-stmt="" style="min-height:34px">إغلاق</button></h3>
  <p style="margin-top:0;color:var(--mute)">من ${esc(f.first || '—')} إلى ${esc(f.last || '—')} — ${bkN(f.count)} — المبيعات ${sar(f.sales)} — العمولة ${sar(f.commission)} — <b style="color:var(--ink)">غير المسدَّد ${sar(f.unpaid)} ر.س</b></p>
  <table class="stack"><thead><tr><th>رقم الحجز</th><th>التاريخ</th><th>الخدمة</th><th>المحصَّل</th><th>العمولة</th><th>صافي المقدم</th><th>الحالة</th></tr></thead><tbody>
  ${all.map(x => `<tr><td data-l="رقم الحجز">${esc(x.no)}</td><td data-l="التاريخ" class="num">${esc(x.date)}</td><td data-l="الخدمة">${esc(x.service || '—')}</td><td data-l="المحصَّل" class="num">${sar(x.total)}</td><td data-l="العمولة" class="num">${sar(x.comm)}</td><td data-l="صافي المقدم" class="num"><b>${sar(x.due)}</b></td><td data-l="الحالة"><span class="tag ${x.paid ? 'ok' : 'warn'}">${x.paid ? 'مسدَّد' : 'غير مسدَّد'}</span></td></tr>`).join('')}
  </tbody></table>
  ${(f.vouchers || []).length ? `<h3 style="margin-top:16px">سندات الصرف</h3><table><thead><tr><th>رقم السند</th><th>التاريخ</th><th>الصافي</th><th>الحالة</th></tr></thead><tbody>${f.vouchers.map(v => `<tr><td>${esc(v.no)}</td><td class="num">${esc(v.date)}</td><td class="num">${sar(v.net)}</td><td>${esc(v.status || '—')}</td></tr>`).join('')}</tbody></table>` : ''}
  ${un.length ? `<p style="color:var(--mute);font-size:13px;margin-bottom:0">${un.length} حجوزات غير مسدَّدة بصافي ${sar(un.reduce((a, x) => a + x.due, 0))} ر.س.</p>` : ''}</div>`;
}

V.meetings = () => {
  svc('meetingsAll');
  const box = svcBox('meetingsAll'); if (box) return head('الاجتماعات', 'من برنامج اجتماعات نبضي.') + box;
  const d = X.meetingsAll.data, today = cairoDate();
  const mine = m => byScope(m.staff);
  const up = (d.meetings || []).filter(m => m.date >= today && mine(m)).sort((a, b) => (a.date + a.timeEg).localeCompare(b.date + b.timeEg));
  const past = (d.briefs || []).filter(b => mine(b)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 25);
  return head('الاجتماعات', 'الاجتماعات القادمة وملخصات الاجتماعات السابقة من برنامج اجتماعات نبضي.') + `
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
   <div class="card kpi hero"><div class="l">اجتماعات اليوم</div><div class="v">${up.filter(m => m.date === today).length}</div></div>
   <div class="card kpi"><div class="l">الاجتماعات القادمة</div><div class="v">${up.length}</div></div>
   <div class="card kpi"><div class="l">ملخصات مسجّلة</div><div class="v">${(d.briefs || []).filter(mine).length}</div></div>
  </div>
  <div class="card scroll" style="margin-top:16px"><h3>الاجتماعات القادمة</h3>${up.length ? `<table class="stack"><thead><tr><th>التاريخ</th><th>الوقت (مصر / الرياض)</th><th>الجهة</th><th>المدينة</th><th>الموظفة</th><th>الحالة</th><th></th></tr></thead><tbody>${up.map(m => `<tr><td data-l="التاريخ" class="num">${esc(m.date)}</td><td data-l="الوقت" class="num">${esc(m.timeEg || '—')} / ${esc(m.timeSa || '—')}</td><td data-l="الجهة"><b>${esc(m.org)}</b><br><small style="color:var(--mute)">${esc(m.contact || '')}</small></td><td data-l="المدينة">${esc(m.city || '—')}</td><td data-l="الموظفة">${esc(m.staff || '—')}</td><td data-l="الحالة"><span class="tag">${esc(m.status || '—')}</span></td><td>${/^https:\/\//.test(m.link || '') ? `<a class="btn g" style="min-height:34px" target="_blank" rel="noopener" href="${esc(m.link)}">الرابط</a>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد اجتماعات قادمة.</div>'}</div>
  <div class="card" style="margin-top:16px"><h3>ملخصات الاجتماعات الأخيرة</h3>${past.length ? `<ul class="feed">${past.map(b => `<li><div><b>${esc(b.client || b.title || '—')}</b> — ${esc(b.staff || '')} <small>${esc(b.date || '')} ${esc(b.timeEg || '')}</small><div style="font-size:13.5px;margin-top:4px;white-space:pre-wrap">${esc(b.brief || '')}</div>${b.next ? `<div style="font-size:13px;margin-top:4px"><b>الخطوة التالية:</b> ${esc(b.next)}</div>` : ''}</div></li>`).join('')}</ul>` : '<div class="empty">لا توجد ملخصات.</div>'}</div>`;
};

function ctrSection() {
  const box = svcBox('contractsAll'); if (box) return `<div style="margin-top:16px">${box}</div>`;
  const cs = (X.contractsAll.data.contracts || []).filter(c => byScope(c.staff));
  const groups = {}; cs.forEach(c => { const k = c.status || 'غير محدد'; (groups[k] = groups[k] || []).push(c); });
  const pend = cs.filter(c => !/معتمد|اعتماد|مكتمل/.test(c.status || '') || /بانتظار|انتظار|مراجعة/.test(c.status || '')).sort((a, b) => String(b.created).localeCompare(String(a.created))).slice(0, 30);
  return `<div class="card scroll" style="margin-top:16px"><h3>نظام عقود الانضمام <span class="tag">${cs.length} عقدًا</span></h3>
  <div class="chips" style="margin-bottom:12px">${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<span class="tag">${esc(k)}: ${v.length}</span>`).join('')}</div>
  ${pend.length ? `<table class="stack"><thead><tr><th>رقم العقد</th><th>المنشأة</th><th>الموظف</th><th>تاريخ الإنشاء</th><th>الحالة</th></tr></thead><tbody>${pend.map(c => `<tr><td data-l="رقم العقد">${esc(c.no)}</td><td data-l="المنشأة"><b>${esc(c.trade || c.name)}</b></td><td data-l="الموظف">${esc(c.staff || '—')}</td><td data-l="تاريخ الإنشاء" class="num">${esc(String(c.created).slice(0, 10))}</td><td data-l="الحالة"><span class="tag warn">${esc(c.status || '—')}</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد عقود معلّقة.</div>'}</div>`;
}
// ---------------- الطلبات والموافقات ----------------
const REQ_TYPES = ['إجازة سنوية', 'إجازة مرضية', 'إجازة طارئة', 'إذن تأخير أو خروج', 'عمل من المنزل', 'سلفة', 'خطاب تعريف بالراتب', 'شهادة خبرة', 'طلب شراء', 'أخرى'];
const RQ = { mine: null, all: null, err: '' };
const myAcc = () => ME.mgr ? 'manager' : accId(ME.emp);
async function loadMyReq() { try { const s = await getDocs(query(col('adm_requests'), where('acc', '==', myAcc()))); RQ.mine = []; s.forEach(d => RQ.mine.push(d.data())); RQ.mine.sort((a, b) => b.createdAt - a.createdAt); } catch (e) { RQ.mine = []; RQ.err = 'تعذّر تحميل الطلبات: ' + (e?.code || ''); } render(); }
async function loadAllReq() { try { const s = await getDocs(col('adm_requests')); RQ.all = []; s.forEach(d => RQ.all.push(d.data())); RQ.all.sort((a, b) => b.createdAt - a.createdAt); } catch (e) { RQ.all = []; RQ.err = 'تعذّر تحميل الطلبات: ' + (e?.code || ''); } render(); }
const rqTag = s => s === 'approved' ? '<span class="tag ok">مقبول</span>' : s === 'rejected' ? '<span class="tag bad">مرفوض</span>' : '<span class="tag warn">قيد المراجعة</span>';
const inp = 'border:1px solid var(--line);border-radius:9px;padding:9px 12px;min-height:44px;font-size:16px;width:100%;background:#fff';
V.myreq = () => {
  if (!RQ.mine) { loadMyReq(); return head('طلباتي', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  return head('طلباتي', 'قدّم طلبك وتابع حالته. يصل الطلب إلى المسؤول المختص للمراجعة والاعتماد.') + `
  <div class="grid two"><div class="card"><h3>طلب جديد</h3><form id="rqF" style="display:grid;gap:10px">
   <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">نوع الطلب<select id="rqT" style="${inp}">${REQ_TYPES.map(t => `<option>${t}</option>`).join('')}</select></label>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">من تاريخ<input type="date" id="rqFrom" style="${inp}"></label><label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">إلى تاريخ<input type="date" id="rqTo" style="${inp}"></label></div>
   <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">المبلغ (للسلفة أو الشراء)<input type="number" id="rqAmt" min="0" step="1" inputmode="numeric" style="${inp}"></label>
   <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">التفاصيل<textarea id="rqD" rows="3" required style="${inp}"></textarea></label>
   <button class="btn" type="submit" style="justify-content:center;min-height:44px">إرسال الطلب</button></form></div>
  <div class="card scroll"><h3>طلباتي السابقة</h3>${RQ.mine.length ? `<table class="stack"><thead><tr><th>الطلب</th><th>التاريخ</th><th>الحالة</th><th>ملاحظة المراجع</th></tr></thead><tbody>${RQ.mine.map(r => `<tr><td data-l="الطلب"><b>${esc(r.type)}</b><br><small style="color:var(--mute)">${esc(r.details)}</small></td><td data-l="التاريخ" class="num">${new Date(r.createdAt).toLocaleDateString('en-CA', { timeZone: TZ })}</td><td data-l="الحالة">${rqTag(r.status)}</td><td data-l="ملاحظة المراجع">${esc(r.note || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد طلبات.</div>'}</div></div>`;
};
V.approvals = () => {
  if (!RQ.all) { loadAllReq(); return head('مركز الموافقات', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const can = lv('approvals') >= 3, list = RQ.all.filter(r => byScope(r.name) && coOk(r.co || 'nabdi')), pend = list.filter(r => r.status === 'pending'), done = list.filter(r => r.status !== 'pending').slice(0, 40);
  if (!X.contractsAll && lv('contracts') > 0) svc('contractsAll');
  const ctr = X.contractsAll && X.contractsAll.data ? (X.contractsAll.data.contracts || []).filter(c => /بانتظار|انتظار|مراجعة/.test(c.status || '')) : [];
  return head('مركز الموافقات', 'طلبات الموظفين من إجازات وسلف وأذونات وغيرها، مع العقود التي تنتظر الاعتماد.') + `${RQ.err ? `<div class="note">${esc(RQ.err)}</div>` : ''}
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="card kpi hero"><div class="l">طلبات تنتظر القرار</div><div class="v">${pend.length}</div></div><div class="card kpi"><div class="l">عقود تنتظر الاعتماد</div><div class="v">${ctr.length}</div></div></div>
  <div class="card scroll" style="margin-top:16px"><h3>طلبات تنتظر القرار</h3>${pend.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الطلب</th><th>الفترة / المبلغ</th><th>تاريخ الطلب</th><th>القرار</th></tr></thead><tbody>${pend.map(r => `<tr><td data-l="الموظف"><b>${esc(r.name)}</b><br><small style="color:var(--mute)">${esc(r.dept || '')}</small></td><td data-l="الطلب"><b>${esc(r.type)}</b><br><small>${esc(r.details)}</small></td><td data-l="الفترة / المبلغ" class="num">${r.from ? esc(r.from) + (r.to ? ' ← ' + esc(r.to) : '') : ''}${r.amount ? '<br>' + fmt(r.amount) : ''}</td><td data-l="تاريخ الطلب" class="num">${new Date(r.createdAt).toLocaleDateString('en-CA', { timeZone: TZ })}</td><td data-l="القرار">${can ? `<div style="display:grid;gap:6px;min-width:180px"><input data-note="${esc(r.id)}" placeholder="ملاحظة (اختياري)" style="border:1px solid var(--line);border-radius:8px;padding:6px 8px;font-size:14px"><div style="display:flex;gap:6px"><button class="btn" data-dec="${esc(r.id)}:approved" style="min-height:34px;background:var(--ok)">اعتماد</button><button class="btn g" data-dec="${esc(r.id)}:rejected" style="min-height:34px;color:var(--bad)">رفض</button></div></div>` : '<span class="tag">للعرض فقط</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد طلبات معلّقة.</div>'}</div>
  ${ctr.length ? `<div class="card scroll" style="margin-top:16px"><h3>عقود تنتظر الاعتماد <a class="btn g" style="min-height:34px" target="_blank" rel="noopener" href="${esc(linkOf(APPS.find(a => a[0] === 'contracts')))}">فتح نظام العقود</a></h3><table class="stack"><thead><tr><th>رقم العقد</th><th>المنشأة</th><th>الموظف</th><th>التاريخ</th></tr></thead><tbody>${ctr.map(c => `<tr><td data-l="رقم العقد">${esc(c.no)}</td><td data-l="المنشأة"><b>${esc(c.trade || c.name)}</b></td><td data-l="الموظف">${esc(c.staff || '—')}</td><td data-l="التاريخ" class="num">${esc(String(c.created).slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="card scroll" style="margin-top:16px"><h3>آخر القرارات</h3>${done.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الطلب</th><th>القرار</th><th>بواسطة</th></tr></thead><tbody>${done.map(r => `<tr><td data-l="الموظف">${esc(r.name)}</td><td data-l="الطلب">${esc(r.type)}</td><td data-l="القرار">${rqTag(r.status)}${r.note ? '<br><small>' + esc(r.note) + '</small>' : ''}</td><td data-l="بواسطة">${esc(r.decidedBy || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد قرارات بعد.</div>'}</div>`;
};
async function submitReq() {
  const type = $('rqT').value, details = $('rqD').value.trim(); if (!details) { alertMsg('يرجى كتابة تفاصيل الطلب'); return; }
  const me = S.employees.find(e => e.id === ME.emp?.id) || loginEmps.find(e => e.id === ME.emp?.id) || {};
  const id = 'rq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const rec = { id, acc: myAcc(), co: (HR.map && HR.map[myAcc()] && HR.map[myAcc()].co) || 'nabdi', empId: ME.emp?.id || 'manager', name: ME.name, dept: me.department || '', type, details, from: $('rqFrom').value || '', to: $('rqTo').value || '', amount: +$('rqAmt').value || 0, status: 'pending', createdAt: Date.now() };
  try { await setDoc(doc(col('adm_requests'), id), rec); RQ.mine = [rec, ...(RQ.mine || [])]; if (RQ.all) RQ.all = [rec, ...RQ.all]; audit(`طلب جديد من ${ME.name}: ${type}`); alertMsg('أُرسل الطلب', true); render(); }
  catch (e) { alertMsg('تعذّر إرسال الطلب: ' + (e?.code || '')); }
}
async function decide(id, status) {
  const r = (RQ.all || []).find(x => x.id === id); if (!r) return;
  const note = (document.querySelector(`[data-note="${CSS.escape(id)}"]`) || {}).value || '';
  const up = { ...r, status, note: note.trim(), decidedBy: ME.name, decidedAt: Date.now() };
  try { await setDoc(doc(col('adm_requests'), id), up); Object.assign(r, up); audit(`${status === 'approved' ? 'اعتماد' : 'رفض'} طلب ${r.type} لـ${r.name}`); let extra = '';
    if (r.docId) { try { if (!DC.list) await loadDocs(); const d = (DC.list || []).find(x => x.id === r.docId); if (d) { const u2 = { ...d, payStatus: status }; await setDoc(doc(col('adm_docs'), d.id), u2); Object.assign(d, u2);
      if (status === 'approved' && d.payroll) { if (!HR.map && (ME.mgr || ME.acc?.sal)) await loadHr(); const a = await applyPayDoc(d).catch(e => ({ ok: false, msg: 'تعذّر التطبيق: ' + (e?.code || e.message) })); extra = a.ok ? ' — وطُبّق على رواتب ' + a.m + ' (' + a.n + ' موظفًا)' : ' — وينتظر التطبيق من قسم الرواتب (' + a.msg + ')'; } } } catch (e) { extra = ' — تعذّر ربطه بالمستند'; } }
    alertMsg((status === 'approved' ? 'اعتُمد الطلب' : 'رُفض الطلب') + extra, true); render(); }
  catch (e) { alertMsg('تعذّر حفظ القرار: ' + (e?.code || '')); }
}

// ---------------- ملفات الموظفين والرواتب ----------------
const HR = { map: null, pay: {}, att: {}, month: cairoDate().slice(0, 7), sel: '', err: '', add: false };
const STF = { list: null };
async function loadHr() {
  try { const [s, t] = await Promise.all([getDocs(col('adm_hr')), getDocs(col('adm_staff'))]); HR.map = {}; s.forEach(d => { HR.map[d.id] = d.data(); }); STF.list = []; t.forEach(d => STF.list.push(d.data())); }
  catch (e) { HR.map = HR.map || {}; STF.list = STF.list || []; HR.err = 'تعذّر تحميل ملفات الموظفين: ' + (e?.code || ''); }
  render();
}
const daysLeft = d => d ? Math.round((new Date(d + 'T00:00:00') - new Date(cairoDate() + 'T00:00:00')) / 864e5) : null;
const DOC_TYPES = ['الهوية / الإقامة', 'جواز السفر', 'عقد العمل', 'التأمين الطبي', 'التأمينات الاجتماعية'];
function people() {
  const a = S.employees.map(e => ({ key: accId(e), name: e.name, dep: e.department || 'غير محدد', co: (HR.map && HR.map[accId(e)] && HR.map[accId(e)].co) || 'nabdi', crm: true, e }));
  const b = (STF.list || []).filter(x => x.active !== false).map(x => ({ key: 'x_' + x.id, name: x.name, dep: x.dep || 'غير محدد', co: x.co, crm: false, x }));
  return [...a, ...b].filter(p => coOk(p.co) && (!scopeDeps().length || scopeDeps().includes(p.dep)));
}
const coSel = (id, v) => `<select id="${id}" style="${inp}">${COMPANIES.filter(c => allowedCos().includes(c[0])).map(c => `<option value="${esc(c[0])}" ${v === c[0] ? 'selected' : ''}>${esc(c[1])}</option>`).join('')}</select>`;
V.hr = () => {
  if (!S.loaded) return head('ملفات الموظفين', '') + loadingCard();
  if (!HR.map) { loadHr(); return head('ملفات الموظفين', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const em = people(), edit = lv('hr') >= 2, sel = em.find(p => p.key === HR.sel), R0 = sel ? (HR.map[sel.key] || {}) : null;
  const alerts = []; em.forEach(p => { const r = HR.map[p.key] || {}; (r.docs || []).forEach(d => { const n = daysLeft(d.expiry); if (n !== null && n <= 60) alerts.push([p.name, d.type, d.expiry, n]); }); });
  return head('ملفات الموظفين', 'موظفو جميع الشركات: موظفو نبضي من الـCRM، وموظفو بقية الشركات يُضافون هنا. هذه البيانات لا تظهر إلا للمدير العام ومن منحه صلاحية رؤية الرواتب.') + `${HR.err ? `<div class="note">${esc(HR.err)}</div>` : ''}
  ${alerts.length ? `<div class="card" style="margin-bottom:16px"><h3>وثائق تنتهي خلال 60 يومًا <span class="tag bad">${alerts.length}</span></h3><ul class="feed">${alerts.sort((x, y) => x[3] - y[3]).map(x => `<li><div><b>${esc(x[0])}</b> — ${esc(x[1])}<small>${x[3] < 0 ? 'منتهية منذ ' + (-x[3]) + ' يومًا' : 'تنتهي خلال ' + x[3] + ' يومًا'} (${esc(x[2])})</small></div></li>`).join('')}</ul></div>` : ''}
  <div class="grid two"><div class="card scroll"><h3>الموظفون (${em.length}) ${edit ? '<button class="btn g" id="stAddBtn" style="min-height:34px">+ موظف من خارج الـCRM</button>' : ''}</h3><table class="stack"><thead><tr><th>الموظف</th><th>الشركة</th><th>الدولة</th><th>الراتب الأساسي</th><th></th></tr></thead><tbody>
  ${em.map(p => { const r = HR.map[p.key] || {}; return `<tr><td data-l="الموظف"><b>${esc(p.name)}</b><br><small style="color:var(--mute)">${esc(p.dep)}${p.crm ? '' : ' — من خارج الـCRM'}</small></td><td data-l="الشركة">${esc(coName(p.co))}</td><td data-l="الدولة">${r.country === 'SA' ? 'السعودية' : r.country === 'EG' ? 'مصر' : '—'}</td><td data-l="الراتب الأساسي" class="num">${r.salary ? fmt(r.salary) + ' ' + (r.cur === 'SAR' ? 'ر.س' : 'ج.م') : '—'}</td><td><button class="btn g" data-hsel="${esc(p.key)}" style="min-height:34px">${edit ? 'تعديل' : 'عرض'}</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">لا يوجد موظفون في هذه الشركة بعد.</td></tr>'}
  </tbody></table></div>
  <div class="card" id="hEdit">${HR.add && edit ? `<h3>موظف جديد من خارج الـCRM</h3><form id="stF" style="display:grid;gap:10px"><input id="stN" required placeholder="الاسم الكامل" style="${inp}">${coSel('stC', CO.cur !== 'all' ? CO.cur : '')}<input id="stD" placeholder="القسم" list="depList" style="${inp}"><datalist id="depList">${[...new Set(COMPANIES.flatMap(c => c[2] || []))].map(d => `<option>${esc(d)}</option>`).join('')}</datalist><button class="btn" style="justify-content:center;min-height:44px">إضافة</button><button class="btn g" type="button" id="stX">إلغاء</button></form>` : sel ? `<h3>${esc(sel.name)}</h3><form id="hF" style="display:grid;gap:10px">
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">الشركة${coSel('hCo', sel.co)}</label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">الدولة<select id="hC" style="${inp}"><option value="EG" ${R0.country !== 'SA' ? 'selected' : ''}>مصر</option><option value="SA" ${R0.country === 'SA' ? 'selected' : ''}>السعودية</option></select></label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">العملة<select id="hCur" style="${inp}"><option value="EGP" ${R0.cur !== 'SAR' ? 'selected' : ''}>جنيه مصري</option><option value="SAR" ${R0.cur === 'SAR' ? 'selected' : ''}>ريال سعودي</option></select></label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">الراتب الأساسي<input id="hS" type="number" min="0" value="${esc(R0.salary || '')}" style="${inp}"></label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">البدلات الشهرية<input id="hA" type="number" min="0" value="${esc(R0.allow || '')}" style="${inp}"></label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">تاريخ التعيين<input id="hJ" type="date" value="${esc(R0.joinDate || '')}" style="${inp}"></label>
    <label style="display:grid;gap:4px;font-size:13px;color:var(--mute)">رصيد الإجازات (يوم)<input id="hL" type="number" min="0" value="${esc(R0.leave ?? '')}" style="${inp}"></label>
   </div>
   <fieldset class="cbx" style="display:grid;gap:8px"><legend>تواريخ انتهاء الوثائق</legend>${DOC_TYPES.map((t, i) => { const d = (R0.docs || []).find(x => x.type === t) || {}; return `<label style="display:grid;grid-template-columns:1fr 170px;gap:8px;align-items:center">${t}<input type="date" data-hdoc="${i}" value="${esc(d.expiry || '')}" style="${inp}"></label>`; }).join('')}</fieldset>
   ${edit ? '<button class="btn" type="submit" style="justify-content:center;min-height:44px">حفظ</button>' : ''}${edit && !sel.crm ? '<button class="btn g" type="button" id="stDel" style="color:var(--bad)">إيقاف ملف الموظف</button>' : ''}</form>` : '<h3>بيانات الموظف</h3><div class="empty">اختر موظفًا لعرض بياناته.</div>'}</div></div>`;
};
async function saveHr() {
  const p = people().find(x => x.key === HR.sel) || (STF.list || []).map(x => ({ key: 'x_' + x.id, name: x.name, crm: false, x })).find(x => x.key === HR.sel); if (!p) return;
  const docs = DOC_TYPES.map((t, i) => ({ type: t, expiry: (document.querySelector(`[data-hdoc="${i}"]`) || {}).value || '' })).filter(d => d.expiry);
  const co = $('hCo') ? $('hCo').value : (p.co || 'nabdi');
  const rec = { acc: p.key, empId: p.crm ? p.e.id : p.x.id, name: p.name, co, country: $('hC').value, cur: $('hCur').value, salary: +$('hS').value || 0, allow: +$('hA').value || 0, joinDate: $('hJ').value || '', leave: $('hL').value === '' ? null : +$('hL').value, docs, updatedAt: Date.now(), updatedBy: ME.name };
  try {
    await setDoc(doc(col('adm_hr'), rec.acc), rec); HR.map[rec.acc] = rec;
    if (!p.crm && p.x.co !== co) { const nx = { ...p.x, co }; await setDoc(doc(col('adm_staff'), p.x.id), nx); Object.assign(p.x, nx); }
    audit(`تحديث ملف الموظف ${p.name}`); alertMsg('حُفظت البيانات', true); render();
  } catch (err) { alertMsg('تعذّر الحفظ: ' + (err?.code || '')); }
}
async function addStaff() {
  const name = $('stN').value.trim(); if (!name) return;
  const id = 's' + Date.now().toString(36), rec = { id, name, co: $('stC').value, dep: $('stD').value.trim(), active: true, createdAt: Date.now(), createdBy: ME.name };
  try { await setDoc(doc(col('adm_staff'), id), rec); STF.list = [...(STF.list || []), rec]; HR.add = false; HR.sel = 'x_' + id; audit(`إضافة الموظف ${name} (${coName(rec.co)})`); alertMsg('أُضيف الموظف، أكمل بياناته', true); render(); }
  catch (e) { alertMsg('تعذّر الإضافة: ' + (e?.code || '')); }
}
async function stopStaff() {
  const p = (STF.list || []).find(x => 'x_' + x.id === HR.sel); if (!p) return;
  try { const nx = { ...p, active: false, stoppedAt: Date.now() }; await setDoc(doc(col('adm_staff'), p.id), nx); Object.assign(p, nx); HR.sel = ''; audit(`إيقاف ملف الموظف ${p.name}`); alertMsg('أُوقف ملف الموظف', true); render(); }
  catch (e) { alertMsg('تعذّر التنفيذ: ' + (e?.code || '')); }
}
async function loadMonth(m) {
  HR.att[m] = { loading: true };
  try {
    const [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate();
    const [a, p] = await Promise.all([getDocs(query(col('attendance'), where('date', '>=', m + '-01'), where('date', '<=', m + '-' + String(last).padStart(2, '0')))), getDoc(doc(col('adm_payroll'), m))]);
    const rows = []; a.forEach(d => rows.push(d.data())); HR.att[m] = { rows }; HR.pay[m] = p.exists() ? p.data() : { month: m, items: {}, status: 'draft' };
  } catch (e) { HR.att[m] = { rows: [], err: e?.code || 'error' }; HR.pay[m] = HR.pay[m] || { month: m, items: {}, status: 'draft' }; }
  render();
}
function payRows(m) {
  const at = HR.att[m]?.rows || [], P0 = HR.pay[m] || { items: {} };
  return people().map(p => {
    const r = HR.map[p.key] || {}, mine = p.crm ? at.filter(x => x.employeeId === p.e.id) : [], days = mine.length;
    const hours = mine.reduce((s, x) => s + hoursOf(x), 0), ot = mine.reduce((s, x) => s + Math.max(0, hoursOf(x) - 6), 0);
    const it = (P0.items || {})[p.key] || {}, base = r.salary || 0, allow = r.allow || 0;
    const otPay = P0.otOn && base ? base / 26 / 6 * ot * (P0.otRate || 1) : 0;
    const net = base + allow + otPay + (+it.bonus || 0) - (+it.ded || 0) - (+it.adv || 0);
    return { p, r, days, hours, ot, otPay, it, base, allow, net };
  });
}
// ---------------- الرواتب: إدخال في الجدول أو استيراد Excel ----------------
const PY = { q: '', imp: null, dirty: false, chg: new Set() };
const nm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ');
const pnum = v => { const n = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g, '.').replace(/[,،\s]/g, '')); return isFinite(n) ? n : 0; };
const curTxt = c => c === 'SAR' ? 'ر.س' : 'ج.م';
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const PHEAD = [['name', 'الموظف', ['الموظف', 'الاسم', 'اسم الموظف', 'employee', 'name']], ['co', 'الشركة', ['الشركه', 'شركه', 'company']], ['cur', 'العملة', ['العمله', 'currency']], ['salary', 'الراتب الأساسي', ['الراتب الاساسي', 'الراتب', 'الاساسي', 'اساسي', 'basic', 'salary']], ['allow', 'البدلات', ['البدلات', 'بدلات', 'allowance', 'allowances']], ['bonus', 'الحافز', ['الحافز', 'حافز', 'مكافاه', 'مكافات', 'حوافز', 'bonus']], ['ded', 'الخصم', ['الخصم', 'خصم', 'خصومات', 'deduction', 'deductions']], ['adv', 'السلفة', ['السلفه', 'سلفه', 'سلف', 'السلف', 'advance']]];
const pcur = v => { const t = nm(v); if (!t) return ''; return /ريال|ر\.?س|sar|سعود/.test(t) ? 'SAR' : /جنيه|ج\.?م|egp|مصر/.test(t) ? 'EGP' : ''; };
function pyIsEdit() { const P0 = HR.pay[HR.month] || {}; return lv('payroll') >= 2 && P0.status !== 'approved'; }
function pySalEdit() { return pyIsEdit() && (ME.mgr || (ME.acc?.sal && lv('hr') >= 2)); }
function pySync() {
  const m = HR.month, P0 = HR.pay[m] || { items: {} }, items = { ...(P0.items || {}) }, chg = new Set();
  document.querySelectorAll('[data-pf]').forEach(i => {
    const [k, f] = i.dataset.pf.split(':'), v = i.tagName === 'SELECT' ? i.value : pnum(i.value);
    if (f === 'salary' || f === 'allow' || f === 'cur') { const r = HR.map[k], old = r ? (r[f] || (f === 'cur' ? 'EGP' : 0)) : (f === 'cur' ? 'EGP' : 0); if (old !== v) { HR.map[k] = { ...(r || {}), [f]: v }; chg.add(k); } }
    else items[k] = { ...(items[k] || {}), [f]: v };
  });
  HR.pay[m] = { ...P0, items }; return chg;
}
function payLive() {
  const tot = { EGP: 0, SAR: 0 }; let miss = 0;
  document.querySelectorAll('tr[data-pk]').forEach(tr => {
    const g = f => pnum((tr.querySelector(`[data-f="${f}"]`) || {}).value), base = g('salary'), cur = (tr.querySelector('[data-f="cur"]') || {}).value || tr.dataset.cur || 'EGP';
    const ot = base ? base / 26 / 6 * (+tr.dataset.ot || 0) * (+tr.dataset.rate || 1) : 0, net = base + g('allow') + ot + g('bonus') - g('ded') - g('adv');
    const sIn = tr.querySelector('[data-f="salary"]'); if (sIn) sIn.classList.toggle('miss', !base);
    tr.querySelector('.po').textContent = tr.dataset.crm === '1' && +tr.dataset.rate ? fmt(ot) : '—'; tr.querySelector('.pn').textContent = fmt(net) + ' ' + curTxt(cur); tr.querySelector('.pn').classList.toggle('neg', net < 0);
    if (!base) miss++; tot[cur === 'SAR' ? 'SAR' : 'EGP'] += net;
  });
  const set = (id, t) => { const e = $(id); if (e) e.textContent = t; };
  set('pyTE', fmt(tot.EGP) + ' ج.م'); set('pyTS', fmt(tot.SAR) + ' ر.س'); set('pyMiss', miss ? miss + ' موظفين بلا راتب أساسي' : ''); const e = $('pyMiss'); if (e) e.style.display = miss ? '' : 'none';
}
function pyDirty() { PY.dirty = true; const e = $('pyDirty'); if (e) e.style.display = ''; }
V.payroll = () => {
  if (!S.loaded) return head('الرواتب', '') + loadingCard();
  if (!HR.map) { loadHr(); return head('الرواتب', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const m = HR.month; if (!HR.att[m]) { loadMonth(m); return head('الرواتب', '') + '<div class="card empty"><span class="spin"></span> جارٍ حساب الشهر…</div>'; }
  if (HR.att[m].loading) return head('الرواتب', '') + '<div class="card empty"><span class="spin"></span> جارٍ حساب الشهر…</div>';
  const rows = payRows(m), P0 = HR.pay[m], edit = lv('payroll') >= 2 && P0.status !== 'approved', salEdit = pySalEdit(), canAp = lv('payroll') >= 3 && CO.cur === 'all';
  const tot = c => rows.filter(x => (x.r.cur || 'EGP') === c).reduce((s, x) => s + x.net, 0), missing = rows.filter(x => !x.base).length, rate = P0.otOn ? (P0.otRate || 1) : 0;
  const inpS = 'pin';
  const num = (k, f, v, ro, extra = '') => ro ? `<span class="num">${v ? fmt(v) : '—'}</span>` : `<input class="pin ${extra}" inputmode="decimal" autocomplete="off" data-pf="${esc(k)}:${f}" data-f="${f}" value="${v ? esc(Math.round(v * 100) / 100) : ''}" placeholder="0">`;
  return `<div class="ttl"><div><h1>الرواتب</h1><p>مسير شهري لموظفي جميع الشركات. موظفو نبضي تُحتسب ساعاتهم الإضافية من الحضور الفعلي في الـCRM (ما زاد على 6 ساعات يوميًا).</p></div>
   <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><select id="pM" title="اختر الشهر" style="${inp};width:auto;min-height:42px;font-weight:600">${lastMonths(24).reverse().map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${mLabel(x, 1)}</option>`).join('')}</select><span class="tag ${P0.status === 'approved' ? 'ok' : 'warn'}">${P0.status === 'approved' ? 'معتمد — ' + esc(P0.approvedBy || '') : 'مسودة'}</span></div></div>
  <div class="pytb"><div class="pys"><input id="pyQ" placeholder="ابحث باسم الموظف…" value="${esc(PY.q)}" autocomplete="off"></div>
   <div class="pyb"><label class="sw ${edit ? '' : 'off'}" title="عند التفعيل تُضاف قيمة الساعات الإضافية إلى الصافي"><input type="checkbox" data-pyot="1" ${P0.otOn ? 'checked' : ''} ${edit ? '' : 'disabled'}><i></i><span>احتساب الساعات الإضافية</span></label>${edit ? `<button class="btn g" id="pyTpl">${ic('card')} تنزيل نموذج Excel</button><label class="btn g" style="cursor:pointer">${ic('req')} رفع ملف Excel<input type="file" id="pyFile" accept=".xlsx,.xls,.csv" hidden></label>` : ''}<button class="btn g" id="pyExp">${ic('pay')} تصدير المسير</button></div></div>
  ${(() => { if (!DC.list && lv('docs') > 0 && !DC.loadingP) { DC.loadingP = 1; loadDocs(); } const w = (DC.list || []).filter(d => d.payroll && d.payStatus === 'approved' && !d.applied && d.payroll.month === m); const fd = P0.fromDoc ? `<div class="note" style="margin-bottom:14px;background:#ecfdf5;border-color:#a7f3d0;color:#065f46">طُبّق على هذا المسير ملف «${esc(P0.fromDoc)}» المعتمد من مركز الموافقات.</div>` : ''; const oth = (DC.list || []).filter(d => d.payroll && d.applied && d.payroll.month !== m && Date.now() - (d.appliedAt || 0) < 14 * 864e5).map(d => d.payroll.month).filter((x, i, A) => A.indexOf(x) === i); const go = oth.map(x => `<div class="note" style="margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1">طُبّق ملف رواتب معتمد على شهر ${esc(mLabel(x, 1))}</span><button class="btn" data-pgo="${x}" style="min-height:34px">عرض الشهر</button></div>`).join(''); return go + fd + (w.length && edit ? w.map(d => `<div class="note" style="margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1">ملف رواتب معتمد بانتظار التطبيق: «${esc(d.file)}»</span><button class="btn" data-papply="${esc(d.id)}" style="min-height:34px">تطبيق على المسودة</button></div>`).join('') : ''); })()}
  <div id="pyMiss" class="note" style="${missing ? '' : 'display:none;'}margin-bottom:14px">${missing ? missing + ' موظفين بلا راتب أساسي' : ''}</div>
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))"><div class="card kpi hero"><div class="l">صافي الرواتب بالجنيه</div><div class="v" id="pyTE">${fmt(tot('EGP'))} ج.م</div></div><div class="card kpi"><div class="l">صافي الرواتب بالريال</div><div class="v" id="pyTS">${fmt(tot('SAR'))} ر.س</div></div><div class="card kpi"><div class="l">عدد الموظفين</div><div class="v">${rows.length}</div><div class="d">في هذا المسير</div></div></div>
  <div class="card scroll" style="margin-top:16px;padding:0"><table class="stack pay"><thead><tr><th>الموظف</th><th>الحضور</th><th>الراتب الأساسي</th><th>البدلات</th><th>العملة</th><th>قيمة الإضافي</th><th>حافز</th><th>خصم</th><th>سلفة</th><th>الصافي</th></tr></thead><tbody>
  ${rows.map(x => { const k = x.p.key, cur = x.r.cur || 'EGP', hide = PY.q && !nm(x.p.name).includes(nm(PY.q)); return `<tr data-pk="${esc(k)}" data-n="${esc(nm(x.p.name))}" data-ot="${x.ot}" data-rate="${rate}" data-crm="${x.p.crm ? 1 : 0}" data-cur="${cur}" ${hide ? 'style="display:none"' : ''}>
   <td data-l="الموظف"><b>${esc(x.p.name)}</b><small class="sub">${esc(coName(x.p.co))} — ${esc(x.p.dep)}</small></td>
   <td data-l="الحضور" class="num">${x.p.crm ? `${x.days} يومًا<small class="sub">إضافي ${x.ot.toFixed(1)} ساعة</small>` : '—'}</td>
   <td data-l="الراتب الأساسي">${num(k, 'salary', x.base, !salEdit, x.base ? '' : 'miss')}</td>
   <td data-l="البدلات">${num(k, 'allow', x.allow, !salEdit)}</td>
   <td data-l="العملة">${salEdit ? `<select class="pin cs" data-pf="${esc(k)}:cur" data-f="cur"><option value="EGP" ${cur === 'EGP' ? 'selected' : ''}>جنيه</option><option value="SAR" ${cur === 'SAR' ? 'selected' : ''}>ريال</option></select>` : (cur === 'SAR' ? 'ريال' : 'جنيه')}</td>
   <td data-l="قيمة الإضافي" class="num po">${x.p.crm && P0.otOn ? fmt(x.otPay) : '—'}</td>
   <td data-l="حافز">${num(k, 'bonus', x.it.bonus, !edit)}</td><td data-l="خصم">${num(k, 'ded', x.it.ded, !edit)}</td><td data-l="سلفة">${num(k, 'adv', x.it.adv, !edit)}</td>
   <td data-l="الصافي" class="num pn ${x.net < 0 ? 'neg' : ''}">${fmt(x.net)} ${curTxt(cur)}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">لا يوجد موظفون.</td></tr>'}
  </tbody></table></div>
  <div class="pybar"><span id="pyDirty" class="tag warn" style="${PY.dirty ? '' : 'display:none'}">تغييرات غير محفوظة</span><span style="flex:1"></span>${edit ? '<button class="btn g" id="pSaveM">حفظ المسودة</button>' : ''}${canAp && P0.status !== 'approved' ? '<button class="btn" id="pApprove">اعتماد مسير الشهر</button>' : ''}${canAp && P0.status === 'approved' ? '<button class="btn g" id="pReopen">إعادة فتح المسير</button>' : ''}${lv('payroll') >= 3 && CO.cur !== 'all' ? '<span style="color:var(--mute);font-size:13px">اعتماد المسير يتم من «كل الشركات».</span>' : ''}</div>
  <p style="color:var(--mute);font-size:12.5px">الساعات الإضافية لا تُحتسب إلا إذا فعّلت «احتساب الساعات الإضافية»؛ وقيمة الساعة = الراتب الأساسي ÷ 26 يومًا ÷ 6 ساعات. التأمينات والضرائب لا تُحتسب هنا حتى تُعتمد نسبها لكل دولة. ${salEdit ? 'تعديل الراتب الأساسي والبدلات والعملة هنا يُحفظ في ملف الموظف.' : ''}</p>${PY.imp ? pyPreview() : ''}`;
};
async function pyTemplate() {
  try {
    pySync(); await loadJS(XLSX_URL); const m = HR.month, rows = payRows(m);
    const head = PHEAD.map(h => h[1]), aoa = [head, ...rows.map(x => [x.p.name, coName(x.p.co), x.r.cur === 'SAR' ? 'ريال' : 'جنيه', x.base || '', x.allow || '', x.it.bonus || '', x.it.ded || '', x.it.adv || ''])];
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
    const help = XLSX.utils.aoa_to_sheet([['تعليمات تعبئة مسير الرواتب'], [''], ['1. لا تغيّر أسماء الأعمدة ولا ترتيب اسم الموظف؛ فالمطابقة تتم بالاسم.'], ['2. الراتب الأساسي والبدلات: مبلغ شهري ثابت يُحفظ في ملف الموظف.'], ['3. الحافز والخصم والسلفة: مبالغ هذا الشهر فقط.'], ['4. العملة: «جنيه» أو «ريال».'], ['5. الخلية الفارغة تعني عدم التغيير، وللتصفير اكتب 0.'], ['6. بعد الرفع تظهر شاشة مراجعة قبل التطبيق، ولا يُحفظ شيء حتى تضغط «حفظ المسودة».']]);
    help['!cols'] = [{ wch: 90 }]; const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الرواتب'); XLSX.utils.book_append_sheet(wb, help, 'تعليمات');
    XLSX.writeFile(wb, `نموذج-رواتب-${m}.xlsx`); alertMsg('نُزّل النموذج', true);
  } catch (e) { alertMsg(e.message || 'تعذّر إنشاء الملف'); }
}
async function pyExport() {
  try {
    pySync(); await loadJS(XLSX_URL); const m = HR.month, rows = payRows(m);
    const aoa = [['الموظف', 'الشركة', 'القسم', 'العملة', 'أيام الحضور', 'ساعات الإضافي', 'الراتب الأساسي', 'البدلات', 'قيمة الإضافي', 'حافز', 'خصم', 'سلفة', 'الصافي'], ...rows.map(x => [x.p.name, coName(x.p.co), x.p.dep, x.r.cur === 'SAR' ? 'ريال' : 'جنيه', x.p.crm ? x.days : '', x.p.crm ? Math.round(x.ot * 10) / 10 : '', x.base, x.allow, Math.round(x.otPay), +x.it.bonus || 0, +x.it.ded || 0, +x.it.adv || 0, Math.round(x.net)])];
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 26 }, { wch: 16 }, { wch: 18 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'مسير ' + m); XLSX.writeFile(wb, `مسير-رواتب-${m}.xlsx`); audit('تصدير مسير رواتب ' + m);
  } catch (e) { alertMsg(e.message || 'تعذّر التصدير'); }
}
const PALIAS = (() => { try { return JSON.parse(localStorage.getItem('nabdiPyAlias') || '{}'); } catch (e) { return {}; } })();
function pyFind(name, list, co) {
  const n = nm(name); if (!n) return null;
  if (PALIAS[n]) { const a = list.find(p => p.key === PALIAS[n]); if (a) return a; }
  let c = list.filter(p => nm(p.name) === n);
  if (!c.length) { const T = n.split(' '); c = list.filter(p => { const t = nm(p.name).split(' '); return t.length && t[0] === T[0] && (t.length === 1 || T.length === 1 || t.slice(1).some(w => T.includes(w))); }); if (c.length > 1) { const best = c.filter(p => nm(p.name).split(' ').filter(w => T.includes(w)).length >= 2); if (best.length) c = best; } }
  if (c.length > 1 && co) { const c2 = c.filter(p => nm(coName(p.co)) === nm(co)); if (c2.length) c = c2; }
  return c.length === 1 ? c[0] : null;
}
const PHEAD2 = [['inc', ['اجمالي الحوافز', 'مجموع الحوافز', 'اجمالي الحافز', 'اجمالي حوافز']], ['cnt', ['العقد', 'العقود', 'عدد العقود', 'عدد الحوافز']], ['ideal', ['الموظف المثالي', 'مكافاه الموظف المثالي', 'مكافاه مثالي']], ['title', ['الوظيفه', 'المسمي الوظيفي', 'المسمى الوظيفي']]];
async function pyParse(f, forceSal) {
  try {
    await loadJS(XLSX_URL); const wb = XLSX.read(await f.arrayBuffer()), sn = wb.SheetNames.find(n => nm(n) !== nm('تعليمات')) || wb.SheetNames[0];
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '', raw: true }); let hi = -1, idx = {};
    const hdr = (i, j) => nm((aoa[i] || [])[j]) || (i > 0 ? nm((aoa[i - 1] || [])[j]) : '');
    for (let i = 0; i < Math.min(aoa.length, 15) && hi < 0; i++) { const t = {}, w = Math.max(...aoa.slice(0, 15).map(r => (r || []).length), 0);
      for (let j = 0; j < w; j++) { const n = hdr(i, j); if (!n) continue; PHEAD.concat(PHEAD2.map(h => [h[0], '', h[1]])).forEach(h => { if (t[h[0]] === undefined && h[2].some(a => nm(a) === n)) t[h[0]] = j; }); }
      if (t.name !== undefined) { hi = i; idx = t; } }
    if (hi < 0) return { err: 'لم أجد عمود «اسم الموظف» في الملف. تأكد أن الصف العلوي للجدول يحتوي «اسم الموظف».' };
    const list = people(), m = HR.month, salOk = forceSal || pySalEdit(), rows = [], at = c => String((aoa || [])[c] || '');
    for (const r of aoa.slice(hi + 1)) {
      if (r.some(c => nm(c) === nm('الاجماليات'))) break;
      const name = String(r[idx.name] || '').trim(); if (!name) continue;
      const g = k => idx[k] === undefined || String(r[idx[k]]).trim() === '' ? undefined : pnum(r[idx[k]]);
      let bonus; const inc = g('inc'), cnt = g('cnt'), rate = g('bonus'), ideal = g('ideal');
      if (inc !== undefined) bonus = inc; else if (cnt !== undefined && rate !== undefined) bonus = cnt * rate; else bonus = rate;
      if (ideal !== undefined) bonus = (bonus || 0) + ideal;
      const v = { bonus, ded: g('ded'), adv: g('adv') }; if (salOk) { v.salary = g('salary'); v.allow = g('allow'); v.cur = idx.cur !== undefined ? (pcur(r[idx.cur]) || undefined) : undefined; }
      const p = pyFind(name, list, idx.co !== undefined ? r[idx.co] : '');
      if (!p && !Object.values(v).some(x => x !== undefined)) continue;
      rows.push({ name, p, v, title: idx.title !== undefined ? String(r[idx.title] || '').trim() : '' });
    }
    if (!rows.length) return { err: 'لا توجد صفوف موظفين في الملف' };
    return { file: f.name, rows, noSal: !salOk && (idx.salary !== undefined || idx.allow !== undefined), noCur: salOk && idx.salary !== undefined && idx.cur === undefined, defCur: 'SAR' };
  } catch (e) { return { err: 'تعذّرت قراءة الملف: ' + (e.message || '') }; }
}
async function pyRead(f) { const r = await pyParse(f); if (r.err) return alertMsg(r.err); PY.imp = r; render(); }
// كشف رواتب مرفوع من المستندات الذكية: يُقرأ محليًا ويُربط بالموظفين دون المرور بالذكاء الاصطناعي
function payDocMonth(name) { const mm = String(name).match(/(?:شهر|month)[\s_\-]*(\d{1,2})/i) || String(name).match(/(20\d{2})[\-_](\d{1,2})/); if (!mm) return HR.month; if (mm.length === 3) return mm[1] + '-' + String(mm[2]).padStart(2, '0'); const y = HR.month.slice(0, 4), n = +mm[1]; return n >= 1 && n <= 12 ? y + '-' + String(n).padStart(2, '0') : HR.month; }
async function payDocTry(f) {
  if (!HR.map && (ME.mgr || ME.acc?.sal)) { try { await loadHr(); } catch (e) {} }
  const r = await pyParse(f, true); if (r.err || !r.rows.length) return null;
  const matched = r.rows.filter(x => x.p).length; if (!matched) return null;
  if (r.noCur) r.rows.forEach(x => { if (x.v.salary !== undefined || x.v.allow !== undefined) x.v.cur = r.defCur; });
  const rows = r.rows.map(x => JSON.parse(JSON.stringify({ name: x.name, key: x.p ? x.p.key : '', title: x.title || '', v: x.v })));
  return { file: f.name, month: payDocMonth(f.name), rows };
}
async function applyPayDoc(d) {
  const P = d.payroll; if (!P) return { ok: false, msg: 'لا توجد بيانات رواتب في المستند' };
  if (!(ME.mgr || (ME.acc?.sal && lv('payroll') >= 2))) return { ok: false, msg: 'لا تملك صلاحية تعديل الرواتب' };
  const m = P.month, snap = await getDoc(doc(col('adm_payroll'), m)), P0 = snap.exists() ? snap.data() : { items: {}, status: 'draft' };
  if (P0.status === 'approved') return { ok: false, msg: 'مسير ' + m + ' معتمد سابقًا؛ أعد فتحه من صفحة الرواتب ثم طبّق الملف' };
  const items = { ...(P0.items || {}) }; let n = 0;
  for (const r of P.rows) { if (!r.key) continue; n++; ['bonus', 'ded', 'adv'].forEach(f => { if (r.v[f] !== undefined) items[r.key] = { ...(items[r.key] || {}), [f]: r.v[f] }; });
    if (['salary', 'allow', 'cur'].some(f => r.v[f] !== undefined) && HR.map) { const h = { ...(HR.map[r.key] || {}) }; ['salary', 'allow', 'cur'].forEach(f => { if (r.v[f] !== undefined) h[f] = r.v[f]; }); const p = people().find(x => x.key === r.key); if (p) { const rec = { ...h, acc: r.key, empId: p.crm ? p.e.id : p.x.id, name: p.name, co: h.co || p.co, country: h.country || (h.cur === 'SAR' ? 'SA' : 'EG'), cur: h.cur || 'EGP', salary: +h.salary || 0, allow: +h.allow || 0, updatedAt: Date.now(), updatedBy: ME.name }; await setDoc(doc(col('adm_hr'), r.key), rec); HR.map[r.key] = rec; } } }
  const rec = { ...P0, month: m, items, status: 'draft', updatedAt: Date.now(), updatedBy: ME.name, fromDoc: d.file };
  await setDoc(doc(col('adm_payroll'), m), rec); HR.pay[m] = rec; delete PST[m];
  const up = { ...d, applied: true, appliedAt: Date.now(), appliedBy: ME.name }; await setDoc(doc(col('adm_docs'), d.id), up); Object.assign(d, up);
  audit(`تطبيق ملف رواتب ${d.file} على مسودة ${m} (${n} موظفًا)`); return { ok: true, n, m };
}
const pyOld = p => { const h = HR.map[p.key] || {}, it = ((HR.pay[HR.month] || {}).items || {})[p.key] || {}; return { salary: h.salary || 0, allow: h.allow || 0, cur: h.cur || 'EGP', bonus: it.bonus || 0, ded: it.ded || 0, adv: it.adv || 0 }; };
function pyPreview() {
  const I = PY.imp; if (I.noCur) I.rows.forEach(r => { if (r.v.salary !== undefined || r.v.allow !== undefined) r.v.cur = I.defCur; });
  const ok = I.rows.filter(r => r.p), bad = I.rows.filter(r => !r.p), used = new Set(ok.map(r => r.p.key)), free = people().filter(p => !used.has(p.key));
  const cell = (o, n, cur) => n === undefined ? '<span style="color:var(--mute)">—</span>' : (o !== n ? `<b>${cur ? n : fmt(n)}</b><small class="sub">كان ${cur ? (o || '—') : fmt(o)}</small>` : (cur ? n : fmt(n)));
  return `<div class="mdl" data-pyclose="1"><div class="card mdc" style="width:min(940px,100%);max-height:88vh;overflow:auto"><h3>مراجعة الملف قبل التطبيق</h3>
  <p style="margin:0;color:var(--mute);font-size:13.5px">الملف: ${esc(I.file)} — ${ok.length} موظفًا مطابقًا${bad.length ? ` و${bad.length} بحاجة إلى ربط يدوي` : ''}. لن يُحفظ شيء حتى تضغط «حفظ المسودة».${I.noSal ? ' <b>أعمدة الراتب والبدلات تُتجاهل لأنك لا تملك صلاحية تعديلها.</b>' : ''}</p>${I.noCur ? `<label style="display:flex;gap:8px;align-items:center;font-size:14px">الملف بلا عمود «العملة». مبالغ هذا الملف بـ <select class="pin cs" data-pydef="1" style="max-width:110px"><option value="SAR" ${I.defCur === 'SAR' ? 'selected' : ''}>الريال</option><option value="EGP" ${I.defCur === 'EGP' ? 'selected' : ''}>الجنيه</option></select></label>` : ''}
  ${bad.length ? `<div class="note" style="margin:0">اختر الموظف المقابل لكل اسم لم يُعرف؛ سيُحفظ الربط ويُستخدم تلقائيًا في الأشهر القادمة.</div>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>الموظف</th><th>الأساسي</th><th>البدلات</th><th>العملة</th><th>حافز</th><th>خصم</th><th>سلفة</th></tr></thead><tbody>
  ${I.rows.map((r, i) => { const v = r.v, o = r.p ? pyOld(r.p) : null; return `<tr><td data-l="الموظف">${r.p ? `<b>${esc(r.p.name)}</b>${nm(r.p.name) !== nm(r.name) ? `<small class="sub">في الملف: ${esc(r.name)}</small>` : ''}` : `<b>${esc(r.name)}</b><select class="pin cs" data-pymap="${i}" style="max-width:190px;margin-top:6px"><option value="">اختر الموظف…</option>${free.map(p => `<option value="${esc(p.key)}">${esc(p.name)}</option>`).join('')}</select>`}</td>
   ${['salary', 'allow'].map(f => `<td data-l="${f === 'salary' ? 'الأساسي' : 'البدلات'}" class="num">${o ? cell(o[f], v[f]) : (v[f] === undefined ? '—' : fmt(v[f]))}</td>`).join('')}
   <td data-l="العملة">${v.cur === undefined ? '<span style="color:var(--mute)">—</span>' : (o ? cell(o.cur === 'SAR' ? 'ريال' : 'جنيه', v.cur === 'SAR' ? 'ريال' : 'جنيه', 1) : (v.cur === 'SAR' ? 'ريال' : 'جنيه'))}</td>
   ${['bonus', 'ded', 'adv'].map(f => `<td data-l="${f === 'bonus' ? 'حافز' : f === 'ded' ? 'خصم' : 'سلفة'}" class="num">${o ? cell(o[f], v[f]) : (v[f] === undefined ? '—' : fmt(v[f]))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
  <div style="display:flex;gap:8px"><button class="btn" data-pyapply="1" ${ok.length ? '' : 'disabled'}>تطبيق على المسودة (${ok.length})</button><button class="btn g" data-pyclose="1">إلغاء</button></div></div></div>`;
}
function pyApply() {
  const m = HR.month, P0 = HR.pay[m] || { items: {} }, items = { ...(P0.items || {}) };
  PY.imp.rows.filter(r => r.p).forEach(r => { const k = r.p.key, v = r.v; if (nm(r.p.name) !== nm(r.name)) { PALIAS[nm(r.name)] = k; try { localStorage.setItem('nabdiPyAlias', JSON.stringify(PALIAS)); } catch (e) {} }
    ['bonus', 'ded', 'adv'].forEach(f => { if (v[f] !== undefined) items[k] = { ...(items[k] || {}), [f]: v[f] }; });
    const h = { ...(HR.map[k] || {}) }; let c = false; ['salary', 'allow', 'cur'].forEach(f => { if (v[f] !== undefined && v[f] !== (h[f] ?? (f === 'cur' ? 'EGP' : 0))) { h[f] = v[f]; c = true; } }); if (c) { HR.map[k] = h; PY.chg.add(k); } });
  HR.pay[m] = { ...P0, items }; PY.imp = null; PY.dirty = true; render(); alertMsg('طُبّق على المسودة — راجع الجدول ثم احفظ', true);
}
async function savePay(status) {
  const m = HR.month; const chg = pySync(); PY.chg.forEach(k => chg.add(k)); const P0 = HR.pay[m] || { items: {} }, items = P0.items;
  try {
    for (const k of chg) { const p = people().find(x => x.key === k), h = HR.map[k] || {}; if (!p) continue; const rec = { ...h, acc: k, empId: p.crm ? p.e.id : p.x.id, name: p.name, co: h.co || p.co, country: h.country || (h.cur === 'SAR' ? 'SA' : 'EG'), cur: h.cur || 'EGP', salary: +h.salary || 0, allow: +h.allow || 0, updatedAt: Date.now(), updatedBy: ME.name }; await setDoc(doc(col('adm_hr'), k), rec); HR.map[k] = rec; }
    const rows = payRows(m);
    const rec = { ...P0, month: m, items, status: status || P0.status || 'draft', updatedAt: Date.now(), updatedBy: ME.name, ...(status === 'approved' ? { approvedBy: ME.name, approvedAt: Date.now(), totals: { EGP: rows.filter(x => (x.r.cur || 'EGP') === 'EGP').reduce((s, x) => s + x.net, 0), SAR: rows.filter(x => x.r.cur === 'SAR').reduce((s, x) => s + x.net, 0) } } : {}) };
    const byCo = {}; rows.forEach(x => { const c = x.p.co || 'nabdi', cu = x.r.cur || 'EGP'; (byCo[c] = byCo[c] || { EGP: 0, SAR: 0, n: 0 })[cu] += x.net; byCo[c].n++; }); rec.byCo = byCo;
    HR.pay[m] = rec; if (HR.payAll) HR.payAll[m] = rec; await setDoc(doc(col('adm_payroll'), m), rec); PY.chg = new Set(); PY.dirty = false;
    audit((status === 'approved' ? `اعتماد مسير رواتب ${m}` : status === 'draft' ? `إعادة فتح مسير رواتب ${m}` : `حفظ مسودة رواتب ${m}`) + (chg.size ? ` — وتحديث رواتب ${chg.size} موظفين` : '')); alertMsg(status === 'approved' ? 'اعتُمد مسير الرواتب' : 'حُفظ', true); render();
  } catch (e) { alertMsg('تعذّر الحفظ: ' + (e?.code || '')); }
}

// ---------------- مالية الشركات ----------------
const FIN = { month: cairoDate().slice(0, 7) };
const IN_TYPES = ['فاتورة مبيعات'], OUT_TYPES = ['فاتورة مشتريات', 'إيصال مصروف', 'فاتورة ضريبية', 'كشف رواتب', 'مستخلص أعمال'];
const dirOf = d => d.dir || (IN_TYPES.includes(d.type) ? 'in' : OUT_TYPES.includes(d.type) ? 'out' : 'none');
const ymOf = v => { const t = String(v || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\s+/g, ''); let m = t.match(/^(\d{4})[-\/.](\d{1,2})/); if (m && +m[2] >= 1 && +m[2] <= 12) return m[1] + '-' + ('0' + m[2]).slice(-2); m = t.match(/^\d{1,2}[-\/.](\d{1,2})[-\/.](\d{4})/); if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + '-' + ('0' + m[1]).slice(-2); return ''; };
const docMonth = d => { let r = {}; try { r = JSON.parse(d.result || '{}'); } catch (e) {} return ymOf(r.date) || new Date(d.at).toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7); };
V.finance = () => {
  finLoad();
  if (CO.cur !== 'all' && canFin()) return finWorkspace(CO.cur);
  if (!DC.list) return head('مالية الشركات', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>';
  const m = FIN.month, cos = COMPANIES.filter(c => allowedCos().includes(c[0]) && (CO.cur === 'all' || CO.cur === c[0])), sc = CO.cur === 'all' ? 'all' : CO.cur;
  const rows = cos.map(c => [c, finMonth(c[0], m)]), t = finMonth(sc, m), s6 = finSeries(sc, m);
  const unk = DC.list.filter(d => docMonth(d) === m && !d.company_id && dirOf(d) !== 'none').length;
  return `<div class="ttl"><div><h1>مالية الشركات</h1><p>${esc(mLabel(m, 1))} — جميع المبالغ بالريال السعودي${finBusy() ? ' <span class="spin"></span>' : ''}</p></div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${monthPick()}${addBtn()}</div></div>
  ${unk ? `<div class="note">${unk} حركات هذا الشهر بلا شركة محددة، ولا تدخل في الأرقام. حدّد شركتها من أرشيف «المستندات الذكية».</div>` : ''}
  ${finHero(s6, 'صافي ربح ' + mLabel(m, 1), '')}
  <div class="card scroll" style="margin-top:16px"><h3>الشركات — ${esc(mLabel(m, 1))}</h3><table class="stack"><thead><tr><th>الشركة</th><th>الإيرادات</th><th>المصروفات</th><th>الصافي</th><th>هامش الربح</th></tr></thead><tbody>
  ${rows.map(([c, x]) => `<tr><td data-l="الشركة"><b>${esc(c[1])}</b>${x.nab ? `<small style="display:block;color:var(--mute)">منها عمولات ${bkN(x.cnt)}: ${sar(x.nab)}</small>` : ''}</td><td data-l="الإيرادات" class="num">${sar(x.inc)}</td><td data-l="المصروفات" class="num">${sar(x.out)}</td><td data-l="الصافي" class="num"><b style="color:${x.net < 0 ? 'var(--bad)' : x.net > 0 ? 'var(--ok)' : 'inherit'}">${sar(x.net)}</b></td><td data-l="هامش الربح" class="num">${x.inc ? Math.round(x.net / x.inc * 100) + '%' : '—'}</td></tr>`).join('')}
  ${rows.length > 1 ? `<tr><td><b>الإجمالي</b></td><td class="num"><b>${sar(t.inc)}</b></td><td class="num"><b>${sar(t.out)}</b></td><td class="num"><b>${sar(t.net)}</b></td><td class="num"><b>${t.inc ? Math.round(t.net / t.inc * 100) + '%' : '—'}</b></td></tr>` : ''}
  </tbody></table></div>
  <div class="grid two" style="margin-top:16px"><div class="card"><h3>آخر 6 أشهر حتى ${esc(mLabel(m, 1))}</h3>${finChart(s6)}</div><div class="card"><h3>حركات ${esc(mLabel(m, 1))}</h3>${movesList(sc, m)}</div></div>
  <p class="fxn">إيرادات نبضي = العمولة قبل الضريبة من «قيود نبضي المتكامل». المبالغ بالجنيه تُحوَّل بسعر ${FX.rate} ج.م للريال <button class="lnk" data-fxset="1">تعديل</button></p>${finForm()}`;
};
async function setDocMeta(id, patch) {
  const d = (DC.list || []).find(x => x.id === id); if (!d) return;
  try { const up = { ...d, ...patch }; await setDoc(doc(col('adm_docs'), id), up); Object.assign(d, up); audit(`تعديل بيانات المستند ${d.file}`); alertMsg('حُفظ', true); render(); } catch (e) { alertMsg('تعذّر الحفظ: ' + (e?.code || '')); }
}

// ---------------- المستندات الذكية ----------------
const DC = { list: null, cur: null, busy: '', err: '' };
async function loadDocs() { try { const s = await getDocs(col('adm_docs')); DC.list = []; s.forEach(d => DC.list.push(d.data())); DC.list.sort((a, b) => b.at - a.at); } catch (e) { DC.list = []; DC.err = 'تعذّر تحميل الأرشيف: ' + (e?.code || ''); } render(); }
const loadJS = u => new Promise((ok, no) => { if (document.querySelector(`script[src="${u}"]`)) return ok(); const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل مكتبة القراءة')); document.head.appendChild(s); });
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('تعذّر قراءة الملف')); r.readAsDataURL(f); });
async function analyzeFile(f) {
  if (f.size > 10 * 1024 * 1024) { alertMsg('الحد الأقصى لحجم الملف 10 ميجابايت'); return; }
  const nm = f.name.toLowerCase(); DC.busy = 'جارٍ قراءة «' + f.name + '»…'; DC.cur = null; DC.err = ''; render();
  try {
    const body = { action: 'analyze', fileName: f.name, wish: ($('dWish') || {}).value || '', companies: COMPANIES.map(c => ({ id: c[0], name: c[1] })) };
    if (/\.(xlsx|xls|csv)$/.test(nm)) {
      const pd = await payDocTry(f);
      if (pd) {
        const id = 'dc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), un = pd.rows.filter(x => !x.key).length, tot = pd.rows.reduce((a, x) => a + (x.v.bonus || 0) - (x.v.ded || 0) - (x.v.adv || 0), 0);
        const res = { type: 'كشف رواتب', company_id: '', party: 'مسير رواتب ' + pd.month, currency: '', date: pd.month, summary: `كشف رواتب لشهر ${pd.month}: ${pd.rows.length - un} موظفًا مطابقًا${un ? ` و${un} غير مطابقين (سيُتجاهلون)` : ''}. عند الاعتماد تُطبَّق الحوافز والخصومات والسلف على مسودة الرواتب.`, lines: pd.rows.map(x => ({ desc: x.name + (x.key ? '' : ' (غير مطابق)'), qty: 0, price: 0, amount: (x.v.bonus || 0) - (x.v.ded || 0) - (x.v.adv || 0) })), total: tot, warnings: [] };
        const rec = { id, file: f.name, at: Date.now(), by: ME.name, done: false, type: 'كشف رواتب', dir: 'none', company_id: '', party: res.party, total: tot, currency: '', summary: res.summary, result: JSON.stringify(res), payroll: pd };
        try { await setDoc(doc(col('adm_docs'), id), rec); } catch (e) { DC.err = 'قُرئ الملف لكن تعذّر حفظه في الأرشيف'; }
        DC.list = [rec, ...(DC.list || [])]; DC.cur = rec; audit('قراءة كشف رواتب: ' + f.name); DC.busy = ''; render(); return;
      }
      await loadJS('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      const wb = XLSX.read(await f.arrayBuffer()); let t = '';
      for (const sn of wb.SheetNames.slice(0, 5)) t += '\n### ورقة: ' + sn + '\n' + XLSX.utils.sheet_to_csv(wb.Sheets[sn]).split('\n').slice(0, 400).join('\n');
      body.text = t.slice(0, 60000);
    } else if (/\.(pdf|png|jpe?g|webp)$/.test(nm)) { body.data = await b64(f); body.mimeType = f.type || (nm.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'); }
    else throw new Error('نوع الملف غير مدعوم. المدعوم: PDF والصور وExcel وCSV');
    DC.busy = 'جارٍ الفهم والتحليل والحساب…'; render();
    body.idToken = await auth.currentUser.getIdToken();
    const r = await Promise.race([fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(x => x.json()), new Promise((_, rej) => setTimeout(() => rej(new Error('تأخر الرد، حاول مرة أخرى')), 120000))]);
    if (!r.ok) throw new Error(r.error || 'تعذّر التحليل');
    const res = r.result || {}; checkMath(res);
    const id = 'dc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const rec = { id, file: f.name, at: Date.now(), by: ME.name, done: false, type: res.type || '', company_id: res.company_id || '', party: res.party || '', total: +res.total || +res.net_due || 0, currency: res.currency || '', summary: res.summary || '', result: JSON.stringify(res) };
    try { await setDoc(doc(col('adm_docs'), id), rec); } catch (e) { DC.err = 'حُلّل المستند لكن تعذّر حفظه في الأرشيف'; }
    DC.list = [rec, ...(DC.list || [])]; DC.cur = rec; audit(`تحليل مستند: ${rec.type} — ${f.name}`);
  } catch (e) { DC.err = 'تعذّر تحليل الملف: ' + (e.message || 'خطأ غير معروف') + '. يمكنك المحاولة مرة أخرى.'; alertMsg(e.message || 'تعذّر التحليل'); }
  DC.busy = ''; render();
}
function checkMath(r) {
  r.warnings = Array.isArray(r.warnings) ? r.warnings.filter(Boolean) : []; const n = x => +x || 0;
  if (n(r.subtotal) && n(r.total) && r.type !== 'مستخلص أعمال') { const d = n(r.subtotal) + n(r.vat) - n(r.deductions) - n(r.total); if (Math.abs(d) > 1) r.warnings.push('مراجعة المنظومة: الإجمالي لا يساوي الصافي مع الضريبة (فرق ' + fmt(d) + ')'); }
  if (n(r.subtotal) && n(r.vat_rate) && n(r.vat)) { const v = n(r.subtotal) * n(r.vat_rate) / (n(r.vat_rate) > 1 ? 100 : 1); if (Math.abs(v - n(r.vat)) > 1) r.warnings.push('مراجعة المنظومة: الضريبة المحسوبة ' + fmt(v) + ' بدلًا من ' + fmt(r.vat)); }
  if (Array.isArray(r.journal) && r.journal.length) { const dr = r.journal.reduce((a, j) => a + n(j.debit), 0), cr = r.journal.reduce((a, j) => a + n(j.credit), 0); if (Math.abs(dr - cr) > 1) r.warnings.push('مراجعة المنظومة: القيد غير متوازن'); }
}
const coName = id => (COMPANIES.find(c => c[0] === id) || [id, id || 'غير محددة'])[1];
function docCard(rec) {
  let r = {}; try { r = JSON.parse(rec.result || '{}'); } catch (e) {}
  const n = x => +x || 0, cur = esc(r.currency || ''), w = r.warnings || [];
  const f = [['النوع', r.type], ['الشركة', coName(r.company_id)], ['الطرف', r.party], ['رقم المستند', r.doc_no], ['التاريخ', r.date], ['قبل الضريبة', n(r.subtotal) ? sar(r.subtotal) + ' ' + cur : ''], ['الضريبة', n(r.vat) ? sar(r.vat) + ' ' + cur : ''], ['ضمان أعمال محتجز', n(r.retention) ? sar(r.retention) + ' ' + cur : ''], ['مستخلصات سابقة', n(r.previous) ? sar(r.previous) + ' ' + cur : ''], ['الإجمالي', n(r.total) ? sar(r.total) + ' ' + cur : ''], ['الصافي المستحق', n(r.net_due) ? sar(r.net_due) + ' ' + cur : '']].filter(x => x[1]);
  const can = lv('docs') >= 2;
  return `<div class="card" style="margin-top:16px" id="dCur"><h3>${esc(r.type || 'مستند')} — ${esc(rec.file)} <span class="tag ${w.length ? 'warn' : 'ok'}">${w.length ? w.length + ' ملاحظات' : 'الحسابات سليمة'}</span></h3>
  <p style="margin-top:0">${esc(r.summary || '')}</p>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px">${f.map(x => `<div><div style="color:var(--mute);font-size:12px">${x[0]}</div><b>${esc(x[1])}</b></div>`).join('')}</div>
  ${r.company_reason ? `<p style="color:var(--mute);font-size:13px">سبب ربطه بالشركة: ${esc(r.company_reason)}</p>` : ''}
  ${can ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px"><label style="font-size:13px;color:var(--mute);display:grid;gap:4px">الشركة<select data-dco="${esc(rec.id)}" style="${inp};width:auto"><option value="">غير محددة</option>${COMPANIES.map(c => `<option value="${esc(c[0])}" ${rec.company_id === c[0] ? 'selected' : ''}>${esc(c[1])}</option>`).join('')}</select></label><label style="font-size:13px;color:var(--mute);display:grid;gap:4px">نوع الحركة<select data-ddir="${esc(rec.id)}" style="${inp};width:auto">${[['in', 'إيراد'], ['out', 'مصروف'], ['none', 'غير مالي']].map(o => `<option value="${o[0]}" ${dirOf(rec) === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label></div>` : ''}
  ${Array.isArray(r.lines) && r.lines.length ? `<div class="scroll"><table class="stack"><thead><tr><th>البند</th><th>الكمية</th><th>السعر</th><th>القيمة</th></tr></thead><tbody>${r.lines.slice(0, 40).map(l => `<tr><td data-l="البند">${esc(l.desc || '')}</td><td data-l="الكمية" class="num">${l.qty ? fmt(l.qty) : ''}</td><td data-l="السعر" class="num">${l.price ? sar(l.price) : ''}</td><td data-l="القيمة" class="num">${l.amount ? sar(l.amount) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${Array.isArray(r.journal) && r.journal.length ? `<h3 style="margin-top:14px">القيد المقترح</h3><table><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${r.journal.map(j => `<tr><td>${esc(j.account || '')}</td><td class="num">${n(j.debit) ? sar(j.debit) : ''}</td><td class="num">${n(j.credit) ? sar(j.credit) : ''}</td></tr>`).join('')}</tbody></table>` : ''}
  ${w.length ? `<ul class="feed" style="margin-top:10px">${w.map(x => `<li><div>⚠ ${esc(x)}</div></li>`).join('')}</ul>` : ''}
  ${can && !rec.done ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${(r.actions || []).some(a => a.kind === 'approval') || n(r.net_due) || n(r.total) ? `<button class="btn" data-dsend="${esc(rec.id)}">إرسال لمركز الموافقات</button>` : ''}<button class="btn g" data-ddone="${esc(rec.id)}">اعتماد الحفظ في الأرشيف</button></div>` : rec.done ? '<p><span class="tag ok">تم التنفيذ</span></p>' : ''}
  ${(r.actions || []).length ? `<p style="color:var(--mute);font-size:13px;margin-bottom:0">الإجراءات المقترحة: ${(r.actions || []).map(a => esc(a.label)).join(' • ')}</p>` : ''}</div>`;
}
V.docs = () => {
  if (!DC.list) { loadDocs(); return head('المستندات الذكية', '') + '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  const can = lv('docs') >= 2;
  return head('المستندات الذكية', 'ارفع أي فاتورة أو فاتورة ضريبية أو مستخلص أو كشف حساب أو ملف إكسل، فيتعرّف النظام على نوعه والشركة التابع لها، ويحسب الضريبة والصافي، ويقترح القيد والإجراء.') + `${DC.err ? `<div class="note">${esc(DC.err)}</div>` : ''}
  ${can ? `<label class="card" id="drop" style="display:block;text-align:center;border:2px dashed var(--line);padding:30px;cursor:pointer"><b style="display:block;font-size:16px;margin-bottom:4px">${DC.busy ? '<span class="spin"></span> ' + esc(DC.busy) : 'اسحب الملف هنا أو اضغط للاختيار'}</b><span style="color:var(--mute);font-size:13px">PDF، صور، Excel، CSV — حتى 10 ميجابايت</span><input type="file" id="dFile" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv" hidden ${DC.busy ? 'disabled' : ''}></label>
  <div style="margin-top:10px"><input id="dWish" placeholder="ماذا تريد من الملف؟ (اختياري) مثال: سجّلها على شركة الاستيراد واحسب الضريبة" style="${inp}"></div>` : ''}
  ${DC.cur ? docCard(DC.cur) : ''}
  <div class="card scroll" style="margin-top:16px"><h3>أرشيف المستندات</h3>${DC.list.filter(d => !d.plan && (CO.cur === 'all' || d.company_id === CO.cur)).length ? `<table class="stack"><thead><tr><th>الملف</th><th>النوع</th><th>الشركة</th><th>الطرف</th><th>الإجمالي</th><th>التاريخ</th><th></th></tr></thead><tbody>${DC.list.filter(d => !d.plan && (CO.cur === 'all' || d.company_id === CO.cur)).map(d => `<tr><td data-l="الملف">${esc(d.file)}</td><td data-l="النوع">${esc(d.type || '—')}</td><td data-l="الشركة">${esc(coName(d.company_id))}</td><td data-l="الطرف">${esc(d.party || '—')}</td><td data-l="الإجمالي" class="num">${d.total ? sar(d.total) + ' ' + esc(d.currency || '') : '—'}</td><td data-l="التاريخ" class="num">${new Date(d.at).toLocaleDateString('en-CA', { timeZone: TZ })}</td><td><button class="btn g" data-dopen="${esc(d.id)}" style="min-height:34px">عرض</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُرفع مستندات بعد.</div>'}</div>`;
};
async function docDone(id, send) {
  const d = (DC.list || []).find(x => x.id === id); if (!d) return;
  try {
    if (send) {
      let r = {}; try { r = JSON.parse(d.result || '{}'); } catch (e) {}
      const rid = 'rq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      await setDoc(doc(col('adm_requests'), rid), { id: rid, acc: myAcc(), empId: ME.emp?.id || 'manager', name: ME.name, dept: '', type: 'مستند مالي: ' + (d.type || ''), details: `${d.party || ''} — ${coName(d.company_id)} — ${d.file}`, from: '', to: '', amount: +r.net_due || +d.total || 0, status: 'pending', createdAt: Date.now(), docId: id, co: d.company_id || 'nabdi' });
      RQ.all = null;
    }
    const up = { ...d, done: true, doneBy: ME.name, doneAt: Date.now() }; await setDoc(doc(col('adm_docs'), id), up); Object.assign(d, up);
    audit((send ? 'إرسال مستند للموافقات: ' : 'اعتماد حفظ مستند: ') + d.file); alertMsg(send ? 'أُرسل إلى مركز الموافقات' : 'حُفظ في الأرشيف', true); render();
  } catch (e) { alertMsg('تعذّر التنفيذ: ' + (e?.code || '')); }
}

const PST = {};
async function loadPayStatus(m) { PST[m] = { loading: true }; try { const s = await getDoc(doc(col('adm_payroll'), m)); PST[m] = s.exists() ? s.data() : { status: 'none' }; } catch (e) { PST[m] = { status: 'err' }; } render(); }
// ---------------- اللوحة المالية التنفيذية ----------------
const FX = { rate: +(localStorage.getItem('nabdiGwFx') || 13) || 13 };
const toSar = (v, c) => { v = +v || 0; c = (c || 'SAR').toUpperCase(); return c === 'EGP' ? v / FX.rate : c === 'USD' ? v * 3.75 : v; };
const lastMonths = (n = 6, end) => { const [y, mo] = (end || cairoDate().slice(0, 7)).split('-').map(Number); const a = []; for (let i = n - 1; i >= 0; i--) a.push(new Date(Date.UTC(y, mo - 1 - i, 1)).toISOString().slice(0, 7)); return a; };
const mLabel = (m, long) => new Date(m + '-01T12:00:00').toLocaleDateString('ar-EG-u-nu-latn', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
const kfmt = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e6 ? s + (a / 1e6).toFixed(2) + ' م' : a >= 1e4 ? s + (a / 1e3).toFixed(1) + ' ألف' : s + Math.round(a).toLocaleString('en-US'); };
const canFin = () => lv('finance') > 0 || lv('settle') > 0;
function finLoad() {
  if (!DC.list && (lv('docs') > 0 || lv('finance') > 0)) loadDocs();
  if (allowedCos().includes('nabdi') && (lv('settle') > 0 || lv('finance') > 0)) svc('financeMonthly');
}
const finBusy = () => (!DC.list && (lv('docs') > 0 || lv('finance') > 0)) || (X.financeMonthly && X.financeMonthly.loading);
const monthPick = () => `<select id="fM" title="اختر الشهر" style="${inp};width:auto;min-height:42px;font-weight:600">${lastMonths(24).reverse().map(m => `<option value="${m}" ${m === FIN.month ? 'selected' : ''}>${mLabel(m, 1)}</option>`).join('')}</select>${FIN.month !== cairoDate().slice(0, 7) ? `<button class="btn g" data-fmnow="1">الشهر الحالي</button>` : ''}`;
const bkN = n => n == 1 ? 'حجز واحد' : n == 2 ? 'حجزان' : n >= 3 && n <= 10 ? fmt(n) + ' حجوزات' : fmt(n) + ' حجزًا';
const pct = (a, b) => b ? Math.round((a - b) / Math.abs(b) * 100) : null;
const trend = (a, b, inv) => { const p = pct(a, b); if (p == null) return '<span class="tr0">لا مقارنة</span>'; const good = inv ? p <= 0 : p >= 0; return `<span class="${good ? 'tru' : 'trd'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`; };
function spark(vals, color) {
  const W = 120, H = 34, mx = Math.max(...vals), mn = Math.min(...vals, 0), r = (mx - mn) || 1, n = vals.length;
  const pts = vals.map((v, i) => [W - (i / (n - 1)) * W, H - 3 - ((v - mn) / r) * (H - 6)]);
  return `<svg viewBox="0 0 ${W} ${H}" class="spk" preserveAspectRatio="none"><path d="M${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join('L')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join('L')}L0,${H}L${W},${H}Z" fill="${color}" opacity=".08"/></svg>`;
}
function finChart(s) {
  const W = 760, H = 280, T = 18, B = 40, R = 64, L = 12, pw = W - L - R, ph = H - T - B, n = s.length;
  const mx = Math.max(1000, ...s.map(x => Math.max(x.inc, x.out))), mn = Math.min(0, ...s.map(x => x.net));
  const y = v => T + ph - ((v - mn) / (mx - mn)) * ph, sw = pw / n, bw = Math.min(30, sw / 3.2);
  const cx = i => L + pw - (i + .5) * sw; // الأقدم يمينًا
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4, yy = y(v); g += `<line x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}" stroke="#efecf5"/><text x="${W - 4}" y="${yy + 4}" text-anchor="start" direction="rtl" class="ax">${kfmt(v)}</text>`; }
  const z = y(0);
  s.forEach((d, i) => {
    const c = cx(i), cur = i === n - 1;
    g += `<rect x="${c + 2}" y="${Math.min(y(d.inc), z)}" width="${bw}" height="${Math.max(1.5, Math.abs(z - y(d.inc)))}" rx="5" fill="#5A3A8A" opacity="${cur ? 1 : .78}"><title>الإيرادات ${mLabel(d.m, 1)}: ${sar(d.inc)} ر.س</title></rect>`;
    g += `<rect x="${c - 2 - bw}" y="${Math.min(y(d.out), z)}" width="${bw}" height="${Math.max(1.5, Math.abs(z - y(d.out)))}" rx="5" fill="#C9A24A" opacity="${cur ? 1 : .78}"><title>المصروفات ${mLabel(d.m, 1)}: ${sar(d.out)} ر.س</title></rect>`;
    g += `<text x="${c}" y="${H - 14}" text-anchor="middle" class="ax ${cur ? 'axc' : ''}">${mLabel(d.m)}</text>`;
  });
  const lp = s.map((d, i) => `${cx(i).toFixed(1)},${y(d.net).toFixed(1)}`);
  g += `<polyline points="${lp.join(' ')}" fill="none" stroke="#1f7a4d" stroke-width="2.5" stroke-linejoin="round"/>` + s.map((d, i) => `<circle cx="${cx(i)}" cy="${y(d.net)}" r="${i === n - 1 ? 5 : 3.5}" fill="#fff" stroke="#1f7a4d" stroke-width="2.5"><title>الصافي ${mLabel(d.m, 1)}: ${sar(d.net)} ر.س</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="fch" role="img" aria-label="الإيرادات والمصروفات لآخر ستة أشهر">${g}</svg>
  <div class="lgd"><span><i style="background:#5A3A8A"></i>الإيرادات</span><span><i style="background:#C9A24A"></i>المصروفات</span><span><i style="background:#1f7a4d;height:3px"></i>صافي الربح</span></div>`;
}
const PAL = ['#5A3A8A', '#C9A24A', '#2f7fbf', '#1f7a4d', '#c0567a', '#7a6aa8'];
function donut(parts) {
  const tot = parts.reduce((a, p) => a + p[1], 0); if (!tot) return '<div class="empty" style="padding:40px 0">لا توجد إيرادات مسجّلة في الفترة.</div>';
  let a0 = -Math.PI / 2, g = ''; const R = 70, r = 46, C = 90;
  parts.forEach((p, i) => { if (!p[1]) return; const a1 = a0 + p[1] / tot * Math.PI * 2 - (p[1] === tot ? 0.0001 : 0), lg = a1 - a0 > Math.PI ? 1 : 0, P = (rr, a) => `${(C + rr * Math.cos(a)).toFixed(2)},${(C + rr * Math.sin(a)).toFixed(2)}`;
    g += `<path d="M${P(R, a0)}A${R},${R} 0 ${lg} 1 ${P(R, a1)}L${P(r, a1)}A${r},${r} 0 ${lg} 0 ${P(r, a0)}Z" fill="${PAL[i % PAL.length]}"><title>${esc(p[0])}: ${Math.round(p[1] / tot * 100)}%</title></path>`; a0 = a1; });
  return `<div class="dnw"><svg viewBox="0 0 180 180" class="dn">${g}<text x="90" y="86" text-anchor="middle" direction="rtl" class="dnv">${kfmt(tot)}</text><text x="90" y="106" text-anchor="middle" class="ax">ر.س</text></svg>
  <div class="dnl">${parts.map((p, i) => `<div><i style="background:${PAL[i % PAL.length]}"></i><span>${esc(p[0])}</span><b class="num">${Math.round(p[1] / tot * 100)}%</b></div>`).join('')}</div></div>`;
}
function finHero(s, title, sub) {
  const c = s[s.length - 1], p = s[s.length - 2], mg = c.inc ? Math.round(c.net / c.inc * 100) : 0;
  return `<div class="xhero">
   <div class="xh-main"><div class="xh-l">${esc(title)}</div><div class="xh-v num">${sar(c.net)} <small>ر.س</small></div><div class="xh-d">${trend(c.net, p.net)} <span>مقارنة بـ${mLabel(p.m, 1)}</span></div>${sub ? `<div class="xh-s">${sub}</div>` : ''}</div>
   <div class="xh-k"><div class="xk"><span class="xk-l"><i style="background:#b9a3e3"></i>الإيرادات</span><b class="num">${sar(c.inc)}</b>${trend(c.inc, p.inc)}</div>
   <div class="xk"><span class="xk-l"><i style="background:#e7c873"></i>المصروفات</span><b class="num">${sar(c.out)}</b>${trend(c.out, p.out, 1)}</div>
   <div class="xk"><span class="xk-l"><i style="background:#8fe0b5"></i>هامش الربح</span><b class="num">${c.inc ? mg + '%' : '—'}</b><span class="tr0">من الإيرادات</span></div></div>
  </div>`;
}
const FM = { form: null };
function finForm() {
  if (!FM.form) return '';
  const f = FM.form, al = allowedCos();
  return `<div class="mdl" data-fin-close="1"><div class="card mdc"><h3>تسجيل حركة مالية</h3>
  <div class="seg">${[['in', 'إيراد'], ['out', 'مصروف']].map(o => `<button data-fin-dir="${o[0]}" class="${f.dir === o[0] ? 'on ' + o[0] : ''}">${o[1]}</button>`).join('')}</div>
  <label>الشركة<select id="fCo" data-fco="1" style="${inp}">${COMPANIES.filter(c => al.includes(c[0])).map(c => `<option value="${esc(c[0])}" ${f.co === c[0] ? 'selected' : ''}>${esc(c[1])}</option>`).join('')}</select></label>
  <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px"><label>المبلغ<input id="fAmt" type="number" min="0" step="0.01" inputmode="decimal" style="${inp}" placeholder="0.00"></label>
  <label>العملة<select id="fCur" style="${inp}">${[['SAR', 'ريال سعودي'], ['EGP', 'جنيه مصري'], ['USD', 'دولار']].map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></label></div>
  <label>البند<select id="fCat" style="${inp}">${(f.dir === 'in' ? INC_CATS : EXP_CATS).concat(planLines(f.co, cairoDate().slice(0, 4)).filter(l => l.dir === f.dir && ![...INC_CATS, ...EXP_CATS].some(c => nm(c) === nm(l.name))).map(l => l.name)).map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
  <label>التاريخ<input id="fDate" type="date" value="${cairoDate()}" style="${inp}"></label>
  <label>البيان<input id="fDesc" style="${inp}" placeholder="مثال: إيجار المكتب لشهر ديسمبر"></label>
  <div style="display:flex;gap:8px;margin-top:6px"><button class="btn" data-fin-save="1">حفظ الحركة</button><button class="btn g" data-fin-close="1">إلغاء</button></div></div></div>`;
}
async function finSave() {
  const amt = +$('fAmt').value, co = $('fCo').value, cur = $('fCur').value, date = $('fDate').value, desc = $('fDesc').value.trim();
  if (!(amt > 0)) return alertMsg('أدخل مبلغًا صحيحًا'); if (!desc) return alertMsg('أدخل بيان الحركة'); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return alertMsg('أدخل تاريخًا صحيحًا');
  const dir = FM.form.dir, type = dir === 'in' ? 'إيراد مسجّل يدويًا' : 'مصروف مسجّل يدويًا', id = 'mn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const rec = { id, file: 'قيد يدوي', at: Date.now(), by: ME.name, done: true, manual: true, cat: ($('fCat') || {}).value || '', type, dir, company_id: co, party: desc, total: amt, currency: cur, summary: desc, result: JSON.stringify({ type, date, company_id: co, total: amt, currency: cur, summary: desc }) };
  try { await setDoc(doc(col('adm_docs'), id), rec); DC.list = [rec, ...(DC.list || [])]; FM.form = null; audit(`تسجيل ${type}: ${sar(amt)} ${cur} — ${coName(co)}`); alertMsg('سُجّلت الحركة', true); render(); }
  catch (e) { alertMsg('تعذّر الحفظ: ' + (e?.code || '')); }
}
function movesList(co, m) {
  const L = (DC.list || []).filter(d => (co === 'all' ? allowedCos().includes(d.company_id) : d.company_id === co) && docMonth(d) === m && dirOf(d) !== 'none').slice(0, 8);
  const nr = (co === 'nabdi' || (co === 'all' && allowedCos().includes('nabdi'))) && X.financeMonthly && X.financeMonthly.data ? (X.financeMonthly.data.months || []).find(x => x.month === m) : null;
  const top = nr ? `<div><span class="mvi in">+</span><div style="flex:1;min-width:0"><b>عمولات حجوزات نبضي (${bkN(nr.count)})</b><small>${co === 'all' ? 'نبضي — ' : ''}قبل الضريبة، من «قيود نبضي المتكامل»</small></div><b class="num in">${sar(nr.commNet)} <small>SAR</small></b></div>` : '';
  return L.length || top ? `<div class="mv">${top}${L.map(d => { const k = dirOf(d); return `<div><span class="mvi ${k}">${k === 'in' ? '+' : '−'}</span><div style="flex:1;min-width:0"><b>${esc(d.party || d.type || 'حركة')}</b><small>${esc(co === 'all' ? coName(d.company_id) + ' — ' : '')}${esc(d.type || '')}</small></div><b class="num ${k}">${sar(d.total)} <small>${esc(d.currency || 'SAR')}</small></b></div>`; }).join('')}</div>` : '<div class="empty">لا توجد حركات مسجّلة هذا الشهر.</div>';
}
const addBtn = () => lv('docs') >= 2 ? `<button class="btn" data-fin-add="1">＋ تسجيل إيراد أو مصروف</button>` : '';
function approvalsBlock() {
  const m = cairoDate().slice(0, 7), canAp = lv('approvals') >= 3, canPay = lv('payroll') >= 3;
  if (lv('approvals') > 0 && !RQ.all) loadAllReq();
  if (canPay && !PST[m]) loadPayStatus(m);
  if (canAp) svc('contractsAll');
  const pendReq = (RQ.all || []).filter(r => r.status === 'pending' && allowedCos().includes(r.co || 'nabdi'));
  const ctrWait = X.contractsAll && X.contractsAll.data ? (X.contractsAll.data.contracts || []).filter(c => /بانتظار|انتظار|مراجعة/.test(c.status || '')) : [];
  const pay = PST[m], payReady = canPay && pay && pay.status === 'draft' && pay.updatedAt;
  const loading = (lv('approvals') > 0 && !RQ.all) || (canAp && (!X.contractsAll || X.contractsAll.loading));
  const it = [];
  if (canAp) pendReq.forEach(r => it.push(`<div class="ap"><span class="apb">${r.type.startsWith('مستند مالي') ? 'مستند' : 'طلب'}</span><div style="flex:1;min-width:0"><b>${esc(r.type)} — ${esc(r.name)}</b><small>${esc(coName(r.co || 'nabdi'))}${r.amount ? ' — ' + sar(r.amount) : ''}${r.details ? ' — ' + esc(r.details) : ''}</small></div><button class="btn" data-dec="${esc(r.id)}:approved" style="min-height:34px;background:var(--ok)">اعتماد</button><button class="btn g" data-dec="${esc(r.id)}:rejected" style="min-height:34px;color:var(--bad)">رفض</button></div>`));
  if (canAp) ctrWait.forEach(c => it.push(`<div class="ap"><span class="apb">عقد</span><div style="flex:1;min-width:0"><b>${esc(c.trade || c.name)}</b><small>عقد انضمام ${esc(c.no || '')} — أعدّه ${esc(c.staff || '—')}</small></div><a class="btn" style="min-height:34px" target="_blank" rel="noopener" href="${esc(linkOf(APPS.find(a => a[0] === 'contracts')))}">مراجعة</a></div>`));
  if (payReady) it.push(`<div class="ap"><span class="apb">رواتب</span><div style="flex:1"><b>مسير رواتب ${esc(mLabel(m, 1))}</b><small>أعدّه ${esc(pay.updatedBy || '—')}</small></div><a class="btn" style="min-height:34px" href="#payroll">مراجعة</a></div>`);
  if (!canAp && !canPay && lv('approvals') < 1) return '';
  return `<div class="card"><h3>بانتظار اعتمادك <span class="tag ${it.length ? 'warn' : 'ok'}">${loading && !it.length ? '…' : it.length}</span></h3>${loading && !it.length ? '<div class="empty"><span class="spin"></span> جارٍ التحميل…</div>' : it.length ? `<div class="aps">${it.slice(0, 8).join('')}</div>${it.length > 8 ? `<a href="#approvals" class="more">عرض الكل (${it.length})</a>` : ''}` : '<div class="allok">✓ لا يوجد ما ينتظر اعتمادك</div>'}</div>`;
}
function groupHome() {
  if (!canFin()) return head('لوحة القيادة', '') + (approvalsBlock() || '<div class="card empty">لا توجد عناصر تتطلب إجراءً منك الآن.</div>');
  finLoad();
  const s = finSeries('all', FIN.month), al = allowedCos(), cos = COMPANIES.filter(c => al.includes(c[0])), m = s[s.length - 1].m;
  const per = cos.map(c => [c, finSeries(c[0], FIN.month)]);
  const share = per.map(([c, x]) => [c[1], x.reduce((a, d) => a + d.inc, 0)]);
  const unpaid = X.financeAll && X.financeAll.data ? (X.financeAll.data.totals || {}).unpaid : null; if (lv('settle') > 0) svc('financeAll');
  const tot6 = s.reduce((a, d) => ({ inc: a.inc + d.inc, out: a.out + d.out }), { inc: 0, out: 0 });
  const busy = finBusy();
  return `<div class="ttl"><div><h1>لوحة القيادة</h1><p>الأداء المالي للمجموعة — ${esc(mLabel(m, 1))}${busy ? ' <span class="spin"></span>' : ''}</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${monthPick()}${addBtn()}</div></div>
  ${finHero(s, 'صافي ربح المجموعة — ' + mLabel(m, 1), `إيرادات آخر 6 أشهر ${kfmt(tot6.inc)} ر.س — مصروفات ${kfmt(tot6.out)} ر.س`)}
  <div class="grid two" style="margin-top:16px">
   <div class="card"><h3>الإيرادات والمصروفات — آخر 6 أشهر</h3>${finChart(s)}</div>
   <div class="card"><h3>حصة كل شركة من الإيرادات</h3>${donut(share)}</div>
  </div>
  <h2 class="sec">الشركات</h2>
  <div class="cog">${per.map(([c, x]) => { const a = x[x.length - 1], b = x[x.length - 2]; return `<button class="card coc" data-cosw="${esc(c[0])}">
    <div class="coh"><b>${esc(c[1])}</b><span class="cop ${!a.inc && !a.out ? 'nil' : a.net >= 0 ? 'pos' : 'neg'}">${!a.inc && !a.out ? 'لا حركة' : a.net >= 0 ? 'ربح' : 'خسارة'}</span></div>
    <div class="con num">${sar(a.net)} <small>ر.س</small></div><div class="cot">${trend(a.net, b.net)} <span>صافي الشهر</span></div>
    ${spark(x.map(d => d.net), a.net >= 0 ? '#1f7a4d' : '#b3261e')}
    <div class="cof"><div><span>الإيرادات</span><b class="num">${kfmt(a.inc)}</b></div><div><span>المصروفات</span><b class="num">${kfmt(a.out)}</b></div></div>
    <span class="cogo">التفاصيل ←</span></button>`; }).join('')}</div>
  <div class="grid two" style="margin-top:16px">
   ${approvalsBlock() || '<div></div>'}
   <div class="card"><h3>مؤشرات سريعة</h3><div class="qk">
    <div><span>حجوزات نبضي في الشهر</span><b class="num">${al.includes('nabdi') && X.financeMonthly && X.financeMonthly.data ? fmt(s[s.length - 1].cnt) : '—'}</b></div>
    <div><span>مستحقات مقدمي الخدمة غير المسدّدة</span><b class="num">${unpaid == null ? '—' : sar(unpaid) + ' ر.س'}</b></div>
    <div><span>متوسط الإيراد الشهري</span><b class="num">${sar(tot6.inc / 6)} ر.س</b></div>
    <div><span>أفضل شركة في الشهر</span><b>${per.length ? esc(per.slice().sort((p, q) => q[1][5].net - p[1][5].net)[0][0][1]) : '—'}</b></div>
   </div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>أحدث الحركات المالية</h3>${movesList('all', m)}</div>
  <p class="fxn">إيرادات نبضي = العمولة قبل الضريبة من «قيود نبضي المتكامل». بقية الأرقام من المستندات والحركات المسجّلة. المبالغ بالجنيه تُحوَّل بسعر ${FX.rate} ج.م للريال <button class="lnk" data-fxset="1">تعديل</button></p>${finForm()}`;
}
function coHome() {
  if (!HR.map && (ME.mgr || (ME.acc?.sal && lv('hr') > 0))) loadHr();
  const c = COMPANIES.find(x => x[0] === CO.cur) || [CO.cur, CO.cur, []], ppl = HR.map ? people() : null;
  if (!canFin()) return head(esc(c[1]), '') + '<div class="card empty">لم تُمنح صلاحية الاطلاع على البيانات المالية.</div>';
  return finWorkspace(CO.cur);
}
// ================= القسم المالي لكل شركة (ERP) =================
const FW = { tab: 'over', dir: 'all', q: '', scope: 'month', pe: null, cv: '', imp: null };
const FTABS = [['over', 'نظرة عامة'], ['tx', 'الحركات'], ['inc', 'الإيرادات'], ['exp', 'المصروفات'], ['pay', 'الرواتب'], ['rep', 'التقارير'], ['plan', 'الخطة والأداء']];
const INC_CATS = ['عمولات الحجوزات', 'مبيعات', 'خدمات واشتراكات', 'إيرادات أخرى'], EXP_CATS = ['الرواتب', 'إيجارات', 'تسويق وإعلانات', 'مصروفات تشغيل', 'مرافق واتصالات', 'مشتريات', 'ضرائب ورسوم', 'مقاولات وأعمال', 'مصروفات أخرى'];
const catOf = (d, k) => d.cat || (k === 'in' ? (d.type === 'فاتورة مبيعات' ? 'مبيعات' : 'إيرادات أخرى') : ({ 'فاتورة مشتريات': 'مشتريات', 'إيصال مصروف': 'مصروفات تشغيل', 'فاتورة ضريبية': 'ضرائب ورسوم', 'مستخلص أعمال': 'مقاولات وأعمال' }[d.type] || 'مصروفات أخرى'));
const canPayRead = () => ME.mgr || (ME.acc?.sal && lv('payroll') >= 1);
async function loadPayAll() { if (HR.payAll || HR.payAllBusy) return; HR.payAllBusy = 1; try { const s = await getDocs(col('adm_payroll')); HR.payAll = {}; s.forEach(d => { HR.payAll[d.id] = d.data(); }); } catch (e) { HR.payAll = {}; } render(); }
// جميع الحركات الفعلية لشركة (أو لكل الشركات المتاحة) من المستندات والعمولات والرواتب المعتمدة
function fitems(co) {
  const al = allowedCos(), out = [], nb = (X.financeMonthly && X.financeMonthly.data && X.financeMonthly.data.months) || [];
  (DC.list || []).forEach(d => {
    if (d.plan || d.void) return; if (co === 'all' ? !al.includes(d.company_id) : d.company_id !== co) return; const k = dirOf(d); if (k === 'none') return;
    let r = {}; try { r = JSON.parse(d.result || '{}'); } catch (e) {}
    out.push({ id: d.id, m: docMonth(d), date: String(r.date || '').slice(0, 10) || new Date(d.at).toLocaleDateString('en-CA', { timeZone: TZ }), dir: k, cat: catOf(d, k), amt: toSar(d.total, d.currency), desc: d.party || d.type || 'حركة', src: d.manual ? 'قيد يدوي' : 'مستند', file: d.file, doc: d, co: d.company_id });
  });
  if (co === 'nabdi' || (co === 'all' && al.includes('nabdi'))) nb.forEach(r => out.push({ id: 'nb_' + r.month, m: r.month, date: r.month + '-01', dir: 'in', cat: 'عمولات الحجوزات', amt: r.commNet, desc: 'عمولات حجوزات نبضي (' + bkN(r.count) + ')', src: 'نبضي', co: 'nabdi', cnt: r.count, lock: 1 }));
  Object.values(HR.payAll || {}).forEach(P => { if (P.status !== 'approved' || !P.byCo) return; Object.entries(P.byCo).forEach(([c, v]) => { if (co === 'all' ? !al.includes(c) : c !== co) return; const a = (+v.SAR || 0) + toSar(v.EGP || 0, 'EGP'); if (a) out.push({ id: 'py_' + P.month + '_' + c, m: P.month, date: P.month + '-28', dir: 'out', cat: 'الرواتب', amt: a, desc: 'رواتب ' + mLabel(P.month, 1) + (v.n ? ' (' + v.n + ' موظفًا)' : ''), src: 'مسير الرواتب', co: c, lock: 1 }); }); });
  return out;
}
const sumI = (L, f) => L.filter(f).reduce((a, x) => a + x.amt, 0);
function finMonth(co, m) {
  const L = fitems(co).filter(x => x.m === m), inc = sumI(L, x => x.dir === 'in'), out = sumI(L, x => x.dir === 'out'), nbr = L.find(x => x.id === 'nb_' + m);
  return { m, inc, out, net: inc - out, cnt: nbr ? nbr.cnt : 0, nab: nbr ? nbr.amt : 0 };
}
const finSeries = (co, end) => { const L = fitems(co); return lastMonths(6, end).map(m => { const a = L.filter(x => x.m === m), inc = sumI(a, x => x.dir === 'in'), out = sumI(a, x => x.dir === 'out'), nbr = a.find(x => x.id === 'nb_' + m); return { m, inc, out, net: inc - out, cnt: nbr ? nbr.cnt : 0, nab: nbr ? nbr.amt : 0 }; }); };
// ---- الخطة المالية ----
const planId = (co, y) => 'plan_' + co + '_' + y;
const getPlan = (co, y) => (DC.list || []).find(d => d.id === planId(co, y));
const MN = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('ar-EG-u-nu-latn', { month: 'long' }));
const planLines = (co, y) => { const p = getPlan(co, y); return p && p.plan ? p.plan.lines || [] : []; };
const planCur = (co, y) => { const p = getPlan(co, y); return (p && p.plan && p.plan.cur) || 'SAR'; };
function perf(co, y) {
  const now = cairoDate().slice(0, 7), u = y === now.slice(0, 4) ? +now.slice(5) : (+y < +now.slice(0, 4) ? 12 : 0), L = fitems(co).filter(x => x.m.slice(0, 4) === y), pl = planLines(co, y), cur = planCur(co, y);
  const act = (dir, f) => L.filter(x => x.dir === dir && (!f || f(x))).reduce((a, x) => a + x.amt, 0);
  const lines = pl.map(l => { const mm = (l.m || []).map(v => toSar(+v || 0, cur)), plan = mm.slice(0, u).reduce((a, b) => a + b, 0), year = mm.reduce((a, b) => a + b, 0), a = L.filter(x => x.dir === l.dir && nm(x.cat) === nm(l.name) && +x.m.slice(5) <= u).reduce((s, x) => s + x.amt, 0); return { name: l.name, dir: l.dir, plan, year, act: a, v: a - plan, p: plan ? Math.round(a / plan * 100) : null }; });
  const names = new Set(pl.map(l => l.dir + nm(l.name))), extra = dir => L.filter(x => x.dir === dir && !names.has(dir + nm(x.cat)) && +x.m.slice(5) <= u).reduce((s, x) => s + x.amt, 0);
  const T = dir => { const a = lines.filter(l => l.dir === dir), plan = a.reduce((s, l) => s + l.plan, 0), year = a.reduce((s, l) => s + l.year, 0), ac = pl.length ? a.reduce((s, l) => s + l.act, 0) + extra(dir) : act(dir, x => +x.m.slice(5) <= u); return { plan, year, act: ac, p: plan ? Math.round(ac / plan * 100) : null }; };
  const inc = T('in'), out = T('out'), rem = 12 - u, last3 = lastMonths(3, now).filter(m => m.slice(0, 4) === y), avg = dir => last3.length ? L.filter(x => x.dir === dir && last3.includes(x.m)).reduce((s, x) => s + x.amt, 0) / last3.length : 0;
  const fc = { inc: inc.act + avg('in') * rem, out: out.act + avg('out') * rem }; fc.net = fc.inc - fc.out;
  const al = []; let st = 'ok';
  if (pl.length && u > 0) {
    if (inc.p != null && inc.p < 80) { al.push(['bad', `الإيرادات ${inc.p}% فقط من المخطط حتى الآن (ينقص ${sar(inc.plan - inc.act)} ر.س)`]); st = 'bad'; } else if (inc.p != null && inc.p < 95) { al.push(['warn', `الإيرادات ${inc.p}% من المخطط، أقل بقليل من المستهدف`]); if (st === 'ok') st = 'warn'; }
    if (out.p != null && out.p > 110) { al.push(['bad', `المصروفات تجاوزت الخطة بنسبة ${out.p - 100}% (زيادة ${sar(out.act - out.plan)} ر.س)`]); st = 'bad'; } else if (out.p != null && out.p > 100) { al.push(['warn', `المصروفات أعلى من الخطة بنسبة ${out.p - 100}%`]); if (st === 'ok') st = 'warn'; }
    lines.filter(l => l.dir === 'out' && l.plan && l.act > l.plan * 1.15).slice(0, 3).forEach(l => al.push(['warn', `بند «${l.name}» تجاوز المخطط بـ${Math.round((l.act / l.plan - 1) * 100)}%`]));
    lines.filter(l => l.dir === 'in' && l.plan && l.act < l.plan * .7).slice(0, 3).forEach(l => al.push(['warn', `بند «${l.name}» أقل من المخطط (${l.p}%)`]));
    if (inc.year && fc.inc < inc.year * .9) al.push(['warn', `التوقع بنهاية العام ${kfmt(fc.inc)} ر.س مقابل خطة ${kfmt(inc.year)} ر.س`]);
    if (!al.length) al.push(['ok', 'الأداء ضمن الخطة المالية']);
  }
  return { y, u, has: pl.length > 0, lines, inc, out, net: { plan: inc.plan - out.plan, act: inc.act - out.act, year: inc.year - out.year }, fc, al, st, ex: { in: extra('in'), out: extra('out') } };
}
const stTag = s => ({ ok: ['ok', 'على المسار'], warn: ['warn', 'يحتاج انتباهًا'], bad: ['bad', 'متأخر عن الخطة'] }[s]);
const pbar = (a, p, inv) => { const v = p == null ? 0 : Math.min(150, p), c = p == null ? '#cfc7dc' : (inv ? (p > 110 ? '#b3261e' : p > 100 ? '#c98a00' : '#1f7a4d') : (p < 80 ? '#b3261e' : p < 95 ? '#c98a00' : '#1f7a4d')); return `<div class="pbr"><i style="width:${v / 1.5}%;background:${c}"></i></div>`; };
// ---- عرض التبويبات ----
const fwY = () => FIN.month.slice(0, 4);
function fwTabs(co) { return `<div class="ftabs" role="tablist">${FTABS.map(t => `<button data-ftab="${t[0]}" class="${FW.tab === t[0] ? 'on' : ''}" role="tab">${t[1]}</button>`).join('')}</div>`; }
function finWorkspace(co) {
  finLoad(); if (!HR.payAll && canPayRead()) loadPayAll();
  const c = COMPANIES.find(x => x[0] === co) || [co, co, []], T = FW.tab;
  const body = T === 'tx' ? fwTx(co, 'all') : T === 'inc' ? fwTx(co, 'in') : T === 'exp' ? fwTx(co, 'out') : T === 'pay' ? fwPay(co) : T === 'rep' ? fwRep(co) : T === 'plan' ? fwPlan(co) : fwOver(co);
  return `<div class="ttl"><div><h1>${esc(c[1])} — القسم المالي</h1><p>${esc(mLabel(FIN.month, 1))} — جميع المبالغ بالريال السعودي${finBusy() ? ' <span class="spin"></span>' : ''}</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${monthPick()}${addBtn()}</div></div>${fwTabs(co)}${body}${finForm()}`;
}
function fwOver(co) {
  const s = finSeries(co, FIN.month), y = fwY(), P = perf(co, y), m = FIN.month, L = fitems(co).filter(x => x.m === m);
  const top = (dir) => { const g = {}; L.filter(x => x.dir === dir).forEach(x => { g[x.cat] = (g[x.cat] || 0) + x.amt; }); return Object.entries(g).sort((a, b) => b[1] - a[1]); };
  const st = P.has ? stTag(P.st) : null;
  return `${finHero(s, 'صافي ربح ' + mLabel(m, 1), '')}
  <div class="card" style="margin-top:16px"><h3>الموقف المالي مقابل الخطة — ${y} ${st ? `<span class="tag ${st[0] === 'bad' ? 'warn' : st[0]}">${st[1]}</span>` : ''}</h3>
  ${P.has ? `<div class="kg">${[['الإيرادات', P.inc, 0], ['المصروفات', P.out, 1]].map(([n, o, inv]) => `<div><span>${n} منذ بداية العام</span><b class="num">${sar(o.act)}</b><small>المخطط ${sar(o.plan)} — ${o.p == null ? '—' : o.p + '%'}</small>${pbar(o.act, o.p, inv)}</div>`).join('')}<div><span>صافي الربح</span><b class="num" style="color:${P.net.act < 0 ? 'var(--bad)' : 'var(--ok)'}">${sar(P.net.act)}</b><small>المخطط ${sar(P.net.plan)}</small></div><div><span>التوقع بنهاية العام</span><b class="num">${sar(P.fc.net)}</b><small>الخطة السنوية ${sar(P.net.year)}</small></div></div>
  <div class="als">${P.al.map(a => `<div class="al ${a[0]}">${a[0] === 'ok' ? '✓' : '!'} ${esc(a[1])}</div>`).join('')}</div>` : `<div class="empty">لم تُرفع خطة مالية لعام ${y}. <button class="lnk" data-ftab="plan">أضف الخطة الآن</button> ليبدأ النظام قياس الأداء وتنبيهك.</div>`}</div>
  <div class="grid two" style="margin-top:16px"><div class="card"><h3>الإيرادات والمصروفات — آخر 6 أشهر</h3>${finChart(s)}</div><div class="card"><h3>أعلى المصروفات هذا الشهر</h3>${top('out').length ? top('out').slice(0, 6).map(([k, v]) => bar(k, v, top('out')[0][1])).join('') : '<div class="empty">لا مصروفات مسجّلة.</div>'}</div></div>
  <div class="card" style="margin-top:16px"><h3>حركات الشهر</h3>${movesList(co, m)}</div>`;
}
const srcTag = x => `<span class="tag">${esc(x.src)}</span>`;
function fwTx(co, dir) {
  const y = fwY(), all = fitems(co), inScope = x => FW.scope === 'year' ? x.m.slice(0, 4) === y : x.m === FIN.month, q = nm(FW.q);
  let L = all.filter(inScope).filter(x => (dir === 'all' || x.dir === dir)).filter(x => !q || nm(x.desc + ' ' + x.cat).includes(q)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const tot = L.reduce((a, x) => ({ i: a.i + (x.dir === 'in' ? x.amt : 0), o: a.o + (x.dir === 'out' ? x.amt : 0) }), { i: 0, o: 0 });
  const grp = {}; L.filter(x => dir === 'all' || x.dir === dir).forEach(x => { if (dir !== 'all') grp[x.cat] = (grp[x.cat] || 0) + x.amt; });
  const brk = Object.entries(grp).sort((a, b) => b[1] - a[1]), cats = dir === 'in' ? INC_CATS : EXP_CATS, can = lv('docs') >= 2;
  const ttl = dir === 'in' ? 'الإيرادات' : dir === 'out' ? 'المصروفات' : 'الحركات المالية';
  return `<div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${dir !== 'out' ? `<div class="card kpi"><div class="l">إجمالي الإيرادات</div><div class="v num in">${sar(tot.i)}</div></div>` : ''}${dir !== 'in' ? `<div class="card kpi"><div class="l">إجمالي المصروفات</div><div class="v num">${sar(tot.o)}</div></div>` : ''}${dir === 'all' ? `<div class="card kpi hero"><div class="l">الصافي</div><div class="v num">${sar(tot.i - tot.o)}</div></div>` : ''}<div class="card kpi"><div class="l">عدد الحركات</div><div class="v">${L.length}</div></div></div>
  ${dir !== 'all' ? `<div class="grid two" style="margin-top:16px"><div class="card"><h3>${ttl} حسب البند</h3>${donut(brk)}</div><div class="card"><h3>تفصيل البنود</h3>${brk.length ? brk.map(([k, v]) => bar(k, v, brk[0][1])).join('') : '<div class="empty">لا توجد بيانات.</div>'}</div></div>` : ''}
  <div class="card scroll" style="margin-top:16px"><h3>${ttl}</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><input id="fwQ" placeholder="بحث في البيان أو البند…" value="${esc(FW.q)}" style="${inp};max-width:260px;min-height:40px"><div class="seg" style="max-width:260px"><button data-fscope="month" class="${FW.scope === 'month' ? 'on' : ''}">الشهر</button><button data-fscope="year" class="${FW.scope === 'year' ? 'on' : ''}">السنة</button></div><button class="btn g" data-ftx-exp="${dir}" style="min-height:40px">تصدير Excel</button></div>
  ${L.length ? `<table class="stack"><thead><tr><th>التاريخ</th><th>البيان</th><th>البند</th><th>المصدر</th><th>المبلغ</th>${can ? '<th></th>' : ''}</tr></thead><tbody>${L.slice(0, 300).map(x => `<tr><td data-l="التاريخ" class="num">${esc(x.date)}</td><td data-l="البيان"><b>${esc(x.desc)}</b>${x.file && !x.doc?.manual ? `<small style="display:block;color:var(--mute)">${esc(x.file)}</small>` : ''}</td><td data-l="البند">${can && x.doc ? `<select data-fcat="${esc(x.id)}" class="pin cs" style="max-width:170px">${(x.dir === 'in' ? INC_CATS : EXP_CATS).concat((x.dir === 'in' ? INC_CATS : EXP_CATS).includes(x.cat) ? [] : [x.cat]).map(c => `<option ${c === x.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : esc(x.cat)}</td><td data-l="المصدر">${srcTag(x)}</td><td data-l="المبلغ" class="num"><b class="${x.dir}">${x.dir === 'in' ? '+' : '−'}${sar(x.amt)}</b></td>${can ? `<td>${x.doc && x.doc.manual ? (FW.cv === x.id ? `<button class="btn" data-fvoid="${esc(x.id)}" style="min-height:32px;background:var(--bad)">تأكيد الإلغاء</button>` : `<button class="btn g" data-fvoid-ask="${esc(x.id)}" style="min-height:32px">إلغاء القيد</button>`) : ''}</td>` : ''}</tr>`).join('')}</tbody></table>${L.length > 300 ? '<p class="fxn">عُرضت أول 300 حركة، ضيّق البحث للمزيد.</p>' : ''}` : '<div class="empty">لا توجد حركات في هذه الفترة. استخدم «تسجيل إيراد أو مصروف» أو ارفع مستندًا من «المستندات الذكية».</div>'}</div>`;
}
function fwPay(co) {
  const m = FIN.month, P = (HR.payAll || {})[m], y = fwY();
  if (!canPayRead()) return '<div class="card empty">لا تملك صلاحية الاطلاع على الرواتب.</div>';
  if (!HR.payAll) return '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>';
  if (!HR.map) { loadHr(); return '<div class="card empty"><span class="spin"></span> جارٍ التحميل…</div>'; }
  if (!HR.att[m]) { const keep = HR.month; HR.month = m; loadMonth(m); HR.month = keep; return '<div class="card empty"><span class="spin"></span> جارٍ حساب الشهر…</div>'; }
  const rows = payRows(m).filter(x => x.p.co === co && (x.net || x.base)), tot = c => rows.filter(x => (x.r.cur || 'EGP') === c).reduce((s, x) => s + x.net, 0);
  const v = P && P.byCo ? P.byCo[co] : null, hist = lastMonths(6, m).map(k => { const R = (HR.payAll || {})[k]; const b = R && R.byCo && R.byCo[co]; return { m: k, v: b ? (+b.SAR || 0) + toSar(b.EGP || 0, 'EGP') : 0, st: R ? R.status : '' }; });
  const stx = !P ? ['warn', 'لم يُعدّ بعد'] : P.status === 'approved' ? ['ok', 'معتمد'] : ['warn', 'مسودة'];
  return `<div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))"><div class="card kpi hero"><div class="l">رواتب ${esc(mLabel(m, 1))} (بالريال)</div><div class="v num">${sar(tot('SAR') + toSar(tot('EGP'), 'EGP'))}</div></div><div class="card kpi"><div class="l">حالة المسير</div><div class="v"><span class="tag ${stx[0]}">${stx[1]}</span></div></div><div class="card kpi"><div class="l">عدد الموظفين</div><div class="v">${rows.length}</div></div><div class="card kpi"><div class="l">يدخل في المصروفات</div><div class="v" style="font-size:16px">${P && P.status === 'approved' ? 'نعم — بعد الاعتماد' : 'عند اعتماد المسير'}</div></div></div>
  <div class="grid two" style="margin-top:16px"><div class="card"><h3>رواتب آخر 6 أشهر (معتمدة)</h3>${hist.map(h => bar(mLabel(h.m, 1), h.v, Math.max(1, ...hist.map(x => x.v)))).join('')}</div>
  <div class="card"><h3>إجراءات</h3><p style="color:var(--mute);margin-top:0">إعداد المسير واعتماده من صفحة الرواتب. بعد الاعتماد تظهر الرواتب تلقائيًا ضمن مصروفات الشركة والتقارير ومقارنة الخطة.</p><a class="btn" href="#payroll" data-fopenpay="${esc(m)}">فتح مسير الرواتب</a></div></div>
  <div class="card scroll" style="margin-top:16px"><h3>موظفو الشركة</h3>${rows.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>القسم</th><th>العملة</th><th>الراتب الأساسي</th><th>الصافي</th></tr></thead><tbody>${rows.map(x => `<tr><td data-l="الموظف"><b>${esc(x.p.name)}</b></td><td data-l="القسم">${esc(x.p.dep || '')}</td><td data-l="العملة">${x.r.cur === 'SAR' ? 'ريال' : 'جنيه'}</td><td data-l="الراتب الأساسي" class="num">${fmt(x.base)}</td><td data-l="الصافي" class="num"><b>${fmt(x.net)}</b></td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا موظفين بروابط مسجّلة لهذه الشركة.</div>'}</div>`;
}
function stmt(co, m) { // قائمة دخل لشهر ولمنذ بداية العام
  const all = fitems(co), y = m.slice(0, 4), mo = +m.slice(5), g = f => { const r = { in: {}, out: {} }; all.filter(f).forEach(x => { r[x.dir][x.cat] = (r[x.dir][x.cat] || 0) + x.amt; }); return r; };
  return { M: g(x => x.m === m), Y: g(x => x.m.slice(0, 4) === y && +x.m.slice(5) <= mo), P: g(x => x.m === (+y - 1) + '-' + m.slice(5)) };
}
const stSum = o => Object.values(o).reduce((a, b) => a + b, 0);
function fwRep(co) {
  const m = FIN.month, S2 = stmt(co, m), cats = dir => [...new Set([...Object.keys(S2.M[dir]), ...Object.keys(S2.Y[dir]), ...Object.keys(S2.P[dir])])].sort((a, b) => (S2.Y[dir][b] || 0) - (S2.Y[dir][a] || 0));
  const ci = cats('in'), ce = cats('out'), col = k => ['M', 'Y', 'P'].map(z => `<td class="num">${sar(S2[z][k] ?? 0)}</td>`).join('');
  const row = (n, dir, c) => `<tr><td>${esc(c)}</td>${['M', 'Y', 'P'].map(z => `<td class="num">${sar(S2[z][dir][c] || 0)}</td>`).join('')}</tr>`;
  const tot = (n, f, cls) => `<tr class="${cls || 'ttr'}"><td><b>${n}</b></td>${['M', 'Y', 'P'].map(z => `<td class="num"><b>${sar(f(S2[z]))}</b></td>`).join('')}</tr>`;
  const mg = z => { const i = stSum(S2[z].in); return i ? Math.round((i - stSum(S2[z].out)) / i * 100) + '%' : '—'; };
  const y = m.slice(0, 4), P = perf(co, y), s12 = finSeries(co, m);
  return `<div class="card scroll"><h3>قائمة الدخل <span style="display:flex;gap:8px"><button class="btn g" data-frep-exp="1" style="min-height:34px">تصدير Excel</button><button class="btn g" data-fprint="1" style="min-height:34px">طباعة / PDF</button></span></h3><table class="stack rep"><thead><tr><th>البند</th><th>${esc(mLabel(m, 1))}</th><th>منذ بداية ${y}</th><th>${esc(mLabel((+y - 1) + '-' + m.slice(5), 1))}</th></tr></thead><tbody>
  <tr class="sec2"><td colspan="4"><b>الإيرادات</b></td></tr>${ci.map(c => row('', 'in', c)).join('') || '<tr><td colspan="4" class="empty">لا إيرادات</td></tr>'}${tot('إجمالي الإيرادات', o => stSum(o.in))}
  <tr class="sec2"><td colspan="4"><b>المصروفات</b></td></tr>${ce.map(c => row('', 'out', c)).join('') || '<tr><td colspan="4" class="empty">لا مصروفات</td></tr>'}${tot('إجمالي المصروفات', o => stSum(o.out))}
  ${tot('صافي الربح', o => stSum(o.in) - stSum(o.out), 'ttr net')}<tr><td>هامش الربح</td><td class="num">${mg('M')}</td><td class="num">${mg('Y')}</td><td class="num">${mg('P')}</td></tr></tbody></table></div>
  <div class="grid two" style="margin-top:16px"><div class="card"><h3>اتجاه آخر 6 أشهر</h3>${finChart(s12)}</div><div class="card"><h3>تقرير الأداء مقابل الخطة</h3>${P.has ? `<div class="als">${P.al.map(a => `<div class="al ${a[0]}">${a[0] === 'ok' ? '✓' : '!'} ${esc(a[1])}</div>`).join('')}</div><p style="color:var(--mute);font-size:13.5px">الإيرادات الفعلية ${sar(P.inc.act)} من ${sar(P.inc.plan)} — المصروفات ${sar(P.out.act)} من ${sar(P.out.plan)} (حتى ${esc(mLabel(y + '-' + String(P.u).padStart(2, '0'), 1))}).</p>` : `<div class="empty">لا توجد خطة مالية لعام ${y}.</div>`}</div></div>`;
}
function fwPlan(co) {
  const y = fwY(), P = perf(co, y), can = lv('docs') >= 2, E = FW.pe;
  const head2 = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${can ? `<button class="btn" data-fplan-edit="1">${P.has ? 'تعديل الخطة' : 'إنشاء الخطة يدويًا'}</button><label class="btn g" style="cursor:pointer">رفع الخطة من Excel<input type="file" id="fPlanFile" accept=".xlsx,.xls,.csv" style="display:none"></label>` : ''}<button class="btn g" data-fplan-tpl="1">تنزيل نموذج الخطة</button></div>`;
  if (E) return planEditor(co, y, E);
  if (!P.has) return `<div class="card"><h3>الخطة المالية — ${y}</h3><p style="color:var(--mute)">ارفع الخطة المالية للشركة (إيرادات ومصروفات لكل شهر) ليقيس النظام الأداء الفعلي مقابلها باستمرار وينبّهك عند أي انحراف.</p>${head2}</div>`;
  const cur = planCur(co, y), pl = planLines(co, y), st = stTag(P.st), mon = i => { const k = y + '-' + String(i + 1).padStart(2, '0'), f = fitems(co).filter(x => x.m === k); return { p: pl.reduce((a, l) => a + (l.dir === 'in' ? 1 : -1) * toSar(+(l.m || [])[i] || 0, cur), 0), a: f.reduce((s, x) => s + (x.dir === 'in' ? 1 : -1) * x.amt, 0) }; };
  const ms = Array.from({ length: 12 }, (_, i) => mon(i));
  const tr = dir => P.lines.filter(l => l.dir === dir);
  return `<div class="card"><h3>الخطة المالية — ${y} <span class="tag ${st[0] === 'bad' ? 'warn' : st[0]}">${st[1]}</span></h3>${head2}
  <div class="kg"><div><span>إيرادات الفعلي / المخطط</span><b class="num">${sar(P.inc.act)}</b><small>من ${sar(P.inc.plan)} — ${P.inc.p == null ? '—' : P.inc.p + '%'}</small>${pbar(0, P.inc.p, 0)}</div><div><span>مصروفات الفعلي / المخطط</span><b class="num">${sar(P.out.act)}</b><small>من ${sar(P.out.plan)} — ${P.out.p == null ? '—' : P.out.p + '%'}</small>${pbar(0, P.out.p, 1)}</div><div><span>صافي الفعلي</span><b class="num">${sar(P.net.act)}</b><small>المخطط ${sar(P.net.plan)}</small></div><div><span>التوقع بنهاية العام</span><b class="num">${sar(P.fc.net)}</b><small>الخطة السنوية ${sar(P.net.year)}</small></div></div><div class="als">${P.al.map(a => `<div class="al ${a[0]}">${a[0] === 'ok' ? '✓' : '!'} ${esc(a[1])}</div>`).join('')}</div></div>
  <div class="card scroll" style="margin-top:16px"><h3>الفعلي مقابل المخطط حسب البند (حتى ${esc(mLabel(y + '-' + String(P.u).padStart(2, '0'), 1))})</h3><table class="stack"><thead><tr><th>البند</th><th>النوع</th><th>المخطط</th><th>الفعلي</th><th>الفرق</th><th>التحقق</th></tr></thead><tbody>
  ${[...tr('in'), ...tr('out')].map(l => { const good = l.dir === 'in' ? l.v >= 0 : l.v <= 0; return `<tr><td data-l="البند"><b>${esc(l.name)}</b></td><td data-l="النوع">${l.dir === 'in' ? 'إيراد' : 'مصروف'}</td><td data-l="المخطط" class="num">${sar(l.plan)}</td><td data-l="الفعلي" class="num">${sar(l.act)}</td><td data-l="الفرق" class="num"><b style="color:${good ? 'var(--ok)' : 'var(--bad)'}">${l.v > 0 ? '+' : ''}${sar(l.v)}</b></td><td data-l="التحقق" class="num">${l.p == null ? '—' : l.p + '%'}${pbar(0, l.p, l.dir === 'out')}</td></tr>`; }).join('')}
  ${P.ex.in || P.ex.out ? `<tr><td colspan="6" style="color:var(--mute)">حركات فعلية خارج بنود الخطة: إيرادات ${sar(P.ex.in)} — مصروفات ${sar(P.ex.out)}</td></tr>` : ''}</tbody></table></div>
  <div class="card scroll" style="margin-top:16px"><h3>صافي الربح الشهري: المخطط والفعلي</h3><table class="stack"><thead><tr><th></th>${MN.map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody><tr><td><b>المخطط</b></td>${ms.map(x => `<td class="num">${kfmt(x.p)}</td>`).join('')}</tr><tr><td><b>الفعلي</b></td>${ms.map((x, i) => `<td class="num">${i < P.u ? kfmt(x.a) : '—'}</td>`).join('')}</tr></tbody></table></div>`;
}
function planEditor(co, y, E) {
  const row = (l, i) => `<tr><td><input class="pin" data-pl="${i}:name" value="${esc(l.name)}" placeholder="اسم البند" style="min-width:150px"></td><td><select class="pin cs" data-pl="${i}:dir"><option value="in" ${l.dir === 'in' ? 'selected' : ''}>إيراد</option><option value="out" ${l.dir === 'out' ? 'selected' : ''}>مصروف</option></select></td>${MN.map((n, k) => `<td><input class="pin" inputmode="decimal" data-pl="${i}:m${k}" value="${+l.m[k] ? l.m[k] : ''}" style="width:78px"></td>`).join('')}<td><button class="btn g" data-pl-del="${i}" style="min-height:32px">حذف</button></td></tr>`;
  return `<div class="card scroll"><h3>تحرير الخطة المالية — ${y}</h3><p style="margin-top:0;color:var(--mute);font-size:13.5px">أدخل المبالغ المخططة لكل بند وشهر. اسم البند يُطابق بند الحركات الفعلية (مثل «الرواتب» و«إيجارات» و«مبيعات») ليُقارن بالفعلي تلقائيًا.</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;align-items:center"><label style="font-size:13px;color:var(--mute)">عملة الخطة <select id="plCur" style="${inp};width:auto;min-height:40px"><option value="SAR" ${E.cur === 'SAR' ? 'selected' : ''}>ريال سعودي</option><option value="EGP" ${E.cur === 'EGP' ? 'selected' : ''}>جنيه مصري</option></select></label></div>
  <table class="stack pay"><thead><tr><th>البند</th><th>النوع</th>${MN.map(n => `<th>${n}</th>`).join('')}<th></th></tr></thead><tbody>${E.lines.map(row).join('')}</tbody></table>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn g" data-pl-add="in">＋ بند إيراد</button><button class="btn g" data-pl-add="out">＋ بند مصروف</button><button class="btn" data-pl-save="1" style="margin-inline-start:auto">حفظ الخطة</button><button class="btn g" data-pl-cancel="1">إلغاء</button></div></div>`;
}
function plSync() { document.querySelectorAll('[data-pl]').forEach(el => { const [i, f] = el.dataset.pl.split(':'), l = FW.pe && FW.pe.lines[+i]; if (!l) return; if (f === 'name') l.name = el.value; else if (f === 'dir') l.dir = el.value; else l.m[+f.slice(1)] = pnum(el.value); }); const c = $('plCur'); if (c && FW.pe) FW.pe.cur = c.value; }
function plStart(co, y) { const l = planLines(co, y); FW.pe = { co, y, cur: planCur(co, y), lines: l.length ? JSON.parse(JSON.stringify(l)).map(x => ({ ...x, m: Array.from({ length: 12 }, (_, i) => +(x.m || [])[i] || 0) })) : [{ name: co === 'nabdi' ? 'عمولات الحجوزات' : 'مبيعات', dir: 'in', m: Array(12).fill(0) }, { name: 'الرواتب', dir: 'out', m: Array(12).fill(0) }, { name: 'إيجارات', dir: 'out', m: Array(12).fill(0) }] }; render(); }
async function plSave() {
  plSync(); const E = FW.pe; const lines = E.lines.filter(l => String(l.name).trim()).map(l => ({ name: String(l.name).trim(), dir: l.dir === 'out' ? 'out' : 'in', m: l.m.map(v => Math.round((+v || 0) * 100) / 100) }));
  if (!lines.length) return alertMsg('أضف بندًا واحدًا على الأقل'); if (new Set(lines.map(l => l.dir + nm(l.name))).size !== lines.length) return alertMsg('يوجد بند مكرر في الخطة');
  const id = planId(E.co, E.y), rec = { id, plan: { year: E.y, cur: E.cur, lines }, company_id: E.co, file: 'الخطة المالية ' + E.y, type: 'خطة مالية', dir: 'none', at: Date.now(), by: ME.name, done: true, total: 0, result: '{}' };
  try { await setDoc(doc(col('adm_docs'), id), rec); const i = (DC.list || []).findIndex(d => d.id === id); if (i >= 0) DC.list[i] = rec; else DC.list = [rec, ...(DC.list || [])]; FW.pe = null; audit(`حفظ الخطة المالية ${E.y} — ${coName(E.co)} (${lines.length} بندًا)`); alertMsg('حُفظت الخطة المالية', true); render(); } catch (e) { alertMsg('تعذّر الحفظ: ' + (e?.code || '')); }
}
async function plTemplate() {
  try { await loadJS(XLSX_URL); const aoa = [['البند', 'النوع', ...MN, 'ملاحظة'], ['مبيعات', 'إيراد', ...Array(12).fill(0), 'اكتب المبلغ المخطط لكل شهر'], ['الرواتب', 'مصروف', ...Array(12).fill(0), ''], ['إيجارات', 'مصروف', ...Array(12).fill(0), '']];
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 22 }, { wch: 10 }, ...Array(12).fill({ wch: 11 }), { wch: 30 }]; const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الخطة المالية'); XLSX.writeFile(wb, 'نموذج-الخطة-المالية.xlsx'); } catch (e) { alertMsg(e.message || 'تعذّر التنزيل'); }
}
async function plImport(f) {
  try { await loadJS(XLSX_URL); const wb = XLSX.read(await f.arrayBuffer()), aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
    let hi = aoa.findIndex(r => r.some(c => nm(c) === nm('البند'))); if (hi < 0) return alertMsg('لم أجد عمود «البند» في الملف. استخدم نموذج الخطة.');
    const H = aoa[hi].map(nm), ci = H.indexOf(nm('البند')), ti = H.findIndex(h => h === nm('النوع')), mi = MN.map(n => H.indexOf(nm(n))), yi = H.findIndex(h => ['الاجمالي', 'اجمالي', 'السنوي', 'الاجمالي السنوي'].includes(h)), lines = [];
    for (const r of aoa.slice(hi + 1)) { const name = String(r[ci] || '').trim(); if (!name || /^(الاجمالي|المجموع)/.test(nm(name))) continue; const t = nm(r[ti]), dir = /مصروف|تكلفه|تكاليف|out|expense/.test(t) ? 'out' : /ايراد|دخل|مبيعات|in|income/.test(t) ? 'in' : (EXP_CATS.some(c => nm(c) === nm(name)) ? 'out' : 'in');
      let m = mi.map(i => i < 0 ? 0 : pnum(r[i])); if (!m.some(v => v) && yi >= 0 && pnum(r[yi])) m = Array(12).fill(Math.round(pnum(r[yi]) / 12 * 100) / 100); lines.push({ name, dir, m }); }
    if (!lines.length) return alertMsg('لا توجد بنود في الملف'); FW.pe = { co: CO.cur, y: fwY(), cur: 'SAR', lines }; render(); alertMsg('قُرئت ' + lines.length + ' بنود — راجعها ثم احفظ الخطة', true);
  } catch (e) { alertMsg('تعذّرت قراءة الملف: ' + (e.message || '')); }
}
async function fwExport(kind, co, dir) {
  try { await loadJS(XLSX_URL); const m = FIN.month; let aoa, nmx;
    if (kind === 'rep') { const S2 = stmt(co, m), cats = d => [...new Set([...Object.keys(S2.M[d]), ...Object.keys(S2.Y[d]), ...Object.keys(S2.P[d])])]; aoa = [['قائمة الدخل — ' + coName(co), '', '', ''], ['البند', mLabel(m, 1), 'منذ بداية العام', 'نفس الشهر العام السابق'], ['الإيرادات'], ...cats('in').map(c => [c, S2.M.in[c] || 0, S2.Y.in[c] || 0, S2.P.in[c] || 0]), ['إجمالي الإيرادات', stSum(S2.M.in), stSum(S2.Y.in), stSum(S2.P.in)], ['المصروفات'], ...cats('out').map(c => [c, S2.M.out[c] || 0, S2.Y.out[c] || 0, S2.P.out[c] || 0]), ['إجمالي المصروفات', stSum(S2.M.out), stSum(S2.Y.out), stSum(S2.P.out)], ['صافي الربح', stSum(S2.M.in) - stSum(S2.M.out), stSum(S2.Y.in) - stSum(S2.Y.out), stSum(S2.P.in) - stSum(S2.P.out)]]; nmx = `قائمة-الدخل-${co}-${m}.xlsx`; }
    else { const y = fwY(), L = fitems(co).filter(x => (FW.scope === 'year' ? x.m.slice(0, 4) === y : x.m === m) && (dir === 'all' || x.dir === dir)); aoa = [['التاريخ', 'البيان', 'البند', 'النوع', 'المصدر', 'المبلغ (ر.س)'], ...L.map(x => [x.date, x.desc, x.cat, x.dir === 'in' ? 'إيراد' : 'مصروف', x.src, Math.round(x.amt * 100) / 100])]; nmx = `حركات-${co}-${FW.scope === 'year' ? y : m}.xlsx`; }
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 30 }, { wch: 28 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 14 }]; const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'تقرير'); XLSX.writeFile(wb, nmx); audit('تصدير تقرير مالي: ' + nmx); } catch (e) { alertMsg(e.message || 'تعذّر التصدير'); }
}
function coFin(co) {
  finLoad(); const s = finSeries(co, FIN.month), m = s[s.length - 1].m;
  return `${finHero(s, 'صافي ربح ' + mLabel(m, 1), '')}<div class="grid two" style="margin-top:16px"><div class="card"><h3>الإيرادات والمصروفات — آخر 6 أشهر</h3>${finChart(s)}</div><div class="card"><h3>حركات الشهر</h3>${movesList(co, m)}<a class="btn" href="#finance" style="margin-top:12px">فتح القسم المالي الكامل</a></div></div>`;
}
function head(t, p) { return `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`; }
function bar(label, n, mx) { return `<div class="bar"><span>${esc(label)}</span><div class="track"><i style="width:${mx ? n / mx * 100 : 0}%"></i></div><span class="num">${fmt(n)}</span></div>`; }

// ---------------- العرض ----------------
function render() {
  if (FW.pe) plSync();
  let k = V[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  if (lv(k) < 1) { const f = PAGES.find(p => p[0] !== 'g' && lv(p[0]) > 0); k = f ? f[0] : ''; }
  const NV = []; PAGES.forEach((p, i) => { if (p[0] === 'g') { let j = i + 1, any = false; while (j < PAGES.length && PAGES[j][0] !== 'g') { if (lv(PAGES[j][0]) > 0) any = true; j++; } if (any) NV.push(p); } else if (lv(p[0]) > 0) NV.push(p); });
  if (!k) { $('nav').innerHTML = ''; $('view').innerHTML = '<div class="card empty">لم تُمنح أي صفحة لهذا الحساب بعد. يرجى التواصل مع المدير العام.</div>'; return; }
  if (!CO.loaded) { CO.loaded = 'loading'; loadCompanies(); }
  const al = allowedCos(); if (!$('coSw')) { const d = document.createElement('div'); d.id = 'coSw'; d.className = 'cosw'; const t = document.querySelectorAll('.top .tr'); (t[t.length - 1] || document.body).prepend(d); }
  $('coSw').innerHTML = al.length > 1 ? [['all', ME.mgr ? 'كل الشركات' : 'كل شركاتي'], ...COMPANIES.filter(c => al.includes(c[0]))].map(c => `<button data-cosw="${esc(c[0])}" class="${CO.cur === c[0] ? 'on' : ''}">${esc(c[1])}</button>`).join('') : (al.length ? `<span class="tag">${esc(coName(al[0]))}</span>` : '');
  $('nav').innerHTML = NV.map(p => p[0] === 'g' ? `<div class="grp">${p[1]}</div>` : `<a href="#${p[0]}" class="${p[0] === k ? 'on' : ''}">${ic(p[2])}<span>${p[1]}</span>${p[0] === 'contracts' && S.loaded ? `<span class="cnt">${folderBuckets().slice(0, 4).reduce((a, b) => a + b[1].length, 0)}</span>` : ''}</a>`).join('');
  $('crPg').textContent = (PAGES.find(p => p[0] === k) || [])[1] || '';
  document.querySelector('.crumb small').textContent = CO.cur === 'all' ? 'كل الشركات' : coName(CO.cur);
  $('view').innerHTML = (['team', 'contracts', 'sales', 'meetings', 'settle'].includes(k) && CO.cur !== 'all' && CO.cur !== 'nabdi') ? head((PAGES.find(p => p[0] === k) || [])[1] || '', '') + `<div class="card empty">هذه الصفحة تعرض بيانات نبضي من الـCRM. اختر «نبضي» أو «كل الشركات» من الأعلى.</div>` : V[k]();
  $('side').classList.remove('open');
}
document.addEventListener('click', ev => {
  const op = ev.target.closest('[data-fopenpay]'); if (op) { HR.month = op.dataset.fopenpay; }
  const pc = ev.target.closest('[data-pyclose]'); if (pc && (pc === ev.target || pc.tagName === 'BUTTON')) { PY.imp = null; render(); return; }
  const mc = ev.target.closest('[data-fin-close]'); if (mc && (mc === ev.target || mc.tagName === 'BUTTON')) { FM.form = null; render(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.finAdd) { FM.form = { dir: 'in', co: CO.cur !== 'all' ? CO.cur : (allowedCos()[0] || 'nabdi') }; render(); return; }
  if (b.dataset.finDir) { const keep = { amt: $('fAmt')?.value, co: $('fCo')?.value, cur: $('fCur')?.value, date: $('fDate')?.value, desc: $('fDesc')?.value }; FM.form.dir = b.dataset.finDir; FM.form.co = keep.co || FM.form.co; render(); if ($('fAmt')) { $('fAmt').value = keep.amt || ''; $('fCur').value = keep.cur || 'SAR'; $('fDate').value = keep.date || cairoDate(); $('fDesc').value = keep.desc || ''; } return; }
  if (b.dataset.finSave) { finSave(); return; }
  if (b.dataset.ftab) { plSync(); FW.tab = b.dataset.ftab; FW.cv = ''; render(); return; }
  if (b.dataset.fscope) { FW.scope = b.dataset.fscope; render(); return; }
  if (b.dataset.fvoidAsk) { FW.cv = b.dataset.fvoidAsk; render(); return; }
  if (b.dataset.fvoid) { FW.cv = ''; setDocMeta(b.dataset.fvoid, { void: true, voidBy: ME.name, voidAt: Date.now() }); audit('إلغاء قيد مالي يدوي'); return; }
  if (b.dataset.ftxExp) { fwExport('tx', CO.cur, b.dataset.ftxExp); return; }
  if (b.dataset.frepExp) { fwExport('rep', CO.cur); return; }
  if (b.dataset.fprint) { window.print(); return; }
  if (b.dataset.fplanEdit) { plStart(CO.cur, fwY()); return; }
  if (b.dataset.fplanTpl) { plTemplate(); return; }
  if (b.dataset.plAdd) { plSync(); FW.pe.lines.push({ name: '', dir: b.dataset.plAdd, m: Array(12).fill(0) }); render(); return; }
  if (b.dataset.plDel !== undefined) { plSync(); FW.pe.lines.splice(+b.dataset.plDel, 1); render(); return; }
  if (b.dataset.plSave) { plSave(); return; }
  if (b.dataset.plCancel) { FW.pe = null; render(); return; }
  if (b.dataset.fmnow) { FIN.month = cairoDate().slice(0, 7); render(); return; }
  if (b.dataset.fxset) { const v = +prompt('كم جنيهًا مصريًا يساوي ريالًا سعوديًا واحدًا؟', FX.rate); if (v > 0) { FX.rate = v; try { localStorage.setItem('nabdiGwFx', v); } catch (e) {} render(); } return; }
  if (b.dataset.dep !== undefined) { S.dep = b.dataset.dep; render(); return; }
  if (b.dataset.save) { const v = String(document.querySelector(`[data-link="${b.dataset.save}"]`).value || '').trim(); if (!/^https:\/\//.test(v)) { alertMsg('يرجى لصق رابط يبدأ بـ https://'); return; } LINKS[b.dataset.save] = v; try { localStorage.setItem(LINKS_KEY, JSON.stringify(LINKS)); } catch (e) {} render(); return; }
  if (b.dataset.unlink) { delete LINKS[b.dataset.unlink]; try { localStorage.setItem(LINKS_KEY, JSON.stringify(LINKS)); } catch (e) {} render(); return; }
  if (b.dataset.stmt !== undefined) { SET.open = b.dataset.stmt; if (SET.open) svc('finance', { name: SET.open, full: true }, 'fin:' + SET.open); render(); if (SET.open) setTimeout(() => $('stmt') && $('stmt').scrollIntoView({ behavior: 'smooth' }), 50); return; }
  if (b.dataset.cosw) { CO.cur = b.dataset.cosw; try { localStorage.setItem('nabdiGwCo', CO.cur); } catch (e) {} render(); return; }
  if (b.dataset.coarch) { const c = COMPANIES.find(x => x[0] === b.dataset.coarch); if (c) saveCompany(c[0], { active: false }, `إخفاء الشركة ${c[1]}`); return; }
  if (b.id === 'stAddBtn') { HR.add = true; HR.sel = ''; render(); return; }
  if (b.id === 'stX') { HR.add = false; render(); return; }
  if (b.id === 'stDel') { stopStaff(); return; }
  if (b.dataset.dopen) { DC.cur = (DC.list || []).find(x => x.id === b.dataset.dopen) || null; render(); setTimeout(() => $('dCur') && $('dCur').scrollIntoView({ behavior: 'smooth' }), 50); return; }
  if (b.dataset.papply) { const d = (DC.list || []).find(x => x.id === b.dataset.papply); if (d) applyPayDoc(d).then(a => { alertMsg(a.ok ? 'طُبّق الملف على مسودة ' + a.m : a.msg, a.ok); render(); }).catch(e => alertMsg('تعذّر التطبيق: ' + (e?.code || e.message))); return; }
  if (b.dataset.pgo) { HR.month = b.dataset.pgo; render(); return; }
  if (b.dataset.dsend) { docDone(b.dataset.dsend, true); return; }
  if (b.dataset.ddone) { docDone(b.dataset.ddone, false); return; }
  if (b.dataset.dec) { const [id, st] = b.dataset.dec.split(':'); decide(id, st); return; }
  if (b.dataset.hsel !== undefined) { HR.add = false; HR.sel = b.dataset.hsel; render(); setTimeout(() => $('hEdit') && $('hEdit').scrollIntoView({ behavior: 'smooth' }), 50); return; }
  if (b.id === 'pSaveM') { savePay(); return; }
  if (b.id === 'pyTpl') { pyTemplate(); return; }
  if (b.id === 'pyExp') { pyExport(); return; }
  if (b.dataset.pyapply) { pyApply(); return; }
  if (b.id === 'pApprove') { savePay('approved'); return; }
  if (b.id === 'pReopen') { savePay('draft'); return; }
  if (b.dataset.retry) { const k = b.dataset.retry; delete X[k]; render(); return; }
  if (b.dataset.psel !== undefined) { P.sel = b.dataset.psel; render(); if (P.sel) $('pEdit').scrollIntoView({ behavior: 'smooth' }); return; }
  if (b.id === 'pSave') { savePerms(false); return; }
  if (b.id === 'pOff') { savePerms(true); return; }
  if (b.id === 'refBtn') { DC.list = null; if (!ME.basic) loadAll(); Object.keys(X).forEach(k => delete X[k]); RQ.mine = null; RQ.all = null; HR.map = null; HR.att = {}; if (ME.mgr) { P.list = null; P.audit = null; } return; }
  if (b.id === 'menuBtn') { $('side').classList.toggle('open'); return; }
  if (b.id === 'outBtn') { signOut(auth).finally(() => location.reload()); return; }
});
function alertMsg(m, ok) { const s = $('sync'); s.innerHTML = `<span class="tag ${ok ? 'ok' : 'bad'}">${esc(m)}</span>`; setTimeout(setSync, 3500); }
document.addEventListener('submit', ev => { const fid = ev.target.id; if (fid === 'coAdd') { ev.preventDefault(); const n = $('coN').value.trim(); if (!n) return; const id = 'c' + Date.now().toString(36); saveCompany(id, { name: n, deps: $('coD').value.split(/[,،]/).map(x => x.trim()).filter(Boolean) }, `إضافة الشركة ${n}`); return; } if (fid === 'depAdd') { ev.preventDefault(); const c = COMPANIES.find(x => x[0] === $('depC').value), n = $('depN').value.trim(); if (c && n && !(c[2] || []).includes(n)) saveCompany(c[0], { deps: [...(c[2] || []), n] }, `إضافة قسم ${n} إلى ${c[1]}`); return; } if (fid === 'stF') { ev.preventDefault(); addStaff(); return; } if (ev.target.id === 'rqF') { ev.preventDefault(); submitReq(); } else if (ev.target.id === 'hF') { ev.preventDefault(); saveHr(); } });
document.addEventListener('change', ev => { if (ev.target.id === 'dFile' && ev.target.files[0]) analyzeFile(ev.target.files[0]); });
document.addEventListener('dragover', ev => { if (ev.target.closest && ev.target.closest('#drop')) ev.preventDefault(); });
document.addEventListener('drop', ev => { if (ev.target.closest && ev.target.closest('#drop')) { ev.preventDefault(); const f = ev.dataTransfer.files[0]; if (f && !DC.busy) analyzeFile(f); } });
document.addEventListener('change', ev => { const t = ev.target; if (t.id === 'fPlanFile' && t.files[0]) { plImport(t.files[0]); t.value = ''; return; } if (t.dataset && t.dataset.fcat) { setDocMeta(t.dataset.fcat, { cat: t.value }); return; } if (t.dataset && t.dataset.fco) { if (FM.form) { FM.form.co = t.value; const a = $('fAmt'), d = $('fDesc'), dt = $('fDate'); FM.form.keep = [a.value, d.value, dt.value]; render(); const k = FM.form.keep; $('fAmt').value = k[0]; $('fDesc').value = k[1]; $('fDate').value = k[2]; } return; } if (t.dataset && t.dataset.pyot) { pySync(); const m0 = HR.month; HR.pay[m0] = { ...(HR.pay[m0] || { items: {} }), otOn: t.checked }; PY.dirty = true; render(); return; } if (t.dataset && t.dataset.pydef) { PY.imp.defCur = t.value; render(); return; } if (t.dataset && t.dataset.pymap !== undefined) { const r = PY.imp.rows[+t.dataset.pymap]; r.p = t.value ? people().find(p => p.key === t.value) || null : null; render(); return; } if (t.id === 'pyFile') { const f = t.files && t.files[0]; t.value = ''; if (f) pyRead(f); return; } if (t.dataset && t.dataset.pf) { payLive(); pyDirty(); return; } if (t.id === 'pM' && t.value) { HR.month = t.value; PY.dirty = false; PY.chg = new Set(); render(); } else if (t.id === 'fM' && t.value) { FIN.month = t.value; render(); } else if (t.dataset.dco !== undefined) setDocMeta(t.dataset.dco, { company_id: t.value }); else if (t.dataset.ddir !== undefined) setDocMeta(t.dataset.ddir, { dir: t.value }); });
document.addEventListener('input', ev => { if (ev.target.id === 'fwQ') { FW.q = ev.target.value; clearTimeout(FW.t); FW.t = setTimeout(() => { render(); const n = $('fwQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); return; } if (ev.target.id === 'setQ') { SET.q = ev.target.value; const p = ev.target.selectionStart; render(); const n = $('setQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } } });
window.addEventListener('hashchange', render);

// ---------------- الدخول ----------------
let loginEmps = [];
async function loadLoginNames() {
  try {
    const snap = await getDocs(col('employees')); loginEmps = [];
    snap.forEach(d => { const e = { ...d.data(), id: d.data().id || d.id }; if (!e.deletedAt && e.name && e.accessLevel !== 'gm') loginEmps.push(e); });
    loginEmps.sort((x, y) => String(x.name).localeCompare(String(y.name), 'ar'));
    $('lEmp').innerHTML = '<option value="">— اختر اسمك —</option>' + loginEmps.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
  } catch (e) { $('lEmp').innerHTML = '<option value="">تعذّر تحميل الأسماء</option>'; }
}
$('gBtn').onclick = async () => {
  $('lMsg').textContent = '';
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { $('lMsg').textContent = 'تعذّر الدخول بحساب Google: ' + (e.code || e.message); }
};
$('sForm').onsubmit = async ev => {
  ev.preventDefault();
  const emp = loginEmps.find(e => e.id === $('lEmp').value);
  const pin = $('lPin').value.trim().replace(/^nb-/i, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (!emp) { $('lMsg').textContent = 'يرجى اختيار الاسم أولًا'; return; }
  if (!/^\d{4,12}$/.test(pin)) { $('lMsg').textContent = 'رمز الدخول أرقام فقط'; return; }
  $('sBtn').disabled = true; $('lMsg').textContent = '';
  try { await signInWithEmailAndPassword(auth, accId(emp) + '@' + STAFF_DOMAIN, 'nb-' + pin); $('lPin').value = ''; }
  catch (e) { $('lMsg').textContent = e?.code === 'auth/too-many-requests' ? 'محاولات كثيرة غير صحيحة، يرجى المحاولة بعد قليل' : 'الاسم أو رمز الدخول غير صحيح'; }
  $('sBtn').disabled = false;
};
function showLogin(msg) { $('login').classList.remove('hidden'); $('app').classList.add('hidden'); if (msg) $('lMsg').textContent = msg; }
async function denied(msg) { try { await signOut(auth); } catch (e) {} showLogin(msg); }
function enter(name, role) {
  ME.name = name; $('login').classList.add('hidden'); $('app').classList.remove('hidden');
  $('meName').textContent = name; $('meRole').textContent = role; $('meAv').textContent = String(name || 'م').trim().slice(0, 1);
  render(); if (!ME.basic) loadAll();
}
onAuthStateChanged(auth, async user => {
  if (!user) { showLogin(); signInAnonymously(auth).catch(() => {}); return; }
  if (user.isAnonymous) { showLogin(); loadLoginNames(); return; }
  const email = String(user.email || '').toLowerCase();
  if (email === MANAGER_EMAIL) { ME.mgr = true; ME.acc = null; ME.emp = null; enter(user.displayName || 'المدير العام', 'المدير العام'); return; }
  if (email.endsWith('@' + STAFF_DOMAIN)) {
    const id = email.split('@')[0];
    let acc = null; try { const s = await getDoc(doc(col('adm_access'), id)); acc = s.exists() ? s.data() : null; } catch (e) { acc = null; }
    if (!acc || acc.active === false || !(acc.cos || []).length) {
      if (!loginEmps.length) await loadLoginNames();
      const e = loginEmps.find(x => accId(x) === id);
      ME.mgr = false; ME.acc = null; ME.basic = true; ME.emp = { id: e ? e.id : id, name: e ? e.name : '' };
      location.hash = 'myreq'; enter(e ? e.name : 'موظف', 'تقديم الطلبات'); return;
    }
    ME.mgr = false; ME.basic = false; ME.acc = acc; ME.emp = { id: acc.empId, name: acc.name };
    enter(acc.name || 'موظف', 'صلاحية ممنوحة');
    audit(`دخول ${acc.name || ''} إلى المدخل الإداري`);
    return;
  }
  await denied('هذا الحساب غير مصرّح له بدخول المدخل الإداري.');
});

document.addEventListener('input', ev => { const t = ev.target; if (t.dataset && t.dataset.pf) { payLive(); pyDirty(); } else if (t.id === 'pyQ') { PY.q = t.value; const q = nm(t.value); document.querySelectorAll('tr[data-pk]').forEach(tr => { tr.style.display = !q || tr.dataset.n.includes(q) ? '' : 'none'; }); } });
