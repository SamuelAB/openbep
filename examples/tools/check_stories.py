#!/usr/bin/env python3
"""Checks that the story of every example holds together.

An example is a gallery card (title, who, story, "what was fitted" lines) and one plan in three languages. This script
reads them all and reports where they disagree:

  dates     milestones in order, bid dates before the award, records older than the project
  people    every person in an existing firm, e-mail made from the name, phone in the right region, experience plausible,
            no name used for two different people in one plan
  firms     every discipline modelled by a firm that exists; the owner is not also a delivery firm
  numbers   payment shares and bid points add up to 100
  claims    what the card says (contract method, LOD, BIM uses, firms, counts, place) is in the plan
  languages the three files of one plan carry the same numbers, dates and people, and no sentence left in another language
  across    one example's names, phones and identifiers are not copied into many others

Usage: python3 examples/tools/check_stories.py            lists everything found (errors, then warnings)
       python3 examples/tools/check_stories.py --check    same, and fails when there is an error (CI)
       python3 examples/tools/check_stories.py <id> ...   only these examples
A finding that is right as it stands goes in examples/tools/story-ok.txt (one line each: any part of the printed line).
"""
import collections, json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
LANGS = ('en', 'fr', 'ja')
MS_ORDER = ['start', 'exist', 'concept', 'freeze', 'prelim50', 'prelim100', 'final50', 'ops60', 'final90', 'final100',
            'award', 'cstart', 'subst', 'handover', 'ops12']
# Contract methods where the builder is on board before the design is finished.
EARLY = {'cm', 'db', 'ccp', 'ipd', 'ppp', 'pppm'}
AREA = {'qc': '514 438 450 418 819 581 873 367 579 263 354 468', 'on': '416 647 437 905 613 519 705 807 289 343 226 365 548 249',
        'bc': '604 778 236 250 672', 'ab': '403 780 587 825 368', 'mb': '204 431', 'sk': '306 639', 'ns': '902 782', 'nb': '506'}
OK = []
p = os.path.join(HERE, 'story-ok.txt')
if os.path.exists(p):
    OK = [l.strip() for l in open(p, encoding='utf-8') if l.strip() and not l.startswith('#')]

OUT = []


def say(sev, ex, check, msg, lang=''):
    line = f"{sev:5} {ex}{' [' + lang + ']' if lang else ''} {check}: {msg}"
    if not any(o in line for o in OK):
        OUT.append((0 if sev == 'ERROR' else 1, line))


def flat(o, p=''):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from flat(v, f'{p}.{k}' if p else k)
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from flat(v, f'{p}[{i}]')
    else:
        yield p, o


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()


def latin(s):
    return not re.search(r'[\u3040-\u30ff\u4e00-\u9fff]', s)


def names(P):
    """Every named person of a plan: (slot, name, e-mail, phone)."""
    o = P.get('owner', {})
    for k in ('lead', 'ops', 'rep'):
        x = o.get(k) or {}
        if x.get('name'):
            yield f'owner.{k}', x['name'], x.get('email', ''), x.get('phone', '')
    if (o.get('cap') or {}).get('advName'):
        yield 'owner.cap.adviser', o['cap']['advName'], '', ''
    for i, x in enumerate(P.get('people', [])):
        if x.get('name'):
            yield f'people[{i}]', x['name'], x.get('email', ''), x.get('phone', '')
    for i, f in enumerate(P.get('firms', [])):
        if f.get('contact'):
            yield f'firms[{i}].contact', f['contact'], f.get('email', ''), f.get('phone', '')
        if f.get('checker'):
            yield f'firms[{i}].checker', f['checker'], '', ''


