/* The BIM execution plan dashboard: how far each dated version of one model is from what the plan asks, milestone by milestone.
   Reads data/{project}.json, written by build.js with the counting code of compliance/tools/. */
(function () {
'use strict';
const D = window.Dash, { esc, day, dm, n, plural } = D, $ = id => document.getElementById(id);
const PROJECTS = [['walkup', 'Eight homes, rue Fabre'], ['triplex', 'Three homes, rue Marquette']];
const S = { h: null, at: 0, mid: 0, level: 0, sel: null, by: 'type', which: 'walkup' };
const v = () => S.h.versions[S.at], prev = () => S.h.versions[S.at - 1], ms = () => S.h.milestones[S.mid];
const pct = (a, b) => b ? 100 * a / b : 100, p0 = x => Math.floor(x + 1e-9), pName = id => (S.h.params[id] || {}).param || id;
const short = id => { const p = S.h.params[id]; return p.check === 'ifc' ? 'Export to IFC class' : p.param; };

/* one cell of the plan: [state, milestone it is first asked at, value]. state r filled, e empty, w not an accepted value, - not needed */
const asked = (c, mi) => c[0] !== '-' && c[1] <= mi;
// a value first asked at a milestone that has passed without being reached, and still not filled, is late (docs/compliance-dashboard/DESIGN.md)
const lateFrom = x => x.past || (x.past = S.h.milestones.map((m, i) => { if (m.date >= x.date) return false; let need = 0, ok = 0; for (const e of x.elements) for (const id in e.v) if (asked(e.v[id], i)) { need++; ok += e.v[id][0] === 'r'; } return pct(ok, need) < m.target; }));
// how strongly a part or a cell is coloured: the share of its asked values still missing
const miss = (ok, need) => need && ok < need ? 'm' + Math.min(5, Math.ceil(5 * (1 - ok / need))) : 'm0';
function count(x, mi, keep) { const past = lateFrom(x), o = { need: 0, ok: 0, wrong: 0, late: 0 }; for (const e of x.elements) for (const id in e.v) { const c = e.v[id]; if (!asked(c, mi) || keep && !keep(e, id)) continue; o.need++; if (c[0] === 'r') o.ok++; else { if (c[0] === 'w') o.wrong++; if (past[c[1]]) o.late++; } } return o; }
// the plan's own score for an element type: the mean of its parameters' shares (F.scoreRule)
function score(x, mi, t) { const m = {}; for (const e of x.elements) if (e.t === t) for (const id in e.v) if (asked(e.v[id], mi)) { m[id] = m[id] || [0, 0]; m[id][0]++; if (e.v[id][0] === 'r') m[id][1]++; } const l = Object.values(m); return l.length ? l.reduce((s, [a, b]) => s + Math.round(100 * b / a), 0) / l.length : null; }

function top() {
  const h = S.h, x = v(), mi = S.mid, T = ms().target, dates = h.versions.map(q => q.date), cs = h.versions.map(q => count(q, mi)), c = cs[S.at], pc = cs[S.at - 1];
  $('pd-title').innerHTML = `<div><h2>${esc(h.project.address)}</h2><p>${esc(h.project.name)}</p><p class="fine">${esc(h.project.fiction)}</p></div>`;
  $('pd-ms').innerHTML = h.milestones.map((m, i) => `<button type="button" data-m="${i}" aria-pressed="${i === mi}">${esc(m.name)}<small>${dm(m.date)}, ${m.target} %</small></button>`).join('');
  D.strip($('pd-strip'), h.versions.map((q, i) => ({ id: q.id, date: q.date, note: `${Math.floor(10 * pct(cs[i].ok, cs[i].need)) / 10} % filled` })), S.at, go);
  const share = cs.map(k => Math.floor(10 * pct(k.ok, k.need)) / 10), left = k => Math.max(0, Math.ceil(k.need * T / 100) - k.ok), types = q => { const l = Object.keys(h.types).map(t => score(q, mi, t)).filter(s => s !== null); return [l.filter(s => Math.round(s) >= T).length, l.length]; };
  const d = (a, b, u) => b === undefined ? 'first version' : a === b ? `same as ${dm(prev().date)}` : `${a > b ? '+' : '\u2212'}${n(Math.abs(Math.round((a - b) * 10) / 10))}${u || ''} since ${dm(prev().date)}`, tp = types(x);
  $('pd-figs').innerHTML =
    D.figure({ value: share[S.at], unit: '%', label: `of the values asked by ${ms().name} are filled`, series: share, at: S.at, dates, target: T, max: 100, tone: 'run', sub: `Target ${T} %, ${d(share[S.at], share[S.at - 1], ' points')}` }) +
    D.figure({ value: left(c), label: `values to fill to reach ${T} %`, series: cs.map(left), at: S.at, dates, sub: `${n(c.ok)} of ${n(c.need)} are filled` }) +
    D.figure({ value: c.late, label: 'values are late: asked at a milestone that has passed', series: cs.map(k => k.late), at: S.at, dates, tone: 'late', sub: d(c.late, pc && pc.late) }) +
    D.figure({ value: tp[0], label: `of ${tp[1]} element types reach the target`, series: h.versions.map(q => types(q)[0]), at: S.at, dates, max: tp[1], tone: 'ok', sub: d(tp[0], S.at ? types(prev())[0] : undefined) });
  $('pd-story').textContent = x.story ? `${dm(x.date)}: ${x.story}` : '';
}

/* share filled against the calendar, with the target at each milestone */
function chart() {
  const h = S.h, narrow = innerWidth < 640, W = narrow ? 420 : 1000, H = narrow ? 300 : 320, L = 44, R = narrow ? 14 : 44, B = 40, U = 34, t = d => Date.parse(d + 'T12:00:00Z'), all = [...h.versions.map(q => q.date), ...h.milestones.map(m => m.date)], a = t(all.reduce((x, y) => x < y ? x : y)) - 5e8, b = t(all.reduce((x, y) => x > y ? x : y)) + 5e8;
  const X = d => L + (W - L - R) * (t(d) - a) / (b - a), Y = p => U + (H - U - B) * (1 - p / 100), pts = mi => h.versions.map(q => { const c = count(q, mi); return pct(c.ok, c.need); });
  const lines = [], seen = new Map(); h.milestones.forEach((m, i) => { const p = pts(i), k = p.map(q => q.toFixed(2)).join(); if (seen.has(k)) seen.get(k).ids.push(i); else { const o = { p, ids: [i] }; seen.set(k, o); lines.push(o); } });
  const words = o => o.ids.length > 1 ? `Asked from ${h.milestones[o.ids[0]].name} on` : `Asked by ${h.milestones[o.ids[0]].name}`;
  const grid = [0, 25, 50, 75, 100].map(p => `<path class="g" d="M${L} ${Y(p)}H${W - R}"/><text x="${L - 8}" y="${Y(p) + 4}" text-anchor="end">${p}${p === 100 ? ' %' : ''}</text>`).join('');
  const line = o => { const on = o.ids.includes(S.mid), e = o.p.length - 1, x1 = X(h.versions[e].date), y1 = Y(o.p[e]); return `<g class="l${on ? ' on' : ''}"><path d="${o.p.map((p, i) => (i ? 'L' : 'M') + X(h.versions[i].date) + ' ' + Y(p)).join('')}"/>${o.p.map((p, i) => `<circle class="${i === S.at ? 'at' : ''}" data-go="${i}" data-tip="${esc(`<b>${n(Math.floor(p * 10) / 10)} %</b> filled<br>${esc(words(o))}<br>${day(h.versions[i].date)}`)}" cx="${X(h.versions[i].date)}" cy="${Y(p)}" r="${on && i === S.at ? 6 : 4.5}"/>`).join('')}<text class="n" x="${x1 + (narrow ? 9 : 14)}" y="${y1 + 4}">${esc(words(o))}: ${n(Math.floor(o.p[e] * 10) / 10)} %</text></g>`; };
  const goals = h.milestones.map((m, i) => { const x = X(m.date), y = Y(m.target), on = i === S.mid; return `<g class="ms${on ? ' on' : ''}" data-ms="${i}" data-tip="${esc(`<b>${m.target} %</b> of the values<br>${esc(m.name)}, ${day(m.date)}`)}"><path d="M${x} ${U - 6}V${H - B}"/><path class="d" d="M${x} ${y - 7}l7 7l-7 7l-7 -7z"/><text x="${x + (i ? 0 : 0)}" y="${U - 14}" text-anchor="${i ? 'middle' : 'start'}">${narrow ? esc(m.name.replace(/^(\w)\w+ design/, '$1.')) : esc(m.name)}</text></g>`; }).join('');
  const seenD = new Set(), ticks = [...h.versions.map(q => [q.date, 1]), ...h.milestones.map(m => [m.date])].filter(([d]) => !seenD.has(d) && seenD.add(d)).filter(([d], i) => !narrow || i % 2 === 0).map(([d]) => `<text x="${X(d)}" y="${H - B + 18}" text-anchor="middle">${esc(day(d, 1))}</text>`).join('');
  $('pd-chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of the asked values that are filled, by date, with the target of each milestone">${grid}<path class="ax" d="M${L} ${Y(0)}H${W - R}"/>${goals}${lines.filter(o => !o.ids.includes(S.mid)).map(line).join('')}${lines.filter(o => o.ids.includes(S.mid)).map(line).join('')}${ticks}</svg>`;
}

/* plan and the chosen part */
function state(e, x) { const past = lateFrom(x); let need = 0, ok = 0, late = 0; for (const id in e.v) { const c = e.v[id]; if (!asked(c, S.mid)) continue; need++; if (c[0] === 'r') ok++; else if (past[c[1]]) late++; } return need ? { need, ok, late , s: miss(ok, need) } : null; }
function name(e) { const f = v().floors.flatMap(q => q.rooms).find(r => r.k === e.k); return f && f.name || S.h.strings[e.n] || S.h.types[e.t]; }
function plan() {
  const x = v(), f = x.floors[S.level], marks = new Map();
  for (const e of x.elements) { const s = state(e, x); if (s) marks.set(e.k, { s: s.s, tip: `<b>${esc(name(e))}</b><br>${s.ok} of ${s.need} values filled${s.late ? `<br>${s.late} late` : ''}` }); }
  $('pd-levels').innerHTML = x.floors.map((q, i) => `<button type="button" data-l="${i}" aria-pressed="${i === S.level}">${esc(q.name)}</button>`).join('');
  D.plan($('pd-plan'), { floor: f, marks, pick: k => { S.sel = k; part(); } });
  $('pd-key').innerHTML = RAMP;
  part();
}
const RAMP = `<span class="pd-ramp">Share of the asked values missing: 0 %${[0, 1, 2, 3, 4, 5].map(i => `<i class="m${i}"></i>`).join('')}100 %</span>`;
const cellOf = c => !c || c[0] === '-' ? { s: 'c-none', t: '\u2013' } : c[0] === 'r' ? { s: 'c-ok', t: cut(S.h.strings[c[2]] || 'filled'), tip: esc(S.h.strings[c[2]] || 'filled') } : c[0] === 'w' ? { s: 'c-bad', t: cut(S.h.strings[c[2]] || 'not accepted'), tip: 'Not an accepted value: ' + esc(S.h.strings[c[2]]) } : { s: 'c-ask', t: 'empty', tip: 'Empty' };
const cut = s => { s = String(s).replace(/^(-?\d+\.\d{3,}).*$/, m => n(parseFloat(m))); return s.length > 13 ? s.slice(0, 12) + '\u2026' : s; };
function part() {
  D.flash($('pd-plan'), S.sel); const x = v(), e = x.elements.find(q => String(q.k) === String(S.sel));
  if (!e) { // nothing chosen: the types, worst first
    const l = Object.keys(S.h.types).map(t => [t, score(x, S.mid, t), x.elements.filter(q => q.t === t).length]).filter(q => q[1] !== null).sort((a, b) => a[1] - b[1]);
    $('pd-part').innerHTML = `<h3>Element types, furthest from the target first</h3><ul class="pd-bars">${l.map(([t, s, k]) => `<li><span>${esc(S.h.types[t])}<small>${plural(k, 'element')}</small></span><i style="--w:${s}%;--t:${ms().target}%"></i><b>${Math.round(s)} %</b></li>`).join('')}</ul><p class="fine">The mark on each bar is the target, ${ms().target} %. Pick a part on the plan to see its values.</p>`; return; }
  const past = lateFrom(x), rows = Object.keys(e.v).filter(id => asked(e.v[id], S.mid)).sort((a, b) => (e.v[a][0] === 'r') - (e.v[b][0] === 'r') || e.v[a][1] - e.v[b][1]), s = state(e, x);
  $('pd-part').innerHTML = `<button type="button" class="pd-back">All element types</button><h3>${esc(name(e))}</h3><p class="fine">${esc(S.h.types[e.t])}${e.l ? ', ' + esc(e.l) : ''}. ${s ? `${s.ok} of ${s.need} values filled.` : ''}</p><div id="pd-vals"></div>`;
  const cols = S.h.versions, same = cols.map(q => q.elements.find(y => y.k === e.k));
  D.grid($('pd-vals'), { first: 'Parameter', at: S.at, cols, groups: [{ rows: rows.map(id => ({ id, head: short(id), sub: (e.v[id][0] !== 'r' && past[e.v[id][1]] ? '<b class="pd-late">Late.</b> ' : '') + `Asked from ${esc(S.h.milestones[e.v[id][1]].name)}`, cells: same.map(y => cellOf(y && y.v[id])) })) }] });
}

/* the grid of versions */
function time() {
  const h = S.h, mi = S.mid, rows = [], cell = c => c.need ? { s: miss(c.ok, c.need), t: p0(pct(c.ok, c.need)) + ' %', tip: `<b>${c.ok} of ${c.need}</b> values filled${c.late ? `<br>${c.late} late` : ''}${c.wrong ? `<br>${c.wrong} not an accepted value` : ''}` } : { s: 'c-none', t: '\u2013' };
  const put = (id, head, sub, keep, kids) => { const cs = h.versions.map(q => count(q, mi, keep)); if (!cs.some(c => c.need)) return null; const l = cs[cs.length - 1], f = cs.find(c => c.need), d = Math.round(pct(l.ok, l.need) - pct(f.ok, f.need)); return { id, head, sub, cells: cs.map(cell), end: l.need ? `${n(l.need - l.ok)} missing${l.late ? `, <b class="pd-late">${l.late === l.need - l.ok && l.late > 1 ? 'all' : n(l.late)} late</b>` : ''}${d ? `<br><span class="fine">${d > 0 ? '+' : '\u2212'}${Math.abs(d)} points since first drawn</span>` : ''}` : '', kids, miss: l.need - l.ok, full: cs.every(c => c.ok === c.need) }; };
  const ids = Object.keys(h.params), clean = l => l.filter(Boolean).sort((a, b) => b.miss - a.miss);
  if (S.by === 'type') for (const t of Object.keys(h.types)) rows.push(put(t, h.types[t], '', e => e.t === t, clean(ids.map(id => put(t + '|' + id, short(id), '', (e, i) => e.t === t && i === id)))));
  else if (S.by === 'param') { const g = new Map(); for (const id of ids) { const k = short(id); g.set(k, [...(g.get(k) || []), id]); } for (const [k, l] of g) rows.push(put(k, k, esc((h.checks.find(c => c.id === h.params[l[0]].check) || {}).label || ''), (e, i) => l.includes(i), clean(Object.keys(h.types).map(t => put(k + '|' + t, h.types[t], '', (e, i) => e.t === t && l.includes(i)))))); }
  else for (const c of h.checks) rows.push(put(c.id, c.label, esc(c.help), (e, i) => h.params[i].check === c.id, clean([...new Set(ids.filter(i => h.params[i].check === c.id).map(short))].map(k => put(c.id + '|' + k, k, '', (e, i) => h.params[i].check === c.id && short(i) === k)))));
  const list = clean(rows), done = S.by === 'param' ? list.filter(q => q.full) : [];
  D.grid($('pd-grid'), { first: { type: 'Element type', param: 'Parameter', check: 'What the values are for' }[S.by], end: 'Left on ' + dm(h.versions[h.versions.length - 1].date), at: S.at, cols: h.versions, groups: [{ rows: list.filter(q => !done.includes(q)) }] });
  $('pd-done').textContent = done.length ? `Filled everywhere in every version: ${done.map(q => q.head).join(', ')}.` : '';
  for (const b of $('pd-by').children) b.setAttribute('aria-pressed', b.dataset.b === S.by);
}

/* which few parameters reach the target */
function gains() {
  const x = v(), T = ms().target, c = count(x, S.mid), m = new Map(); for (const e of x.elements) for (const id in e.v) { const q = e.v[id]; if (!asked(q, S.mid) || q[0] === 'r') continue; const k = short(id); if (!m.has(k)) m.set(k, { k, n: 0, types: new Map(), wrong: 0 }); const o = m.get(k); o.n++; if (q[0] === 'w') o.wrong++; o.types.set(e.t, (o.types.get(e.t) || 0) + 1); }
  const l = [...m.values()].sort((a, b) => b.n - a.n); let ok = c.ok, i = 0; const rows = []; for (; i < l.length && i < 40; i++) { const from = pct(ok, c.need); ok += l[i].n; rows.push({ ...l[i], from, to: pct(ok, c.need) }); if (pct(ok, c.need) >= T) { i++; break; } }
  const there = pct(c.ok, c.need) >= T;
  $('pd-h-gain').textContent = there ? `The share filled already reaches ${T} %` : pct(ok, c.need) >= T ? `Filling ${plural(rows.length, 'parameter')} reaches ${T} %` : 'What to fill first';
  $('pd-gain').innerHTML = there ? '' : `<div class="table-wrap"><table class="pd-g"><thead><tr><th scope="col">Parameter</th><th scope="col">Values to fill</th><th scope="col">Share filled after it</th><th scope="col">On</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.k)}</th><td class="num">${n(r.n)}</td><td class="pd-run" data-tip="${esc(`${p0(r.from)} % before, ${p0(r.to)} % after`)}"><i style="--a:${r.from}%;--b:${r.to}%;--t:${T}%"></i><b>${p0(r.to)} %</b></td><td class="fine">${[...r.types].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, k]) => `${esc(h2(t))} ${k}`).join(', ')}${r.types.size > 4 ? ` and ${r.types.size - 4} more` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
const h2 = t => S.h.types[t];

function rules() {
  const h = S.h; D.grid($('pd-rules'), { first: 'Rule for the model', need: 'Limit', at: S.at, cols: h.versions, groups: [{ rows: h.rules.map(r => ({ id: r.id, head: r.label, sub: esc(r.help), need: esc(r.limit.replace(/^limit 0/, 'none')), cells: h.versions.map(q => { const x = q.rules[r.id]; return x ? { s: x[1] ? 'c-ok' : 'c-bad', t: n(x[0]) + (r.unit ? ' ' + r.unit : ''), tip: x[1] ? 'Within the limit' : 'Outside the limit' } : { s: 'c-none', t: '\u2013' }; }) })) }] });
  const x = v(), T = h.milestones; $('pd-plan-sum').innerHTML = `<div class="table-wrap"><table class="pd-m"><thead><tr><th scope="col">Milestone</th><th scope="col">Date</th><th scope="col">Values it asks</th><th scope="col">Filled on ${esc(dm(x.date))}</th><th scope="col">Target</th><th scope="col">Time left</th></tr></thead><tbody>${T.map((m, i) => { const c = count(x, i), d = Math.round((Date.parse(m.date) - Date.parse(x.date)) / 864e5); return `<tr${i === S.mid ? ' class="on"' : ''}><th scope="row">${esc(m.name)}</th><td>${esc(day(m.date))}</td><td>${n(c.need)}</td><td>${p0(pct(c.ok, c.need))} %</td><td>${m.target} %</td><td>${d < 0 ? `<b class="pd-late">Passed</b>, ${plural(count(x, i, (e, id) => e.v[id][1] === i || i === 0).need - count(x, i, (e, id) => e.v[id][1] === i || i === 0).ok, 'value')} still missing` : d === 0 ? 'Due that day' : plural(d, 'day')}</td></tr>`; }).join('')}</tbody></table></div>`;
  $('pd-old').textContent = x.renamed ? `This model still carries ${plural(x.renamed, 'parameter')} under names OpenBEP has since changed. They are read under their new names here.` : '';
}

function draw() { S.level = Math.min(S.level, v().floors.length - 1); top(); chart(); plan(); time(); gains(); rules(); $('pd-ramp2').innerHTML = RAMP; $('pd-code').href = S.h.project.code + '/' + v().date; history.replaceState(null, '', `#${S.which}/${v().date}/${ms().id}`); }
function go(i) { S.at = i; draw(); }
async function load(which, date, mid) {
  try { const r = await fetch(`data/${which}.json`); if (!r.ok) throw new Error(r.status); S.h = await r.json(); } catch (e) { console.error(e); $('pd-msg').textContent = 'The results could not be loaded. Reload the page to try again.'; return; }
  const h = S.h, i = h.versions.findIndex(x => x.date === date), m = h.milestones.findIndex(x => x.id === mid); S.which = which; S.at = i >= 0 ? i : h.versions.length - 1; const nx = h.milestones.findIndex(q => q.date >= v().date); S.mid = m >= 0 ? m : nx >= 0 ? nx : h.milestones.length - 1; S.sel = null; S.level = Math.min(1, v().floors.length - 1);
  $('pd-msg').textContent = ''; $('pd-body').hidden = false; for (const b of $('pd-projects').querySelectorAll('[data-p]')) b.setAttribute('aria-pressed', b.dataset.p === which); draw();
}
$('pd-projects').innerHTML = PROJECTS.map(([id, t]) => `<button type="button" data-p="${id}">${esc(t)}</button>`).join('');
$('pd-projects').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) load(b.dataset.p); });
$('pd-ms').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { S.mid = +b.dataset.m; draw(); } });
$('pd-levels').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { S.level = +b.dataset.l; plan(); } });
$('pd-by').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) { S.by = b.dataset.b; time(); } });
$('pd-part').addEventListener('click', e => { if (e.target.closest('.pd-back')) { S.sel = null; part(); } });
$('main').addEventListener('click', e => { const g = e.target.closest('[data-go]'), m = e.target.closest('[data-ms]'); if (g) go(+g.dataset.go); else if (m) { S.mid = +m.dataset.ms; draw(); } });
let was = innerWidth < 640; addEventListener('resize', () => { if (S.h && was !== innerWidth < 640) { was = !was; chart(); } });
D.tips($('main'));
const [w, d, m] = location.hash.slice(1).split('/'); load(PROJECTS.some(p => p[0] === w) ? w : 'walkup', d, m);
})();
