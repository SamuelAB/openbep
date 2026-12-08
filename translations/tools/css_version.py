#!/usr/bin/env python3
"""Stamp every link to one of the site's own stylesheets with a version taken from the
stylesheet's content: href="why.css?v=1a2b3c4d".

Why: GitHub Pages lets browsers keep a stylesheet for 10 minutes. Without a version, a visitor
who just saw the old page gets the new HTML with the old CSS, and new drawings show as raw
black shapes. With the content hash in the link, a changed stylesheet is always fetched fresh.

  python3 translations/tools/css_version.py          # rewrite the links
  python3 translations/tools/css_version.py --check  # fail if any link is out of date (CI)

Run it after editing any .css file, and after translations/build_pages.py or
names/build_names.py (they copy the head of the English page).
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LINK = re.compile(r'(<link rel="stylesheet" href=")(?!https?:)([^"?#]+\.css)(?:\?v=[0-9a-f]*)?(")')
SKIP = {'.git', 'node_modules', 'research', 'sources'}


def digest(path, cache={}):
    if path not in cache:
        with open(path, 'rb') as f:
            cache[path] = hashlib.sha256(f.read()).hexdigest()[:8]
    return cache[path]


def main():
    check = '--check' in sys.argv
    stale = []
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP]
        for name in files:
            if not name.endswith('.html'):
                continue
            page = os.path.join(base, name)
            with open(page, encoding='utf-8') as f:
                text = f.read()

            def stamp(m):
                css = os.path.normpath(os.path.join(base, m.group(2)))
                if not os.path.exists(css):
                    return m.group(0)
                return '%s%s?v=%s%s' % (m.group(1), m.group(2), digest(css), m.group(3))

            new = LINK.sub(stamp, text)
            if new != text:
                stale.append(os.path.relpath(page, ROOT))
                if not check:
                    with open(page, 'w', encoding='utf-8') as f:
                        f.write(new)
    if check and stale:
        print('Stylesheet versions out of date in: ' + ', '.join(stale))
        print('Run: python3 translations/tools/css_version.py')
        sys.exit(1)
    print(('%d pages restamped' % len(stale)) if not check else 'Stylesheet versions up to date')


if __name__ == '__main__':
    main()