def check_plan(ex, P, L):
    i = ex['id']
    ms = P.get('ms', {})
    # dates
    seq = [(k, ms[k]) for k in MS_ORDER if ms.get(k)]
    for (a, da), (b, db) in zip(seq, seq[1:]):
        if da >= db and not (a == 'final100' and b == 'award') and 'award' not in (a, b):
            say('ERROR', i, 'dates', f'milestone {a} ({da}) is not before {b} ({db})', L)
    for k in ms:
        if k not in MS_ORDER and not re.match(r'^c\d+$|^x', k):
            say('WARN', i, 'dates', f'milestone key {k} is not one the check knows', L)
    deliv = P.get('project', {}).get('deliv')
    if ms.get('award') and ms.get('cstart') and ms['award'] >= ms['cstart']:
        say('ERROR', i, 'dates', f"award ({ms['award']}) is not before construction start ({ms['cstart']})", L)
    # The Builder keeps the award after the end of design. Where the builder is on board earlier, that milestone must say what happens then.
    if L == ex['lang'] and deliv in EARLY and not (P.get('msName') or {}).get('award'):
        say('ERROR', i, 'dates', f"contract method '{deliv}' brings the builder in early, but the plan still shows a construction contract award after the design is finished ({ms.get('award')})", L)
    if deliv in EARLY and not any(str(v.get('con', '')).isdigit() for v in (P.get('resp') or {}).values()) and L == ex['lang']:
        say('ERROR', i, 'firms', f"contract method '{deliv}', but no builder among the firms (construction models go to a contractor still to be named)", L)
    if deliv == 'cm' and ms.get('award') and ms.get('final100') and ms['award'] >= ms['final100']:
        say('ERROR', i, 'dates', f"construction management, but the first packages are awarded ({ms['award']}) only after the design is finished ({ms['final100']})", L)
    if deliv == 'dbb' and ms.get('award') and ms.get('final100') and ms['award'] < ms['final100']:
        say('ERROR', i, 'dates', f"design-bid-build, but the award ({ms['award']}) is before the design is finished ({ms['final100']})", L)
    t = P.get('tender', {})
    if t.get('qDue') and t.get('bidDue') and t['qDue'] >= t['bidDue']:
        say('ERROR', i, 'dates', f"last day for questions ({t['qDue']}) is not before bids are due ({t['bidDue']})", L)
    if deliv in EARLY and t.get('bidDue') and ms.get('start') and t['bidDue'] >= ms['start']:
        say('ERROR', i, 'dates', f"the builder joins at the start, but bids are due ({t['bidDue']}) after the project starts ({ms['start']})", L)
    if t.get('bidDue') and ms.get('award') and t['bidDue'] >= ms['award']:
        say('ERROR', i, 'dates', f"bids due ({t['bidDue']}) is not before the award ({ms['award']})", L)
    y0 = int(ms.get('start', '9999')[:4])
    for n, r in enumerate(P.get('records', [])):
        for k in ('made', 'updated'):
            y = re.match(r'\d{4}', str(r.get(k, '')))
            if y and int(y.group()) > y0:
                say('ERROR', i, 'dates', f'records[{n}].{k} = {r[k]} is after the project start ({y0})', L)
        if re.match(r'\d{4}', str(r.get('made', ''))) and re.match(r'\d{4}', str(r.get('updated', ''))) and str(r['updated'])[:4] < str(r['made'])[:4]:
            say('ERROR', i, 'dates', f"records[{n}] updated ({r['updated']}) before it was made ({r['made']})", L)
    stages = P.get('project', {}).get('stages') or {}
    cur = P.get('project', {}).get('current')
    if cur and stages and not stages.get(cur):
        say('ERROR', i, 'dates', f'current stage {cur} is switched off', L)
    # numbers
    pay = (P.get('contract', {}).get('pay') or {})
    if pay and sum(v for v in pay.values() if isinstance(v, (int, float))) != 100:
        say('ERROR', i, 'numbers', f'payment shares add up to {sum(pay.values())}, not 100', L)
    for k in pay:
        if k not in ms:
            say('ERROR', i, 'numbers', f'payment at milestone {k}, which has no date', L)
    w = P.get('weights') or {}
    if w and sum(w.values()) != 100:
        say('ERROR', i, 'numbers', f'bid points add up to {sum(w.values())}, not 100', L)
    for u, d in (P.get('ud') or {}).items():
        if d.get('due') and d['due'] not in ms:
            say('ERROR', i, 'dates', f"deliverable {u} is due at milestone {d['due']}, which has no date", L)
    # firms
    firms = P.get('firms', [])
    for d, r in (P.get('resp') or {}).items():
        for k, v in r.items():
            if str(v).isdigit() and int(v) >= len(firms):
                say('ERROR', i, 'firms', f'discipline {d} ({k}) points to firm {v}, but there are {len(firms)} firms', L)
    own = fold(P.get('project', {}).get('owner', ''))
    core = re.sub(r'\(.*?\)', '', own).split(',')[0].strip()
    for n, f in enumerate(firms):
        fn = fold(re.sub(r'\(.*?\)', '', f.get('name', ''))).strip()
        if core and fn and fn != core and len(fn) > 12 and (fn in core or core in fn) and L == ex['lang']:
            say('WARN', i, 'firms', f"firm {n} '{f.get('name')}' looks like the owner '{P['project']['owner']}'", L)
    # people
    seen = collections.defaultdict(list)
    juris = P.get('project', {}).get('juris')
    for slot, name, email, phone in names(P):
        seen[name].append(slot)
        if email and latin(name):
            parts = fold(name).replace('.', ' ').replace('-', ' ').split()
            want = (parts[0][0] + '.' + ''.join(parts[1:])) if len(parts) > 1 else parts[0]
            got = fold(email.split('@')[0]).replace('-', '')
            if got != want and L == ex['lang']:
                say('WARN', i, 'people', f"{slot} {name} has e-mail {email}", L)
        if phone and L == ex['lang']:
            a = re.match(r'(\d{3})-555-0\d{3}$', phone)
            if juris in AREA and not (a and a.group(1) in AREA[juris].split()):
                say('WARN', i, 'people', f'{slot} {name} phone {phone} does not fit jurisdiction {juris}', L)
    for name, slots in seen.items():
        ppl = [s for s in slots if s.startswith('people') or s.startswith('owner')]
        if len(ppl) > 1 and L == ex['lang']:
            say('ERROR', i, 'people', f"the name {name} is used for {len(ppl)} different people: {', '.join(ppl)}", L)
    for n, x in enumerate(P.get('people', [])):
        if isinstance(x.get('firm'), int) and x['firm'] >= len(firms):
            say('ERROR', i, 'people', f"people[{n}] {x.get('name')} is in firm {x['firm']}, which does not exist", L)
        if L != ex['lang']:
            continue
        if x.get('yrsTool', 0) and x.get('yrs', 0) and x['yrsTool'] > x['yrs']:
            say('ERROR', i, 'people', f"people[{n}] {x.get('name')}: {x['yrsTool']} years on the tool but {x['yrs']} years of experience", L)
        if x.get('skill') in ('junior', 'intern') and x.get('yrs', 0) > 6:
            say('WARN', i, 'people', f"people[{n}] {x.get('name')}: {x['skill']} with {x['yrs']} years of experience", L)
        if x.get('skill') == 'senior' and 0 < x.get('yrs', 0) < 5:
            say('WARN', i, 'people', f"people[{n}] {x.get('name')}: senior with {x['yrs']} years of experience", L)
        m = re.search(r'(\d+) (?:projects|projets)', x.get('proof', ''))
        if m and x.get('yrs') and int(m.group(1)) > 3 * x['yrs']:
            say('WARN', i, 'people', f"people[{n}] {x.get('name')}: {m.group(1)} projects in {x['yrs']} years", L)


NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6}
MODES = [(r'construction manage', {'cm'}), (r'progressive design-build', {'ccp'}), (r'(?<!progressive )design-build(?!-)', {'db', 'ccp'}),
         (r'design-bid-build', {'dbb'}), (r'integrated project delivery|\bIPD\b|alliance', {'ipd'}),
         (r'public-private|\bP3\b', {'ppp', 'pppm'})]
# Words on a card -> what must be in the plan. Each rule: (regex on the English card text, test on the plan, what is missing).
def has_opt(*keys):
    return lambda P, S: any(k.split('.')[0] in keys for k, v in (P.get('opts') or {}).items() if v)
def has_firm(rx):
    return lambda P, S: any(re.search(rx, ' '.join(str(f.get(k, '')) for k in ('role', 'name', 'disc')), re.I) for f in P.get('firms', []))
CLAIMS = [
    (r'energy|carbon', has_opt('energy', 'carbon', 'sustain'), 'no energy or carbon BIM use'),
    (r'virtual reality|\bVR\b', has_opt('vr'), 'no VR BIM use'),
    (r'\b4D\b|sequenc|phasing', has_opt('phasing', 'seq4d', 'fourd', 'logistics'), 'no 4D or phasing BIM use'),
    (r'laser scan|point cloud|scanned', lambda P, S: has_opt('scan', 'exist')(P, S) or any(r.get('type') in ('scan', 'cloud', 'pointcloud') or re.search(r'scan|balay', str(r.get('parts', '')), re.I) for r in P.get('records', [])), 'no scan among the BIM uses or the records'),
    (r'prefab|off site|off-site|fabricat', has_opt('prefab', 'fab'), 'no prefabrication BIM use'),
    (r'asset data|maintenance data|handover data', has_opt('handover', 'asset'), 'no asset-data handover BIM use'),
    (r'clash|3D coordination', has_opt('coord'), 'no 3D coordination BIM use'),
    (r'fabricator', has_firm(r'fabricat|timber|steel|precast|supplier'), 'no fabricator among the firms'),
    (r'commissioning (agent|firm|authority)', has_firm(r'commission'), 'no commissioning firm'),
    (r'cost consultant|quantity surveyor', has_firm(r'cost|quantity|estimat'), 'no cost consultant among the firms'),
    (r'heritage', has_firm(r'heritage|conservation') , 'no heritage firm'),
    (r'existing|renovat|retrofit|refurbish|upgrade|extension|heritage', lambda P, S: bool(P.get('records')), 'no record of the existing asset'),
]
PLACES = [(r'British Columbia|Vancouver', 'bc'), (r'Ontario|Toronto|Ottawa', 'on'), (r'Alberta|Calgary|Edmonton', 'ab'), (r'Qu[ée]bec|Montr[ée]al', 'qc')]


