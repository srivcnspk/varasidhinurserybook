'use strict';
/* ---------- small helpers ---------- */
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
class Raw { constructor(s) { this.s = s } toString() { return this.s } }
const raw = s => new Raw(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(out).join('') : v instanceof Raw ? v.s : esc(v);
const h = (s, ...v) => raw(s.reduce((a, x, i) => a + x + (i < v.length ? out(v[i]) : ''), ''));
const N = v => Number(v) || 0, sum = (a, f) => a.reduce((t, x) => t + N(f(x)), 0);
const num = v => N(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const inr = v => (N(v) < 0 ? '-' : '') + '₹' + Math.abs(N(v)).toLocaleString('en-IN', { minimumFractionDigits: N(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const dt = d => d ? d.slice(0, 10).split('-').reverse().join('-') : '';
const days = (a, b = today()) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const fyOf = d => { const y = +d.slice(0, 4) - (+d.slice(5, 7) < 4 ? 1 : 0); return String(y % 100).padStart(2, '0') + '-' + String((y + 1) % 100).padStart(2, '0') };
const pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '';
const store = { get(k) { try { return JSON.parse(localStorage.getItem('nurserybook:' + k)) } catch { return null } }, set(k, v) { try { localStorage.setItem('nurserybook:' + k, JSON.stringify(v)) } catch { } } };
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2800) };
function words(n) {
  n = Math.round(Math.abs(n)); if (!n) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const w = x => x < 20 ? a[x] : x < 100 ? (b[x / 10 | 0] + ' ' + a[x % 10]).trim() : x < 1000 ? (a[x / 100 | 0] + ' Hundred ' + w(x % 100)).trim() : x < 1e5 ? (w(x / 1e3 | 0) + ' Thousand ' + w(x % 1e3)).trim() : x < 1e7 ? (w(x / 1e5 | 0) + ' Lakh ' + w(x % 1e5)).trim() : (w(Math.floor(x / 1e7)) + ' Crore ' + w(x % 1e7)).trim();
  return w(n);
}

/* ---------- database ---------- */
let sb, conn, me = {}, M = {};
// Data Operator 1, Load Generator 2, Owner 3, Master 4: each can do the work of those before it
const lv = () => ({ operator: 1, loader: 2, owner: 3, master: 4 }[me.role] || 0), canEntry = () => lv() >= 1, canSales = () => lv() >= 2, canOwn = () => lv() >= 3, master = () => lv() === 4;
function plain(e) {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m)) return 'Your access level cannot do this. Ask the Master user.';
  if (e?.code === '23503') return 'This is used in other entries, so it cannot be deleted. Delete those entries first.';
  if (e?.code === '23505') return 'This already exists. Check the name, month or batch.';
  if (e?.code === '23514') return 'Some values are not allowed. Check the numbers and the required boxes.';
  if (/failed to fetch|network|load failed/i.test(m)) return 'No internet connection. Nothing was saved. Try again.';
  if (/schema cache|does not exist/i.test(m)) return 'The database is not set up yet. Run the setup file in Supabase first.';
  if (/invalid login/i.test(m)) return 'The email or password is wrong.';
  return m;
}
const ok = r => { if (r.error) throw r.error; return r.data };
const PK = { v_places: ['location_id', 'planting_id'], v_ready: ['clone_id'], v_balances: ['who', 'pid'], v_ledger: ['date', 'tbl', 'rid', 'who', 'pid'], v_customer_trays: ['party_id', 'tray_type_id'], attendance: ['date', 'worker_id'], v_work: ['date', 'step', 'k'], dc_rates: ['dc_line_id'] };
// Reads all matching rows, 1000 at a time
async function get(t, o = {}) {
  const res = []; const max = o.limit || Infinity;
  for (let from = 0; ; from += 1000) {
    let q = sb.from(t).select('*');
    for (const [k, v] of Object.entries(o.eq || {})) q = q.eq(k, v);
    if (o.in) q = q.in(o.in[0], o.in[1]);
    if (o.isNull) q = q.is(o.isNull, null);
    if (o.from) q = q.gte(o.dateCol || 'date', o.from);
    if (o.to) q = q.lte(o.dateCol || 'date', o.to);
    for (const [k, asc] of o.order || []) q = q.order(k, { ascending: asc });
    for (const k of PK[t] || ['id']) if (!(o.order || []).some(x => x[0] === k)) q = q.order(k, { ascending: !o.desc });
    const n = Math.min(1000, max - res.length);
    const d = ok(await q.range(from, from + n - 1)); res.push(...d);
    if (d.length < n || res.length >= max) return res;
  }
}
const one = async (t, id) => (await get(t, { eq: { id }, limit: 1 }))[0];
const save = async (t, row, kids = {}) => ok(await sb.rpc('save_entry', { p_table: t, p_row: clean(row), p_kids: Object.fromEntries(Object.entries(kids).map(([k, v]) => [k, v.map(clean)])) }));
const clean = r => Object.fromEntries(Object.entries(r).filter(([k]) => k[0] !== '_').map(([k, v]) => [k, v === '' || v === undefined ? null : v]));
async function remove(t, id, back) {
  const re = t === 'closings'; if (!confirm(re ? 'Reopen this batch? The scrapped count and the trays emptied at closing will be removed.' : 'Delete this entry? This cannot be undone.')) return;
  try { const d = ok(await sb.from(t).delete().eq('id', id).select()); if (!d.length) throw Error('Only the Master user can delete.'); toast(re ? 'Reopened' : 'Deleted'); await masters(); if (back) location.hash = back; if (!back || location.hash === back) route() } catch (e) { alert(plain(e)) }
}
let mAt = 0;
async function masters() {
  mAt = Date.now();
  const t = ['clones', 'tray_types', 'locations', 'materials', 'parties', 'workers', 'profiles', 'vehicles'];
  const [s, ...r] = await Promise.all([get('settings'), ...t.map(x => get(x))]);
  M = { s: s[0] || {} }; t.forEach((k, i) => { M[k] = r[i]; if (k === 'vehicles') r[i].forEach(x => x.name = x.number); M[k + '_'] = new Map(r[i].map(x => [x.id, x])) });
  const nat = (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }); ['clones', 'locations', 'parties', 'workers', 'materials', 'vehicles'].forEach(k => M[k].sort(nat));
}
const nm = (t, id) => M[t + '_']?.get(id)?.name || '';
const by = id => id ? (M.profiles_.get(id)?.name || 'Removed user') : '';
const live = (t, f = () => true, keep) => M[t].filter(x => (x.active || x.id === keep) && f(x)).map(x => [x.id, x.name]);
const KIND = { mist: 'Mist chamber', hardening: 'Hardening chamber', bed: 'Open nursery' };
const STAGE = { mist: 'In mist chamber', hardening: 'In hardening', bed: 'In open nursery', closed: 'Closed' };

/* ---------- forms ---------- */
// spec: {title, v, fields(v), groups(v), hook(v,key,row,group), summary(v), save(v), saveLabel}
function openForm(spec) {
  return new Promise(resolve => {
    const v = spec.v || {}, d = document.createElement('dialog'); let dirty = false, busy = false;
    document.body.append(d);
    const groups = () => (spec.groups ? spec.groups(v) : []).filter(Boolean);
    const field = (f, p, row) => {
      const val = row[f.k] ?? '', a = h`data-p="${p}" ${f.req ? raw('required') : ''}`; let c;
      if (f.type === 'select') c = h`<select ${a}><option value="">${f.ph || 'Select'}</option>${f.opts.map(o => h`<option value="${o[0]}" ${String(o[0]) === String(val) ? raw('selected') : ''}>${o[1]}</option>`)}${f.add ? h`<option value="__add">+ Add new</option>` : ''}</select>`;
      else if (f.type === 'textarea') c = h`<textarea ${a} rows="3">${val}</textarea>`;
      else if (f.type === 'check') c = h`<input type="checkbox" ${a} ${val ? raw('checked') : ''}>`;
      else if (f.type === 'number') c = h`<input type="number" inputmode="decimal" step="${f.int ? 1 : 'any'}" min="${f.min ?? 0}" ${a} value="${val}" placeholder="${f.ph || ''}">`;
      else c = h`<input type="${f.type || 'text'}" ${a} value="${val}" placeholder="${f.ph || ''}">`;
      return h`<label class="f ${f.wide ? 'w' : ''}"><span>${f.label}</span>${c}${f.hint ? h`<small>${f.hint}</small>` : ''}</label>`;
    };
    const fs = (l, pre, row) => l.filter(Boolean).map(f => field(f, pre + f.k, row));
    const draw = () => {
      const top = $('.db', d)?.scrollTop || 0;
      d.innerHTML = h`<form novalidate><div class="dh"><h1>${spec.title}</h1><button type="button" class="x" data-close>Close</button></div><div class="db"><div class="grid">${fs(spec.fields(v), '', v)}</div>
      ${groups().map(g => h`<h2>${g.label}</h2>${g.hint ? h`<p class="soft small" style="margin-top:0">${g.hint}</p>` : ''}${(v[g.k] ||= []).map((r, i) => h`<div class="line">${g.title ? h`<p style="margin:0 0 8px"><b>${g.title(r)}</b></p>` : ''}<div class="grid">${fs(g.fields(r, v), g.k + '.' + i + '.', r)}</div>${g.fixed ? '' : h`<button type="button" class="x" data-del="${g.k}.${i}">Remove</button>`}</div>`)}${g.fixed ? '' : h`<button type="button" class="btn alt" data-add="${g.k}">${g.add}</button>`}`)}${spec.tail ? h`${spec.tailLabel ? h`<h2>${spec.tailLabel}</h2>` : raw('<br>')}<div class="grid">${fs(spec.tail(v), '', v)}</div>` : ''}
      </div><div class="df"><div class="sum"></div><p class="err" role="alert" hidden></p><button class="btn">${spec.saveLabel || 'Save'}</button></div></form>`.s;
      $('.db', d).scrollTop = top; summary();
    };
    const summary = () => { $('.sum', d).innerHTML = spec.summary ? out(spec.summary(v)) : '' };
    const at = p => { const [a, i, k] = p.split('.'); return k ? [v[a][i], k, a] : [v, a, null] };
    const defs = p => { const [r, k, g] = at(p); const l = g ? groups().find(x => x.k === g).fields(r, v) : [...spec.fields(v), ...(spec.tail ? spec.tail(v) : [])]; return l.filter(Boolean).find(f => f.k === k) };
    const sync = () => { $$('[data-p]', d).forEach(e => { if (e === document.activeElement || e.type === 'checkbox') return; const [r, k] = at(e.dataset.p); const x = String(r[k] ?? ''); if (e.value !== x) e.value = x }); summary() };
    const read = e => { const f = defs(e.dataset.p); if (e.type === 'checkbox') return e.checked; if (e.value === '') return ''; if (f.type === 'number') return Number(e.value); if (f.type === 'select') { const o = f.opts.find(o => String(o[0]) === e.value); return o ? o[0] : '' } return e.value };
    const err = m => { const e = $('.err', d); e.textContent = m; e.hidden = !m };
    d.addEventListener('input', async e => {
      const p = e.target.dataset.p; if (!p || e.target.tagName === 'SELECT') return; dirty = true; err('');
      const [r, k, g] = at(p); r[k] = read(e.target); await spec.hook?.(v, k, r, g); if (e.target.type === 'checkbox') draw(); else sync();
    });
    d.addEventListener('change', async e => {
      const p = e.target.dataset.p; if (!p || e.target.tagName !== 'SELECT') return; dirty = true; err('');
      const [r, k, g] = at(p);
      if (e.target.value === '__add') { const id = await defs(p).add(r, v); if (id) r[k] = id; else { draw(); return } } else r[k] = read(e.target);
      try { await spec.hook?.(v, k, r, g) } catch (x) { err(plain(x)) } draw();
    });
    const close = x => { d.close(); d.remove(); resolve(x) };
    const quit = () => { if (!busy && (!dirty || confirm('Close without saving?'))) close(null) };
    d.addEventListener('cancel', e => { e.preventDefault(); quit() });
    d.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('close' in b.dataset) quit();
      if (b.dataset.add) { const g = groups().find(x => x.k === b.dataset.add); v[g.k].push(g.blank ? g.blank(v) : {}); dirty = true; spec.hook?.(v, null, null, g.k); draw() }
      if (b.dataset.del) { const [k, i] = b.dataset.del.split('.'); v[k].splice(i, 1); dirty = true; spec.hook?.(v, null, null, k); draw() }
    });
    d.addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const bad = $$('[data-p]', d).find(x => !x.checkValidity());
      if (bad) { bad.focus(); return err(`Check "${$('span', bad.closest('.f')).textContent}": ${bad.validity.valueMissing ? 'this is needed.' : bad.validity.rangeUnderflow ? 'the number is too small.' : 'the value is not correct.'}`) }
      const g = groups().find(g => v[g.k].length < (g.min || 0)); if (g) return err(`Add at least one line under "${g.label}".`);
      busy = true; const b = $('.df .btn', d); b.disabled = true; b.textContent = 'Saving…';
      try { const id = await spec.save(v); if (id === false) throw Error(''); await masters(); toast('Saved'); close(id ?? true); if (!$('dialog')) route() }
      catch (x) { err(plain(x)); busy = false; b.disabled = false; b.textContent = spec.saveLabel || 'Save' }
    });
    draw(); d.showModal();
  });
}
const F = (k, label, x = {}) => ({ k, label, ...x }), DATE = { k: 'date', label: 'Date', type: 'date', req: 1 }, NOTE = F('notes', 'Notes', { wide: 1 });
const num0 = { type: 'number' }, int = { type: 'number', int: 1 };

/* ---------- people ---------- */
const PARTY = { supplier: 'supplier', customer: 'customer', source: 'other nursery or person', transporter: 'vehicle owner' };
const partyForm = (kind, v) => openForm({
  title: (v ? 'Edit ' : 'New ') + PARTY[kind], v: { ...(v || { kind }) },
  fields: () => [F('name', 'Name', { req: 1, wide: 1 }), F('phone', 'Phone', { type: 'tel' }), kind === 'customer' ? F('customer_type', 'Type', { type: 'select', opts: [['Private', 'Private'], ['Government', 'Government'], ['Company', 'Company']] }) : kind === 'supplier' ? F('supplies', 'What they supply', { ph: 'Coppices, trays' }) : F('gstin', 'GSTIN'),
  F('address', kind === 'supplier' ? 'Village and address' : 'Address', { type: 'textarea', wide: 1 }), kind === 'customer' && F('gstin', 'GSTIN'), NOTE, v && master() && F('active', 'Show in lists', { type: 'check' })],
  save: x => save('parties', x)
});
const workerForm = (v, preset = {}) => openForm({
  title: v ? 'Edit ' + (v.type === 'driver' ? 'driver' : 'worker') : preset.type === 'driver' ? 'New driver' : 'New worker', v: { ...(v || { type: 'piece', is_leader: false, ...preset }) },
  fields: x => [F('name', 'Name', { req: 1, wide: 1 }), F('phone', 'Phone', { type: 'tel' }), F('type', 'Worker type', { type: 'select', req: 1, opts: [['regular', 'Regular (salary)'], ['piece', 'Piece rate'], ['driver', 'Driver']] }),
  x.type === 'regular' && F('salary', 'Monthly salary', num0), x.type !== 'driver' && F('is_leader', 'Group leader', { type: 'check' }), x.type !== 'driver' && !x.is_leader && F('leader_id', 'Member of group', { type: 'select', ph: 'No group', opts: live('workers', w => w.is_leader && w.id !== x.id, x.leader_id) }), v && master() && F('active', 'Show in lists', { type: 'check' })],
  save: x => save('workers', { ...x, salary: x.type === 'regular' ? N(x.salary) : 0, is_leader: x.type !== 'driver' && !!x.is_leader, leader_id: x.is_leader || x.type === 'driver' ? null : x.leader_id })
});
const addWorker = lead => (r, v) => workerForm(null, lead ? { is_leader: true } : { leader_id: v.leader_id });

/* ---------- purchases ---------- */
const PK_NAME = { coppice: 'Coppices', chemical: 'Chemicals', pith: 'Coconut pith', tray: 'Trays', other: 'Other material' };
const loadName = p => `C${p.id}, ${nm('clones', p.clone_id)}, ${p.supplier_id ? nm('parties', p.supplier_id) : 'own ' + (p.plot || 'plantation')}, ${dt(p.date)}`;
async function purchaseForm(v) {
  return openForm({
    title: v ? 'Edit purchase' : 'New purchase', v: v ? { ...v, _own: v.pay_mode === 'own' ? 'own' : 'buy' } : { date: today(), kind: 'coppice', _own: 'buy', pay_mode: 'piece' },
    fields: x => {
      const c = x.kind === 'coppice', own = c && x._own === 'own', piece = c && x.pay_mode === 'piece' && !own;
      return [DATE, F('kind', 'Item', { type: 'select', req: 1, opts: Object.entries(PK_NAME) }),
      c && F('_own', 'Coppices from', { type: 'select', req: 1, wide: 1, opts: [['buy', 'Outside person'], ['own', 'Own mother plantation']] }),
      own && F('plot', 'Plantation or plot', { req: 1, wide: 1 }),
      !own && F('supplier_id', 'Supplier', { type: 'select', req: 1, wide: 1, opts: live('parties', p => p.kind === 'supplier', x.supplier_id), add: () => partyForm('supplier') }),
      c && F('clone_id', 'Clone', { type: 'select', req: 1, opts: live('clones', undefined, x.clone_id), hint: M.clones.length ? '' : 'Master user adds clones under More.' }),
      c && !own && F('pay_mode', 'Payment', { type: 'select', req: 1, opts: [['piece', 'Piece rate'], ['bulk', 'Bulk, per truck']] }),
      x.kind === 'tray' && F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, x.tray_type_id) }),
      !c && x.kind !== 'tray' && F('material_id', 'Material', { type: 'select', req: 1, opts: live('materials', m => m.kind === x.kind, x.material_id), hint: 'Master user adds materials under More.' }),
      !own && !piece && F('qty', c ? 'Number of trucks' : x.kind === 'tray' ? 'Number of trays' : 'Quantity' + (x.material_id ? ` (${M.materials_.get(x.material_id)?.unit})` : ''), { ...num0, req: 1 }),
      !own && F('rate', piece ? 'Rate per plant' : c ? 'Rate per truck' : 'Rate', { ...num0, req: piece }),
      !own && !piece && F('amount', 'Amount', { ...num0, req: 1 }), F('transport', 'Transport cost', { ...num0, hint: 'For your record. Not added to the supplier\'s account.' }),
      F('vehicle_no', 'Vehicle number'), !own && F('bill_no', 'Supplier bill number'), NOTE]
    },
    hook: async (x, k) => {
      if (k === 'kind') { x.pay_mode = x.kind === 'coppice' ? 'piece' : 'fixed'; x.material_id = x.kind === 'pith' ? M.materials.find(m => m.kind === 'pith')?.id : ''; x.tray_type_id = x.kind === 'tray' ? M.tray_types[0]?.id : ''; x.rate = x.qty = x.amount = '' }
      if (['kind', 'supplier_id', 'pay_mode', 'material_id'].includes(k) && x.supplier_id && !v) {
        const eq = { supplier_id: x.supplier_id, kind: x.kind, pay_mode: x.pay_mode }; if (x.material_id && x.kind !== 'coppice') eq.material_id = x.material_id;
        const l = (await get('purchases', { eq, desc: 1, limit: 1 }))[0]; if (l && l.rate) x.rate = l.rate
      }
      if (['qty', 'rate', 'supplier_id'].includes(k) && x.qty && x.rate) x.amount = Math.round(x.qty * x.rate * 100) / 100;
    },
    summary: x => x.kind === 'coppice' && x._own !== 'own' && x.pay_mode === 'piece' ? 'The amount is calculated after planting: plants planted x rate.' : x.amount ? h`Amount <b>${inr(x.amount)}</b>` : '',
    save: x => {
      const c = x.kind === 'coppice', own = c && x._own === 'own', piece = c && x.pay_mode === 'piece';
      return save('purchases', { ...x, pay_mode: own ? 'own' : c ? x.pay_mode : 'fixed', supplier_id: own ? null : x.supplier_id, plot: own ? x.plot : null, clone_id: c ? x.clone_id : null, material_id: c || x.kind === 'tray' ? null : x.material_id, tray_type_id: x.kind === 'tray' ? x.tray_type_id : null, qty: own || piece ? null : x.qty, rate: own ? null : x.rate, amount: own || piece ? null : x.amount })
    }
  })
}

/* ---------- worker lines used by planting and grading ---------- */
const holes = id => N(M.tray_types_.get(id)?.holes);
const lastRate = async (t, tray, basis) => (await get(t, { eq: { tray_type_id: tray, basis }, desc: 1, limit: 1 }))[0]?.rate;
const blankLine = g => v => { const l = v[g].at(-1); return { worker_id: '', tray_type_id: l?.tray_type_id || M.tray_types[0]?.id, trays: '', plants: '', rate: l?.rate ?? '' } };
async function lineHook(v, k, r, g, table) {
  if (k === 'leader_id' && !v[table].some(l => l.trays || l.plants)) {
    const mem = M.workers.filter(w => w.active && (w.leader_id === v.leader_id || w.id === v.leader_id)); const b = blankLine(table)(v);
    v[table] = mem.map(w => ({ ...b, worker_id: w.id }));
  }
  if (g === table && r && ['trays', 'tray_type_id'].includes(k)) r.plants = r.trays ? r.trays * holes(r.tray_type_id) : '';
  if (g === table && r && k === 'rate') v[table].forEach(l => { if (l !== r && l.tray_type_id === r.tray_type_id && !l._own) l.rate = r.rate }), r._own = 1;
  if (k === 'basis' || k === 'tray_type_id' || k === 'leader_id') { for (const l of k === 'tray_type_id' ? [r] : v[table]) { if (l.worker_id !== undefined || k === 'basis') { const x = await lastRate(table, l.tray_type_id, v.basis); l.rate = x ?? ''; } } }
}
const pay = v => l => (v.basis === 'tray' ? N(l.trays) : N(l.plants)) * N(l.rate);
const basisF = F('basis', 'Payment is', { type: 'select', req: 1, opts: [['plant', 'Per plant'], ['tray', 'Per tray']] });
const leaderF = v => F('leader_id', 'Group leader', { type: 'select', req: 1, wide: 1, opts: live('workers', w => w.is_leader, v.leader_id), add: addWorker(true), hint: 'The full payment goes to the leader\'s account.' });

