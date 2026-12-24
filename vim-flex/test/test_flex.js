// The OpenBEP workflow for VIM Flex (vim-flex/OpenBEP/): the results logic in Node, then the page itself in Chromium
// against a stand-in for VIM Flex's page API (window.VimFlex, the DS and widgets modules) that records what the page
// asks VIM Flex to do. The stand-in follows VIM Flex's published contract (vim-flex-api.d.ts, ds.d.ts); it is not
// VIM Flex, so a run in VIM Flex itself is still the real test.
// Usage: node vim-flex/test/test_flex.js   (the page part needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const root = path.resolve(__dirname, '..', '..');
const OB = require(path.join(root, 'vim-flex/OpenBEP/openbep-flex.js'));

// ---- 1. Results logic. Three checks; doors in HOST-ARCH, a wall in a linked model.
const R = {
  format: 'openbep-compliance-elements', formatVersion: '0.1', project: { name: 'Test, "school"' }, model: { name: 'host.vim', format: 'vim' },
  version: { label: '2026-12-24', date: '2026-12-24' },
  checks: [{ id: 'mark', label: 'Mark' }, { id: 'fire', label: 'Fire rating' }, { id: 'code', label: 'Assembly code' }],
  columns: ['id', 'model', 'workset', 'category', 'family', 'type', 'level', 'required', 'filled'],
  strings: ['', 'HOST-ARCH', 'Shell', 'Doors', 'Single door', 'D1', '1ST-FLR', 'LINK-STRUCT.rvt', 'Walls', 'Basic Wall', 'Core'],
  elements: [
    [100, 1, 2, 3, 4, 5, 6, 0b011, 0b011],   // doors: everything filled
    [101, 1, 2, 3, 4, 5, 6, 0b011, 0b001],   // half
    [102, 1, 2, 3, 4, 5, 0, 0b111, 0b000],   // nothing; no level
    [300, 7, 0, 8, 9, 10, 0, 0b100, 0b100],  // linked wall
    [999, 1, 2, 3, 4, 5, 6, 0b001, 0b000],   // not in the model
  ],
};
assert.ok(OB.parse(JSON.stringify(R)).data, 'a results file parses');
assert.match(OB.parse('{"format":"openbep-compliance-series"}').error, /series file/);
assert.match(OB.parse('{"format":"openbep-model-snapshot"}').error, /snapshot/);
assert.match(OB.parse('nope').error, /not JSON/);
assert.deepStrictEqual([0, 1, 2, 3, 4].map(i => OB.stateOf(R, i, OB.allMask(R))), ['ok', 'part', 'bad', 'ok', 'bad']);
assert.strictEqual(OB.stateOf(R, 3, 1), 'none', 'a check not asked of an element leaves it out');
const sm = OB.summary(R, OB.allMask(R));
assert.deepStrictEqual([sm.elements, sm.required, sm.filled, sm.missing], [5, 9, 4, 5]);
const byCat = OB.groups(R, 'category', OB.allMask(R));
assert.deepStrictEqual(byCat.map(g => [g.name, g.elements, g.missing]), [['Doors', 4, 5], ['Walls', 1, 0]], 'worst group first');
assert.deepStrictEqual(OB.checks(R).map(c => [c.label, c.required, c.filled]), [['Mark', 4, 2], ['Fire rating', 3, 1], ['Assembly code', 2, 1]]);
assert.strictEqual(OB.matchKey('LINK-STRUCT.rvt', 300), OB.matchKey('link-struct', 300), 'document titles match with or without .rvt');
const csv = OB.toCsv(R).replace(/^\uFEFF/, '').trim().split('\r\n');
assert.strictEqual(csv.length, 6);
assert.strictEqual(csv[0], 'ElementId,Model,Workset,Category,Family,Type,Level,Required values,Filled values,Compliance %,State,Missing');
assert.strictEqual(csv[2], '101,HOST-ARCH,Shell,Doors,Single door,D1,1ST-FLR,2,1,50.0,Half or more filled,Fire rating');
assert.strictEqual(csv[3], '102,HOST-ARCH,Shell,Doors,Single door,D1,,3,0,0.0,Less than half filled,Mark; Fire rating; Assembly code');
console.log('results logic: OK');