def check_claims(ex, P_en, sheet):
    i = ex['id']
    custom = ex.get('en_custom') or []
    text = ' '.join([ex.get('en_title') or ex['title'], ex.get('en_who') or ex['who'], ex.get('en_story') or ex['story']] + custom)
    deliv = P_en.get('project', {}).get('deliv')
    for rx, ok in MODES:
        if re.search(rx, text, re.I) and deliv not in ok:
            say('ERROR', i, 'claims', f"card says '{re.search(rx, text, re.I).group()}' but the plan's contract method is '{deliv}'")
    S = json.dumps(sheet, ensure_ascii=False) if sheet else ''
    lods = set(str(v) for v in (P_en.get('lod') or {}).values())
    for m in re.finditer(r'LOD (\d{3})', text):
        if m.group(1) not in lods and S and not re.search(r'\b' + m.group(1) + r'\b', S):
            say('ERROR', i, 'claims', f'card says LOD {m.group(1)} but no element in the plan reaches it')
    for rx, test, miss in CLAIMS:
        m = re.search(r'(?<!no )(?<!without )(?<! or )(?:' + rx + ')', text, re.I)
        if m and not test(P_en, S):
            say('WARN', i, 'claims', f"card says '{m.group()}' but the plan has {miss}")
    for rx, j in PLACES:
        if re.search(rx, ex.get('en_title') or ex['title']) and P_en.get('project', {}).get('juris') not in (j, None) and j != 'qc':
            say('ERROR', i, 'claims', f"title names {re.search(rx, ex.get('en_title') or ex['title']).group()} but the plan's jurisdiction is {P_en['project'].get('juris')}")
    ppl = P_en.get('people', [])
    if re.search(r'no BIM coordinator', text, re.I):
        staffed = {x.get('firm') for x in ppl if x.get('role') == 'mod'}
        if staffed and all(any(y.get('role') == 'coord' and y.get('firm') == f for y in ppl) for f in staffed):
            say('ERROR', i, 'claims', "card says a firm has 'no BIM coordinator' but every firm with modellers has one")
    m = re.search(r'only (\d+) hours a week of BIM coordination', text, re.I)
    if m and not any(x.get('role') == 'coord' and abs(x.get('pct', 0) * 0.375 - int(m.group(1))) <= 2 for x in ppl):
        say('ERROR', i, 'claims', f"card says '{m.group()}' but no coordinator in the plan has about that many hours")
    roles = collections.Counter(x.get('role') for x in ppl)
    for m in re.finditer(r'\b(one|two|three|four|five|six|\d+) (BIM coordinators?|BIM managers?|design firms|firms)\b', text, re.I):
        n = NUM.get(m.group(1).lower()) or int(m.group(1))
        what = m.group(2).lower()
        have = roles.get('coord') if 'coordinator' in what else roles.get('bimm') if 'manager' in what else None
        if have is not None and have != n:
            say('ERROR', i, 'claims', f"card says '{m.group()}' but the plan has {have}")


