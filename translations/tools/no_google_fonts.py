#!/usr/bin/env python3
"""Fail if any file asks Google Fonts for a font.

Why: a page that loads a font from Google tells Google the visitor's IP address. The site's
fonts live in assets/fonts/ (fonts.css + woff2 files) and every page links that file instead:
  <link rel="stylesheet" href="../assets/fonts/fonts.css">

  python3 translations/tools/no_google_fonts.py   # CI
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SKIP = {'.git', 'node_modules', 'research', 'sources'}
HOSTS = re.compile(r'fonts\.(googleapis|gstatic)\.com|googlefonts\.cn|fonts\.google\.com/css', re.I)
TEXT = {'.html', '.htm', '.css', '.js', '.mjs', '.json', '.py', '.md', '.txt', '.svg', '.xml', '.yml', '.yaml', '.csv', '.cs'}
ME = os.path.abspath(__file__)

hits = []
for base, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in SKIP]
    for name in files:
        path = os.path.join(base, name)
        if path == ME or os.path.splitext(name)[1].lower() not in TEXT:
            continue
        with open(path, encoding='utf-8', errors='replace') as f:
            for n, line in enumerate(f, 1):
                if HOSTS.search(line):
                    hits.append('%s:%d' % (os.path.relpath(path, ROOT), n))
if hits:
    print('Google Fonts found (it leaks visitors\' IP addresses to Google). Link assets/fonts/fonts.css instead:')
    print('\n'.join('  ' + h for h in hits))
    sys.exit(1)
print('No Google Fonts anywhere')
