// نماذج الاستيراد: تعبئة من بيانات الشحنة، وإظهار الناقص، ثم الطباعة أو الحفظ PDF.
// المواصفة في imp-forms-spec.js، وفيها: المفتاح نفسه يعني المعلومة نفسها في كل النماذج.
import SPEC from './imp-forms-spec.js?v=20261226a';
import { param } from './imp-rules.js?v=20261226a';
export { SPEC };
export const FORMS = SPEC.forms;
export const formById = id => FORMS.find(f => f.id === id);
export const PROD = { care: 'cosmetics', med: 'devices', cars: 'cars' };
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const d2 = v => Math.round(num(v) * 100) / 100;
export const formsFor = line => FORMS.filter(f => f.products.includes('all') || f.products.includes(PROD[line]));
export const formsAt = (line, s) => formsFor(line).filter(f => f.stage === s + 1);
// أقسام يملؤها طرف آخر على الورق، فلا تُحسب ناقصة عند المستورد
const OTHER = { broker_quote_request: ['fees', 'answers'], supplier_docs_cosmetics: ['documents'], supplier_docs_devices: ['documents'], supplier_docs_cars: ['documents'], cosmetics_authorisation_letter: ['certification'], hold_record: [], shipment_file_cover: ['product_documents'] };
export const byOther = (f, s) => (OTHER[f.id] || []).includes(s.id);

