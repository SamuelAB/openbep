"""Build translated copies of the website's static pages from the English master.

Usage:
  python3 build_pages.py            -> writes every language page, lists missing strings
  python3 build_pages.py --extract  -> adds new English strings to canbim_strings.csv (empty cells)

How it works:
- The English page is the master (for example why/index.html). Every element that carries
  the attribute data-i18n is one translation unit, keyed by its exact inner HTML in English
  (whitespace collapsed). Inline tags such as <a>, <strong> and <sup> stay inside the key,
  so a translator keeps them in the translated cell.
- canbim_strings.csv is the dictionary for the whole site: column en is the key, then one
  column per language (fr, ja, es, ...), then where. Add a language by adding a column.
- Each language page is written to <folder>/<lang>/index.html. A string with no translation
  stays in English and is listed, so nothing is lost silently.
- A page can differ by language. <!--not:ja-->...<!--/not:ja--> is left out of the Japanese
  page. <!--only:ja ... only:ja--> is a comment on the English master (so it does not show)
  and becomes part of the Japanese page only. Its strings are translated like any other.
- Links to other site pages point to the same language (English where a page has none); see lang_links().
"""
import csv, html, os, posixpath, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tools'))
import chibi  # Japanese-only chibi scenes (tools/chibi.py)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TABLE = os.path.join(HERE, 'canbim_strings.csv')  # the one dictionary, shared with the app
# English masters (relative to the repository root) and the where label of their rows
PAGES = {'why/index.html': 'Why OpenBEP', 'formats/index.html': 'Formats page', 'names/index.html': 'Names page', 'training/index.html': 'Training page', 'model-ownership/index.html': 'Model ownership page', 'one-model/index.html': 'One model page', 'ai/index.html': 'AI guide page', 'ai/local/index.html': 'Local AI page'}
# Pages whose language copies another script writes (it adds the French for the lists' data): names/build_names.py
BUILT_ELSEWHERE = {'names/index.html'}

UNIT = re.compile(r'<(?P<tag>[a-z0-9]+)(?P<attrs>[^>]*\bdata-i18n(?![-\w])[^>]*)>(?P<body>.*?)</(?P=tag)>', re.S)
ATTR = re.compile(r'(?P<name>content|alt|aria-label|title|placeholder)="(?P<val>[^"]*)"')
URL = re.compile(r'\b(?P<name>href|src|data-root)="(?P<val>[^"#][^"]*)"')


def norm(s):
    return re.sub(r'\s+', ' ', s).strip()


def units(page):
    """Every translatable string on an English page: element bodies and data-i18n-attr values."""
    out = [norm(m.group('body')) for m in UNIT.finditer(page)]
    for m in re.finditer(r'<[^>]*\bdata-i18n-attr\b[^>]*>', page):
        out += [html.unescape(a.group('val')) for a in ATTR.finditer(m.group(0))]
    return out


def load():
    if not os.path.exists(TABLE):
        return [], ['en', 'fr', 'where']
    with open(TABLE, encoding='utf-8-sig', newline='') as f:
        r = csv.DictReader(f)
        return list(r), r.fieldnames


def save(rows, fields):
    with open(TABLE, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=fields, quoting=csv.QUOTE_ALL, lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def relative(val, depth):
    if re.match(r'^[a-z]+:|^/', val):
        return val
    return '../' * depth + val


def variants(page, lang):
    """Keep the parts of a page meant for this language (see the module notes)."""
    page = re.sub(r'<!--not:%s-->.*?<!--/not:%s-->\n?' % (lang, lang), '', page, flags=re.S)
    page = re.sub(r'<!--only:(\w+)\n(.*?)\nonly:\1-->\n?',
                  lambda m: m.group(2) + '\n' if m.group(1) == lang else '', page, flags=re.S)
    return page


LANGS = ('en', 'fr', 'ja')
# Japanese pages: decorative 計画 mark before "OpenBEP" (styles in assets/icons.css, outlines in assets/kanji.svg).
KANJI_MARK = '<svg class="km km-sm" viewBox="0 0 54 28" aria-hidden="true" focusable="false"><use class="k" href="/assets/kanji.svg#km-kei" x="0" y="-.9" width="26" height="26"/><use class="k" href="/assets/kanji.svg#km-kaku" x="28" y="-.9" width="26" height="26"/><path class="dim" d="M1.5 26.5H52.5M1.5 24.5v3.5M52.5 24.5v3.5"/></svg>'
SKIP_DIRS = {'.git', 'node_modules', 'tools', 'test', 'build', 'assets', 'translations', 'docs', 'revit-addin',
             'shared-parameters', 'classifications', 'library', 'app'}


def site_pages():
    """Every site page and the languages it exists in, from the files (same rule as
    translations/tools/lang_links.js and assets/langlinks.js). 'f': one folder per language,
    'q': one page that reads ?lang=."""
    pages = {}
    for dirpath, dirs, files in os.walk(ROOT):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith('.'))
        rel = os.path.relpath(dirpath, ROOT).replace(os.sep, '/')
        rel = '' if rel == '.' else rel + '/'
        if 'index.html' not in files or re.search(r'(^|/)(fr|ja)/$', rel):
            continue
        if re.match(r'^examples/(?!fr/|ja/)[^/]+/$', rel):
            continue  # an example plan sheet, written in its plan's own language
        text = open(os.path.join(dirpath, 'index.html'), encoding='utf-8').read()
        if 'translations/i18n.js' in text:
            pages[rel] = ('q', LANGS)
        else:
            pages[rel] = ('f', tuple(l for l in LANGS if l == 'en' or os.path.exists(os.path.join(dirpath, l, 'index.html'))))
    for f in os.listdir(os.path.join(ROOT, 'app')):
        if f.endswith('.html'):
            pages['app/' + f] = ('q', LANGS)
    return pages


