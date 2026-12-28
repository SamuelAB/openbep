// The Compliance workflow's own page (vim-flex/ComplianceDashboard/) in Chromium, against a stand-in for VIM Flex's page
// API that records what the page asks for: colours, isolation, selection, camera. The check itself is replaced by the
// results of the example project, because its SQL needs VIM Flex. The stand-in is not VIM Flex: a run there is the real test.
// Usage: node vim-flex/test/test_dashboard_flex.js   (needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), dir = path.join(root, 'vim-flex/ComplianceDashboard'), ex = path.join(root, 'docs/compliance-dashboard/web/site/harbour-street');
const FloorPlan = require(path.join(dir, 'floor-plan.js')), Firms = require(path.join(dir, 'firms.js')), W = JSON.parse(fs.readFileSync(path.join(root, 'docs/compliance-dashboard/harbour-street/firms.json'), 'utf8'));
assert.strictEqual(Firms.problem(W), '');
assert.match(Firms.problem({ format: 'x' }), /not a firms file/);
assert.match(Firms.problem({ ...W, models: [{ category: 'Walls', firm: 'NOBODY' }] }), /a firm it does not list/);
const code = e => (W.firms[Firms.firmOf(W, e)] || {}).code;
assert.deepStrictEqual([code({ category: 'Walls', type: 'FW1 - 250' }), code({ category: 'Walls', type: 'P1' }), code({ category: 'Ducts' }), code({ category: 'Toposolid' })], ['STRUCT', 'ARCH', 'MECH', undefined]);

const DS = `export function createButton(host, o) { const b = document.createElement('button'); b.className = 'ds-btn'; b.textContent = o.label; b.onclick = o.onClick; host.append(b); return { setDisabled: v => { b.disabled = v; }, setLabel: t => { b.textContent = t; } }; }`;
const WIDGETS = `export const SplitLeftRight = o => o, SplitTopBottom = o => o;
export function createLayout(body, o) { const v = document.createElement('div'); body.append(v); body.style.cssText = 'margin:0;height:900px;display:grid;grid-template:614px 286px/700px 440px';
  document.querySelector('#sidePane').style.gridArea = '1/2/3/3'; document.querySelector('#plan').style.gridArea = '1/1'; document.querySelector('#stripPane').style.gridArea = '2/1'; return { viewport: v }; }
export function createWorkflowShell(o) { window.__shell = o; setTimeout(() => o.onModelLoaded({ id: 'vp0' }, 'C:\\\\m\\\\model.vim'), 0); return {}; }`;
const CHECK = `export const readRequirementFile = t => ({ F: JSON.parse(t) });
export async function check({ F, W, say }) { say('Reading the model'); const D = await (await fetch('/ex/data.json')).json(), b = await (await fetch('/ex/model.vim')).arrayBuffer(), rev = {};
  for (const e of D.elements) rev[e[0]] = e[0]; for (const k of Object.keys(D.names)) rev[k] = +k;
  if (!W) { delete D.firms; D.elements = D.elements.map(e => e.slice(0, 5)); }
  return { ...D, rev, floors: D.floors.map(name => ({ name })), code: { ...D.code, place: D.code.name }, links: { read: FloorPlan.reader(b) } }; }`;
const FLEX = `(() => { const log = window.__log = { colors: [], sel: [], vis: [], frames: 0 }, on = {}; window.__on = on;
  window.VimFlex = { version: 44, vimFiles: { list: async () => [{}] }, app: { pickFile: async () => window.__path },
    data: { query: async sql => { const t = JSON.stringify(/firms/.test(sql) ? window.__firms : { plan: { name: 'Harbour Street' }, format: 'openbep-requirements' }); return { rowCount: 1, column: () => ({ get: () => t }) }; } },
    scene: { colors: { set: async g => { log.colors.push(g); }, clear: async () => {} }, selection: { setElements: async o => { log.sel.push(o.elements); }, clear: async () => { log.sel.push(null); }, onPick: f => { on.pick = f; }, onPickMiss: f => { on.miss = f; } },
      visibility: { showAll: async () => { log.vis.push('all'); }, set: async o => { log.vis.push(o.isolated.length); } }, camera: { frame: async () => { log.frames++; }, frameElements: async () => { log.frames++; } } } };
  const cut = setInterval(() => { if (!window.FloorPlan) return; clearInterval(cut); const b = FloorPlan.build; FloorPlan.build = o => { window.__key = o.key; return b({ ...o, key: 'id' }); }; }, 1); })();`;

// Level heights in another unit than feet, as some IFC converters write them, still give every floor.
async function levelUnits() {
  const raw = fs.readFileSync(path.join(ex, 'model.vim')), build = b => FloorPlan.build({ read: FloorPlan.reader(b), key: 'id' }), copy = () => raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const right = await build(copy()), list = p => p.floors.map(f => [f.name, f.shapes.length, f.rooms.length]); assert.strictEqual(right.units, 1); assert.strictEqual(right.floors.length, 5);
  for (const [unit, k] of [['metres', .3048], ['millimetres', 304.8], ['metres divided by 1,000', .0003048]]) {
    const b = copy(), read = FloorPlan.reader(b), en = await FloorPlan.dir(read, (await FloorPlan.dir(read, 0)).entities[0]), [at, n] = (await FloorPlan.dir(read, en['Vim.Level'][0]))['double:Elevation'], v = new DataView(b);
    for (let i = at; i < at + n; i += 8) v.setFloat64(i, v.getFloat64(i, true) * k, true);
    const p = await build(b); assert.notStrictEqual(p.units, 1); assert.deepStrictEqual(list(p), list(right), 'every floor when the heights are in ' + unit);
  }
}