// ---- 2. The page, in a stand-in VIM Flex.
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('page: skipped (no playwright)'); process.exit(0); }
const MOCK_DS = `
const el = (host, tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; host && host.append(e); return e; };
export function createPanel(host, o) { const head = el(host, 'header'); el(head, 'b', 'title', o.title); const sub = el(head, 'span', 'sub', o.subtitle);
  const actions = el(head, 'div', 'actions'); const body = el(host, 'div', 'body'); return { el: host, body, actions, setSubtitle: t => sub.textContent = t, setTitle() {} }; }
export function createButton(host, o) { const b = el(host, 'button', 'btn', o.label); b.onclick = o.onClick; return { el: b }; }
export function createEmpty(host, o) { const d = el(host, 'div', 'empty'); el(d, 'b', null, o.title); el(d, 'p', null, o.hint); if (o.action) createButton(d, o.action); return { el: d }; }
export function createLabel(host, o) { return { el: el(host, 'span', 'label ' + (o.variant || ''), o.text) }; }
export function createStat(host, o) { const d = el(host, 'div', 'stat'); d.dataset.label = o.label; el(d, 'span', 'v', o.value); return { el: d }; }
export function createBanner(host, o) { return { el: el(host, 'div', 'banner ' + o.tone, o.text) }; }
export function createLegend(host, o) { const d = el(host, 'div', 'legend'); o.rows.forEach((r, i) => { const b = el(d, 'button', 'lg', r.label + ' ' + r.count); b.onclick = () => o.onActivate(r, i); }); return { el: d }; }
export function createField(host, o) { const d = el(host, 'label', 'field'); el(d, 'span', null, o.label); return { el: d, body: el(d, 'div') }; }
export function createSelect(host, o) { const s = el(host, 'select', 'select'); for (const x of o.options) { const op = el(s, 'option', null, x.label); op.value = x.id; } s.value = o.value; s.onchange = () => o.onChange(s.value); return { el: s }; }
export function createTable(host, o) { const t = el(host, 'table', 'table'); const h = el(t, 'tr'); o.columns.forEach(c => el(h, 'th', null, c.label));
  for (const r of o.rows) { const tr = el(t, 'tr', 'row'); o.columns.forEach(c => el(tr, 'td', null, c.format ? c.format(r[c.id]) : String(r[c.id]))); tr.onclick = () => o.onSelect([r]); } return { el: t }; }`;
const MOCK_WIDGETS = `
export const SplitLeftRight = o => o;
export function createLayout(body, o) { const v = document.createElement('div'); v.id = 'viewport'; body.append(v); return { viewport: v }; }
export function createWorkflowShell(o) { window.__shell = o; setTimeout(() => o.onModelLoaded({ id: 'vp0' }), 0); return { setStatus: t => { window.__status = t; } }; }`;
// The loaded model: element index -> Revit id and document. Index 7 is the same door twice (a .vim can carry both).
const MODEL = [[0, 100, 'HOST-ARCH'], [1, 101, 'HOST-ARCH'], [2, 102, 'HOST-ARCH'], [3, 300, 'LINK-STRUCT'], [4, 90, 'HOST-ARCH'], [7, 100, 'HOST-ARCH']];
const MOCK_FLEX = `
(() => { const log = window.__log = { colors: [], selection: [], frames: 0, saved: [], queries: [] }, store = {};
  const table = (cols) => { const names = Object.keys(cols), n = cols[names[0]].length;
    return { rowCount: n, column: k => cols[k] && { get: i => cols[k][i], getNumber: i => Number(cols[k][i]) } }; };
  window.VimFlex = {
    data: { query: async (sql, opts) => { log.queries.push([sql, opts && opts.params]);
      if (/read_text/.test(sql)) { if (opts.params[0] !== 'C:/Users/me/Downloads/results.json') throw new Error('bad path ' + opts.params[0]); return table({ content: [window.__file] }); }
      if (/FROM Elements e LEFT JOIN BimDocuments/.test(sql)) { const M = ${JSON.stringify(MODEL)}; return table({ ix: M.map(m => m[0]), id: M.map(m => BigInt(m[1])), doc: M.map(m => m[2]) }); }
      throw new Error('unexpected SQL ' + sql); } },
    scene: { colors: { set: async (b, o) => { log.colors.push({ b, o }); return 0; }, clear: async o => { log.colors.push({ clear: o }); } },
      selection: { setElements: async o => { log.selection.push(o.elements); return { count: o.elements.length }; } },
      camera: { frameSelection: async () => { log.frames++; } } },
    app: { pickFile: async f => { log.pick = f; return 'C:\\\\Users\\\\me\\\\Downloads\\\\results.json'; }, saveTextFile: async o => { log.saved.push(o); return 'C:/out.csv'; } },
    project: { data: { set: async (k, v) => { store[k] = v; }, get: async k => store[k] } },
    mcp: { registerTool: async (d, h) => { window.__tool = { d, h }; return () => {}; } },
  }; })();`;

