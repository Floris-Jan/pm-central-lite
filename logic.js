// Pure data rules, shared by the app (browser), main.js, cli.js and test.js.
// Node: {id, p: parent id ('' = root), t: 'w' WBS | 'd' deliverable, name, note?}; array order = sibling order.
function info(nodes) {
  const kids = {}, code = {}, lvl = {};
  for (const n of nodes) (kids[n.p] ??= []).push(n);
  const walk = (pid, pre, d) => (kids[pid] || []).forEach((n, i) => {
    code[n.id] = pre + (pre ? '.' : '') + (i + 1);
    lvl[n.id] = n.t === 'd' ? 7 : d;
    walk(n.id, code[n.id], d + 1);
  });
  walk('', '', 1);
  return { kids, code, lvl };
}
const dfs = I => { const o = [], w = pid => (I.kids[pid] || []).forEach(n => { o.push(n); w(n.id); }); w(''); return o; };
// Collapse to level N: ids of WBS elements at level N that have children (collapsing them hides everything deeper)
const collapseIds = (nodes, N) => { const I = info(nodes); return nodes.filter(n => n.t === 'w' && I.lvl[n.id] === N && (I.kids[n.id] || []).length).map(n => n.id); };

// Why node n (already in nodes) cannot go under np: the reason text, or null if it may. WBS max 6 levels, deliverables are leaves, no cycles.
function why(nodes, n, np) {
  for (let q = np; q; q = nodes.find(x => x.id === q).p) if (q === n.id) return 'That would put an element under itself (a cycle).';
  if (np && nodes.find(x => x.id === np).t !== 'w') return 'A deliverable cannot have children. Put it under a WBS element or the root.';
  if (n.t === 'd') return null;
  const I = info(nodes), below = id => Math.max(0, ...(I.kids[id] || []).filter(k => k.t === 'w').map(k => 1 + below(k.id)));
  return (np ? I.lvl[np] : 0) + 1 + below(n.id) <= 6 ? null : 'WBS is max 6 levels deep: that placement goes below level 6 (use a deliverable for level 7).';
}
const ok = (nodes, n, np) => why(nodes, n, np) === null;

// Baseline diff by id: a = older nodes, b = newer nodes
function diff(a, b) {
  const A = Object.fromEntries(a.map(n => [n.id, n])), B = Object.fromEntries(b.map(n => [n.id, n]));
  const IA = info(a), IB = info(b), reo = new Set();
  for (const pid in IB.kids) { // reorder = same parent, relative order of the shared siblings changed
    const common = new Set((IA.kids[pid] || []).filter(n => B[n.id] && B[n.id].p === pid).map(n => n.id));
    const sa = (IA.kids[pid] || []).filter(n => common.has(n.id)), sb = IB.kids[pid].filter(n => common.has(n.id));
    sb.forEach((n, i) => { if (sa[i].id !== n.id) reo.add(n.id); });
  }
  return {
    A, B, IA, IB,
    added: b.filter(n => !A[n.id]), removed: a.filter(n => !B[n.id]),
    ren: b.filter(n => A[n.id] && A[n.id].name !== n.name),
    mov: b.filter(n => A[n.id] && A[n.id].p !== n.p),
    note: b.filter(n => A[n.id] && (A[n.id].note || '') !== (n.note || '')),
    reo: b.filter(n => reo.has(n.id)),
  };
}