// ---------- حساب الخانات المحسوبة: جمع وضرب وأقواس وsum(قسم.عمود) ----------
export function evalExpr(src, get, sum) {
  const T = String(src).match(/sum\([\w.]+\)|[A-Za-z_]\w*|\d+(?:\.\d+)?|[+\-*/()]/g) || []; let i = 0;
  const atom = () => { const t = T[i++]; if (t === '(') { const v = add(); i++; return v; } if (t === '-') return -atom(); if (/^sum\(/.test(t)) return sum(t.slice(4, -1)); return /^\d/.test(t) ? +t : num(get(t)); };
  const mul = () => { let v = atom(); while (T[i] === '*' || T[i] === '/') { const o = T[i++], w = atom(); v = o === '*' ? v * w : w ? v / w : 0; } return v; };
  const add = () => { let v = mul(); while (T[i] === '+' || T[i] === '-') { const o = T[i++], w = mul(); v = o === '+' ? v + w : v - w; } return v; };
  return d2(add());
}
export function compute(f, v) {
  const sum = p => { const [s, c] = p.split('.'), sec = f.sections.find(z => z.id === s), D = v[s]; return Array.isArray(D) ? D.reduce((a, r) => a + num(r[c]), 0) : Object.entries(D || {}).reduce((a, [k, r]) => a + (((sec.rows || []).find(z => z.key === k) || {}).computed ? 0 : num(r[c])), 0); };
  f.sections.forEach(s => {
    if (s.kind === 'table') s.columns.filter(c => c.computed).forEach(c => (v[s.id] || []).forEach(r => { r[c.key] = evalExpr(c.computed, k => r[k], sum) || ''; }));
    if (s.kind === 'fixed_table') s.rows.filter(r => r.computed).forEach(r => { const D = v[s.id] ||= {}, c = s.columns.find(z => z.type === 'money') || s.columns[0]; (D[r.key] ||= {})[c.key] = evalExpr(r.computed, k => (D[k] || {})[c.key], sum) || ''; });
  });
  f.sections.forEach(s => (s.fields || []).filter(x => x.computed).forEach(x => { v[x.key] = evalExpr(x.computed, k => v[k], sum) || ''; }));
  return v;
}

// ---------- مصدر كل معلومة في ملف الشحنة ----------
const docOf = (x, k) => [...(x.docs || [])].reverse().find(z => z.kind === k);
const rd = (x, k, f) => { const z = docOf(x, k); return z && z.rd && has(z.rd[f]) ? z.rd[f] : ''; };
const ck = (x, id) => (x.checks || {})[id] || {};
// path: موضع المعلومة في الشحنة، فإن كانت فارغة وكُتبت في النموذج حُفظت فيه
const M = {
  supplier_name: ['x.supplier'], country_of_origin: ['x.country'], shipping_mode: ['x.mode'], incoterm: ['x.incoterm'], port_of_loading: ['x.pol'], port_of_entry: ['x.pod'], eta_date: ['x.eta'], currency: ['x.cur'],
  bl_no: ['x.blNo', x => rd(x, 'بوليصة شحن', 'bl_or_awb_no') || rd(x, 'بوليصة شحن', 'doc_no')], exchange_rate: ['x.fx', x => x.cur === 'SAR' ? 1 : ''],
  customs_declaration_no: ['k.decl'], declaration_date: ['k.declDate'], ata_date: ['k.arrDate'], customs_release_date: ['k.relDate'], container_return_date: ['k.cntRet'], warehouse_delivery_date: ['w.date']
};
const DERIVED = {
  shipment_no: x => x.no, product_category: x => PROD[x.line] || (x.line ? 'other' : ''),
  invoice_no: x => rd(x, 'فاتورة تجارية', 'doc_no'), invoice_date: x => rd(x, 'فاتورة تجارية', 'date'), container_no: x => rd(x, 'بوليصة شحن', 'container_no'),
  packages_count: x => rd(x, 'قائمة تعبئة', 'packages') || rd(x, 'بوليصة شحن', 'packages'), gross_weight_kg: x => rd(x, 'قائمة تعبئة', 'gross_weight') || rd(x, 'بوليصة شحن', 'gross_weight'),
  goods_value: (x, c) => c.calc.goods ? d2(c.calc.goods) : '', goods_description: x => (x.lines || []).map(l => l.n).filter(Boolean).join('، '),
  importer_name: (x, c) => c.info.name || c.co, importer_cr_no: (x, c) => c.info.cr, importer_address: (x, c) => c.info.addr, importer_contact_name: (x, c) => c.info.contact, importer_email: (x, c) => c.info.email,
  hs_code: x => (x.lines || []).length === 1 ? x.lines[0].hs : '', manufacturer_status_date: x => ck(x, 'v_ban').date, fasah_authorization_no: x => '',
  approval_to_ship: (x, c) => c.approved ? true : '', approval_to_ship_date: (x, c) => c.approved ? c.approvedOn : '',
  freight_cost: (x, c) => x.cur === 'SAR' ? x.freight : '', insurance_cost: (x, c) => x.cur === 'SAR' ? x.insurance : '',
  retention_until_date: (x, c) => { const d = (x.clr || {}).relDate; return d ? (+d.slice(0, 4) + param('keepYears')) + d.slice(4) : ''; },
  vehicles_matched_count: () => '', data_logger_serial_no: x => ck(x, 'm_log').ref, broker_fee: x => (x.fees || {}).clear
};
// معلومات تخص النموذج وحده، فلا تُنقل إلى نماذج أخرى
const OWN = new Set(['document_date', 'request_no', 'request_date', 'reply_due_date', 'letter_ref', 'remarks', 'claim_no', 'decision_date', 'selection_reason', 'claim_total', 'claim_description', 'claim_addressee_type', 'claim_addressee_name', 'check_result', 'vehicles_matched_count', 'vehicles_unmatched_count', 'invoice_total', 'approval_to_ship', 'approval_to_ship_date', 'certifying_authority', 'certification_no_date', 'certification_stamp']);
const get = (x, p) => { const [k, a] = p.split('.'); return ((k === 'x' ? x : k === 'k' ? x.clr : x.wh) || {})[a]; };
export function valueOf(key, x, c) {
  const m = M[key]; if (m) { const v = get(x, m[0]); if (has(v)) return v; const w = m[1] ? m[1](x) : ''; if (has(w)) return w; }
  const f = (x.facts || {})[key]; if (has(f)) return f; const d = DERIVED[key] ? DERIVED[key](x, c) : ''; return has(d) ? d : '';
}
export const trace = l => [l.bt, l.sn].filter(has).join(' / ');
const vins = x => String(x.vins || '').split(/[\s,،]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
export function rowsOf(f, s, x, c) {
  const L = x.lines || [], w = x.wh || {}, line = l => ({ product_name: l.n, barcode: l.bc, package_size: l.ps, model_no: l.md, risk_class: l.rc, electrical_spec: l.el, model_year: l.yr, quantity: l.q, unit_price: l.up, trace_no: trace(l), expiry_date: l.ex, production_expiry: [l.mf, l.ex].filter(has).join(' / '), country_of_origin: x.country, manufacturer_name: l.mk || (x.facts || {}).manufacturer_name });
  const pick = r => Object.fromEntries(s.columns.map(k => [k.key, r[k.key] === undefined || r[k.key] === null ? '' : r[k.key]]));
  const perCar = V => V.map(v => ({ vin: v, trace_no: v, product_name: (x.vm || {})[v] || (L.length === 1 ? L[0].n : ''), l: L.length === 1 ? L[0] : L.find(z => z.n && z.n === (x.vm || {})[v]) }));
  const V = x.line === 'cars' ? vins(x) : [];
  if (s.id === 'vehicles') { const iv = ((docOf(x, 'فاتورة تجارية') || {}).rd || {}).vins || [], bv = ((docOf(x, 'بوليصة شحن') || {}).rd || {}).vins || [], hit = (A, v) => A.some(z => String(z || '').toUpperCase() === v); return perCar(V).map(r => pick({ ...r, gulf_certificate_no: (r.l && r.l.reg) || ck(x, 'v_gcc').ref || '', label_checked: false, vin_lookup_checked: false, invoice_match: hit(iv, r.vin), bl_match: hit(bv, r.vin) })); }
  if (s.id === 'packages') return [];
  if (f.id === 'discrepancy_claim' && s.id === 'items') {
    const g = [...(x.forms || [])].reverse().find(z => z.k === 'goods_receipt'), price = n => (L.find(l => l.n === n) || {}).up;
    const src = g ? (g.v.items || []).map(r => ({ product_name: r.product_name, trace_no: r.trace_no, quantity_missing: Math.max(num(r.quantity_invoiced) - num(r.quantity_received), 0) || '', quantity_damaged: num(r.quantity_damaged) || '', unit_price: price(r.product_name) })) : L.map((l, i) => ({ ...line(l), quantity_missing: has((w.rec || {})[i]) ? Math.max(num(l.q) - num(w.rec[i]), 0) || '' : '', quantity_damaged: '' }));
    return src.filter(r => r.quantity_missing || r.quantity_damaged).map(pick);
  }
  const full = V.length && V.length === L.reduce((a, l) => a + num(l.q), 0) && s.columns.some(k => k.key === 'trace_no');
  if (full && ['invoice_packing_content', 'goods_receipt', 'hold_record'].includes(f.id)) return perCar(V).map(r => pick({ ...r, quantity: 1, quantity_invoiced: 1, unit_price: r.l ? r.l.up : '', storage_location: w.name }));
  return L.map((l, i) => pick({ ...line(l), quantity_invoiced: l.q, quantity_received: (w.rec || {})[i], storage_location: w.name }));
}
const DOCROW = { commercial_invoice: 'فاتورة تجارية', packing_list: 'قائمة تعبئة', bill_of_lading: 'بوليصة شحن', certificate_of_origin: 'شهادة منشأ', customs_declaration: 'إقرار جمركي', customs_payment_receipt: 'إيصال سداد', delivery_order: 'إذن تسليم' };
const CKROW = { hs_code_confirmation: 'c_hs', cosmetics_listing: 'k_coc', device_mdma: 'm_mdma', device_licences: 'm_rep', car_certificates: 'v_gcc', delivery_order: 'c_do', certificate_of_origin: 'c_coo' };
export function fixedOf(f, s, x, c) {
  const out = {}, k = c.calc, F = x.fees || {}, cl = x.clr || {};
  if (f.id === 'arrival_cost_record') {
    const A = { goods_value: k.goodsS, freight_cost: num(x.freight) + num(x.otherPre), insurance_cost: x.insurance, customs_duty: k.dutyOk ? k.duty : '', customs_service_fee: k.svc, broker_fee: F.clear, certificates_fee: F.reg, port_handling_fee: num(F.port) + num(F.insp), storage_delay_cost: F.stor, delivery_order_fee: F.do, inland_transport_fee: F.inland, other_fee: num(F.bank) + (x.ex || []).reduce((a, e) => a + num(e.a), 0), import_vat: k.dutyOk ? k.vat : '' };
    s.rows.forEach(r => { out[r.key] = { amount: num(A[r.key]) ? d2(A[r.key]) : '', receipt_no: ['customs_duty', 'customs_service_fee', 'import_vat'].includes(r.key) ? cl.custInv || '' : '', payment_date: ['customs_duty', 'customs_service_fee', 'import_vat'].includes(r.key) ? cl.paidDate || '' : '' }; }); return out;
  }
  if (f.id === 'shipment_file_cover') s.rows.forEach(r => { const z = DOCROW[r.key] && docOf(x, DOCROW[r.key]), q = CKROW[r.key] ? ck(x, CKROW[r.key]) : {}, ex = r.key === 'customs_declaration' ? [cl.decl, cl.declDate] : r.key === 'customs_payment_receipt' ? [cl.custInv, cl.paidDate] : []; if (r.key === 'goods_receipt_note') { const g = [...(x.forms || [])].reverse().find(t => t.k === 'goods_receipt'); if (g) out[r.key] = { document_no: g.v.receipt_note_no || '', document_date: g.v.warehouse_delivery_date || '', is_filed: true }; return; } if (r.key === 'car_vin_check') { const g = [...(x.forms || [])].reverse().find(t => t.k === 'vehicle_certificate_check'); if (g) out[r.key] = { document_no: x.no || '', document_date: g.v.document_date || '', is_filed: true }; return; } const no = ex[0] || (z && z.rd && z.rd.doc_no) || q.ref || '', dt = ex[1] || (z && z.rd && z.rd.date) || q.date || ''; if (no || dt || z) out[r.key] = { document_no: no, document_date: dt, is_filed: !!z }; });
  return out;
}
// يعبئ النموذج مما هو مسجل فقط. ما لا يُعرف يبقى فارغًا.
export function fill(f, x, c) {
  const v = {};
  f.sections.forEach(s => {
    if (s.kind === 'fields') s.fields.forEach(q => { v[q.key] = q.computed ? '' : OWN.has(q.key) && !DERIVED[q.key] ? '' : valueOf(q.key, x, c); });
    if (s.kind === 'table') v[s.id] = rowsOf(f, s, x, c);
    if (s.kind === 'fixed_table') v[s.id] = fixedOf(f, s, x, c);
    if (s.kind === 'checklist') s.items.forEach(i => { v[i.key] = false; });
  });
  return compute(f, v);
}
// ما كُتب في النموذج وكان ناقصًا في ملف الشحنة يُحفظ في الشحنة، فلا يُكتب مرتين. لا يُستبدل شيء مسجل.
export function writeBack(f, v, x, c) {
  const done = []; f.sections.filter(s => s.kind === 'fields').forEach(s => s.fields.forEach(q => {
    if (q.computed || OWN.has(q.key) || q.type === 'stamp' || !has(v[q.key]) || q.key === 'shipment_no' || q.key === 'product_category' || q.key === 'goods_value' || q.key === 'goods_description') return;
    if (has(valueOf(q.key, x, c))) return; const m = M[q.key];
    if (m) { const [k, a] = m[0].split('.'), o = k === 'x' ? x : k === 'k' ? (x.clr ||= {}) : (x.wh ||= { rec: {}, mv: [] }); o[a] = v[q.key]; } else (x.facts ||= {})[q.key] = v[q.key];
    done.push(q.label_ar);
  }));
  if (f.id === 'broker_quote_comparison' && has(v.selected_broker_name)) { const C = v.comparison || {}, col = ['broker_1', 'broker_2', 'broker_3'].find(b => (C.broker_name || {})[b] === v.selected_broker_name); if (col) [['broker_name', 'اسم المخلص'], ['broker_license_no', 'رقم رخصة المخلص']].forEach(([k, t]) => { const q = (C[k] || {})[col]; if (has(q) && !has((x.facts || {})[k])) { (x.facts ||= {})[k] = q; done.push(t); } }); }
  if (f.id === 'goods_receipt' && x.line !== 'cars' && (v.items || []).length === (x.lines || []).length) { const w = (x.wh ||= { rec: {}, mv: [] }); (w.rec ||= {}); let n = 0; v.items.forEach((r, i) => { if (has(r.quantity_received) && !has(w.rec[i])) { w.rec[i] = r.quantity_received; n++; } }); if (n) done.push('الكميات المستلمة'); }
  return done;
}
export function missing(f, v) {
  const out = [];
  f.sections.forEach(s => {
    if (byOther(f, s)) return;
    if (s.kind === 'fields') s.fields.forEach(q => { if (q.required && !q.computed && q.type !== 'boolean' && q.type !== 'stamp' && !has(v[q.key])) out.push([q.key, q.label_ar]); });
    if (s.kind === 'table') { const R = v[s.id] || []; if (!R.length) out.push([s.id, s.title_ar + ': لا صفوف']); s.columns.filter(q => q.required && !q.computed && q.type !== 'boolean').forEach(q => { const n = R.filter(r => !has(r[q.key])).length; if (n) out.push([s.id + '.' + q.key, `${q.label_ar} (${n} ${n > 1 ? 'صفوف' : 'صف'})`]); }); }
    if (s.kind === 'fixed_table') { let n = 0; s.rows.filter(r => r.required && !r.computed).forEach(r => s.columns.filter(q => q.required && q.type !== 'boolean').forEach(q => { if (!has(((v[s.id] || {})[r.key] || {})[q.key])) n++; })); if (n) out.push([s.id, `${s.title_ar} (${n} خانة)`]); }
  });
  return out;
}

// ---------- العرض ----------
const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = v => num(v).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(num(v)) ? 0 : 2 });
const isNum = t => ['money', 'number', 'percent'].includes(t);
const show = (q, v) => !has(v) || v === false ? '' : q.type === 'select' ? E((q.options.find(o => o.value === v) || {}).label_ar || v) : q.type === 'boolean' ? 'نعم' : isNum(q.type) && q.key !== 'model_year' ? `<bdi dir="ltr">${nf(v)}</bdi>` : `<bdi${q.type === 'date' ? ' style="white-space:nowrap;font-size:.92em"' : ''}>${E(v)}</bdi>`;
const W = (inp, q, path, v, ro) => {
  const st = `style="${inp};min-height:40px;font-size:15px;padding:7px 10px${isNum(q.type) || ['date', 'email', 'phone'].includes(q.type) ? ';direction:ltr;text-align:right' : ''}"`, a = `data-fv="${path}" ${ro ? 'disabled' : ''} aria-label="${E(q.label_ar)}"`;
  if (q.computed) return `<div data-fc="${path}" style="min-height:40px;padding:8px 10px;border-radius:9px;background:var(--line2);font-weight:700;direction:ltr;text-align:right">${has(v) ? nf(v) : ''}</div>`;
  if (q.type === 'select') return `<select ${a} ${st}><option value="">اختر</option>${q.options.map(o => `<option value="${E(o.value)}" ${o.value === v ? 'selected' : ''}>${E(o.label_ar)}</option>`).join('')}</select>`;
  if (q.type === 'boolean') return q.cell ? `<input type="checkbox" ${a} ${v === true ? 'checked' : ''} style="width:20px;height:20px">` : `<select ${a} data-bool ${st}><option value="">اختر</option><option value="1" ${v === true ? 'selected' : ''}>نعم</option><option value="0" ${v === false ? 'selected' : ''}>لا</option></select>`;
  if (q.type === 'longtext') return `<textarea ${a} rows="2" ${st}>${E(v)}</textarea>`;
  if (q.type === 'stamp') return '<div style="min-height:40px;padding:8px 10px;border:1px dashed var(--line);border-radius:9px;color:var(--mute)">يُختم على النسخة المطبوعة</div>';
  return `<input ${a} type="${q.type === 'date' ? 'date' : isNum(q.type) ? 'number' : 'text'}" ${isNum(q.type) ? 'step="any"' : ''} value="${E(v)}" ${st}>`;
};
export function editHtml(f, v, inp, ro) {
  const need = q => q.required && !q.computed && q.type !== 'boolean' ? ' <span style="color:var(--bad)" title="مطلوب">*</span>' : '';
  return f.sections.map(s => {
    const T = s.title_ar ? `<h3>${E(s.title_ar)}${byOther(f, s) ? ' <span class="tag">يملؤه الطرف الآخر</span>' : ''}</h3>` : '';
    if (s.kind === 'text') return `<div class="card" style="margin-bottom:12px"><div style="line-height:1.9">${E(s.text_ar).replace(/ (?=\d\. )/g, '<br>')}</div></div>`;
    if (s.kind === 'fields') return `<div class="card" style="margin-bottom:12px">${T}<div class="fgrid">${s.fields.map(q => `<label class="f${q.width || 4}${q.required && !q.computed && q.type !== 'boolean' && q.type !== 'stamp' && !has(v[q.key]) && !byOther(f, s) ? ' miss' : ''}" data-fk="${q.key}"><span>${E(q.label_ar)}${need(q)}${q.type === 'date' && q.key === 'document_date' && !ro ? ` <button type="button" class="btn g" style="min-height:26px;padding:0 8px;font-size:12px" data-im="ftoday:${q.key}">اليوم</button>` : ''}</span>${W(inp, q, q.key, v[q.key], ro)}</label>`).join('')}</div></div>`;
    if (s.kind === 'checklist') return `<div class="card" style="margin-bottom:12px">${T}<div class="fgrid">${s.items.map(i => `<label class="f4" style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" data-fv="${i.key}" ${v[i.key] ? 'checked' : ''} ${ro ? 'disabled' : ''} style="width:20px;height:20px;flex:none">${E(i.label_ar)}</label>`).join('')}</div></div>`;
    const cell = (q, path, val) => `<td data-l="${E(q.label_ar)}">${W(inp, { ...q, cell: 1 }, path, val, ro)}</td>`;
    if (s.kind === 'table') return `<div class="card scroll" style="margin-bottom:12px">${T.replace('</h3>', ro ? '</h3>' : ` <button class="btn g" data-im="faddr:${s.id}">+ صف</button></h3>`)}${(v[s.id] || []).length ? `<table class="stack"><thead><tr>${s.columns.map(q => `<th>${E(q.label_ar)}${need(q)}</th>`).join('')}<th></th></tr></thead><tbody>${v[s.id].map((r, i) => `<tr>${s.columns.map(q => cell(q, `${s.id}.${i}.${q.key}`, r[q.key])).join('')}<td>${ro ? '' : `<button class="btn g" data-im="fdelr:${s.id}.${i}">حذف</button>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا صفوف بعد.</div>'}</div>`;
    return `<div class="card scroll" style="margin-bottom:12px">${T}<table class="stack"><thead><tr><th>${E(s.row_label_ar)}</th>${s.columns.map(q => `<th>${E(q.label_ar)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => { const D = (v[s.id] || {})[r.key] || {}, m = s.columns.find(z => z.type === 'money') || s.columns[0]; return `<tr><td data-l="${E(s.row_label_ar)}"><b>${E(r.label_ar)}</b></td>${s.columns.map(q => cell(r.computed && q === m ? { ...q, computed: r.computed } : q, `${s.id}.${r.key}.${q.key}`, D[q.key])).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  }).join('');
}
export const EDIT_CSS = '.fgrid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px}.fgrid label{display:grid;gap:5px;align-content:space-between;font-size:13px;color:var(--mute)}.f3{grid-column:span 3}.f4{grid-column:span 4}.f6{grid-column:span 6}.f8{grid-column:span 8}.f12{grid-column:span 12}.fgrid .miss input,.fgrid .miss select,.fgrid .miss textarea{border-color:#d98a00!important;background:#fffaf0!important}@media(max-width:700px){.fgrid>label{grid-column:span 12}}';
// الصفحة المطبوعة: A4 من اليمين إلى اليسار، والإنجليزية تحت العربية في النماذج الثنائية
export const PRINT_CSS = `.fm{background:#fff;max-width:794px;margin:0 auto;padding:30px 34px;direction:rtl;text-align:right;color:#16202c;font:12px/1.5 "IBM Plex Sans Arabic",Tahoma,sans-serif;border:1px solid #d9dde6}
.fm *{box-sizing:border-box}.fm .fmh{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:2.5px solid #1f3a56;padding-bottom:9px;margin-bottom:9px}
.fm .fmh h1{font-size:18px;margin:0;color:#1f3a56}.fm .fmh h2{font-size:12px;font-weight:500;margin:2px 0 0;color:#5a6b7b;direction:ltr;text-align:right}.fm .fmh .co{font-weight:700;font-size:13px;text-align:left}.fm .fmh .co small{display:block;font-weight:400;color:#5a6b7b}
.fm .no{background:#1f3a56;color:#fff;border-radius:5px;padding:1px 9px;font-size:11px;font-weight:600;display:inline-block;margin-bottom:4px}
.fm .hint{background:#f2f5f8;border-inline-start:3px solid #1f3a56;padding:5px 10px;margin:0 0 9px;font-size:11px}.fm .hint.warn{background:#fff7e6;border-color:#d98a00}.fm .en{direction:ltr;unicode-bidi:isolate;color:#5a6b7b;font-size:10px;display:block;text-align:right}
.fm h3{font-size:12.5px;color:#1f3a56;margin:9px 0 4px}.fm h3 .en{display:inline;font-weight:400;margin-right:6px}
.fm .g{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px}.fm .c{border:1px solid #cfd7e0;border-radius:4px;padding:3px 7px 4px;min-height:36px;break-inside:avoid}.fm .c .l{font-size:10px;color:#5a6b7b}.fm .c .l .en{display:inline;font-size:9px;margin-right:5px}.fm .c .v{font-weight:600;min-height:16px;overflow-wrap:anywhere;white-space:pre-wrap}.fm .c.t .v{min-height:34px}.fm .c.s{min-height:74px}
.fm table{width:100%;border-collapse:collapse;table-layout:fixed}.fm th{background:#eaf0f5;border:1px solid #cfd7e0;padding:3px 6px;font-size:10.5px;text-align:right;color:#1f3a56;vertical-align:top}.fm th .en{font-size:9px;font-weight:400}.fm td{font-size:11.5px;border:1px solid #cfd7e0;padding:3px 6px;height:23px;overflow-wrap:anywhere;vertical-align:middle}.fm tr{break-inside:avoid}.fm thead{display:table-header-group}.fm td .en{font-size:9px}.fm tr.sum td{background:#f2f5f8;font-weight:700}
.fm .bx{display:inline-block;width:13px;height:13px;border:1.3px solid #1f3a56;border-radius:2.5px;text-align:center;line-height:10.5px;font-size:12px;font-weight:700;vertical-align:-2px}
.fm .ck{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 14px}.fm .sg{display:flex;gap:10px;margin-top:11px;break-inside:avoid}.fm .sg>div{flex:1;border:1px solid #cfd7e0;border-radius:4px;padding:6px 9px;font-size:10.5px}.fm .sg b{color:#1f3a56;font-size:11.5px}.fm .sg p{margin:7px 0 0;border-bottom:1px dotted #8b98a5;color:#5a6b7b;min-height:16px}.fm .sg p.st{border:0;min-height:26px}
.fm .ft{display:flex;justify-content:space-between;border-top:1px solid #cfd7e0;margin-top:10px;padding-top:5px;color:#5a6b7b;font-size:10px}
@media print{body.pvp,body.pvp .pvl{background:#fff!important}.fm{border:0;max-width:none;padding:0}.fm,.fm *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
const SIG = { name: ['الاسم', 'Name'], position: ['الصفة', 'Position'], signature: ['التوقيع', 'Signature'], date: ['التاريخ', 'Date'], stamp: ['الختم', 'Stamp'] };
export function printHtml(f, v, o = {}) {
  const bi = f.language === 'ar-en', en = t => bi && t ? `<span class="en">${E(t)}</span>` : '', box = t => `<span class="bx">${t === true ? '✓' : ''}</span>`;
  const sec = s => {
    const T = s.title_ar ? `<h3>${E(s.title_ar)}${en(s.title_en)}</h3>` : '';
    if (s.kind === 'text') return `<div style="margin:9px 0;font-size:12.5px;line-height:1.8">${E(s.text_ar).replace(/ (?=\d\. )/g, '<br>')}${bi && s.text_en ? `<div class="en" style="font-size:11.5px;text-align:left;margin-top:4px;color:#33424f">${E(s.text_en)}</div>` : ''}</div>`;
    if (s.kind === 'fields') return T + `<div class="g">${s.fields.map(q => `<div class="c${q.type === 'longtext' ? ' t' : q.type === 'stamp' ? ' s' : ''}" style="grid-column:span ${q.width || 4}"><div class="l">${E(q.label_ar)}${en(q.label_en)}</div><div class="v">${q.type === 'boolean' ? `${box(v[q.key])} نعم &nbsp; <span class="bx">${v[q.key] === false && !q.required ? '✓' : ''}</span> لا` : show(q, v[q.key])}</div></div>`).join('')}</div>`;
    if (s.kind === 'checklist') return T + `<div class="ck">${s.items.map(i => `<div>${box(v[i.key])} ${E(i.label_ar)}${en(i.label_en)}</div>`).join('')}</div>`;
    const tw = s.columns.reduce((a, c) => a + (c.width || 2), 0) + (s.kind === 'fixed_table' ? s.row_label_width || 4 : 0), col = w => `<col style="width:${(w / tw * 100).toFixed(2)}%">`, H = s.columns.map(q => `<th>${E(q.label_ar)}${en(q.label_en)}</th>`).join('');
    const td = (q, val) => `<td>${q.type === 'boolean' ? box(val) : show(q, val)}</td>`;
    if (s.kind === 'table') { const R = v[s.id] || [], n = Math.max(o.blank ? s.blank_rows : R.length ? 0 : s.blank_rows, 0); return T + `<table><colgroup>${s.columns.map(c => col(c.width || 2)).join('')}</colgroup><thead><tr>${H}</tr></thead><tbody>${R.map(r => `<tr>${s.columns.map(q => td(q, r[q.key])).join('')}</tr>`).join('')}${Array.from({ length: n }, () => `<tr>${s.columns.map(q => td(q, '')).join('')}</tr>`).join('')}</tbody></table>`; }
    return T + `<table><colgroup>${col(s.row_label_width || 4)}${s.columns.map(c => col(c.width || 2)).join('')}</colgroup><thead><tr><th>${E(s.row_label_ar)}${en(s.row_label_en)}</th>${H}</tr></thead><tbody>${s.rows.map(r => `<tr class="${r.computed ? 'sum' : ''}"><td>${E(r.label_ar)}${en(r.label_en)}</td>${s.columns.map(q => td(q, ((v[s.id] || {})[r.key] || {})[q.key])).join('')}</tr>`).join('')}</tbody></table>`;
  };
  const own = ['manufacturer_or_exporter', 'supplier'].includes(f.filled_by); // تُطبع على ورق الجهة الأخرى
  return `<div class="fm" lang="ar"><div class="fmh"><div><span class="no">نموذج ${f.number}</span><h1>${E(f.title_ar)}</h1>${bi ? `<h2>${E(f.title_en)}</h2>` : ''}</div>${own || !o.co ? '' : `<div class="co">${E(o.co)}${o.cr ? `<small>السجل التجاري: <bdi>${E(o.cr)}</bdi></small>` : ''}</div>`}</div>
  ${f.instruction_ar ? `<div class="hint">${E(f.instruction_ar)}${en(f.instruction_en)}</div>` : ''}${f.sections.map(sec).join('')}
  ${f.needs_review ? `<div class="hint warn" style="margin-top:9px">${E(f.review_note_ar)}${en(f.review_note_en)}</div>` : ''}${f.platform_note_ar ? `<div class="hint" style="margin-top:9px">${E(f.platform_note_ar)}</div>` : ''}
  <div class="sg">${f.signatures.map(g => `<div><b>${E(g.role_ar)}</b>${en(g.role_en)}${g.fields.map(k => `<p class="${k === 'stamp' ? 'st' : ''}">${SIG[k][0]}${bi ? ` <span class="en" style="display:inline">${SIG[k][1]}</span>` : ''}:</p>`).join('')}</div>`).join('')}</div>
  <div class="ft"><span>المرحلة: ${E(f.stage_ar || 'كل المراحل')}</span><span>${o.ref ? 'الشحنة <bdi>' + E(o.ref) + '</bdi>' : ''}</span></div></div>`;
}
