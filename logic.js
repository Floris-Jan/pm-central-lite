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

// May node n (already in nodes) be placed under np? (WBS max 6 levels, deliverables are leaves, no cycles)
function ok(nodes, n, np) {
  if (np === n.id) return false;
  for (let q = np; q; q = nodes.find(x => x.id === q).p) if (q === n.id) return false;
  if (np && nodes.find(x => x.id === np).t !== 'w') return false;
  if (n.t === 'd') return true;
  const I = info(nodes), below = id => Math.max(0, ...(I.kids[id] || []).filter(k => k.t === 'w').map(k => 1 + below(k.id)));
  return (np ? I.lvl[np] : 0) + 1 + below(n.id) <= 6;
}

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

// Returns a list of problems (empty = ok)
function validate(S) {
  const bad = [];
  if (!S || !Array.isArray(S.systems)) return ['state needs a systems array'];
  for (const s of S.systems) {
    const m = new Map();
    for (const n of s.nodes) {
      if (m.has(n.id)) bad.push(`${s.name}: duplicate id ${n.id}`);
      m.set(n.id, n);
      if (n.t !== 'w' && n.t !== 'd') bad.push(`${s.name}: "${n.name}" has a bad type`);
    }
    for (const n of s.nodes) {
      if (n.p !== '' && !m.has(n.p)) { bad.push(`${s.name}: "${n.name}" has a missing parent (${n.p})`); continue; }
      if (n.p && m.get(n.p).t !== 'w') bad.push(`${s.name}: "${n.name}" is under a deliverable`);
      let d = 0, q = n;
      while (q && q.p !== '' && d < 50) { q = m.get(q.p); d++; }
      if (d >= 50) bad.push(`${s.name}: "${n.name}" is in a cycle`);
      else if (n.t === 'w' && d + 1 > 6) bad.push(`${s.name}: "${n.name}" is deeper than level 6`);
    }
  }
  return bad;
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
  const cell = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
if (typeof module !== 'undefined') module.exports = { info, dfs, ok, diff, changesOf, pendingOf, validate, toCsv, stampChanged };