// Change log: one entry per change between baseline nodes (a) and current nodes (b). Entry = {at, item, code, name, kind, field, old, new}.
// kind: added | removed | moved (field 'parent') | reordered (field 'order') | changed (field = the node key, e.g. 'name', 'plannedStart', 'ms').
// old/new are display text, null when empty. `at` is kept from prev while the same change (item, kind, field, old, new) is still there;
// otherwise it is now. `updated` (the deliverable stamp) and `id` are not changes.
const CHG_SKIP = new Set(['id', 'p', 'updated']);
const blankV = v => (v === undefined || v === null || v === '' ? null : typeof v === 'string' ? v : JSON.stringify(v));
function changesOf(a, b, prev = [], now = '') {
  const d = diff(a, b), { A, B, IA, IB } = d, out = [];
  const lab = (I, M, id) => (id ? `${I.code[id]} ${M[id].name}` : '(system root)');
  const put = (n, code, kind, field, old, nw) => out.push({ item: n.id, code, name: n.name ?? '', kind, field, old, new: nw });
  d.added.forEach(n => put(n, IB.code[n.id], 'added', null, null, null));
  d.removed.forEach(n => put(n, IA.code[n.id], 'removed', null, null, null));
  d.mov.forEach(n => put(n, IB.code[n.id], 'moved', 'parent', lab(IA, A, A[n.id].p), lab(IB, B, n.p)));
  const pos = (I, id, pid) => (I.kids[pid] || []).findIndex(x => x.id === id) + 1;
  d.reo.forEach(n => put(n, IB.code[n.id], 'reordered', 'order', `position ${pos(IA, n.id, n.p)}`, `position ${pos(IB, n.id, n.p)}`));
  for (const n of b) {
    const o = A[n.id];
    if (!o) continue;
    for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) {
      if (CHG_SKIP.has(k) || blankV(o[k]) === blankV(n[k])) continue;
      put(n, IB.code[n.id], 'changed', k, blankV(o[k]), blankV(n[k]));
    }
  }
  const was = new Map(prev.map(e => [[e.item, e.kind, e.field].join('|'), e]));
  return out.map(e => {
    const o = was.get([e.item, e.kind, e.field].join('|'));
    return { at: o && o.old === e.old && o.new === e.new ? o.at : now, ...e };
  });
}
// The pending change log of one system: changes since its last baseline (none before the first baseline).
const pendingOf = (sys, now = '') => { const last = sys.baselines.at(-1); return last ? changesOf(last.nodes, sys.nodes, sys.changes || [], now) : []; };

// Schema-5 deliverable fields (#41). Blank or absent is fine; anything else must be a listed status or a real YYYY-MM-DD date.
const DELIV_STATUSES = ['Not started', 'In progress', 'Complete', 'On hold'], DATE_KEYS = ['evmStart', 'evmFinish', 'plannedStart', 'plannedFinish'];
const isDate = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; };
const BASE_KEYS = new Set(['id', 'p', 't', 'name', 'note', 'ms']);

// Checks one list of nodes (a system's WBS, or one baseline). `current` = the live list: its milestone tags must exist.
function checkNodes(label, nodes, msIds, bad, current) {
  if (nodes.some(n => !n || typeof n !== 'object')) { bad.push(`${label}: a node is not an object`); return; }
  const m = new Map();
  for (const n of nodes) {
    if (m.has(n.id)) bad.push(`${label}: duplicate id ${n.id}`);
    m.set(n.id, n);
    if (n.t !== 'w' && n.t !== 'd') bad.push(`${label}: "${n.name}" has a bad type`);
    for (const k of Object.keys(n)) if (!BASE_KEYS.has(k) && n[k] !== undefined && typeof n[k] !== 'string') bad.push(`${label}: "${n.name}" has a field that is not text (${k})`);
    if (n.ms !== undefined && n.ms !== null && n.ms !== '') {
      if (typeof n.ms !== 'string') bad.push(`${label}: "${n.name}" has a bad milestone tag`);
      else if (current && !msIds.has(n.ms)) bad.push(`${label}: "${n.name}" is tagged with a milestone that does not exist (${n.ms})`);
    }
    if (n.t === 'd') {
      if (n.status && !DELIV_STATUSES.includes(n.status)) bad.push(`${label}: "${n.name}" has a bad status "${n.status}"`);
      for (const k of DATE_KEYS) if (n[k] && !(typeof n[k] === 'string' && isDate(n[k]))) bad.push(`${label}: "${n.name}" has a bad date in ${k} (${n[k]})`);
    }
  }
  for (const n of nodes) {
    if (n.p !== '' && !m.has(n.p)) { bad.push(`${label}: "${n.name}" has a missing parent (${n.p})`); continue; }
    if (n.p && m.get(n.p).t !== 'w') bad.push(`${label}: "${n.name}" is under a deliverable`);
    let d = 0, q = n;
    while (q && q.p !== '' && d < 50) { q = m.get(q.p); d++; }
    if (d >= 50) bad.push(`${label}: "${n.name}" is in a cycle`);
    else if (n.t === 'w' && d + 1 > 6) bad.push(`${label}: "${n.name}" is deeper than level 6`);
  }
}

