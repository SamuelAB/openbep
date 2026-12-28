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
        if (!project) assert.ok(await p.$eval('#history', e => e.hidden), what + ': one version, so no chart');
        assert.match(tabs, /BIM Execution Plan[\d.]+ %/, what + ': the plan tab shows a share');
        assert.match(tabs, /Building code([\d,]+ (failed|undecided)|None failed)/, what + ': the code tab shows a count');
        assert.match(await text('#panel'), /values filled on [\d,]+ elements/);
        assert.strictEqual(await p.$$eval('#milestones > button:not([data-kind])', l => l.length), D.milestones.length, what + ': one button per milestone');
        // The plans are cut from the model in the page: the ground floor first, with its rooms.
        await p.waitForSelector('#plan .cv-room', { state: 'attached' });
        assert.match(await text('#plan .cv-levels [aria-pressed="true"]'), /Ground/, what + ': opens on the ground floor');
        assert.strictEqual(await p.$$eval('#panel [data-by="rooms"]', l => l.length), project ? 1 : 0, what + ': a Rooms list only when the plan lists rooms');
        if (project) {
          // Required rooms: the garbage room nobody modelled, and from Final design 90% the bedroom without a fire alarm device.
          await p.click('#panel [data-by="rooms"]'); let R = await text('#panel'); assert.match(R, /92 of 93 required rooms found/); assert.match(R, /Missing from the model ARCH ?Garbage room/); assert.ok(!/Short of/.test(R)); assert.match(R, /no room areas/);
          const ms0 = await p.$eval('#milestones [data-ms][aria-pressed="true"]', e => e.dataset.ms); await p.click('#milestones > [data-ms="2"]:not([data-kind])');
          R = await text('#panel'); assert.match(R, /Short of fire alarm devices ELEC ?204-3 Bedroom 1/); if (process.env.SHOT_ROOMS) await p.locator('#panel').screenshot({ path: process.env.SHOT_ROOMS + name + '.png' });
          await p.click('#panel .cv-row[data-el]'); assert.match(await text('#panel h2'), /Room|Bedroom/); await p.click('#panel [data-back]'); assert.match(await text('#panel'), /required rooms found/);
          await p.click('#history [data-v="0"]'); assert.match(await text('#panel'), /latest version only/); await p.click(`#history [data-v="${D.versions.length - 1}"]`);
          await p.click('#panel [data-by="next"]'); await p.click(`#milestones > [data-ms="${ms0}"]:not([data-kind])`);
          // Versions: the chart opens on the latest, every count matches what was stored, and a step moves every part of the page.
          const V = D.versions, n1 = V.length, at = async () => (await p.textContent('#history .cv-hread')).replace(/\s+/g, ' ');
          assert.strictEqual(await p.$$eval('#history [data-v]', l => l.length), n1); assert.match(await at(), new RegExp('Latest of ' + n1 + ' versions'));
          const latest = await text('#tabs');
          for (const i of [3, 0]) { await p.click(`#history [data-v="${i}"]`); const [a, b] = V[i].counts[1], w = await text('#tabs');
            assert.match(await at(), new RegExp(`Version ${i + 1} of ${n1}`)); assert.ok(w.includes((100 * a / b).toFixed(1)) && w.includes('of ' + b.toLocaleString('en-CA') + ' values'), what + ': version ' + (i + 1) + ' shows its own share');
            assert.ok(w.includes((V[i].code.fail || 0) + ' failed'), 'and its own code count'); assert.ok(!/late/.test(w), 'nothing was late before the first milestone');
            assert.strictEqual(await p.$eval('#sub', e => /September|October/.test(e.textContent)), true); }
          assert.ok(await p.$$eval('#plan .cv-gone', l => l.length) > 0, 'what the first version did not have is off the floor plan');
          assert.ok((await text('#legend')).includes('Not modelled yet, so not shown' + V[0].gone.length.toLocaleString('en-CA')));
          await p.click('[data-mode="code"]'); assert.match(await text('#panel'), /Only the counts are kept/); await p.click('#panel [data-latest]'); await p.click('[data-mode="bep"]');
          assert.strictEqual(await text('#tabs'), latest, 'back to the latest version, nothing changed'); assert.strictEqual(await p.$$eval('#plan .cv-gone', l => l.length), 0);
          await p.click('#history [data-v="4"]'); await p.click('#panel [data-by="versions"]'); assert.match(await text('#panel'), /emptied since Oct 30.*Emptied since then/);
          await p.click('#panel [data-diff="0"]'); assert.strictEqual(await p.getAttribute('#panel [data-diff="0"]', 'aria-pressed'), 'true'); await p.click('#scope [data-clear]');
          await p.click('#panel [data-by="next"]'); await p.click('#history [data-v="' + (n1 - 1) + '"]');
          // A click on the plan outlines the element and leaves every colour as it was; opened from a list, it stands alone.
          if (name === 'desktop') { const look = () => p.$$eval('#plan .cv-world path', l => l.map(e => e.dataset.k + ' ' + e.getAttribute('class').replace(' cv-sel', '')).sort().join());
            const before = await look(), k = await p.$eval('#plan .cv-cut', e => e.dataset.k); await p.$eval(`#plan [data-k="${k}"]`, e => { const o = { bubbles: true, pointerId: 1 }, s = e.ownerSVGElement; s.setPointerCapture = () => {}; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); });
            assert.strictEqual(await p.$eval('#plan .cv-sel', e => e.dataset.k), k); assert.strictEqual(await look(), before, 'a click changes no colour'); await p.click('#panel [data-back]'); }
          // Light unless someone asks for dark, also on a phone in dark mode.
          await p.emulateMedia({ colorScheme: 'dark' }); const bg = () => p.evaluate(() => getComputedStyle(document.querySelector('header')).backgroundColor); assert.strictEqual(await bg(), 'rgb(255, 255, 255)');
          await p.click('#theme'); assert.notStrictEqual(await bg(), 'rgb(255, 255, 255)'); await p.click('#theme');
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
      assert.deepStrictEqual(shown, name === 'phone' ? ['none', 'block', 7] : ['block', 'none', 7], name + ': demo or picture, and the seven pictures');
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
