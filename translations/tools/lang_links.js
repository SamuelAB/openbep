// Links between pages keep the reader's language.
// Opens every site page in every language it exists in, collects every link to
// another OpenBEP page, and fails when a link sends the reader to another
// language although the target exists in the page's language (a French page
// linking to the English Why page, a Japanese page opening the Builder in English).
// A link to a page that has no version in that language may open the English page;
// those are listed as gaps, with the page and the link text. Links with hreflang
// (the language switch) are deliberate and not checked.
// A link that opens a plan file (?plan=...&lang=) must open it in the page's language:
// every example plan exists in English, French and Japanese (examples/plans/<id>.<lang>...).
// Each example has a page per language (examples/<id>/, fr/, ja/), counted as one page,
// 'examples/*/', which must exist in every language.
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
const EXAMPLES = [];
const isExample = rel => /^examples\/(?!fr\/|ja\/)[^/]+\/$/.test(rel);
function sitePages() {
  const pages = {};
  const selfTranslating = f => /translations\/i18n\.js/.test(fs.readFileSync(f, 'utf8'));
  const walk = rel => {
    const dir = path.join(root, rel);
    const idx = path.join(dir, 'index.html');
    const only = /^(fr|ja)\/[^/]+\/$/.exec(rel); // a page written in one language only, inside that language's folder
    if (fs.existsSync(idx) && only) pages[rel] = { o: [only[1]] };
    else if (fs.existsSync(idx) && isExample(rel)) EXAMPLES.push(rel);
    else if (fs.existsSync(idx) && !/(^|\/)(fr|ja)\/$/.test(rel)) {
      if (selfTranslating(idx)) pages[rel] = { q: LANGS.slice() };
      else pages[rel] = { f: ['en', ...['fr', 'ja'].filter(l => fs.existsSync(path.join(dir, l, 'index.html')))] };
    }
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory() || SKIP_DIRS.has(d.name) || d.name.startsWith('.')) continue;
      if (!rel && (d.name === 'app' || d.name === 'vim-flex')) continue;   // vim-flex/: VIM Flex workflow pages, not site pages
      walk(rel + d.name + '/');
    }
  };
  walk('');
  for (const f of fs.readdirSync(path.join(root, 'app'))) if (f.endsWith('.html')) pages['app/' + f] = { q: LANGS.slice() };
  if (EXAMPLES.length) pages['examples/*/'] = { f: LANGS.slice() };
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
  const e = /^(examples\/(?!fr\/|ja\/)[a-z0-9-]+\/)(?:(fr|ja|en)\/)?$/.exec(rel);
  if (e && EXAMPLES.includes(e[1])) return ['examples/*/', e[2] || 'en'];
  return null;
}

const problems = [], gaps = new Map();
function check(where, lang, links, asWritten) {
  for (const a of links) {
    if (/^#/.test(a.raw)) continue; // a place on the same page
    const o = opens(a.href); if (!o) continue;
    const u = new URL(a.href);
    const text0 = a.text.replace(/\s+/g, ' ').trim().slice(0, 70) || a.raw;
    if (u.searchParams.get('plan') && u.searchParams.get('lang')) { // opens a plan file: in the page's language, unless it says otherwise (hreflang)
      if (u.searchParams.get('lang') !== lang && a.hreflang !== u.searchParams.get('lang')) problems.push(`${where}: "${text0}" opens plan ${u.searchParams.get('plan')} in ${u.searchParams.get('lang')}, should be ${lang} (href ${a.raw})`);
      continue;
    }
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
    for (const l of P.f) for (const pp of p === 'examples/*/' ? EXAMPLES : [p]) {
      const rel = pp + (l === 'en' ? '' : l + '/');
      if (!fs.existsSync(path.join(root, rel, 'index.html'))) { problems.push(`/${rel} is missing: every example needs a page in ${LANGS.join(', ')}`); continue; }
      await p1.goto(fileUrl(rel));
      const real = await p1.evaluate(() => (document.documentElement.lang || 'en').slice(0, 2));
      if (real !== l) problems.push(`/${rel}: page is written in ${real}, should be ${l}`);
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
  for (const [p0, P] of Object.entries(PAGES)) for (const p of p0 === 'examples/*/' ? EXAMPLES : [p0]) {
    for (const l of (P.f || P.q || P.o)) {
      if (P.f && !fs.existsSync(path.join(root, p + (l === 'en' ? '' : l + '/'), 'index.html'))) continue;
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
        else { await page.locator('[data-blank]').first().click(); await page.waitForTimeout(250); }  // Japanese: no Quebec example, the empty plan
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
