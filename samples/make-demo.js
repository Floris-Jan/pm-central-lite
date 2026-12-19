// Demo project: one fictional system ("Riverside Pump Station Upgrade") that shows every tab. All names, vendors and emails are made up.
// node samples/make-demo.js [YYYY-MM-DD]  -> samples/demo-project.json (Import JSON format). Dates are relative to the given day (default today).
// Same day in = same file out (seeded ids).
const fs = require('fs'), path = require('path');
const L = require('../logic.js'), { addDays, addWork, applySchedule, pendingOf, extrasOf, validate, exportText, DEFAULT_ORGS, msForecast } = L;

const TODAY = process.argv[2] || L.localDay(), at = (days, hm = '15:30') => `${addDays(TODAY, days)}T${hm}:00.000Z`;
let seed = 20261219;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const uid = () => Array.from({ length: 7 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rnd() * 36)]).join('');

// ---- Organizations and people ----
const orgs = DEFAULT_ORGS.map(name => ({ id: uid(), name })), org = n => orgs.find(o => o.name === n).id;
const P = {}, people = [];
const person = (key, name, o, title, boss) => { const p = { id: uid(), name, org: org(o), title, email: name.toLowerCase().replace(' ', '.') + '@example.com' }; if (boss) p.reportsTo = P[boss].id; P[key] = p; people.push(p); };
person('dana', 'Dana Whitfield', 'Project management', 'Project Manager');
person('marcus', 'Marcus Oyelaran', 'Project management', 'Project Controls Lead', 'dana');
person('priya', 'Priya Raman', 'Engineering', 'Engineering Manager', 'dana');
person('tomasz', 'Tomasz Kowal', 'Engineering', 'Lead Civil Engineer', 'priya');
person('elena', 'Elena Marsh', 'Engineering', 'Lead Electrical Engineer', 'priya');
person('jonah', 'Jonah Pike', 'Engineering', 'Mechanical Engineer', 'priya');
person('grace', 'Grace Liu', 'Procurement', 'Procurement Lead', 'dana');
person('ivy', 'Ivy Chen', 'Supply chain', 'Logistics Coordinator', 'grace');
person('ray', 'Ray Delgado', 'Construction', 'Construction Manager', 'dana');
person('hannah', 'Hannah Brooks', 'Commissioning', 'Commissioning Lead', 'ray');
person('sam', 'Sam Okafor', 'Operations', 'Operations Superintendent');
const id = k => P[k].id;

// ---- Milestones (targets set below, once the schedule is known) ----
const MS = {
  design: { id: uid(), name: 'Design complete (IFC)', description: 'Issued-for-construction drawings and specifications for civil, mechanical and electrical work.', goal: 'Contractor can mobilize with a complete, reviewed design package.' },
  equip: { id: uid(), name: 'Long-lead equipment on site', description: 'Pumps, MCC, valves and pipe delivered and inspected.', goal: 'No installation activity waits on a vendor.' },
  mech: { id: uid(), name: 'Mechanical completion', description: 'Structures, pumps, piping and electrical installed and ready for testing.', goal: 'Commissioning starts on a clean turnover with an agreed punch list.' },
  handover: { id: uid(), name: 'Handover to Operations', description: 'Station tested, operators trained, documents handed over.', goal: 'Operations runs the new station unaided; the bypass is removed.' },
};

