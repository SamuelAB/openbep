"""Japanese pages only: add the chibi scene for a page (Sam, 2026-12-09).

Markup lives in assets/chibi/<name>.html, styles in assets/chibi.css (designed with Fable).
Used by translations/build_pages.py (why, formats, training, model-ownership) and
examples/tools/make_examples.py (gallery and the Tokyo warehouse example).
"""
import hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# page -> (scene, how to place it)
PAGES = {
    'why/index.html': ('why', 'after-first', r'<figure class="why-ill">.*?</figure>'),
    'training/index.html': ('trn', 'after-first', r'<figure class="trn-ill">.*?</figure>'),
    'formats/index.html': ('fmt', 'after-first', r'<h2 class="[^"]*\bhi-owner\b[^"]*"[^>]*>.*?</h2>'),
    'model-ownership/index.html': ('own', 'after-first', r'<h2 class="[^"]*\bhi-owner\b[^"]*"[^>]*>.*?</h2>'),
    'examples/japon-entrepot': ('ex', 'before-first', r'<dl class="facts"'),
    'examples/gallery': ('gal', 'before-first', r'\n  </div></section>'),
}


def css_hash():
    # same stamp as translations/tools/css_version.py, so generator --check runs stay stable
    with open(os.path.join(ROOT, 'assets', 'chibi.css'), 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:8]


def scene(name):
    with open(os.path.join(ROOT, 'assets', 'chibi', name + '.html'), encoding='utf-8') as f:
        return f.read().strip()


def inject(html, page):
    """Return html with the page's chibi scene and the chibi.css link (once). Unknown page: unchanged."""
    if page not in PAGES:
        return html
    name, how, pat = PAGES[page]
    m = re.search(pat, html, re.S)
    if not m:
        raise SystemExit('chibi: insertion point for %s not found (%s)' % (page, pat))
    snip = scene(name)
    if how == 'after-first':
        at, piece = m.end(), '\n  ' + snip
    elif pat.startswith(r'\n'):
        at, piece = m.start(), '\n    ' + snip
    else:
        at, piece = m.start(), snip + '\n  '
    html = html[:at] + piece + html[at:]
    if 'assets/chibi.css' not in html:
        html = re.sub(r'(<link rel="stylesheet" href="([^"]*)assets/icons\.css[^"]*">)',
                      lambda k: k.group(1) + '\n<link rel="stylesheet" href="%sassets/chibi.css?v=%s">' % (k.group(2), css_hash()), html, count=1)
    return html
