#!/usr/bin/env node
/* Social preview cards (Open Graph images) for openbep.com.

   Usage:  node assets/og/build_og.js            builds every card
           node assets/og/build_og.js why lod    builds only the cards whose name starts with one of the words

   One 1200x630 PNG per main page and language, written next to this script as <page>-<lang>.png.
   Each card shows the wordmark, the page's own <h1> (read from the page, so a reworded title only
   needs a rebuild) and a still of the page's own illustration (light theme, reduced motion, so the
   animation rests on its final frame).

   Needs Playwright with Chromium (`npm i playwright`, or NODE_PATH pointing at a global install).
   Fonts: Archivo and IBM Plex Sans come from Google Fonts like on the site; Japanese uses
   Noto Sans JP from Google Fonts, or an installed Japanese font (IPAPGothic, Noto Sans CJK JP...).
   The script stops if the Japanese title would render as empty boxes.
   Files are made smaller with pngquant when it is installed, else with Python's Pillow, else left as is. */
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = __dirname;
const W = 1200, H = 630;
const BRAND = { en: 'OpenBEP', fr: 'PGB ouvert', ja: 'OpenBEP' };

/* name: output file name without .png; url: page path; ill: CSS selector of the illustration (the first match
   is used, or the nth with n); frame: false when the still already carries its own cards. */
const CARDS = [
  { name: 'home-en', lang: 'en', url: '', ill: 'svg.scene' },
  { name: 'home-fr', lang: 'fr', url: 'fr/', ill: 'svg.scene' },
  { name: 'home-ja', lang: 'ja', url: 'ja/', ill: 'svg.scene' },
  { name: 'why-en', lang: 'en', url: 'why/', ill: '.why-ill' },
  { name: 'why-fr', lang: 'fr', url: 'why/fr/', ill: '.why-ill' },
  { name: 'why-ja', lang: 'ja', url: 'why/ja/', ill: '.why-ill' },
  { name: 'formats-en', lang: 'en', url: 'formats/', ill: '.fmt-ill' },
  { name: 'formats-fr', lang: 'fr', url: 'formats/fr/', ill: '.fmt-ill' },
  { name: 'formats-ja', lang: 'ja', url: 'formats/ja/', ill: '.fmt-ill' },
  { name: 'one-model-en', lang: 'en', url: 'one-model/', ill: '.om-ill' },
  { name: 'lod-en', lang: 'en', url: 'lod/', ill: '.lod-ills', frame: false },
  { name: 'names-en', lang: 'en', url: 'names/', ill: '.nm-ill' },
  { name: 'names-fr', lang: 'fr', url: 'names/fr/', ill: '.nm-ill' },
  { name: 'compliance-en', lang: 'en', url: 'compliance/', ill: '.cmp-ill' },
  { name: 'montreal-en', lang: 'en', url: 'montreal/', ill: '.mtl-ill', wide: true },
  { name: 'montreal-fr', lang: 'fr', url: 'montreal/fr/', ill: '.mtl-ill', wide: true },
  { name: 'montreal-requirements-en', lang: 'en', url: 'montreal/requirements/', ill: '.mtlr-ill svg' },
  { name: 'montreal-requirements-fr', lang: 'fr', url: 'montreal/requirements/fr/', ill: '.mtlr-ill svg' },
  { name: 'training-en', lang: 'en', url: 'training/', ill: '.trn-ill' },
  /* The Builder has no drawing of its own: its card uses the "BIM uses become a BEP" still of the training page. */
  { name: 'bep-builder-en', lang: 'en', url: 'app/bep-builder.html', illUrl: 'training/', ill: '.trn-ill', n: 1 },
  { name: 'scorecard-en', lang: 'en', url: 'app/scorecard.html', ill: '.sc-ill' },
];

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.csv': 'text/csv' };

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* The site's own font files (assets/fonts), never Google Fonts. Japanese titles use a font
   installed on the computer (fonts-noto-cjk or fonts-ipafont), checked by hasGlyphs below. */
