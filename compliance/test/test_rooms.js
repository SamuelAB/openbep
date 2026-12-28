// The plan's required rooms: the BEP Builder's list and spreadsheet import, the requirement file, and the check against
// the rooms of a .vim. Usage: node compliance/test/test_rooms.js   (the Builder part needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..', '..'), { vimSnapshots } = require('../tools/vim_snapshot.js'), { roomCheck, bareName } = require('../tools/room_check.js');
const base = JSON.parse(fs.readFileSync(path.join(root, 'docs/compliance-dashboard/harbour-street/requirements.json'), 'utf8'));
const { requiredRooms: _, ...noList } = base;
const plan = (rooms, tol = 0) => ({ ...base, requiredRooms: { areaUnit: 'm2', areaTolerancePercent: tol, rooms: rooms.map((r, i) => ({ id: 'room-' + (i + 1), number: null, level: null, count: 1, areaMin: null, contains: [], ...r })) } });
const light = (min, from = 'final50') => ({ elementType: 'light_fixture', min, from }), alarm = { elementType: 'fire_alarm_device', min: 1, from: 'final90' };

// A small .vim, as the vim-format reader returns its tables. Rooms: [name, number, level, area in square feet]; things: [category, room].
function model(rooms, things, extra = []) {
  const T = { bimDocument: [{ title: 'A' }, { title: 'copy' }], category: [{ name: 'Pièces', builtInCategory: 'OST_Rooms' }, { name: 'Levels', builtInCategory: 'OST_Levels', categoryType: 'Annotation' }, { name: 'Lighting Fixtures', builtInCategory: 'OST_LightingFixtures' }, { name: 'Fire Alarm Devices', builtInCategory: 'OST_FireAlarmDevices' }],
    element: [{ name: 'Level 1', categoryIndex: 1 }, { name: 'Level 2', categoryIndex: 1 }], level: [{ index: 0, elementIndex: 0, elevation: 0 }, { index: 1, elementIndex: 1, elevation: 10 }], room: [] };
  const add = e => { T.element.push(e); return T.element.length - 1; };
  rooms.concat(extra).forEach(([name, number, level, area], i) => T.room.push({ index: i, number, area, elementIndex: add({ name: name + ' ' + number, categoryIndex: 0, levelIndex: level, bimDocumentIndex: i < rooms.length ? 0 : 1, uniqueId: 'r' + number, roomIndex: -1 }) }));
  things.forEach(([c, room], i) => add({ name: 'x', categoryIndex: c, levelIndex: 0, bimDocumentIndex: 0, uniqueId: 't' + i, roomIndex: room }));
  T.element.forEach((e, i) => { e.index = i; e.id = 1000 + i; });
  return Object.fromEntries(['element', 'category', 'workset', 'level', 'parameterDescriptor', 'parameter', 'bimDocument', 'familyInstance', 'familyType', 'family', 'room', 'view', 'warning', 'elementInWarning', 'grid', 'materialInElement', 'material'].map(k => [k, { getAll: async () => (T[k] || []).map((x, i) => ({ index: i, ...x })) }]));
}
const run = async (F, doc, due = 'final100') => roomCheck(F, await vimSnapshots(doc, F, {}), due);

async function checks() {
  assert.strictEqual(bareName('Bedroom 1 204', '204'), 'Bedroom 1'); assert.strictEqual(bareName('204', '204'), '204'); assert.strictEqual(bareName('Bedroom 1', '1'), 'Bedroom');
  const office = { name: 'office', level: 'level 1', count: 3, areaMin: 10, contains: [light(2), alarm] };
  const rooms = [['Office', '101', 0, 129.2], ['Office', '102', 0, 96.9], ['Office', '201', 1, 129.2], ['Hall', '103', 0, 0]], F = plan([office, { name: 'Store' }, { name: 'Hall', areaMin: 5 }]);
  const doc = model(rooms, [[2, 0], [2, 0], [2, 1], [3, 0], [3, 1], [2, -1]]);
  let R = await run(F, doc);
  assert.deepStrictEqual([R.required, R.found, R.missing, R.small, R.short], [5, 3, 2, 1, 1], 'an office on another level does not count');
  assert.deepStrictEqual(R.lines.map(l => l.missing), [1, 1, 0]);
  assert.deepStrictEqual(R.lines[0].rooms.map(r => [r.number, r.area, !!r.small, r.short]), [['101', 12, false, undefined], ['102', 9, true, [{ type: 'light_fixture', min: 2, has: 1 }]]]);
  assert.strictEqual(R.lines[2].rooms[0].noArea, true, 'a room that walls do not enclose is not called too small');
  assert.strictEqual(R.extra.length, 1); assert.deepStrictEqual([R.contents.light_fixture.total, R.contents.light_fixture.inRoom], [4, 3]);
  // nothing is asked before its milestone
  assert.strictEqual((await run(F, doc, 'prelim100')).short, 0);
  assert.strictEqual((await run(plan([office], 10), doc)).small, 0, 'the area tolerance'); assert.strictEqual((await run(plan([office], 9), doc)).small, 1);
  // a room is followed by its number when its name changes, and a room is never used twice
  R = await run(plan([{ name: 'Meeting', number: '102' }, { name: 'Office', count: 3 }]), doc);
  assert.strictEqual(R.lines[0].rooms[0].number, '102'); assert.deepStrictEqual(R.lines.map(l => l.missing), [0, 1]);
  // a level the model does not have is named
  assert.deepStrictEqual((await run(plan([{ name: 'Office', level: 'Ground' }]), doc)).unknownLevels, ['Ground']);
  // silence is not a failure: no room links, no areas, no rooms; none at all is one
  R = await run(plan([{ name: 'Office', contains: [light(1), alarm], areaMin: 50 }]), model([['Office', '1', 0, 0]], [[2, -1]]));
  assert.deepStrictEqual([R.contents.light_fixture.state, R.contents.fire_alarm_device.state, R.areas, R.small], ['silent', 'none', false, 0]); assert.deepStrictEqual(R.lines[0].rooms[0].short.map(s => s.type), ['fire_alarm_device']);
  assert.strictEqual((await run(F, model([], [[2, -1]]))).state, 'no-rooms'); assert.strictEqual(roomCheck(F, [{ elements: [] }], 'final50').state, 'not-read'); assert.strictEqual(roomCheck(noList, [], 'final50'), null);
  // Revit 2027 repeats the rooms in a second document: counted once, with what is in either copy
  R = await run(plan([{ name: 'Office', count: 2, contains: [light(1)] }]), model([['Office', '1', 0, 100]], [[2, 1]], [['Office', '1', 0, 100]]));
  assert.deepStrictEqual([R.found, R.missing, R.short], [1, 1, 0]);
  // a room taken off the plans has no level and no area
  assert.strictEqual((await run(plan([{ name: 'Office', count: 2 }]), model([['Office', '1', 0, 100], ['Office', '2', -1, 0]], []))).found, 1);
  assert.ok(!('rooms' in (await vimSnapshots(doc, noList, {}))[0]), 'a plan without the list gives the same snapshot as before');
}