// ---- WBS. w(name, parentKey, cam) / d(key, name, parentKey, dur, ms, roles [manager, preparer, reviewer, approver], note) ----
const nodes = [], K = {};
const w = (key, name, p = '', cam) => { const n = { id: uid(), p: p && K[p].id, t: 'w', name }; if (cam) n.cam = id(cam); K[key] = n; nodes.push(n); };
const d = (key, name, p, dur, ms, [m, pr, rv, ap], note) => {
  const n = { id: uid(), p: K[p].id, t: 'd', name, status: 'Not started', manager: id(m), preparer: id(pr), reviewer: id(rv), approver: id(ap) };
  if (dur) n.dur = String(dur); if (ms) n.ms = MS[ms].id; if (note) n.note = note;
  K[key] = n; nodes.push(n);
};
w('pm', 'Project Management', '', 'dana');
w('plan', 'Planning and Controls', 'pm');
d('pep', 'Project execution plan', 'plan', 10, '', ['dana', 'marcus', 'priya', 'dana']);
d('sched', 'Baseline schedule', 'plan', 8, '', ['dana', 'marcus', 'ray', 'dana']);
d('risk', 'Risk register', 'plan', 5, '', ['dana', 'marcus', 'priya', 'dana']);
d('progress', 'Monthly progress reports', 'plan', 0, '', ['dana', 'marcus', 'priya', 'dana'], 'Recurring: no duration, fixed dates span the project.');
w('permits', 'Permits and Approvals', 'pm');
d('env', 'Environmental permit application', 'permits', 15, '', ['dana', 'tomasz', 'priya', 'dana']);
d('bldg', 'Building permit', 'permits', 20, '', ['dana', 'tomasz', 'priya', 'dana']);
w('eng', 'Engineering', '', 'priya');
w('civ', 'Civil and Structural', 'eng');
w('site', 'Site Investigation', 'civ');
d('topo', 'Topographic survey', 'site', 5, 'design', ['priya', 'tomasz', 'jonah', 'priya']);
d('geo', 'Geotechnical report', 'site', 15, 'design', ['priya', 'tomasz', 'jonah', 'priya']);
w('struct', 'Structural Design', 'civ');
d('wetwell', 'Wet well structural design', 'struct', 20, 'design', ['priya', 'tomasz', 'jonah', 'priya']);
d('found', 'Pump house foundation drawings', 'struct', 12, 'design', ['priya', 'tomasz', 'jonah', 'priya']);
w('mecheng', 'Mechanical', 'eng');
d('pumpsel', 'Pump selection and datasheets', 'mecheng', 10, 'design', ['priya', 'jonah', 'tomasz', 'priya']);
d('piping', 'Piping and valve layout', 'mecheng', 15, 'design', ['priya', 'jonah', 'tomasz', 'priya']);
d('surge', 'Surge analysis', 'mecheng', 8, 'design', ['priya', 'jonah', 'tomasz', 'priya'], 'On hold: waiting on final pump curves from the vendor.');
w('elec', 'Electrical and Controls', 'eng');
w('power', 'Power', 'elec');
d('sld', 'Single-line diagram', 'power', 8, 'design', ['priya', 'elena', 'jonah', 'priya']);
d('mccspec', 'MCC specification', 'power', 10, 'design', ['priya', 'elena', 'jonah', 'priya']);
w('ctrl', 'Controls', 'elec');
w('scada', 'SCADA', 'ctrl');
d('narr', 'Control narrative', 'scada', 10, 'design', ['priya', 'elena', 'elena', 'priya'], 'Preparer and reviewer are the same person: flagged red on purpose.');
d('io', 'SCADA I/O list', 'scada', 6, 'design', ['priya', 'elena', 'jonah', 'priya']);
w('rev', 'Design Reviews', 'eng');
d('r60', '60% design review', 'rev', 3, 'design', ['priya', 'priya', 'ray', 'dana']);
d('r90', '90% design review', 'rev', 3, 'design', ['priya', 'priya', 'ray', 'dana']);
d('ifc', 'IFC drawing package', 'rev', 10, 'design', ['priya', 'tomasz', 'elena', 'dana']);
w('proc', 'Procurement', '', 'grace');
w('major', 'Major Equipment', 'proc');
d('rfq', 'Pump RFQ and award', 'major', 15, 'equip', ['grace', 'grace', 'jonah', 'dana']);
d('pumpfab', 'Pump fabrication and delivery', 'major', 60, 'equip', ['grace', 'ivy', 'jonah', 'grace']);
d('mccfab', 'MCC fabrication and delivery', 'major', 50, 'equip', ['grace', 'ivy', 'elena', 'grace']);
d('valves', 'Valves and actuators delivery', 'major', 35, 'equip', ['grace', 'ivy', 'jonah', 'grace']);
w('bulk', 'Bulk Materials', 'proc');
d('pipe', 'Pipe and fittings order', 'bulk', 20, 'equip', ['grace', 'ivy', 'jonah', 'grace']);
w('cons', 'Construction', '', 'ray');
w('works', 'Site Works', 'cons');
d('mob', 'Mobilization', 'works', 5, 'mech', ['ray', 'ray', 'marcus', 'dana']);
d('bypass', 'Bypass pumping setup', 'works', 5, 'mech', ['ray', 'ray', 'jonah', 'dana']);
d('excav', 'Wet well excavation and shoring', 'works', 15, 'mech', ['ray', 'ray', 'tomasz', 'dana']);
d('concrete', 'Concrete works', 'works', 25, 'mech', ['ray', 'ray', 'tomasz', 'dana']);
w('inst', 'Installation', 'cons');
w('instm', 'Mechanical Installation', 'inst');
d('pumpinst', 'Pump installation', 'instm', 10, 'mech', ['ray', 'ray', 'jonah', 'dana']);
d('pipeinst', 'Piping installation', 'instm', 20, 'mech', ['ray', 'ray', 'jonah', 'dana']);
w('inste', 'Electrical Installation', 'inst');
d('elecinst', 'Electrical installation', 'inste', 20, 'mech', ['ray', 'ray', 'elena', 'dana']);
d('panel', 'SCADA panel installation', 'inste', 8, 'mech', ['ray', 'ray', 'elena', 'dana']);
w('comm', 'Commissioning and Handover', '', 'hannah');
w('test', 'Testing', 'comm');
d('precomm', 'Pre-commissioning checks', 'test', 5, 'handover', ['hannah', 'hannah', 'ray', 'dana']);
d('perf', 'Pump performance test', 'test', 5, 'handover', ['hannah', 'hannah', 'jonah', 'dana']);
d('sit', 'SCADA integration test', 'test', 5, 'handover', ['hannah', 'hannah', 'elena', 'dana']);
w('hand', 'Handover', 'comm');
d('om', 'O&M manuals', 'hand', 10, 'handover', ['hannah', 'jonah', 'sam', 'dana']);
d('train', 'Operator training', 'hand', 5, 'handover', ['hannah', 'hannah', 'sam', 'dana']);
d('asbuilt', 'As-built drawings', 'hand', 10, 'handover', ['hannah', 'tomasz', 'priya', 'dana']);
d('cert', 'Handover certificate', 'hand', 2, 'handover', ['dana', 'hannah', 'sam', 'dana']);