/* ---------- planting ---------- */
async function plantingForm(id) {
  let v = { date: today(), basis: 'plant', planting_lines: [], planting_chambers: [{}] };
  if (id) { const [b, l, c] = await Promise.all([one('plantings', id), get('planting_lines', { eq: { planting_id: id } }), get('planting_chambers', { eq: { planting_id: id } })]); v = { ...b, load_id: b.load_id ?? 'old', basis: l[0]?.basis || 'plant', planting_lines: l, planting_chambers: c.map(x => ({ ...x, _own: 1 })) } }
  const [loads, places, trays] = await Promise.all([get('v_loads', { desc: 1, limit: 60 }), get('v_places'), get('v_trays')]);
  if (id && v.load_id !== 'old' && !loads.some(l => l.id === v.load_id)) loads.push(await one('v_loads', v.load_id));
  const used = {}; places.forEach(p => { if (p.planting_id !== id) used[p.location_id] = N(used[p.location_id]) + p.trays });
  const free = l => l.capacity ? l.capacity - N(used[l.id]) : null; const total = () => sum(v.planting_lines, l => l.trays);
  return openForm({
    title: id ? `Edit planting B${id}` : 'New planting', v,
    fields: x => [DATE, F('load_id', 'Coppice load', { type: 'select', req: 1, wide: 1, opts: [...loads.map(l => [l.id, loadName(l)]), ...(canEntry() ? [['old', 'Running batch, planted before using this app']] : [])] }),
    x.load_id === 'old' && F('clone_id', 'Clone', { type: 'select', req: 1, wide: 1, opts: live('clones', undefined, x.clone_id) }), ...(x.load_id === 'old' ? [] : [leaderF(x), basisF]), NOTE],
    groups: x => { const old = x.load_id === 'old'; return [{ k: 'planting_lines', label: old ? 'Trays in this batch' : 'Workers', min: 1, add: old ? 'Add tray type' : 'Add worker', blank: blankLine('planting_lines'), hint: old ? 'Enter the original planting date above, so the days are counted correctly.' : '',
      fields: r => [!old && F('worker_id', 'Worker', { type: 'select', req: 1, opts: live('workers', undefined, r.worker_id), add: addWorker() }), F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, r.tray_type_id) }), F('trays', 'Trays', { ...int, req: 1, min: 1 }), F('plants', 'Plants', { ...int, req: 1, min: 1 }), !old && F('rate', x.basis === 'tray' ? 'Rate per tray' : 'Rate per plant', { ...num0, req: 1 })] },
    { k: 'planting_chambers', label: old ? 'Where the trays are now' : 'Mist chambers', min: 1, add: 'Add chamber', fields: r => [F('location_id', 'Chamber', { type: 'select', req: 1, opts: M.locations.filter(l => (l.active || l.id === r.location_id) && (old || l.kind === 'mist')).map(l => [l.id, l.name + (free(l) == null ? '' : ` (${num(free(l))} free)`)]), hint: M.locations.length ? '' : 'Master user adds chambers under More.' }), F('trays', 'Trays', { ...int, req: 1, min: 1 })] }] },
    hook: async (x, k, r, g) => {
      if (k === 'load_id' && x.load_id !== 'old') x.clone_id = loads.find(l => l.id === x.load_id)?.clone_id;
      if (k === 'load_id' && x.load_id === 'old' && !x.planting_lines.length) x.planting_lines.push(blankLine('planting_lines')(x));
      await lineHook(x, k, r, g, 'planting_lines'); if (g === 'planting_chambers' && k === 'trays') r._own = 1;
      const c = x.planting_chambers; if (g !== 'planting_chambers' && c.length === 1 && !c[0]._own) c[0].trays = total() || '';
    },
    summary: x => {
      const placed = sum(x.planting_chambers, c => c.trays), need = {}, w = []; x.planting_lines.forEach(l => need[l.tray_type_id] = N(need[l.tray_type_id]) + N(l.trays));
      if (total() !== placed) w.push(`${num(placed)} trays placed, ${num(total())} planted. These must match.`);
      x.planting_chambers.forEach(c => { const l = M.locations_.get(c.location_id); if (l && free(l) != null && N(c.trays) > free(l)) w.push(`${l.name} has space for only ${num(free(l))} trays.`) });
      if (!id && x.load_id !== 'old') trays.forEach(t => { if (N(need[t.id]) > t.empty) w.push(`Only ${num(t.empty)} empty trays (${t.name}) in stock.`) });
      return h`<b>${num(total())}</b> trays, <b>${num(sum(x.planting_lines, l => l.plants))}</b> plants${x.load_id === 'old' ? '' : h`, pay <b>${inr(sum(x.planting_lines, pay(x)))}</b>`}${w.map(t => h`<div class="warn">${t}</div>`)}`
    },
    save: async x => {
      const old = x.load_id === 'old'; const nid = await save('plantings', { id: x.id, date: x.date, load_id: old ? null : x.load_id, clone_id: x.clone_id, leader_id: old ? null : x.leader_id, notes: x.notes },
        { planting_lines: x.planting_lines.map(l => ({ worker_id: old ? null : l.worker_id, tray_type_id: l.tray_type_id, trays: l.trays, plants: l.plants, rate: old ? 0 : l.rate, basis: x.basis })), planting_chambers: x.planting_chambers.map(c => ({ location_id: c.location_id, trays: c.trays })) });
      if (!id) location.hash = '#/batch/' + nid; return nid
    }
  })
}

/* ---------- shifting ---------- */
async function shiftForm(id, fromId) {
  const places = await get('v_places'); let v = { date: today(), from_id: '', basis: 'chamber', chambers: 1, rate: '', shift_lines: [] };
  if (id) { const [s, l] = await Promise.all([one('shifts', id), get('shift_lines', { eq: { shift_id: id } })]); v = { ...s, shift_lines: l } }
  const batches = new Map((await get('v_batches', { isNull: 'closed_on' })).map(b => [b.id, b])); const here = x => places.filter(p => p.location_id === x);
  const next = f => { const k = M.locations_.get(f)?.kind; return M.locations.filter(l => l.active && l.id !== f && (k === 'mist' ? l.kind !== 'mist' : k === 'hardening' ? l.kind !== 'mist' : l.kind === 'bed')).sort((a, b) => (a.kind === 'bed') - (b.kind === 'bed')) };
  const fill = x => { x.shift_lines = here(x.from_id).map(p => ({ planting_id: p.planting_id, to_id: '', trays: p.trays })) };
  if (fromId) { v.from_id = fromId; fill(v) }
  return openForm({
    title: id ? 'Edit shifting' : 'Shift trays', v,
    fields: x => [DATE, F('from_id', 'Shift from', { type: 'select', req: 1, opts: M.locations.filter(l => here(l.id).length || l.id === x.from_id).map(l => [l.id, `${l.name} (${num(sum(here(l.id), p => p.trays))} trays)`]) }), leaderF(x), F('basis', 'Payment is', { type: 'select', req: 1, opts: [['chamber', 'Per chamber'], ['tray', 'Per tray']] }), x.basis === 'chamber' && F('chambers', 'Chambers', { ...num0, req: 1 }), F('rate', x.basis === 'tray' ? 'Rate per tray' : 'Rate per chamber', { ...num0, req: 1 }), NOTE],
    groups: x => [{ k: 'shift_lines', label: 'Trays moved', min: 1, add: 'Add line', hint: 'To send one batch to two places, add a line and divide the trays.', fields: r => [F('planting_id', 'Batch', { type: 'select', req: 1, wide: 1, opts: [...new Set([...here(x.from_id).map(p => p.planting_id), r.planting_id].filter(Boolean))].map(b => [b, `B${b}, ${nm('clones', batches.get(b)?.clone_id)}, planted ${dt(batches.get(b)?.date)}`]) }), F('to_id', 'Shift to', { type: 'select', req: 1, opts: next(x.from_id).map(l => { const u = sum(here(l.id), p => p.trays); return [l.id, l.name + (l.capacity ? ` (${num(l.capacity - u)} free)` : '')] }) }), F('trays', 'Trays', { ...int, req: 1, min: 1 })] }],
    hook: async (x, k, r) => {
      if (k === 'from_id') fill(x); if (k === 'to_id') x.shift_lines.forEach(l => l.to_id ||= r.to_id);
      if (['basis', 'leader_id'].includes(k) && !(id && k === 'leader_id')) { const l = (await get('shifts', { eq: { basis: x.basis }, desc: 1, limit: 1 }))[0]; if (l) x.rate = l.rate }
    },
    summary: x => { const t = sum(x.shift_lines, l => l.trays), w = []; const to = {}; x.shift_lines.forEach(l => to[l.to_id] = N(to[l.to_id]) + N(l.trays)); if (!id) for (const [k, n] of Object.entries(to)) { const l = M.locations_.get(+k); if (l?.capacity && n > l.capacity - sum(here(l.id), p => p.trays)) w.push(`${l.name} does not have space for ${num(n)} trays.`) } return h`<b>${num(t)}</b> trays, pay <b>${inr((x.basis === 'tray' ? t : N(x.chambers)) * N(x.rate))}</b>${w.map(s => h`<div class="warn">${s}</div>`)}` },
    save: x => save('shifts', { id: x.id, date: x.date, from_id: x.from_id, leader_id: x.leader_id, basis: x.basis, chambers: x.basis === 'chamber' ? x.chambers : 1, rate: x.rate, notes: x.notes }, { shift_lines: x.shift_lines.map(l => ({ planting_id: l.planting_id, to_id: l.to_id, trays: l.trays })) })
  })
}

/* ---------- grading and closing ---------- */
const batchOpt = b => [b.id, `B${b.id}, ${nm('clones', b.clone_id)}, ${num(b.growing)} plants left`];
async function gradingForm(id, pid) {
  let v = { date: today(), planting_id: pid || '', basis: 'plant', grading_lines: [], empt: [] };
  if (id) { const [g, l, t] = await Promise.all([one('gradings', id), get('grading_lines', { eq: { grading_id: id } }), get('tray_moves', { eq: { grading_id: id } })]); v = { ...g, basis: l[0]?.basis || 'plant', grading_lines: l.map(x => ({ ...x, ready: x.ready ?? '' })), empt: t } }
  const open = await get('v_batches', { isNull: 'closed_on' });
  return openForm({
    title: id ? 'Edit grading' : 'New grading', v,
    fields: x => [DATE, F('planting_id', 'Batch', { type: 'select', req: 1, wide: 1, opts: open.map(batchOpt) }), leaderF(x), basisF, NOTE],
    groups: x => [{ k: 'grading_lines', label: 'Workers', min: 1, add: 'Add worker', blank: blankLine('grading_lines'), hint: '"Ready plants" is optional. If filled, the app shows the weak plants. If left empty, all graded plants are counted as ready.', fields: r => [F('worker_id', 'Worker', { type: 'select', req: 1, opts: live('workers', undefined, r.worker_id), add: addWorker() }), F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, r.tray_type_id) }), F('trays', 'Trays graded', { ...int, req: x.basis === 'tray' }), F('plants', 'Plants graded', { ...int, req: 1, min: 1 }), F('ready', 'Ready plants', { ...int, ph: 'Optional' }), F('rate', x.basis === 'tray' ? 'Rate per tray' : 'Rate per plant', { ...num0, req: 1 })] },
    { k: 'empt', label: 'Trays emptied', add: 'Add emptied trays', hint: 'These go back to empty tray stock.', blank: () => ({ tray_type_id: M.tray_types[0]?.id }), fields: r => [F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, r.tray_type_id) }), F('qty', 'Trays', { ...int, req: 1, min: 1 })] }],
    hook: (x, k, r, g) => lineHook(x, k, r, g, 'grading_lines'),
    summary: x => { const p = sum(x.grading_lines, l => l.plants), rd = sum(x.grading_lines, l => l.ready === '' || l.ready == null ? l.plants : l.ready), b = open.find(b => b.id === x.planting_id); return h`Graded <b>${num(p)}</b>, ready <b>${num(rd)}</b>, weak <b>${num(p - rd)}</b>, pay <b>${inr(sum(x.grading_lines, pay(x)))}</b>${!id && b && rd > b.growing ? h`<div class="warn">Batch B${b.id} has only ${num(b.growing)} plants left.</div>` : ''}` },
    save: x => save('gradings', { id: x.id, date: x.date, planting_id: x.planting_id, leader_id: x.leader_id, notes: x.notes }, { grading_lines: x.grading_lines.map(l => ({ worker_id: l.worker_id, tray_type_id: l.tray_type_id, trays: N(l.trays), plants: l.plants, ready: l.ready, rate: l.rate, basis: x.basis })), tray_moves: x.empt.map(t => ({ date: x.date, kind: 'emptied', tray_type_id: t.tray_type_id, qty: t.qty, planting_id: x.planting_id })) })
  })
}
async function closeForm(b) {
  const [l, m] = await Promise.all([get('planting_lines', { eq: { planting_id: b.id } }), get('tray_moves', { eq: { planting_id: b.id, kind: 'emptied' } })]); const t = {}; l.forEach(x => t[x.tray_type_id] = N(t[x.tray_type_id]) + x.trays); m.forEach(x => t[x.tray_type_id] = N(t[x.tray_type_id]) - x.qty);
  const main = +Object.keys(t).sort((a, c) => t[c] - t[a])[0]; t[main] -= Math.ceil(b.ready / (holes(main) || 40));
  return openForm({
    title: `Close batch B${b.id}`, saveLabel: 'Close batch', v: { date: today(), empt: Object.entries(t).filter(x => x[1] > 0).map(([k, q]) => ({ tray_type_id: +k, qty: q })) },
    fields: () => [DATE, NOTE], groups: () => [{ k: 'empt', label: 'Trays emptied', add: 'Add emptied trays', hint: 'The number is an estimate: trays planted, less those already emptied and those holding ready plants. Correct it if needed.', blank: () => ({ tray_type_id: main }), fields: r => [F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, r.tray_type_id) }), F('qty', 'Trays', { ...int, req: 1, min: 1 })] }],
    summary: () => h`Planted <b>${num(b.planted)}</b>, ready <b>${num(b.ready)}</b>. <b>${num(b.growing)}</b> plants will be counted as scrapped.`,
    save: x => save('closings', { date: x.date, planting_id: b.id, notes: x.notes }, { tray_moves: x.empt.map(e => ({ date: x.date, kind: 'emptied', tray_type_id: e.tray_type_id, qty: e.qty, planting_id: b.id })) })
  })
}
async function useForm(v, pid) {
  const open = await get('v_batches', { isNull: 'closed_on' });
  return openForm({ title: 'Material used', v: v ? { ...v } : { date: today(), planting_id: pid || '' }, fields: x => [DATE, F('material_id', 'Material', { type: 'select', req: 1, opts: live('materials', undefined, x.material_id) }), F('qty', 'Quantity' + (x.material_id ? ` (${M.materials_.get(x.material_id)?.unit})` : ''), { ...num0, req: 1 }), F('planting_id', 'For batch', { type: 'select', ph: 'Whole nursery', opts: open.map(batchOpt) }), F('purpose', 'Purpose', { wide: 1, ph: 'Fungicide dip, fertiliser for weak plants' })], save: x => save('material_use', x) })
}
const TM = { emptied: 'Emptied', returned: 'Returned by customer', damaged: 'Damaged or thrown', correction: 'Stock correction' };
const trayForm = (v, preset = {}) => openForm({
  title: 'Tray entry', v: v ? { ...v } : { date: today(), kind: canEntry() ? '' : 'returned', tray_type_id: M.tray_types[0]?.id, ...preset },
  fields: x => [DATE, F('kind', 'What happened', { type: 'select', req: 1, opts: Object.entries(TM).filter(([k]) => canEntry() || k === 'returned') }), x.kind === 'returned' && F('party_id', 'Customer', { type: 'select', req: 1, wide: 1, opts: live('parties', p => p.kind === 'customer', x.party_id) }), F('tray_type_id', 'Tray type', { type: 'select', req: 1, opts: live('tray_types', undefined, x.tray_type_id) }), F('qty', 'Trays', { ...int, req: 1, min: x.kind === 'correction' ? -999999 : 1, hint: x.kind === 'correction' ? 'Use minus to reduce the stock.' : '' }), F('notes', x.kind === 'returned' ? 'Returned by, vehicle, notes' : 'Notes', { wide: 1 })],
  save: x => save('tray_moves', { ...x, party_id: x.kind === 'returned' ? x.party_id : null })
});

/* ---------- payments, salary, attendance ---------- */
const payForm = (v, who = {}) => {
  const p = v || who, party = p.party_id && M.parties_.get(p.party_id), recv = party?.kind === 'customer';
  return openForm({ title: v ? 'Edit payment' : recv ? 'Payment received' : 'Pay', saveLabel: 'Save payment', v: v ? { ...v } : { date: today(), type: 'payment', mode: 'Cash', ...who }, fields: () => [DATE, F('type', 'Type', { type: 'select', req: 1, opts: [['payment', 'Payment'], ['advance', 'Advance']] }), F('amount', 'Amount', { ...num0, req: 1 }), F('mode', 'Mode', { type: 'select', req: 1, opts: ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'DD'].map(x => [x, x]) }), F('ref', 'Reference number'), NOTE], summary: x => h`${recv ? 'Received from' : 'Paid to'} <b>${party?.name || nm('workers', p.worker_id)}</b>`, save: x => save('payments', x) })
};
async function salaryForm() {
  const m = today().slice(0, 7), reg = M.workers.filter(w => w.active && w.type === 'regular'); const done = await get('salaries', { eq: { month: m } });
  const rows = (mth, d) => reg.filter(w => !d.some(s => s.worker_id === w.id)).map(w => ({ worker_id: w.id, amount: w.salary }));
  return openForm({
    title: 'Monthly salaries', v: { month: m, lines: rows(m, done) }, fields: () => [F('month', 'Month', { type: 'month', req: 1, wide: 1, hint: 'Workers whose salary is already added for this month are not shown.' })], groups: () => [{ k: 'lines', label: 'Regular workers', min: 1, add: 'Add worker', fields: r => [F('worker_id', 'Worker', { type: 'select', req: 1, opts: reg.map(w => [w.id, w.name]) }), F('amount', 'Salary', { ...num0, req: 1 })] }],
    hook: async (x, k) => { if (k === 'month' && /^\d{4}-\d{2}$/.test(x.month)) x.lines = rows(x.month, await get('salaries', { eq: { month: x.month } })) },
    summary: x => h`Total <b>${inr(sum(x.lines, l => l.amount))}</b>`, save: async x => { ok(await sb.from('salaries').insert(x.lines.map(l => ({ worker_id: l.worker_id, month: x.month, amount: l.amount })))) }
  })
}

/* ---------- transport ---------- */
const COST = ['Diesel', 'Toll', 'Driver batta', 'Repair', 'Tyres', 'Service', 'Insurance', 'Permit or tax', 'Other'], TR = { own: 'Own vehicle', hired: 'Others\' vehicle', customer: 'Customer\'s own vehicle' }, HB = { plant: 'Per plant', trip: 'Per trip', km: 'Per km' };
const DOCS = [['insurance_on', 'Insurance'], ['fitness_on', 'Fitness'], ['permit_on', 'Permit'], ['pollution_on', 'Pollution']];
const drivers = keep => live('workers', w => w.type === 'driver', keep), addDriver = () => workerForm(null, { type: 'driver' });
const vehicleForm = (v, preset = {}) => openForm({
  title: v ? 'Edit vehicle' : 'New vehicle', v: { ...(v || { own: true, ...preset }), _own: (v || { own: true, ...preset }).own ? 'own' : 'hired' },
  fields: x => [F('number', 'Vehicle number', { req: 1 }), F('_own', 'Owner', { type: 'select', req: 1, opts: [['own', 'Own vehicle'], ['hired', 'Others\' vehicle']] }),
  ...(x._own === 'own' ? [F('default_driver_id', 'Usual driver', { type: 'select', opts: drivers(x.default_driver_id), add: addDriver }), F('capacity', 'Capacity in trays', int), ...DOCS.map(([k, l]) => F(k, l + ' valid till', { type: 'date' }))]
    : [F('transporter_id', 'Vehicle owner', { type: 'select', req: 1, wide: 1, opts: live('parties', p => p.kind === 'transporter', x.transporter_id), add: () => partyForm('transporter') }), F('driver_name', 'Usual driver'), F('driver_phone', 'Driver phone', { type: 'tel' }), F('capacity', 'Capacity in trays', int)]), NOTE, v && F('active', 'Show in lists', { type: 'check' })],
  save: async x => {
    const own = x._own === 'own', row = { number: x.number.toUpperCase().trim(), own, transporter_id: own ? null : x.transporter_id, capacity: x.capacity, default_driver_id: own ? x.default_driver_id : null, driver_name: own ? null : x.driver_name, driver_phone: own ? null : x.driver_phone, notes: x.notes, active: x.active ?? true, ...Object.fromEntries(DOCS.map(([k]) => [k, own ? x[k] : null])) };
    return save('vehicles', { ...row, id: v?.id })
  }
});
const vehOpts = (own, keep) => M.vehicles.filter(x => (x.active || x.id === keep) && x.own === own).map(x => [x.id, x.number]);
// transport boxes shared by the new load and the trip details
const tripFields = x => {
  const t = x.transport; return [F('transport', 'Vehicle', { type: 'select', req: 1, wide: 1, opts: Object.entries(TR) }),
  t !== 'customer' && F('vehicle_id', 'Vehicle number', { type: 'select', req: 1, wide: 1, opts: vehOpts(t === 'own', x.vehicle_id), add: () => vehicleForm(null, { own: t === 'own' }) }), t === 'customer' && F('vehicle_no', 'Vehicle number', { req: 1, wide: 1 }),
  t === 'own' && F('driver_id', 'Driver', { type: 'select', req: 1, opts: drivers(x.driver_id), add: addDriver }), t === 'own' && F('driver_pay', 'Driver pay for this trip', { ...num0, hint: 'Can be filled later' }),
  t !== 'own' && F('driver_name', 'Driver name'), t !== 'own' && F('driver_phone', 'Driver phone', { type: 'tel' }),
  t === 'hired' && F('hire_basis', 'Vehicle is paid', { type: 'select', req: 1, opts: Object.entries(HB) }), t === 'hired' && F('hire_rate', 'Rate ' + (HB[x.hire_basis] || '').toLowerCase(), num0), t === 'hired' && x.hire_basis === 'km' && F('km', 'Km', num0)]
};
const lastOf = async eq => (await get('loadings', { eq, desc: 1, limit: 1 }))[0];
async function tripHook(x, k) {
  if (k === 'transport') { x.vehicle_id = x.driver_id = x.vehicle_no = x.driver_name = x.driver_phone = x.driver_pay = x.hire_rate = ''; x.hire_basis = x.transport === 'hired' ? 'plant' : '' }
  if (k === 'vehicle_id' && x.vehicle_id) { const c = M.vehicles_.get(x.vehicle_id); x.vehicle_no = c.number; if (c.own) x.driver_id = c.default_driver_id || ''; else { x.transporter_id = c.transporter_id; x.driver_name = c.driver_name || ''; x.driver_phone = c.driver_phone || ''; const l = await lastOf({ transporter_id: c.transporter_id }); if (l) { x.hire_basis = l.hire_basis || 'plant'; x.hire_rate = l.hire_rate ?? '' } } }
  if ((k === 'driver_id' || k === 'vehicle_id') && x.driver_id && !x.driver_pay) { const l = await lastOf({ driver_id: x.driver_id }); if (l) x.driver_pay = l.driver_pay }
}
const tripRow = x => { const t = x.transport, d = M.workers_.get(x.driver_id), c = M.vehicles_.get(x.vehicle_id); return { transport: t, vehicle_id: t === 'customer' ? null : x.vehicle_id, vehicle_no: t === 'customer' ? x.vehicle_no.toUpperCase().trim() : c?.number, driver_id: t === 'own' ? x.driver_id : null, driver_name: t === 'own' ? d?.name : x.driver_name, driver_phone: t === 'own' ? d?.phone : x.driver_phone, driver_pay: t === 'own' ? N(x.driver_pay) : 0, transporter_id: t === 'hired' ? c?.transporter_id : null, hire_basis: t === 'hired' ? x.hire_basis : null, hire_rate: t === 'hired' ? x.hire_rate : null, km: t === 'hired' ? x.km : null } };
const tripForm = o => openForm({
  title: `Load L${o.id}, trip details`, v: { ...o },
  fields: x => [...tripFields(x), ...(master() ? [DATE, leaderF(x), F('basis', 'Loading payment is', { type: 'select', req: 1, opts: Object.entries(LB) }), F('rate', 'Rate ' + LB[x.basis].toLowerCase(), { ...num0, req: 1 }), NOTE] : [])], hook: tripHook,
  save: async x => { if (master()) return save('loadings', { id: o.id, date: x.date, leader_id: x.leader_id, basis: x.basis, rate: x.rate, notes: x.notes, ...tripRow(x) }); ok(await sb.rpc('trip_update', { p_id: o.id, p: clean(tripRow(x)) })) }
});
async function costForm(v, preset = {}) {
  const p = v || preset, o = p.loading_id && await one('loadings', p.loading_id);
  return openForm({
    title: v ? 'Edit vehicle expense' : o ? `Expense for load L${o.id}` : 'Vehicle expense', v: v ? { ...v } : { date: today(), paid_by: 'nursery', driver_id: o?.driver_id || M.vehicles_.get(preset.vehicle_id)?.default_driver_id || '', kind: o ? 'Diesel' : 'Repair', vehicle_id: o?.vehicle_id, ...preset },
    fields: x => [DATE, !o && F('vehicle_id', 'Vehicle', { type: 'select', req: 1, opts: M.vehicles.filter(c => c.own || c.id === x.vehicle_id).map(c => [c.id, c.number]) }), F('kind', 'Expense', { type: 'select', req: 1, opts: COST.map(c => [c, c]) }), F('amount', 'Amount', { ...num0, req: 1 }), F('paid_by', 'Paid by', { type: 'select', req: 1, wide: 1, opts: [['nursery', 'Nursery directly'], ['driver', 'Driver, from his advance']] }), x.paid_by === 'driver' && F('driver_id', 'Driver', { type: 'select', req: 1, wide: 1, opts: drivers(x.driver_id) }), F('bill_no', 'Bill number'), NOTE],
    save: x => save('vehicle_costs', { ...x, driver_id: x.paid_by === 'driver' ? x.driver_id : null })
  })
}
async function deductForm(v, preset = {}, whos) {
  const key = p => p.worker_id ? 'w' + p.worker_id : p.party_id ? 'p' + p.party_id : ''; const all = whos || [[key(v || preset), nm('workers', (v || preset).worker_id) || nm('parties', (v || preset).party_id)]];
  return openForm({ title: v ? 'Edit deduction' : 'Deduction, damage or penalty', v: { ...(v || { date: today(), ...preset }), _w: key(v || preset) || (all.length === 1 ? all[0][0] : '') }, fields: () => [DATE, F('_w', 'Deduct from', { type: 'select', req: 1, opts: all }), F('plants', 'Damaged plants', { ...int, ph: 'Optional' }), F('amount', 'Amount', { ...num0, req: 1 }), F('reason', 'Reason', { req: 1, wide: 1 })], save: x => save('deductions', { ...x, worker_id: x._w[0] === 'w' ? +x._w.slice(1) : null, party_id: x._w[0] === 'p' ? +x._w.slice(1) : null }) })
}