def lang_links(out, dest, lang, pages=None):
    """Point every link to another site page at its version in `lang` (English where it has none).
    dest is the written page, relative to the repository root. Links with hreflang (the language
    switch) and links that open a plan file in its own language (?plan=...&lang=) stay as written."""
    pages = pages or site_pages()
    here = posixpath.dirname(dest)

    def tag(m):
        a = m.group(0)
        if re.search(r'\bhreflang=', a):
            return a
        h = re.search(r'\bhref="([^"]*)"', a)
        if not h or re.match(r'^([a-z]+:|/|#)', h.group(1)):
            return a
        val = html.unescape(h.group(1))
        rest, _, frag = val.partition('#')
        path, _, query = rest.partition('?')
        qs = [kv for kv in query.split('&') if kv]
        if any(kv.startswith('plan=') for kv in qs) and any(kv.startswith('lang=') for kv in qs):
            return a
        full = posixpath.normpath(posixpath.join(here, path or '.'))
        full = '' if full == '.' else full
        if full.startswith('..'):
            return a
        if full.endswith('/index.html') or full == 'index.html':
            full = full[:-len('index.html')]
        elif path == '' or path.endswith('/') or path in ('.', '..'):
            full = full + '/' if full else ''
        key = full
        if key not in pages:
            m2 = re.match(r'^(.*?)(fr|ja|en)/$', key)
            if not (m2 and m2.group(1) in pages and pages[m2.group(1)][0] == 'f'):
                return a
            key = m2.group(1)
        kind, have = pages[key]
        t = lang if lang in have else 'en'
        target = key + (t + '/' if kind == 'f' and t != 'en' else '')
        if target.endswith('/') or target == '':
            new = posixpath.relpath(target or '.', here or '.') + '/'
        else:
            new = posixpath.relpath(target, here or '.')
        if kind == 'q':
            qs = [('lang=' + t if kv.startswith('lang=') else kv) for kv in qs]
            if 'lang=' + t not in qs:
                qs.append('lang=' + t)
        else:
            qs = [kv for kv in qs if not kv.startswith('lang=')]
        new += ('?' + '&'.join(qs) if qs else '') + ('#' + frag if frag else '')
        return a[:h.start(1)] + html.escape(new, quote=False).replace('"', '&quot;') + a[h.end(1):]

    return re.sub(r'<a\b[^>]*>', tag, out)


OG_LOCALE = {'fr': 'fr_CA', 'ja': 'ja_JP'}


def social(page, lang):
    """Link preview tags (Open Graph) of a language page: its own address, locale and preview card.
    og:title and og:description carry data-i18n-attr on the master, so they are translated like any string.
    The card is assets/og/<page>-<lang>.png (made by assets/og/build_og.js); without one the English card stays."""
    def meta(prop, fn):
        nonlocal page
        page = re.sub(r'(<meta property="%s" content=")([^"]*)(")' % re.escape(prop),
                      lambda m: m.group(1) + fn(m.group(2)) + m.group(3), page, count=1)

    def card(url):
        own = re.sub(r'-en\.png$', '-%s.png' % lang, url)
        local = own.split('openbep.com/', 1)[-1]
        return own if os.path.exists(os.path.join(ROOT, local)) else url

    meta('og:url', lambda u: u + lang + '/')
    meta('og:image', card)
    meta('og:locale', lambda v: OG_LOCALE.get(lang, v))
    return page


