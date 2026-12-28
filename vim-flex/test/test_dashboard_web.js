// The Compliance dashboard's web page (docs/compliance-dashboard/web/site/): its results and panel, at desktop and
// phone width, without the 3D viewer (its CDN scripts are blocked here, as in the other page tests).
// Usage: node vim-flex/test/test_dashboard_web.js   (needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const { chromium } = require('playwright');
const repo = path.resolve(__dirname, '..', '..'), dir = path.join(repo, 'docs/compliance-dashboard/web/site');
const D = JSON.parse(fs.readFileSync(path.join(dir, 'data.json'), 'utf8'));
assert.ok(D.milestones && D.milestones.length && D.elements && D.elements.length, 'data.json has milestones and elements');
const type = f => ({ '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html' })[path.extname(f)] || 'application/octet-stream';
const srv = http.createServer((q, s) => {
  const f = path.join(repo, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(repo) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': type(f) }); s.end(fs.readFileSync(f));
}).listen(0);
(async () => {
  const b = await chromium.launch();
  try {
    for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
      for (const project of ['', 'harbour-street']) {
        const what = name + ', ' + (project || 'sample house'), p = await b.newPage({ viewport: vp }), errs = [];
        p.setDefaultTimeout(15000); await p.clock.setFixedTime('2026-12-27T12:00:00');
        p.on('pageerror', e => errs.push(e.message));
        await p.route(/^https:/, r => r.abort());
        await p.goto(`http://127.0.0.1:${srv.address().port}/docs/compliance-dashboard/web/site/${project ? '?project=' + project : ''}`);
        await p.waitForFunction(() => document.querySelector('#tabs') && /BIM Execution Plan/.test(document.querySelector('#tabs').textContent));
        const D = JSON.parse(fs.readFileSync(path.join(dir, project, 'data.json'), 'utf8')), text = async s => (await p.textContent(s)).replace(/\s+/g, ' ');
        const tabs = await text('#tabs');
        assert.match(tabs, /BIM Execution Plan[\d.]+ %/, what + ': the plan tab shows a share');
        assert.match(tabs, /Building code([\d,]+ (failed|undecided)|None failed)/, what + ': the code tab shows a count');
        assert.match(await text('#panel'), /values filled on [\d,]+ elements/);
        assert.strictEqual(await p.$$eval('#milestones > button:not([data-kind])', l => l.length), D.milestones.length, what + ': one button per milestone');
        // The plans are cut from the model in the page: the ground floor first, with its rooms.
        await p.waitForSelector('#plan .cv-room', { state: 'attached' });
        assert.match(await text('#plan .cv-levels [aria-pressed="true"]'), /Ground/, what + ': opens on the ground floor');
        if (project) {
          // Values due at a past milestone and still missing are late, and keep the next one from being met.
          const S0 = D.sets[D.milestones[0].set], n = Object.values(S0).flat().filter(x => x[1] !== 1).length;
          assert.match(await text('#panel'), /Every firm is late/);
          assert.match(await text('#panel'), new RegExp(n.toLocaleString('en-CA') + ' values due at Preliminary design 100% \\(Dec 11\\) are still missing.*Final design 50% is not met until they are filled'));
          assert.match(await text('#tabs'), new RegExp(n.toLocaleString('en-CA') + ' values late'));
          const again = async change => { const d = JSON.parse(JSON.stringify(D)); change(d); await p.route(/harbour-street\/data\.json/, r => r.fulfill({ json: d })); await p.reload(); await p.waitForSelector('#plan .cv-room', { state: 'attached' });
            const t = [await text('#panel'), await text('#tabs'), await text('#legend'), await text('#milestones')]; await p.unroute(/harbour-street\/data\.json/); return t; };
          let w = await again(d => { d.today = '2026-12-01'; }); assert.ok(!/late/i.test(w.join()), 'nothing is late before its date');
          const key = x => D.reqs[x[0]].param || D.reqs[x[0]].label, late = {}; for (const [id, r] of Object.entries(S0)) late[id] = new Set(r.filter(x => x[1] !== 1).map(key));
          w = await again(d => { for (const i of [0, 1]) { const m = d.milestones[i]; m.met = 0; for (const [id, r] of Object.entries(d.sets[m.set])) for (const x of r) { if (late[id] && late[id].has(key(x))) x[1] = 1; if (x[1] === 1) m.met++; } } });
          assert.ok(!/late/i.test(w.join()), 'nothing is late once it is filled'); assert.match(w[0], /The 50 % target is met/, 'then the next milestone can be met');
          await p.reload(); await p.waitForSelector('#plan .cv-room', { state: 'attached' });
          if (name === 'desktop') { await p.click('#milestones [data-kind="firm"][data-pick="MECH"][data-ms="1"]'); assert.match(await text('#panel h2'), /MECH, Mechanical engineer/); assert.match(await text('#panel'), /356 values are late/); await p.click('#panel [data-back]'); }
          await p.click('#panel [data-by="level"]');
          assert.strictEqual(await p.$$eval('.cv-section .cv-n', l => l.map(x => x.textContent).join()), 'Roof,Third floor,Second floor,Ground floor,Basement', 'levels stacked as built');
        }
        // Category list, then one category: its values to fill and its elements, grouped by type.
        await p.click('#panel [data-by="category"]');
        await p.click('#panel [data-pick] >> nth=0');
        assert.match(await text('#panel'), /Values missing, by parameter|Everything is filled/);
        if (await p.$('#panel [data-type]')) await p.click('#panel [data-type] >> nth=0');
        await p.click('#panel [data-el] >> nth=0');
        assert.match(await text('#panel'), /Over time|The plan asks nothing/);
        await p.click('#tabs [data-mode="code"]');
        assert.match(await text('#panel'), /Building code: \d+ check|No automated code rule/, what + ': the element page shows its code checks first');
        await p.click('#panel [data-back]');
        assert.match(await text('#panel'), /National Building Code of Canada 2020, Part 9/);
        if (project) assert.match(await text('#panel'), /A smoke alarm in every bedroom/, 'the bedroom left without an alarm is found');
        // What to do: on a failed check, on a missing fact, and apart when the check cannot read the fact at all.
        if (project) { await p.click('#panel [data-open]'); assert.match(await text('#panel .cv-fix'), /What to do ?Place a smoke alarm .* in this bedroom/); }
        if (await p.$('#panel [data-status="missing-info"][aria-pressed="false"]')) await p.click('#panel [data-status="missing-info"]');
        await p.click('#panel [data-fact="hallway_width"]'); assert.match(await text('#panel .cv-fix'), /What to do ?Fill in OB_Room_WidthClear on the room/);
        assert.strictEqual(await p.$$eval('#panel .cv-fix', l => l.length), 1, what + ': one fact open at a time');
        await p.click('#panel [data-fact="ceiling_height"]'); assert.match(await text('#panel .cv-fix'), /Check by hand: ceiling height\. The check cannot read this/);
        const free = D.code.results.filter(x => x.s === 'missing-info' && !x.a.some(i => D.code.todo[i].hand)).length, fill = new Set(D.code.results.filter(x => x.s === 'missing-info').flatMap(x => x.a).map(i => D.code.todo[i]).filter(t => !t.hand).map(t => t.fact)).size;
        assert.match(await text('#panel .cv-say'), new RegExp(`^${fill} things? to fill in the model and ${free} checks? can be decided$`), what + ': checks that wait on something no parameter gives are not promised');
        const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(w[0] <= w[1] + 1, `${what}: page wider than the screen (${w[0]} > ${w[1]})`);
        assert.deepStrictEqual(errs.filter(e => !/React is not defined/.test(e)), [], what + ': no page error besides the blocked viewer');
        await p.close();
      }
      const p = await b.newPage({ viewport: vp });
      await p.route(/^https:/, r => r.abort());
      // The page that presents it, openbep.com/compliance/vim-flex/: the live demo on a wide screen, its picture on a phone.
      await p.goto(`http://127.0.0.1:${srv.address().port}/compliance/vim-flex/`);
      const shown = await p.evaluate(() => [getComputedStyle(document.querySelector('.demo iframe')).display, getComputedStyle(document.querySelector('.demo .phone')).display, document.querySelectorAll('.feat img, .gal img').length]);
      assert.deepStrictEqual(shown, name === 'phone' ? ['none', 'block', 6] : ['block', 'none', 6], name + ': demo or picture, and the six pictures');
      for (const src of await p.$$eval('.feat img, .gal img, .demo img', l => l.map(i => i.getAttribute('src')))) assert.ok(fs.existsSync(path.join(repo, 'compliance/vim-flex', src)), 'picture exists: ' + src);
      for (const href of await p.$$eval('.acts a', l => l.map(a => decodeURIComponent(a.getAttribute('href')).replace(/^.*[?&]plan=\/([^&]*).*$/, '../../$1')))) assert.ok(fs.existsSync(path.join(repo, 'compliance/vim-flex', href)), 'file exists: ' + href);
      if (name === 'desktop') { await p.click('.pick button >> nth=1'); assert.ok(!/project=/.test(await p.getAttribute('.demo iframe', 'src')), 'the switch opens the small house'); }
      const w2 = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(w2[0] <= w2[1] + 1, `${name}: /compliance/vim-flex/ wider than the screen (${w2[0]} > ${w2[1]})`);
      await p.close();
    }
    console.log('compliance dashboard web page and /compliance/vim-flex/: OK');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