/* ---------- sales ---------- */
const LB = { tray: 'Per tray', plant: 'Per plant', load: 'Per vehicle load' };
const ST = { loading: 'Loading', way: 'On the way', count: 'Count pending', bill: 'Bill pending', completed: 'Completed' }, stTag = s => h`<span class="tag ${s === 'completed' ? 'ok' : 'due'}">${ST[s]}</span>`;
const custF = v => F('customer_id', 'Customer', { type: 'select', req: 1, wide: 1, opts: live('parties', p => p.kind === 'customer', v.customer_id), add: canSales() ? () => partyForm('customer') : null });
async function reqForm(id) {
  let v = { requirement_lines: [{}] }; if (id) { const [o, l] = await Promise.all([one('requirements', id), get('requirement_lines', { eq: { requirement_id: id } })]); v = { ...o, requirement_lines: l } }
  return openForm({ title: id ? `Edit requirement R${id}` : 'New requirement', saveLabel: id ? 'Save' : 'Send to operators', v, fields: x => [custF(x), NOTE], groups: () => [{ k: 'requirement_lines', label: 'Plants needed', min: 1, add: 'Add clone', fields: r => [F('clone_id', 'Clone', { type: 'select', req: 1, opts: live('clones', undefined, r.clone_id) }), F('plants', 'Plants', { ...int, req: 1, min: 1 })] }], summary: x => h`<b>${num(sum(x.requirement_lines, l => l.plants))}</b> plants`, save: async x => { const nid = await save('requirements', { id: x.id, customer_id: x.customer_id, notes: x.notes }, { requirement_lines: x.requirement_lines.map(l => ({ clone_id: l.clone_id, plants: l.plants })) }); if (!id) location.hash = '#/req/' + nid; return nid } })
}
async function orderForm(id) {
  let v = { date: today(), order_lines: [{}] }; if (id) { const [o, l] = await Promise.all([one('orders', id), get('order_lines', { eq: { order_id: id } })]); v = { ...o, order_lines: l } }
  return openForm({
    title: id ? `Edit order O${id}` : 'New order', v, fields: x => [DATE, F('po_ref', 'Order or PO number'), custF(x), F('delivery_place', 'Delivery place', { wide: 1 }), NOTE], groups: () => [{ k: 'order_lines', label: 'Plants ordered', min: 1, add: 'Add clone', fields: r => [F('clone_id', 'Clone', { type: 'select', req: 1, wide: 1, opts: live('clones', undefined, r.clone_id) }), F('plants', 'Plants', { ...int, req: 1, min: 1 }), F('rate', 'Rate per plant', { ...num0, req: 1 })] }],
    hook: (x, k) => { if (k === 'customer_id' && !x.delivery_place) x.delivery_place = M.parties_.get(x.customer_id)?.address || '' }, summary: x => h`<b>${num(sum(x.order_lines, l => l.plants))}</b> plants, <b>${inr(sum(x.order_lines, l => N(l.plants) * N(l.rate)))}</b>`,
    save: x => save('orders', { id: x.id, date: x.date, customer_id: x.customer_id, po_ref: x.po_ref, delivery_place: x.delivery_place, notes: x.notes }, { order_lines: x.order_lines.map(l => ({ clone_id: l.clone_id, plants: l.plants, rate: l.rate })) })
  })
}
// New load with its DC, one more DC on a load ({load}), or Master's edit of a DC ({dc})
async function loadForm(o = {}) {
  const [open, reqs, orders] = await Promise.all([get('v_batches', { order: [['date', true]] }), get('v_requirements', { eq: { open: true } }), get('orders', { desc: 1, limit: 200 })]); const was = {}; let oldRates = [];
  const blank = () => ({ source: 'own', tray_type_id: M.tray_types[0]?.id }); let v = { date: today(), requirement_id: '', order_id: '', transport: 'own', basis: 'tray', rate: '', lines: [blank()] };
  if (o.dc) {
    const [d, l] = await Promise.all([one('dcs', o.dc), get('dc_lines', { eq: { dc_id: o.dc } })]); l.forEach(x => { if (x.planting_id) was[x.planting_id] = N(was[x.planting_id]) + x.plants }); const rt = await get('dc_rates', { in: ['dc_line_id', l.map(x => x.id)] }); oldRates = l.map(x => ({ ...x, ...rt.find(y => y.dc_line_id === x.id) }));
    v = { ...d, lines: l.map(x => ({ ...x, planting_id: x.source === 'own' && !x.planting_id ? 'old' : x.planting_id })) }; if (d.requirement_id && !reqs.some(r => r.id === d.requirement_id)) reqs.push(await one('v_requirements', d.requirement_id))
  } else { const l = await lastOf({ basis: 'tray' }); if (l) v.rate = l.rate }
  const left = b => b.ready_left + N(was[b.id]), of = c => open.filter(b => b.clone_id === c && left(b) > 0), head = !o.load && !o.dc, line = (b, c, n) => ({ ...blank(), clone_id: c, planting_id: b, plants: n, trays: n ? Math.ceil(n / holes(M.tray_types[0]?.id)) : '' });
  // divides the needed plants between batches, oldest first
  const share = (c, n) => { const r = []; for (const b of of(c)) { if (n <= 0) break; const q = Math.min(n, left(b)); r.push(line(b.id, c, q)); n -= q } if (n > 0) r.push(line('', c, n)); return r };
  const fromReq = async x => { const r = reqs.find(r => r.id === x.requirement_id); if (!r) return; x.customer_id = r.customer_id; x.delivery_place = M.parties_.get(r.customer_id)?.address || ''; const [need, ds] = await Promise.all([get('requirement_lines', { eq: { requirement_id: r.id } }), get('dcs', { eq: { requirement_id: r.id } })]); const sent = ds.length ? await get('dc_lines', { in: ['dc_id', ds.map(d => d.id)] }) : [], g = {}; need.forEach(l => g[l.clone_id] = N(g[l.clone_id]) + l.plants); sent.forEach(l => { if (g[l.clone_id]) g[l.clone_id] -= l.plants }); const n = Object.entries(g).filter(e => e[1] > 0).flatMap(([c, q]) => share(+c, q)); if (n.length) x.lines = n };
  if (o.req) { v.requirement_id = o.req; await fromReq(v) } if (o.order) { v.order_id = o.order; const r = orders.find(r => r.id === o.order); v.customer_id = r?.customer_id; v.delivery_place = r?.delivery_place || '' }
  if (o.pid) { const b = open.find(b => b.id === o.pid); if (b) v.lines = [line(b.id, b.clone_id, '')] }
  const over = x => { const n = {}; x.lines.forEach(l => { if (l.source === 'own' && l.planting_id && l.planting_id !== 'old') n[l.planting_id] = N(n[l.planting_id]) + N(l.plants) }); return Object.entries(n).map(([k, q]) => [open.find(b => b.id === +k), q]).filter(([b, q]) => b && q > left(b)) };
  return openForm({
    title: o.dc ? `Edit ${v.no}` : o.load ? `Another DC on load L${o.load}` : 'New load and DC', v, saveLabel: o.dc ? 'Save' : 'Create DC',
    fields: x => [reqs.length && F('requirement_id', 'Owner\'s requirement', { type: 'select', ph: 'Without a requirement', wide: 1, opts: reqs.map(r => [r.id, `R${r.id}, ${nm('parties', r.customer_id)}, ${num(r.pending)} plants pending`]) }), custF(x), F('delivery_place', 'Destination', { wide: 1 }), DATE, x.customer_id && orders.some(r => r.customer_id === x.customer_id) && F('order_id', 'Order', { type: 'select', ph: 'No order', opts: orders.filter(r => r.customer_id === x.customer_id).map(r => [r.id, `O${r.id}, ${dt(r.date)}`]) })],
    groups: () => [{
      k: 'lines', label: 'Plants', min: 1, add: 'Add clone or nursery', blank, fields: l => [
        F('source', 'Loading from', { type: 'select', req: 1, wide: 1, opts: [['own', 'Own nursery'], ['other', 'Others']] }),
        l.source === 'other' && F('source_party_id', 'Other nursery or person', { type: 'select', req: 1, wide: 1, opts: live('parties', p => p.kind === 'source', l.source_party_id), add: () => partyForm('source') }),
        F('clone_id', 'Clone', { type: 'select', req: 1, opts: M.clones.filter(c => c.active || c.id === l.clone_id).map(c => [c.id, l.source === 'own' ? `${c.name} (${num(sum(of(c.id), left))} ready)` : c.name]) }),
        l.source === 'own' && F('planting_id', 'Batch', { type: 'select', req: 1, opts: [...open.filter(b => b.clone_id === l.clone_id && (left(b) > 0 || b.id === l.planting_id)).map(b => [b.id, `B${b.id}, ${num(left(b))} ready`]), ...(M.clones_.get(l.clone_id)?.opening_ready ? [['old', 'Stock from before the app']] : [])], hint: l.clone_id && !of(l.clone_id).length && !M.clones_.get(l.clone_id)?.opening_ready ? 'No ready plants. Enter the grading first.' : '' }),
        F('tray_type_id', 'Tray type', { type: 'select', opts: live('tray_types', undefined, l.tray_type_id) }), F('trays', 'Trays', int), F('plants', 'Plants', { ...int, req: 1, min: 1 }), l.source === 'other' && F('source_ref', 'Their batch or coppice details', { wide: 1, ph: 'Optional, for tracking' })]
    }],
    tailLabel: head ? 'Vehicle and loading' : '', tail: x => [...(head ? [...tripFields(x), leaderF(x), F('basis', 'Loading payment is', { type: 'select', req: 1, opts: Object.entries(LB) }), F('rate', 'Rate ' + LB[x.basis || 'tray'].toLowerCase(), { ...num0, req: 1 })] : []), NOTE],
    hook: async (x, k, l, g) => {
      if (k === 'requirement_id') await fromReq(x); if (k === 'customer_id') { x.delivery_place = M.parties_.get(x.customer_id)?.address || ''; x.order_id = ''; if (reqs.find(r => r.id === x.requirement_id)?.customer_id !== x.customer_id) x.requirement_id = '' }
      if (g) { if (!l) return; if (k === 'source') l.planting_id = l.source_party_id = ''; if (k === 'clone_id' && l.source === 'own') l.planting_id = of(l.clone_id)[0]?.id || (M.clones_.get(l.clone_id)?.opening_ready ? 'old' : ''); if (['trays', 'tray_type_id'].includes(k) && l.trays) l.plants = l.trays * holes(l.tray_type_id); if (k === 'plants' && l.plants) l.trays = Math.ceil(l.plants / (holes(l.tray_type_id) || 40)) }
      else if (head) { await tripHook(x, k); if (k === 'basis') { const z = await lastOf({ basis: x.basis }); x.rate = z?.rate ?? '' } }
    },
    summary: x => { const t = sum(x.lines, l => l.trays), p = sum(x.lines, l => l.plants), cap = M.vehicles_.get(x.vehicle_id)?.capacity; return h`<b>${num(t)}</b> trays, <b>${num(p)}</b> plants${head ? h`, loading pay <b>${inr((x.basis === 'load' ? 1 : x.basis === 'tray' ? t : p) * N(x.rate))}</b>` : ''}${over(x).map(([b]) => h`<div class="warn">Batch B${b.id} has only ${num(left(b))} ready plants. Add a line for another batch.</div>`)}${head && cap && t > cap ? h`<div class="warn">This vehicle holds ${num(cap)} trays.</div>` : ''}` },
    save: async x => {
      const dc = clean({ date: x.date, customer_id: x.customer_id, delivery_place: x.delivery_place, order_id: x.order_id, requirement_id: x.requirement_id, notes: x.notes }), ls = x.lines.map(l => clean({ source: l.source, source_party_id: l.source === 'other' ? l.source_party_id : null, source_ref: l.source === 'other' ? l.source_ref : null, clone_id: l.clone_id, planting_id: l.source === 'own' && l.planting_id !== 'old' ? l.planting_id : null, tray_type_id: l.tray_type_id, trays: N(l.trays), plants: l.plants }));
      if (o.dc) {
        await save('dcs', { ...dc, id: o.dc, confirmed_on: null }, { dc_lines: ls }); const nl = await get('dc_lines', { eq: { dc_id: o.dc } }), r = nl.map(l => { const y = oldRates.find(y => y.clone_id === l.clone_id && y.source_party_id === l.source_party_id); return { id: l.id, rate: y?.rate ?? null, source_rate: y?.source_rate ?? null } }).filter(y => y.rate != null || y.source_rate != null);
        if (r.length) ok(await sb.rpc('set_rates', { p_id: o.dc, p_lines: r })); return o.dc
      }
      const id = ok(await sb.rpc('save_load', { p_load: o.load ? { id: o.load } : clean({ date: x.date, leader_id: x.leader_id, basis: x.basis, rate: x.rate, ...tripRow(x) }), p_dc: dc, p_lines: ls })); location.hash = '#/load/' + (await one('dcs', id)).loading_id; return id
    }
  })
}
async function confirmForm(d) {
  const l = await get('dc_lines', { eq: { dc_id: d.id } });
  return openForm({ title: 'Customer confirmed count', v: { date: d.confirmed_on || today(), ...Object.fromEntries(l.map(x => ['l' + x.id, x.confirmed ?? x.plants])) }, fields: () => [F('date', 'Confirmed on', { type: 'date', req: 1, wide: 1 }), ...l.map(x => F('l' + x.id, `${nm('clones', x.clone_id)}, ${x.source === 'other' ? nm('parties', x.source_party_id) : x.planting_id ? 'B' + x.planting_id : 'own'}: ${num(x.plants)} loaded`, { ...int, req: 1, wide: 1, hint: 'Good plants unloaded' }))], summary: v => { const c = sum(l, x => v['l' + x.id]); return h`Confirmed <b>${num(c)}</b>, short <b>${num(sum(l, x => x.plants) - c)}</b>` }, save: async v => { ok(await sb.rpc('confirm_dc', { p_id: d.id, p_date: v.date, p_lines: l.map(x => ({ id: x.id, confirmed: v['l' + x.id] })) })) } })
}
// saved rates, or else the order's rate, or else the last rate used
async function ratesOf(d) {
  const l = await get('dc_lines', { eq: { dc_id: d.id } }), r = await get('dc_rates', { in: ['dc_line_id', l.map(x => x.id)] }), out = l.map(x => ({ ...x, ...(r.find(y => y.dc_line_id === x.id) || {}) }));
  if (out.some(x => x.rate == null)) {
    const ol = d.order_id ? await get('order_lines', { eq: { order_id: d.order_id } }) : [], prev = (await get('v_dcs', { eq: { customer_id: d.customer_id }, desc: 1, limit: 12 })).filter(x => x.id !== d.id), pl = prev.length ? await get('dc_lines', { in: ['dc_id', prev.map(x => x.id)], desc: 1 }) : [], pr = pl.length ? await get('dc_rates', { in: ['dc_line_id', pl.map(x => x.id)] }) : [];
    out.forEach(x => { if (x.rate == null) x.rate = ol.find(y => y.clone_id === x.clone_id)?.rate ?? pl.filter(y => y.clone_id === x.clone_id).map(y => pr.find(z => z.dc_line_id === y.id)?.rate).find(y => y != null) ?? '' })
  }
  for (const x of out) if (x.source === 'other' && x.source_rate == null) x.source_rate = (await get('v_other_plants', { eq: { party_id: x.source_party_id, clone_id: x.clone_id }, desc: 1, limit: 5 })).find(y => y.source_rate != null)?.source_rate ?? '';
  return out
}
const rateGroup = q => ({ k: 'lines', label: 'Rates', fixed: 1, title: l => `Clone ${nm('clones', l.clone_id)}, ${num(q(l))} plants from ${l.source === 'other' ? nm('parties', l.source_party_id) : l.planting_id ? 'batch B' + l.planting_id : 'own stock'}`, fields: l => [F('rate', 'Selling rate per plant', num0), l.source === 'other' && F('source_rate', 'Rate you pay them', num0)] });
const rateHook = (x, k, l) => { if (k === 'rate' && l) { x.lines.forEach(y => { if (y !== l && y.clone_id === l.clone_id && !y._own) y.rate = l.rate }); l._own = 1 } }, rateRows = x => x.lines.map(l => clean({ id: l.id, rate: l.rate, source_rate: l.source === 'other' ? l.source_rate : null }));
async function ratesForm(d) { return openForm({ title: `Rates for ${d.no}`, v: { lines: await ratesOf(d) }, fields: () => [], groups: () => [rateGroup(l => l.confirmed ?? l.plants)], hook: rateHook, summary: x => h`Sale value <b>${inr(sum(x.lines, l => N(l.confirmed ?? l.plants) * N(l.rate)))}</b>. Rates are not printed on the DC.`, save: async x => { ok(await sb.rpc('set_rates', { p_id: d.id, p_lines: rateRows(x) })) } }) }
async function billForm(d, billId) {
  const b = billId && await one('bills', billId); if (b) d = await one('v_dcs', b.dc_id);
  const v = { ...(b || { date: today() < d.date ? d.date : today(), freight: '', discount: '' }), lines: (await ratesOf(d)).filter(l => l.confirmed) };
  return openForm({ title: b ? `Edit ${b.no}` : 'New bill of supply', saveLabel: b ? 'Save' : 'Make bill', v, fields: () => [DATE, F('freight', 'Other charges', num0), F('discount', 'Discount', num0), NOTE], groups: () => [rateGroup(l => l.confirmed)], hook: rateHook, summary: x => h`Bill total <b>${inr(Math.round(sum(x.lines, l => N(l.confirmed) * N(l.rate)) + N(x.freight) - N(x.discount)))}</b>`, save: async x => { const nid = ok(await sb.rpc('make_bill', { p: clean({ id: b?.id, date: x.date, dc_id: d.id, freight: N(x.freight), discount: N(x.discount), notes: x.notes }), p_rates: rateRows(x) })); if (!b) location.hash = '#/bill/' + nid; return nid } })
}
const custForm = d => openForm({ title: `Change customer of ${d.no}`, v: { customer_id: d.customer_id, place: d.delivery_place }, fields: x => [custF(x), F('place', 'Destination', { wide: 1 })], hook: (x, k) => { if (k === 'customer_id') x.place = M.parties_.get(x.customer_id)?.address || '' }, summary: () => 'The change is kept in the history with your name.', save: async x => { ok(await sb.rpc('change_customer', { p_id: d.id, p_customer: x.customer_id, p_place: x.place || null })) } });
const step = (fn, args, q) => async () => { if (q && !confirm(q)) return; ok(await sb.rpc(fn, args)); toast('Saved'); route(true) };

