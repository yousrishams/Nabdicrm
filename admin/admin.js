// المدخل الإداري لنبضي — المرحلة الأولى
// يقرأ بيانات نبضي CRM للعرض فقط، ولا يكتب في أي مجموعة بيانات قائمة.
// يعمل بتطبيق Firebase منفصل الاسم حتى لا يؤثر على جلسة الـCRM في المتصفح نفسه.
import {
  initializeApp, getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup,
  initializeFirestore, collection, getDocs, query, where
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
  next: 'M5 12h14|m12 5 7 7-7 7'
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
const deps = () => [...new Set(S.employees.map(e => e.department || 'غير محدد'))];
const inDep = e => !S.dep || (e.department || 'غير محدد') === S.dep;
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
  const f = S.folders;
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
const PAGES = [['g', 'اليومي'], ['home', 'لوحة القيادة', 'home'], ['team', 'الفريق والحضور', 'team'], ['contracts', 'متابعة العقود', 'contracts'], ['sales', 'مسار المبيعات', 'sales'], ['g', 'الأنظمة'], ['apps', 'جميع البرامج', 'apps'], ['g', 'التطوير'], ['next', 'المراحل القادمة', 'next']];
const V = {};
const loadingCard = () => S.err ? `<div class="card empty">${esc(S.err)}</div>` : '<div class="card empty"><span class="spin"></span> جارٍ تحميل البيانات من نبضي CRM…</div>';

V.home = () => {
  if (!S.loaded) return head('لوحة القيادة', 'نظرة اليوم على فريق نبضي والعملاء والعقود.') + loadingCard();
  const em = S.employees, present = em.filter(e => { const a = attOf(e); return a && (a.status === 'working' || a.status === 'break'); }).length;
  const fb = folderBuckets(), pend = fb.slice(0, 4).reduce((a, b) => a + b[1].length, 0);
  const absent = em.filter(e => !attOf(e) && shiftStarted(e));
  const topAgents = em.map(e => [e, tasksOf(e).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return head('نبضي اليوم', `${fmt(S.tasks.length)} إجراءً مسجّلًا اليوم، و${fmt(pend)} عقدًا تحتاج متابعة.`) + `
  <div class="grid k4">
   <div class="card kpi hero"><div class="l">الحاضرون الآن</div><div class="v">${present} / ${em.length}</div><div class="d">${em.length ? Math.round(present / em.length * 100) : 0}% من الفريق</div></div>
   <div class="card kpi"><div class="l">إجراءات اليوم</div><div class="v">${fmt(S.tasks.length)}</div><div class="d">مكالمات ورسائل واجتماعات</div></div>
   <div class="card kpi"><div class="l">عقود تحتاج متابعة</div><div class="v">${fmt(pend)}</div><div class="d">من أصل ${fmt(S.folders.length)} ملف عميل</div></div>
   <div class="card kpi"><div class="l">إجمالي العملاء</div><div class="v">${fmt(S.clients.length)}</div><div class="d">في جميع مراحل البيع</div></div>
  </div>
  <div class="grid two" style="margin-top:16px">
   <div class="card"><h3>متابعة العقود <a class="tag" href="#contracts" style="text-decoration:none">التفاصيل</a></h3>${fb.map(b => bar(b[0], b[1].length, S.folders.length)).join('')}</div>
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
  const fb = folderBuckets();
  return head('متابعة العقود', 'حالة ملفات العملاء: التوقيع من الطرفين، واستلام البيانات، والرفع على المنصة.') + `
  <div class="grid k4" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${fb.map(b => `<div class="card kpi"><div class="l">${b[0]}</div><div class="v">${b[1].length}</div></div>`).join('')}</div>
  ${fb.slice(0, 4).map(b => b[1].length ? `<div class="card scroll" style="margin-top:16px"><h3>${b[0]} <span class="tag ${b[2]}">${b[1].length}</span></h3><table class="stack"><thead><tr><th>العميل</th><th>الموظف</th><th>رقم العقد</th><th>حالة العميل</th></tr></thead><tbody>${b[1].slice(0, 60).map(f => `<tr><td data-l="العميل"><b>${esc(f.centerName || f.clientName || '—')}</b></td><td data-l="الموظف">${esc(f.agent || '—')}</td><td data-l="رقم العقد">${esc(f.contractNo || '—')}</td><td data-l="حالة العميل" style="color:var(--mute)">${esc(f.clientStatus || '—')}</td></tr>`).join('')}</tbody></table>${b[1].length > 60 ? `<p style="color:var(--mute);font-size:13px">يُعرض أول 60 ملفًا من ${b[1].length}.</p>` : ''}</div>` : '').join('')}`;
};
V.sales = () => {
  if (!S.loaded) return head('مسار المبيعات', '') + loadingCard();
  const cnt = STAGES.map(s => [s, S.clients.filter(c => normStage(c.stage) === s).length]); const mx = Math.max(1, ...cnt.map(x => x[1]));
  return head('مسار المبيعات', 'توزيع جميع العملاء على مراحل البيع في نبضي CRM.') + `<div class="card">${cnt.map(([s, n]) => bar(s, n, mx)).join('')}</div>`;
};
V.apps = () => head('جميع البرامج', 'كل أنظمة العمل في مكان واحد. البرامج التي لا يظهر رابطها يمكنك إضافة رابطها مرة واحدة فيُحفظ على جهازك.') + `
  <div class="apps">${APPS.map(a => { const u = linkOf(a); return `<div class="card appc"><div class="ic">${ic(a[1])}</div><b>${a[2]}</b><p>${a[3]}</p>${u ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">فتح البرنامج</a>${!a[4] ? `<button class="btn g" data-unlink="${a[0]}">تغيير الرابط</button>` : ''}</div>` : `<input placeholder="الصق رابط البرنامج هنا" data-link="${a[0]}"><button class="btn g" data-save="${a[0]}">حفظ الرابط</button>`}</div>`; }).join('')}</div>`;
V.next = () => head('المراحل القادمة', 'هذه هي المرحلة الأولى من المنصة الموحّدة، وتعمل للقراءة فقط دون أي تعديل على بيانات العمل الحالية.') + `
  <div class="card"><h3>خطة التنفيذ</h3>
  ${[['المرحلة الأولى — المدخل الإداري', 'لوحة قيادة حية، الفريق والحضور، متابعة العقود، مسار المبيعات، وروابط جميع البرامج.', 'ok', 'متاحة الآن'],
     ['المرحلة الثانية — الصلاحيات', 'منح المحاسبين والمشرفين دخولًا للمدخل بحساباتهم في الـCRM، مع تحديد الشركات والأقسام ومستوى الصلاحية. تتطلب تحديث قواعد أمان قاعدة البيانات بعد موافقتك.', 'warn', 'التالية'],
     ['المرحلة الثالثة — نقل الأقسام', 'الموافقات، والتسويات، والموظفين والرواتب، والمستندات الذكية داخل المنصة على البيانات الحقيقية.', '', 'لاحقًا'],
     ['المرحلة الرابعة — الربط المحكم', 'ربط العقود والبوابة وحسابات المراكز وسندات الصرف ووافق، ثم واتساب ومنصات التواصل.', '', 'لاحقًا']]
    .map(x => `<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line2)"><span class="tag ${x[2]}">${x[3]}</span><div><b>${x[0]}</b><div style="color:var(--mute);font-size:13.5px">${x[1]}</div></div></div>`).join('')}</div>`;

function head(t, p) { return `<div class="ttl"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`; }
function bar(label, n, mx) { return `<div class="bar"><span>${esc(label)}</span><div class="track"><i style="width:${mx ? n / mx * 100 : 0}%"></i></div><span class="num">${fmt(n)}</span></div>`; }

// ---------------- العرض ----------------
function render() {
  const k = V[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  $('nav').innerHTML = PAGES.map(p => p[0] === 'g' ? `<div class="grp">${p[1]}</div>` : `<a href="#${p[0]}" class="${p[0] === k ? 'on' : ''}">${ic(p[2])}<span>${p[1]}</span>${p[0] === 'contracts' && S.loaded ? `<span class="cnt">${folderBuckets().slice(0, 4).reduce((a, b) => a + b[1].length, 0)}</span>` : ''}</a>`).join('');
  $('crPg').textContent = (PAGES.find(p => p[0] === k) || [])[1] || '';
  $('view').innerHTML = V[k]();
  $('side').classList.remove('open');
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.dep !== undefined) { S.dep = b.dataset.dep; render(); return; }
  if (b.dataset.save) { const v = String(document.querySelector(`[data-link="${b.dataset.save}"]`).value || '').trim(); if (!/^https:\/\//.test(v)) { alertMsg('يرجى لصق رابط يبدأ بـ https://'); return; } LINKS[b.dataset.save] = v; try { localStorage.setItem(LINKS_KEY, JSON.stringify(LINKS)); } catch (e) {} render(); return; }
  if (b.dataset.unlink) { delete LINKS[b.dataset.unlink]; try { localStorage.setItem(LINKS_KEY, JSON.stringify(LINKS)); } catch (e) {} render(); return; }
  if (b.id === 'refBtn') { loadAll(); return; }
  if (b.id === 'menuBtn') { $('side').classList.toggle('open'); return; }
  if (b.id === 'outBtn') { signOut(auth).finally(() => location.reload()); return; }
});
function alertMsg(m) { const s = $('sync'); s.innerHTML = `<span class="tag bad">${esc(m)}</span>`; setTimeout(setSync, 3500); }
window.addEventListener('hashchange', render);

// ---------------- الدخول ----------------
$('gBtn').onclick = async () => {
  $('lMsg').textContent = '';
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { $('lMsg').textContent = 'تعذّر الدخول بحساب Google: ' + (e.code || e.message); }
};
onAuthStateChanged(auth, async user => {
  if (!user) { $('login').classList.remove('hidden'); $('app').classList.add('hidden'); return; }
  if (String(user.email || '').toLowerCase() !== MANAGER_EMAIL) {
    await signOut(auth);
    $('lMsg').textContent = 'هذا الحساب غير مصرّح له بدخول المدخل الإداري.';
    return;
  }
  $('login').classList.add('hidden'); $('app').classList.remove('hidden');
  $('meName').textContent = user.displayName || 'المدير العام';
  $('meAv').textContent = String(user.displayName || 'م').trim().slice(0, 1);
  render(); loadAll();
});