(async () => {
  await levelUnits();
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/vimflex:\/\/shell\//g, '/mock/').replace('<script src="engine/reqeval.js">', '<script src="/mock/flex.js"></script><script src="engine/reqeval.js">');
  const js = t => ['text/javascript', t], fixed = { '/': ['text/html', html], '/mock/flex.js': js(FLEX), '/mock/ds.css': ['text/css', ':root{--stage-900:#0e141e;--stage-800:#161e2b;--hairline:#27324a;--text-100:#f2f5f9;--text-200:#b3bece;--text-300:#8794a8;--text-400:#56647a;--vim-cyan:#3bb0e8;--vim-cyan-tint:#10293a;--ds-fs-body:14px;--ds-space-3:10px;--ds-space-4:16px;--font-body:sans-serif}'], '/mock/components/widgets.js': js(WIDGETS), '/mock/components/ds/ds.js': js(DS), '/check.js': js(CHECK) };
  const srv = http.createServer((q, s) => { let u = q.url.split('?')[0]; if (u === '/app.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end(fs.readFileSync(path.join(dir, 'app.js'), 'utf8').replace(/vimflex:\/\/shell\//g, '/mock/')); }
    if (fixed[u]) { s.writeHead(200, { 'content-type': fixed[u][0] }); return s.end(fixed[u][1]); }
    const f = u.startsWith('/ex/') ? path.join(ex, u.slice(4)) : path.join(dir, u); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': /\.js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1140, height: 900 } }), errs = []; p.setDefaultTimeout(15000); await p.clock.setFixedTime('2026-12-27T12:00:00'); p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(w => { window.__firms = w; window.__path = 'C:/m/requirements.json'; }, W);
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    const text = async s => (await p.textContent(s)).replace(/\s+/g, ' '), log = () => p.evaluate(() => window.__log);
    await p.waitForSelector('.ds-btn:not([disabled])'); assert.match(await text('#start'), /Requirement file \(JSON\)/);
    await p.click('.ds-btn'); await p.waitForSelector('#panel h2'); await p.waitForSelector('#plan .cv-room', { state: 'attached' });
    assert.strictEqual(await p.evaluate(() => window.__key), 'index', 'in VIM Flex an element is its index');
    assert.match(await text('#tabs'), /BIM Execution Plan[\d.]+ %/); assert.ok(!await p.$('#milestones [data-kind="firm"]'), 'no firm rows without a firms file');
    let L = await log(); const met = L.colors.at(-1).find(g => g.color[3] < 255);
    assert.ok(met && met.elements.length > 200 && L.colors.at(-1).some(g => g.color.join() === '199,102,174,255'), 'what meets the target is see-through; what is late and the steps short of the target are not'); assert.strictEqual(L.vis.at(-1), 'all');
    assert.ok(L.frames > 0, 'the building is framed when the results open');
    // the firms file adds who
    await p.evaluate(() => { window.__path = 'C:/m/firms.json'; }); await p.click('.ds-btn'); await p.waitForSelector('#milestones [data-kind="firm"]');
    assert.match(await text('#panel'), /Every firm is late/);
    await p.click('#milestones [data-pick="MECH"][data-ms="1"]'); await p.waitForTimeout(550); L = await log(); assert.strictEqual(L.vis.at(-1), 355, 'the firm\'s elements are isolated'); assert.ok(L.frames > 0);
    // a click in 3D opens the element, a click beside it goes back; neither moves the camera, hides anything or changes a colour
    const f0 = L.frames, c0 = JSON.stringify(L.colors.at(-1)); await p.evaluate(() => window.__on.pick({ element: 100105, viewportId: 'vp0' })); assert.match(await text('#panel'), /Revit ID ?100105/);
    await p.waitForTimeout(550); L = await log(); assert.deepStrictEqual(L.sel.at(-1), [100105]); assert.strictEqual(L.vis.at(-1), 355); assert.strictEqual(L.frames, f0); assert.strictEqual(JSON.stringify(L.colors.at(-1)), c0);
    await p.evaluate(() => window.__on.miss()); assert.match(await text('#panel h2'), /MECH/);
    // the building code tab says what to do about a failed check
    await p.click('#tabs [data-mode="code"]'); await p.click('#panel [data-open]'); assert.match(await text('#panel .cv-fix'), /Place a smoke alarm/); if (process.env.SHOT_CODE) await p.screenshot({ path: process.env.SHOT_CODE });
    await p.click('#tabs [data-mode="bep"]'); await p.click('#milestones [data-pick="MECH"][data-ms="1"]');
    await p.click('#clear'); await p.waitForTimeout(550); L = await log(); assert.strictEqual(L.vis.at(-1), 'all');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await p.evaluate(() => window.__shell.onModelEmpty()); assert.match(await text('#start'), /Open a model first/); assert.strictEqual(await text('#milestones'), '');
    assert.deepStrictEqual(errs, []); console.log('compliance workflow page in a stand-in VIM Flex: OK');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
