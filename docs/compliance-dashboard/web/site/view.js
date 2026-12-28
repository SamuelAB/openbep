// ComplianceView: the compliance validator's panel, milestone timeline, floor plan, legend and all of its state.
// One classic script for both hosts (the web page and VIM Flex). It knows nothing about the 3D engine.
//
// CONTRACT
//   const view = window.ComplianceView.mount(host)
//
//   The page must hold these elements (any of them may be passed instead as host.els = { tabs, panel, strip, plan, legend, scope }):
//     #tabs  #panel  #milestones  #plan  #legend  #scope        The view fills them and listens for clicks inside them only.
//
//   host = {
//     look({ colors, shown, whole, el, focus, first, frame, gone }),   REQUIRED. Called after every change. Make the 3D view match:
//         colors : Map(element id -> state)   state is one of ComplianceView.STATES. Paint these; leave every other element its own colour.
//         shown  : [element id]               the elements in scope. When `whole` is false, show only these (isolate or ghost the rest).
//         whole  : boolean                    true: show the whole building.
//         el     : element id or null         the one selected element. Outline it; it keeps the colour of its state.
//         focus  : boolean                    true: it was opened from a list, so it is also the only id in `shown`.
//                                             false: it was clicked in 3D or on the plan, so everything around it stays as it was.
//         gone   : Set of ids or null         elements that the version on screen does not have yet (see D.versions).
//         first  : boolean                    true on the first call after setData: frame without a camera move.
//         frame  : boolean                    true when the scope changed and the camera should go to `shown` (or to everything when `whole`).
//     idOf(id) -> string,                     REQUIRED. The Revit element ID as text, or '' when the element has none.
//     start: { mode: 'bep' | 'code' },        optional. Tab to open on.
//     changed(state),                         optional. Called after each draw with { mode, ms, by, el, pick }.
//     The page may also hold #history (host.els.history): the versions of the model, as a chart to step through. Left empty without D.versions.
//     levelsNote: boolean,                    optional. true: the Level list and the code tab say which levels are used (D.organized). VIM Flex sets it.
//     today: 'YYYY-MM-DD',                    optional. Overrides the clock (D.today does the same).
//   }
//
//   view = {
//     setData(D, plans),   D = the results (see below) or null to clear everything. `plans` as for setPlans; leave it out while they are being cut.
//     setPlans(plans),     plans = what FloorPlan.build returns (its keys must be the same ids as D.elements), or null when there is none.
//     select(id),          select one element (a click in 3D). select(null) clears the element only.
//     clear(),             back to the whole building.
//     redraw(),            draw again and call look again, for example after a theme change.
//     color(state),        the CSS colour of a state, read from the --st-* variables, as '#rrggbb'. 'met' gives --st-rest: colour means work to do, so what meets the target stays neutral. Use it for the 3D colours so 3D and plan match.
//     state()              { mode, ms, by, el, focus, pick, version }     version: { i, n, exported, file } or null
//   }
//
//   D, beyond what the page had before:
//     D.firms = [{ code, name }]              optional. Then each D.elements row may carry a sixth item: the index of its firm.
//     D.code.todo = [{ fact, text, param, hand, own }]   what to do, from the building code check (engine/code-advice.js); each D.code.results row lists its
//                                             own in `a`, by index. hand: the check cannot read the fact from the model, so no parameter will decide it.
//                                             own: such an item has its own text to show.
//     D.code.skipped (text), D.organized, D.code.place          as VIM Flex writes them. D.floors may be names or { name } objects.
//
//     D.milestones[i].rooms                   optional. The required rooms against the model at that milestone: what roomCheck returns
//                                             (compliance/tools/room_check.js), with the index of the firm in `firm` and in each contents entry.
//     D.versions = [...]                      optional. Earlier files of the same model, oldest first (see versionOf at the end of this file).
//
//   CSS: view.css uses variables only. The host defines
//     --panel --raise --line --ink --mid --low --cyan --sel --bar          surfaces, hairline, three inks, accent, selected fill, bar fill
//     --st-met --st-near --st-mid --st-far --st-none                       share of required values: target met, then three steps short of it, nothing asked
//     --st-late                                                             a value due at a past milestone is still missing: the worst state
//     --st-rest                                                            what meets the target, in 3D and on the plan: neutral
//     --st-fail --st-info --st-pass --st-hand                              building code results
//     --pl-ink --pl-fill --pl-room                                         floor plan line, cut fill, room fill
//   Stacked layout (phone) starts at 900 px, the same breakpoint the web page uses.
(function (root) {
'use strict';
const STATES = ['late', 'met', 'near', 'mid', 'far', 'none', 'fail', 'info', 'pass', 'hand'];
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fmt = n => Number(n).toLocaleString('en-CA');
// Long Revit parameter names may break after an underscore or before a capital, never in the middle of a word.
const brk = x => esc(x).replace(/_/g, '_<wbr>').replace(/([a-z])([A-Z])/g, '$1<wbr>$2');
const many = (n, w) => fmt(n) + ' ' + w + (n === 1 ? '' : 's');
// A gap never rounds up to closed, and something never rounds down to nothing.
const pct = (a, b) => { const p = b ? 100 * a / b : 0; return p > 0 && p < .1 ? '&lt;0.1' : (p < 100 && p > 99.9 ? 99.9 : p).toFixed(p === 100 || p === 0 ? 0 : 1); };
const dayNum = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const day = d => new Date(d + 'T12:00').toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric' });
const span = d => d <= 99 ? many(d, 'day') : d < 1096 ? many(Math.round(d / 30.44), 'month') : (d / 365.25).toFixed(1) + ' years';
const tone = (met, req, t) => { if (!req) return 'none'; const p = 100 * met / req; return p >= t ? 'met' : p >= .75 * t ? 'near' : p >= .5 * t ? 'mid' : 'far'; };
const short = (met, req, t) => Math.max(0, Math.ceil(t / 100 * req - 1e-9) - met);          // values still to fill to reach the target

/* Small shapes. A state is always a shape and words; colour only helps. */
const SHAPE = {
  full: '<circle cx="6" cy="6" r="5"/>',
  half: '<circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 1a5 5 0 0 0 0 10z"/>',
  ring: '<circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  dash: '<path d="M2.5 6h7" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  cross: '<path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" stroke-width="2"/>',
  diamond: '<path d="M6 1.2l4.8 4.8L6 10.8 1.2 6z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="6" r="1.3"/>',
  check: '<path d="M1.8 6.4l2.8 2.8 5.6-6" fill="none" stroke="currentColor" stroke-width="2"/>',
  square: '<path d="M2 2h8v8H2z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  late: '<path d="M6 1.2l5 9.3H1z"/>',
};
const mark = (shape, state) => `<svg class="cv-mk cv-c-${state}" viewBox="0 0 12 12" aria-hidden="true">${SHAPE[shape]}</svg>`;
const shareMark = t => mark(t === 'late' ? 'late' : t === 'met' ? 'full' : t === 'none' ? 'dash' : 'half', t);
const STATUS = { fail: ['fail', 'Failed', 'cross'], 'missing-info': ['info', 'Needs information', 'diamond'], pass: ['pass', 'Passed', 'check'], 'not-automated': ['hand', 'Check by hand', 'square'] };
const RANK = ['fail', 'missing-info', 'not-automated', 'pass'];
const BY = [['next', 'Overview'], ['category', 'Category'], ['level', 'Level'], ['param', 'Parameter'], ['rooms', 'Rooms'], ['time', 'Milestones'], ['rules', 'Rules'], ['versions', 'Versions']];
const KIND = { category: 'Category', level: 'Level', firm: 'Firm', param: 'Parameter' };

function mount(host) {
  const q = s => document.querySelector(s), els = host.els || {};
  const U = { tabs: els.tabs || q('#tabs'), panel: els.panel || q('#panel'), strip: els.strip || q('#milestones'), plan: els.plan || q('#plan'), legend: els.legend || q('#legend'), scope: els.scope || q('#scope'), hist: els.history || q('#history') };
  let D = null, late = [], E = new Map(), byId = new Map(), mode = host.start && host.start.mode === 'code' ? 'code' : 'bep', ms = 0, by = 'next', status = 'missing-info';
  let pick = null, open = null, el = null, factOpen = '', limit = 20, frameKey = '', today = 0, copies = new Map(), focusNext = '', types = new Set();
  let base = null, vi = 0, now = 0, inPlace = false, series = null, playing = 0, diffs = [];      // base: what setData gave; D: the version on screen
  const plan = makePlan(U.plan, id => api.select(id), k => nameOf(k));

  /* ---------- data */
  const S = i => D.strings[i] || '', P = x => D.reqs[x[0]].param || D.reqs[x[0]].label;
  const M = () => D.milestones[ms], rowsOf = id => D.sets[M().set][id] || [];
  const firms = () => D.firms && D.firms.length ? D.firms : null;
  const firmOf = e => { const f = firms(); return f && e && e[5] != null && f[e[5]] || null; };
  const keyOf = (kind, e) => kind === 'category' ? S(e[1]) : kind === 'level' ? S(e[4]) : (firmOf(e) || {}).code || '';
  const titleOf = (kind, k) => kind === 'firm' ? (k ? k + ((firms().find(f => f.code === k) || {}).name ? ', ' + firms().find(f => f.code === k).name : '') : 'No firm given') : kind === 'level' ? k || 'No level' : k;
  const pickTitle = p => (p.kind === 'param' && labelOf(p.key) || titleOf(p.kind, p.key)) + (p.firm ? ', ' + p.firm : '');
  const nameOf = id => { const e = E.get(id); return e ? S(e[3]) || S(e[2]) : D && D.names && D.names[id] || ''; };
  const idText = id => { const t = host.idOf(id); return t ? 'ID ' + t : ''; };
  const say = x => x[1] === 1 ? S(x[2]) || 'Filled' : x[1] === 2 ? (/^(tbd|tbc|n\/?a|xxx|\?+)$/i.test(S(x[2])) ? 'Placeholder' : 'Not valid') + (S(x[2]) ? ': ' + S(x[2]) : '') : 'Missing';
  const tally = id => { const r = rowsOf(id); let a = 0; for (const x of r) if (x[1] === 1) a++; return [a, r.length]; };
  const lodOf = (m, c) => { const l = (c ? m.lod[c] || [] : [...new Set(Object.values(m.lod).flat())]).slice().sort(); return l.length ? l[0] === l[l.length - 1] ? l[0] : l[0] + ' to ' + l[l.length - 1] : ''; };
  const floorIndex = k => (D.floors || []).findIndex(f => (f && f.name !== undefined ? f.name : f) === k);
  // groups of required values, by Category, Level, Firm or Parameter, over all elements or some: largest gap first
  function agg(kind, ids, rows) {
    const g = new Map(), get = rows || rowsOf;
    for (const id of ids || E.keys()) { const e = E.get(id); if (!e) continue;
      for (const x of get(id)) { const k = kind === 'param' ? P(x) : keyOf(kind, e); let o = g.get(k); if (!o) g.set(k, o = { k, met: 0, req: 0, ids: new Set(), miss: new Set() }); o.req++; o.ids.add(id); if (x[1] === 1) o.met++; else o.miss.add(id); }
      if (!rows) for (const [k0, w] of lateAt(ms).of.get(id) || []) { const k = kind === 'param' ? k0 : keyOf(kind, e); let o = g.get(k); if (!o) g.set(k, o = { k, met: 0, req: 0, ids: new Set(), miss: new Set() }); o.late = (o.late || 0) + w.n; o.ids.add(id); o.miss.add(id); } }
    return [...g.values()].sort((a, b) => (b.late || 0) - (a.late || 0) || (b.req - b.met) - (a.req - a.met) || (a.k < b.k ? -1 : 1));
  }
  // Share filled per firm at every milestone, counted once per data set: [met, required]
  let score = null;
  const scores = () => score || (score = D.milestones.map(m => { const o = {}, set = D.sets[m.set] || {}; for (const [id, e] of E) { const f = firmOf(e), r = set[id]; if (!f || !r) continue; const c = o[f.code] = o[f.code] || [0, 0]; for (const x of r) { c[1]++; if (x[1] === 1) c[0]++; } } return o; }));
  // Late: a value asked at a past milestone that its firm has not met, and still missing. It stays late at every milestone
  // after that one, and none of them is met until it is filled, whatever the share filled.
  // lateAt(i).of: element id -> Map(parameter -> { n: values, at: the milestone it was due at, x: its row there })
  function lateAt(i) { if (late[i]) return late[i];
    const of = new Map(), firm = {}, due = new Map(); let n = 0;
    for (let j = 0; j <= i; j++) { const m = D.milestones[j]; if (!m.date || dayNum(m.date) >= today || !m.required) continue;
      const set = D.sets[m.set] || {}, sum = {}, code = id => firms() ? (firmOf(E.get(id)) || {}).code || '' : '';
      for (const id of E.keys()) for (const x of set[id] || []) { const c = sum[code(id)] = sum[code(id)] || [0, 0]; c[1]++; if (x[1] === 1) c[0]++; }
      for (const id of E.keys()) { const c = code(id); if (!set[id] || !short(...sum[c], m.target)) continue;
        const own = new Map(); for (const x of set[id]) if (x[1] !== 1) { const o = own.get(P(x)); if (o) o.n++; else own.set(P(x), { n: 1, at: j, x }); }
        for (const [k, w] of own) { let o = of.get(id); if (!o) of.set(id, o = new Map()); if (o.has(k)) continue; o.set(k, w); n += w.n; firm[c] = (firm[c] || 0) + w.n; due.set(j, (due.get(j) || 0) + w.n); } } }
    return late[i] = { of, firm, due, n }; }
  const lateOn = (id, i = ms) => { let n = 0; for (const w of (lateAt(i).of.get(id) || new Map()).values()) n += w.n; return n; };
  const isLate = (id, p) => { const o = lateAt(ms).of.get(id); return !!o && (p == null || o.has(p)); };
  // What the element is asked for now, and what is late and no longer asked for.
  const rowsAnd = id => { const r = rowsOf(id), o = lateAt(ms).of.get(id); return o ? r.concat([...o].filter(([k]) => !r.some(x => P(x) === k)).map(([, w]) => w.x)) : r; };
  const dueWords = i => esc(D.milestones[i].name) + ' (' + day(D.milestones[i].date).replace(/, \d+$/, '') + ')';
  const toneOf = (g, t) => g.late ? 'late' : tone(g.met, g.req, t);
  // A milestone is met when nothing is late and every firm meets it: one firm's surplus does not cover another's gap.
  const firmsShort = i => firms() ? firms().map(f => { const [a, b] = scores()[i][f.code] || [0, 0]; return { f, s: short(a, b, D.milestones[i].target) }; }).filter(x => x.s).sort((a, b) => b.s - a.s) : [];
  const metAll = i => { const m = D.milestones[i]; return !!m.required && tone(m.met, m.required, m.target) === 'met' && !lateAt(i).n && !firmsShort(i).length; };
  const labels = new Map(), labelOf = p => { if (!labels.has(p)) { const q = D.reqs.find(x => x.param === p && x.label !== p); labels.set(p, q ? q.label : ''); } return labels.get(p); };
  const inGroup = (id, p) => { if (p.kind === 'param') return rowsAnd(id).some(x => P(x) === p.key); const e = E.get(id); return !!e && keyOf(p.kind, e) === p.key; };
  function inPick(id) {
    if (!pick) return true;
    if (pick.ids) return pick.ids.has(id);
    if (pick.firm && (firmOf(E.get(id)) || {}).code !== pick.firm) return false;
    return inGroup(id, pick) && (!pick.param || rowsAnd(id).some(x => P(x) === pick.param));
  }
  const oneParam = () => pick && !pick.ids ? pick.kind === 'param' ? pick.key : pick.param : null;
  function stateOf(id) {                                                 // the state of one element in the plan tab
    const p = oneParam();
    if (p) { if (isLate(id, p)) return 'late'; const x = rowsOf(id).filter(x => P(x) === p); return x.length ? x.every(r => r[1] === 1) ? 'met' : 'mid' : 'none'; }
    if (isLate(id)) return 'late'; const [a, b] = tally(id); return tone(a, b, M().target);
  }
  const partIds = (key, r) => { const p = D.code.parts[key]; return p.kind === 'storey' ? [...E.keys()].filter(i => S(E.get(i)[4]) === p.label) : ((D.code.results || []).find(x => x.e === key && x.r === r && x.ids) || p).ids; };
  function indexCode() { byId = new Map(); if (D.code.skipped || !D.code.results) return;
    for (const x of D.code.results) { const p = D.code.parts[x.e]; if (p.kind === 'storey' || p.kind === 'home') continue; for (const i of x.ids || p.ids) { if (i < 0) continue; if (!byId.has(i)) byId.set(i, []); byId.get(i).push(x); } } }
  const tallyCode = () => { if (D.codeCount) return D.codeCount; const n = {}; (D.code.results || []).forEach(x => n[x.s] = (n[x.s] || 0) + 1); return n; };
  const todoOf = x => (x.a || []).map(i => D.code.todo[i]);
  // What to do about some results: each piece of advice once, then in one line what has to be checked by hand. `only`: for one fact.
  function fix(list, only) { const n = new Map(), all = list.length; for (const x of list) for (const a of todoOf(x)) if (!only || a.fact === only) n.set(a, (n.get(a) || 0) + 1);
    if (!n.size) return ''; const fill = [...n].filter(([a]) => !a.hand || a.own), hand = [...n.keys()].filter(a => a.hand && !a.own);
    return `<div class="cv-fix"><b>What to do</b>${fill.map(([a, k]) => `<p>${only && fill.length > 1 ? `<i>${fmt(k)} of ${many(all, 'check')}.</i> ` : ''}${brk(a.text)}</p>`).join('')}${hand.length ? `<p>Check by hand: ${esc(hand.map(a => lower(D.code.facts[a.fact])).join('; '))}. The check cannot read ${hand.length === 1 ? 'this' : 'these'} from the model yet, so no parameter will decide ${hand.length === 1 ? 'it' : 'them'}.</p>` : ''}</div>`; }
  function facts() { const F = new Map();
    D.code.results.forEach((x, i) => { if (x.s === 'missing-info') for (const k of x.m) { if (!F.has(k)) F.set(k, { k, t: D.code.facts[k], p: '', hand: false, l: [], n: new Set(), ids: new Set() }); const f = F.get(k), a = todoOf(x).find(a => a.fact === k); f.n.add(i); f.l.push(x); if (a) { f.p = f.p || a.param; f.hand = a.hand; } const p = D.code.parts[x.e]; if (p.kind !== 'storey' && p.kind !== 'home') for (const id of x.ids || p.ids) if (id >= 0) f.ids.add(id); } });
    return [...F.values()].sort((a, b) => b.n.size - a.n.size); }

  /* ---------- versions of the model */
  const versions = () => base && base.versions && base.versions.length > 1 ? base.versions : null, isOld = () => !!versions() && vi < versions().length - 1;
  function use(i) { vi = i; D = versionOf(base, i); E = new Map(D.elements.map(e => [e[0], e])); score = null; late = []; today = isOld() ? dayNum(base.versions[i].exported) : now; }
  // What the chart draws: per version and milestone, the share filled, the late values, and each firm's part.
  function history_() { if (series || !versions()) return series; const at = vi;
    series = versions().map((v, i) => { use(i); return D.milestones.map((m, j) => ({ met: m.met, req: m.required, late: lateAt(j).n, firm: firms() ? scores()[j] : {}, firmLate: lateAt(j).firm })); }); use(at); return series; }
  function toVersion(i) { if (i === vi) return; use(i); if (pick && pick.diff) pick = null; if (el != null && !E.has(el)) el = null; draw(); }
  function stop() { clearInterval(playing); playing = 0; }
  function play() { if (playing) { stop(); return hist(); } if (!isOld()) toVersion(0); playing = setInterval(() => { if (!isOld()) { stop(); return hist(); } toVersion(vi + 1); if (!isOld()) { stop(); hist(); } }, 1100); hist(); }
  const sd = d => new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('en-CA', { day: 'numeric', month: 'short' });
  const share = c => c && c[1] ? 100 * c[0] / c[1] : null, signed = x => (x > 0 ? '+' : x < 0 ? '\u2212' : '') + Math.abs(x).toFixed(1);
  function hist() { const box = U.hist; if (!box) return; const V = versions(); box.hidden = !V; if (!V) { box.innerHTML = ''; return; }
    const H = history_(), n = V.length, m = M(), firm = pick && (pick.kind === 'firm' ? pick.key : pick.firm) || '', of = (i, f) => f ? share(H[i][ms].firm[f]) : share([H[i][ms].met, H[i][ms].req]);
    const cur = of(vi, firm), was = vi ? of(vi - 1, firm) : null, d = cur != null && was != null ? cur - was : null, L = H[vi][ms];
    if (!box.firstChild) box.innerHTML = '<div class="cv-hread"></div><div class="cv-hplot"></div>';
    const ico = p => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${p}"/></svg>`;
    box.firstChild.innerHTML = `<div class="cv-hbtn" role="group" aria-label="Step through the versions"><button type="button" data-play aria-label="${playing ? 'Stop' : 'Play all versions'}" title="${playing ? 'Stop' : 'Play all versions'}">${ico(playing ? 'M2 2h8v8H2z' : 'M3 1l8 5-8 5z')}</button><button type="button" data-step="-1" aria-label="Earlier version" title="Earlier version"${vi ? '' : ' disabled'}>${ico('M8.5 1.5L4 6l4.5 4.5L7 12 1 6l6-6z')}</button><button type="button" data-step="1" aria-label="Later version" title="Later version"${isOld() ? '' : ' disabled'}>${ico('M3.5 1.5L8 6l-4.5 4.5L5 12l6-6-6-6z')}</button></div>
      <p class="cv-hv"><b>${isOld() ? 'Version ' + (vi + 1) + ' of ' + n : 'Latest of ' + n + ' versions'}</b><span>${day(V[vi].exported.slice(0, 10))}</span></p>
      <p class="cv-hs">${cur == null ? (firm ? esc(firm) + ' has nothing in this version' : 'Nothing required') : `<b>${pct(...(firm ? L.firm[firm] : [L.met, L.req]))}&nbsp;%</b> filled${firm ? ' by ' + esc(firm) : ''}${d == null ? '' : `, ${Math.abs(d) < .05 ? 'no change' : signed(d)} since ${sd(V[vi - 1].exported)}`}`}</p>`;
    const P_ = box.lastChild, W = Math.max(P_.clientWidth || 600, 280), F = firms() ? firms().map(f => f.code) : [], right = 62, left = 26, top = 14, h = 66, low = top + h;
    const x0 = dayNum(V[0].exported), x1 = dayNum(V[n - 1].exported), X = t => left + (t - x0) / Math.max(1, x1 - x0) * (W - left - right), xs = V.map(v => X(dayNum(v.exported)));
    const all = V.flatMap((v, i) => ['', ...F].map(f => of(i, f))).filter(x => x != null), max = Math.min(100, Math.ceil((Math.max(m.target || 0, ...all) + 4) / 10) * 10), Y = p => low - p / max * h;
    const path = f => { let o = '', pen = false; V.forEach((v, i) => { const p = of(i, f); if (p == null) { pen = false; return; } o += (pen ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + Y(p).toFixed(1); pen = true; }); return o; };
    // names at the right end, pushed apart so that none covers another
    const ends = ['', ...F].map(f => ({ f, p: of(n - 1, f) })).filter(e => e.p != null).map(e => ({ ...e, y: Y(e.p) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13); const over = ends.length ? ends[ends.length - 1].y - (low + 6) : 0; if (over > 0) for (let i = ends.length - 1, y = low + 6; i >= 0; i--, y -= 13) ends[i].y = Math.min(ends[i].y, y);
    const due = D.milestones.filter(k => k.date && dayNum(k.date) > x0 && dayNum(k.date) <= x1), gap = Math.max(1, Math.ceil(44 / ((W - left - right) / Math.max(1, n - 1))));
    P_.innerHTML = `<svg width="${W}" height="${low + 6}" aria-hidden="true"><path class="cv-hg" d="M${left} ${low}H${W - right}"/>${m.target ? `<path class="cv-ht" d="M${left} ${Y(m.target).toFixed(1)}H${W - right}"/>` : ''}
      ${due.map(k => `<path class="cv-hd" d="M${X(dayNum(k.date)).toFixed(1)} ${top - 8}V${low}"/><text class="cv-hx" text-anchor="end" x="${(X(dayNum(k.date)) - 5).toFixed(1)}" y="${top - 1}">${esc(k.name)} due</text>`).join('')}
      ${['', ...F].filter(f => f !== firm).map(f => `<path class="cv-hf" d="${path(f)}"/>`).join('')}<path class="cv-hc" d="M${xs[vi].toFixed(1)} ${top}V${low}"/><path class="cv-hl1" d="${path(firm)}"/>
      ${V.map((v, i) => { const p = of(i, firm); return p == null ? '' : `<circle class="${i === vi ? 'cv-hon' : 'cv-ho'}" cx="${xs[i].toFixed(1)}" cy="${Y(p).toFixed(1)}" r="${i === vi ? 5.5 : 3}"/>`; }).join('')}
      ${ends.map(e => `<text class="${e.f === firm ? 'cv-hb' : ''}" x="${W - right + 9}" y="${(e.y + 4).toFixed(1)}">${e.f ? esc(e.f) : 'All'}</text>`).join('')}
      <text text-anchor="end" x="${left - 5}" y="${low + 3}">0</text>${m.target ? `<text text-anchor="end" x="${left - 5}" y="${(Y(m.target) + 4).toFixed(1)}">${m.target}</text>` : ''}</svg>` +
      V.map((v, i) => { const a = i ? (xs[i - 1] + xs[i]) / 2 : 0, b = i < n - 1 ? (xs[i] + xs[i + 1]) / 2 : W - right + 6, z = firm ? H[i][ms].firmLate[firm] || 0 : H[i][ms].late, p = of(i, firm);
        return `<button type="button" data-v="${i}" aria-pressed="${i === vi}" style="left:${a.toFixed(1)}px;width:${(b - a).toFixed(1)}px" aria-label="${day(v.exported.slice(0, 10))}: ${p == null ? 'nothing' : p.toFixed(1) + ' %'} filled${z ? ', ' + fmt(z) + ' late' : ''}" title="${esc(v.file || '')}"><span style="left:${(xs[i] - a).toFixed(1)}px">${i === vi || (n - 1 - i) % gap === 0 && Math.abs(i - vi) >= gap ? sd(v.exported) : ''}${z && (i === vi || gap === 1) ? `<small>${mark('late', 'late')}${fmt(z)}</small>` : ''}</span></button>`; }).join(''); }
  // The Versions list: what changed since the version before.
  function versionsPanel() { const V = versions(), H = history_(); diffs = [];
    const spark = f => { const p = V.map((v, i) => share(H[i][ms].firm[f])), top = Math.max(1, ...p.filter(x => x != null)); let o = '', pen = false; p.forEach((x, i) => { if (x == null) { pen = false; return; } o += (pen ? 'L' : 'M') + (2 + i / Math.max(1, V.length - 1) * 60).toFixed(1) + ' ' + (20 - x / top * 17).toFixed(1); pen = true; });
      return `<svg class="cv-spark" viewBox="0 0 64 22" aria-hidden="true"><path d="${o}"/>${p[vi] == null ? '' : `<circle cx="${(2 + vi / Math.max(1, V.length - 1) * 60).toFixed(1)}" cy="${(20 - p[vi] / top * 17).toFixed(1)}" r="2.5"/>`}</svg>`; };
    if (!vi) return `<p class="cv-empty">This is the first version, so there is nothing to compare it with.</p><h3>Each firm so far</h3>` + (firms() || []).map(f => `<div class="cv-row cv-vs">${spark(f.code)}<span class="cv-t">${esc(titleOf('firm', f.code))}</span><span class="cv-v">${H[0][ms].firm[f.code] ? pct(...H[0][ms].firm[f.code]) + '&nbsp;%' : 'Not started'}</span></div>`).join('');
    const B = versionOf(base, vi - 1), setB = B.sets[B.milestones[ms].set], hadB = new Set(B.elements.map(e => e[0])), fresh = [...E.keys()].filter(i => !hadB.has(i)), left = B.elements.filter(e => !E.has(e[0])).length;
    const filled = new Map(), emptied = new Map(), perFirm = {}; let nf = 0, ne = 0;
    const add = (g, p, id) => { if (!g.has(p)) g.set(p, []); g.get(p).push(id); };
    for (const [id, e] of E) { const a = new Set((setB[id] || []).filter(x => x[1] === 1).map(P)), all = new Set(), c = (firmOf(e) || {}).code || '', t = perFirm[c] = perFirm[c] || [0, 0];
      for (const x of rowsOf(id)) { const p = P(x); if (all.has(p)) continue; all.add(p); if (x[1] === 1 && !a.has(p)) { add(filled, p, id); nf++; t[0]++; } else if (x[1] !== 1 && a.has(p)) { add(emptied, p, id); ne++; t[1]++; } } }
    const list = (g, word) => [...g].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([p, l]) => { const k = diffs.push({ name: (labelOf(p) || p) + ', ' + word, ids: new Set(l) }) - 1, fs = [...new Set(l.map(i => (firmOf(E.get(i)) || {}).code).filter(Boolean))].join(', '), on = pick && pick.diff && pick.name === diffs[k].name;
      return `<button type="button" class="cv-row cv-two" data-diff="${k}" aria-pressed="${!!on}"><span class="cv-t">${esc(labelOf(p)) || brk(p)}<small>${fs || '&nbsp;'}</small></span><span class="cv-v">${fmt(l.length)}</span></button>`; }).join('');
    return `<p class="cv-say"><b>${many(nf, 'value')} filled</b>${ne ? ` and ${fmt(ne)} emptied` : ''} since ${sd(V[vi - 1].exported)}</p><p class="cv-lead">${[fresh.length ? many(fresh.length, 'new element') : 'No new elements', left ? fmt(left) + ' removed' : ''].filter(Boolean).join(', ')}. Counted for ${esc(M().name)}.</p>` +
      (firms() ? '<h3>Each firm</h3>' + firms().map(f => { const a = share(H[vi - 1][ms].firm[f.code]), c = H[vi][ms].firm[f.code], b = share(c), t = perFirm[f.code] || [0, 0];
        return `<button type="button" class="cv-row cv-vs" data-pick="${esc(f.code)}" data-kind="firm">${spark(f.code)}<span class="cv-t">${esc(titleOf('firm', f.code))}<small>${fmt(t[0])} filled${t[1] ? ', ' + fmt(t[1]) + ' emptied' : ''}</small></span><span class="cv-v">${b == null ? 'Not started' : pct(...c) + '&nbsp;%'}<small>${b == null ? '' : a == null ? 'new' : Math.abs(b - a) < .05 ? 'no change' : signed(b - a)}</small></span></button>`; }).join('') : '') +
      (ne ? `<h3>${mark('cross', 'fail')} Emptied since then</h3><p class="cv-lead">These values were there before. Often an element was drawn again or a family was loaded again.</p>` + list(emptied, 'emptied') : '') + (nf ? '<h3>Filled since then</h3>' + list(filled, 'filled') : ''); }

  /* ---------- words */
  const val = (v, u) => v === true ? 'yes' : v === false ? 'no' : v == null ? 'not known' : typeof v === 'object' ? Object.values(v).join(' to ') : (typeof v === 'number' ? fmt(v) : v) + (u && !/alarms|storeys/.test(u) ? ' ' + u : '');
  const lower = t => String(t).replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
  const need = { min: 'needs at least', max: 'needs at most', equals: 'needs' };
  const line = c => c[1] === 'equals' && c[2] === true && c[3] === false ? `The code asks for this, and the model does not show it: ${lower(D.code.facts[c[0]])}` : `${D.code.facts[c[0]]}: ${val(c[3], c[4])}, ${need[c[1]] || 'needs'} ${val(c[2], c[4])}`;
  function why(x) {
    if (x.s === 'missing-info') return 'Missing: ' + x.m.map(f => D.code.facts[f].toLowerCase()).join('; ');
    if (x.s === 'not-automated') return 'A person has to look at this one.';
    const c = x.s === 'fail' ? x.c.filter(c => !c[5]) : x.c; return c.map(line).join('. ') || '';
  }
  const levelNote = () => host.levelsNote ? `<p class="cv-empty">${D.organized ? 'Organized levels, from the file you opened.' + (D.organized.missing ? ' ' + many(D.organized.missing, 'element') + ' kept the model\'s own level: the model has no level with the name given.' : '') : 'The model\'s own levels. To use organized levels, open the organized levels file.'}</p>` : '';
  function when(m) {                                                     // [words, late?]
    if (!m.date) return ['', false]; const d = dayNum(m.date) - today, ok = metAll(D.milestones.indexOf(m));
    return d > 0 ? ['in ' + span(d), false] : d === 0 ? ['due today', false] : ok ? ['target met', false] : [span(-d) + ' late', true];
  }

  // Late values that the milestone on screen asks for too: filling them moves its share.
  const lateNow = ids => { let n = 0; for (const id of ids) if (isLate(id)) for (const x of rowsOf(id)) if (x[1] !== 1 && isLate(id, P(x))) n++; return n; };

  /* ---------- pieces */
  // The hairline under a row is its progress bar; the tick is the target.
  const bar = (met, req, t, plain) => `<i class="cv-bar${!plain && req && t != null && 100 * met / req >= t ? ' cv-met' : ''}" style="--p:${req ? (100 * met / req).toFixed(2) : 0}${t != null ? ';--t:' + t : ''}"${t == null ? ' data-plain' : ''}></i>`;
  const stateWords = (met, req, t, l) => { if (l) return fmt(l) + ' late'; const s = short(met, req, t); return s ? fmt(s) + ' to fill' : ''; };
  const copyBtn = (ids, what) => { const l = [...ids].map(i => host.idOf(i)).filter(Boolean); if (!l.length) return ''; const k = 'c' + copies.size; copies.set(k, l);
    return `<p class="cv-copy"><button type="button" class="cv-btn" data-copy="${k}">Copy ${many(l.length, 'Revit ID')}</button><span>${esc(what)}. Paste into Select by ID in Revit.</span></p>`; };
  const more = n => n > limit ? `<button type="button" class="cv-more" data-more>Show ${fmt(Math.min(200, n - limit))} more of ${fmt(n)}</button>` : '';
  const sub = (e, withCat) => [withCat ? S(e[1]) : '', S(e[3]) ? S(e[2]) : '', (firmOf(e) || {}).code, idText(e[0])].filter(Boolean).map(esc).join(', ');
  // The milestones that late values were due at. A click goes there.
  const owed = () => [...lateAt(ms).due].map(([i, k]) => i === ms ? '' : `<button type="button" class="cv-owed" data-ms="${i}">${mark('late', 'late')}<span>${many(k, 'value')} due at ${dueWords(i)} ${k === 1 ? 'is' : 'are'} still missing</span></button>`).join('');
  const meter = (met, req, t, plain) => `<div class="cv-meter">${bar(met, req, t, plain)}<span class="cv-tick${t > 70 ? ' cv-r' : ''}" style="--t:${t}">target ${t}&nbsp;%</span></div>`;
  function projectHeadline() { const m = M(), t = m.target, L = lateAt(ms), bad = firmsShort(ms), s = short(m.met, m.required, t), n = Object.keys(D.sets[m.set]).length, F = firms();
    const lf = F ? F.filter(f => L.firm[f.code]) : [], under = bad.filter(x => !L.firm[x.f.code]);
    const firmsAre = (l, w) => `<b>${l === F.length ? 'Every firm is' : `${l} of ${F.length} firms ${l === 1 ? 'is' : 'are'}`}${w}</b>`;
    if (!L.n && !bad.length) return headline(m.met, m.required, t, n);
    const past = L.due.has(ms), all = `${F ? 'All firms together: ' : ''}${fmt(m.met)} of ${fmt(m.required)} values filled on ${many(n, 'element')}${F ? `, ${s ? fmt(s) + ' short' : 'over the target'}` : ''}.`;
    return `<p class="cv-say">${L.n ? mark('late', 'late') + (lf.length ? firmsAre(lf.length, ' late') + (under.length ? `, ${under.length} more under the ${t}&nbsp;% target` : '') : `<b>${many(L.n, 'value')} ${L.n === 1 ? 'is' : 'are'} late</b>`) : firmsAre(bad.length, '') + ` under the ${t}&nbsp;% target`}</p>` +
      (L.n && !past ? owed() + `<p class="cv-lead cv-gap">${esc(m.name)} is not met until they are filled.</p>` : '') + meter(m.met, m.required, t, true) + `<p class="cv-lead">${all}</p>` + (L.n && past ? owed() : ''); }
  function headline(met, req, t, n, lateN, lateNow) {                      // lateNow: the late values this milestone asks for too
    if (lateN) { const s = Math.max(0, short(met, req, t) - lateNow);
      return `<p class="cv-say">${mark('late', 'late')}<b>${many(lateN, 'value')} ${lateN === 1 ? 'is' : 'are'} late</b>${s ? `, then ${many(s, 'more value')} to reach the ${t}&nbsp;% target` : ''}</p>` + (req ? meter(met, req, t, true) : '') +
        `<p class="cv-lead">${req ? `${fmt(met)} of ${fmt(req)} values filled on ${many(n, 'element')}. ` : ''}The late ones come first: the target is not met until they are filled.</p>`; }
    if (!req) return '<p class="cv-say">Nothing is required here at this milestone.</p>';
    const s = short(met, req, t), gap = req - met;
    return `<p class="cv-say">${s ? `<b>${many(s, 'more value')}</b> to reach the ${t}&nbsp;% target` : `<b>The ${t}&nbsp;% target is met</b>${gap ? '' : '. Every value is filled'}`}</p>
    ${meter(met, req, t)}
    <p class="cv-lead">${fmt(met)} of ${fmt(req)} values filled on ${many(n, 'element')}.${!s && gap ? ' ' + fmt(gap) + ' still missing.' : ''}</p>`;
  }
  function groupRow(kind, g, t) { const tn = toneOf(g, t);
    return `<button type="button" class="cv-row" data-pick="${esc(g.k)}" data-kind="${kind}">${shareMark(tn)}<span class="cv-t">${esc(titleOf(kind, g.k))}<small>${fmt(g.met)} of ${fmt(g.req)} filled</small></span><span class="cv-v">${pct(g.met, g.req)}&nbsp;%<small>${stateWords(g.met, g.req, t, g.late)}</small></span>${bar(g.met, g.req, t, !!g.late)}</button>`; }
  function paramRow(g, attr, extra) { const cats = new Set(), fs = new Set(); for (const i of g.ids) { const e = E.get(i); cats.add(S(e[1])); const f = firmOf(e); if (f) fs.add(f.code); }
    const where = [cats.size > 2 ? cats.size + ' categories' : [...cats].join(', '), fs.size > 2 ? fs.size + ' firms' : [...fs].join(', ')].filter(Boolean).join(', ');
    return `<button type="button" class="cv-row" ${attr}>${g.late ? mark('late', 'late') : mark(g.met ? 'half' : 'ring', 'none')}<span class="cv-t">${esc(labelOf(g.k)) || brk(g.k)}<small>${labelOf(g.k) ? `<code>${brk(g.k)}</code>` : ''}${g.req ? `${fmt(g.met)} of ${fmt(g.req)} filled` : 'Not asked at this milestone'}${extra && where ? ', ' + esc(where) : ''}</small></span><span class="cv-v">${fmt(Math.max(g.req - g.met, g.late || 0))}${g.late ? `<small>${fmt(g.late)} late</small>` : ''}</span>${bar(g.met, g.req, null)}</button>`; }
  // Each missing value belongs to one parameter, so the largest gaps first is the shortest list that reaches the target.
  const shortFirst = (l, t) => l.map(g => (g.s = short(g.met, g.req, t), g)).sort((a, b) => (b.late || 0) - (a.late || 0) || b.s - a.s || (b.req - b.met) - (a.req - a.met));
  // What is late is always part of it.
  function shortest(list, s) { let sum = 0; const out = []; for (const g of list) { if (!g.late && (sum >= s || g.req === g.met)) break; out.push(g); sum += g.req - g.met; } return [out, sum]; }
  // Elements of one type are one line; it opens into the elements. A type with one element is that element.
  function byType(list, one, many_, tag) { const g = new Map(); for (const x of list) { const e = E.get(x[0]), k = tag + '|' + S(e[1]) + '|' + nameOf(x[0]); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
    const G = [...g].map(([k, l]) => ({ k, l })), cut = G.slice(0, limit);
    return cut.map(({ k, l }) => { if (l.length === 1) return one(l[0], true); const on = types.has(k);
      return `<button type="button" class="cv-row${tag === 'el' ? '' : ' cv-two'}" data-type="${esc(k)}" aria-expanded="${on}">${many_(l, l[0][0])}</button>` + (on ? `<div class="cv-in">${l.slice(0, 200).map(x => one(x, false)).join('')}${l.length > 200 ? `<p class="cv-empty">The first 200 of ${fmt(l.length)}.</p>` : ''}</div>` : ''); }).join('') + more(G.length); }
  const levelsOf = l => { const v = [...new Set(l.map(x => S(E.get(x[0])[4])))].filter(Boolean).sort((a, b) => floorIndex(a) - floorIndex(b)); return v.length > 2 ? v.length + ' levels' : v.join(', '); };
  const place = (i, alone, cat) => { const e = E.get(i); return alone ? sub(e, cat) : [S(e[4]), idText(i)].filter(Boolean).map(esc).join(', '); };
  function elementRows(ids) { const t = M().target, list = [...ids].map(i => { const [a, b] = tally(i); return [i, a, b, lateOn(i)]; }).filter(x => x[2] || x[3]).sort((a, b) => !!b[3] - !!a[3] || a[1] / a[2] - b[1] / b[2] || a[0] - b[0]);
    return byType(list, ([i, a, b, z], alone) => `<button type="button" class="cv-row" data-el="${i}">${shareMark(z ? 'late' : tone(a, b, t))}<span class="cv-t">${alone ? esc(nameOf(i)) : place(i, false)}${alone ? `<small>${place(i, true)}</small>` : ''}</span><span class="cv-v">${a} of ${b}${z ? `<small>${z} late</small>` : ''}</span>${bar(a, b, t, !!z)}</button>`,
      (l, i) => { let a = 0, b = 0, z = 0; for (const x of l) { a += x[1]; b += x[2]; z += x[3]; } return `${shareMark(z ? 'late' : tone(a, b, t))}<span class="cv-t">${esc(nameOf(i))}<small>${many(l.length, 'element')}, ${esc(levelsOf(l))}</small></span><span class="cv-v">${pct(a, b)}&nbsp;%${z ? `<small>${fmt(z)} late</small>` : ''}</span>${bar(a, b, t, !!z)}`; }, 'el'); }
  function valueRows(ids, param) { const list = [...ids].map(i => [i, rowsAnd(i).find(x => P(x) === param)]).filter(x => x[1]).sort((a, b) => a[1][1] % 2 - b[1][1] % 2 || a[0] - b[0]), missing = list.filter(x => x[1][1] !== 1), over = missing.filter(x => isLate(x[0], param)), miss = missing.filter(x => !isLate(x[0], param)), ok = list.filter(x => x[1][1] === 1);
    const v = x => x[1] === 1 ? esc(S(x[2])) : x[1] === 2 ? esc(say(x)) : '';
    const rows = (l, tag) => byType(l, ([i, x], alone) => `<button type="button" class="cv-row cv-two" data-el="${i}"><span class="cv-t">${alone ? esc(nameOf(i)) : place(i, false)}${alone ? `<small>${place(i, true, true)}</small>` : ''}</span><span class="cv-v cv-w${x[1] === 1 ? ' cv-quiet' : ''}">${v(x)}</span></button>`,
      (l, i) => { const w = [...new Set(l.map(x => v(x[1])))]; return `<span class="cv-t">${esc(nameOf(i))}<small>${esc(S(E.get(i)[1]))}, ${many(l.length, 'element')}, ${esc(levelsOf(l))}</small></span><span class="cv-v cv-w cv-quiet">${w.length === 1 ? w[0] : w.includes('') ? w.filter(Boolean).join(', ') + ' on some' : w.length + ' values'}</span>`; }, tag);
    return (over.length ? `<h3>${mark('late', 'late')} Late on ${many(over.length, 'element')}</h3>` + rows(over, 'late') : '') + (miss.length ? `<h3>${mark('ring', 'far')} Missing on ${many(miss.length, 'element')}</h3>` + rows(miss, 'miss') : '') + (ok.length ? `<h3>${mark('full', 'met')} Filled on ${many(ok.length, 'element')}</h3>` + rows(ok, 'ok') : ''); }

  /* ---------- tabs */
  function tabs() { const m = M(), n = tallyCode(), off = D.code.skipped, all = Object.values(n).reduce((a, b) => a + b, 0), s = short(m.met, m.required, m.target);
    U.tabs.innerHTML = `<button type="button" role="tab" data-mode="bep" aria-selected="${mode === 'bep'}"><span class="cv-lab">BIM Execution Plan</span><strong>${m.required ? pct(m.met, m.required) + '&nbsp;%' : 'None'}</strong><small>${m.required ? 'of ' + fmt(m.required) + ' values asked for at ' + esc(m.name) + (lateAt(ms).n ? `<b class="cv-late cv-block">${mark('late', 'late')}${many(lateAt(ms).n, 'value')} late</b>` : '') : 'Nothing is required at this milestone'}</small>${m.required ? bar(m.met, m.required, m.target, !metAll(ms)) : ''}</button>
    <button type="button" role="tab" data-mode="code" aria-selected="${mode === 'code'}"><span class="cv-lab">Building code</span>${off ? '<strong>Not run</strong><small>Model over the size limit</small>' : `<strong>${n.fail ? mark('cross', 'fail') + fmt(n.fail) + ' failed' : n['missing-info'] ? fmt(n['missing-info']) + ' undecided' : 'None failed'}</strong><small>${n.fail || !n['missing-info'] ? `${fmt(n['missing-info'] || 0)} of ${fmt(all)} checks need information first` : `of ${fmt(all)} checks, for lack of information. None failed so far`}</small><i class="cv-stack" aria-hidden="true">${RANK.map(k => n[k] ? `<i class="cv-b-${STATUS[k][0]}" style="flex:${n[k]}"></i>` : '').join('')}</i>`}</button>`; }

  /* ---------- BIM Execution Plan panel */
  function overview() { const m = M(), t = m.target, s = short(m.met, m.required, t), P_ = agg('param'), [list, sum] = shortest(P_, s || Infinity);
    if (!m.required) return '';
    const groupBlock = (kind, title, cap) => { const l = shortFirst(agg(kind), t);
      return `<h3>${title}</h3>` + l.slice(0, cap).map(g => groupRow(kind, g, t)).join('') + (l.length > cap ? `<button type="button" class="cv-more" data-by="${kind}">Show all ${l.length} in the ${KIND[kind]} list</button>` : ''); };
    let h = firms() ? groupBlock('firm', 'Who has values to fill', 12) : '';
    const lines = l => l.slice(0, 8).map(g => paramRow(g, `data-pick="${esc(g.k)}" data-kind="param"`, true)).join('') + (l.length > 8 ? `<button type="button" class="cv-more" data-by="param">Show all ${l.length} in the Parameter list</button>` : '');
    const Z = lateAt(ms), over = P_.filter(g => g.late);
    if (Z.n) { const now = lateNow(E.keys()), rest = Math.max(0, s - now);
      h += `<h3>${Z.due.has(ms) ? 'Late' : 'Late, so first'}</h3><p class="cv-lead">${many(Z.n, 'value')} in ${many(over.length, 'parameter')}.${Z.due.has(ms) ? '' : rest ? ` After them, ${many(rest, 'more value')} to reach the ${t}&nbsp;% target.` : ` Filling them also reaches the ${t}&nbsp;% target.`}</p>` + lines(over); }
    else if (s) h += t === 100 ? '<h3>Everything still to fill, largest first</h3>' + lines(list) : `<h3>Shortest way to the target</h3><p class="cv-lead">${list.length === 1 ? 'Filling this one parameter' : 'Filling these ' + list.length + ' parameters'} on every element that asks for ${list.length === 1 ? 'it' : 'them'} adds ${many(sum, 'value')}. ${fmt(s)} ${s === 1 ? 'is' : 'are'} needed.</p>` + lines(list);
    else if (m.met < m.required) h += `<h3>Largest gaps, in values missing</h3>` + P_.filter(g => g.met < g.req).slice(0, 5).map(g => paramRow(g, `data-pick="${esc(g.k)}" data-kind="param"`, true)).join('');
    return h + groupBlock('category', 'Where the gaps are', 5);
  }
  function matrix() { const cats = [...new Set(D.elements.map(e => S(e[1])))].map(c => ({ c, cells: D.milestones.map(() => [0, 0, 0]) }));
    const at = new Map(cats.map(o => [o.c, o])); D.milestones.forEach((m, i) => { const set = D.sets[m.set]; for (const [id, e] of E) { const r = set[id]; if (!r) continue; const o = at.get(S(e[1])).cells[i]; o[2] += lateOn(id, i); for (const x of r) { o[1]++; if (x[1] === 1) o[0]++; } } });
    cats.sort((a, b) => b.cells[ms][1] - a.cells[ms][1] || (a.c < b.c ? -1 : 1));
    return `<p class="cv-lead">One row per category, one column per milestone: the share filled today and the LOD asked for. The tick is the target.</p><div class="cv-matrix" style="--n:${D.milestones.length}"><span class="cv-h"></span>${D.milestones.map((m, i) => `<button type="button" class="cv-h" data-ms="${i}" aria-pressed="${i === ms}">${esc(m.name.replace(/ design| information/, '').replace('Preliminary', 'Prelim.'))}</button>`).join('')}
    ${cats.map(({ c, cells }) => `<span class="cv-n">${esc(c)}</span>` + cells.map(([a, b, z], i) => { const m = D.milestones[i], ok = b && !z && tone(a, b, m.target) === 'met', hot = z && (i === ms || dayNum(m.date || '9999-01-01') < today);
      return b ? `<button type="button" class="cv-cell${i === ms ? ' cv-on' : ''}" data-ms="${i}" data-pick="${esc(c)}" data-kind="category" aria-label="${esc(c)}, ${esc(m.name)}, LOD ${lodOf(m, c)}, ${pct(a, b)} % filled, ${z ? z + ' late' : ok ? 'target met' : 'under the ' + m.target + ' % target'}"><b>${hot ? mark('late', 'late') : ok ? mark('full', 'met') : ''}<span>${Math.floor(100 * a / b)}&nbsp;%</span></b><small>LOD ${lodOf(m, c)}</small>${bar(a, b, m.target, !!z)}</button>` : `<span class="cv-cell cv-void${i === ms ? ' cv-on' : ''}" aria-label="${esc(c)}, ${esc(m.name)}: nothing required">none</span>`; }).join('')).join('')}</div>`; }
  // Levels as the building stacks them, firms across: who is behind on which floor.
  function section() { const m = M(), t = m.target, F = firms(), L = agg('level').sort((a, b) => floorIndex(b.k) - floorIndex(a.k)), sum = new Map();
    for (const [id, e] of E) { const f = firmOf(e); if (!f) continue; const k = S(e[4]) + '|' + f.code; let c = sum.get(k); if (!c) sum.set(k, c = [0, 0, 0]); c[2] += lateOn(id); for (const x of rowsOf(id)) { c[1]++; if (x[1] === 1) c[0]++; } }
    const cell = (a, b, z, l, f) => { const s = short(a, b, t), who = f ? f.code : 'All firms'; return b ? `<button type="button" class="cv-sc${s || z ? '' : ' cv-ok'}" data-pick="${esc(l)}" data-kind="level"${f ? ` data-firm="${esc(f.code)}"` : ''} aria-label="${esc(who)}, ${esc(l || 'No level')}: ${pct(a, b)} % filled${z ? ', ' + z + ' late' : s ? ', ' + s + ' to fill' : ', target met'}">${shareMark(z ? 'late' : tone(a, b, t))}<b>${pct(a, b)}</b>${bar(a, b, t, !!z)}</button>` : '<span class="cv-sc cv-none"></span>'; };
    return `<p class="cv-lead">Per cent filled, firm by level. The tick is the target, a triangle means late values.</p><div class="cv-section" style="--n:${F.length + 1}"><span class="cv-h"></span>${F.map(f => `<span class="cv-h">${esc(f.code)}</span>`).join('')}<span class="cv-h">All</span>` +
      L.map(g => `<span class="cv-n">${esc(g.k || 'No level')}</span>` + F.map(f => cell(...(sum.get(g.k + '|' + f.code) || [0, 0, 0]), g.k, f)).join('') + cell(g.met, g.req, g.late, g.k)).join('') + '</div>'; }
  function rules() { const m = M(), r = m.rules || [], n = r.filter(x => x.pass).length, u = r.filter(x => x.pass === null).length;
    return `<p class="cv-lead">${n} of ${many(r.length, 'model rule')} pass${u ? ', ' + u + ' not measured' : ''}.</p>` + r.map((r, i) => { const k = r.pass === null ? ['dash', 'none', 'Not measured'] : r.pass ? ['check', 'pass', 'Pass'] : ['cross', 'fail', 'Fail'], b = r.ids && r.ids.length && !r.pass;
      return `<${b ? 'button type="button" data-rule="' + i + '" aria-pressed="' + !!(pick && pick.rule === i) + '"' : 'div'} class="cv-row">${mark(k[0], k[1])}<span class="cv-t">${esc(r.label)}<small>${r.pass === null ? esc(r.why) : fmt(r.value) + (r.unit ? ' ' + r.unit : '') + ', ' + esc(r.limit)}</small></span><span class="cv-v cv-w">${k[2]}</span></${b ? 'button' : 'div'}>` + (b && pick && pick.rule === i ? copyBtn(r.ids, 'The elements that break this rule') : ''); }).join(''); }
  // The rooms the plan requires against the rooms in the model (engine/room_check.js), missing rooms first.
  function roomsPanel() { const R = M().rooms, kind = c => c.name.toLowerCase(), firm = i => { const f = firms(); return f && i != null && f[i] ? f[i].code : ''; };
    if (R.state === 'not-read') return '<p class="cv-empty">This model file was read without its rooms, so the list of required rooms was not checked.</p>';
    if (R.state === 'no-rooms') return `<p class="cv-empty">The plan requires ${many(R.required, 'room')}, but this file has no rooms. Open the model that holds them.</p>`;
    const C = R.contents, all = R.lines.flatMap(l => l.rooms.map(r => ({ l, r }))), line = l => [l.number, l.level].filter(Boolean).join(', ');
    const row = ({ r }, note, value) => { const t = `<span class="cv-t">${esc([r.number, r.name].filter(Boolean).join(' '))}<small>${esc([r.level, note].filter(Boolean).join(', '))}</small></span><span class="cv-v cv-w">${value}</span>`; return nameOf(r.id) ? `<button type="button" class="cv-row cv-two" data-el="${r.id}">${t}</button>` : `<div class="cv-row cv-two">${t}</div>`; };
    const by = f => f ? ` <small>${esc(f)}</small>` : '', part = (title, f, rows) => rows.length ? `<h3>${title}${by(f)}</h3>` + rows.join('') : '';
    let h = `<p class="cv-say"><b>${fmt(R.found)} of ${many(R.required, 'required room')} found</b></p><p class="cv-lead">${R.missing || R.small || R.short ? [R.missing && many(R.missing, 'room') + ' missing', R.small && fmt(R.small) + ' too small', R.short && fmt(R.short) + ' without everything asked for'].filter(Boolean).join(', ') + '.' : 'Every room has what the plan asks for at this milestone.'}</p>`;
    h += part('Missing from the model', firm(R.firm), R.lines.filter(l => l.missing).map(l => `<div class="cv-row">${mark('ring', 'far')}<span class="cv-t">${esc(l.name)}${line(l) ? `<small>${esc(line(l))}</small>` : ''}</span><span class="cv-v">${l.count > 1 ? `${fmt(l.missing)} of ${fmt(l.count)}` : 'Missing'}</span></div>`));
    h += part('Too small', firm(R.firm), all.filter(x => x.r.small).map(x => row(x, `at least ${fmt(x.l.areaMin)} m²`, `${fmt(x.r.area)} m²`)));
    for (const [id, c] of Object.entries(C)) h += part('Short of ' + kind(c), firm(c.firm), all.filter(x => (x.r.short || []).some(s => s.type === id)).map(x => { const s = x.r.short.find(s => s.type === id); return row(x, '', `${fmt(s.has)} of ${fmt(s.min)}`); }));
    const notes = [];
    for (const c of Object.values(C)) { if (c.state === 'silent') notes.push(`The model does not say which rooms its ${kind(c)} are in, so they were not checked.`);
      else if (c.state === 'none') notes.push(`This file has no ${kind(c)}. If another firm models them, open the file that holds them.`);
      else if (c.inRoom < c.total) notes.push(`${fmt(c.total - c.inRoom)} of ${fmt(c.total)} ${kind(c)} are in no room, so they count for none.`); }
    if (!R.areas) notes.push('The model gives no room areas, so minimum areas were not checked.');
    else if (all.some(x => x.r.noArea)) notes.push(`${many(all.filter(x => x.r.noArea).length, 'room')} found without an area. In Revit, a room has none until walls enclose it.`);
    if (R.unknownLevels.length) notes.push(`The model has no level named ${R.unknownLevels.join(', ')}. Use the same level names in the plan and the model.`);
    if (R.extra.length) notes.push(`${many(R.extra.length, 'room')} in the model ${R.extra.length === 1 ? 'is' : 'are'} not on the list.`);
    return h + (notes.length ? '<h3>About this check</h3>' + notes.map(n => `<p class="cv-empty">${esc(n)}</p>`).join('') : ''); }
  function notCounted(m) { const l = (D.notChecked || []).filter(x => x.n[m.id]);
    return l.length ? `<h3>Asked for, not counted</h3><p class="cv-lead">No single Revit parameter holds these, so the check leaves them out.</p>` + l.map(x => `<div class="cv-row">${mark('dash', 'none')}<span class="cv-t">${esc(x.label)}<small>${esc(x.revit ? 'In Revit: ' + x.revit : 'No Revit parameter holds it')}</small></span><span class="cv-v cv-w">${many(x.n[m.id], 'element')}</span></div>`).join('') : ''; }
  // Where you are, from the whole to the part; every step but the last goes back to it.
  function trail() { const l = [mode === 'bep' ? M().name : 'Building code'];
    if (pick && !pick.ids) { l.push(pick.kind === 'firm' ? pick.key || 'No firm' : pickTitle(pick)); if (pick.param) l.push(labelOf(pick.param) || pick.param); } else if (pick && pick.name) l.push(pick.name);
    if (el != null) l.push('Element');
    return `<nav class="cv-trail" aria-label="Where you are">${l.map((t, i) => i === l.length - 1 ? `<span aria-current="page">${esc(t)}</span>` : `<button type="button" ${i === l.length - 2 ? 'data-back' : i ? 'data-up' : 'data-clear'}>${esc(t)}</button><i aria-hidden="true">/</i>`).join('')}</nav>`; }
  function groupPage() { const m = M(), t = m.target, g = agg(pick.kind, pick.firm ? [...E.keys()].filter(i => (firmOf(E.get(i)) || {}).code === pick.firm) : null).find(g => g.k === pick.key);
    let h = trail();
    if (pick.param) { const ids = g ? [...g.ids].filter(i => rowsAnd(i).some(x => P(x) === pick.param)) : [], pg = agg('param', ids).find(x => x.k === pick.param);
      h += `<h2>${labelOf(pick.param) ? esc(labelOf(pick.param)) + `<code>${brk(pick.param)}</code>` : brk(pick.param)}</h2><p class="cv-kick">in ${esc(pickTitle(pick))}</p>`;
      if (!pg) return h + '<p class="cv-empty">Nothing is required here at this milestone.</p>';
      return h + `<p class="cv-lead">${fmt(pg.met)} of ${fmt(pg.req)} filled${pg.late ? `, <b>${fmt(pg.late)} late</b>` : ''}.</p>` + copyBtn(pg.miss, `The ${many(pg.miss.size, 'element')} with this value missing`) + valueRows(ids, pick.param); }
    h += `<h2>${pick.kind === 'param' ? (labelOf(pick.key) ? esc(labelOf(pick.key)) + `<code>${brk(pick.key)}</code>` : brk(pick.key)) : esc(pickTitle(pick))}</h2>`;
    if (!g) return h + '<p class="cv-empty">Nothing is required here at this milestone.</p>';
    if (pick.kind === 'param') { const cats = agg('category', g.ids, id => rowsOf(id).filter(x => P(x) === pick.key));
      return h + `<p class="cv-lead">${fmt(g.met)} of ${fmt(g.req)} filled.</p>` + (cats.length > 1 ? cats.map(c => `<div class="cv-row cv-two cv-slim"><span class="cv-t">${esc(c.k)}</span><span class="cv-v">${fmt(c.met)} of ${fmt(c.req)}</span>${bar(c.met, c.req, null)}</div>`).join('') : '') + copyBtn(g.miss, `The ${many(g.miss.size, 'element')} with this value missing`) + valueRows(g.ids, pick.key); }
    const ps = agg('param', g.ids).filter(x => x.met < x.req || x.late), s = short(g.met, g.req, t), cut = s ? shortest(ps, s)[0].length : 0;
    h += headline(g.met, g.req, t, g.ids.size, g.late, lateNow(g.ids)) + (g.late ? (l => copyBtn(l, `The ${many(l.length, 'element')} with a late value`))([...g.ids].filter(i => isLate(i))) : '') + copyBtn(g.miss, `The ${many(g.miss.size, 'element')} with a value missing`) + `<h3>Values missing, by parameter</h3>` +
      (ps.map((x, i) => paramRow(x, `data-sub="${esc(x.k)}"`, false) + (cut && i === cut - 1 && cut < ps.length ? `<p class="cv-cut">The ${cut === 1 ? 'parameter' : cut + ' parameters'} above ${cut === 1 ? 'reaches' : 'reach'} the ${t}&nbsp;% target here</p>` : '')).join('') || '<p class="cv-empty">Everything is filled.</p>');
    return h + `<h3>Elements</h3>` + elementRows(g.ids); }
  function bepPanel() { const m = M(), w = when(m);
    if (pick && !pick.ids) return groupPage();
    let h = `<h2>${esc(m.name)}</h2><p class="cv-kick">${[m.date ? 'Due ' + day(m.date) + (w[0] ? ', ' + (w[1] ? '<b class="cv-late">' + mark('late', 'late') + w[0] + '</b>' : w[0]) : '') : '', lodOf(m) ? 'LOD ' + lodOf(m) : ''].filter(Boolean).join('. ')}</p>` +
      (m.required ? projectHeadline() : '<p class="cv-lead">Nothing is required of this model at this milestone.</p>');
    h += `<div class="cv-seg" role="group" aria-label="List by">${BY.filter(([k]) => k === 'versions' ? versions() : k !== 'rooms' || m.rooms).map(([k, t]) => `<button type="button" data-by="${k}" aria-pressed="${by === k}">${t}</button>`).join('')}</div>`;
    if (by === 'next') return h + overview();
    if (by === 'time') return h + matrix();
    if (by === 'rules') return h + rules();
    if (by === 'rooms' && m.rooms) return h + (isOld() ? '<p class="cv-empty">The rooms are checked in the latest version only.</p>' : roomsPanel());
    if (by === 'versions') return h + versionsPanel();
    let l = agg(by), cut = 0; const s = short(m.met, m.required, m.target);
    if (by === 'category') l = shortFirst(l, m.target);
    if (by === 'level' && firms()) return h + levelNote() + section();
    if (by === 'level') l = l.slice().sort((a, b) => floorIndex(b.k) - floorIndex(a.k));
    if (by === 'param') { l = l.filter(g => g.late || g.met < g.req).concat(l.filter(g => !g.late && g.met === g.req)); cut = s ? shortest(l, s)[0].length : 0; }
    return h + (by === 'level' ? levelNote() : '') + l.map((g, i) => by === 'param' ? paramRow(g, `data-pick="${esc(g.k)}" data-kind="param"`, true) + (cut && i === cut - 1 && cut < l.length ? `<p class="cv-cut">The ${cut === 1 ? 'parameter' : cut + ' parameters'} above ${cut === 1 ? 'reaches' : 'reach'} the ${m.target}&nbsp;% target</p>` : '') : groupRow(by, g, m.target)).join('') + (by === 'param' ? notCounted(m) : ''); }

  /* ---------- building code panel */
  function codePanel() { const title = `<h2>National Building Code of Canada 2020, Part 9</h2>`;
    if (D.code.skipped) return title + `<p class="cv-empty">${esc(D.code.skipped)}</p>`;
    const n = tallyCode(), c = STATUS[status];
    if (D.codeCount) return title + `<p class="cv-kick">In the version of ${day(D.exported.slice(0, 10))}</p>` + (Object.keys(n).length ? RANK.filter(k => n[k]).map(k => `<div class="cv-row">${mark(STATUS[k][2], STATUS[k][0])}<span class="cv-t">${STATUS[k][1]}</span><span class="cv-v">${fmt(n[k])}</span></div>`).join('') : '<p class="cv-empty">The code check was not run on this version.</p>') + `<p class="cv-empty">Only the counts are kept for an earlier version. The latest one lists every check.</p><p><button type="button" class="cv-btn" data-latest>Go to the latest version</button></p>`;
    let h = title + `<p class="cv-kick">Houses and small buildings. ${esc(D.code.place || 'No local changes applied')}.</p>
    <div class="cv-seg cv-status" role="group" aria-label="Result">${Object.entries(STATUS).filter(([s]) => n[s]).map(([s, [k, t, sh]]) => `<button type="button" data-status="${s}" aria-pressed="${status === s}"><b>${mark(sh, k)}${n[s]}</b>${t}</button>`).join('')}</div>`;
    const g = new Map(); for (const x of D.code.results) if (x.s === status) { if (!g.has(x.r)) g.set(x.r, []); g.get(x.r).push(x); }
    if (status === 'missing-info') { const F = facts(), fill = F.filter(f => !f.hand), hand = F.filter(f => f.hand), free = D.code.results.filter(x => x.s === status && !todoOf(x).some(a => a.hand)).length, wait = n[status] || 0;
      const row = f => { const on = factOpen === f.k; return `<button type="button" class="cv-row cv-two" data-fact="${f.k}" aria-expanded="${on}"><span class="cv-t">${esc(f.t)}<small>${[f.p && brk(f.p), f.ids.size ? many(f.ids.size, 'element') : 'Whole building'].filter(Boolean).join(', ')}</small></span><span class="cv-v">${fmt(f.n.size)}</span></button>` + (on ? fix(f.l, f.k) + copyBtn(f.ids, 'The elements that need this') : ''); };
      h += (fill.length ? `<p class="cv-say"><b>${many(fill.length, 'thing')} to fill in the model</b>${free ? ` and ${many(free, 'check')} can be decided` : ''}</p>` : '<p class="cv-say">Nothing more to fill in the model</p>') +
        `<p class="cv-lead">The number is the checks that wait on it. One check can wait on several.${wait > free ? ` The other ${many(wait - free, 'check')} also ${wait - free === 1 ? 'needs' : 'need'} something looked at by hand.` : ''}</p>` + fill.map(row).join('') +
        (hand.length ? `<h3>To check by hand</h3><p class="cv-lead">The check cannot read these from the model yet.</p>` + hand.map(row).join('') : '') + '<h3>By rule</h3>'; }
    for (const [r, list] of [...g].sort((a, b) => b[1].length - a[1].length)) { const R = D.code.rules[r], on = open === r;
      h += `<button type="button" class="cv-row cv-two" data-open="${r}" aria-expanded="${on}"><span class="cv-t">${esc(R.title)}<small>${esc(R.article)}</small></span><span class="cv-v">${list.length}</span></button>`;
      if (on) h += `<div class="cv-rule"><p>${esc(R.plain)}</p>${list.slice(0, limit).map(x => { const p = D.code.parts[x.e], it = !!pick && pick.part === x.e;
        return `<button type="button" class="cv-part" data-part="${esc(x.e)}" aria-pressed="${it}">${esc(p.kind === 'home' ? 'Whole building' : p.kind === 'storey' ? (/^level\b/i.test(p.label) ? '' : 'Level ') + p.label : [p.label, idText(+x.e.slice(4))].filter(Boolean).join(', '))}<small>${esc(why(x))}</small></button>${x.s === 'fail' || it || list.length === 1 ? fix([x]) : ''}`; }).join('')}${more(list.length)}</div>`; }
    h += levelNote();
    if (status === 'missing-info' && D.code.warnings && D.code.warnings.length) { const W = new Map();       // the same sentence about nine rooms is one line
      for (const w of D.code.warnings) { const [, a, b] = w.match(/^([^:]{1,60}): (.+)$/) || [0, '', w]; if (!W.has(b)) W.set(b, []); if (a) W.get(b).push(a); }
      h += '<h3>To fix in the Revit model first</h3>' + [...W].map(([t, l]) => `<p class="cv-empty">${esc(l.length > 1 ? t.charAt(0).toUpperCase() + t.slice(1) + ' ' + l.length + ' times: ' + [...new Set(l)].join(', ') + '.' : l.length ? l[0] + ': ' + t : t)}</p>`).join(''); }
    return h; }

  /* ---------- one element */
  function elementPanel() { const e = E.get(el), r = e ? rowsAnd(el) : [], c = (D.codeCount ? [] : byId.get(el) || []).slice().sort((a, b) => RANK.indexOf(a.s) - RANK.indexOf(b.s)), [a, b] = tally(el), f = firmOf(e), id = host.idOf(el);
    const facts_ = e ? [['Category', S(e[1])], ['Type', S(e[3]) ? S(e[2]) : ''], ['Level', S(e[4])], ['Firm', f ? f.code + (f.name ? ', ' + f.name : '') : '']] : [['Category', D.cats && D.cats[el] || '']];
    let h = trail() + `<h2>${esc(nameOf(el) || 'Element')}</h2>
    <dl class="cv-facts">${facts_.filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}${id ? `<div><dt>Revit ID</dt><dd>${esc(id)}</dd></div>` : ''}</dl>` + (id ? copyBtn([el], 'This element') : '');
    const Z0 = mode === 'bep' && lateOn(el), over = e && lateAt(ms).of.get(el) || new Map(); if (Z0) h += `<p class="cv-say">${mark('late', 'late')}<b>${many(Z0, 'value')} ${Z0 === 1 ? 'is' : 'are'} late</b></p>`;
    const B = `<h3>BIM Execution Plan${b ? `: ${a} of ${b} values filled` : ''}</h3>` + (r.length ? r.slice().sort((x, y) => x[1] % 2 - y[1] % 2 || over.has(P(y)) - over.has(P(x))).map(x => `<div class="cv-row">${over.has(P(x)) ? mark('late', 'late') : mark(x[1] === 1 ? 'full' : x[1] === 2 ? 'cross' : 'ring', x[1] === 1 ? 'met' : 'far')}<span class="cv-t cv-code">${brk(P(x))}${over.has(P(x)) ? `<small>Was due at ${dueWords(over.get(P(x)).at)}</small>` : ''}</span><span class="cv-v cv-w${x[1] === 1 ? ' cv-quiet' : ''}">${esc(say(x))}</span></div>`).join('') : '<p class="cv-empty">The plan asks nothing of this element.</p>');
    const Z = `<h3>Over time</h3>` + D.milestones.map((m, i) => { const q = D.sets[m.set][el] || [], n = q.filter(x => x[1] === 1).length;
      return q.length ? `<button type="button" class="cv-row" data-elms="${i}" aria-pressed="${i === ms}">${lateOn(el, i) && (i === ms || dayNum(m.date || '9999-01-01') < today) ? mark('late', 'late') : m.date && dayNum(m.date) > today && i !== ms ? mark(n === q.length ? 'full' : 'ring', n === q.length ? 'met' : 'none') : shareMark(tone(n, q.length, m.target))}<span class="cv-t">${esc(m.name)}<small>${[m.date ? day(m.date) : '', e && lodOf(m, S(e[1])) ? 'LOD ' + lodOf(m, S(e[1])) : ''].filter(Boolean).join(', ')}</small></span><span class="cv-v">${n} of ${q.length}<small>${q.length > n ? q.length - n + ' missing' : ''}</small></span>${bar(n, q.length, null)}</button>` : ''; }).join('');
    const K = `<h3>Building code${c.length ? ': ' + many(c.length, 'check') : ''}</h3>` + (c.map(x => `<div class="cv-part">${mark(STATUS[x.s][2], STATUS[x.s][0])}${esc(D.code.rules[x.r].title)}: ${STATUS[x.s][1].toLowerCase()}<small>${esc(why(x))}</small></div>`).join('') || `<p class="cv-empty">${D.codeCount ? 'Shown for the latest version only.' : D.code.skipped ? 'The code check was not run on this model.' : 'No automated code rule applies to this element.'}</p>`) + fix(c);
    return h + (mode === 'code' ? K + (b ? Z : '') + B : (b ? Z : '') + B + K); }

  /* ---------- the milestones, as a timeline */
  function strip() { U.strip.classList.toggle('cv-dim', mode === 'code'); U.strip.classList.toggle('cv-score', !!firms());
    const n = D.milestones.length, dates = D.milestones.map(m => m.date ? dayNum(m.date) : null);
    let at = -1, frac = 0;                                               // today sits between milestone `at` and the next one
    for (let i = 0; i < n; i++) if (dates[i] != null && dates[i] <= today) at = i;
    const nx = dates.findIndex((d, i) => i > at && d != null); if (at >= 0 && nx > 0) frac = (nx - at) * (today - dates[at]) / (dates[nx] - dates[at]); else if (at >= 0) frac = .5;
    const pos = at < 0 ? 0 : (at + frac) / n * 100, nowText = (isOld() ? 'This version, ' : 'Today, ') + new Date(today * 864e5).toLocaleDateString('en-CA', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const hasDates = dates.some(d => d != null);
    U.strip.style.setProperty('--n', n);
    U.strip.innerHTML = (hasDates ? `<div class="cv-rail" aria-hidden="true"><i style="width:calc(${pos}% + ${at < 0 ? 6 : 21}px)"></i><span class="${pos > 80 ? 'cv-left' : ''}" style="left:calc(${pos}% + ${at < 0 ? 6 : 21}px)">${nowText}</span></div>` : '') +
      D.milestones.map((m, i) => { const w = when(m), past = dates[i] != null && dates[i] <= today, ok = metAll(i);
        return (hasDates && i === at + 1 ? `<p class="cv-today">${nowText}</p>` : '') + `<button type="button" data-ms="${i}" aria-pressed="${i === ms}" class="${past ? 'cv-past' : ''}"><i class="cv-node" aria-hidden="true"></i><span class="cv-name">${esc(m.name)}</span>${m.date ? `<span class="cv-when">${firms() ? day(m.date).replace(/, \d+$/, dayNum(m.date) - today > 300 ? '$&' : '') : day(m.date)}, ${w[1] ? `<b class="cv-late">${mark('late', 'late')}${w[0]}</b>` : `<b>${w[0]}</b>`}</span>` : ''}${lodOf(m) && !firms() ? `<span class="cv-lod">LOD ${lodOf(m)}</span>` : ''}${m.required ? `<span class="cv-num">${ok ? mark('full', 'met') : ''}<b>${pct(m.met, m.required)}&nbsp;%</b> target&nbsp;${m.target}&nbsp;%</span>${bar(m.met, m.required, m.target, !ok)}` : '<span class="cv-num">Nothing required</span>'}</button>`; }).join('') + (hasDates && at === n - 1 ? `<p class="cv-today">${nowText}</p>` : '');
    if (firms()) U.strip.insertAdjacentHTML('beforeend', `<span class="cv-gut cv-gh">% filled</span>` + firms().map((f, j) => `<span class="cv-gut" style="grid-row:${j + 3}" title="${esc(f.name || f.code)}">${esc(f.code)}</span>` + D.milestones.map((m, i) => { const [a, b] = scores()[i][f.code] || [0, 0], s = short(a, b, m.target), z = lateAt(i).firm[f.code] || 0, late = z && (i === ms || dates[i] != null && dates[i] < today);
      return b ? `<button type="button" class="cv-fc${i === ms ? ' cv-on' : ''}${late ? ' cv-hot' : ''}" style="grid-row:${j + 3};grid-column:${i + 2}" data-ms="${i}" data-pick="${esc(f.code)}" data-kind="firm" aria-pressed="${i === ms && !!pick && pick.kind === 'firm' && pick.key === f.code}" aria-label="${esc(f.code)}, ${esc(m.name)}: ${pct(a, b)} % filled${z ? ', ' + z + ' late' : s ? ', ' + s + ' to fill' : ', target met'}">${late ? mark('late', 'late') : mark(s || z ? 'half' : 'full', s || z ? dates[i] > today && i !== ms ? 'none' : tone(a, b, m.target) : 'met')}<b>${pct(a, b)}</b>${late ? `<small>${fmt(z)} late</small>` : ''}${bar(a, b, m.target, !!z)}</button>` : `<span class="cv-fc${i === ms ? ' cv-on' : ''}" style="grid-row:${j + 3};grid-column:${i + 2}"></span>`; }).join('')).join('')); }

  /* ---------- legend, scope, and what the 3D view and the plan must show */
  function paint() { const count = {}; let col;
    if (mode === 'bep') col = stateOf;
    else if (D.codeCount) col = () => 'none';
    else col = id => { if (pick && pick.part) return STATUS[status][0]; const l = (byId.get(id) || []).filter(x => x.s === status && (open == null || x.r === open)); return l.length ? STATUS[status][0] : 'none'; };
    const focus = el != null && !inPlace;
    const on = id => focus ? id === el : !inPick(id) ? false : mode === 'bep' ? true : pick ? true : col(id) !== 'none';
    const ids = new Set(mode === 'bep' ? E.keys() : D.codeCount ? [] : byId.keys()); if (pick && pick.ids) for (const i of pick.ids) ids.add(i); if (focus) ids.add(el);
    const colors = new Map(), shown = [];
    for (const id of ids) if (on(id)) { const c = col(id); count[c] = (count[c] || 0) + 1; shown.push(id); if (c !== 'none' || mode === 'bep') colors.set(id, c); }
    const whole = !focus && !pick && (mode === 'bep' || !shown.length);
    const key = [mode, focus ? el : '', pick && [pick.kind, pick.key, pick.firm, pick.param, pick.part, pick.rule, pick.name].join(':'), mode === 'code' ? status + ':' + open : ''].join('|'), frame = key !== frameKey, first = !frameKey; frameKey = key;
    legend(count);
    const L = { colors, shown, whole, el, focus, first, frame, gone: D.gone || null };
    try { host.look(L); } catch (x) { console.error(x); }
    plan.paint(L);
  }
  function legend(n) { const t = M().target, off = el != null && !inPlace || mode === 'code' && (D.code.skipped || D.codeCount) || mode === 'bep' && !M().required; let rows;
    if (U.scope) { const txt = el != null ? [nameOf(el) || 'Element', idText(el)].filter(Boolean).join(', ') : pick ? pick.name || (pick.param ? (labelOf(pick.param) || pick.param) + ' in ' : '') + pickTitle(pick) : '';
      U.scope.hidden = !pick && el == null; U.scope.classList.toggle('cv-only-el', el != null && inPlace && !pick); U.scope.innerHTML = `<span id="scopeText">${esc(txt)}</span><button type="button" id="clear" data-clear${el != null && inPlace ? '="el"' : ''}>${el != null && inPlace ? 'Clear the selection' : 'Show the whole building'}</button>`; }
    if (!U.legend) return; U.legend.hidden = !!off; if (off) return;
    const f = v => String(+(+v).toFixed(1));
    if (mode === 'bep') rows = (n.late ? [['late', oneParam() ? 'Missing and late' : 'Late: due at a past milestone']] : []).concat(oneParam() ? [['mid', 'Missing'], ['met', 'Filled']] : [['far', `Far: under ${f(.5 * t)} % filled`], ['mid', `Halfway: ${f(.5 * t)} % and up`], ['near', `Close: ${f(.75 * t)} % and up`], ['met', `At the ${t} % target or over`]]);
    else rows = [[STATUS[status][0], { fail: 'Elements in a failed check', 'missing-info': 'Elements that need information', pass: 'Elements in a passed check', 'not-automated': 'Elements to check by hand' }[status]]];
    if (D.gone && D.gone.size) { rows.push(['gone', 'Not modelled yet, so not shown']); n.gone = D.gone.size; }
    if (mode === 'bep' && n.none) rows.push(['none', oneParam() ? 'Not asked' : 'Nothing asked']);
    U.legend.innerHTML = `<p>${mode === 'bep' ? oneParam() ? 'One parameter' : 'Values filled, per element' : 'Building code'}</p>` + rows.map(([c, x]) => `<div class="${n[c] ? '' : 'cv-zero'}"><i class="cv-k cv-p-${c}"></i>${x}<b>${fmt(n[c] || 0)}</b></div>`).join(''); }

  let shownMs = -1;
  function draw() { if (!D) return; copies = new Map(); tabs(); strip(); hist();
    U.panel.innerHTML = el != null ? elementPanel() : mode === 'bep' ? bepPanel() : codePanel();
    paint();
    if (shownMs !== ms) { shownMs = ms; const b = U.strip.querySelector('[aria-pressed="true"]'); const g = U.strip.querySelector('.cv-gut')?.offsetWidth || 0; if (b && (b.offsetLeft - g < U.strip.scrollLeft || b.offsetLeft + b.offsetWidth > U.strip.scrollLeft + U.strip.clientWidth)) U.strip.scrollLeft = b.offsetLeft - 12 - g; }
    if (focusNext) { const f = document.querySelector(focusNext); if (f) f.focus({ preventScroll: true }); focusNext = ''; }
    if (host.changed) host.changed(api.state()); }

  /* ---------- clicks */
  const idOfEl = e => e.id ? '#' + e.id : '';
  function act(t, box) { const d = t.dataset, here = idOfEl(box); let top = true;
    if (d.copy != null) return void copy(t);
    if (d.play != null) return play();
    stop();
    if (d.v != null || d.step || d.latest != null) { toVersion(d.v != null ? +d.v : d.step ? vi + +d.step : versions().length - 1); hist(); const f = document.querySelector(d.step ? `${here} [data-step="${d.step}"]:not(:disabled), ${here} [data-play]` : d.v != null ? `${here} [data-v="${vi}"]` : `${idOfEl(U.tabs)} [aria-selected="true"]`); if (f) f.focus({ preventScroll: true }); return; }
    if (d.mode) { if (d.mode !== mode) { mode = d.mode; pick = null; } focusNext = `${here} [data-mode="${mode}"]`; }
    else if (d.ms != null) { ms = +d.ms; el = null; if (mode !== 'bep') { mode = 'bep'; pick = null; } if (d.kind) { pick = { kind: d.kind, key: d.pick }; limit = 20; focusNext = `${idOfEl(U.panel)} [data-back]`; } else { top = false; focusNext = `${here} [data-ms="${ms}"]`; } }
    else if (d.fact) { const f = facts().find(f => f.k === d.fact), same = factOpen === f.k; el = null; pick = (factOpen = same ? '' : f.k) === '' || !f.ids.size ? null : { part: 'fact:' + f.k, name: f.t, ids: f.ids }; top = false; focusNext = `${here} [data-fact="${d.fact}"]`; }
    else if (d.elms != null) { ms = +d.elms; top = false; focusNext = `${here} [data-elms="${ms}"]`; }
    else if (d.by) { by = d.by; pick = null; limit = 20; top = t.classList.contains('cv-more'); focusNext = `${here} [data-by="${by}"]`; }
    else if (d.sub != null) { pick = { kind: pick.kind, key: pick.key, firm: pick.firm, param: d.sub }; limit = 20; focusNext = `${here} [data-back]`; }
    else if (d.pick != null) { pick = { kind: d.kind || by, key: d.pick, firm: d.firm }; limit = 20; focusNext = `${here} [data-back]`; }
    else if (d.rule != null) { const r = M().rules[+d.rule]; pick = pick && pick.rule === +d.rule ? null : { ids: new Set(r.ids), rule: +d.rule, name: r.label }; top = false; focusNext = `${here} [data-rule="${d.rule}"]`; }
    else if (d.status) { status = d.status; open = null; pick = null; top = false; focusNext = `${here} [data-status="${status}"]`; }
    else if (d.open != null) { open = open === +d.open ? null : +d.open; pick = null; top = false; focusNext = `${here} [data-open="${d.open}"]`; }
    else if (d.part != null) { const p = D.code.parts[d.part]; pick = pick && pick.part === d.part || p.kind === 'home' ? null : { ids: new Set(partIds(d.part, open).filter(i => i >= 0)), part: d.part, name: p.label }; top = false; focusNext = `${here} [data-part="${d.part}"]`; }
    else if (d.diff != null) { const x = diffs[+d.diff], was = pick && pick.diff && pick.name === x.name; el = null; pick = was ? null : { ids: x.ids, name: x.name, diff: true }; top = false; focusNext = `${here} [data-diff="${d.diff}"]`; }
    else if (d.el != null) { inPlace = false; el = +d.el; focusNext = `${here} [data-back]`; }
    else if (d.back != null) { if (el != null) el = null; else if (pick && pick.param) pick = { kind: pick.kind, key: pick.key, firm: pick.firm }; else pick = null; top = false; focusNext = `${here} .cv-back, ${here} .cv-seg [aria-pressed="true"]`; }
    else if (d.up != null) { el = null; pick = { kind: pick.kind, key: pick.key, firm: pick.firm }; top = false; }
    else if (d.type != null) { types.has(d.type) ? types.delete(d.type) : types.add(d.type); top = false; focusNext = `${here} [data-type="${CSS.escape(d.type)}"]`; }
    else if (d.more != null) { limit += 200; top = false; }
    else if (d.clear != null) { el = null; if (d.clear !== 'el') pick = null; top = false; }
    else return;
    if (!d.fact && !(pick && pick.part === 'fact:' + factOpen)) factOpen = '';
    draw(); if (top) toTop(); }
  // On a phone the panel is part of the page, so the page scrolls to it.
  const toTop = () => { U.panel.scrollTop = 0; if (U.panel.scrollHeight <= U.panel.clientHeight + 1 && matchMedia('(max-width:900px)').matches && (el != null || pick)) U.panel.scrollIntoView({ block: 'start' }); };
  async function copy(t) { const l = copies.get(t.dataset.copy) || [], text = l.join(';'); let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (x) { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { ok = document.execCommand('copy'); } catch (y) {} a.remove(); t.focus(); }
    t.textContent = ok ? `Copied ${many(l.length, 'Revit ID')}` : 'Could not copy. Select the text: ' + text; t.setAttribute('aria-live', 'polite'); }
  for (const box of [U.tabs, U.panel, U.strip, U.scope, U.legend, U.hist]) if (box) box.addEventListener('click', ev => { const t = ev.target.closest('button'); if (t && D && box.contains(t)) act(t, box); });
  // Left and right move between the two tabs, as a tab list should.
  if (U.tabs) U.tabs.addEventListener('keydown', ev => { if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' || !D) return; const o = U.tabs.querySelector(`[data-mode="${mode === 'bep' ? 'code' : 'bep'}"]`); if (o) { ev.preventDefault(); act(o, U.tabs); } });

  if (U.hist) { U.hist.addEventListener('keydown', ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key], t = ev.target.closest('[data-v]'); if (!k || !t || !versions()) return; ev.preventDefault(); const f = U.hist.querySelector(`[data-v="${vi + k}"]`); if (f) act(f, U.hist); });
    if (typeof ResizeObserver !== 'undefined') { let w = 0; new ResizeObserver(() => { if (D && U.hist.clientWidth !== w) { w = U.hist.clientWidth; hist(); } }).observe(U.hist); } }

  const api = {
    setData(d, plans) { stop(); D = base = d || null; vi = d && d.versions ? d.versions.length - 1 : 0; series = null; inPlace = false; el = pick = open = null; factOpen = ''; frameKey = ''; limit = 20; by = 'next'; score = null; late = []; labels.clear(); types.clear();
      plan.set(D ? plans : plans || null, true);
      if (!D) { for (const k of ['tabs', 'panel', 'strip', 'legend', 'hist']) if (U[k]) U[k].innerHTML = ''; if (U.scope) U.scope.hidden = true; return; }
      E = new Map(D.elements.map(e => [e[0], e])); indexCode();
      const day0 = host.today || D.today || new Date().toLocaleDateString('en-CA'); today = now = dayNum(day0);
      if (D.code.results) status = ['fail', 'missing-info', 'not-automated'].find(k => D.code.results.some(x => x.s === k)) || 'pass';
      const nx = D.milestones.findIndex(m => m.date && dayNum(m.date) >= today); ms = nx < 0 ? D.milestones.some(m => m.date) ? D.milestones.length - 1 : 0 : nx;
      draw(); },
    setPlans(plans) { plan.set(plans); },
    select(id) { if (!D || id === el) return; stop(); el = id == null ? null : id; inPlace = el != null; draw(); U.panel.scrollTop = 0; },   // a click in 3D or on the plan: nothing else moves or changes colour
    clear() { if (!D) return; el = null; pick = null; draw(); },
    redraw() { if (D) draw(); },
    color(state) { const v = getComputedStyle(U.panel).getPropertyValue(state === 'met' ? '--st-rest' : '--st-' + state).trim(); if (/^#[0-9a-f]{6}$/i.test(v)) return v;
      const c = document.createElement('canvas').getContext('2d'); c.fillStyle = v || '#888'; const s = c.fillStyle; return /^#/.test(s) ? s : '#888888'; },
    state: () => ({ mode, ms, by, el, focus: el != null && !inPlace, version: versions() ? { i: vi, n: base.versions.length, exported: base.versions[vi].exported, file: base.versions[vi].file } : null, pick: pick && { kind: pick.kind, key: pick.key, param: pick.param, part: pick.part, rule: pick.rule } }),
  };
  return api;
}

/* ---------- the floor plan: one SVG per level, cut from the model. Same states and the same selection as 3D. */
function makePlan(box, onPick, nameOf) {
  if (!box) return { set() {}, paint() {} };
  const NS = 'http://www.w3.org/2000/svg';
  let P, fi = 0, tf = { x: 0, y: 0, s: 1 }, nodes = new Map(), keys = [], last = null, moved = false, anim = 0, labels = [], over = false;
  box.classList.add('cv-plan');
  box.innerHTML = `<div class="cv-pbar"><div class="cv-levels" role="group" aria-label="Level"></div></div>
  <div class="cv-pview"><svg class="cv-svg" tabindex="0" role="application" xmlns="${NS}"><defs>${STATES.map(k => `<pattern id="cv-h-${k}" width="7" height="7" patternUnits="userSpaceOnUse"><path class="cv-hl cv-st-${k}" d="M0 0V7"/></pattern>`).join('')}</defs><g class="cv-world"></g><g class="cv-labels"></g></svg><div class="cv-scale" aria-hidden="true"><i></i><span></span></div><p class="cv-pmsg"></p><div class="cv-tools"><button type="button" class="cv-over-btn" data-over aria-pressed="false" title="Ducts, pipes, beams, lights and alarms above the cut">Overhead</button><div class="cv-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="-1" aria-label="Zoom out" title="Zoom out">−</button><button type="button" data-zoom="1" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="0" title="Show the whole floor">Fit</button></div></div></div>
  <p class="cv-pnote" role="status"></p>`;
  const $ = s => box.querySelector(s), svg = $('.cv-svg'), world = $('.cv-world'), lab = $('.cv-labels'), view = $('.cv-pview'), levels = $('.cv-levels'), msg = $('.cv-pmsg'), note = $('.cv-pnote'), scale = $('.cv-scale');
  const size = () => [view.clientWidth || 1, view.clientHeight || 1];
  const say = t => { msg.textContent = t || ''; msg.hidden = !t; box.classList.toggle('cv-noplan', !!t); };
  say('Cutting the floor plans from the model.');

  const hatch = [...svg.querySelectorAll('pattern')];
  function apply() { world.setAttribute('transform', `matrix(${tf.s} 0 0 ${tf.s} ${tf.x} ${tf.y})`);
    for (const p of hatch) p.setAttribute('patternTransform', `scale(${1 / tf.s}) rotate(45)`);
    for (const l of labels) { const w = l.box[2] * tf.s, h = l.box[3] * tf.s, fits = w > l.w + 6 && h > 18, two = fits && h > 40; l.g.style.display = fits ? '' : 'none'; if (!fits) continue;
      l.g.setAttribute('transform', `translate(${(l.box[0] * tf.s + tf.x + 5).toFixed(1)} ${(l.box[1] * tf.s + tf.y + 14).toFixed(1)})`); l.b.style.display = two ? '' : 'none'; }
    const nice = [.5, 1, 2, 5, 10, 20, 50, 100, 200].find(m => m * tf.s >= 56) || 500; scale.firstChild.style.width = (nice * tf.s).toFixed(0) + 'px'; scale.lastChild.textContent = nice + ' m'; }
  function target(b, pad) { const [W, H] = size(), s = Math.min((W - 2 * pad) / Math.max(b[2], .01), (H - 2 * pad) / Math.max(b[3], .01)); return { s, x: (W - b[2] * s) / 2 - b[0] * s, y: (H - b[3] * s) / 2 - b[1] * s }; }
  function go(to, smooth) { cancelAnimationFrame(anim); const from = tf, calm = !smooth || matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (calm) { tf = to; return apply(); } const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 220), e = k * (2 - k); tf = { s: from.s + (to.s - from.s) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }; apply(); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); }
  const fit = smooth => { moved = false; const f = P.floors[fi]; go(target(f.box, 28), smooth); };
  function zoomAt(k, cx, cy) { const s = Math.max(2, Math.min(4000, tf.s * k)), r = s / tf.s; cancelAnimationFrame(anim); tf = { s, x: cx - (cx - tf.x) * r, y: cy - (cy - tf.y) * r }; moved = true; apply(); }

  function floor(i) { fi = i; const f = P.floors[i]; nodes = new Map(); labels = [];
    const order = { under: 0, cut: 1, above: 2, over: 3 }, shapes = f.shapes.slice().sort((a, b) => (a.dot ? 4 : order[a.kind]) - (b.dot ? 4 : order[b.kind]));
    const tip = s => `<title>${esc([nameOf(s.k) || s.name || P.names[s.k], s.c].filter(Boolean).join(', '))}</title>`;
    world.innerHTML = f.rooms.map(r => `<path class="cv-room" data-k="${r.k}" d="${r.d}">${tip(r)}</path>`).join('') +
      shapes.map(s => s.dot ? `<path class="cv-s cv-dot" data-k="${s.k}" d="M${(s.box[0] + s.box[2] / 2).toFixed(3)} ${(s.box[1] + s.box[3] / 2).toFixed(3)}l0.001 0">${tip(s)}</path>` : `<path class="cv-s cv-${s.kind}" data-k="${s.k}" d="${s.d}">${tip(s)}</path>`).join('');
    for (const p of world.children) { const k = +p.dataset.k; p._base = p.getAttribute('class'); if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push(p); }
    lab.innerHTML = f.rooms.map(r => `<g><text class="cv-rn">${esc(r.name)}</text><text class="cv-rm" y="15">${r.m2 >= 0.05 ? r.m2.toFixed(1) + ' m²' : ''}</text></g>`).join('');
    f.rooms.forEach((r, j) => { const g = lab.children[j]; labels.push({ g, a: g.firstChild, b: g.lastChild, box: r.box, w: Math.max(r.name.length * 6, 40) }); });
    svg.setAttribute('aria-label', `Floor plan of ${f.name}. Arrow keys move, plus and minus zoom, 0 shows the whole floor.`);
    for (const b of levels.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.floor === i);
    if (levels.querySelector('select')) levels.querySelector('select').value = i; }
  // What hangs above the cut would bury the rooms, so it waits behind a button. A list that holds any of it shows it.
  function showOver() { const need = last && !last.whole && P.floors[fi].shapes.some(s => (s.kind === 'over' || s.dot) && last.shown.includes(s.k)), b = $('.cv-over-btn');
    b.hidden = !P.floors[fi].shapes.some(s => s.kind === 'over' || s.dot); b.setAttribute('aria-pressed', over || !!need); b.disabled = !!need; svg.classList.toggle('cv-noover', !over && !need); svg.classList.toggle('cv-only', !!need && !over); }
  function boxOfKey(k) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const f = P.floors[fi];
    for (const s of f.shapes.concat(f.rooms)) if (s.k === k) { a = Math.min(a, s.box[0]); b = Math.min(b, s.box[1]); c = Math.max(c, s.box[0] + s.box[2]); d = Math.max(d, s.box[1] + s.box[3]); }
    return a === Infinity ? null : [a, b, c - a, d - b]; }
  function counts(L) { const n = keys.map(() => 0); if (L && !L.whole) for (const id of L.shown) keys.forEach((s, i) => { if (s.has(id)) n[i]++; }); return n; }
  function levelBar(L) { const n = counts(L), F = P.floors;
    if (F.length > 8) { levels.innerHTML = `<label>Level <select>${F.map((f, i) => `<option value="${i}"${i === fi ? ' selected' : ''}>${esc(f.name)}${L && !L.whole ? ' (' + n[i] + ')' : ''}</option>`).join('')}</select></label>`; return; }
    levels.innerHTML = F.map((f, i) => [f, i]).reverse().map(([f, i]) => `<button type="button" data-floor="${i}" aria-pressed="${i === fi}">${esc(f.name)}${L && !L.whole ? ` <b${n[i] ? '' : ' class="cv-zero"'}>${n[i]}</b>` : ''}</button>`).join(''); }

  function set(p, reset) { P = p && p.floors && p.floors.length ? p : null; note.textContent = ''; if (reset) last = null;
    if (!P) { world.innerHTML = lab.innerHTML = levels.innerHTML = ''; nodes = new Map(); labels = [];
      say(p === undefined ? 'Cutting the floor plans from the model.' : !p ? 'No floor plan to show.' : p.tooBig ? 'This model is too large to cut floor plans from on this page.' : p.error ? 'The floor plans could not be cut from this model.' : 'No level of this model cuts through a wall or a room, so there is no floor plan.'); return; }
    say(''); keys = P.floors.map(f => new Set(f.shapes.concat(f.rooms).map(s => s.k)));
    const ground = P.floors.findIndex(f => f.z >= -.01); floor(ground < 0 ? 0 : ground); levelBar(last); fit(false); if (last) paint(Object.assign({}, last, { frame: true })); }
  function paint(L) { last = L; if (!P) return;
    const shown = new Set(L.shown); let want = fi, zoomTo = null; note.textContent = '';
    if (L.frame) {
      if (L.focus) { if (!keys[fi].has(L.el)) { const i = keys.findIndex(s => s.has(L.el)); if (i < 0) note.textContent = `${nameOf(L.el) || 'This element'} is on no floor plan: no level cuts through it.`; else want = i; } zoomTo = L.el; }
      else if (!L.whole) { const n = counts(L); if (!n[fi]) { const best = n.indexOf(Math.max(...n)); if (n[best]) want = best; else if (L.shown.length) note.textContent = 'None of these elements is on a floor plan.'; } }
    }
    if (!note.textContent && !L.whole && !L.focus) { const off = L.shown.filter(id => !keys.some(s => s.has(id))).length; if (off) note.textContent = `${many(off, 'element')} on no floor plan: no level cuts through ${off === 1 ? 'it' : 'them'}.`; }
    if (!note.textContent && P.units && P.units !== 1) note.textContent = 'This file gives its level heights in the wrong unit. The floor plans use heights corrected from the elements on each level.';
    if (want !== fi) { floor(want); moved = false; }
    levelBar(L); showOver();
    const gone = L.gone || new Set();
    for (const [k, list] of nodes) { const st = L.colors.get(k), cls = (st ? ' cv-st-' + st : '') + (!L.whole && !shown.has(k) ? ' cv-ghost' : '') + (k === L.el ? ' cv-sel' : '') + (gone.has(k) ? ' cv-gone' : '');
      for (const p of list) { p.setAttribute('class', p._base + cls); if (k === L.el) p.parentNode.appendChild(p); } }
    if (L.frame) { const b = zoomTo != null && boxOfKey(zoomTo);
      if (b) { const f = P.floors[fi].box, m = Math.max(b[2], b[3], Math.min(10, Math.max(f[2], f[3]))), c = [b[0] + b[2] / 2, b[1] + b[3] / 2]; moved = true; go(target([c[0] - m / 2, c[1] - m / 2, m, m], 40), true); }
      else fit(true); } }

  /* pan, zoom, click, keys */
  const pts = new Map(); let drag = null, pinch = 0;
  const local = ev => { const r = svg.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  svg.addEventListener('pointerdown', ev => { if (!P) return; pts.set(ev.pointerId, local(ev)); svg.setPointerCapture(ev.pointerId); drag = { at: local(ev), far: false, k: ev.target.closest && ev.target.closest('[data-k]') }; pinch = 0; });
  svg.addEventListener('pointermove', ev => { if (!pts.has(ev.pointerId) || !P) return; const p = local(ev), o = pts.get(ev.pointerId); pts.set(ev.pointerId, p);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; if (drag) drag.far = true; return; }
    if (drag && !drag.far && Math.hypot(p[0] - drag.at[0], p[1] - drag.at[1]) > 4) drag.far = true;
    if (drag && drag.far) { cancelAnimationFrame(anim); tf = { s: tf.s, x: tf.x + p[0] - o[0], y: tf.y + p[1] - o[1] }; moved = true; apply(); svg.classList.add('cv-grab'); } });
  const up = ev => { if (!pts.has(ev.pointerId)) return; pts.delete(ev.pointerId); pinch = 0; svg.classList.remove('cv-grab');
    if (drag && !drag.far && ev.type === 'pointerup' && drag.k) onPick(+drag.k.dataset.k); if (!pts.size) drag = null; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', ev => { if (!P) return; ev.preventDefault(); const [x, y] = local(ev); zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode ? .05 : .0016)), x, y); }, { passive: false });
  svg.addEventListener('keydown', ev => { if (!P) return; const [W, H] = size(), k = ev.key, d = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }[k];
    if (d) { tf = { s: tf.s, x: tf.x + d[0], y: tf.y + d[1] }; moved = true; apply(); } else if (k === '+' || k === '=') zoomAt(1.3, W / 2, H / 2); else if (k === '-') zoomAt(1 / 1.3, W / 2, H / 2); else if (k === '0') fit(true); else return; ev.preventDefault(); });
  box.addEventListener('click', ev => { const t = ev.target.closest('button'); if (!t || !P) return; const [W, H] = size();
    if (t.dataset.over != null) { over = !over; showOver(); }
    else if (t.dataset.floor != null) { floor(+t.dataset.floor); fit(false); if (last) paint(Object.assign({}, last, { frame: false })); const b = levels.querySelector(`[data-floor="${fi}"]`); if (b) b.focus(); }
    else if (t.dataset.zoom === '0') fit(true); else if (t.dataset.zoom) zoomAt(t.dataset.zoom > 0 ? 1.4 : 1 / 1.4, W / 2, H / 2); });
  levels.addEventListener('change', ev => { if (ev.target.tagName === 'SELECT' && P) { floor(+ev.target.value); fit(false); if (last) paint(Object.assign({}, last, { frame: false })); } });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (P && !moved) fit(false); else if (P) apply(); }).observe(view);
  return { set, paint };
}

/* ---------- versions: an earlier file of the same model, put back together from what differs from the latest one.
   D.versions (oldest first, the latest last) is written by docs/compliance-dashboard/web/history.cjs. */
function versionOf(D, i) {
  const v = D.versions && D.versions[i]; if (!v || !v.counts) return D;
  const gone = new Set(v.gone), els = new Map(D.elements.filter(e => !gone.has(e[0])).map(e => [e[0], e]));
  for (const [id, r] of Object.entries(v.els)) els.set(+id, [+id, ...r]);
  const sets = D.milestones.map((m, j) => { const o = {}, now = D.sets[m.set];
    for (const id of els.keys()) { const full = v.full[id];
      if (full) { let k = j; while (full[k] === 0) k--; if (full[k].length) o[id] = full[k]; continue; }
      const r = now[id]; if (!r) continue; const w = v.rows[id]; if (!w) { o[id] = r; continue; }
      const by = new Map(w.map(x => [x[0], x])); o[id] = r.map(x => by.get(x[0]) || x); }
    return o; });
  return Object.assign({}, D, { exported: v.exported, elements: [...els.values()], sets, gone, codeCount: v.code || {},
    milestones: D.milestones.map((m, j) => Object.assign({}, m, { set: j, met: v.counts[j][0], required: v.counts[j][1], rules: m.rules.map((r, k) => Object.assign({}, r, { value: v.rules[j][k][0], pass: v.rules[j][k][1], ids: v.rules[j][k][2] })) })) });
}

root.ComplianceView = { mount, STATES, versionOf };
})(typeof window !== 'undefined' ? window : globalThis);