async function builder() {
  const { chromium } = require('playwright'), b = await chromium.launch(), dir = path.join(root, 'docs/compliance-dashboard/harbour-street/');
  try {
    const p = await (await b.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
    const step = async i => { await p.evaluate(i => document.querySelector(`#steps [data-step="${i}"]`).click(), i); await p.waitForTimeout(150); await p.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('[data-fall="1"]').forEach(b => b.click()); }); };
    const save = async q => { const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(q => document.querySelector(q).click(), q)]); return fs.readFileSync(await d.path(), 'utf8'); };
    const load = async (name, text) => { await p.setInputFiles('#roomFile', { name, mimeType: 'text/csv', buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) }); await p.waitForSelector('.rmimp, #roomSec [role="alert"]'); };
    const file = async () => { await step(6); return JSON.parse(await save('#reqBtn')); };
    await p.goto(pathToFileURL(path.join(root, 'app/bep-builder.html')).href);
    await p.setInputFiles('#startFile', path.join(dir, 'harbour-street.openbep.json')); await p.waitForTimeout(300);
    await step(9); const had = await p.locator('[data-roomdel]').count(); assert.strictEqual(had, 47, 'the example plan holds its room list');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'the page does not scroll sideways on a phone');
    assert.deepStrictEqual((await file()).requiredRooms, base.requiredRooms, 'the example requirement file is up to date');
    // what is saved can be loaded again
    await step(9); const csv = await save('#roomCsv'); await load('rooms.csv', csv); await p.click('#roomImpRep'); assert.deepStrictEqual((await file()).requiredRooms, base.requiredRooms);
    // a French Excel file: semicolons, decimal commas, older encoding, one row per room
    await step(9); await load('pieces.csv', Buffer.from('Pièce;Niveau;Superficie\r\nBureau;Étage 1;12,5 m²\r\nBureau;Étage 1;12,5 m²\r\n;Étage 1;9\r\nHall;;1 200\r\n', 'latin1'));
    assert.match(await p.textContent('.rmimp'), /Rooms ready to import: 3\./); await p.click('#roomImpRep');
    let F = await file(); assert.deepStrictEqual(F.requiredRooms.rooms.map(r => [r.name, r.level, r.count, r.areaMin]), [['Bureau', 'Étage 1', 2, 12.5], ['Hall', null, 1, 1200]]);
    // a column the page does not know is chosen by hand; square feet become square metres; an Excel workbook is refused with the reason
    await step(9); await load('r.csv', 'Title\tNet area (sq ft)\tQty\nLab\t1,076\t2\n'); assert.ok(!await p.$('#roomImpAdd'));
    await p.evaluate(() => { for (const [k, v] of [['name', '0'], ['a', '1']]) { const s = document.querySelector(`[data-roommap="${k}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } });
    await p.click('#roomImpAdd'); F = await file(); assert.deepStrictEqual(F.requiredRooms.rooms.slice(-1).map(r => [r.name, r.count, r.areaMin]), [['Lab', 2, 99.96]]);
    await step(9); await load('book.xlsx', 'PK'); assert.match(await p.textContent('#roomSec [role="alert"]'), /Save the sheet as CSV/);
    // edits by hand and the due milestones reach the file
    await p.evaluate(() => document.querySelector('#roomAdd').click()); await p.locator('[data-room][data-k="name"]').last().fill('Closet'); await p.evaluate(() => { const s = document.querySelector('[data-roomdue="light_fixture"]'); s.value = 'final90'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    F = await file(); assert.deepStrictEqual(F.requiredRooms.rooms.at(-1).contains, [{ elementType: 'light_fixture', min: 1, from: 'final90' }]);
    await step(13); assert.match(await p.textContent('#doc'), /Required rooms[\s\S]*Bureau/);
    // an empty list leaves no trace
    await step(9); while (await p.locator('[data-roomdel]').count()) await p.evaluate(() => document.querySelector('[data-roomdel]').click());
    assert.ok(!('requiredRooms' in await file()));
    for (const [l, t] of [['fr', 'Pièces requises'], ['ja', '必要諸室']]) { await p.selectOption('#langSel', l, { force: true }); await step(9); assert.ok((await p.textContent('#roomSec h3')).includes(t)); }
    assert.deepStrictEqual(errs, []);
  } finally { await b.close(); }
}
checks().then(builder).then(() => console.log('required rooms: OK')).catch(e => { console.error(e); process.exit(1); });
