// المدخل الإداري لنبضي — المرحلة الأولى
// يقرأ بيانات نبضي CRM للعرض فقط، ولا يكتب في أي مجموعة بيانات قائمة.
// يعمل بتطبيق Firebase منفصل الاسم حتى لا يؤثر على جلسة الـCRM في المتصفح نفسه.
import {
  initializeApp, getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, signInAnonymously, signInWithEmailAndPassword,
  initializeFirestore, collection, getDocs, getDoc, setDoc, doc, query, where, getStorage, storageRef, uploadBytesResumable, getDownloadURL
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
  if (k.startsWith('f_')) k = 'finance';
  if (k.startsWith('car_')) k = 'cars';
  if (k.startsWith('hr_')) k = 'hr';
  if (k.startsWith('imp')) k = 'imp';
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
  <div class="grid two"><div class="card"><h3>شركات المجموعة (${COMPANIES.length})</h3>${COMPANIES.map(c => `<div style="padding:10px 0;border-bottom:1px solid var(--line2)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${esc(c[1])}</b><span style="display:flex;gap:6px;align-items:center"><button class="btn" data-e="csetopen:${esc(c[0])}" style="min-height:32px">🖼 الشعار والترويسة والبيانات الرسمية</button>${c[0] === 'nabdi' ? '<span class="tag">مرتبطة ببيانات الـCRM</span>' : `<button class="btn g" data-coarch="${esc(c[0])}" style="min-height:32px;color:var(--bad)">إخفاء</button>`}</span></div><div class="chips" style="margin-top:6px">${(c[2] || []).map(d => `<span class="tag">${esc(d)}</span>`).join('') || '<small style="color:var(--mute)">لا أقسام بعد</small>'}</div></div>`).join('')}</div>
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
const PAGES = [['g', 'اليومي'], ['home', 'لوحة القيادة', 'home'], ['team', 'الفريق والحضور', 'team'], ['contracts', 'متابعة العقود', 'contracts'], ['ctrapp', 'اعتماد العقود', 'contracts'], ['sales', 'مسار المبيعات', 'sales'], ['meetings', 'الاجتماعات', 'meet'], ['g', 'المالية'], ['finance', 'مالية الشركات', 'sales'], ['settle', 'تسويات مقدمي الخدمة', 'money'], ['g', 'الموارد البشرية'], ['approvals', 'مركز الموافقات', 'inbox'], ['myreq', 'طلباتي', 'req'], ['hr', 'ملفات الموظفين', 'card'], ['payroll', 'الرواتب', 'pay'], ['g', 'الأنظمة'], ['docs', 'المستندات الذكية', 'spark'], ['apps', 'جميع البرامج', 'apps'], ['g', 'الإدارة'], ['companies', 'الشركات والأقسام', 'apps'], ['perms', 'الصلاحيات والسجل', 'perms'], ['next', 'المراحل القادمة', 'next']];
const V = {};
V.companies = companiesView;
const coFin = () => `<a class="card" href="#finance" style="display:block;margin-bottom:14px;text-decoration:none;color:inherit"><b>القسم المالي</b><p style="color:var(--mute);margin:4px 0 0">لوحة المالية والمبيعات والمشتريات والتقارير والموازنة — افتح القسم المالي من القائمة الجانبية.</p></a>`;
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
const CTA = { f: 'pend', q: '', open: false };
V.ctrapp = () => {
  const lk = esc(linkOf(APPS.find(a => a[0] === 'contracts')));
  if (!X.contractsAll) svc('contractsAll');
  const box = svcBox('contractsAll');
  const clean = n => String(n || '').replace(/\s*Name\s*Taxpayer.*$/i, '').replace(/[:：]+\s*$/, '').replace(/^للمؤسسة\s*$/, '').trim();
  let body;
  if (box) body = `<div class="card">${box}</div>`;
  else {
    const all = (X.contractsAll.data.contracts || []).filter(c => byScope(c.staff)).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    const kind = c => /ملغ|مرفوض/.test(c.status || '') ? 'x' : /بانتظار|انتظار|مراجعة/.test(c.status || '') ? 'pend' : /معتمد|مكتمل/.test(c.status || '') ? 'ok' : 'other';
    const cnt = { pend: 0, ok: 0, other: 0, x: 0 }; all.forEach(c => cnt[kind(c)]++);
    const q = nm(CTA.q), list = all.filter(c => (CTA.f === 'all' || (CTA.f === 'pend' ? kind(c) === 'pend' : kind(c) === CTA.f)) && (!q || nm([c.no, c.trade, c.name, c.staff].join(' ')).includes(q))).slice(0, 80);
    const tg = c => { const k = kind(c); return `<span class="tag ${k === 'ok' ? 'ok' : k === 'x' ? '' : 'warn'}" style="white-space:nowrap${k === 'x' ? ';background:#fee2e2;color:#991b1b' : ''}">${esc(c.status || '—')}</span>`; };
    const fl = [['pend', 'تنتظر الاعتماد', cnt.pend], ['ok', 'معتمدة', cnt.ok], ['other', 'أخرى', cnt.other], ['x', 'ملغاة', cnt.x], ['all', 'الكل', all.length]];
    body = `<div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="card kpi hero"><div class="l">تنتظر اعتمادك</div><div class="v">${cnt.pend}</div></div><div class="card kpi"><div class="l">معتمدة</div><div class="v">${cnt.ok}</div></div><div class="card kpi"><div class="l">إجمالي العقود</div><div class="v">${all.length}</div></div></div>
    <div class="card scroll" style="margin-top:16px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">${fl.map(f => `<button class="btn ${CTA.f === f[0] ? '' : 'g'}" style="min-height:34px" data-ctaf="${f[0]}">${f[1]} (${f[2]})</button>`).join('')}<input id="ctaQ" placeholder="ابحث برقم العقد أو اسم المنشأة…" value="${esc(CTA.q)}" autocomplete="off" style="${inp};max-width:300px;min-height:36px;margin-inline-start:auto"></div>
    ${list.length ? `<table class="stack"><thead><tr><th>رقم العقد</th><th>المنشأة</th><th>نوع العقد</th><th>الموظف</th><th>تاريخ الإنشاء</th><th>الحالة</th></tr></thead><tbody>${list.map(c => `<tr><td data-l="رقم العقد" style="white-space:nowrap">${esc(c.no)}</td><td data-l="المنشأة"><b>${esc(clean(c.trade || c.name) || '— الاسم ناقص')}</b></td><td data-l="النوع">${esc(c.type || '—')}</td><td data-l="الموظف">${esc(c.staff || '—')}</td><td data-l="التاريخ" class="num" style="white-space:nowrap">${esc(String(c.created).slice(0, 10))}</td><td data-l="الحالة">${tg(c)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد عقود في هذا التصنيف.</div>'}</div>`;
  }
  return head('اعتماد العقود', 'قائمة العقود وحالتها. للاعتماد والختم افتح نظام العقود ثم اضغط «اعتماد وختم» على العقد.') + body + `<div class="card" style="margin-top:16px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn" data-ctaopen="1">${CTA.open ? 'إخفاء نظام الاعتماد والختم' : 'فتح نظام الاعتماد والختم هنا'}</button><a class="btn g" target="_blank" rel="noopener" href="${lk}">فتحه في صفحة مستقلة</a></div>${CTA.open ? `<div style="margin-top:14px;border:1px solid var(--line);border-radius:12px;overflow:hidden"><iframe src="${lk}" title="اعتماد العقود" allow="clipboard-write" style="width:100%;height:calc(100vh - 160px);min-height:640px;border:0;display:block"></iframe></div>` : ''}</div>`;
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
  const all = S.clients.filter(c => byScope(c.addedBy)), cl = all.filter(c => !c.closedAt); const cnt = STAGES.map(s => [s, cl.filter(c => normStage(c.stage) === s).length]); if (all.length > cl.length) cnt.push(['غير مهتم (ملف مقفول)', all.length - cl.length]); const mx = Math.max(1, ...cnt.map(x => x[1]));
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
const PERM_PAGES = [['home', 'لوحة القيادة'], ['team', 'الفريق والحضور'], ['contracts', 'متابعة العقود'], ['sales', 'مسار المبيعات'], ['meetings', 'الاجتماعات'], ['settle', 'تسويات مقدمي الخدمة'], ['approvals', 'مركز الموافقات'], ['hr', 'ملفات الموظفين'], ['payroll', 'الرواتب'], ['docs', 'المستندات الذكية'], ['finance', 'مالية الشركات'], ['cars', 'استيراد السيارات'], ['imp', 'الاستيراد والتخليص'], ['apps', 'جميع البرامج']];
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
    <table class="pm"><tbody>${PERM_PAGES.map(p => `<tr><td style="padding:6px 0">${p[1]}</td><td style="padding:6px 0"><select name="pPerm" data-k="${p[0]}">${(['approvals', 'hr', 'payroll', 'docs', 'cars', 'imp'].includes(p[0]) ? LV : LV.slice(0, 2)).map((l, i) => `<option value="${i}" ${(+((A.perms || {})[p[0]] || 0)) === i ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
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
async function aiCall(action, extra = {}) {
  const idToken = await auth.currentUser.getIdToken();
  const r = await Promise.race([fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, idToken, ...extra }) }).then(x => x.json()), new Promise((_, rej) => setTimeout(() => rej(new Error('تأخرت الخدمة في الرد، حاول مرة أخرى')), 90000))]);
  if (!r.ok) throw new Error(r.error || 'تعذّر الاتصال بالخدمة');
  return r.result;
}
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

const MTG = { open: false };
const meetTools = () => { const lk = esc(linkOf(APPS.find(a => a[0] === 'meetings'))); return `<div class="card" style="margin-bottom:16px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn" data-mtgopen="1">${MTG.open ? 'إخفاء برنامج الاجتماعات' : '+ إضافة اجتماع جديد / إنشاء رابط'}</button><a class="btn g" target="_blank" rel="noopener" href="${lk}">فتح برنامج الاجتماعات في صفحة مستقلة</a></div>${MTG.open ? `<div style="margin-top:14px;border:1px solid var(--line);border-radius:12px;overflow:hidden"><iframe src="${lk}" title="برنامج اجتماعات نبضي" allow="clipboard-write" style="width:100%;height:calc(100vh - 160px);min-height:640px;border:0;display:block"></iframe></div>` : ''}</div>`; };
const V_meetings = () => {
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

V.meetings = () => { const h = V_meetings(); const i = h.indexOf('</div></div>') + 12; return h.slice(0, i) + meetTools() + h.slice(i); };
const CTM = { m: '', f: 'all' };
function ctrReport(cs) {
  const cur = cairoDate().slice(0, 7), mon = CTM.m || cur, ym = c => String(c.created || '').slice(0, 7);
  const clean = n => String(n || '').replace(/\s*Name\s*Taxpayer.*$/i, '').replace(/[:：]+\s*$/, '').replace(/^للمؤسسة\s*$/, '').trim();
  const key = c => { const cr = String(c.crNo || '').replace(/\D/g, ''); return cr.length >= 6 ? 'cr' + cr : 'n' + clean(c.trade || c.name).replace(/\s+/g, ' '); };
  const months = [...new Set(cs.map(ym).filter(Boolean))].sort().reverse();
  const inM = mon === 'all' ? cs : cs.filter(c => ym(c) === mon);
  const first = {}; cs.slice().sort((a, b) => String(a.created).localeCompare(String(b.created))).forEach(c => { const k = key(c); if (!first[k]) first[k] = c; });
  const all = {}; cs.forEach(c => { (all[key(c)] = all[key(c)] || []).push(c); });
  const groups = {}; inM.forEach(c => { (groups[key(c)] = groups[key(c)] || []).push(c); });
  const gl = Object.entries(groups).map(([k, a]) => ({ k, a, all: all[k], isNew: mon === 'all' || ym(first[k]) === mon })).sort((x, y) => String(y.a[0].created).localeCompare(String(x.a[0].created)));
  const dupExtra = inM.length - gl.length, newCnt = gl.filter(g => g.isNew).length;
  const shown = CTM.f === 'dup' ? gl.filter(g => g.all.length > 1) : CTM.f === 'new' ? gl.filter(g => g.isNew) : gl;
  const nm = g => clean(g.a[0].trade || g.a[0].name) || clean(g.a[0].name) || '— الاسم ناقص، راجع العقد ' + g.a[0].no;
  const lbl = m => m === 'all' ? 'كل الفترات' : m;
  const chips = ['all', ...months].map(m => `<button class="btn ${m === mon ? '' : 'g'}" style="min-height:32px" data-ctm="${esc(m)}">${esc(lbl(m))}</button>`).join(' ');
  return `<div class="card scroll" style="margin-top:16px"><h3>تقرير العقود بدون تكرار <span class="tag">${esc(lbl(mon))}</span></h3>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${chips}</div>
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:12px">${[['all', 'إجمالي المنشآت بدون تكرار', gl.length, 'اعرض الكل'], ['dup', 'منشآت لها أكثر من عقد', gl.filter(g => g.all.length > 1).length, 'اعرض المكرر فقط'], ['new', 'منشآت جديدة لأول مرة', newCnt, 'اعرض الجديد فقط']].map(k => `<button class="card kpi" style="text-align:right;cursor:pointer;${CTM.f === k[0] ? 'outline:2px solid #1a8f45;' : ''}" data-ctf="${k[0]}"><div class="l">${k[1]}</div><div class="v">${k[2]}</div><div class="d">${k[3]}</div></button>`).join('')}<div class="card kpi"><div class="l">إجمالي العقود في الفترة</div><div class="v">${inM.length}</div><div class="d">منها ${dupExtra} عقد زائد عن المنشآت</div></div></div>
  ${shown.length ? `<table class="stack"><thead><tr><th>المنشأة</th><th>السجل التجاري</th><th>عدد العقود</th><th>أنواع العقود</th><th>العقود (رقم — نوع — تاريخ — حالة)</th><th>أول عقد</th><th>ملاحظة</th></tr></thead><tbody>${shown.map(g => { const n = g.all.length, types = [...new Set(g.all.map(c => c.type))].join(' + '); return `<tr><td data-l="المنشأة"><b>${esc(nm(g))}</b></td><td data-l="السجل التجاري" class="num">${esc(g.a[0].crNo || '—')}</td><td data-l="عدد العقود" class="num">${n}</td><td data-l="الأنواع">${esc(types)}</td><td data-l="الأرقام" class="num">${g.all.map(c => esc(String(c.no).replace('NB-2026-', '')) + ' (' + esc(c.type) + ' — ' + esc(String(c.created).slice(5, 10)) + ' — ' + esc(c.status) + ')').join('<br>')}</td><td data-l="أول عقد" class="num">${esc(String(g.all[0].created).slice(0, 10))}</td><td data-l="ملاحظة">${n > 1 ? '<span class="tag warn">مكرر ×' + n + '</span>' : g.isNew ? '<span class="tag">جديد</span>' : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">لا عقود في هذه الفترة.</div>'}
  <p class="muted" style="margin-top:8px">التكرار يُحسب بالسجل التجاري، وإن لم يوجد فبالاسم بعد تنظيفه. عدد العقود يشمل كل الفترات.</p></div>`;
}
function ctrSection() {
  const box = svcBox('contractsAll'); if (box) return `<div style="margin-top:16px">${box}</div>`;
  const cs = (X.contractsAll.data.contracts || []).filter(c => byScope(c.staff) && !/ملغ|مرفوض/.test(c.status || ''));
  const groups = {}; cs.forEach(c => { const k = c.status || 'غير محدد'; (groups[k] = groups[k] || []).push(c); });
  const pend = cs.filter(c => !/معتمد|اعتماد|مكتمل/.test(c.status || '') || /بانتظار|انتظار|مراجعة/.test(c.status || '')).sort((a, b) => String(b.created).localeCompare(String(a.created))).slice(0, 30);
  return ctrReport(cs) + `<div class="card scroll" style="margin-top:16px"><h3>نظام عقود الانضمام <span class="tag">${cs.length} عقدًا</span></h3>
  <div class="chips" style="margin-bottom:12px">${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<span class="tag">${esc(k)}: ${v.length}</span>`).join('')}</div>
  ${pend.length ? `<table class="stack"><thead><tr><th>رقم العقد</th><th>المنشأة</th><th>الموظف</th><th>تاريخ الإنشاء</th><th>الحالة</th><th></th></tr></thead><tbody>${pend.map(c => `<tr><td data-l="رقم العقد">${esc(c.no)}</td><td data-l="المنشأة"><b>${esc(c.trade || c.name)}</b></td><td data-l="الموظف">${esc(c.staff || '—')}</td><td data-l="تاريخ الإنشاء" class="num">${esc(String(c.created).slice(0, 10))}</td><td data-l="الحالة"><span class="tag warn">${esc(c.status || '—')}</span></td><td>${/بانتظار الاعتماد/.test(c.status || '') ? `<a class="btn g" style="min-height:34px" href="#ctrapp">مراجعة واعتماد</a>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد عقود معلّقة.</div>'}</div>`;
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
  ${ctr.length ? `<div class="card scroll" style="margin-top:16px"><h3>عقود تنتظر الاعتماد <a class="btn g" style="min-height:34px" target="_blank" rel="noopener" href="${esc(linkOf(APPS.find(a => a[0] === 'contracts')))}">فتح نظام العقود</a></h3><table class="stack"><thead><tr><th>رقم العقد</th><th>المنشأة</th><th>الموظف</th><th>التاريخ</th><th></th></tr></thead><tbody>${ctr.map(c => `<tr><td data-l="رقم العقد">${esc(c.no)}</td><td data-l="المنشأة"><b>${esc(c.trade || c.name)}</b></td><td data-l="الموظف">${esc(c.staff || '—')}</td><td data-l="التاريخ" class="num">${esc(String(c.created).slice(0, 10))}</td><td><a class="btn g" style="min-height:34px" href="#ctrapp">مراجعة واعتماد</a></td></tr>`).join('')}</tbody></table></div>` : ''}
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
    if (status === 'approved' && NG.onApproved) { try { const m = await NG.onApproved(r); if (m) extra += ' — ' + m; } catch (e) {} }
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
const FIN = { month: cairoDate().slice(0, 7), rng: null };
const IN_TYPES = ['فاتورة مبيعات'], OUT_TYPES = ['فاتورة مشتريات', 'إيصال مصروف', 'فاتورة ضريبية', 'كشف رواتب', 'مستخلص أعمال'];
const dirOf = d => d.dir || (IN_TYPES.includes(d.type) ? 'in' : OUT_TYPES.includes(d.type) ? 'out' : 'none');
const ymOf = v => { const t = String(v || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\s+/g, ''); let m = t.match(/^(\d{4})[-\/.](\d{1,2})/); if (m && +m[2] >= 1 && +m[2] <= 12) return m[1] + '-' + ('0' + m[2]).slice(-2); m = t.match(/^\d{1,2}[-\/.](\d{1,2})[-\/.](\d{4})/); if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + '-' + ('0' + m[1]).slice(-2); return ''; };
const docMonth = d => { let r = {}; try { r = JSON.parse(d.result || '{}'); } catch (e) {} return ymOf(r.date) || new Date(d.at).toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7); };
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
// حفظ الملف نفسه في التخزين (للحسابات الحقيقية فقط بحسب قواعد التخزين) وإرجاع رابطه
let STG = null;
async function uploadFile(file, folder) {
  if (file.size > 15 * 1024 * 1024) throw new Error('«' + file.name + '»: الحد الأقصى لحجم الملف 15 ميجابايت');
  const seg = s => String(s || '').replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80), path = `artifacts/${APP_ID}/gateway/${seg(folder)}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${seg(file.name)}`;
  const task = uploadBytesResumable(storageRef(STG || (STG = getStorage(app)), path), file, { contentType: file.type || 'application/octet-stream', customMetadata: { by: auth.currentUser?.uid || '' } });
  await new Promise((res, rej) => { const to = setTimeout(() => { try { task.cancel(); } catch (e) {} rej(new Error('استغرق رفع الملف وقتًا أطول من المسموح')); }, 90000); task.on('state_changed', null, e => { clearTimeout(to); rej(e); }, () => { clearTimeout(to); res(); }); });
  return { name: file.name, type: file.type || '', size: file.size, url: await getDownloadURL(task.snapshot.ref), path, at: Date.now(), by: ME.name };
}
async function aiReadFile(f, wish) {
  if (f.size > 10 * 1024 * 1024) throw new Error('«' + f.name + '»: الحد الأقصى لحجم الملف 10 ميجابايت');
  const nm = f.name.toLowerCase(), body = { action: 'analyze', fileName: f.name, wish: wish || '', companies: COMPANIES.map(c => ({ id: c[0], name: c[1] })) };
  if (/\.(xlsx|xls|csv)$/.test(nm)) { await loadJS('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); const wb = XLSX.read(await f.arrayBuffer()); let t = ''; for (const sn of wb.SheetNames.slice(0, 3)) t += '\n### ورقة: ' + sn + '\n' + XLSX.utils.sheet_to_csv(wb.Sheets[sn]).split('\n').slice(0, 300).join('\n'); body.text = t.slice(0, 60000); }
  else if (/\.(pdf|png|jpe?g|webp)$/.test(nm)) { body.data = await b64(f); body.mimeType = f.type || (nm.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'); }
  else throw new Error('«' + f.name + '»: نوع غير مدعوم. المدعوم: PDF والصور وExcel وCSV');
  body.idToken = await auth.currentUser.getIdToken();
  const r = await Promise.race([fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(x => x.json()), new Promise((_, rej) => setTimeout(() => rej(new Error('تأخر الرد على «' + f.name + '»')), 120000))]);
  if (!r.ok) throw new Error(r.error || 'تعذّر التحليل'); const res = r.result || {}; checkMath(res); return res;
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
  <div class="card scroll" style="margin-top:16px"><h3>أرشيف المستندات</h3>${DC.list.filter(d => !d.plan && !d.void && d.erp !== 'car' && (CO.cur === 'all' || d.company_id === CO.cur)).length ? `<table class="stack"><thead><tr><th>الملف</th><th>النوع</th><th>الشركة</th><th>الطرف</th><th>الإجمالي</th><th>التاريخ</th><th></th></tr></thead><tbody>${DC.list.filter(d => !d.plan && !d.void && d.erp !== 'car' && (CO.cur === 'all' || d.company_id === CO.cur)).map(d => `<tr><td data-l="الملف">${esc(d.file)}</td><td data-l="النوع">${esc(d.type || '—')}</td><td data-l="الشركة">${esc(coName(d.company_id))}</td><td data-l="الطرف">${esc(d.party || '—')}</td><td data-l="الإجمالي" class="num">${d.total ? sar(d.total) + ' ' + esc(d.currency || '') : '—'}</td><td data-l="التاريخ" class="num">${new Date(d.at).toLocaleDateString('en-CA', { timeZone: TZ })}</td><td><button class="btn g" data-dopen="${esc(d.id)}" style="min-height:34px">عرض</button>${ME.mgr ? ` <button class="btn g" data-ddel="${esc(d.id)}" style="min-height:34px;color:#b42318">إلغاء</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لم تُرفع مستندات بعد.</div>'}</div>`;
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
  const rg = !!FIN.rng, c = rg ? sumSeries(s) : s[s.length - 1], p = rg ? null : s[s.length - 2], tr = (a, b, i) => p ? trend(a, b, i) : '', mg = c.inc ? Math.round(c.net / c.inc * 100) : 0;
  return `<div class="xhero">
   <div class="xh-main"><div class="xh-l">${esc(title)}</div><div class="xh-v num">${sar(c.net)} <small>ر.س</small></div><div class="xh-d">${p ? trend(c.net, p.net) + ' <span>مقارنة بـ' + mLabel(p.m, 1) + '</span>' : '<span>إجمالي الفترة المختارة</span>'}</div>${sub ? `<div class="xh-s">${sub}</div>` : ''}</div>
   <div class="xh-k"><div class="xk"><span class="xk-l"><i style="background:#b9a3e3"></i>الإيرادات</span><b class="num">${sar(c.inc)}</b>${tr(c.inc, p && p.inc)}</div>
   <div class="xk"><span class="xk-l"><i style="background:#e7c873"></i>المصروفات</span><b class="num">${sar(c.out)}</b>${tr(c.out, p && p.out, 1)}</div>
   <div class="xk"><span class="xk-l"><i style="background:#8fe0b5"></i>هامش الربح</span><b class="num">${c.inc ? mg + '%' : '—'}</b><span class="tr0">من الإيرادات</span></div></div>
  </div>`;
}
const FM = { form: null };
function finForm() { return ERPM && ERPM.api.modalHtml ? ERPM.api.modalHtml() : ''; }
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
const addBtn = () => lv('docs') >= 2 ? `<button class="btn" data-e="open:sale">＋ فاتورة مبيعات</button><button class="btn g" data-e="open:exp">＋ مصروف</button>` : '';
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
  if (canAp) ctrWait.forEach(c => it.push(`<div class="ap"><span class="apb">عقد</span><div style="flex:1;min-width:0"><b>${esc(c.trade || c.name)}</b><small>عقد انضمام ${esc(c.no || '')} — أعدّه ${esc(c.staff || '—')}</small></div><a class="btn" style="min-height:34px" href="#ctrapp">مراجعة واعتماد</a></div>`));
  if (payReady) it.push(`<div class="ap"><span class="apb">رواتب</span><div style="flex:1"><b>مسير رواتب ${esc(mLabel(m, 1))}</b><small>أعدّه ${esc(pay.updatedBy || '—')}</small></div><a class="btn" style="min-height:34px" href="#payroll">مراجعة</a></div>`);
  const impP = NG.impPend ? NG.impPend() : null; (impP || []).forEach(r => it.push(`<div class="ap"><span class="apb">شحنة</span><div style="flex:1;min-width:0"><b>مستندات الشحنة ${esc(r.no)}</b><small>${esc(r.sup)}${r.sup ? ' — ' : ''}${r.n} مستندات — أرسلها ${esc(r.by)}</small></div><button class="btn" data-im="open:${esc(r.id)}" style="min-height:34px">مراجعة واعتماد</button></div>`));
  const impU = NG.impUrgent ? NG.impUrgent() : [], urg = impU.length ? `<div class="card"><h3>عاجل في الاستيراد <span class="tag bad">${impU.length}</span></h3>${impU.slice(0, 3).map(a => `<div style="padding:7px 0;border-bottom:1px solid var(--line2)">${esc(a.m)}</div>`).join('')}<a class="more" href="#imp_home">فتح متابعة الاستيراد${impU.length > 3 ? ` (${impU.length})` : ''}</a></div>` : '';
  if (!canAp && !canPay && lv('approvals') < 1 && !impP) return urg;
  return `${urg ? `<div style="display:grid;gap:16px">${urg}` : ''}<div class="card"><h3>بانتظار اعتمادك <span class="tag ${it.length ? 'warn' : 'ok'}">${loading && !it.length ? '…' : it.length}</span></h3>${loading && !it.length ? '<div class="empty"><span class="spin"></span> جارٍ التحميل…</div>' : it.length ? `<div class="aps">${it.slice(0, 8).join('')}</div>${it.length > 8 ? `<a href="#approvals" class="more">عرض الكل (${it.length})</a>` : ''}` : '<div class="allok">✓ لا يوجد ما ينتظر اعتمادك</div>'}</div>${urg ? '</div>' : ''}`;
}
function groupHome() {
  if (!canFin()) return head('لوحة القيادة', '') + (approvalsBlock() || '<div class="card empty">لا توجد عناصر تتطلب إجراءً منك الآن.</div>');
  finLoad();
  const s = finSeries('all', FIN.month), al = allowedCos(), cos = COMPANIES.filter(c => al.includes(c[0])), m = s[s.length - 1].m, rg = !!FIN.rng, plab = rg ? 'من ' + mLabel(s[0].m, 1) + ' إلى ' + mLabel(m, 1) : mLabel(m, 1), agg = rg ? sumSeries(s) : s[s.length - 1];
  const per = cos.map(c => [c, finSeries(c[0], FIN.month)]);
  const share = per.map(([c, x]) => [c[1], x.reduce((a, d) => a + d.inc, 0)]);
  const unpaid = X.financeAll && X.financeAll.data ? (X.financeAll.data.totals || {}).unpaid : null; if (lv('settle') > 0) svc('financeAll');
  const tot6 = s.reduce((a, d) => ({ inc: a.inc + d.inc, out: a.out + d.out }), { inc: 0, out: 0 });
  const busy = finBusy();
  return `<div class="ttl"><div><h1>لوحة القيادة</h1><p>الأداء المالي للمجموعة — ${esc(plab)}${busy ? ' <span class="spin"></span>' : ''}</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${rg ? '' : monthPick()}${rngBar()}${addBtn()}</div></div>
  ${finHero(s, 'صافي ربح المجموعة — ' + plab, `${rg ? 'إيرادات الفترة' : 'إيرادات آخر 6 أشهر'} ${kfmt(tot6.inc)} ر.س — مصروفات ${kfmt(tot6.out)} ر.س`)}
  <div class="grid two" style="margin-top:16px">
   ${approvalsBlock() || '<div></div>'}
   <div class="card"><h3>مؤشرات سريعة</h3><div class="qk">
    <div><span>${rg ? 'حجوزات نبضي في الفترة' : 'حجوزات نبضي في الشهر'}</span><b class="num">${al.includes('nabdi') && X.financeMonthly && X.financeMonthly.data ? fmt(agg.cnt) : '—'}</b></div>
    <div><span>مستحقات مقدمي الخدمة غير المسدّدة</span><b class="num">${unpaid == null ? '—' : sar(unpaid) + ' ر.س'}</b></div>
    <div><span>متوسط الإيراد الشهري</span><b class="num">${sar(tot6.inc / s.length)} ر.س</b></div>
    <div><span>أفضل شركة في الشهر</span><b>${per.length ? esc(per.slice().sort((p, q) => sumSeries(q[1].slice(rg ? 0 : -1)).net - sumSeries(p[1].slice(rg ? 0 : -1)).net)[0][0][1]) : '—'}</b></div>
   </div></div>
  </div>
  <h2 class="sec">الشركات</h2>
  <div class="cog">${per.map(([c, x]) => { const a = rg ? sumSeries(x) : x[x.length - 1], b = rg ? null : x[x.length - 2]; return `<button class="card coc" data-cosw="${esc(c[0])}">
    <div class="coh"><b>${esc(c[1])}</b><span class="cop ${!a.inc && !a.out ? 'nil' : a.net >= 0 ? 'pos' : 'neg'}">${!a.inc && !a.out ? 'لا حركة' : a.net >= 0 ? 'ربح' : 'خسارة'}</span></div>
    <div class="con num">${sar(a.net)} <small>ر.س</small></div><div class="cot">${b ? trend(a.net, b.net) : ''} <span>${rg ? 'صافي الفترة' : 'صافي الشهر'}</span></div>
    ${spark(x.map(d => d.net), a.net >= 0 ? '#1f7a4d' : '#b3261e')}
    <div class="cof"><div><span>الإيرادات</span><b class="num">${kfmt(a.inc)}</b></div><div><span>المصروفات</span><b class="num">${kfmt(a.out)}</b></div></div>
    <span class="cogo">التفاصيل ←</span></button>`; }).join('')}</div>
  <div class="grid two" style="margin-top:16px">
   <div class="card"><h3>الإيرادات والمصروفات — ${rg ? esc(plab) : 'آخر 6 أشهر'}</h3>${finChart(s)}</div>
   <div class="card"><h3>حصة كل شركة من الإيرادات</h3>${donut(share)}</div>
  </div>
  <p class="fxn" style="margin-top:12px">لمراجعة كل الحركات والقيود التفصيلية: <a href="#finance">لوحة المالية</a>.</p>
  <p class="fxn">إيرادات نبضي = العمولة قبل الضريبة من «قيود نبضي المتكامل». بقية الأرقام من المستندات والحركات المسجّلة. المبالغ بالجنيه تُحوَّل بسعر ${FX.rate} ج.م للريال <button class="lnk" data-fxset="1">تعديل</button></p>${finForm()}`;
}
function coHome() {
  if (!HR.map && (ME.mgr || (ME.acc?.sal && lv('hr') > 0))) loadHr();
  const c = COMPANIES.find(x => x[0] === CO.cur) || [CO.cur, CO.cur, []], ppl = HR.map ? people() : null;
  if (!canFin()) return head(esc(c[1]), '') + '<div class="card empty">لم تُمنح صلاحية الاطلاع على البيانات المالية.</div>';
  return V.finance();
}
// ================= ربط النظام المالي المتكامل (erp.js) =================
const canPayRead = () => ME.mgr || (ME.acc?.sal && lv('payroll') >= 1);
async function loadPayAll() { if (HR.payAll || HR.payAllBusy) return; HR.payAllBusy = 1; try { const s = await getDocs(col('adm_payroll')); HR.payAll = {}; s.forEach(d => { HR.payAll[d.id] = d.data(); }); } catch (e) { HR.payAll = {}; } render(); }
let ERPM = null, HRSAM = null;
function fitems(co) { return ERPM ? ERPM.api.items(co) : []; }
function finMonth(co, m) {
  const L = fitems(co).filter(x => x.m === m), inc = L.filter(x => x.dir === 'in').reduce((a, x) => a + x.amt, 0), out = L.filter(x => x.dir === 'out').reduce((a, x) => a + x.amt, 0), nbr = L.find(x => x.id === 'nb_' + m);
  return { m, inc, out, net: inc - out, cnt: nbr ? nbr.cnt : 0, nab: nbr ? nbr.amt : 0 };
}
const rngMonths = () => { const r = FIN.rng; if (!r) return null; const a = []; let [y, m] = r.from.split('-').map(Number); const [y2, m2] = r.to.split('-').map(Number); while ((y < y2 || (y === y2 && m <= m2)) && a.length < 60) { a.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } } return a.length ? a : null; };
const finSeries = (co, end) => (rngMonths() || lastMonths(6, end)).map(m => finMonth(co, m));
const sumSeries = s => s.reduce((a, d) => ({ inc: a.inc + d.inc, out: a.out + d.out, net: a.net + d.net, cnt: a.cnt + d.cnt, nab: a.nab + d.nab }), { inc: 0, out: 0, net: 0, cnt: 0, nab: 0 });
const rngBar = () => `<span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span style="color:var(--mute);font-size:13px">من</span><input id="fRF" type="month" value="${FIN.rng ? FIN.rng.from : FIN.month}" style="${inp};width:auto;min-height:42px"><span style="color:var(--mute);font-size:13px">إلى</span><input id="fRT" type="month" value="${FIN.rng ? FIN.rng.to : FIN.month}" style="${inp};width:auto;min-height:42px">${FIN.rng ? '<button class="btn g" data-frclr="1">إلغاء الفترة</button>' : ''}</span>`;
function head(t, p) { return `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`; }
function bar(label, n, mx) { return `<div class="bar"><span>${esc(label)}</span><div class="track"><i style="width:${mx ? n / mx * 100 : 0}%"></i></div><span class="num">${fmt(n)}</span></div>`; }

// ---------------- العرض ----------------
function render() {
  if (NG.onBeforeRender) NG.onBeforeRender();
  let k = V[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  if (lv(k) < 1) { const f = PAGES.find(p => p[0] !== 'g' && lv(p[0]) > 0); k = f ? f[0] : ''; }
  const NV = []; PAGES.forEach((p, i) => { if (p[0] === 'g') { let j = i + 1, any = false; while (j < PAGES.length && PAGES[j][0] !== 'g') { if (lv(PAGES[j][0]) > 0) any = true; j++; } if (any) NV.push(p); } else if (p[0] === 'sub') { const nx = PAGES[i + 1]; if (nx && nx[0] !== 'g' && nx[0] !== 'sub' && lv(nx[0]) > 0) NV.push(p); } else if (lv(p[0]) > 0) NV.push(p); });
  if (!k) { $('nav').innerHTML = ''; $('view').innerHTML = '<div class="card empty">لم تُمنح أي صفحة لهذا الحساب بعد. يرجى التواصل مع المدير العام.</div>'; return; }
  if (!CO.loaded) { CO.loaded = 'loading'; loadCompanies(); }
  const al = allowedCos(); if (!$('coSw')) { const d = document.createElement('div'); d.id = 'coSw'; d.className = 'cosw'; const t = document.querySelectorAll('.top .tr'); (t[t.length - 1] || document.body).prepend(d); }
  $('coSw').innerHTML = al.length > 1 ? [['all', ME.mgr ? 'كل الشركات' : 'كل شركاتي'], ...COMPANIES.filter(c => al.includes(c[0]))].map(c => `<button data-cosw="${esc(c[0])}" class="${CO.cur === c[0] ? 'on' : ''}">${esc(c[1])}</button>`).join('') : (al.length ? `<span class="tag">${esc(coName(al[0]))}</span>` : '');
  let gname = '', actG = ''; NV.forEach(p => { if (p[0] === 'g') gname = p[1]; else if (p[0] === k) actG = gname; });
  const openG = NAVSEL && NV.some(p => p[0] === 'g' && p[1] === NAVSEL) ? NAVSEL : actG, NV2 = []; let curG = '';
  NV.forEach((p, i) => { if (p[0] === 'g') { curG = p[1]; let n = 0; for (let j = i + 1; j < NV.length && NV[j][0] !== 'g'; j++) if (NV[j][0] !== 'sub') n++; NV2.push([p, curG === openG, n]); } else if (curG === openG) NV2.push([p, true]); });
  $('nav').innerHTML = NV2.map(([p, o, n]) => p[0] === 'g' ? `<div class="grp" data-grp="${esc(p[1])}" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;${o ? 'opacity:1;color:#fff' : ''}">${p[1]}<span style="opacity:.7;font-size:10px">${o ? '▾' : '◂ ' + n}</span></div>` : p[0] === 'sub' ? `<div style="font-size:10.5px;opacity:.5;padding:10px 14px 2px;font-weight:600">${p[1]}</div>` : `<a href="#${p[0]}" class="${p[0] === k ? 'on' : ''}">${ic(p[2])}<span>${p[1]}</span>${p[0] === 'contracts' && S.loaded ? `<span class="cnt">${folderBuckets().slice(0, 4).reduce((a, b) => a + b[1].length, 0)}</span>` : ''}</a>`).join('');
  $('crPg').textContent = (PAGES.find(p => p[0] === k) || [])[1] || '';
  document.querySelector('.crumb small').textContent = CO.cur === 'all' ? 'كل الشركات' : coName(CO.cur);
  $('view').innerHTML = (['team', 'contracts', 'sales', 'meetings', 'settle'].includes(k) && CO.cur !== 'all' && CO.cur !== 'nabdi') ? head((PAGES.find(p => p[0] === k) || [])[1] || '', '') + `<div class="card empty">هذه الصفحة تعرض بيانات نبضي من الـCRM. اختر «نبضي» أو «كل الشركات» من الأعلى.</div>` : V[k]();
  $('side').classList.remove('open');
}
let NAVSEL = null;
window.addEventListener('hashchange', () => { NAVSEL = null; });
document.addEventListener('click', ev => {
  const gh = ev.target.closest('[data-grp]'); if (gh) { NAVSEL = NAVSEL === gh.dataset.grp ? '__none' : gh.dataset.grp; render(); return; }
  const op = ev.target.closest('[data-fopenpay]'); if (op) { HR.month = op.dataset.fopenpay; }
  const pc = ev.target.closest('[data-pyclose]'); if (pc && (pc === ev.target || pc.tagName === 'BUTTON')) { PY.imp = null; render(); return; }
  const mc = ev.target.closest('[data-fin-close]'); if (mc && (mc === ev.target || mc.tagName === 'BUTTON')) { FM.form = null; render(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.ctf !== undefined) { CTM.f = b.dataset.ctf; render(); return; }
  if (b.dataset.ctaf) { CTA.f = b.dataset.ctaf; render(); return; }
  if (b.dataset.mtgopen) { MTG.open = !MTG.open; render(); return; }
  if (b.dataset.ctaopen) { CTA.open = !CTA.open; render(); return; }
  if (b.dataset.ctm !== undefined) { CTM.m = b.dataset.ctm; render(); return; }
  if (b.dataset.finAdd) { FM.form = { dir: 'in', co: CO.cur !== 'all' ? CO.cur : (allowedCos()[0] || 'nabdi') }; render(); return; }
  if (b.dataset.finDir) { const keep = { amt: $('fAmt')?.value, co: $('fCo')?.value, cur: $('fCur')?.value, date: $('fDate')?.value, desc: $('fDesc')?.value }; FM.form.dir = b.dataset.finDir; FM.form.co = keep.co || FM.form.co; render(); if ($('fAmt')) { $('fAmt').value = keep.amt || ''; $('fCur').value = keep.cur || 'SAR'; $('fDate').value = keep.date || cairoDate(); $('fDesc').value = keep.desc || ''; } return; }
  if (b.dataset.finSave) { finSave(); return; }
  if (b.dataset.frclr) { FIN.rng = null; render(); return; }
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
  if (b.dataset.ddel) { const d = (DC.list || []).find(x => x.id === b.dataset.ddel); if (!d || !ME.mgr) return; if (!confirm('إلغاء هذا المستند؟ سيُخفى من الأرشيف ومن الأرقام المالية.')) return; (async () => { try { const up = { ...d, void: true, voidBy: ME.name, voidAt: Date.now() }; await setDoc(doc(col('adm_docs'), d.id), up); Object.assign(d, up); if (DC.cur && DC.cur.id === d.id) DC.cur = null; audit('إلغاء مستند ' + (d.file || d.id)); alertMsg('أُلغي المستند', true); render(); } catch (e) { alertMsg('تعذّر الإلغاء: ' + (e?.code || '')); } })(); return; }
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
  if (b.id === 'refBtn') { DC.list = null; if (!ME.basic) loadAll(); Object.keys(X).forEach(k => delete X[k]); RQ.mine = null; RQ.all = null; HR.map = null; HR.att = {}; if (ME.mgr) { P.list = null; P.audit = null; } if (NG.impRefresh) NG.impRefresh(); return; }
  if (b.id === 'menuBtn') { $('side').classList.toggle('open'); return; }
  if (b.id === 'outBtn') { signOut(auth).finally(() => location.reload()); return; }
});
function alertMsg(m, ok) { const s = $('sync'); s.innerHTML = `<span class="tag ${ok ? 'ok' : 'bad'}">${esc(m)}</span>`; setTimeout(setSync, 3500); }
document.addEventListener('submit', ev => { const fid = ev.target.id; if (fid === 'coAdd') { ev.preventDefault(); const n = $('coN').value.trim(); if (!n) return; const id = 'c' + Date.now().toString(36); saveCompany(id, { name: n, deps: $('coD').value.split(/[,،]/).map(x => x.trim()).filter(Boolean) }, `إضافة الشركة ${n}`); return; } if (fid === 'depAdd') { ev.preventDefault(); const c = COMPANIES.find(x => x[0] === $('depC').value), n = $('depN').value.trim(); if (c && n && !(c[2] || []).includes(n)) saveCompany(c[0], { deps: [...(c[2] || []), n] }, `إضافة قسم ${n} إلى ${c[1]}`); return; } if (fid === 'stF') { ev.preventDefault(); addStaff(); return; } if (ev.target.id === 'rqF') { ev.preventDefault(); submitReq(); } else if (ev.target.id === 'hF') { ev.preventDefault(); saveHr(); } });
document.addEventListener('change', ev => { if (ev.target.id === 'dFile' && ev.target.files[0]) analyzeFile(ev.target.files[0]); });
document.addEventListener('dragover', ev => { if (ev.target.closest && ev.target.closest('#drop')) ev.preventDefault(); });
document.addEventListener('drop', ev => { if (ev.target.closest && ev.target.closest('#drop')) { ev.preventDefault(); const f = ev.dataTransfer.files[0]; if (f && !DC.busy) analyzeFile(f); } });
document.addEventListener('change', ev => { const t = ev.target; if (t.dataset && t.dataset.pyot) { pySync(); const m0 = HR.month; HR.pay[m0] = { ...(HR.pay[m0] || { items: {} }), otOn: t.checked }; PY.dirty = true; render(); return; } if (t.dataset && t.dataset.pydef) { PY.imp.defCur = t.value; render(); return; } if (t.dataset && t.dataset.pymap !== undefined) { const r = PY.imp.rows[+t.dataset.pymap]; r.p = t.value ? people().find(p => p.key === t.value) || null : null; render(); return; } if (t.id === 'pyFile') { const f = t.files && t.files[0]; t.value = ''; if (f) pyRead(f); return; } if (t.dataset && t.dataset.pf) { payLive(); pyDirty(); return; } if (t.id === 'pM' && t.value) { HR.month = t.value; PY.dirty = false; PY.chg = new Set(); render(); } else if (t.id === 'fRF' || t.id === 'fRT') { const f = document.getElementById('fRF').value, t2 = document.getElementById('fRT').value; if (f && t2 && f <= t2) { FIN.rng = { from: f, to: t2 }; render(); } else alertMsg('تحقق من الشهرين'); } else if (t.id === 'fM' && t.value) { FIN.rng = null; FIN.month = t.value; render(); } else if (t.dataset.dco !== undefined) setDocMeta(t.dataset.dco, { company_id: t.value }); else if (t.dataset.ddir !== undefined) setDocMeta(t.dataset.ddir, { dir: t.value }); });
document.addEventListener('input', ev => { if (ev.target.id === 'ctaQ') { CTA.q = ev.target.value; const p = ev.target.selectionStart; render(); const n = $('ctaQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } return; } if (ev.target.id === 'setQ') { SET.q = ev.target.value; const p = ev.target.selectionStart; render(); const n = $('setQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } } });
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
const NG = { app, aiRead: aiReadFile, upload: uploadFile, ai: aiCall, b64,
  get ME() { return ME; }, get CO() { return CO; }, get FIN() { return FIN; }, get FX() { return FX; }, get HR() { return HR; }, get X() { return X; }, get DC() { return DC; }, get COMPANIES() { return COMPANIES; }, V, PAGES,
  esc, sar, fmt, kfmt, inp, $, mLabel, lastMonths, coName, toSar, nm, pnum, cairoDate, lv, allowedCos, dirOf, render: () => render(), alertMsg: (m, ok) => alertMsg(m, ok), audit: w => audit(w),
  setDoc, doc, col, getDocs, loadJS, XLSX_URL, svc, aiCall, transcribe: async (blob, hints) => { const { blobToBase64 } = await import('./stt.js?v=20261216d'); const r = await aiCall('transcribe', { audio: await blobToBase64(blob), mime: blob.type, hints: hints || [] }); return r.text; }, voiceOk: () => lv('meetings') >= 2 && !$('app').classList.contains('hidden'), meName: () => ME.name, onMeetingCreated: () => { delete X.meetingsAll; render(); }, finLoad, finBusy, finSeries, finChart, donut, bar, monthPick, canPayRead, loadPayAll, people: () => people(), loadHr: () => loadHr(), onApproved: null, onBeforeRender: null
};
HRSAM = await import('./hrsa.js?v=20261215n'); HRSAM.init(NG);
ERPM = await import('./erp.js?v=20261221d'); ERPM.init(NG);
try { NG.erp = ERPM.api; const CARSM = await import('./cars.js?v=20261221d'); CARSM.init(NG); } catch (e) { console.warn('cars', e); }
try { const IMPM = await import('./imp.js?v=20261226b'); IMPM.init(NG); } catch (e) { console.warn('imp', e); }
try { const VOICEM = await import('./voice.js?v=20261216d'); VOICEM.init(NG); } catch (e) { console.warn('voice', e); }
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