// ---- Critical path: finish-to-start links ----
const chain = (...ks) => ks.slice(1).map((k, i) => [K[ks[i]].id, K[k].id]);
const links = [
  ...chain('pep', 'sched'), ...chain('pep', 'risk'),
  ...chain('topo', 'geo', 'wetwell', 'found', 'r60', 'r90', 'ifc', 'mob', 'bypass', 'excav', 'concrete', 'pumpinst', 'pipeinst', 'precomm', 'perf', 'cert'),
  ...chain('pumpsel', 'piping', 'surge', 'r60'), ...chain('sld', 'mccspec', 'r60'), ...chain('narr', 'io', 'r60'),
  ...chain('pumpsel', 'rfq', 'pumpfab', 'pumpinst'), ...chain('mccspec', 'mccfab', 'elecinst'),
  ...chain('piping', 'valves', 'pipeinst'), ...chain('piping', 'pipe', 'pipeinst'),
  ...chain('env', 'bldg', 'mob'), ...chain('concrete', 'elecinst', 'panel', 'precomm'),
  ...chain('precomm', 'sit', 'train', 'cert'), ...chain('pumpfab', 'om', 'train'),
  ...chain('pipeinst', 'asbuilt', 'cert'), ...chain('elecinst', 'asbuilt'),
];
const sys = { id: uid(), name: 'Riverside Pump Station Upgrade', nodes, baselines: [], changes: [], people, cp: { start: addWork(addDays(TODAY, -90), 0), links } };