/* ---------- page parts ---------- */
const act = {}; let actN = 0; const on = (label, fn, cls = '') => { const k = 'a' + ++actN; act[k] = fn; return h`<button class="btn ${cls}" data-act="${k}">${label}</button>` };
const rowBtn = (a, b, e, fn) => { const k = 'a' + ++actN; act[k] = fn; return h`<button class="row" data-act="${k}"><span><b>${a}</b><span class="sub">${b}</span></span><span class="end num">${e}</span></button>` };
const rowA = (href, a, b, e) => h`<a class="row" href="${href}"><span><b>${a}</b><span class="sub">${b}</span></span><span class="end num">${e}</span></a>`;
const list = (r, empty) => h`<div class="list">${r.length ? r : h`<div class="empty">${empty}</div>`}</div>`;
const tabs = (base, cur, t) => h`<nav class="tabs" aria-label="Sections">${t.map(([k, l]) => h`<a href="#/${base}/${k}" class="${k === cur ? 'on' : ''}">${l}</a>`)}</nav>`;
const table = (cols, rows, foot) => h`<div class="scroll"><table><thead><tr>${cols.map(c => h`<th class="${c[2] || ''}">${c[0]}</th>`)}</tr></thead><tbody>${rows.length ? rows.map(r => h`<tr>${cols.map(c => { const x = c[1](r); return h`<td class="${c[2] || (/^\d\d-\d\d-\d{4}$/.test(x) ? 'nw' : '')}">${x}</td>` })}</tr>`) : h`<tr><td colspan="${cols.length}" class="soft">No entries.</td></tr>`}</tbody>${foot ? h`<tfoot><tr>${foot.map((f, i) => h`<td class="${cols[i][2] || ''}">${f}</td>`)}</tr></tfoot>` : ''}</table></div>`;
const editDel = (t, id, edit, back) => master() ? h`<div class="acts">${on('Edit', edit, 'alt')}${on('Delete', () => remove(t, id, back), 'bad')}</div>` : '';
const LIM = 100; let more = 1; const moreBtn = l => l.length >= LIM * more ? h`<div class="acts">${on('Show older', () => { more++; route(true) }, 'alt')}</div>` : '';
function sheet(title, body) {
  const d = document.createElement('dialog'); d.innerHTML = h`<form method="dialog"><div class="dh"><h1>${title}</h1><button class="x">Close</button></div><div class="db">${body}</div></form>`.s;
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b || e.target.closest('a')) { d.close(); if (b) { e.preventDefault(); e.stopPropagation(); act[b.dataset.act]() } } }); document.body.append(d); d.showModal()
}
const slip = (title, date, leader, lines, basis, id, kind) => {
  const mix = new Set(lines.map(l => l.tray_type_id)).size > 1, total = sum(lines, l => l.amount), w = M.workers_.get(leader), r = lines.map(l => ({ n: nm('workers', l.worker_id), ...l }));
  const text = `${M.s.nursery_name}\n${title}, ${dt(date)}\nGroup leader: ${w?.name || ''}\n\n` + r.map(l => `${l.n}: ${l.trays ? num(l.trays) + ' trays, ' : ''}${num(l.plants)} plants x ${l.rate}${basis === 'tray' ? '/tray' : ''} = ${inr(l.amount)}`).join('\n') + `\n\nTotal: ${inr(total)}`;
  return h`${table([['Worker', l => mix ? h`${l.n}<br><span class="soft small">${nm('tray_types', l.tray_type_id)}</span>` : l.n], ['Trays', l => num(l.trays), 'r'], ['Plants', l => num(l.plants), 'r'], ...(kind === 'g' ? [['Ready', l => l.ready == null ? '' : num(l.ready), 'r'], ['Weak', l => l.ready == null ? '' : num(l.plants - l.ready), 'r']] : []), ['Rate', l => num(l.rate), 'r'], ['Amount', l => inr(l.amount), 'r']], r, ['Total', num(sum(r, l => l.trays)), num(sum(r, l => l.plants)), ...(kind === 'g' ? ['', ''] : []), '', inr(total)])}
  <div class="acts noprint">${on('Send slip on WhatsApp', () => { const p = (w?.phone || '').replace(/\D/g, '').slice(-10); window.open(`https://wa.me/${p.length === 10 ? '91' + p : ''}?text=${encodeURIComponent(text)}`, '_blank', 'noopener') }, 'alt')}<a class="btn alt" href="#/print/${kind === 'g' ? 'grading' : 'planting'}/${id}">Print slip</a></div>`
};
const kv = o => h`<dl>${Object.entries(o).filter(x => x[1] !== '' && x[1] != null).map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;

/* ---------- opening an entry ---------- */
async function view(t, id) {
  if (t === 'plantings') return location.hash = '#/batch/' + id; if (t === 'dcs') return location.hash = '#/dc/' + id; if (t === 'loadings') return location.hash = '#/load/' + id; if (t === 'bills') return location.hash = '#/bill/' + id;
  const x = await one(t, id); if (!x) return toast('This entry was deleted'); const base = { Date: dt(x.date), 'Entered by': by(x.created_by), Notes: x.notes };
  if (t === 'purchases') {
    const l = x.kind === 'coppice' ? await one('v_loads', id) : null, bs = l ? await get('v_batches', { eq: { load_id: id } }) : [];
    sheet(x.kind === 'coppice' ? `Coppice load C${id}` : PK_NAME[x.kind], h`${kv({ Supplier: x.supplier_id ? nm('parties', x.supplier_id) : `Own plantation: ${x.plot}`, Clone: nm('clones', x.clone_id), Material: nm('materials', x.material_id), Trays: nm('tray_types', x.tray_type_id), Payment: { piece: 'Piece rate, per plant', bulk: 'Bulk, per truck' }[x.pay_mode], Quantity: x.qty && num(x.qty), Rate: x.rate && inr(x.rate), 'Plants planted': l && num(l.planted), Amount: inr(l ? l.amount : x.amount), 'Cost per plant': l && l.planted && N(l.amount) ? inr((N(l.amount) + N(x.transport)) / l.planted) + ' with transport' : '', Transport: N(x.transport) ? inr(x.transport) : '', Vehicle: x.vehicle_no, 'Bill number': x.bill_no, ...base })}${l ? h`<h2>Planted in</h2>${list(bs.map(b => rowA('#/batch/' + b.id, `B${b.id}, planted ${dt(b.date)}`, `${num(b.ready)} ready, ${num(b.loaded)} loaded`, `${num(b.planted)}`)), 'Not planted yet.')}` : ''}${editDel(t, id, () => purchaseForm(x))}`)
  } else if (t === 'shifts') {
    const l = await get('shift_lines', { eq: { shift_id: id } }), n = sum(l, y => y.trays);
    sheet('Shifting', h`${kv({ From: nm('locations', x.from_id), Leader: nm('workers', x.leader_id), Payment: x.basis === 'tray' ? `${num(n)} trays x ${inr(x.rate)}` : `${num(x.chambers)} chamber x ${inr(x.rate)}`, Amount: inr((x.basis === 'tray' ? n : x.chambers) * x.rate), ...base })}${table([['Batch', y => 'B' + y.planting_id], ['To', y => nm('locations', y.to_id)], ['Trays', y => num(y.trays), 'r']], l)}${editDel(t, id, () => shiftForm(id))}`)
  } else if (t === 'gradings') {
    const [l, e] = await Promise.all([get('grading_lines', { eq: { grading_id: id } }), get('tray_moves', { eq: { grading_id: id } })]);
    sheet('Grading', h`${kv({ Batch: 'B' + x.planting_id, Leader: nm('workers', x.leader_id), 'Trays emptied': e.map(y => `${num(y.qty)} (${nm('tray_types', y.tray_type_id)})`).join(', '), ...base })}${slip(`Grading B${x.planting_id}`, x.date, x.leader_id, l, l[0]?.basis, id, 'g')}${editDel(t, id, () => gradingForm(id))}`)
  } else if (t === 'payments') sheet('Payment', h`${kv({ Name: nm('parties', x.party_id) || nm('workers', x.worker_id), Type: x.type === 'advance' ? 'Advance' : 'Payment', Amount: inr(x.amount), Mode: x.mode, Reference: x.ref, Load: x.loading_id && 'L' + x.loading_id, ...base })}${editDel(t, id, () => payForm(x))}`);
  else if (t === 'material_use') sheet('Material used', h`${kv({ Material: nm('materials', x.material_id), Quantity: num(x.qty) + ' ' + M.materials_.get(x.material_id)?.unit, Batch: x.planting_id ? 'B' + x.planting_id : 'Whole nursery', Purpose: x.purpose, ...base })}${editDel(t, id, () => useForm(x))}`);
  else if (t === 'tray_moves') sheet('Tray entry', h`${kv({ Entry: TM[x.kind], Customer: nm('parties', x.party_id), Tray: nm('tray_types', x.tray_type_id), Trays: num(x.qty), Batch: x.planting_id && 'B' + x.planting_id, ...base })}${x.grading_id || x.closing_id ? h`<p class="soft">This came from ${x.grading_id ? 'a grading entry' : 'closing the batch'}. Change it there.</p>` : editDel(t, id, () => trayForm(x))}`);
  else if (t === 'vehicle_costs') sheet(x.kind, h`${kv({ Vehicle: M.vehicles_.get(x.vehicle_id)?.number, Load: x.loading_id && 'L' + x.loading_id, Amount: inr(x.amount), 'Paid by': x.paid_by === 'driver' ? nm('workers', x.driver_id) + ', from advance' : 'Nursery', 'Bill number': x.bill_no, ...base })}${editDel(t, id, () => costForm(x))}`);
  else if (t === 'deductions') sheet('Deduction', h`${kv({ From: nm('workers', x.worker_id) || nm('parties', x.party_id), Load: x.loading_id && 'L' + x.loading_id, Reason: x.reason, 'Damaged plants': x.plants && num(x.plants), Amount: inr(x.amount), ...base })}${editDel(t, id, () => deductForm(x))}`);
  else if (t === 'salaries') sheet('Salary', h`${kv({ Worker: nm('workers', x.worker_id), Month: x.month, Amount: inr(x.amount), 'Entered by': by(x.created_by) })}${master() ? h`<div class="acts">${on('Delete', () => remove(t, id), 'bad')}</div>` : ''}`);
}

/* ---------- pages ---------- */
const P = {};
P.home = async () => {
  const L = lv(), nur = L === 1 || L === 4, gen = L === 2 || L === 4, own = L >= 3, no = Promise.resolve([]);
  const [rq, pl, b, rd, mt, tr, trips, dcs, bal, bills, pays] = await Promise.all([get('v_requirements', { eq: { open: true } }), nur ? get('v_places') : no, nur ? get('v_batches', { isNull: 'closed_on' }) : no, get('v_ready'), nur ? get('v_materials') : no, nur ? get('v_trays') : no, gen || own ? get('v_trips', { in: ['status', ['loading', 'way', 'count', 'bill']] }) : no, get('v_dcs', { isNull: 'billed_on' }), own ? get('v_balances') : no, own ? get('v_bills', { order: [['date', false]] }) : no, own ? get('payments', { from: mfrom() }) : no]);
  store.set('seenReq', Math.max(0, ...rq.map(r => r.id))); badge(rq.length); const part = [];
  part.push(h`<div class="head"><h1>${L === 1 ? 'Nursery today' : L === 2 ? 'Loads today' : L === 3 ? 'Business today' : 'Today'}</h1>${canOwn() ? on('New requirement', () => reqForm()) : L === 2 ? on('New load', () => loadForm()) : ''}</div>`);
  const mist = M.locations.filter(l => l.kind === 'mist' && (l.active || pl.some(p => p.location_id === l.id)));
  if (master() && (!M.clones.length || !mist.length)) part.push(h`<div class="note"><b>Fill these first:</b> nursery details, clones, chambers and beds, trays in stock. Then add your running batches from Nursery.<br><a href="#/masters/settings">Open Masters</a></div>`);
  part.push(h`<h2>Requirements to send</h2>${list(rq.map(reqRow), 'No requirement is waiting.')}`);
  if (own) {
    const kind = x => x.who === 'worker' ? (M.workers_.get(x.pid)?.type === 'driver' ? 'driver' : 'worker') : M.parties_.get(x.pid)?.kind, s = (k, sg) => sum(bal.filter(x => kind(x) === k && N(x.balance) * sg > 0), x => Math.abs(x.balance)), cust = bal.filter(x => kind(x) === 'customer' && N(x.balance) > 0).sort((a, c) => c.balance - a.balance), adv = bal.filter(x => kind(x) !== 'customer' && N(x.balance) < 0), ism = d => d >= mfrom();
    part.push(h`<h2>Money</h2><div class="stages"><div><b>${inr(s('customer', 1))}</b>To receive</div><div><b>${inr(s('source', 1))}</b>To pay other nurseries</div><div><b>${inr(s('supplier', 1) + s('worker', 1) + s('driver', 1) + s('transporter', 1))}</b>To pay suppliers, workers, vehicles</div><div><b>${inr(sum(adv, x => -x.balance))}</b>Advances with others</div></div>
    <div class="stages"><div><b>${inr(sum(bills.filter(x => ism(x.date)), x => x.total))}</b>Billed this month</div><div><b>${inr(sum(pays.filter(x => payKind(x) === 'customer'), x => x.amount))}</b>Received this month</div><div><b>${inr(sum(pays.filter(x => payKind(x) !== 'customer'), x => x.amount))}</b>Paid this month</div></div><div class="acts"><a class="btn" href="#/pay">Payment entry</a><a class="btn alt" href="#/reports">Reports</a></div>
    <h2>Customer balances</h2>${list(cust.slice(0, 8).map(x => rowA('#/party/' + x.pid, nm('parties', x.pid), '', inr(x.balance))), 'Nothing to receive.')}${adv.length ? h`<h2>Advances given</h2>${list(adv.slice(0, 8).map(x => rowA(`#/${x.who}/${x.pid}`, nm(x.who === 'worker' ? 'workers' : 'parties', x.pid), { supplier: 'Supplier', worker: 'Worker', driver: 'Driver', source: 'Other nursery', transporter: 'Vehicle owner' }[kind(x)], inr(-x.balance))))}` : ''}`)
  }
  if (gen || own) {
    const g = (s, t, e) => { const x = dcs.filter(d => d.status === s); return x.length || e ? h`<h2>${t}</h2>${list(x.map(dcRow), e)}` : '' };
    part.push(h`${g('loading', 'Loading now', '')}${g('way', 'On the way', 'No vehicle is on the way.')}${g('count', 'Count to be confirmed', '')}${g('bill', 'Bills to make', '')}`)
  } else if (dcs.some(d => d.status === 'way' || d.status === 'count')) part.push(h`<h2>Confirm delivery and count</h2>${list(dcs.filter(d => d.status === 'way' || d.status === 'count').map(dcRow))}`);
  if (gen) { const v = M.vehicles.filter(x => x.active && x.own); if (v.length) part.push(h`<h2>Own vehicles</h2>${list(v.map(x => { const t = trips.find(t => t.vehicle_id === x.id && (t.status === 'loading' || t.status === 'way')), e = docDue(x); return rowA('#/vehicle/' + x.id, x.number, e.length ? h`<span class="warn">${e.join(', ')}</span>` : nm('workers', x.default_driver_id), h`<span class="tag ${t ? 'due' : 'ok'}">${t ? ST[t.status] : 'Free'}</span>`) }))}`) }
  if (nur) {
    const bm = new Map(b.map(x => [x.id, x])), md = M.s.mist_days, ch = mist.map(l => { const q = pl.filter(p => p.location_id === l.id), s = q.map(p => p.since).sort()[0]; return { l, q, trays: sum(q, p => p.trays), d: s ? Math.max(0, days(s)) : null } }), at = k => sum(b, x => x.mist + x.hardening + x.bed ? x.growing * x[k] / (x.mist + x.hardening + x.bed) : 0), low = mt.filter(m => m.low_level != null && N(m.stock) <= N(m.low_level));
    const todo = [...ch.filter(c => c.d >= md && c.q.length).map(c => rowBtn(`${c.l.name} is ready to unload`, `Day ${c.d}, ${num(c.trays)} trays`, h`<span class="tag due">Shift</span>`, () => shiftForm(null, c.l.id))),
    ...b.filter(x => x.stage === 'hardening' && days(x.since) >= M.s.hardening_days).map(x => rowA('#/batch/' + x.id, `B${x.id} is ready for the open nursery`, `${days(x.since)} days in hardening`, h`<span class="tag due">Shift</span>`)),
    ...b.filter(x => x.stage === 'bed' && days(x.last_graded || x.since) >= M.s.bed_days).map(x => rowA('#/batch/' + x.id, `B${x.id} can be graded`, `${days(x.last_graded || x.since)} days since ${x.last_graded ? 'last grading' : 'reaching open nursery'}, ${num(x.growing)} plants left`, h`<span class="tag due">Grade</span>`)),
    ...low.map(m => rowA('#/production/materials', `${m.name} is low`, `${num(m.stock)} ${m.unit} left`, h`<span class="tag due">Buy</span>`))];
    part.push(h`<h2>Nursery work due</h2>${list(todo, 'No nursery work is due today.')}${mist.length ? h`<h2>Mist chambers</h2><p class="soft small" style="margin:0">One dot for each day, up to ${md} days.</p><div class="chambers">${ch.map(c => h`<a class="chamber ${c.q.length && c.d >= md ? 'due' : ''}" href="${c.q.length ? '#/batch/' + c.q[0].planting_id : '#/production/batches'}"><b>${c.l.name}</b><div class="cells" aria-hidden="true">${Array.from({ length: md }, (_, i) => h`<i class="${c.d != null && i < c.d ? 'f' : ''}"></i>`)}</div><p>${c.q.length ? h`${c.d >= md ? h`<b>Unload now</b>, day ` : 'Day '}${c.d}<br>${'Clone ' + [...new Set(c.q.map(p => nm('clones', bm.get(p.planting_id)?.clone_id)))].join(', ')}<br>${num(c.trays)} trays` : 'Empty'}</p></a>`)}</div>` : ''}
    <h2>Plants growing now</h2><div class="stages"><div><b>${num(Math.round(at('mist')))}</b>Mist chambers</div><div><b>${num(Math.round(at('hardening')))}</b>Hardening</div><div><b>${num(Math.round(at('bed')))}</b>Open nursery</div><div><b>${num(sum(rd, r => r.ready))}</b>Ready to dispatch</div></div><h2>Trays</h2>${table([['Type', t => t.name], ['Empty', t => num(t.empty), 'r'], ['In use', t => num(t.in_use), 'r'], ['With customers', t => num(t.with_customers), 'r']], tr)}`)
  }
  part.push(h`<h2>Ready plants, by clone</h2>${list(rd.filter(r => r.ready).map(r => h`<div class="row"><b>${r.name}</b><span class="num">${num(r.ready)}</span></div>`), 'No ready plants yet. They appear here after grading.')}<p><a class="btn alt" href="#/track">Track a DC, batch or coppice load</a></p>`);
  return h`${part}`
};
P.production = async (tab = 'batches') => {
  const T = [['batches', 'Batches'], ['purchases', 'Purchases'], ['shifts', 'Shifting'], ['gradings', 'Grading'], ['materials', 'Materials'], ['trays', 'Trays']], o = { desc: 1, order: [['date', false]], limit: LIM * more }; let body, add = '';
  if (tab === 'batches') { const b = await get('v_batches', o); add = on('New planting', () => plantingForm()); body = h`${list(b.map(x => rowA('#/batch/' + x.id, `B${x.id}, clone ${nm('clones', x.clone_id)}`, `Planted ${dt(x.date)}, ${num(x.planted)} plants${x.closed_on ? '' : `, ${num(x.growing)} growing`}`, h`<span class="tag ${x.closed_on ? '' : 'ok'}">${STAGE[x.stage]}</span>${x.ready ? h`<span class="sub">${num(x.ready)} ready</span>` : ''}`)), 'No plantings yet. Add a coppice load in Purchases, then a new planting here.')}${moreBtn(b)}` }
  if (tab === 'purchases') { const [p, l] = await Promise.all([get('purchases', o), get('v_loads', o)]), lm = new Map(l.map(x => [x.id, x])); add = on('New purchase', () => purchaseForm()); body = h`${list(p.map(x => { const c = lm.get(x.id); return rowBtn(x.kind === 'coppice' ? `Coppice load C${x.id}, clone ${nm('clones', x.clone_id)}` : nm('materials', x.material_id) || `Trays, ${nm('tray_types', x.tray_type_id)}`, `${dt(x.date)}, ${x.supplier_id ? nm('parties', x.supplier_id) : 'own ' + x.plot}`, h`${x.pay_mode === 'own' ? '' : x.pay_mode === 'piece' && !c?.planted ? 'Pending count' : inr(c ? c.amount : x.amount)}${c ? h`<span class="sub">${num(c.planted)} planted</span>` : h`<span class="sub">${num(x.qty)}</span>`}`, () => view('purchases', x.id)) }), 'No purchases yet.')}${moreBtn(p)}` }
  if (tab === 'shifts') { const s = await get('shifts', o), wk = s.length ? await get('v_work', { eq: { tbl: 'shifts' }, in: ['rid', s.map(x => x.id)] }) : []; add = on('Shift trays', () => shiftForm()); body = h`${list(s.map(x => { const y = wk.filter(z => z.rid === x.id); return rowBtn(y[0]?.stage || 'Shifting', `${dt(x.date)}, from ${nm('locations', x.from_id)}, ${nm('workers', x.leader_id)}`, h`${num(sum(y, z => z.trays))} trays<span class="sub">${inr(sum(y, z => z.amount))}</span>`, () => view('shifts', x.id)) }), 'No shifting yet.')}${moreBtn(s)}` }
  if (tab === 'gradings') { const g = await get('gradings', o), l = g.length ? await get('grading_lines', { in: ['grading_id', g.map(x => x.id)] }) : []; add = on('New grading', () => gradingForm()); body = h`${list(g.map(x => { const y = l.filter(z => z.grading_id === x.id); return rowBtn(`B${x.planting_id}, ${num(sum(y, z => z.plants))} graded`, `${dt(x.date)}, ${nm('workers', x.leader_id)}`, h`${num(sum(y, z => z.ready ?? z.plants))} ready`, () => view('gradings', x.id)) }), 'No grading yet.')}${moreBtn(g)}` }
  if (tab === 'materials') { const [s, u] = await Promise.all([get('v_materials'), get('material_use', o)]); add = on('Material used', () => useForm()); body = h`${list(s.map(m => h`<div class="row"><b>${m.name}</b><span class="num">${num(m.stock)} ${m.unit} ${m.low_level != null && N(m.stock) <= N(m.low_level) ? h`<span class="tag due">Low</span>` : ''}</span></div>`), 'No materials yet. The Master user adds them under More.')}<h2>Used</h2>${list(u.map(x => rowBtn(nm('materials', x.material_id), `${dt(x.date)}${x.planting_id ? ', B' + x.planting_id : ''}${x.purpose ? ', ' + x.purpose : ''}`, `${num(x.qty)} ${M.materials_.get(x.material_id)?.unit || ''}`, () => view('material_use', x.id))), 'Nothing entered yet.')}${moreBtn(u)}` }
  if (tab === 'trays') { const [t, m, c] = await Promise.all([get('v_trays'), get('tray_moves', o), get('v_customer_trays')]); add = on('Tray entry', () => trayForm()); body = h`${table([['Type', x => x.name], ['Empty', x => num(x.empty), 'r'], ['In use', x => num(x.in_use), 'r'], ['With customers', x => num(x.with_customers), 'r'], ['Damaged', x => num(x.damaged), 'r']], t)}<h2>Trays with customers</h2>${list(c.map(x => rowA('#/party/' + x.party_id, nm('parties', x.party_id), nm('tray_types', x.tray_type_id), num(x.trays))), 'No trays are pending with customers.')}<h2>Entries</h2>${list(m.map(x => rowBtn(TM[x.kind], `${dt(x.date)}${x.party_id ? ', ' + nm('parties', x.party_id) : ''}${x.planting_id ? ', B' + x.planting_id : ''}`, num(x.qty), () => view('tray_moves', x.id))), 'No entries yet.')}${moreBtn(m)}` }
  return h`<div class="head"><h1>Nursery</h1>${canEntry() ? add : ''}</div>${tabs('production', tab, T)}${body}`
};
P.batch = async id => {
  id = +id; const [b, l, g, u, sl, pl, pt] = await Promise.all([one('v_batches', id), get('planting_lines', { eq: { planting_id: id } }), get('gradings', { eq: { planting_id: id }, order: [['date', true]] }), get('material_use', { eq: { planting_id: id }, order: [['date', true]] }), get('shift_lines', { eq: { planting_id: id } }), get('v_places', { eq: { planting_id: id } }), one('plantings', id)]);
  if (!b) return h`<h1>Batch not found</h1>`; const [sh, gl, tr, wk, cl] = await Promise.all([sl.length ? get('shifts', { in: ['id', sl.map(x => x.shift_id)] }) : [], g.length ? get('grading_lines', { in: ['grading_id', g.map(x => x.id)] }) : [], get('v_trace', { eq: { planting_id: id } }), get('v_work', { eq: { planting_id: id }, order: [['step', true]] }), b.load_id ? one('v_loads', b.load_id) : null]);
  const ev = [...sl.map(x => { const s = sh.find(y => y.id === x.shift_id); return { d: s.date, a: `Shifted to ${nm('locations', x.to_id)}`, b: `From ${nm('locations', s.from_id)}`, e: `${num(x.trays)} trays`, f: () => view('shifts', s.id) } }), ...g.map((x, i) => { const y = gl.filter(z => z.grading_id === x.id); return { d: x.date, a: `Grading ${i + 1}`, b: `${num(sum(y, z => z.plants))} graded`, e: `${num(sum(y, z => z.ready ?? z.plants))} ready`, f: () => view('gradings', x.id) } }), ...u.map(x => ({ d: x.date, a: nm('materials', x.material_id), b: x.purpose || 'Material used', e: num(x.qty) + ' ' + M.materials_.get(x.material_id)?.unit, f: () => view('material_use', x.id) })), ...tr.map(x => ({ d: x.loading_date, a: `Loaded to ${x.vehicle_no}`, b: x.dc_no ? `${x.dc_no}, ${nm('parties', x.customer_id)}` : 'DC not made yet', e: h`${num(x.plants)} plants${x.confirmed != null ? h`<span class="sub">${num(x.confirmed)} delivered</span>` : ''}`, f: () => location.hash = x.dc_id ? '#/track/dc/' + x.dc_id : '#/load/' + x.loading_id }))].sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
  return h`<h1>Batch B${id}, clone ${nm('clones', b.clone_id)}</h1>${kv({ Stage: b.closed_on ? `Closed on ${dt(b.closed_on)}` : `${STAGE[b.stage]}, ${days(b.since)} days`, Planted: `${dt(b.date)} (${days(b.date)} days ago)`, 'Coppice load': b.load_id ? `C${b.load_id}, ${b.supplier_id ? nm('parties', b.supplier_id) : 'own plantation'}` : 'Running batch, planted before using this app', Place: pl.map(p => `${nm('locations', p.location_id)}: ${num(p.trays)} trays`).join(', '), 'Entered by': by(pt.created_by), Notes: pt.notes })}
  <div class="stages"><div><b>${num(b.planted)}</b>Planted</div><div><b>${num(b.ready)}</b>Ready ${pct(b.ready, b.planted)}</div><div><b>${num(b.growing)}</b>Still growing</div><div><b>${num(b.scrapped)}</b>Scrapped</div><div><b>${num(b.loaded)}</b>Loaded</div><div><b>${num(b.delivered)}</b>Delivered</div></div>
  ${canEntry() && !b.closed_on ? h`<div class="acts">${on('Grade', () => gradingForm(null, id))}${canSales() && b.ready_left > 0 ? on('Load to vehicle', () => loadForm({ pid: id }), 'alt') : ''}${pl[0] ? on('Shift trays', () => shiftForm(null, pl[0].location_id), 'alt') : ''}${on('Material used', () => useForm(null, id), 'alt')}${on('Close batch', () => closeForm(b), 'alt')}</div>` : ''}
  ${b.closed_on && b.ready_left > 0 && canSales() ? h`<div class="acts">${on('Load to vehicle', () => loadForm({ pid: id }))}</div>` : ''}
  ${b.closed_on && master() ? h`<div class="acts">${on('Reopen batch', () => remove('closings', b.closing_id), 'alt')}</div>` : ''}
  ${b.load_id ? h`<h2>Planting payment, ${nm('workers', b.leader_id)}</h2>${slip(`Planting B${id}, clone ${nm('clones', b.clone_id)}`, b.date, b.leader_id, l, l[0]?.basis, id, 'p')}` : ''}
  <h2>What happened</h2>${list(ev.map(x => rowBtn(x.a, `${dt(x.d)}, ${x.b}`, x.e, x.f)), 'Nothing after planting yet.')}<h2>Payments for this batch, stage by stage</h2>${stageCost(b, cl, wk)}${editDel('plantings', id, () => plantingForm(id), '#/production/batches')}${await history([['plantings', id]])}`
};
const stageCost = (b, cl, wk) => {
  const cop = cl && cl.planted ? N(cl.amount) * b.planted / cl.planted : 0, rows = [...(cl ? [{ stage: 'Coppices', who: cl.supplier_id ? nm('parties', cl.supplier_id) : 'Own plantation', date: cl.date, amount: cop, f: () => view('purchases', cl.id) }] : []), ...wk.map(w => ({ ...w, who: nm('workers', w.leader_id), f: () => w.tbl === 'plantings' ? null : view(w.tbl, w.rid) }))], t = sum(rows, x => x.amount);
  return h`${table([['Stage', x => { const k = 'a' + ++actN; act[k] = x.f; return h`${x.tbl === 'plantings' ? x.stage : h`<a href="#" data-act="${k}">${x.stage}</a>`}<br><span class="soft small">${dt(x.date)}</span>` }], ['Paid to', x => x.who], ['Work', x => [x.trays && num(x.trays) + ' trays', x.plants && num(x.plants) + ' plants'].filter(Boolean).join(', ')], ['Amount', x => inr(Math.round(x.amount * 100) / 100), 'r']], rows, ['Total', '', '', inr(Math.round(t * 100) / 100)])}<p class="soft small">${b.ready ? `About ${inr(Math.round(t * 100 / b.ready) / 100)} for each ready plant so far. ` : ''}These are work amounts. When one entry covers many batches, it is divided between them. Chemicals, pith, trays, transport and salaries are not included.</p>`
};
/* back tracking: DC > loading > grading > open nursery > hardening > mist chamber > planting > coppice supplier */
async function trail(t, wk, conf) {
  const step = (a, d, who, extra, amt, href) => h`<li><b>${href ? h`<a href="${href}">${a}</a>` : a}</b><span class="when">${d}</span>${who || extra ? h`<span class="sub">${[who, extra].filter(Boolean).join(', ')}</span>` : ''}${amt != null ? h`<span class="sub">Work amount ${inr(Math.round(amt * 100) / 100)}</span>` : ''}</li>`;
  const w = wk.filter(x => x.planting_id === t.planting_id && x.tbl !== 'loadings' && t.planting_id).sort((a, b) => b.date.localeCompare(a.date) || b.step - a.step), ld = wk.find(x => x.k === 'l' + t.id);
  return h`<section class="trail"><h2>${t.source === 'other' ? nm('parties', t.source_party_id) : t.planting_id ? 'Own nursery, batch B' + t.planting_id : 'Own nursery'}, clone ${nm('clones', t.clone_id)}: ${num(t.plants)} plants</h2><ol>
  ${conf && t.confirmed != null ? step('Delivered', dt(conf), nm('parties', t.customer_id), `${num(t.confirmed)} plants confirmed`) : ''}
  ${step(`Loaded to ${t.vehicle_no}`, dt(t.loading_date), nm('workers', t.loading_leader), `${num(t.trays)} trays`, ld?.amount, '#/load/' + t.loading_id)}
  ${t.source === 'other' ? step(`Supplied by ${nm('parties', t.source_party_id)}`, '', M.parties_.get(t.source_party_id)?.address, t.source_ref ? 'Their details: ' + t.source_ref : 'Their batch details were not entered', null, '#/party/' + t.source_party_id) : !t.planting_id ? step('Ready stock from before using this app', '', '', 'No earlier record') : h`
  ${w.map(x => step(x.stage, dt(x.date), nm('workers', x.leader_id), [x.trays && num(x.trays) + ' trays', x.plants && num(x.plants) + ' plants', x.tbl === 'plantings' && t.chambers].filter(Boolean).join(', '), x.amount, x.tbl === 'plantings' ? '#/batch/' + t.planting_id : null))}
  ${t.load_id ? step(`Coppice load C${t.load_id}`, dt(t.coppice_date), t.supplier_id ? 'Supplier ' + nm('parties', t.supplier_id) : 'Own mother plantation ' + (t.plot || ''), t.supplier_id ? M.parties_.get(t.supplier_id)?.address : '', null, t.supplier_id ? '#/party/' + t.supplier_id : null) : step('Running batch, planted before using this app', dt(t.planted_on), '', 'Now or first placed in ' + (t.chambers || ''))}`}</ol></section>`
}
P.track = async (kind, id) => {
  const find = async () => {
    const q = $('#find').value.trim().toUpperCase().replace(/\s/g, ''), m = q.match(/^([BCL])0*(\d+)$/), go = x => location.hash = x; if (!q) return;
    if (m) { const t = { B: 'v_batches', C: 'v_loads', L: 'v_trips' }[m[1]]; if (!await one(t, +m[2])) return alert(`${q} was not found.`); return go({ B: '#/batch/', C: '#/track/coppice/', L: '#/load/' }[m[1]] + +m[2]) }
    const d = (await get('v_dcs', { desc: 1 })).filter(x => x.no.toUpperCase() === q || (x.bill_no || '').toUpperCase() === q || (/^\d+$/.test(q) && x.seq === +q && x.fy === fyOf(today()))); if (!d.length) return alert('Not found. Enter a DC or bill number, or B, C or L with a number, such as B12.'); go('#/track/dc/' + d[0].id)
  };
  if (kind === 'dc') {
    const [d, t] = await Promise.all([one('v_dcs', +id), get('v_trace', { eq: { dc_id: +id } })]); if (!d) return h`<h1>DC not found</h1>`; const pid = [...new Set(t.map(x => x.planting_id).filter(Boolean))], ls = [...new Set(t.map(x => x.loading_id))];
    const wk = [...(pid.length ? await get('v_work', { in: ['planting_id', pid] }) : []).filter(x => x.tbl !== 'loadings'), ...await get('v_work', { eq: { tbl: 'loadings' }, in: ['rid', ls] })];
    return h`<h1>Track ${d.no}</h1>${kv({ Customer: nm('parties', d.customer_id), Date: dt(d.date), Vehicle: d.vehicle_no, Plants: `${num(d.plants)} loaded${d.confirmed_on ? `, ${num(d.confirmed)} confirmed` : ''}`, Bill: d.bill_no })}<div class="acts noprint">${on('Print or save PDF', () => window.print())}<a class="btn alt" href="#/dc/${d.id}">Open DC</a></div>${await Promise.all(t.map(x => trail(x, wk, d.confirmed_on)))}<p class="soft small">Work amounts of planting, shifting and grading are for the whole batch. The loading amount is for these plants only.</p>`
  }
  if (kind === 'coppice') {
    const [c, b] = await Promise.all([one('v_loads', +id), get('v_batches', { eq: { load_id: +id } })]); if (!c) return h`<h1>Coppice load not found</h1>`; const t = b.length ? await get('v_trace', { in: ['planting_id', b.map(x => x.id)] }) : [];
    return h`<h1>Track coppice load C${c.id}</h1>${kv({ From: c.supplier_id ? nm('parties', c.supplier_id) : 'Own plantation ' + c.plot, Date: dt(c.date), Clone: nm('clones', c.clone_id), Planted: num(c.planted) + ' plants' })}<h2>Batches</h2>${table([['Batch', x => h`<a href="#/batch/${x.id}">B${x.id}</a>`], ['Stage', x => STAGE[x.stage]], ['Planted', x => num(x.planted), 'r'], ['Ready', x => num(x.ready), 'r'], ['Loaded', x => num(x.loaded), 'r'], ['Delivered', x => num(x.delivered), 'r']], b)}<h2>Loads sent</h2>${table([['Loading', x => h`<a href="#/load/${x.loading_id}">L${x.loading_id}</a>`], ['DC', x => x.dc_id ? h`<a href="#/track/dc/${x.dc_id}">${x.dc_no}</a>` : 'Not made'], ['Customer', x => nm('parties', x.customer_id)], ['Plants', x => num(x.plants), 'r']], t, ['Total', '', '', num(sum(t, x => x.plants))])}`
  }
  const rec = await get('v_dcs', { desc: 1, order: [['date', false]], limit: 15 });
  return h`<h1>Track</h1><p>Enter a DC or bill number, or a batch (B12), coppice load (C5) or loading (L8).</p><div class="acts"><label class="f" style="flex:1;min-width:200px"><span>Number</span><input id="find" autocomplete="off"></label></div>${on('Track', find)}<h2>Recent DCs</h2>${list(rec.map(x => rowA('#/track/dc/' + x.id, x.no, `${dt(x.date)}, ${nm('parties', x.customer_id)}`, num(x.plants))), 'No DCs yet.')}`
};
/* ---------- requirements, loads, DCs ---------- */
const reqRow = r => rowA('#/req/' + r.id, `${nm('parties', r.customer_id)}, R${r.id}`, `${dt(r.date)}, by ${by(r.created_by)}`, h`${num(r.open ? r.pending : r.plants)} plants<br><span class="tag ${r.open ? 'due' : 'ok'}">${r.open ? 'To send' : 'Completed'}</span>`);
P.req = async id => {
  id = +id; const [r, l, d] = await Promise.all([one('v_requirements', id), get('requirement_lines', { eq: { requirement_id: id } }), get('v_dcs', { eq: { requirement_id: id } })]); if (!r) return h`<h1>Requirement not found</h1>`;
  const dl = d.length ? await get('dc_lines', { in: ['dc_id', d.map(x => x.id)] }) : [], text = `${M.s.nursery_name}\nNew load requirement R${id}\nCustomer: ${nm('parties', r.customer_id)}\n${l.map(x => `Clone ${nm('clones', x.clone_id)}: ${num(x.plants)} plants`).join('\n')}${r.notes ? '\n' + r.notes : ''}`;
  return h`<h1>Requirement R${id}</h1>${kv({ Customer: nm('parties', r.customer_id), Date: dt(r.date), 'Asked by': by(r.created_by), Status: r.open ? `${num(r.pending)} plants to send` : 'Completed' + (r.closed_by ? ', closed by ' + by(r.closed_by) : ''), Notes: r.notes })}${table([['Clone', x => nm('clones', x.clone_id)], ['Needed', x => num(x.plants), 'r'], ['Sent', x => num(sum(dl.filter(y => y.clone_id === x.clone_id), y => y.plants)), 'r']], l, ['Total', num(r.plants), num(r.sent)])}
  <div class="acts">${r.open && canSales() ? on('Create load and DC', () => loadForm({ req: id })) : ''}${canOwn() || canSales() ? on('Send on WhatsApp', () => window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'), 'alt') : ''}${r.open ? on('Set as completed', step('close_requirement', { p_id: id, p_close: true }, 'Set this requirement as completed?'), 'alt') : r.closed_at ? on('Open again', step('close_requirement', { p_id: id, p_close: false }), 'alt') : ''}</div>
  <h2>Loads sent</h2>${list(d.map(dcRow), 'No load yet.')}${editDel('requirements', id, () => reqForm(id), '#/loads/reqs')}${await history([['requirements', id]])}`
};
const dcRow = x => rowA('#/dc/' + x.id, x.no, `${dt(x.date)}, ${nm('parties', x.customer_id)}`, h`${num(x.confirmed_on ? x.confirmed : x.plants)}<br>${stTag(x.status)}`);
const tripRowA = x => rowA('#/load/' + x.id, `L${x.id}, ${x.vehicle_no}`, `${dt(x.date)}, ${x.customers}`, h`${num(x.plants)} plants<br>${stTag(x.status)}`);
P.loads = async (tab = 'all') => {
  const T = [['all', 'Loads'], ['reqs', 'Requirements'], ['dcs', 'DCs'], ...(canSales() ? [['bills', 'Bills'], ['orders', 'Orders'], ['others', 'Others\' plants']] : [])], o = { desc: 1, order: [['date', false]], limit: LIM * more }; let body, add = '';
  if (!T.some(t => t[0] === tab)) tab = 'all';
  if (tab === 'all') { const l = await get('v_trips', o); add = canSales() && on('New load', () => loadForm()); body = h`${list(l.map(tripRowA), 'No loads yet.')}${moreBtn(l)}` }
  if (tab === 'reqs') { const r = await get('v_requirements', { ...o, order: [['open', false], ['date', false]] }); add = canOwn() && on('New requirement', () => reqForm()); body = h`${list(r.map(reqRow), 'No requirements yet. The Owner adds them.')}${moreBtn(r)}` }
  if (tab === 'dcs') { const d = await get('v_dcs', o); add = canSales() && on('New load', () => loadForm()); body = h`${list(d.map(dcRow), 'No DCs yet.')}${moreBtn(d)}` }
  if (tab === 'bills') { const b = await get('v_bills', o); body = h`${list(b.map(x => rowA('#/bill/' + x.id, x.no, `${dt(x.date)}, ${nm('parties', x.customer_id)}`, h`${inr(x.total)}<span class="sub">${N(x.received) >= N(x.total) ? 'Received' : inr(x.total - x.received) + ' balance'}</span>`)), 'No bills yet. A bill is made from a DC after the count is confirmed.')}${moreBtn(b)}` }
  if (tab === 'orders') { const [r, l, d] = await Promise.all([get('orders', o), get('order_lines'), get('v_dcs')]); add = canOwn() && on('New order', () => orderForm()); body = h`${list(r.map(x => { const q = sum(l.filter(y => y.order_id === x.id), y => y.plants), s = sum(d.filter(y => y.order_id === x.id), y => y.plants); return rowA('#/order/' + x.id, `O${x.id}, ${nm('parties', x.customer_id)}`, `${dt(x.date)}${x.po_ref ? ', ' + x.po_ref : ''}`, h`${num(s)} of ${num(q)}<br><span class="tag ${s >= q ? 'ok' : ''}">${s >= q ? 'Completed' : num(q - s) + ' to send'}</span>`) }), 'No orders yet.')}${moreBtn(r)}` }
  if (tab === 'others') { const p = await get('v_other_plants', o); body = h`${table([['Date', x => dt(x.date)], ['DC', x => h`<a href="#/dc/${x.dc_id}">${x.dc_no}</a>`], ['From', x => h`<a href="#/party/${x.party_id}">${nm('parties', x.party_id)}</a>`], ['Clone', x => nm('clones', x.clone_id)], ['Plants', x => num(x.plants), 'r'], ['To pay', x => x.source_rate == null ? 'Rate not set' : inr(x.amount), 'r']], p)}<p class="soft small">A line appears here after its rate is entered. Others are paid for plants loaded. Enter damages as a deduction on the load.</p>${moreBtn(p)}` }
  return h`<div class="head"><h1>Loads</h1>${add || ''}</div>${tabs('loads', tab, T)}${body}`
};
P.load = async id => {
  id = +id; const o = await one('v_trips', id); if (!o) return h`<h1>Load not found</h1>`; const seen = canSales();
  const [d, c, dd, pay, op] = await Promise.all([get('v_dcs', { eq: { loading_id: id } }), get('vehicle_costs', { eq: { loading_id: id } }), get('deductions', { eq: { loading_id: id } }), get('payments', { eq: { loading_id: id } }), seen ? get('v_other_plants', { eq: { loading_id: id } }) : []]), l = await get('dc_lines', { in: ['dc_id', d.map(x => x.id)] });
  const src = [...new Set(l.filter(x => x.source === 'other').map(x => x.source_party_id))], whos = [...(o.driver_id ? [['w' + o.driver_id, `Driver ${nm('workers', o.driver_id)}`]] : []), ...(o.transporter_id ? [['p' + o.transporter_id, `Vehicle owner ${nm('parties', o.transporter_id)}`]] : []), ...src.map(p => ['p' + p, nm('parties', p)])];
  const text = `${M.s.nursery_name}\nLoad L${id}, ${dt(o.date)}\nVehicle: ${o.vehicle_no}\nLoading group: ${nm('workers', o.leader_id)}\n${num(o.trays)} trays, ${num(o.plants)} plants\nRate: ${o.rate} ${LB[o.basis].toLowerCase()}\nTotal: ${inr(o.amount)}`, ph = (M.workers_.get(o.leader_id)?.phone || '').replace(/\D/g, '').slice(-10);
  let acc = ''; if (seen) { const rt = l.length ? await get('dc_rates', { in: ['dc_line_id', l.map(x => x.id)] }) : [], bl = d.filter(x => x.bill_id), bills = bl.length ? await get('v_bills', { in: ['dc_id', bl.map(x => x.id)] }) : []; const sale = sum(d, x => { const b = bills.find(b => b.dc_id === x.id); return b ? b.total : sum(l.filter(y => y.dc_id === x.id), y => (y.confirmed ?? y.plants) * N(rt.find(z => z.dc_line_id === y.id)?.rate)) }), oc = sum(op, x => x.amount), cut = sum(dd.filter(x => src.includes(x.party_id) && x.party_id !== o.transporter_id), x => x.amount), rows = [['Sale value' + (bills.length < d.length ? ' (not fully billed)' : ''), sale], ['Others\' plants', -oc], ['Deducted from others', cut], ['Loading', -o.amount], ['Transport', -o.transport_cost]].filter((x, i) => !i || x[1]); acc = h`<h2>Accounts of this load</h2>${table([['', x => x[0]], ['Amount', x => inr(x[1]), 'r']], rows, ['Left after these costs', inr(sum(rows, x => x[1]))])}${l.some(y => { const z = rt.find(z => z.dc_line_id === y.id); return z?.rate == null || (y.source === 'other' && z?.source_rate == null) }) ? h`<p class="warn">Some rates are not entered yet, so this is not final.</p>` : ''}<p class="soft small">Growing cost of your own plants is not included here. See it on the batch page.</p>` }
  const st = (t, on, who) => h`<div class="row"><span><b>${t}</b><span class="sub">${on ? (who ? 'by ' + by(who) : '') : 'Pending'}</span></span><span class="end num">${on ? dt(new Date(on).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) : ''}</span></div>`;
  return h`<div class="head"><h1>Load L${id}</h1>${stTag(o.status)}</div>${kv({ Date: dt(o.date), Vehicle: `${o.vehicle_no}, ${TR[o.transport].toLowerCase()}`, Driver: [o.driver_name, o.driver_phone].filter(Boolean).join(', '), 'Loading group': nm('workers', o.leader_id), 'Loading payment': seen || canEntry() ? `${inr(o.amount)} (${inr(o.rate)} ${LB[o.basis].toLowerCase()})` : '', Notes: o.notes })}
  <h2>DCs on this load</h2>${list(d.map(dcRow), '')}
  <div class="acts">${seen && !o.left_at ? h`${on('Vehicle left', step('load_left', { p_id: id }))}${on('Another DC on this vehicle', () => loadForm({ load: id }), 'alt')}` : ''}${o.leader_id ? on('Loading slip on WhatsApp', () => window.open(`https://wa.me/${ph.length === 10 ? '91' + ph : ''}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'), 'alt') : ''}</div>
  ${table([['From', x => x.source === 'other' ? h`<a href="#/party/${x.source_party_id}">${nm('parties', x.source_party_id)}</a>` : x.planting_id ? h`<a href="#/batch/${x.planting_id}">Own, B${x.planting_id}</a>` : 'Own, before app'], ['Clone', x => nm('clones', x.clone_id)], ['Trays', x => num(x.trays), 'r'], ['Plants', x => num(x.plants), 'r'], ['Good', x => x.confirmed == null ? '' : num(x.confirmed), 'r']], l, ['Total', '', num(o.trays), num(o.plants), l.every(x => x.confirmed != null) ? num(sum(l, x => x.confirmed)) : ''])}
  <h2>Transport</h2>${o.transport === 'customer' ? h`<p class="soft">Customer's own vehicle. No driver payment or trip expenses.</p>` : h`${table([['Item', x => x[0]], ['', x => x[1]], ['Amount', x => inr(x[2]), 'r']], [...(o.transport === 'own' ? [['Driver pay', o.driver_name, o.driver_pay]] : [[`Vehicle hire`, `${nm('parties', o.transporter_id)}, ${o.hire_rate ?? 0} ${(HB[o.hire_basis] || '').toLowerCase()}${o.hire_basis === 'km' ? `, ${num(o.km)} km` : ''}`, o.hire_amount]]), ...c.map(x => { const k = 'a' + ++actN; act[k] = () => view('vehicle_costs', x.id); return [h`<a href="#" data-act="${k}">${x.kind}</a>`, x.paid_by === 'driver' ? 'paid by driver' : 'paid by nursery', x.amount] }), ...dd.filter(x => x.party_id === o.transporter_id && x.party_id || x.worker_id).map(x => { const k = 'a' + ++actN; act[k] = () => view('deductions', x.id); return [h`<a href="#" data-act="${k}">Deduction</a>`, x.reason, -x.amount] })], ['Total', '', inr(o.transport_cost)])}${o.plants ? h`<p class="soft small">${inr(Math.round(o.transport_cost * 100 / o.plants) / 100)} for each plant.</p>` : ''}`}
  ${dd.some(x => src.includes(x.party_id) && x.party_id !== o.transporter_id) ? h`<h2>Damages debited to others</h2>${list(dd.filter(x => src.includes(x.party_id) && x.party_id !== o.transporter_id).map(x => rowBtn(nm('parties', x.party_id), x.reason, inr(x.amount), () => view('deductions', x.id))))}` : ''}
  ${pay.length ? h`<h2>Advances for this trip</h2>${list(pay.map(x => rowBtn(nm('workers', x.worker_id) || nm('parties', x.party_id), dt(x.date), inr(x.amount), () => view('payments', x.id))))}` : ''}
  <div class="acts">${seen ? h`${o.transport === 'own' ? on('Add trip expense', () => costForm(null, { loading_id: id }), 'alt') : ''}${on('Trip details', () => tripForm(o), 'alt')}${whos.length ? on('Deduction or penalty', () => deductForm(null, { loading_id: id }, whos), 'alt') : ''}` : ''}${o.driver_id || o.transporter_id ? on('Give advance', () => payForm(null, { ...(o.driver_id ? { worker_id: o.driver_id } : { party_id: o.transporter_id }), type: 'advance', loading_id: id }), 'alt') : ''}</div>
  ${acc}<h2>Who did what</h2>${list([st('Load and DC created', o.created_at || o.date, o.created_by), st('Vehicle left', o.left_at, o.left_by), ...d.flatMap(x => [st(`${x.no} delivered`, x.delivered_on, x.delivered_by), st(`${x.no} count confirmed`, x.confirmed_on, x.confirmed_by), st(`${x.no} billed`, x.billed_on)])])}${await history([['loadings', id]])}`
};
P.dc = async id => {
  id = +id; const [d, l] = await Promise.all([one('v_dcs', id), get('dc_lines', { eq: { dc_id: id } })]); if (!d) return h`<h1>DC not found</h1>`; const seen = canSales(), rt = seen && l.length ? await get('dc_rates', { in: ['dc_line_id', l.map(x => x.id)] }) : [], q = (x, k) => rt.find(y => y.dc_line_id === x.id)?.[k];
  return h`<div class="head"><h1>${d.no}</h1>${stTag(d.status)}</div>${kv({ Customer: nm('parties', d.customer_id), Destination: d.delivery_place, Date: dt(d.date), Load: h`<a href="#/load/${d.loading_id}">L${d.loading_id}</a>`, Vehicle: d.vehicle_no, Driver: [d.driver_name, d.driver_phone].filter(Boolean).join(', '), Requirement: d.requirement_id && h`<a href="#/req/${d.requirement_id}">R${d.requirement_id}</a>`, Order: d.order_id && seen && h`<a href="#/order/${d.order_id}">O${d.order_id}</a>`, Bill: d.bill_no, Notes: d.notes, 'Created by': by(d.created_by) })}
  ${table([['Clone', x => nm('clones', x.clone_id)], ['From', x => x.source === 'own' ? 'Own' + (x.planting_id ? `, B${x.planting_id}` : '') : nm('parties', x.source_party_id)], ['Trays', x => num(x.trays), 'r'], ['Plants', x => num(x.plants), 'r'], ['Good', x => x.confirmed == null ? '' : num(x.confirmed), 'r'], ...(seen ? [['Rate', x => q(x, 'rate') == null ? 'Not set' : inr(q(x, 'rate')), 'r']] : [])], l, ['Total', '', num(d.trays), num(d.plants), d.confirmed == null ? '' : num(d.confirmed), ...(seen ? [''] : [])])}
  <div class="acts">${seen && !d.left_at ? on('Vehicle left', step('load_left', { p_id: d.loading_id })) : ''}${d.left_at && !d.delivered_on ? on('Delivered', step('dc_delivered', { p_id: id, p_date: today() })) : ''}${!d.billed_on && d.left_at ? on(d.confirmed_on ? 'Change count' : 'Enter confirmed count', () => confirmForm(d), d.delivered_on && !d.confirmed_on ? '' : 'alt') : ''}${seen && d.confirmed_on && !d.billed_on ? on('Make bill', () => billForm(d)) : ''}${seen && d.bill_id ? h`<a class="btn" href="#/bill/${d.bill_id}">Open bill</a>` : ''}<a class="btn alt" href="#/print/dc/${id}">Print DC</a>${seen && !d.billed_on ? on('Set rates', () => ratesForm(d), 'alt') : ''}${seen && !d.delivered_on ? on('Change customer', () => custForm(d), 'alt') : ''}<a class="btn alt" href="#/track/dc/${id}">Track to supplier</a></div>${d.billed_on ? '' : editDel('dcs', id, () => loadForm({ dc: id }), '#/loads/dcs')}${await history([['dcs', id], ['dc_rates', id]])}`
};

/* ---------- transport pages ---------- */
const docDue = v => DOCS.filter(([k]) => v[k] && days(today(), v[k]) <= 30).map(([k, l]) => `${l} ${days(today(), v[k]) < 0 ? 'expired' : 'ends'} ${dt(v[k])}`);
P.transport = async (tab = 'vehicles') => {
  if (!canSales()) return h`<h1>Transport</h1><p>Your access level does not include transport.</p>`; const T = [['vehicles', 'Vehicles'], ['trips', 'Trips'], ['drivers', 'Drivers'], ['costs', 'Expenses'], ['owners', 'Vehicle owners']], o = { desc: 1, order: [['date', false]], limit: LIM * more }; let body, add = '';
  const bal = async () => new Map((await get('v_balances')).map(b => [b.who + b.pid, b.balance]));
  if (tab === 'vehicles') { const run = await get('v_trips', { in: ['status', ['loading', 'way']] }), row = v => { const t = run.find(r => r.vehicle_id === v.id), e = docDue(v); return rowA('#/vehicle/' + v.id, v.number, e.length ? h`<span class="warn">${e.join(', ')}</span>` : v.own ? (nm('workers', v.default_driver_id) || 'No usual driver') : nm('parties', v.transporter_id), h`<span class="tag ${t ? 'due' : 'ok'}">${t ? `L${t.id}, ${ST[t.status].toLowerCase()}` : 'Free'}</span>`) }; add = on('New vehicle', () => vehicleForm()); body = h`<h2>Own vehicles</h2>${list(M.vehicles.filter(v => v.own && v.active).map(row), 'No own vehicles yet.')}<h2>Others' vehicles</h2>${list(M.vehicles.filter(v => !v.own && v.active).map(row), 'None yet.')}` }
  if (tab === 'trips') { const l = await get('v_trips', { ...o, in: ['transport', ['own', 'hired']] }); body = h`${list(l.map(x => rowA('#/load/' + x.id, `L${x.id}, ${x.vehicle_no}`, `${dt(x.date)}, ${x.driver_name || ''}`, h`${inr(x.transport_cost)}<span class="sub">${num(x.plants)} plants</span>`)), 'No trips yet.')}${moreBtn(l)}` }
  if (tab === 'drivers') { const b = await bal(); add = on('New driver', addDriver); body = h`<p class="soft small">Trip pay and expenses paid by the driver, less advances, payments and penalties.</p>${list(M.workers.filter(w => w.type === 'driver' && (w.active || N(b.get('worker' + w.id)))).map(w => rowA('#/worker/' + w.id, w.name, w.phone, balTag(b.get('worker' + w.id)))), 'No drivers yet.')}` }
  if (tab === 'costs') { const c = await get('vehicle_costs', o); add = on('New expense', () => costForm()); body = h`${list(c.map(x => rowBtn(`${x.kind}, ${M.vehicles_.get(x.vehicle_id)?.number || ''}`, `${dt(x.date)}${x.loading_id ? ', L' + x.loading_id : ''}, ${x.paid_by === 'driver' ? 'paid by driver' : 'paid by nursery'}`, inr(x.amount), () => view('vehicle_costs', x.id))), 'No expenses yet.')}${moreBtn(c)}` }
  if (tab === 'owners') { const b = await bal(); add = on('New owner', () => partyForm('transporter')); body = list(M.parties.filter(p => p.kind === 'transporter' && (p.active || N(b.get('party' + p.id)))).map(p => rowA('#/party/' + p.id, p.name, p.phone, balTag(b.get('party' + p.id)))), 'No vehicle owners yet.') }
  return h`<div class="head"><h1>Transport</h1>${add}</div>${tabs('transport', tab, T)}${body}`
};
P.vehicle = async id => {
  const v = M.vehicles_.get(+id); if (!v || !canSales()) return h`<h1>Vehicle not found</h1>`; const [t, c] = await Promise.all([get('v_trips', { eq: { vehicle_id: v.id }, desc: 1 }), get('vehicle_costs', { eq: { vehicle_id: v.id }, order: [['date', false]] })]), mt = c.filter(x => !x.loading_id), tot = sum(t, x => x.transport_cost) + sum(mt, x => x.amount), p = sum(t, x => x.plants);
  return h`<h1>${v.number}</h1>${kv({ Owner: v.own ? 'Own vehicle' : nm('parties', v.transporter_id), 'Usual driver': v.own ? nm('workers', v.default_driver_id) : v.driver_name, Capacity: v.capacity && num(v.capacity) + ' trays', ...Object.fromEntries(DOCS.map(([k, l]) => [l, dt(v[k])])), Notes: v.notes })}${docDue(v).map(e => h`<p class="warn">${e}</p>`)}<div class="stages"><div><b>${num(t.length)}</b>Trips</div><div><b>${num(p)}</b>Plants carried</div><div><b>${inr(tot)}</b>Total cost</div><div><b>${p ? inr(Math.round(tot * 100 / p) / 100) : ''}</b>Per plant</div></div><div class="acts">${v.own ? on('Add expense', () => costForm(null, { vehicle_id: v.id })) : ''}${on('Edit vehicle', () => vehicleForm(v), 'alt')}</div><h2>Maintenance and other expenses</h2>${list(mt.map(x => rowBtn(x.kind, `${dt(x.date)}${x.notes ? ', ' + x.notes : ''}`, inr(x.amount), () => view('vehicle_costs', x.id))), 'None yet.')}<h2>Trips</h2>${list(t.slice(0, 50).map(x => rowA('#/load/' + x.id, `L${x.id}, ${x.customers}`, `${dt(x.date)}, ${num(x.plants)} plants`, inr(x.transport_cost))), 'No trips yet.')}${await history([['vehicles', v.id]])}`
};