let FONT_BASE = '';
const fontFaces = () => fs.readFileSync(path.join(ROOT, 'assets/fonts/fonts.css'), 'utf8')
  .replace(/url\(([^)]+)\)/g, (m, f) => 'url(' + FONT_BASE + 'assets/fonts/' + f + ')');

/* The card. Same palette and type as the site (why/why.css, light theme). */
function template(c, title, img, ratio) {
  const ja = c.lang === 'ja';
  return `<!doctype html><html lang="${c.lang}"><head><meta charset="utf-8">
<style>${fontFaces()}</style>
<style>
:root{--bg:#F3F5F2;--surface:#FFFFFF;--ink:#14201D;--muted:#5A6662;--line:#D5DBD5;--accent:#1C55C9;--accent-soft:#E3EBFB}
*{box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{background:var(--bg);color:var(--ink);font-family:"IBM Plex Sans",system-ui,sans-serif;position:relative}
.grid{position:absolute;inset:0;width:100%;height:100%}
.grid path{fill:none;stroke:var(--line);stroke-width:1;opacity:.55}
.edge{position:absolute;left:0;top:0;bottom:0;width:10px;background:var(--accent)}
.txt{position:absolute;left:60px;top:54px;bottom:54px;width:${c.wide ? 430 : 400}px;display:flex;flex-direction:column}
.brand{font-family:"Archivo","Helvetica Neue",Arial,sans-serif;font-weight:700;font-size:30px;letter-spacing:-.01em;display:flex;align-items:center;gap:12px}
.brand i{width:14px;height:14px;border-radius:3px;background:var(--accent);display:block}
.mid{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:0}
h1{margin:0;font-family:"Archivo","Noto Sans CJK JP","IPAPGothic","Hiragino Sans","Yu Gothic",sans-serif;font-weight:700;
  font-size:60px;line-height:1.1;letter-spacing:-.02em;text-wrap:balance;overflow-wrap:break-word}
html[lang=ja] h1{line-height:1.28;letter-spacing:0;line-break:strict}
h1 span{display:inline-block}
.rule{width:64px;height:5px;border-radius:3px;background:var(--accent);margin-top:26px}
.site{font-size:20px;font-weight:500;color:var(--muted)}
.pic{position:absolute;right:52px;top:0;bottom:0;width:${c.wide ? 620 : 652}px;display:flex;align-items:center;justify-content:center}
.pic img{display:block;width:100%;height:auto;max-height:${H - 108}px;object-fit:contain}
.pic.frame img{border:1px solid var(--line);border-radius:16px;background:var(--surface);box-shadow:0 1px 0 rgba(20,32,29,.04),0 18px 40px -18px rgba(20,32,29,.28)}
</style></head><body>
<svg class="grid" aria-hidden="true"><defs><pattern id="g" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30"/></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>
<div class="edge"></div>
<div class="txt"><div class="brand"><i></i>${esc(BRAND[c.lang])}</div>
<div class="mid"><h1>${esc(title)}</h1><div class="rule"></div></div>
<div class="site">openbep.com</div></div>
<div class="pic${c.frame === false ? '' : ' frame'}"><img src="${img}" style="aspect-ratio:${ratio}" alt=""></div>
<script>
(function(){const h=document.querySelector('h1'),m=document.querySelector('.mid'),r=document.querySelector('.rule');let s=60;
  /* Japanese has no spaces: break lines after a comma when the title has one, else only between phrases
     (a word with the particles and punctuation that follow it). */
  const ja=document.documentElement.lang==='ja', txt=h.textContent;
  if(ja&&/\u3001./.test(txt)){h.textContent='';txt.split(/(?<=\u3001)/).forEach(t=>{const e=document.createElement('span');e.textContent=t;e.style.whiteSpace='nowrap';h.appendChild(e)})}
  else if(ja&&window.Intl&&Intl.Segmenter){const out=[];
    for(const g of new Intl.Segmenter('ja',{granularity:'word'}).segment(h.textContent)){
      if(out.length&&/^[\u3041-\u309F\u3001\u3002\uFF01\uFF1F\u300D\uFF09]+$/.test(g.segment)) out[out.length-1]+=g.segment; else out.push(g.segment)}
    h.textContent='';out.forEach(t=>{const e=document.createElement('span');e.textContent=t;h.appendChild(e)})}
  /* Largest title size that fits the column. */
  const fits=()=>h.offsetHeight+31+56<=m.clientHeight&&h.scrollWidth<=h.clientWidth+1&&[...h.children].every(e=>e.offsetWidth<=h.clientWidth);
  while(s>26&&!fits()){s-=2;h.style.fontSize=s+'px'}})();
</script></body></html>`;
}