// ---- Progress: what finished before today is Complete (a few late), what spans today is In progress ----
const slip = { geo: 4, pumpsel: 2, sld: 1 }, D = nodes.filter(n => n.t === 'd');
K.progress.plannedStart = sys.cp.start; K.progress.plannedFinish = addDays(TODAY, 150); K.progress.status = 'In progress'; K.progress.actualStart = sys.cp.start;
K.surge.status = 'On hold'; // waiting on the vendor: stays open (and overdue) while the rest moves on
for (;;) { // complete the earliest finished item, reschedule (its slip moves what follows), repeat
  applySchedule(sys);
  const n = D.filter(x => x.status === 'Not started' && x.dur && x.plannedFinish < TODAY).sort((a, b) => (a.plannedStart < b.plannedStart ? -1 : 1))[0];
  if (!n) break;
  const key = Object.keys(K).find(k => K[k] === n), fin = addWork(n.plannedFinish, slip[key] || 0);
  Object.assign(n, { status: 'Complete', actualStart: n.plannedStart, actualFinish: fin < TODAY ? fin : n.plannedFinish });
}
for (const n of D) if (n.status === 'Not started' && n.dur && n.plannedStart <= TODAY) Object.assign(n, { status: 'In progress', actualStart: n.plannedStart });
applySchedule(sys);

// ---- Contracts and interface handoffs (dates hang off the schedule) ----
const pf = k => K[k].plannedFinish, fin = k => L.finishOf(K[k]);
sys.contracts = [
  { id: uid(), number: 'RPS-C-101', name: 'Pump supply', vendor: 'Tarrow Pump Works (fictional)', pm: id('grace'), value: '1,240,000', start: fin('rfq'), end: addDays(pf('pumpfab'), 60), status: 'Active', freq: 'Monthly',
    lastReport: addDays(TODAY, -42), notes: 'Monthly report is overdue: chase the vendor.', wbs: [K.major.id],
    items: [
      { id: uid(), name: 'Certified pump curves', due: addDays(fin('rfq'), 15), links: [K.surge.id] },
      { id: uid(), name: 'Pumps delivered to site', due: addDays(pf('pumpfab'), 10), links: [K.pumpfab.id] }, // after the WBS finish: flagged
      { id: uid(), name: 'Vendor O&M manuals', due: addDays(pf('om'), -10), links: [K.om.id] },
    ] },
  { id: uid(), number: 'RPS-C-102', name: 'MCC and switchgear', vendor: 'Kestrel Switchgear Co. (fictional)', pm: id('elena'), value: '385,000', start: fin('mccspec'), end: addDays(pf('mccfab'), 30), status: 'Active', freq: 'Biweekly',
    lastReport: addDays(TODAY, -9), wbs: [K.power.id],
    items: [
      { id: uid(), name: 'MCC shop drawings', due: addDays(fin('mccspec'), 20), done: addDays(fin('mccspec'), 18), links: [K.mccfab.id] },
      { id: uid(), name: 'MCC delivered and tested', due: addDays(pf('mccfab'), -5), links: [K.mccfab.id] },
    ] },
  { id: uid(), number: 'RPS-C-201', name: 'General construction', vendor: 'Millbrook Civil Constructors (fictional)', pm: id('ray'), value: '4,870,000', start: addDays(TODAY, -20), end: addDays(pf('cert'), 20), status: 'Active', freq: 'Monthly',
    lastReport: addDays(TODAY, -6), wbs: [K.cons.id],
    items: [
      { id: uid(), name: 'Construction schedule submittal', due: addDays(TODAY, -5), done: addDays(TODAY, -7), links: [K.sched.id] },
      { id: uid(), name: 'Wet well concrete complete', due: pf('concrete'), links: [K.concrete.id] },
      { id: uid(), name: 'As-built drawings', due: addDays(pf('asbuilt'), -3), links: [K.asbuilt.id] },
    ] },
];
const ho = (name, fo, fp, to, tp, links, need, x = {}) => ({ id: uid(), name, fromOrg: org(fo), fromPerson: id(fp), toOrg: org(to), toPerson: id(tp), need, links: links.map(k => K[k].id), ...x });
sys.handoffs = [
  ho('Pump datasheets for the RFQ', 'Engineering', 'jonah', 'Procurement', 'grace', ['pumpsel'], addDays(fin('pumpsel'), 3), { status: 'Complete' }),
  ho('Draft control narrative for Operations review', 'Engineering', 'elena', 'Operations', 'sam', ['narr'], addDays(fin('narr'), 5), { keptOpen: '1' }),
  ho('IFC drawings to the contractor', 'Engineering', 'priya', 'Construction', 'ray', ['ifc'], addDays(pf('ifc'), -12)), // planned after need: late
  ho('Pumps on site for installation', 'Supply chain', 'ivy', 'Construction', 'ray', ['pumpfab'], addDays(pf('pumpfab'), 20)),
  ho('Mechanical completion turnover', 'Construction', 'ray', 'Commissioning', 'hannah', ['pumpinst', 'pipeinst', 'elecinst', 'panel'], addDays(pf('pipeinst'), 4)), // planned within 7 days before need: yellow
  ho('Trained operators and O&M manuals', 'Commissioning', 'hannah', 'Operations', 'sam', ['train', 'om'], addDays(pf('train'), 15)),
];