// Returns a list of problems (empty = ok). Checks each system's WBS and baselines, and the milestone tags of the WBS.
function validate(S) {
  const bad = [];
  if (!S || !Array.isArray(S.systems)) return ['state needs a systems array'];
  if (!S.systems.length) return ['state needs at least one system'];
  const msIds = new Set(Array.isArray(S.milestones) ? S.milestones.map(m => m && m.id) : []);
  for (const s of S.systems) {
    if (!s || typeof s !== 'object') { bad.push('a system is not an object'); continue; }
    if (!Array.isArray(s.nodes)) bad.push(`${s.name}: has no nodes list`);
    else checkNodes(s.name, s.nodes, msIds, bad, true);
    const bases = s.baselines ?? [];
    if (!Array.isArray(bases)) { bad.push(`${s.name}: baselines is not a list`); continue; }
    for (const b of bases) {
      if (!b || !Array.isArray(b.nodes)) bad.push(`${s.name}: a baseline has no nodes list`);
      else checkNodes(`${s.name}, baseline ${b.rev}`, b.nodes, msIds, bad, false);
    }
  }
  return bad;
}
// cli.js set: a system or baseline whose file has no `changes` list keeps what is stored (approved changes match by rev);
// a system without one keeps its stored pending log, which pendingOf() then refreshes (it seeds the timestamps). A list in the file replaces the stored one (#42).
function keepChanges(S, stored = []) {
  for (const s of S.systems) {
    s.baselines ??= [];
    const ps = stored.find(x => x.id === s.id) ?? {};
    for (const b of s.baselines) if (!b.changes) b.changes = (ps.baselines ?? []).find(x => x.rev === b.rev)?.changes ?? [];
    s.changes ??= ps.changes ?? [];
  }
  return S;
}
// "Last updated" on deliverables: a deliverable whose content differs from its earlier copy (matched by system and id) gets
// updated = now. Key order is ignored; an existing stamp is ignored. Mutates nextSystems. Returns how many were stamped.
function stampChanged(prevSystems, nextSystems, now) {
  const canon = o => { const x = { ...o }; delete x.updated; return JSON.stringify(Object.keys(x).sort().map(k => [k, x[k]])); };
  const was = {};
  for (const s of prevSystems || []) for (const n of s.nodes) was[s.id + '|' + n.id] = n;
  let count = 0;
  for (const s of nextSystems) for (const n of s.nodes) {
    if (n.t !== 'd') continue;
    const o = was[s.id + '|' + n.id];
    if (!o || canon(o) !== canon(n)) { n.updated = now; count++; }
  }
  return count;
}
// CSV text for a table (rows of values). Fields with commas, quotes or line breaks are quoted. A byte-order mark lets Excel read accents.
function toCsv(rows) {
  // A cell starting with = + - @ or a tab would run as a formula in Excel, so it gets a leading apostrophe (negative numbers too)
  const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
// Data files (browser mode, export/import). The file is the state plus `schemaVersion`, the same number as SCHEMA in store.js.
// Additive changes need no migration. A rename or restructure adds MIGRATIONS[n] (turns a version-n state into n+1) and a test.
const FILE_SCHEMA = 6, MIGRATIONS = {};
// Text of a file -> state, migrated up to `to`. Throws a message the page can show. A file with no schemaVersion is version 6 (written before the field existed).
function readFile(text, to = FILE_SCHEMA, mig = MIGRATIONS) {
  let J; try { J = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); }
  if (!J || typeof J !== 'object' || Array.isArray(J)) throw new Error('This file is not PM-Central data.');
  let v = J.schemaVersion ?? FILE_SCHEMA;
  if (!Number.isInteger(v) || v < 1) throw new Error(`This file has a bad schemaVersion (${J.schemaVersion}).`);
  if (v > to) throw new Error(`This file is schema ${v}; this build reads up to schema ${to}. Open it with a newer build.`);
  delete J.schemaVersion; delete J.exportedAt; // exportedAt is read from the text by the importer
  for (; v < to; v++) { if (!mig[v]) throw new Error(`No migration from schema ${v} to ${v + 1}.`); J = mig[v](J); }
  return J;
}
const writeFile = (state, v = FILE_SCHEMA) => JSON.stringify({ schemaVersion: v, ...state });
// Export file: the project (systems and milestones, not the screen layout) with schemaVersion and the time it was written.
const exportText = (S, now) => JSON.stringify({ schemaVersion: FILE_SCHEMA, exportedAt: now, milestones: S.milestones || [], systems: S.systems });
// What an import would replace or bring in, for the preview.
const countsOf = S => {
  const c = { systems: 0, elements: 0, deliverables: 0, baselines: 0 };
  for (const s of S.systems || []) { c.systems++; c.baselines += (s.baselines || []).length; for (const n of s.nodes || []) c[n.t === 'd' ? 'deliverables' : 'elements']++; }
  return c;
};
// Latest recorded change or baseline time, or '' if none. An import file older than this would overwrite newer work.
// ponytail: only changes logged after a first baseline are seen; edits before any baseline are not. Add a project-level saved-at if that bites.
const lastChangeAt = S => (S.systems || []).flatMap(s => [...(s.changes || []), ...(s.baselines || []).flatMap(b => [{ at: b.date }, ...(b.changes || [])])]).reduce((m, c) => (c.at && c.at > m ? c.at : m), '');
// ---- Overview tab (pure, shared with the tests). Dates are local YYYY-MM-DD strings, so plain string compares order them. ----
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (day, n) => { const t = new Date(day + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const isOverdue = (n, today) => n.t === 'd' && !!n.plannedFinish && n.plannedFinish < today && n.status !== 'Complete';
const STATUS_BUCKETS = [...DELIV_STATUSES, 'Not set'];
// Deliverables of every system after the filters f = { ms: '' | 'none' | milestone id, sys: '' | system id, l2: '' | level-2 element id },
// each with its system, code and level-2 element (deliverables above level 2 have none).
function ovItems(S, f = {}) {
  const out = [];
  for (const s of S.systems) {
    if (f.sys && s.id !== f.sys) continue;
    const I = info(s.nodes), byId = Object.fromEntries(s.nodes.map(n => [n.id, n]));
    const l2Of = n => { for (let q = n.p; q && byId[q]; q = byId[q].p) if (I.lvl[q] === 2) return q; return ''; };
    for (const n of dfs(I)) {
      if (n.t !== 'd' || (f.ms && (f.ms === 'none' ? n.ms : n.ms !== f.ms))) continue;
      const l2 = l2Of(n);
      if (f.l2 && l2 !== f.l2) continue;
      out.push({ n, s, code: I.code[n.id], l2, l2Name: l2 ? `${I.code[l2]} ${byId[l2].name}` : '(above level 2)' });
    }
  }
  return out;
}
// Status counts, one row per group: by 'count' (one row), 'sys' (per system) or 'l2' (per level-2 element)
function ovCounts(items, by = 'count') {
  const key = by === 'sys' ? x => x.s.name : by === 'l2' ? x => `${x.s.name} · ${x.l2Name}` : () => 'All deliverables';
  const rows = new Map();
  if (by === 'count') rows.set('All deliverables', null);
  for (const x of items) {
    const k = key(x);
    const r = rows.get(k) || { label: k, counts: Object.fromEntries(STATUS_BUCKETS.map(b => [b, 0])), total: 0 };
    r.counts[x.n.status || 'Not set']++; r.total++; rows.set(k, r);
  }
  return [...rows.entries()].map(([label, r]) => r || { label, counts: Object.fromEntries(STATUS_BUCKETS.map(b => [b, 0])), total: 0 });
}
// The open deliverables updated longest ago (never stamped counts as oldest)
const ovStale = (items, n = 10) => items.filter(x => x.n.status !== 'Complete').sort((a, b) => (a.n.updated || '').localeCompare(b.n.updated || '')).slice(0, n);
// Due within `days` (and overdue): open WBS deliverables by planned finish. Sorted by date, so overdue items come first.
const ovUpcoming = (items, today, days = 30) => {
  const end = addDays(today, days);
  return items.filter(x => x.n.plannedFinish && x.n.status !== 'Complete' && x.n.plannedFinish <= end)
    .map(x => ({ type: 'wbs', date: x.n.plannedFinish, overdue: x.n.plannedFinish < today, item: x }))
    .sort((a, b) => a.date.localeCompare(b.date));
};
if (typeof module !== 'undefined') module.exports = { info, dfs, collapseIds, ok, why, diff, changesOf, pendingOf, validate, toCsv, stampChanged, keepChanges, FILE_SCHEMA, readFile, writeFile, exportText, countsOf, lastChangeAt, localDay, addDays, isOverdue, STATUS_BUCKETS, ovItems, ovCounts, ovStale, ovUpcoming };
