// Links between pages keep the reader's language.
// Opens every site page in every language it exists in, collects every link to
// another OpenBEP page, and fails when a link sends the reader to another
// language although the target exists in the page's language (a French page
// linking to the English Why page, a Japanese page opening the Builder in English).
// A link to a page that has no version in that language may open the English page;
// those are listed as gaps, with the page and the link text. Links with hreflang
// (the language switch) and links that open a plan file in its own language
// (?plan=...&lang=) are deliberate and not checked.
// Two passes:
//  - with JavaScript off, for pages with one folder per language: what is written in
//    the file must already be right (search engines, slow phones, no-script readers);
//  - with JavaScript on, for every page, Builder steps included: links the page
//    builds itself, and pages that switch language in place (?lang=).
// Also checks that assets/langlinks.js lists every page and its languages.
// Usage: node translations/tools/lang_links.js [--gaps]   (needs Playwright + Chromium)
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const LANGS = ['en', 'fr', 'ja'];
const SKIP_DIRS = new Set(['.git', 'node_modules', 'tools', 'test', 'build', 'assets', 'translations', 'docs', 'revit-addin', 'shared-parameters', 'classifications', 'library']);

// The site, from the files: a folder with index.html is a page; its fr/ and ja/ subfolders are its
// translations. A page that loads translations/i18n.js (or the Builder) translates itself and reads ?lang=.
// Example plan sheets (examples/<plan>/) are each written in their plan's own language, like the plan file:
// links to them are left as they are, and their own links are checked in that language.
const SHEETS = [];
const isSheet = rel => /^examples\/(?!fr\/|ja\/)[^/]+\/$/.test(rel);
function sitePages() {
  const pages = {};
  const selfTranslating = f => /translations\/i18n\.js/.test(fs.readFileSync(f, 'utf8'));
  const walk = rel => {
    const dir = path.join(root, rel);
    const idx = path.join(dir, 'index.html');
    const only = /^(fr|ja)\/[^/]+\/$/.exec(rel); // a page written in one language only, inside that language's folder
    if (fs.existsSync(idx) && only) pages[rel] = { o: [only[1]] };
    else if (fs.existsSync(idx) && isSheet(rel)) SHEETS.push(rel);
    else if (fs.existsSync(idx) && !/(^|\/)(fr|ja)\/$/.test(rel)) {
      if (selfTranslating(idx)) pages[rel] = { q: LANGS.slice() };
      else pages[rel] = { f: ['en', ...['fr', 'ja'].filter(l => fs.existsSync(path.join(dir, l, 'index.html')))] };
    }
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory() || SKIP_DIRS.has(d.name) || d.name.startsWith('.')) continue;
      if (!rel && d.name === 'app') continue;
      walk(rel + d.name + '/');
    }
  };
  walk('');
  for (const f of fs.readdirSync(path.join(root, 'app'))) if (f.endsWith('.html')) pages['app/' + f] = { q: LANGS.slice() };
  return pages;
}
const PAGES = sitePages();
const fileUrl = rel => pathToFileURL(path.join(root, rel.endsWith('/') || rel === '' ? rel + 'index.html' : rel)).href;
const rootUrl = pathToFileURL(root + '/').href;

// Which page and language a link opens: [page, lang] ('' = the link does not say), or null when it is not a site page.
function opens(href) {
  let u; try { u = new URL(href); } catch (e) { return null; }
  let rel = null;
  if (u.protocol === 'file:' && u.href.startsWith(rootUrl)) rel = decodeURIComponent(u.pathname).slice(new URL(rootUrl).pathname.length);
  else if (/^(www\.)?openbep\.com$/.test(u.hostname)) rel = u.pathname.slice(1);
  if (rel === null) return null;
  rel = rel.replace(/(^|\/)index\.html$/, '$1');
  if (PAGES[rel]) return [rel, PAGES[rel].q ? (u.searchParams.get('lang') || '') : PAGES[rel].o ? PAGES[rel].o[0] : 'en'];
  const m = /^(.*?)(fr|ja|en)\/$/.exec(rel);
  if (m && PAGES[m[1]] && PAGES[m[1]].f) return [m[1], m[2]];
  return null;
}