def translate(page, lang, table, missing, master_path=None):
    page = variants(page, lang)
    def body(m):
        key = norm(m.group('body'))
        t = table.get(key)
        if not t:
            missing.add(key)
            t = key
        return '<%s%s>%s</%s>' % (m.group('tag'), m.group('attrs'), t, m.group('tag'))

    def attrs(m):
        def one(a):
            key = html.unescape(a.group('val'))
            t = table.get(key)
            if not t:
                missing.add(key)
                t = key
            return '%s="%s"' % (a.group('name'), html.escape(t, quote=True))
        return ATTR.sub(one, m.group(0))

    out = UNIT.sub(body, page)
    out = re.sub(r'<[^>]*\bdata-i18n-attr\b[^>]*>', attrs, out)
    out = re.sub(r'<html lang="en"', '<html lang="%s"' % lang, out, count=1)
    out = social(out, lang)
    # The language page sits one folder deeper than the master.
    out = URL.sub(lambda m: '%s="%s"' % (m.group('name'), relative(m.group('val'), 1)), out)
    # Links to other site pages open them in this language (or in English where none exists).
    folder = os.path.dirname(master_path or 'why/index.html')
    pages = site_pages()
    if folder + '/' in pages:  # the page being written exists in this language, even on its first build
        kind, have = pages[folder + '/']
        pages[folder + '/'] = (kind, tuple(sorted(set(have) | {lang}, key=LANGS.index)))
    out = lang_links(out, folder + '/%s/index.html' % lang, lang, pages)
    return out


def main():
    rows, fields = load()
    langs = [c for c in fields if c not in ('en', 'where')]
    if '--extract' in sys.argv:
        current = {p: list(units(open(os.path.join(ROOT, p), encoding='utf-8').read())) for p in PAGES}
        # Drop strings no longer on their page (the English was reworded), and say so.
        label = {PAGES[p]: p for p in PAGES}
        stale = [r for r in rows if r.get('where') in label and r['en'] not in current[label[r['where']]]]
        for r in stale:
            print('  removed (no longer on %s): %s' % (label[r['where']], r['en'][:90]))
        rows = [r for r in rows if r not in stale]
        known = {r['en'] for r in rows}
        added = 0
        for p in PAGES:
            for key in current[p]:
                if key and key not in known:
                    rows.append({**{c: '' for c in fields}, 'en': key, 'where': PAGES[p]})
                    known.add(key)
                    added += 1
        save(rows, fields)
        print('added %d new strings to %s' % (added, os.path.basename(TABLE)))
        return
    for p in PAGES:
        if p in BUILT_ELSEWHERE:
            continue
        master = open(os.path.join(ROOT, p), encoding='utf-8').read()
        for lang in langs:
            table = {norm(r['en']): r[lang] for r in rows if r.get(lang)}
            # Count only what this language's page shows: blocks marked not:<lang> (English first) stay out.
            shown = re.sub(r'<!--not:%s-->.*?<!--/not:%s-->' % (lang, lang), '', master, flags=re.S)
            us = [k for k in units(shown) if k]
            if sum(k in table for k in us) * 2 < len(us):
                continue  # language column not started for this page (a few strings shared with other pages don't count)
            missing = set()
            out = translate(master, lang, table, missing, p)
            if lang == 'fr':  # French brand (Sam, 2026-12-22): PEB ouvert
                out = re.sub(r'(<a class="brand"[^>]*>)OpenBEP(</a>)', r'\1PEB ouvert\2', out)
            if lang == 'ja':  # 計画 mark beside the wordmark (assets/kanji.svg; Sam chose option B, 2026-12-09)
                out = re.sub(r'(<a class="brand"[^>]*>)OpenBEP(</a>)', lambda m: m.group(1) + KANJI_MARK + 'OpenBEP' + m.group(2), out)
                out = chibi.inject(out, p)
            dest = os.path.join(ROOT, os.path.dirname(p), lang, os.path.basename(p))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, 'w', encoding='utf-8').write(out)
            print('%s -> %s (%d missing)' % (p, os.path.relpath(dest, ROOT), len(missing)))
            for k in sorted(missing):
                print('  missing [%s]: %s' % (lang, k[:90]))


if __name__ == '__main__':
    main()