(async () => {
  const dir = path.join(root, 'vim-flex/OpenBEP');
  const page0 = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/vimflex:\/\/shell\//g, '/mock/');
  const srv = http.createServer((q, s) => {
    const u = q.url.split('?')[0], send = (type, body) => { s.writeHead(200, { 'content-type': type }); s.end(body); };
    if (u === '/' || u === '/index.html') return send('text/html', page0.replace('<script src="openbep-flex.js">', '<script src="/mock/flex.js"></script><script src="openbep-flex.js">'));
    if (u === '/mock/flex.js') return send('text/javascript', MOCK_FLEX);
    if (u === '/mock/components/ds/ds.js') return send('text/javascript', MOCK_DS);
    if (u === '/mock/components/widgets.js') return send('text/javascript', MOCK_WIDGETS);
    if (u === '/mock/ds.css') return send('text/css', '');
    if (u === '/openbep-flex.js') return send('text/javascript', fs.readFileSync(path.join(dir, 'openbep-flex.js')));
    s.writeHead(404); s.end();
  }).listen(0);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(f => { window.__file = f; }, JSON.stringify(R));
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    await page.waitForSelector('.empty');
    assert.match(await page.textContent('.empty'), /No OpenBEP results open/);
    await page.click('.empty .btn');   // Open results…
    await page.waitForSelector('.stat');
    const log = () => page.evaluate(() => window.__log);
    let L = await log();
    assert.deepStrictEqual(L.pick, { extension: 'json', formatName: 'OpenBEP results' });
    const paint = L.colors.at(-1);
    assert.strictEqual(paint.o.group, 'openbep');
    const by = Object.fromEntries(paint.b.map(b => [b.color.join(','), b.elements.sort((a, b) => a - b)]));
    assert.deepStrictEqual(by[OB.COLOURS.ok.join(',')], [0, 3, 7], 'green: the filled door (both copies) and the linked wall (title without .rvt)');
    assert.deepStrictEqual(by[OB.COLOURS.part.join(',')], [1]);
    assert.deepStrictEqual(by[OB.COLOURS.bad.join(',')], [2]);
    const stats = await page.$$eval('.stat', s => Object.fromEntries(s.map(x => [x.dataset.label, x.querySelector('.v').textContent])));
    assert.deepStrictEqual(stats, { 'Required values filled': '44.4', 'Elements checked': '5', 'Values missing': '5', 'Not in this model': '1' });
    assert.match(await page.textContent('.banner'), /1 elements of the results are not in this model/);
    // A category row selects its elements in 3D; a check row selects the elements missing that check.
    await page.click('table.table:nth-of-type(1) tr.row >> text=Doors');
    L = await log();
    assert.deepStrictEqual(L.selection.at(-1).sort((a, b) => a - b), [0, 1, 2, 7]);
    assert.strictEqual(L.frames, 1);
    await page.click('tr.row >> text=Fire rating');
    assert.deepStrictEqual((await log()).selection.at(-1).sort((a, b) => a - b), [1, 2]);
    // One check at a time: the colours follow it.
    await page.selectOption('select >> nth=0', '2');
    await page.waitForFunction(() => window.__log.colors.length >= 2);
    const p2 = (await log()).colors.at(-1).b.map(b => [b.color.join(','), b.elements.sort((a, b) => a - b)]);
    assert.deepStrictEqual(p2, [[OB.COLOURS.ok.join(','), [3]], [OB.COLOURS.bad.join(','), [2]]]);
    await page.selectOption('select >> nth=0', 'all');
    await page.selectOption('select >> nth=1', 'level');
    assert.match(await page.textContent('table.table'), /1ST-FLR/);
    // CSV and the MCP tool.
    await page.click('button >> text=Export CSV…');
    L = await log();
    assert.strictEqual(L.saved[0].ext, 'csv');
    assert.match(L.saved[0].defaultName, /^Test, _school_ OpenBEP compliance 2026-12-24\.csv$/);
    assert.strictEqual(L.saved[0].content, OB.toCsv(R));
    const tool = await page.evaluate(async () => ({ name: window.__tool.d.name, r: await window.__tool.h({ groupBy: 'model' }) }));
    assert.strictEqual(tool.name, 'openbep_compliance');
    assert.strictEqual(tool.r.filledPct, 44.4);
    assert.strictEqual(tool.r.notInLoadedModel, 1);
    assert.deepStrictEqual(tool.r.groups.map(g => g.name), ['HOST-ARCH', 'LINK-STRUCT.rvt']);
    const vx = JSON.parse(fs.readFileSync(path.join(dir, 'OpenBEP.vxwf'), 'utf8'));
    assert.deepStrictEqual(vx.mcpTools.map(t => t.name), ['openbep_compliance'], 'the manifest declares the tool the page answers');
    // A wrong file says what to do.
    await page.evaluate(() => { window.__file = '{"format":"openbep-compliance-series"}'; });
    await page.click('button >> text=Open results…');
    await page.waitForSelector('.empty');
    assert.match(await page.textContent('.empty'), /series file/);
    assert.deepStrictEqual(errors, []);
    console.log('page in a stand-in VIM Flex: OK');
  } finally { await browser.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
