// The plan's required rooms against the rooms in the model: which are missing, which are too small, and which lack the
// lights, fire alarm devices or plumbing fixtures the plan asks for at a milestone.
// The list is requiredRooms in the requirement file (openbep-requirements 1.9, shared-parameters/README.md); the model's
// side is `rooms` in each snapshot (compliance/SNAPSHOT.md), which vim_snapshot.js fills from a .vim file.
//
// Library: const { roomFacts, roomCheck } = require('./room_check.js')    (browser: self.OpenbepRooms, after reqeval.js)
//   roomFacts(T, F)             the rooms of a .vim's tables, per Revit document: Map(document index -> { list, contents })
//   roomCheck(F, snaps, due)    the result at a milestone, or null when the plan lists no rooms
//
// What the model does not say is never counted as missing: no rooms at all in the files, no room areas, or elements that
// do not say which room they are in give "cannot tell", with the reason.
'use strict';
{ // a block, so these names stay out of the page's global scope when loaded as a <script>
const NODE = typeof module !== 'undefined' && !!module.exports;
const SQFT_M2 = 0.09290304;   // Revit and .vim store areas in square feet
const key = x => String(x == null ? '' : x).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const listOf = F => F.requiredRooms && Array.isArray(F.requiredRooms.rooms) && F.requiredRooms.rooms.length ? F.requiredRooms : null;
const typesOf = R => [...new Set(R.rooms.flatMap(r => (r.contains || []).map(c => c.elementType)))];

// A room's Revit name carries its number at the end ("Bedroom 1 204"); the list compares the name alone.
function bareName(name, number) { name = String(name || '').trim(); number = String(number || '').trim();
  return number && name.length > number.length && name.endsWith(' ' + number) ? name.slice(0, -number.length - 1).trim() : name; }

function roomFacts(T, F) {
  const R = listOf(F), out = new Map(); if (!R) return out;
  const E = T.element, C = T.category, at = d => { if (!out.has(d)) out.set(d, { list: [], contents: {} }); return out.get(d); };
  const docOf = e => e.bimDocumentIndex >= 0 ? e.bimDocumentIndex : 0, levelName = new Map((T.level || []).map(l => [l.index, (E[l.elementIndex] || {}).name || '']));
  const catType = new Map();   // Revit category -> the element type that counts it
  for (const id of typesOf(R)) { const t = F.elementTypes.find(t => t.id === id); for (const c of (t && t.revitCategories) || []) if (c.role !== 'part') { if (c.id) catType.set(c.id, id); catType.set(key(c.name), id); } }
  // Revit 2027's exporter repeats the rooms in a second document (same unique ids): one room, whichever copy an element points at.
  const rooms = new Map(), byUid = new Map(), all = [];
  for (const r of T.room || []) { const e = E[r.elementIndex]; if (!e) continue;
    const was = e.uniqueId && byUid.get(e.uniqueId); if (was) { rooms.set(r.index, was); continue; }
    const number = String(r.number || ''), area = Number(r.area) > 0 ? Math.round(Number(r.area) * SQFT_M2 * 100) / 100 : null;
    const x = { id: Number(e.id), name: bareName(e.name, number), number, level: levelName.get(e.levelIndex) || '', area, contents: {} };
    rooms.set(r.index, x); if (e.uniqueId) byUid.set(e.uniqueId, x); all.push([docOf(e), x]); }
  // A room deleted from the plans but still in the Revit file has no level and no area: it is not in the building.
  for (const [d, x] of all) if (x.level || x.area) at(d).list.push(x);
  const types = new Set((T.familyType || []).map(t => t.elementIndex)), fams = new Set((T.family || []).map(f => f.elementIndex)), seen = new Set();
  for (const e of E) { if (types.has(e.index) || fams.has(e.index)) continue; const c = C[e.categoryIndex]; if (!c) continue;
    const id = catType.get(c.builtInCategory) || catType.get(key(c.name)); if (!id) continue;
    if (e.uniqueId) { if (seen.has(e.uniqueId)) continue; seen.add(e.uniqueId); }
    const n = at(docOf(e)).contents, o = n[id] = n[id] || { total: 0, inRoom: 0 }, r = e.roomIndex >= 0 && rooms.get(e.roomIndex);
    o.total++; if (r) { o.inRoom++; r.contents[id] = (r.contents[id] || 0) + 1; } }
  return out;
}

function roomCheck(F, snaps, due) {
  const R = listOf(F); if (!R) return null;
  const ix = id => F.milestones.findIndex(m => m.id === id), now = ix(due), read = snaps.filter(s => s.rooms), model = read.flatMap(s => s.rooms.list);
  const required = R.rooms.reduce((n, r) => n + r.count, 0), base = { due, required };
  if (!read.length) return { ...base, state: 'not-read' };       // a snapshot written without rooms
  if (!model.length) return { ...base, state: 'no-rooms' };
  const contents = {};
  for (const id of typesOf(R)) { const o = { name: (F.elementTypes.find(t => t.id === id) || {}).name || id, category: ((F.elementTypes.find(t => t.id === id) || {}).revitCategories || [{}])[0].name || '', total: 0, inRoom: 0 };
    for (const s of read) { const x = s.rooms.contents[id]; if (x) { o.total += x.total; o.inRoom += x.inRoom; } }
    // none in the model is a fact; some, but none that says its room, is a silence
    o.state = !o.total ? 'none' : !o.inRoom ? 'silent' : 'read'; contents[id] = o; }
  const areas = model.some(r => r.area), least = r => (r.areaMin || 0) * (1 - (R.areaTolerancePercent || 0) / 100);
  const free = new Set(model), big = l => l.sort((a, b) => (b.area || 0) - (a.area || 0)), got = new Map(R.rooms.map(r => [r, []]));
  const onLevel = (r, m) => !r.level || key(r.level) === key(m.level), take = (r, l) => { for (const m of l.slice(0, r.count - got.get(r).length)) { free.delete(m); got.get(r).push(m); } };
  // The room's own number first, so a renamed room is still found; then name and level, the largest minimum area choosing first.
  for (const r of R.rooms) if (r.number && r.count === 1) take(r, [...free].filter(m => key(m.number) === key(r.number) && onLevel(r, m)));
  for (const r of R.rooms.slice().sort((a, b) => !a.level - !b.level || (b.areaMin || 0) - (a.areaMin || 0))) take(r, big([...free].filter(m => key(m.name) === key(r.name) && onLevel(r, m))));
  let found = 0, small = 0, short = 0;
  const lines = R.rooms.map(r => { const rooms = got.get(r).map(m => { const o = { id: m.id, name: m.name, number: m.number, level: m.level, area: m.area };
      if (r.areaMin && m.area && m.area < least(r) - 0.005) { o.small = true; small++; }
      if (r.areaMin && areas && !m.area) o.noArea = true;           // not enclosed by walls
      const s = (r.contains || []).filter(c => ix(c.from) <= now && contents[c.elementType].state !== 'silent' && (m.contents[c.elementType] || 0) < c.min).map(c => ({ type: c.elementType, min: c.min, has: m.contents[c.elementType] || 0 }));
      if (s.length) { o.short = s; short++; } return o; });
    found += rooms.length; return { id: r.id, number: r.number || '', name: r.name, level: r.level || '', count: r.count, areaMin: r.areaMin || null, missing: r.count - rooms.length, rooms }; });
  const levels = new Set([...read.flatMap(s => ((s.model || {}).levels || []).map(l => key(l.name))), ...model.map(m => key(m.level))]);
  return { ...base, state: 'read', found, missing: required - found, small, short, areas: areas || !R.rooms.some(r => r.areaMin), contents,
    unknownLevels: [...new Set(R.rooms.map(r => r.level).filter(l => l && !levels.has(key(l))))], extra: [...free].map(m => m.id), lines };
}
const API = { roomFacts, roomCheck, bareName };
if (NODE) module.exports = API; else self.OpenbepRooms = API;
}