const problems = [], gaps = new Map();
function check(where, lang, links, asWritten) {
  for (const a of links) {
    if (/^#/.test(a.raw)) continue; // a place on the same page
    const o = opens(a.href); if (!o) continue;
    const u = new URL(a.href);
    if (u.searchParams.get('plan') && u.searchParams.get('lang')) continue; // opens a plan file in the plan's own language
    // An English page as written may leave the language unset: assets/langlinks.js adds it in the browser.
    if (asWritten && lang === 'en' && o[1] === '') continue;
    if (PAGES[o[0]].o) continue; // a page in one language only opens in that language, from anywhere
    const [p, got] = o, have = PAGES[p].f || PAGES[p].q;
    const want = have.includes(lang) ? lang : 'en';
    const gap = () => gaps.set(`/${p} has no ${lang} version`, (gaps.get(`/${p} has no ${lang} version`) || new Set()).add(where));
    if (a.hreflang && a.hreflang === got) { if (!have.includes(lang)) gap(); continue; } // a deliberate language switch, or a card that says "in English"
    const text = a.text.replace(/\s+/g, ' ').trim().slice(0, 70) || a.raw;
    if (got !== want) problems.push(`${where}: "${text}" opens /${p} in ${got || 'no set language'}, should be ${want} (href ${a.raw})`);
    else if (want !== lang) gap();
  }
}
const collect = page => page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ href: a.href, raw: a.getAttribute('href'), hreflang: a.getAttribute('hreflang') || '', text: a.textContent })));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  // Pass 1: the files as written, for pages with a folder per language.
  const off = await browser.newContext({ javaScriptEnabled: false });
  const p1 = await off.newPage();
  for (const [p, P] of Object.entries(PAGES)) {
    if (!P.f) continue;
    for (const l of P.f) {
      const rel = p + (l === 'en' ? '' : l + '/');
      await p1.goto(fileUrl(rel));
      check(`/${rel} (as written)`, l, await collect(p1), true);
    }
  }
  await off.close();
  // Pass 2: every page and language with JavaScript on.
  const on = await browser.newContext();
  const page = await on.newPage();
  page.on('dialog', d => d.dismiss());
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  let listed = null;
  for (const [p, P] of Object.entries(PAGES)) {
    for (const l of (P.f || P.q || P.o)) {
      const url = P.o ? fileUrl(p) : P.f ? fileUrl(p + (l === 'en' ? '' : l + '/')) : fileUrl(p) + '?lang=' + l;
      await page.goto(url);
      await page.waitForTimeout(p.startsWith('app/') ? 600 : 250);
      const has = await page.evaluate(() => !!window.openbepLangLinks);
      if (!has) problems.push(`/${p} (${l}): does not load assets/langlinks.js`);
      else listed = listed || await page.evaluate(() => window.openbepLangLinks.pages);
      const real = await page.evaluate(() => (document.documentElement.lang || 'en').slice(0, 2));
      if (real !== l) problems.push(`/${p}?lang=${l}: page shows in ${real}`);
      check(P.o ? `/${p}` : P.f ? `/${p}${l === 'en' ? '' : l + '/'}` : `/${p} (${l})`, l, await collect(page));
      if (p === 'app/bep-builder.html') {
        // Every step of the school example, all sections open: links the Builder writes as it goes.
        await page.evaluate(() => localStorage.clear());
        await page.goto(url); await page.waitForTimeout(400);
        const ex = page.locator('[data-ex="school"]').first();
        if (await ex.count()) { await ex.click(); await page.waitForTimeout(250); }
        const steps = await page.locator('#steps [data-step]').count();
        for (let i = 1; i <= steps; i++) {
          await page.locator(`#steps [data-step="${i}"]`).click();
          await page.waitForTimeout(120);
          await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
          await page.waitForTimeout(150);
          check(`Builder step ${i} (${l})`, l, await collect(page));
        }
      }
    }
  }
  for (const rel of SHEETS) {
    await page.goto(fileUrl(rel)); await page.waitForTimeout(150);
    const l = await page.evaluate(() => (document.documentElement.lang || 'en').slice(0, 2));
    if (!await page.evaluate(() => !!window.openbepLangLinks)) problems.push(`/${rel}: does not load assets/langlinks.js`);
    check(`/${rel} (${l})`, l, await collect(page));
  }
  await browser.close();
  // assets/langlinks.js must know the same pages and languages as the files.
  const norm = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k].f ? 'f' : o[k].o ? 'o' : 'q', (o[k].f || o[k].q || o[k].o).slice().sort()]));
  if (listed && norm(listed) !== norm(PAGES)) {
    const a = new Set(Object.keys(PAGES)), b = new Set(Object.keys(listed));
    problems.push('assets/langlinks.js PAGES does not match the site. Pages in the repository: ' + norm(PAGES) + '\n  In langlinks.js: ' + norm(listed) +
      '\n  Missing from langlinks.js: ' + [...a].filter(k => !b.has(k)).join(', ') + '; not in the repository: ' + [...b].filter(k => !a.has(k)).join(', '));
  }
  const uniq = [...new Set(problems)];
  if (process.argv.includes('--gaps') || !uniq.length) {
    console.log(`Pages with no version in a language (links open the English page, marked "in English"): ${gaps.size}`);
    for (const [g, w] of [...gaps].sort()) console.log(`  ${g}: linked from ${[...w].map(x => x.replace(/ \(as written\)$/, '')).filter((x, i, s) => s.indexOf(x) === i).join(', ')}`);
  }
  if (errors.length) console.log('Page errors seen (not counted here):\n  ' + [...new Set(errors)].slice(0, 10).join('\n  '));
  if (uniq.length) {
    console.error(`${uniq.length} link(s) open another language:`);
    for (const x of uniq) console.error('  ' + x);
    process.exit(1);
  }
  console.log(`OK: every link between pages keeps the language (${Object.keys(PAGES).length} pages).`);
})();