// ---- Baseline 1, approved earlier; then a few edits after it so Baseline control shows pending changes ----
const BASE_AT = at(-47, '16:00');
sys.baselines.push({ rev: 1, date: BASE_AT, note: 'Initial baseline: design and procurement plan approved.', nodes: JSON.parse(JSON.stringify(nodes)), changes: [], ...extrasOf(sys) });
K.excav.dur = '18'; K.excav.note = 'Duration up from 15 to 18 days: the geotechnical report found a high water table.';
K.bypass.name = 'Temporary bypass pumping';
K.piping.reviewer = id('elena');
d('arc', 'Arc flash study', 'power', 8, 'design', ['priya', 'elena', 'jonah', 'priya']);
links.push(...chain('ifc', 'arc', 'elecinst'));
sys.contracts[1].value = '402,500'; sys.contracts[1].notes = 'Change order 1: added a spare feeder section.';
applySchedule(sys);
sys.changes = pendingOf(sys, at(-3, '14:10'));

// ---- Milestone targets: two forecast late, two with time to spare ----
const S = { milestones: Object.values(MS), orgs, systems: [sys] };
const tgt = { design: -9, equip: 12, mech: -16, handover: 25 };
for (const [k, m] of Object.entries(MS)) m.target = addDays(msForecast(S, m).forecast, tgt[k]);

// ---- Last updated: Complete items near their finish; open items spread so the Overview shows red, yellow and recent ----
const AGES = [1, 2, 4, 9, 16, 21, 26, 33, 45, 60];
sys.nodes.filter(n => n.t === 'd').forEach((n, i) => { n.updated = n.status === 'Complete' && n.actualFinish ? `${n.actualFinish}T17:00:00.000Z` : n.status === 'In progress' ? at(i % 2 ? -2 : -16) : at(-AGES[i % AGES.length], `${String(9 + (i % 8)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`); });

const bad = validate(S);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
// Import keeps orgs (importProject: if (J.orgs) S.orgs = J.orgs); exportText leaves them out, so they are added here.
const out = { ...JSON.parse(exportText(S, at(0, '12:00'))), orgs };
fs.writeFileSync(path.join(__dirname, 'demo-project.json'), JSON.stringify(out, null, 1) + '\n');
const c = L.countsOf(S), st = {}; for (const n of sys.nodes) if (n.t === 'd') st[n.status] = (st[n.status] || 0) + 1;
console.log(`demo-project.json: ${c.elements} WBS elements, ${c.deliverables} deliverables ${JSON.stringify(st)}, ${people.length} people, ${sys.contracts.length} contracts, ${sys.handoffs.length} handoffs, ${links.length} links, ${sys.changes.length} pending changes`);
for (const m of S.milestones) { const f = msForecast(S, m); console.log(`  ${m.name}: target ${m.target}, forecast ${f.forecast}${f.late ? ' LATE' : ''}`); }
