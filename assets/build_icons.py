#!/usr/bin/env python3
"""Write one small file per line icon (assets/icons/<name>.svg) from the sprite assets/icons.svg.

The sprite is the source. The single files exist because a CSS mask cannot point at a symbol
inside a sprite: why/why.css uses them to put an icon before a heading without touching the
heading's text (the text is a translation key).

  python3 assets/build_icons.py
"""
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SYMBOL = re.compile(r'<symbol id="i-([a-z]+)" viewBox="0 0 24 24"[^>]*>(?:<title>[^<]*</title>)?(.*?)</symbol>', re.S)


def main():
    with open(os.path.join(HERE, 'icons.svg'), encoding='utf-8') as f:
        sprite = f.read()
    os.makedirs(os.path.join(HERE, 'icons'), exist_ok=True)
    names = []
    for name, body in SYMBOL.findall(sprite):
        with open(os.path.join(HERE, 'icons', name + '.svg'), 'w', encoding='utf-8') as f:
            f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" '
                    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">%s</svg>\n' % body)
        names.append(name)
    print('%d icons written to assets/icons/' % len(names))


if __name__ == '__main__':
    main()