/* ---------- payment entry ---------- */
const PAYK = () => [...(canOwn() ? [['customer', 'Received from customer'], ['source', 'Paid to other nursery or person']] : []), ['supplier', 'Paid to supplier'], ['worker', 'Paid to worker or group leader'], ['driver', 'Paid to driver'], ['transporter', 'Paid to vehicle owner']];
const payKind = p => p.worker_id ? (M.workers_.get(p.worker_id)?.type === 'driver' ? 'driver' : 'worker') : M.parties_.get(p.party_id)?.kind;
async function payEntry(kind) {
  const bl = new Map((await get('v_balances')).map(b => [b.who + b.pid, b.balance])), isW = k => k === 'worker' || k === 'driver', key = x => (isW(x.k) ? 'worker' : 'party') + x.who;
  return openForm({ title: 'Payment entry', saveLabel: 'Save payment', v: { date: today(), k: kind || '', type: 'payment', mode: 'Cash' }, fields: x => [F('k', 'Payment', { type: 'select', req: 1, wide: 1, opts: PAYK() }), x.k && F('who', 'Name', { type: 'select', req: 1, wide: 1, opts: isW(x.k) ? live('workers', w => (w.type === 'driver') === (x.k === 'driver') && (x.k === 'driver' || w.is_leader || w.type === 'regular' || !w.leader_id)) : live('parties', p => p.kind === x.k) }), DATE, F('amount', 'Amount', { ...num0, req: 1 }), F('type', 'Type', { type: 'select', req: 1, opts: [['payment', 'Payment'], ['advance', 'Advance']] }), F('mode', 'Mode', { type: 'select', req: 1, opts: ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'DD'].map(m => [m, m]) }), F('ref', 'Reference number'), NOTE], hook: (x, k) => { if (k === 'k') x.who = '' }, summary: x => { if (!x.who) return ''; const b = N(bl.get(key(x))), a = b - N(x.amount), rc = x.k === 'customer', w = n => n === 0 ? 'settled' : `${inr(Math.abs(n))} ${n > 0 ? (rc ? 'to receive' : 'to pay') : 'advance'}`; return h`Now ${w(b)}. After this entry <b>${w(a)}</b>.${rc ? ' Adjusted against the oldest bills first.' : ''}` }, save: x => save('payments', { date: x.date, type: x.type, mode: x.mode, amount: x.amount, ref: x.ref, notes: x.notes, [isW(x.k) ? 'worker_id' : 'party_id']: x.who }) })
}
P.pay = async () => { const p = await get('payments', { desc: 1, order: [['date', false]], limit: LIM * more }); return h`<div class="head"><h1>Payments</h1>${canEntry() ? on('New payment', () => payEntry()) : ''}</div><div class="acts">${PAYK().slice(0, 2).map(([k, l]) => on(l, () => payEntry(k), 'alt'))}</div>${list(p.map(x => { const rc = payKind(x) === 'customer'; return rowBtn(nm('parties', x.party_id) || nm('workers', x.worker_id), `${dt(x.date)}, ${x.type === 'advance' ? 'advance' : rc ? 'received' : 'paid'}, ${x.mode}${x.loading_id ? ', L' + x.loading_id : ''}`, h`${rc ? '+' : '-'}${inr(x.amount)}<span class="sub">by ${by(x.created_by)}</span>`, () => view('payments', x.id)) }), 'No payments yet.')}${moreBtn(p)}` };

