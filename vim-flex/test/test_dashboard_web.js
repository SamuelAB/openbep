// The Compliance dashboard's web page (docs/compliance-dashboard/web/site/): its results and panel, at desktop and
// phone width, without the 3D viewer (its CDN scripts are blocked here, as in the other page tests).
// Usage: node vim-flex/test/test_dashboard_web.js   (needs Playwright + Chromium)
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert');
const { chromium } = require('playwright');
const dir = path.resolve(__dirname, '..', '..', 'docs/compliance-dashboard/web/site');
const D = JSON.parse(fs.readFileSync(path.join(dir, 'data.json'), 'utf8'));
assert.ok(D.milestones && D.milestones.length && D.elements && D.elements.length, 'data.json has milestones and elements');
const type = f => ({ '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html' })[path.extname(f)] || 'application/octet-stream';
const srv = http.createServer((q, s) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dir) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': type(f) }); s.end(fs.readFileSync(f));
}).listen(0);
(async () => {
  const b = await chromium.launch();
  try {
    for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
      const p = await b.newPage({ viewport: vp }), errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.route(/^https:/, r => r.abort());
      await p.goto(`http://127.0.0.1:${srv.address().port}/`);
      await p.waitForFunction(() => document.querySelector('#tabs') && /BIM Execution Plan/.test(document.querySelector('#tabs').textContent));
      const tabs = (await p.textContent('#tabs')).replace(/\s+/g, ' ');
      assert.match(tabs, /BIM Execution Plan[\d.]+ %/, name + ': the plan tab shows a share');
      assert.match(tabs, /Building code\d+ failed/, name + ': the code tab shows a count');
      assert.match(await p.textContent('#panel'), /values filled on \d+ elements/);
      assert.strictEqual(await p.$$eval('#milestones button', l => l.length), D.milestones.length, name + ': one button per milestone');
      // Category list, then one category: its parameters to fill and its elements.
      await p.click('#panel [data-by="category"]');
      await p.click('#panel [data-pick] >> nth=0');
      assert.match(await p.textContent('#panel'), /Parameters to fill|Everything is filled/);
      await p.click('#panel [data-el] >> nth=0');
      assert.match(await p.textContent('#panel'), /Over time|The plan asks nothing/);
      await p.click('#tabs [data-mode="code"]');
      assert.match(await p.textContent('#panel'), /Building code: \d+ check|No automated code rule/, name + ': the element page shows its code checks first');
      await p.click('#panel [data-back]');
      assert.match(await p.textContent('#panel'), /National Building Code of Canada 2020, Part 9/);
      const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(w[0] <= w[1] + 1, `${name}: page wider than the screen (${w[0]} > ${w[1]})`);
      assert.deepStrictEqual(errs.filter(e => !/React is not defined/.test(e)), [], name + ': no page error besides the blocked viewer');
      await p.close();
    }
    console.log('compliance dashboard web page: OK');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
