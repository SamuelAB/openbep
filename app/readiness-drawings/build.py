"""Build the readiness-test drawings into the BEP Builder.

Each question of the owner readiness test (OQ in app/bep-builder.html) has a drawing here:
  <id>.svg  inner content of <svg viewBox="0 0 240 120"> (no wrapper)
  <id>.css  its styles, every selector under .oqa, classes and keyframes prefixed q-<id>-
_base.css holds the frame and the shared classes.

A drawing shows the situation the question describes, never the answer (answers stay hidden until
the person locks theirs). No words in a drawing, only tokens such as BEP, .rvt, $ or numbers, so the
French and Japanese Builder use it as is.

Usage:
  python3 app/readiness-drawings/build.py          rewrites the /*OQART*/ block in app/bep-builder.html
  python3 app/readiness-drawings/build.py --check  fails if the block is out of date or a question has no drawing
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(os.path.dirname(HERE), 'bep-builder.html')
A, B = '/*OQART*/', '/*/OQART*/'

def build(app):
    k = app.index('const OQ=[')
    ids = re.findall(r'^ \["(\w+)",', app[k:app.index(']]];', k)], re.M)
    have = sorted(f[:-4] for f in os.listdir(HERE) if f.endswith('.svg'))
    missing = [i for i in ids if i not in have]
    extra = [i for i in have if i not in ids]
    if missing or extra:
        sys.exit(f'Readiness drawings: missing {missing}, no question for {extra}')
    rd = lambda n: open(os.path.join(HERE, n), encoding='utf-8').read().strip()
    css = '\n'.join([rd('_base.css')] + [rd(i + '.css') for i in ids])
    data = {'css': css, 'svg': {i: re.sub(r'\n\s*', '', rd(i + '.svg')) for i in ids}}
    block = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    i, j = app.index(A) + len(A), app.index(B)
    return app[:i] + block + app[j:]

app = open(APP, encoding='utf-8').read()
new = build(app)
if '--check' in sys.argv:
    if new != app:
        sys.exit('app/bep-builder.html readiness drawings are out of date: run python3 app/readiness-drawings/build.py')
    print('Readiness drawings up to date')
else:
    open(APP, 'w', encoding='utf-8').write(new)
    print('Readiness drawings written')