/* ---------- history of changes ---------- */
const FL = { customer_id: 'Customer', delivery_place: 'Destination', rate: 'Rate', source_rate: 'Rate paid to them', driver_pay: 'Driver pay', hire_rate: 'Hire rate', hire_basis: 'Hire basis', vehicle_no: 'Vehicle', driver_name: 'Driver', confirmed_on: 'Count confirmed', delivered_on: 'Delivered', left_at: 'Vehicle left', amount: 'Amount', date: 'Date', leader_id: 'Group leader', requirement_id: 'Requirement', order_id: 'Order', closed_at: 'Completed', opening_ready: 'Opening stock', opening_stock: 'Opening stock' }, HIDE = ['vehicle_id', 'driver_id', 'transporter_id', 'driver_phone', 'live_on'];
const fval = (k, v) => v == null ? 'blank' : k === 'customer_id' || k === 'supplier_id' || k === 'party_id' ? nm('parties', v) : k === 'leader_id' || k === 'worker_id' ? nm('workers', v) : k === 'clone_id' ? nm('clones', v) : /_at$/.test(k) ? dt(new Date(v).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) : /^\d{4}-\d\d-\d\d$/.test(v) ? dt(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
const lineTxt = l => (l || []).map(x => [x.worker_id && nm('workers', x.worker_id), x.clone_id && nm('clones', x.clone_id), x.trays && x.trays + ' trays', x.plants && x.plants + ' plants', x.ready != null && x.ready !== '' && x.ready + ' ready', x.qty && x.qty, x.rate != null && x.rate !== '' && 'rate ' + x.rate].filter(Boolean).join(' ')).join('; ') || 'none';
const chText = c => c.action === 'deleted' ? 'Deleted' + (c.data.no ? ' ' + c.data.no : '') + (c.data.amount ? ', ' + inr(c.data.amount) : '') : c.action === 'lines' ? (lineTxt(c.data.before) === lineTxt(c.data.after) ? '' : `Lines changed from ${lineTxt(c.data.before)} to ${lineTxt(c.data.after)}`) : (c.tbl === 'dc_rates' ? `Clone ${c.data.clone}: ` : '') + Object.entries(c.data).filter(([k, v]) => Array.isArray(v) && !HIDE.includes(k)).map(([k, v]) => `${FL[k] || k.replace(/_id$/, '').replace(/_/g, ' ')} ${v[0] == null ? 'set to' : `${fval(k, v[0])} changed to`} ${fval(k, v[1])}`).join(', ');
const when = t => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\//g, '-');
async function history(keys) { const c = (await Promise.all(keys.map(([tbl, rid]) => get('changes', { eq: { tbl, rid } })))).flat().filter(x => chText(x)).sort((a, b) => a.id - b.id); return c.length ? h`<h2>Changes made</h2><div class="list">${c.map(x => h`<div class="row"><span><b>${by(x.by)}</b><span class="sub">${chText(x)}</span></span><span class="end small">${when(x.at)}</span></div>`)}</div>` : '' }
P.order = async id => {
  id = +id; const [o, l, d] = await Promise.all([one('orders', id), get('order_lines', { eq: { order_id: id } }), get('v_dcs', { eq: { order_id: id } })]); if (!o) return h`<h1>Order not found</h1>`; const dl = d.length ? await get('dc_lines', { in: ['dc_id', d.map(x => x.id)] }) : []; const seen = {}; const sent = c => seen[c] ? 0 : (seen[c] = 1, sum(dl.filter(x => x.clone_id === c), x => x.plants));
  return h`<h1>Order O${id}</h1>${kv({ Customer: nm('parties', o.customer_id), Date: dt(o.date), 'PO number': o.po_ref, 'Delivery place': o.delivery_place, Notes: o.notes, 'Entered by': by(o.created_by) })}${table([['Clone', x => nm('clones', x.clone_id)], ['Ordered', x => num(x.plants), 'r'], ['Sent', x => num(x._s = sent(x.clone_id)), 'r'], ['Rate', x => inr(x.rate), 'r']], l, ['Total', num(sum(l, x => x.plants)), num(sum(dl, x => x.plants)), ''])}${canSales() ? h`<div class="acts">${on('Create load and DC', () => loadForm({ order: id }))}${canOwn() ? on('Receive payment', () => payForm(null, { party_id: o.customer_id, type: 'advance', ref: 'O' + id }), 'alt') : ''}</div>` : ''}<h2>Loads</h2>${list(d.map(x => rowA('#/dc/' + x.id, x.no, dt(x.date), num(x.plants))), 'No loads sent yet.')}${editDel('orders', id, () => orderForm(id), '#/loads/orders')}`
};
P.bill = async id => {
  id = +id; const [b, l] = await Promise.all([one('v_bills', id), get('bill_lines', { eq: { bill_id: id } })]); if (!b) return h`<h1>Bill not found</h1>`; const bal = (await get('v_balances', { eq: { who: 'party', pid: b.customer_id } }))[0];
  return h`<h1>${b.no}</h1>${kv({ Customer: h`<a href="#/party/${b.customer_id}">${nm('parties', b.customer_id)}</a>`, Date: dt(b.date), 'Received for this bill': `${inr(b.received)}, balance ${inr(b.total - b.received)}`, 'Customer\'s total balance': inr(bal?.balance), Notes: b.notes, 'Entered by': by(b.created_by) })}${table([['Clone', x => nm('clones', x.clone_id)], ['Plants', x => num(x.plants), 'r'], ['Rate', x => inr(x.rate), 'r'], ['Amount', x => inr(x.amount), 'r']], l, ['Total with charges', num(b.plants), '', inr(b.total)])}<div class="acts"><a class="btn" href="#/print/bill/${id}">Print bill</a>${canOwn() ? on('Receive payment', () => payForm(null, { party_id: b.customer_id }), 'alt') : ''}<a class="btn alt" href="#/dc/${b.dc_id}">Open DC</a></div>${editDel('bills', id, () => billForm(null, id), '#/loads/bills')}${await history([['bills', id], ['dc_rates', b.dc_id]])}`
};
const balTag = (n, recv) => N(n) === 0 ? h`<span class="soft">Settled</span>` : h`${inr(Math.abs(n))}<span class="sub">${N(n) > 0 ? (recv ? 'to receive' : 'to pay') : 'advance'}</span>`;
P.accounts = async (tab = 'supplier') => {
  const T = [['supplier', 'Suppliers'], ['workers', 'Workers'], ...(canSales() ? [['source', 'Others'], ['customer', 'Customers']] : [])]; if (!T.some(t => t[0] === tab)) tab = 'supplier'; const bl = new Map((await get('v_balances')).map(b => [b.who + b.pid, b.balance])); let body, add = '';
  if (tab === 'workers') {
    const w = M.workers.filter(x => x.type !== 'driver' && (x.active || N(bl.get('worker' + x.id)))), row = x => rowA('#/worker/' + x.id, x.name + (x.is_leader ? ', group leader' : ''), x.type === 'regular' ? 'Regular worker' : 'Piece rate', bl.has('worker' + x.id) ? balTag(bl.get('worker' + x.id)) : ''); add = canEntry() && on('New worker', () => workerForm());
    body = h`<div class="acts"><a class="btn alt" href="#/attendance">Attendance</a>${canEntry() ? on('Monthly salaries', salaryForm, 'alt') : ''}</div>${w.filter(x => x.is_leader).map(L => h`<h2>${L.name}'s group</h2>${list([row(L), ...w.filter(x => x.leader_id === L.id).map(row)])}`)}<h2>${w.some(x => x.is_leader) ? 'Not in a group' : 'Workers'}</h2>${list(w.filter(x => !x.is_leader && !w.some(L => L.is_leader && L.id === x.leader_id)).map(row), 'None.')}`
  } else { const p = M.parties.filter(x => x.kind === tab && (x.active || N(bl.get('party' + x.id)))); add = (tab === 'supplier' ? canEntry() : canSales()) && on('New ' + (tab === 'source' ? 'name' : tab), () => partyForm(tab)); const t = sum(p, x => bl.get('party' + x.id)); body = h`${tab === 'source' ? h`<p class="soft small">Other nurseries and persons whose plants you sell.</p>` : ''}${list(p.map(x => rowA('#/party/' + x.id, x.name, [x.phone, x.supplies || x.customer_type].filter(Boolean).join(', '), balTag(bl.get('party' + x.id), tab === 'customer'))), 'No names yet.')}<p>Net ${tab === 'customer' ? 'to receive' : 'to pay'}: <b>${inr(t)}</b></p>` }
  return h`<div class="head"><h1>Accounts</h1>${add}</div><div class="acts"><a class="btn alt" href="#/pay">Payment entry</a></div>${tabs('accounts', tab, T)}${body}`
};
async function account(who, x, recv, canPay, edit) {
  const l = await get('v_ledger', { eq: { who, pid: x.id } }); let run = 0; const rows = l.map(r => (run += N(r.due) - N(r.paid), { ...r, run }));
  return h`<p style="font-size:22px;margin:10px 0"><b>${inr(Math.abs(run))}</b> ${run === 0 ? 'balance' : run > 0 ? (recv ? 'to receive' : 'to pay') : 'advance balance'}</p><div class="acts noprint">${canPay ? on(recv ? 'Receive payment' : 'Pay', () => payForm(null, { [who + '_id']: x.id })) : ''}${!recv && x.kind !== 'supplier' && canSales() || x.kind === 'supplier' && canSales() ? on('Deduction', () => deductForm(null, { [who + '_id']: x.id }), 'alt') : ''}${on('Print', () => window.print(), 'alt')}${master() ? on('Edit details', edit, 'alt') : ''}</div>${table([['Date', r => dt(r.date)], ['Details', r => { const k = 'a' + ++actN; act[k] = () => view(r.tbl, r.rid); return h`<a href="#" data-act="${k}">${r.what}</a>` }], [recv ? 'Billed' : 'Work or supply', r => N(r.due) ? inr(r.due) : '', 'r'], [recv ? 'Received' : 'Paid', r => N(r.paid) ? inr(r.paid) : '', 'r'], ['Balance', r => inr(r.run), 'r']], rows, ['', 'Total', inr(sum(l, r => r.due)), inr(sum(l, r => r.paid)), inr(run)])}`
}
P.party = async id => { const x = M.parties_.get(+id); if (!x || (!canSales() && (x.kind === 'customer' || x.kind === 'source'))) return h`<h1>Name not found</h1>`; const recv = x.kind === 'customer', tr = recv ? await get('v_customer_trays', { eq: { party_id: x.id } }) : []; return h`<h1>${x.name}</h1>${kv({ Phone: x.phone, Address: x.address, GSTIN: x.gstin, Supplies: x.supplies, Notes: x.notes, 'Trays to return': tr.map(t => `${num(t.trays)} (${nm('tray_types', t.tray_type_id)})`).join(', ') })}${tr.length && (canEntry() || canSales()) ? h`<div class="noprint">${on('Trays returned', () => trayForm(null, { kind: 'returned', party_id: x.id, tray_type_id: tr[0].tray_type_id }), 'alt')}</div>` : ''}${await account('party', x, recv, x.kind === 'supplier' || x.kind === 'transporter' ? canEntry() : canOwn(), () => partyForm(x.kind, x))}` };
P.worker = async id => { const x = M.workers_.get(+id); if (!x) return h`<h1>Worker not found</h1>`; return h`<h1>${x.name}</h1>${kv({ Phone: x.phone, Type: x.type === 'regular' ? `Regular, ${inr(x.salary)} a month` : x.type === 'driver' ? 'Driver' : 'Piece rate', Group: x.is_leader ? 'Group leader' : x.leader_id ? nm('workers', x.leader_id) + "'s group" : '', Members: x.is_leader ? M.workers.filter(w => w.leader_id === x.id).map(w => w.name).join(', ') : '' })}${x.leader_id && x.type === 'piece' ? h`<p class="soft">Piece-rate payment goes to ${nm('workers', x.leader_id)}'s account. This worker's own counts are in Reports, Worker counts.</p>` : ''}${await account('worker', x, false, canEntry(), () => workerForm(x))}` };
P.attendance = async (d = today()) => {
  const reg = M.workers.filter(w => w.active && w.type === 'regular'), a = new Map((await get('attendance', { eq: { date: d } })).map(x => [x.worker_id, x.status])), ed = master() || (canEntry() && d === today()), canAdd = canEntry();
  const set = (w, s) => async () => { try { const r = { worker_id: w, date: d, status: s }; const q = a.has(w) ? await sb.from('attendance').update({ status: s }).eq('worker_id', w).eq('date', d).select() : await sb.from('attendance').insert(r).select(); if (!ok(q).length) throw Error('Only the Master user can change an earlier day.'); route(true) } catch (e) { alert(plain(e)) } };
  return h`<h1>Attendance</h1><label class="f" style="max-width:240px;margin:14px 0"><span>Date</span><input type="date" max="${today()}" value="${d}" data-go="#/attendance/"></label><p class="soft small">P present, H half day, A absent. For your record only, salary is not reduced.</p>${list(reg.map(w => h`<div class="row"><b>${w.name}</b><span class="seg">${['P', 'H', 'A'].map(s => { const k = 'a' + ++actN; act[k] = set(w.id, s); return h`<button data-act="${k}" class="${s} ${a.get(w.id) === s ? 'on' : ''}" aria-pressed="${a.get(w.id) === s}" aria-label="${w.name} ${{ P: 'present', H: 'half day', A: 'absent' }[s]}" ${ed || (canAdd && !a.has(w.id)) ? '' : raw('disabled')}>${s}</button>` })}</span></div>`), 'No regular workers yet. Add them in Accounts, Workers.')}`
};

/* ---------- printing ---------- */
const letterhead = () => h`<h1>${M.s.nursery_name}</h1><p class="c">${M.s.address}</p><p class="c">${[M.s.phone && 'Phone: ' + M.s.phone, M.s.email, M.s.gstin && 'GSTIN: ' + M.s.gstin].filter(Boolean).join('   ')}</p>`;
const gt = (cols, rows, foot) => h`<table class="g"><thead><tr>${cols.map(c => h`<th class="${c[2] || ''}">${c[0]}</th>`)}</tr></thead><tbody>${rows.map((r, i) => h`<tr>${cols.map(c => h`<td class="${c[2] || ''}">${c[1](r, i)}</td>`)}</tr>`)}${(foot || []).map(f => h`<tr>${f.map((x, i) => h`<td class="${cols[i][2] || ''}"><b>${x}</b></td>`)}</tr>`)}</tbody></table>`;
P.print = async (kind, id) => {
  id = +id; let body; const s = M.s, cust = c => h`<p>To</p><p><b>${c?.name}</b></p><p>${c?.address}</p>${c?.phone ? h`<p>Phone: ${c.phone}</p>` : ''}${c?.gstin ? h`<p>GSTIN: ${c.gstin}</p>` : ''}`; const sign = (l) => h`<div class="sign"><span>${l}</span><span class="r">For ${s.nursery_name}<br><br><br>Authorised signatory</span></div>`;
  if (kind === 'dc') {
    const [d, l] = await Promise.all([one('v_dcs', id), get('dc_lines', { eq: { dc_id: id } })]); const o = d.order_id && canSales() && await one('orders', d.order_id); const g = Object.values(l.reduce((a, x) => { const k = x.clone_id + '|' + x.tray_type_id; (a[k] ||= { ...x, trays: 0, plants: 0 }); a[k].trays += x.trays; a[k].plants += x.plants; return a }, {}));
    body = h`${letterhead()}<h2>Delivery Challan</h2><div class="two"><div>${cust(M.parties_.get(d.customer_id))}<p>Delivery at: ${d.delivery_place}</p></div><div><p>DC No: <b>${d.no}</b></p><p>Date: <b>${dt(d.date)}</b></p>${o?.po_ref ? h`<p>Order No: ${o.po_ref}</p>` : ''}<p>Vehicle No: <b>${d.vehicle_no}</b></p><p>Driver: ${d.driver_name}</p><p>Driver phone: ${d.driver_phone}</p></div></div>
    ${gt([['S.No', (x, i) => i + 1], ['Description', x => `Eucalyptus clonal plants, clone ${nm('clones', x.clone_id)}`], ['HSN', () => s.hsn], ['Tray type', x => nm('tray_types', x.tray_type_id)], ['Trays', x => num(x.trays), 'r'], ['Plants', x => num(x.plants), 'r']], g, [['', 'Total', '', '', num(d.trays), num(d.plants)]])}
    <p style="margin-top:12px">This is not a bill. The bill will be made after the plant count is confirmed.</p>${s.dc_terms ? h`<p style="white-space:pre-line">${s.dc_terms}</p>` : ''}<div class="two" style="margin-top:14px"><p>Good plants received: ______________</p><p>Trays returned: ______________</p></div>${sign("Receiver's signature, name and date")}`
  } else if (kind === 'bill') {
    const [b, l] = await Promise.all([one('v_bills', id), get('bill_lines', { eq: { bill_id: id } })]), d = await one('v_dcs', b.dc_id), o = d.order_id && await one('orders', d.order_id), ro = Math.round((N(b.total) - N(b.sub_total) - N(b.freight) + N(b.discount)) * 100) / 100; const f = (t, v) => ['', t, '', '', '', v];
    body = h`${letterhead()}<h2>Bill of Supply</h2><div class="two"><div>${cust(M.parties_.get(b.customer_id))}</div><div><p>Bill No: <b>${b.no}</b></p><p>Date: <b>${dt(b.date)}</b></p><p>DC No: ${d.no}, ${dt(d.date)}</p>${o?.po_ref ? h`<p>Order No: ${o.po_ref}</p>` : ''}<p>Vehicle No: ${d.vehicle_no}</p><p>Delivered at: ${d.delivery_place}</p></div></div>
    ${gt([['S.No', (x, i) => i + 1], ['Description', x => `Eucalyptus clonal plants, clone ${nm('clones', x.clone_id)}`], ['HSN', () => s.hsn], ['Plants', x => num(x.plants), 'r'], ['Rate', x => num(x.rate), 'r'], ['Amount (₹)', x => N(x.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 'r']], l, [N(b.freight) && f('Freight or other charges', num(b.freight)), N(b.discount) && f('Discount', '-' + num(b.discount)), ro && f('Round off', num(ro)), ['', 'Total', '', num(b.plants), '', inr(b.total)]].filter(Boolean))}
    <p style="margin-top:10px">Rupees ${words(b.total)} only</p><p>GST: Nil</p>${s.bank_account ? h`<p style="margin-top:12px"><b>Bank details</b></p><p>${s.bank_name}, ${s.bank_branch}</p><p>Account No: ${s.bank_account}, IFSC: ${s.bank_ifsc}</p>` : ''}${b.notes ? h`<p>${b.notes}</p>` : ''}${s.bill_terms ? h`<p style="white-space:pre-line;margin-top:10px">${s.bill_terms}</p>` : ''}${sign('')}`
  } else {
    const g = kind === 'grading', x = await one(g ? 'gradings' : 'plantings', id), l = await get(g ? 'grading_lines' : 'planting_lines', { eq: { [g ? 'grading_id' : 'planting_id']: id } }), cl = g ? (await one('plantings', x.planting_id)).clone_id : x.clone_id;
    body = h`<h1>${s.nursery_name}</h1><h2>${g ? 'Grading' : 'Planting'} payment slip</h2><div class="two"><p>Group leader: <b>${nm('workers', x.leader_id)}</b></p><p>Date: <b>${dt(x.date)}</b></p><p>Batch: B${g ? x.planting_id : id}</p><p>Clone: ${nm('clones', cl)}</p></div>${gt([['S.No', (y, i) => i + 1], ['Worker', y => nm('workers', y.worker_id)], ['Tray', y => nm('tray_types', y.tray_type_id)], ['Trays', y => num(y.trays), 'r'], ['Plants', y => num(y.plants), 'r'], [l[0]?.basis === 'tray' ? 'Rate per tray' : 'Rate per plant', y => num(y.rate), 'r'], ['Amount', y => inr(y.amount), 'r']], l, [['', 'Total', '', num(sum(l, y => y.trays)), num(sum(l, y => y.plants)), '', inr(sum(l, y => y.amount))]])}<div class="sign"><span>Received by (group leader)</span><span>Paid by</span></div>`
  }
  return h`<div class="acts noprint">${on('Print or save PDF', () => { const t = document.title; document.title = kind + '-' + id; window.print(); document.title = t })}${on('Back', () => history.back(), 'alt')}</div>${kind === 'dc' ? ['ORIGINAL FOR CONSIGNEE', 'DUPLICATE FOR TRANSPORTER', 'TRIPLICATE FOR CONSIGNER'].map(c => h`<div class="paper"><p class="r">${c}</p>${body}</div>`) : h`<div class="paper">${body}</div>`}`
};

/* ---------- reports ---------- */
const mfrom = () => today().slice(0, 8) + '01';
const R = {
  loads: ['Load accounts', async r => { const t = await get('v_trips', { ...r, order: [['date', true]] }); return [[['Load', x => h`<a href="#/load/${x.id}">L${x.id}</a>`], ['Date', x => dt(x.date)], ['DC No', x => x.dc_nos], ['Customer', x => x.customers], ['Vehicle', x => x.vehicle_no], ['Status', x => ST[x.status]], ['Plants', x => num(x.plants), 'r'], ['Loading pay', x => inr(x.amount), 'r'], ['Driver pay', x => inr(x.driver_pay), 'r'], ['Trip expenses', x => inr(x.costs), 'r'], ['Vehicle hire', x => inr(x.hire_amount), 'r'], ['Deductions', x => inr(N(x.hire_cut) + N(x.penalty)), 'r'], ['Transport cost', x => inr(x.transport_cost), 'r'], ['Per plant', x => x.plants ? inr(Math.round(x.transport_cost * 100 / x.plants) / 100) : '', 'r']], t, ['Total', '', '', '', '', '', num(sum(t, x => x.plants)), inr(sum(t, x => x.amount)), inr(sum(t, x => x.driver_pay)), inr(sum(t, x => x.costs)), inr(sum(t, x => x.hire_amount)), inr(sum(t, x => N(x.hire_cut) + N(x.penalty))), inr(sum(t, x => x.transport_cost)), '']] }],
  vehicles: ['Vehicle expenses', async r => { const [t, c] = await Promise.all([get('v_trips', r), get('vehicle_costs', r)]), l = M.vehicles.map(v => { const a = t.filter(x => x.vehicle_id === v.id), b = c.filter(x => x.vehicle_id === v.id && !x.loading_id); return { v, n: a.length, p: sum(a, x => x.plants), t: sum(a, x => x.transport_cost), m: sum(b, x => x.amount) } }).filter(x => x.n || x.m); return [[['Vehicle', x => x.v.number], ['Owner', x => x.v.own ? 'Own' : nm('parties', x.v.transporter_id)], ['Trips', x => num(x.n), 'r'], ['Plants', x => num(x.p), 'r'], ['Trip cost', x => inr(x.t), 'r'], ['Maintenance and others', x => inr(x.m), 'r'], ['Total', x => inr(x.t + x.m), 'r'], ['Per plant', x => x.p ? inr(Math.round((x.t + x.m) * 100 / x.p) / 100) : '', 'r']], l, ['Total', '', num(sum(l, x => x.n)), num(sum(l, x => x.p)), inr(sum(l, x => x.t)), inr(sum(l, x => x.m)), inr(sum(l, x => x.t + x.m)), '']] }],
  deductions: ['Deductions, damages and penalties', async r => { const d = await get('deductions', { ...r, order: [['date', true]] }); return [[['Date', x => dt(x.date)], ['Name', x => nm('workers', x.worker_id) || nm('parties', x.party_id)], ['Load', x => x.loading_id ? 'L' + x.loading_id : ''], ['Reason', x => x.reason], ['Damaged plants', x => x.plants ? num(x.plants) : '', 'r'], ['Amount', x => inr(x.amount), 'r'], ['Entered by', x => by(x.created_by)]], d, ['Total', '', '', '', num(sum(d, x => x.plants)), inr(sum(d, x => x.amount)), '']] }],
  changes: ['Who changed what', async r => { const c = (await get('changes', { dateCol: 'at', from: r.from + 'T00:00:00+05:30', to: r.to + 'T23:59:59+05:30', desc: 1 })).filter(chText), nmT = { dcs: 'DC', dc_rates: 'Rate, DC', loadings: 'Load L', plantings: 'Batch B', bills: 'Bill', payments: 'Payment', purchases: 'Purchase', parties: 'Name', workers: 'Worker', requirements: 'Requirement R', orders: 'Order O', vehicles: 'Vehicle', vehicle_costs: 'Vehicle expense', deductions: 'Deduction', settings: 'Nursery details', gradings: 'Grading', shifts: 'Shifting' }, ds = new Map((await get('dcs')).map(d => [d.id, d.no])); return [[['When', x => when(x.at)], ['Who', x => by(x.by)], ['Entry', x => `${nmT[x.tbl] || x.tbl.replace(/_/g, ' ')} ${x.tbl === 'dcs' || x.tbl === 'dc_rates' ? ds.get(x.rid) || '' : x.tbl === 'parties' ? nm('parties', x.rid) : x.tbl === 'workers' ? nm('workers', x.rid) : x.tbl === 'vehicles' ? nm('vehicles', x.rid) : x.tbl === 'settings' ? '' : x.rid}`], ['Change', chText]], c] }],
  trace: ['DC back tracking', async r => { const t = (await get('v_trace', { ...r, dateCol: 'loading_date', order: [['loading_date', true]] })); return [[['DC No', x => h`<a href="#/track/dc/${x.dc_id}">${x.dc_no}</a>`], ['Loaded on', x => dt(x.loading_date)], ['Customer', x => nm('parties', x.customer_id)], ['Vehicle', x => x.vehicle_no], ['Loading group', x => nm('workers', x.loading_leader)], ['Clone', x => nm('clones', x.clone_id)], ['Loaded', x => num(x.plants), 'r'], ['Delivered', x => x.confirmed == null ? '' : num(x.confirmed), 'r'], ['Plants from', x => x.source === 'other' ? nm('parties', x.source_party_id) : 'Own'], ['Batch', x => x.planting_id ? 'B' + x.planting_id : x.source_ref || ''], ['Graded', x => x.graded_on], ['Open nursery', x => x.open_on], ['Hardening', x => x.hardening_on], ['Mist chamber', x => x.chambers], ['Planted', x => dt(x.planted_on)], ['Planting group', x => nm('workers', x.planting_leader)], ['Coppice load', x => x.load_id ? 'C' + x.load_id : ''], ['Coppice supplier', x => x.supplier_id ? nm('parties', x.supplier_id) : x.load_id ? 'Own, ' + x.plot : '']], t, ['Total', '', '', '', '', '', num(sum(t, x => x.plants)), num(sum(t, x => x.confirmed)), ...Array(10).fill('')]] }, 'By loading date. One line for each batch or other nursery in a load.'],
  work: ['Work payments by stage', async r => { const w = await get('v_work', { ...r, order: [['step', true], ['date', true]] }), g = {}; w.forEach(x => { const k = x.stage + '|' + x.leader_id, y = g[k] ||= { s: x.stage, L: x.leader_id, t: 0, p: 0, a: 0 }; y.t += N(x.trays); y.p += N(x.plants); y.a += N(x.amount) }); const l = Object.values(g); return [[['Stage', x => x.s], ['Group leader', x => nm('workers', x.L)], ['Trays', x => num(x.t), 'r'], ['Plants', x => x.p ? num(x.p) : '', 'r'], ['Amount', x => inr(Math.round(x.a * 100) / 100), 'r']], l, ['Total', '', '', '', inr(Math.round(sum(l, x => x.a) * 100) / 100)]] }, 'Amount of work done. Money actually paid is in Payments.'],
  production: ['Production by batch', async r => { const b = await get('v_batches', { ...r, order: [['date', true]] }); return [[['Batch', x => 'B' + x.id], ['Planted on', x => dt(x.date)], ['Clone', x => nm('clones', x.clone_id)], ['Coppice supplier', x => x.supplier_id ? nm('parties', x.supplier_id) : x.load_id ? 'Own' : ''], ['Planted', x => num(x.planted), 'r'], ['Ready', x => num(x.ready), 'r'], ['Growing', x => num(x.growing), 'r'], ['Scrapped', x => num(x.scrapped), 'r'], ['Loaded', x => num(x.loaded), 'r'], ['Delivered', x => num(x.delivered), 'r'], ['Success', x => x.closed_on ? pct(x.ready, x.planted) : 'Running', 'r']], b, ['Total', '', '', '', num(sum(b, x => x.planted)), num(sum(b, x => x.ready)), num(sum(b, x => x.growing)), num(sum(b, x => x.scrapped)), num(sum(b, x => x.loaded)), num(sum(b, x => x.delivered)), '']] }],
  success: ['Success by clone and supplier', async r => { const g = {}; (await get('v_batches', r)).filter(b => b.closed_on).forEach(b => { const k = b.clone_id + '|' + b.supplier_id + (b.load_id ? '' : 'x'), x = g[k] ||= { c: b.clone_id, s: b.supplier_id, l: b.load_id, n: 0, p: 0, r: 0 }; x.n++; x.p += b.planted; x.r += b.ready }); const l = Object.values(g).sort((a, b) => b.r / b.p - a.r / a.p); return [[['Clone', x => nm('clones', x.c)], ['Coppice supplier', x => x.s ? nm('parties', x.s) : x.l ? 'Own plantation' : 'Before app'], ['Closed batches', x => num(x.n), 'r'], ['Planted', x => num(x.p), 'r'], ['Ready', x => num(x.r), 'r'], ['Success', x => pct(x.r, x.p), 'r']], l] }, 'Only closed batches, by planting date.'],
  workers: ['Worker counts', async r => { const g = {}; for (const [t, k, n] of [['plantings', 'planting_lines', 'planting_id'], ['gradings', 'grading_lines', 'grading_id']]) { const e = new Map((await get(t, r)).map(x => [x.id, x])); if (e.size) for (const l of await get(k)) { const p = e.get(l[n]); if (!p || !l.worker_id) continue; const x = g[l.worker_id + '|' + p.leader_id] ||= { w: l.worker_id, L: p.leader_id, p: 0, g: 0, a: 0 }; x[t === 'plantings' ? 'p' : 'g'] += l.plants; x.a += N(l.amount) } } const l = Object.values(g).sort((a, b) => a.L - b.L); return [[['Group leader', x => nm('workers', x.L)], ['Worker', x => nm('workers', x.w)], ['Plants planted', x => num(x.p), 'r'], ['Plants graded', x => num(x.g), 'r'], ['Amount', x => inr(x.a), 'r']], l, ['Total', '', num(sum(l, x => x.p)), num(sum(l, x => x.g)), inr(sum(l, x => x.a))]] }, 'Planting and grading. Shifting and loading are paid to the leader without individual counts.'],
  purchases: ['Purchases', async r => { const [p, v] = await Promise.all([get('purchases', { ...r, order: [['date', true]] }), get('v_loads', r)]), m = new Map(v.map(x => [x.id, x])), a = x => N(m.get(x.id)?.amount ?? x.amount); return [[['Date', x => dt(x.date)], ['Item', x => x.kind === 'coppice' ? `Coppice C${x.id}, ${nm('clones', x.clone_id)}` : nm('materials', x.material_id) || 'Trays, ' + nm('tray_types', x.tray_type_id)], ['Supplier', x => x.supplier_id ? nm('parties', x.supplier_id) : 'Own ' + x.plot], ['Quantity', x => x.pay_mode === 'piece' ? num(m.get(x.id)?.planted) + ' plants' : x.qty ? num(x.qty) : '', 'r'], ['Rate', x => x.rate ? num(x.rate) : '', 'r'], ['Amount', x => inr(a(x)), 'r'], ['Transport', x => inr(x.transport), 'r']], p, ['Total', '', '', '', '', inr(sum(p, a)), inr(sum(p, x => x.transport))]] }],
  bills: ['Sales (bills)', async r => { const b = await get('v_bills', { ...r, order: [['fy', true], ['seq', true]] }); return [[['Bill No', x => x.no], ['Date', x => dt(x.date)], ['Customer', x => nm('parties', x.customer_id)], ['Plants', x => num(x.plants), 'r'], ['Total', x => inr(x.total), 'r']], b, ['Total', '', '', num(sum(b, x => x.plants)), inr(sum(b, x => x.total))]] }],
  dcs: ['Loads (DC)', async r => { const d = await get('v_dcs', { ...r, order: [['fy', true], ['seq', true]] }); return [[['DC No', x => x.no], ['Date', x => dt(x.date)], ['Customer', x => nm('parties', x.customer_id)], ['Vehicle', x => x.vehicle_no], ['Trays', x => num(x.trays), 'r'], ['Loaded', x => num(x.plants), 'r'], ['Confirmed', x => x.confirmed_on ? num(x.confirmed) : 'Pending', 'r'], ['Bill', x => x.bill_no || '']], d, ['Total', '', '', '', num(sum(d, x => x.trays)), num(sum(d, x => x.plants)), num(sum(d, x => x.confirmed_on ? x.confirmed : 0)), '']] }],
  others: ['Others\' plants sold', async r => { const p = await get('v_other_plants', { ...r, order: [['date', true]] }); return [[['Date', x => dt(x.date)], ['DC No', x => x.dc_no], ['Plants from', x => nm('parties', x.party_id)], ['Customer', x => nm('parties', x.customer_id)], ['Clone', x => nm('clones', x.clone_id)], ['Plants', x => num(x.plants), 'r'], ['To pay', x => inr(x.amount), 'r'], ['Sale value', x => inr(x.sale), 'r'], ['Difference', x => inr(x.sale - x.amount), 'r']], p, ['Total', '', '', '', '', num(sum(p, x => x.plants)), inr(sum(p, x => x.amount)), inr(sum(p, x => x.sale)), inr(sum(p, x => x.sale - x.amount))]] }],
  payments: ['Payments', async r => { const p = await get('payments', { ...r, order: [['date', true]] }), recv = x => M.parties_.get(x.party_id)?.kind === 'customer'; return [[['Date', x => dt(x.date)], ['Name', x => nm('parties', x.party_id) || nm('workers', x.worker_id)], ['Type', x => x.type === 'advance' ? 'Advance' : 'Payment'], ['Mode', x => x.mode], ['Reference', x => x.ref], ['Received', x => recv(x) ? inr(x.amount) : '', 'r'], ['Paid', x => recv(x) ? '' : inr(x.amount), 'r']], p, ['Total', '', '', '', '', inr(sum(p, x => recv(x) ? x.amount : 0)), inr(sum(p, x => recv(x) ? 0 : x.amount))]] }],
  balances: ['Balances today', async () => { const b = (await get('v_balances')).filter(x => N(x.balance)); const k = x => x.who === 'worker' ? (M.workers_.get(x.pid)?.type === 'driver' ? 'Driver' : 'Worker') : { supplier: 'Supplier', customer: 'Customer', source: 'Others', transporter: 'Vehicle owner' }[M.parties_.get(x.pid)?.kind], n = x => x.who === 'worker' ? nm('workers', x.pid) : nm('parties', x.pid); b.sort((x, y) => k(x).localeCompare(k(y)) || n(x).localeCompare(n(y))); const rc = x => (k(x) === 'Customer') === (N(x.balance) > 0); return [[['Kind', k], ['Name', n], ['To receive', x => rc(x) ? inr(Math.abs(x.balance)) : '', 'r'], ['To pay', x => rc(x) ? '' : inr(Math.abs(x.balance)), 'r']], b, ['Total', '', inr(sum(b, x => rc(x) ? Math.abs(x.balance) : 0)), inr(sum(b, x => rc(x) ? 0 : Math.abs(x.balance)))]] }, 'An advance given to a supplier or worker shows under To receive.', 1],
  attendance: ['Attendance', async r => { const a = await get('attendance', r), g = {}; a.forEach(x => { const y = g[x.worker_id] ||= { w: x.worker_id, P: 0, H: 0, A: 0 }; y[x.status]++ }); return [[['Worker', x => nm('workers', x.w)], ['Present', x => x.P, 'r'], ['Half day', x => x.H, 'r'], ['Absent', x => x.A, 'r'], ['Days worked', x => x.P + x.H / 2, 'r']], Object.values(g)] }]
};
P.reports = async (k, from = mfrom(), to = today()) => {
  if (!canOwn()) return h`<h1>Reports</h1><p>Your access level does not include reports.</p>`;
  if (!R[k]) return h`<h1>Reports</h1>${list(Object.entries(R).map(([x, r]) => rowA('#/reports/' + x, r[0], '', '')))}`;
  const [title, fn, note, now] = R[k], [cols, rows, foot] = await fn({ from, to });
  const csv = () => { const c = x => { let s = String(out(x)).replace(/<[^>]*>/g, '').replace(/₹/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); if (/^-?[\d,]+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); else if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"' }; download(`${k}-${now ? to : from + '-to-' + to}.csv`, '\ufeff' + [cols.map(x => c(x[0])), ...rows.map(r => cols.map(x => c(x[1](r)))), ...(foot ? [foot.map(c)] : [])].map(x => x.join(',')).join('\r\n'), 'text/csv') };
  return h`<h1>${title}</h1><p style="margin:4px 0">${M.s.nursery_name}${now ? `, ${dt(to)}` : `, ${dt(from)} to ${dt(to)}`}</p>${note ? h`<p class="soft small">${note}</p>` : ''}${now ? '' : h`<div class="grid noprint" style="max-width:420px;margin:12px 0"><label class="f"><span>From</span><input type="date" value="${from}" data-rf></label><label class="f"><span>To</span><input type="date" value="${to}" data-rt></label></div>`}<div class="acts noprint">${on('Print or save PDF', () => window.print())}${on('Download for Excel', csv, 'alt')}</div>${table(cols, rows, foot)}`
};
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }

/* ---------- more, masters, users ---------- */
const ROLE = { operator: 'Data Operator', loader: 'Load Generator', owner: 'Owner', master: 'Master' }, ROLEX = { operator: 'Purchase, planting, shifting, grading, workers, supplier and worker payments, confirmed count. Cannot see customer rates and balances', loader: 'All of the above, and loads, DCs, dispatch, bills, trip expenses, vehicles, new customers', owner: 'All of the above, and orders, requirements, customer and other nursery payments, reports', master: 'Everything, including edit, delete, masters and users' };
P.more = async () => h`<h1>More</h1>${list([rowA('#/track', 'Track', 'From a DC back to the coppice supplier', ''), canOwn() && rowA('#/reports', 'Reports', 'Print or download for Excel', ''), rowA('#/pay', 'Payment entry', 'Paid and received', ''), rowA('#/attendance', 'Attendance', 'Regular workers', ''), master() && rowA('#/masters/settings', 'Masters', 'Nursery details, clones, chambers, trays, materials', ''), master() && rowA('#/users', 'Users', 'Approve staff and set access', M.profiles.some(p => !p.role) ? h`<span class="tag due">Waiting</span>` : '')].filter(Boolean))}
<h2>${me.name}</h2><p class="soft" style="margin:0">${me.email}, ${ROLE[me.role]}</p><div class="acts">${on('Change password', () => openForm({ title: 'Change password', v: {}, fields: () => [F('p', 'New password', { type: 'password', req: 1, wide: 1, hint: 'At least 8 characters' })], save: async v => { if (v.p.length < 8) throw Error('Use at least 8 characters.'); ok(await sb.auth.updateUser({ password: v.p })) } }), 'alt')}${master() ? on('Download backup', backup, 'alt') : ''}${on('Sign out', async () => { await sb.auth.signOut(); me = {}; location.hash = ''; login() }, 'alt')}</div>${master() ? h`<p class="soft small">Download a backup every week and keep it safe. The free Supabase plan does not keep backups for you.</p>` : ''}`;
async function backup() { try { toast('Preparing backup…'); const t = ['settings', 'profiles', 'clones', 'tray_types', 'locations', 'materials', 'parties', 'workers', 'purchases', 'plantings', 'planting_lines', 'planting_chambers', 'shifts', 'shift_lines', 'gradings', 'grading_lines', 'closings', 'tray_moves', 'material_use', 'attendance', 'salaries', 'payments', 'orders', 'order_lines', 'dcs', 'dc_lines', 'bills', 'bill_lines', 'loadings', 'dc_rates', 'vehicles', 'vehicle_costs', 'deductions', 'requirements', 'requirement_lines', 'changes'], o = { app: 'Nursery Book', taken: new Date().toISOString() }; for (const x of t) o[x] = await get(x); download(`nursery-backup-${today()}.json`, JSON.stringify(o), 'application/json'); return true } catch (e) { alert(plain(e)); return false } }
const MS = {
  clones: ['Clones', 'clone', x => x.opening_ready ? `${num(x.opening_ready)} ready at start` : '', () => [F('name', 'Clone name or number', { req: 1, wide: 1 }), F('opening_ready', 'Ready plants at start', { ...int, hint: 'Ready stock on the day you start using the app.' })]],
  locations: ['Chambers and beds', 'chamber or bed', x => `${KIND[x.kind]}${x.capacity ? `, ${num(x.capacity)} trays` : ''}`, (x) => [F('kind', 'Kind', { type: 'select', req: 1, wide: 1, opts: Object.entries(KIND) }), F('name', x.id ? 'Name' : 'Name, or first part of the name', { req: 1, wide: 1, ph: 'Mist' }), !x.id && F('_a', 'From number', { ...int, hint: 'To add many together, such as 1 to 10' }), !x.id && F('_b', 'To number', int), F('capacity', 'Capacity in trays', int)]],
  tray_types: ['Trays', 'tray type', x => `${num(x.opening_stock)} at start`, () => [F('name', 'Name', { req: 1 }), F('holes', 'Holes', { ...int, req: 1, min: 1 }), F('opening_stock', 'Empty trays at start', { ...int, hint: 'Count only empty trays. Trays with plants are added by running batches.' })]],
  materials: ['Materials', 'material', x => `${{ chemical: 'Chemical', pith: 'Coconut pith', other: 'Other' }[x.kind]}, ${x.unit}`, () => [F('name', 'Name', { req: 1, wide: 1 }), F('kind', 'Kind', { type: 'select', req: 1, opts: [['chemical', 'Chemical'], ['pith', 'Coconut pith'], ['other', 'Other']] }), F('unit', 'Unit', { type: 'select', req: 1, opts: ['kg', 'gram', 'litre', 'ml', 'tonne', 'bag', 'number'].map(x => [x, x]) }), F('opening_stock', 'Stock at start', num0), F('low_level', 'Warn when stock falls to', num0)]]
};
const masterForm = (t, x) => openForm({ title: (x ? 'Edit ' : 'New ') + MS[t][1], v: x ? { ...x } : {}, fields: v => [...MS[t][3](v), x && F('active', 'Show in lists', { type: 'check' })], save: async v => { const z = { ...v }; ['opening_ready', 'opening_stock'].forEach(k => { if (k in z && z[k] === '') z[k] = 0 }); if (t === 'locations' && v._a && v._b) { if (v._b < v._a || v._b - v._a > 99) throw Error('Check the from and to numbers. You can add up to 100 together.'); ok(await sb.from('locations').insert(Array.from({ length: v._b - v._a + 1 }, (_, i) => ({ kind: v.kind, name: `${v.name} ${v._a + i}`, capacity: v.capacity || null })))); return } return save(t, z) } });
const finishTrial = () => openForm({
  title: 'Finish trial', saveLabel: 'Clear trial entries', v: { a: 1, b: 1 }, fields: () => [F('w', 'Type CLEAR to confirm', { req: 1, wide: 1, hint: 'All purchases, plantings, shifting, grading, requirements, loads, DCs, bills, vehicle expenses, payments and attendance will be deleted.' }), F('a', 'First real DC number', { ...int, min: 1, req: 1 }), F('b', 'First real bill number', { ...int, min: 1, req: 1 })],
  save: async v => { if (v.w.trim() !== 'CLEAR') throw Error('Type CLEAR in capital letters.'); if (!await backup()) throw Error('The backup could not be made, so nothing was cleared.'); await save('settings', { id: 1, start_fy: fyOf(today()), dc_start: v.a, bill_start: v.b }); ok(await sb.rpc('finish_trial', { p_word: 'CLEAR' })) }
});
P.masters = async (tab = 'settings') => {
  if (!master()) return h`<h1>Masters</h1><p>Only the Master user can change these.</p>`; const T = [['settings', 'Nursery'], ...Object.entries(MS).map(([k, m]) => [k, m[0]])]; let body, add = '';
  if (tab === 'settings') {
    const s = M.s, fy = fyOf(today()), pv = (f, n) => f.replace('{CODE}', s.code).replace('{FY}', fy).replace('{NO}', String(n).padStart(3, '0')), st = s.start_fy === fy; add = on('Edit', () => openForm({
      title: 'Nursery details', v: { ...s, dc_start: st ? s.dc_start : 1, bill_start: st ? s.bill_start : 1 }, fields: () => [F('nursery_name', 'Nursery name', { req: 1, wide: 1 }), F('address', 'Address', { type: 'textarea', wide: 1 }), F('phone', 'Phone'), F('email', 'Email'), F('gstin', 'GSTIN'), F('hsn', 'HSN code'), F('bank_name', 'Bank name'), F('bank_branch', 'Branch'), F('bank_account', 'Account number'), F('bank_ifsc', 'IFSC'),
      F('code', 'Short code', { req: 1, wide: 1 }), F('dc_format', 'DC number format', { req: 1, wide: 1 }), F('bill_format', 'Bill number format', { req: 1, wide: 1 }), F('dc_start', `First DC number in ${fy}`, { ...int, min: 1, req: 1, hint: 'If you already used some numbers this year' }), F('bill_start', `First bill number in ${fy}`, { ...int, min: 1, req: 1 }),
      F('mist_days', 'Mist chamber days', { ...int, min: 1, req: 1 }), F('hardening_days', 'Hardening days', { ...int, req: 1 }), F('bed_days', 'Days in open nursery before grading', { ...int, req: 1 }), F('dc_terms', 'Lines to print on DC', { type: 'textarea', wide: 1 }), F('bill_terms', 'Lines to print on bill', { type: 'textarea', wide: 1 })],
      save: v => { if (!v.dc_format.includes('{NO}') || !v.bill_format.includes('{NO}') || !v.dc_format.includes('{FY}') || !v.bill_format.includes('{FY}')) throw Error('Keep {FY} and {NO} in both number formats.'); return save('settings', { ...v, start_fy: fy }) }
    })); body = kv({ Name: s.nursery_name, Address: s.address || 'Not filled', Phone: s.phone, Email: s.email, GSTIN: s.gstin, Bank: s.bank_account ? `${s.bank_name}, ${s.bank_account}, ${s.bank_ifsc}` : 'Not filled', 'DC numbers': pv(s.dc_format, st ? s.dc_start : 1), 'Bill numbers': pv(s.bill_format, st ? s.bill_start : 1), 'Mist chamber': s.mist_days + ' days', Hardening: s.hardening_days + ' days', 'Open nursery before grading': s.bed_days + ' days', Status: s.live_on ? `In real use from ${dt(s.live_on)}` : 'Trial' }); if (!s.live_on) body = h`${body}<div class="note"><b>This nursery is on trial.</b><p style="margin:4px 0 10px">When your trial is over, clear all trial entries here. A backup is downloaded first. Nursery details, clones, chambers, names, workers, vehicles and users stay. Afterwards, correct the opening stock of clones, trays and materials. This can be done only once.</p>${on('Finish trial and clear entries', finishTrial, 'bad')}</div>`
  } else { const m = MS[tab]; add = on('Add ' + m[1], () => masterForm(tab)); body = list(M[tab].map(x => rowBtn(x.name, m[2](x), x.active ? '' : 'Hidden', () => sheet(x.name, h`<p>${m[2](x)}</p>${editDel(tab, x.id, () => masterForm(tab, x))}<p class="soft small">An item used in entries cannot be deleted. Edit it and untick "Show in lists" instead.</p>`))), 'Nothing added yet.') }
  return h`<div class="head"><h1>Masters</h1>${add}</div>${tabs('masters', tab, T)}${body}`
};
P.users = async () => master() ? h`<h1>Users</h1><p>Staff open this app, press "New user" and register. Then choose their access here. Until then they see nothing.</p><div class="list">${M.profiles.map(p => h`<div class="row"><span><b>${p.name}</b><span class="sub">${p.email}</span></span><label class="f"><select aria-label="Access for ${p.name}" data-role="${p.id}"><option value="">No access</option>${Object.entries(ROLE).map(([k, l]) => h`<option value="${k}" ${p.role === k ? raw('selected') : ''}>${l}</option>`)}</select></label></div>`)}</div>${kv(Object.fromEntries(Object.entries(ROLEX).map(([k, v]) => [ROLE[k], v])))}` : h`<h1>Users</h1><p>Only the Master user can open this.</p>`;

/* ---------- frame ---------- */
// open requirements: a number on Home, and a message when a new one comes
let nReq = 0; const badge = n => { nReq = n; try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.() } catch { } };
async function watchReq() {
  if (!me.role || document.hidden) return; try {
    const r = await get('v_requirements', { eq: { open: true } }), seen = N(store.get('seenReq')), fresh = r.filter(x => x.id > seen && x.created_by !== me.id), was = nReq; badge(r.length);
    if (fresh.length) { store.set('seenReq', Math.max(...r.map(x => x.id))); if (fresh.some(x => !M.parties_.has(x.customer_id))) await _masters(); const t = $('#toast'); toast(`New requirement: ${nm('parties', fresh.at(-1).customer_id)}, ${num(fresh.at(-1).plants)} plants`); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 9000); try { navigator.vibrate?.(200) } catch { } }
    if ((fresh.length || was !== nReq) && !$('dialog')) route(true)
  } catch { }
}
setInterval(watchReq, 60000); document.addEventListener('visibilitychange', watchReq);