/* True when every character of the text has a glyph in some font the browser picked (no empty boxes). */
async function hasGlyphs(page, text) {
  return page.evaluate(t => {
    const cv = document.createElement('canvas'), x = cv.getContext('2d');
    const draw = ch => { cv.width = 64; cv.height = 64; x.font = '48px ' + getComputedStyle(document.querySelector('h1')).fontFamily;
      x.textBaseline = 'top'; x.fillText(ch, 4, 4); return cv.toDataURL(); };
    const tofu = draw('￿'), blank = draw(' ');
    return [...new Set(t.replace(/\s/g, ''))].every(ch => { const d = draw(ch); return d !== tofu && d !== blank; });
  }, text);
}

function shrink(file) {
  const tmp = file + '.tmp.png';
  try {
    cp.execFileSync('pngquant', ['--force', '--strip', '--quality', '70-95', '--output', tmp, '256', file], { stdio: 'ignore' });
  } catch (e) {
    try {
      cp.execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\n' +
        'im.quantize(colors=256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(sys.argv[2],optimize=True)', file, tmp], { stdio: 'ignore' });
    } catch (e2) { return; }
  }
  if (fs.existsSync(tmp)) { if (fs.statSync(tmp).size < fs.statSync(file).size) fs.renameSync(tmp, file); else fs.unlinkSync(tmp); }
}

(async () => {
  const only = process.argv.slice(2);
  const todo = CARDS.filter(c => !only.length || only.some(o => c.name.startsWith(o)));
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port + '/';
  FONT_BASE = base;
  const browser = await chromium.launch();
  const shot = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
  const card = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'light' });
  let failed = 0;
  for (const c of todo) {
    const p = await shot.newPage();
    await p.goto(base + c.url, { waitUntil: 'load' });
    const title = (await p.locator('h1').first().innerText()).replace(/\s+/g, ' ').trim();
    if (c.illUrl) await p.goto(base + c.illUrl, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    const el = p.locator(c.ill).nth(c.n || 0);
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    const img = 'data:image/png;base64,' + (await el.screenshot({ type: 'png' })).toString('base64');
    await p.close();

    const q = await card.newPage();
    await q.setContent(template(c, title, img, (box.width / box.height).toFixed(4)), { waitUntil: 'load' });
    await q.evaluate(() => document.fonts.ready);
    await q.waitForTimeout(150);
    if (!(await hasGlyphs(q, title))) {
      console.error('STOP ' + c.name + ': no font has every character of "' + title + '" (install a Japanese font such as fonts-noto-cjk or fonts-ipafont)');
      failed++; await q.close(); continue;
    }
    const file = path.join(OUT, c.name + '.png');
    await q.screenshot({ path: file, type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
    await q.close();
    shrink(file);
    console.log(c.name + '.png  ' + Math.round(fs.statSync(file).size / 1024) + ' KB  "' + title + '"');
  }
  await browser.close(); srv.close();
  if (failed) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