FR_W = re.compile(r"\b(le|la|les|des|du|et|une|pour|avec|dans|sur|est|sont|aux|chaque)\b", re.I)
EN_W = re.compile(r"\b(the|and|of|with|for|is|are|each|every|from|before|at)\b", re.I)
KEEP = re.compile(r'(^|\.)(code|bldgId|email|phone|lang|country|f|t|viewName|tool|sw|gpu|cpu|name|contact|checker|advName)$')


def check_langs(ex, plans):
    i = ex['id']
    src = plans[ex['lang']]
    fs = dict(flat(src))
    for L, P in plans.items():
        fl = dict(flat(P))
        if L != ex['lang']:
            for k in sorted(set(fs) ^ set(fl)):
                if k not in ('lang',):
                    say('ERROR', i, 'languages', f"{k} is in the {'source' if k in fs else L} plan only", L)
            for k, v in fs.items():
                w = fl.get(k)
                if k in ('lang',) or w is None:
                    continue
                fixed = not isinstance(v, str) or re.match(r'^\d{4}(-\d\d-\d\d)?$|^[\w.]+@|^\d{3}-555', v)
                if fixed and v != w:
                    say('ERROR', i, 'languages', f'{k} = {w!r}, but {v!r} in the source plan', L)
        for k, v in fl.items():
            if not isinstance(v, str) or KEEP.search(k) or len(v.split()) < 4 and L != 'ja':
                continue
            fr, en = len(FR_W.findall(v)), len(EN_W.findall(v))
            if L == 'ja' and latin(v) and len(v.split()) >= 3 and not KEEP.search(k):
                say('ERROR', i, 'languages', f'{k} is not in Japanese: {v[:70]!r}', L)
            elif L == 'fr' and en >= 2 and fr == 0:
                say('ERROR', i, 'languages', f'{k} looks English: {v[:70]!r}', L)
            elif L == 'en' and fr >= 2 and en == 0:
                say('ERROR', i, 'languages', f'{k} looks French: {v[:70]!r}', L)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    exs = json.load(open(os.path.join(ROOT, 'examples', 'examples.json'), encoding='utf-8'))
    cards = json.load(open(os.path.join(HERE, 'i18n', 'cards.json'), encoding='utf-8'))
    who = collections.defaultdict(set)
    phones = collections.defaultdict(set)
    ids = collections.defaultdict(set)
    for ex in exs:
        if args and ex['id'] not in args:
            continue
        plans = {}
        for L in LANGS:
            f = os.path.join(ROOT, ex['plans'][L].lstrip('/'))
            if not os.path.exists(f):
                say('ERROR', ex['id'], 'languages', f'no plan file {ex["plans"][L]}', L)
                continue
            plans[L] = json.load(open(f, encoding='utf-8'))
            check_plan(ex, plans[L], L)
        if len(plans) < 3:
            continue
        check_langs(ex, plans)
        if ex['lang'] != 'en':
            ex['en_custom'] = (cards.get(ex['id'], {}).get('en') or {}).get('custom') or []
        else:
            ex['en_custom'] = ex.get('custom') or []
        sp = os.path.join(ROOT, 'examples', 'sheets', 'en', ex['id'] + '.json')
        check_claims(ex, plans['en'], json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else None)
        P = plans[ex['lang']]
        for slot, name, email, phone in names(P):
            if (slot.startswith('people') or slot.startswith('owner.lead') or slot.startswith('owner.ops')) and not re.search(r'[)）]$', name):
                who[name].add(ex['id'])
            if phone:
                phones[phone].add(ex['id'])
        b = (P.get('info') or {}).get('bldgId')
        if b:
            ids[b].add(ex['id'])
    if not args:
        for name, e in sorted(who.items(), key=lambda x: -len(x[1])):
            if len(e) > 3:
                say('WARN', 'all', 'across', f"the name {name} is a person in {len(e)} examples: {', '.join(sorted(e))}")
        for b, e in ids.items():
            if len(e) > 1:
                say('WARN', 'all', 'across', f"asset identifier {b} is used in {len(e)} examples: {', '.join(sorted(e))}")
    OUT.sort()
    for _, l in OUT:
        print(l)
    ne = sum(1 for s, _ in OUT if s == 0)
    print(f'\n{ne} errors, {len(OUT) - ne} warnings in {len(exs) if not args else len(args)} examples.')
    if '--check' in sys.argv and ne:
        sys.exit(1)


if __name__ == '__main__':
    main()