let seq = 0;
async function route(keep) {
  if (!me.role) return; const [, page = 'home', ...a] = location.hash.split('/').map(decodeURIComponent), my = ++seq; if (!keep) more = 1; const top = { batch: 'production', track: 'home', order: 'loads', dc: 'loads', bill: 'loads', load: 'loads', req: 'loads', vehicle: 'transport', pay: 'accounts', party: 'accounts', worker: 'accounts', attendance: 'more', reports: 'more', masters: 'more', users: 'more' }[page] || page;
  let html; try { if (Date.now() - mAt > 3000) await masters(); html = await (Object.hasOwn(P, page) ? P[page] : P.home)(...a.filter(x => x !== '')) } catch (e) { console.error(e); html = h`<h1>Could not open this page</h1><p>${plain(e)}</p><div class="acts">${on('Try again', () => route())}</div>` } if (my !== seq) return;
  $('#app').innerHTML = h`<header class="top"><div><b>${M.s.nursery_name}</b><span>${me.name}, ${ROLE[me.role]}</span></div></header><main>${html}</main><nav class="main" aria-label="Main">${[['home', 'Home'], ['production', 'Nursery'], ['loads', 'Loads'], ...(canSales() ? [['transport', 'Transport']] : []), ['accounts', 'Accounts'], ['more', 'More']].map(([k, l]) => h`<a href="#/${k}" class="${k === top ? 'on' : ''}">${l}${k === 'home' && nReq ? h`<i class="bdg" aria-label="${nReq} requirements waiting">${nReq}</i>` : ''}</a>`)}</nav>`.s; if (!keep) scrollTo(0, 0)
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { e.preventDefault(); Promise.resolve(act[b.dataset.act]?.()).catch(x => alert(plain(x))) } });
document.addEventListener('change', async e => {
  const t = e.target; if (t.dataset.go && t.value) location.hash = t.dataset.go + t.value;
  if ('rf' in t.dataset || 'rt' in t.dataset) { const f = $('[data-rf]').value, o = $('[data-rt]').value; if (f && o) location.hash = `#/reports/${location.hash.split('/')[2]}/${f}/${o}` }
  if (t.dataset.role) { try { const d = ok(await sb.from('profiles').update({ role: t.value || null }).eq('id', t.dataset.role).select()); if (!d.length) throw Error('Not changed.'); toast('Access changed'); if (t.dataset.role === me.id) return start(); await masters() } catch (x) { alert(plain(x)); await masters(); route() } }
});
addEventListener('hashchange', () => route());

/* ---------- sign in ---------- */
const nurseries = () => [...(window.NURSERIES || []).filter(n => n.url && n.key), ...(store.get('nurseries') || [])];
function secretKey(k) { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role' } catch { return false } }
function connect(n) { if (secretKey(n.key)) throw Error('This is the secret key. Use the publishable (anon) key instead, and make a new secret key in Supabase.'); conn = n; store.set('last', n.url); sb = supabase.createClient(n.url.trim().replace(/\/(rest\/v1\/?)?$/, ''), n.key.trim(), { auth: { storageKey: 'nurserybook-login-' + n.url.replace(/\W/g, '') } }) }
const addNursery = () => openForm({ title: 'Connect a nursery', v: {}, saveLabel: 'Connect', fields: () => [F('name', 'Nursery name', { req: 1, wide: 1 }), F('url', 'Supabase project URL', { req: 1, wide: 1, ph: 'https://abcdxyz.supabase.co' }), F('key', 'Publishable (anon) key', { req: 1, wide: 1, hint: 'Never the secret key.' })], save: async v => { if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(v.url.trim())) throw Error('The project URL should look like https://abcdxyz.supabase.co'); if (secretKey(v.key.trim())) throw Error('This is the secret key. Use the publishable (anon) key.'); const l = store.get('nurseries') || []; l.push({ name: v.name, url: v.url.trim().replace(/\/$/, ''), key: v.key.trim() }); store.set('nurseries', l); store.set('last', v.url.trim().replace(/\/$/, '')); setTimeout(start) } });
// openForm refreshes masters after saving; before sign-in there is nothing to refresh
const _masters = masters; masters = async () => { if (me.role) await _masters() };
function login(msg = '', mode = 'in') {
  const l = nurseries(), up = mode === 'up';
  $('#app').innerHTML = h`<div class="login"><h1>Nursery Book</h1>${l.length ? h`<form><label class="f"><span>Nursery</span><select name="n">${l.map(n => h`<option value="${n.url}" ${n.url === conn?.url ? raw('selected') : ''}>${n.name}</option>`)}</select></label>${up ? h`<label class="f"><span>Your name</span><input name="name" required autocomplete="name"></label>` : ''}<label class="f"><span>Email</span><input name="email" type="email" required autocomplete="username"></label><label class="f"><span>Password</span><input name="pw" type="password" required minlength="${up ? 8 : 1}" autocomplete="${up ? 'new-password' : 'current-password'}">${up ? h`<small>At least 8 characters</small>` : ''}</label><p class="err" role="alert">${msg}</p><button class="btn">${up ? 'Register' : 'Sign in'}</button></form><button class="btn alt" data-m>${up ? 'I already have a login' : 'New user'}</button>` : h`<p>This app is not connected to a database yet. Fill in config.js as shown in the setup steps, or connect here for this phone only.</p>`}<button class="x" data-c>Connect a nursery</button></div>`.s;
  $('[data-m]')?.addEventListener('click', () => login('', up ? 'in' : 'up')); $('[data-c]').addEventListener('click', addNursery);
  $('.login form')?.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, b = $('.btn', f); b.disabled = true; $('.err', f).textContent = ''; try { connect(l.find(n => n.url === f.n.value)); const c = { email: f.email.value.trim(), password: f.pw.value }; const d = ok(up ? await sb.auth.signUp({ ...c, options: { data: { name: f.name.value.trim() } } }) : await sb.auth.signInWithPassword(c)); if (up && !d.session) throw Error('Registered, but Supabase is asking for email confirmation. Turn off "Confirm email" as shown in the setup steps, then sign in.'); await start() } catch (x) { b.disabled = false; $('.err', f).textContent = plain(x) } });
}
async function start() {
  try {
    const l = nurseries(); if (!l.length) return login(); if (!conn || !l.some(n => n.url === conn.url)) connect(l.find(n => n.url === store.get('last')) || l[0]);
    const { data } = await sb.auth.getSession(); if (!data.session) return login(); const u = data.session.user; const p = ok(await sb.from('profiles').select('*').eq('id', u.id))[0];
    me = p || { email: u.email, name: u.email }; if (!me.role) { $('#app').innerHTML = h`<div class="login"><h1>Waiting for approval</h1><p>${p ? `You are registered as ${me.email}. Ask the Master user to open More, Users and give you access.` : 'Your login has no user record. Ask the Master user to run the setup file again, then register with a new email.'}</p>${on('Check again', start)}${on('Sign out', async () => { await sb.auth.signOut(); me = {}; login() }, 'alt')}</div>`.s; return }
    await _masters(); route(); watchReq()
  } catch (e) { console.error(e); $('#app').innerHTML = h`<div class="login"><h1>Could not open</h1><p>${plain(e)}</p>${on('Try again', start)}${on('Sign in again', async () => { try { await sb?.auth.signOut() } catch { } me = {}; login() }, 'alt')}</div>`.s }
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
start();
