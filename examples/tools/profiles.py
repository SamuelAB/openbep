"""What makes each example its own project: dates, people, money, firm codes and element rows.

make_examples.py builds a plan from a shared base, then apply() below gives it its own schedule, team, contract amounts,
funding, identifiers and element types, so that no two examples share the same dates or the same people.
Every name is invented: an initial and a surname, with telephone numbers from the range reserved for fiction (555-01xx).
"""
import copy, datetime, hashlib, json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))

TM = None    # the translation tables of make_examples.py: {language: {sentence: translation}}
BASE = None  # the base plans of make_examples.py


def t3(P_lang, en, fr, ja):
    """One sentence in three languages: returns the plan's own language and records the other two for translate()."""
    s = {'en': en, 'fr': fr, 'ja': ja}
    for L in ('en', 'fr', 'ja'):
        if L != P_lang:
            TM[L][s[P_lang]] = s[L]
    return s[P_lang]


# ---------------------------------------------------------------- schedule
FR_HOLIDAYS = ((7, 18, 8, 6), (12, 18, 12, 31), (1, 1, 1, 6))
ORDER = ['start', 'exist', 'concept', 'freeze', 'prelim50', 'prelim100', 'final50', 'ops60', 'final90', 'final100']
SHARE = dict(exist=.12, concept=.27, freeze=.31, prelim50=.42, prelim100=.56, final50=.72, ops60=.77, final90=.91, final100=1.0)


def friday(d, holidays=FR_HOLIDAYS):
    """The Friday of that week, moved past the summer and year-end closures."""
    d += datetime.timedelta(days=(4 - d.weekday()) % 7)
    while any((a, b) <= (d.month, d.day) <= (c, e) for a, b, c, e in holidays):
        d += datetime.timedelta(days=7)
    return d


def schedule(start, design, procure, build, close=2, holidays=FR_HOLIDAYS):
    """Milestone dates from a start date and lengths in months: design, procurement, construction, close-out."""
    m = lambda x: datetime.timedelta(days=round(x * 30.44))
    day = lambda d: friday(d, holidays)
    s = datetime.date.fromisoformat(start)
    out, last = {'start': s}, s
    for k in ORDER[1:]:
        d = day(s + m(design * SHARE[k]))
        while d <= last:
            d = day(d + datetime.timedelta(days=1))
        out[k] = last = d
    out['award'] = day(out['final100'] + m(procure))
    c = out['award'] + m(1)
    c += datetime.timedelta(days=(7 - c.weekday()) % 7)
    while any((a, b) <= (c.month, c.day) <= (x, y) for a, b, x, y in holidays):
        c += datetime.timedelta(days=7)
    out['cstart'] = c
    out['subst'] = day(c + m(build))
    out['handover'] = day(out['subst'] + m(close))
    out['ops12'] = day(out['subst'] + m(12))
    return {k: v.isoformat() for k, v in out.items()}


# ---------------------------------------------------------------- people
NAMES = {
    'qc': 'Bélanger Caron Desrosiers Nadeau Poirier Thibault Lavoie Ouellet Fournier Girard Lapointe Mercier Paquette Rioux Savard Turcotte Vachon Boisvert Charron Drouin Émond Falardeau Guay Hébert Jobin Khelifi Labrecque Marcoux Nguyen Ostiguy Plourde Quirion Rahmani Séguin Trépanier Vézina Asselin Benoît Cloutier Diallo Gauthier Haddad Jean-Louis Lemieux Morin Pham Robitaille Simard'.split(),
    'ca': 'Anderson Bhatt Campbell Dhillon Edwards Fraser Grewal Huang Ivanova Johal Kowalski Leung MacDonald Nasser Okafor Patel Quinn Redcrow Singh Thompson Usman Vandenberg Wong Yamada Zhang Baker Chen Douglas Friesen Gill Hughes Kaur Lam Murray Novak Osei'.split(),
    'us': 'Alvarez Brooks Carter Dominguez Ellis Foster Garza Hayes Jackson Kim Lopez Mitchell Nolan Ortiz Price Ramirez Stewart Tran Vasquez Walker'.split(),
}
INITIALS = 'A B C D E F G H I J K L M N P R S T V Y'.split()


class Cast:
    """Invented names and telephone numbers, the same ones at every run."""
    def __init__(self, ex, pool, area):
        self.h = int(hashlib.sha1(ex.encode()).hexdigest(), 16)
        self.pool, self.area, self.n = NAMES[pool], area, 0

    def name(self):
        i = self.n
        self.n += 1
        return f'{INITIALS[(self.h // 97 + i * 7) % len(INITIALS)]}. {self.pool[(self.h + i * 5) % len(self.pool)]}'

    def phone(self):
        return f'{self.area}-555-01{(self.h // 31 + self.n * 3) % 100:02d}'


def mail(name):
    import unicodedata
    a = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z.-]', '', a.replace('. ', '.')) + '@example.com'


PAREN = re.compile(r'\s*[(（][^()（）]*(?:inscrire|désigner|enter|named|記入)[^()（）]*[)）]$')
is_open = lambda s: bool(PAREN.search(s or ''))   # "… (nom à inscrire)": a name still to fill in


def title(P, s):
    """'Directrice de projets (nom à inscrire)' -> 'Directrice de projets', with its translations."""
    out = PAREN.sub('', s)
    for L in TM:
        if L != P['lang'] and s in TM[L]:
            TM[L].setdefault(out, PAREN.sub('', TM[L][s]))
    return out


def example_name(P, s):
    """'Firme de génie civil (à inscrire)' -> 'Firme de génie civil (exemple)'."""
    tail = {'fr': ' (exemple)', 'en': ' (example)', 'ja': '（例）'}
    base = title(P, s)
    out = base + tail[P['lang']]
    for L in TM:
        if L != P['lang'] and base in TM[L]:
            TM[L].setdefault(out, TM[L][base] + tail[L])
    return out


def titled_org(P, who, org):
    """Keeps the person's title beside the organization once the name is an invented one."""
    if not is_open(who):
        return org
    t = title(P, who)
    org = example_name(P, org) if is_open(org) else org
    out = f'{t} · {org}'
    for L in TM:
        if L != P['lang'] and t in TM[L] and org in TM[L]:
            TM[L].setdefault(out, f'{TM[L][t]} · {TM[L][org]}')
    return out


PROOF = {   # role: the kind of experience, in three languages
    'bimm': ('BIM management', 'Gestion BIM', 'BIMマネジメント'), 'coord': ('BIM coordination', 'Coordination BIM', 'BIMコーディネーション'),
    'mod': ('Modelling', 'Modélisation', 'モデル作成'), 'energy': ('Energy modelling', 'Modélisation énergétique', 'エネルギー解析'),
    'code': ('Code reviews', 'Analyses de code', '法規の確認'), 'est': ('Estimates from the model', 'Estimations tirées de la maquette', 'モデルからの積算'),
    'integ': ('Commissioning', 'Mise en service', 'コミッショニング'), 'viz': ('Renderings and review sessions', 'Rendus et séances de revue', 'レンダリングとレビュー'),
    'fm': ('Asset data', 'Données d’actifs', '資産データ'), 'sec': ('Information security', 'Sécurité de l’information', '情報セキュリティ'),
    'scan': ('Surveys and scans', 'Relevés et balayages', '測量・スキャン'), 'sched': ('4D scheduling', 'Planification 4D', '4D工程計画')}


def proof(P, x, sector, k):
    r = PROOF[x['role']]
    # A count a reader can believe: it grows with the person's years, and nobody has more than one project every two years.
    n = min(2 + (k * 5 + k // 3 + len(sector[0])) % 7, max(1, (x.get('yrs') or 4) // 2))
    if x.get('skill') == 'junior' and x.get('proof'):
        return x['proof']   # a junior keeps the line written for them ("Première coordination BIM")
    return t3(P['lang'], f'{r[0]}, {n} project{"s" if n > 1 else ""} ({sector[0]})', f'{r[1]}, {n} projet{"s" if n > 1 else ""} ({sector[1]})', f'{r[2]}{n}件（{sector[2]}）')


def cast_people(P, pr, ex):
    c = Cast(ex, pr.get('pool', 'qc'), pr['area'])
    o = P['owner']
    if o['lead'].get('name') and is_open(o['lead']['name']):
        o['lead']['org'] = titled_org(P, o['lead']['name'], o['lead']['org'])
        o['lead']['name'] = c.name()
    if o['lead'].get('name'):
        o['lead'].update(phone=c.phone(), email=mail(o['lead']['name']) if o['lead']['name'].isascii() or P['lang'] != 'ja' else o['lead'].get('email', ''))
    if is_open((o.get('ops') or {}).get('name')):
        o['ops']['org'] = titled_org(P, o['ops']['name'], o['ops']['org'])
        o['ops']['name'] = c.name()
        o['ops']['email'] = mail(o['ops']['name'])
    cap = o.get('cap') or {}
    if is_open(cap.get('advName')):
        cap['advName'] = c.name()
    if is_open(cap.get('advOrg')):
        cap['advOrg'] = example_name(P, cap['advOrg'])
    for f in P['firms']:
        if is_open(f.get('name')):
            f['name'] = example_name(P, f['name'])
        f['phone'] = c.phone()
        f['contact'] = c.name()
        f['email'] = mail(f['contact'])
        if is_open(f.get('checker')) or (f.get('ai') not in (None, '', 'none') and not f.get('checker')):
            f['checker'] = c.name()
    for k, x in enumerate(P['people']):
        team = bool(re.search(r'\(\d+\)$', x['name']))   # "Équipe de modélisation … (4)" stays a team
        if not team:
            x['name'] = c.name()
            x['email'] = mail(x['name'])
        if team and ex in TEAMS:
            x['name'] = t3(P['lang'], *TEAMS[ex][0 if x['firm'] == 0 else 1])
        x['phone'] = '' if team else c.phone()
        # Experience that adds up: never more years on the tool than in the trade, and a senior has at least eight years.
        if x.get('yrsTool', 0) > x.get('yrs', 0):
            x['yrs'] = x['yrsTool'] + 2
        if x.get('skill') == 'senior' and 0 < x.get('yrs', 0) < 8:
            x['yrs'] = 8 + k % 5
        if pr.get('sector') and ex not in KEEP_PROOF:
            x['proof'] = proof(P, x, pr['sector'], k)
        if P['project'].get('sensitivity') not in (None, 'public', 'normal'):
            x['clr'], x['clrOk'] = ('rel' if P['project'].get('juris') == 'fed' else 'own'), True


# The modelling teams of plans that are not ordinary buildings: (first team, second team), named for their work.
TEAMS = {
    'train-grande-vitesse': (('Modelling team, track and platforms (6)', 'Équipe de modélisation, voie et plateformes (6)', 'モデル作成チーム（軌道・路盤）(6)'), ('Modelling team, signalling and overhead line (4)', 'Équipe de modélisation, signalisation et caténaire (4)', 'モデル作成チーム（信号・架線）(4)')),
    'ville-usine-eau': (('Modelling team, process and piping (4)', 'Équipe de modélisation, procédé et tuyauterie (4)', 'モデル作成チーム（プロセス・配管）(4)'), ('Modelling team, electrical and controls (3)', 'Équipe de modélisation, électricité et contrôle (3)', 'モデル作成チーム（電気・制御）(3)')),
    'industriel-usine': (('Modelling team, process and clean rooms (4)', 'Équipe de modélisation, procédé et salles propres (4)', 'モデル作成チーム（プロセス・クリーンルーム）(4)'), ('Modelling team, clean utilities and electrical (4)', 'Équipe de modélisation, utilités propres et électricité (4)', 'モデル作成チーム（クリーンユーティリティ・電気）(4)')),
    'stade-toiture': (('Modelling team, enclosure and roof (3)', 'Équipe de modélisation, enveloppe et toiture (3)', 'モデル作成チーム（外装・屋根）(3)'), ('Modelling team, technical ring (3)', 'Équipe de modélisation, anneau technique (3)', 'モデル作成チーム（設備リング）(3)')),
    'centre-donnees': (('Architecture modelling team (3)', 'Équipe de modélisation en architecture (3)', '意匠モデル作成チーム(3)'), ('Modelling team, power and cooling modules (6)', 'Équipe de modélisation, modules électriques et de refroidissement (6)', 'モデル作成チーム（電源・冷却モジュール）(6)')),
    'ville-caserne': (('Architecture modelling team (2)', 'Équipe de modélisation en architecture (2)', '意匠モデル作成チーム(2)'), ('Mechanical and electrical modelling team (2)', 'Équipe de modélisation en mécanique et électricité (2)', '機械・電気モデル作成チーム(2)')),
}
KEEP_PROOF = {'electricite-poste', 'infrastructures-pavillon', 'japon-entrepot', 'us-retail-store'}


# ---------------------------------------------------------------- English plans: the details a finished plan has
def mature_en(P):
    """The English base is the Builder's school example, with gaps left on purpose for training. A finished example has them settled."""
    F = BASE['fr']
    P['comm'].update({k: copy.deepcopy(v) for k, v in F['comm'].items() if k not in ('cdeName', 'cde', 'hol')})
    P['practices'] = dict(F['practices'])
    P['raci'].update(F['raci'])
    P['kpiA'] = copy.deepcopy(F['kpiA'])
    P['sw'] = copy.deepcopy(F['sw'])
    P['elUse'] = dict(F['elUse'])
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': True}
    P['award'] = 'qp'
    P['owner']['design'] = {'options': 2, 'hours': 120, 'rate': 165, 'show': 'biweekly'}
    P['owner']['provides'].update(decider=True, surveys=True)
    P['owner']['cap'].update(have=8)
    if P['owner']['lead'].get('name'):
        P['owner']['lead'].update(yrs=7, cert=True, pc='ws', vr=True)
    if 'prefab.codes' in P['opts']:
        P['ud']['prefab'] = {'by': 'contractor', 'chk': 'lead', 'due': 'cstart', 'fmts': {'native': True}}
    f2 = P['firms'][2]
    for f in P['firms']:
        f.update(tested=True, stations=6, cpu=f2['cpu'], ram=64, gpu=f2['gpu'])
        f.setdefault('auth', 'revit')
        f['host'] = 'us' if P.get('country') == 'us' else 'canada'
        if f.get('ai') == 'chatgpt':
            f['ai'] = 'copilot'
    ppl = P['people']
    ppl[0].update(pct=40, yrs=11, yrsTool=9, pc=copy.deepcopy(ppl[6]['pc']))
    for x in ppl:
        if x['skill'] == 'intern':
            x.update(skill='inter', pct=100, yrs=4, yrsTool=4)
        x.update(cv=True, test='pass', sample='good', refs='sat')
    ppl[4]['pct'] = 60
    ppl[5]['pct'] = 60
    ppl[6]['pct'] = 80


def add_firm(P, role, name, disc, code, auth='revit'):
    f = copy.deepcopy(P['firms'][1])
    f.update(role=role, name=name, disc=disc, code=code, auth=auth, stations=2, ai='none', aiUses={}, checker='')
    P['firms'].append(f)
    return str(len(P['firms']) - 1)


def add_person(P, firm, role, pct, skill='inter', yrs=7):
    P['people'].append({'name': 'X (name to enter)', 'role': role, 'firm': int(firm), 'skill': skill, 'pct': pct, 'proof': '', 'email': '', 'phone': '', 'yrs': yrs, 'yrsTool': yrs - 1,
                        'test': 'pass', 'sample': 'good', 'refs': 'sat', 'cv': True})


def civil_en(P):
    """The site and utilities have an author of their own."""
    n = add_firm(P, 'Civil engineer', t3('en', 'Civil engineer (example)', 'Firme de génie civil (exemple)', '土木設計者（例）'),
                 t3('en', 'Site grading, drainage, underground services', 'Nivellement du site, drainage, services enfouis', '敷地造成、排水、埋設設備'), 'CIVIL', 'civil3d')
    TM['fr'].setdefault('Civil engineer', 'Ingénieur civil')
    TM['ja'].setdefault('Civil engineer', '土木設計者')
    P['resp']['civil'] = {'des': n, 'con': n}
    add_person(P, n, 'coord', 25)
    add_person(P, n, 'mod', 50)


BUILDERS = {
    'cm': ('CM', ('Construction manager', 'Gérant de construction', 'コンストラクションマネージャー'), ('Site coordination, work packages, as-built records', 'Coordination de chantier, lots de travaux, relevés tel que construit', '施工調整、工事パッケージ、竣工記録')),
    'ipd': ('CON', ('General contractor', 'Entrepreneur général', '総合建設会社'), ('Construction input from concept, trade coordination, as-built records', 'Apport de l’entrepreneur dès le concept, coordination des corps de métier, relevés tel que construit', 'コンセプト段階からの施工知見、専門工事の調整、竣工記録')),
    'db': ('CON', ('Design-builder', 'Concepteur-constructeur', '設計施工者'), ('Construction, coordination on site, fabrication models, as-built records', 'Construction, coordination de chantier, maquettes de fabrication, relevés tel que construit', '施工、現場調整、製作モデル、竣工記録')),
}


BUILDERS['ccp'] = BUILDERS['db']   # progressive design-build: same party, chosen before the design starts


def builder(P, kind, models=True):
    """The party that builds, when it is at the table before the design is finished."""
    code, role, disc = BUILDERS[kind]
    L = P['lang']
    ex = t3(L, role[0] + ' (example)', role[1] + ' (exemple)', role[2] + '（例）')
    n = add_firm(P, t3(L, *role), ex, t3(L, *disc), code)
    if models:
        for v in P['resp'].values():
            v['con'] = n
    add_person(P, n, 'bimm', 40, 'senior', 11)
    add_person(P, n, 'coord', 70)
    P['mea'] = {}


# Firms a card's story turns on, beyond the designers and the builder: (role, name, scope) in English, French, Japanese; code; authoring tool;
# the disciplines it models in construction; the roles it brings.
PARTNERS = {
    'bc-school-timber': [(('Mass timber fabricator', 'Fabricant de la structure en bois massif', 'マスティンバー製作会社'),
                          ('Shop model of columns, beams and floor panels at LOD 400, cut files for the machines', 'Maquette d’atelier des poteaux, poutres et panneaux de plancher au LOD 400, fichiers de taille pour les machines', '柱・梁・床パネルのLOD 400製作モデル、加工機用データ'),
                          'TIMBER', 'other', ('str',), ('coord', 'mod'))],
    'stade-toiture': [(('Steel and cable fabricator', 'Fabricant de la charpente d’acier et des câbles', '鉄骨・ケーブル製作会社'),
                       ('Fabrication model of the roof steel and cables at LOD 400', 'Maquette de fabrication de l’acier et des câbles de la toiture au LOD 400', '屋根の鉄骨とケーブルのLOD 400製作モデル'),
                       'STEEL', 'tekla', ('str',), ('coord', 'mod'))],
    'universite-laboratoires': 'trades', 'ab-recreation-ipd': 'trades',
    'on-hospital-p3': [(('Maintenance service provider', 'Fournisseur de services d’entretien', '維持管理会社'),
                        ('Maintains the building for 30 years for the project company; receives and checks the asset data', 'Entretient le bâtiment pendant 30 ans pour la société de projet; reçoit et vérifie les données d’actifs', '事業会社のために30年間建物を維持管理。資産データを受領・確認'),
                        'FM', '', (), ())],
}
TRADES = [(('Mechanical trade partner', 'Entrepreneur spécialisé en mécanique', '機械設備の専門工事会社'),
           ('Models and installs ventilation, piping, plumbing and fire protection', 'Modélise et installe la ventilation, la tuyauterie, la plomberie et la protection incendie', '換気・配管・給排水・消火設備のモデル作成と施工'),
           'MTRADE', 'revit', ('mech', 'plumb', 'fire'), ('coord', 'mod')),
          (('Electrical trade partner', 'Entrepreneur spécialisé en électricité', '電気設備の専門工事会社'),
           ('Models and installs power distribution, lighting and low-voltage systems', 'Modélise et installe la distribution électrique, l’éclairage et les systèmes à basse tension', '配電・照明・弱電設備のモデル作成と施工'),
           'ETRADE', 'revit', ('elec',), ('coord', 'mod'))]


def partners(P, ex):
    L = P['lang']
    for role, disc, code, auth, models, roles in (TRADES if PARTNERS.get(ex) == 'trades' else PARTNERS.get(ex, ())):
        n = add_firm(P, t3(L, *role), t3(L, role[0] + ' (example)', role[1] + ' (exemple)', role[2] + '（例）'), t3(L, *disc), code, auth or 'revit')
        if not auth:
            P['firms'][int(n)]['auth'] = ''
        for d in models:
            if d in P['resp']:
                P['resp'][d]['con'] = n
        for r in roles:
            add_person(P, n, r, 50 if r == 'coord' else 100)
        if code == 'FM':   # the people who will run the building answer for its data
            for x in P['people']:
                if x['role'] == 'fm':
                    x['firm'] = int(n)


# What the two milestones around the builder's arrival are called when the builder is on board before the design is finished. The Builder keeps
# "award" after the end of design, so there it names what happens at that point; the hiring itself is the mandate start (or happens during design).
METHOD_MS = {
    'cm': (None, ('Award of the first trade packages', 'Adjudication des premiers lots', '最初の工事パッケージの契約')),
    'db': (('Design-build contract signed', 'Contrat de conception-construction signé', '設計施工契約の締結'), ('Construction authorized', 'Construction autorisée', '着工の承認')),
    'ccp': (('Development agreement signed', 'Entente de développement signée', '開発協定の締結'), ('Construction phase contract signed', 'Contrat de la phase de construction signé', '施工段階契約の締結')),
    'ipd': (('Multi-party contract signed', 'Contrat multipartite signé', '多者間契約の締結'), ('Final target cost agreed, construction authorized', 'Coût cible final convenu, construction autorisée', '最終目標コストの合意、着工の承認')),
    'ppp': (('Financial close', 'Clôture financière', 'ファイナンシャルクローズ'), ('Final design accepted for construction', 'Conception définitive acceptée pour construction', '実施設計の施工承認')),
}
METHOD_MS['pppm'] = METHOD_MS['ppp']


def method_dates(P):
    """Construction management is fast-track: the first trade packages are awarded while the design is being finished,
    and work starts on site about a month later. The other early methods sign their contract at project start, and
    their second date (construction authorized) rightly stays after the design."""
    ms = P.get('ms') or {}
    if P['project'].get('deliv') != 'cm' or not all(ms.get(k) for k in ('final90', 'final100', 'award', 'cstart')):
        return
    D = datetime.date.fromisoformat
    a = friday(D(ms['final90']) + datetime.timedelta(days=14))
    if a >= D(ms['final100']):
        return
    c = a + datetime.timedelta(days=30)
    c += datetime.timedelta(days=(7 - c.weekday()) % 7)
    while any((x, y) <= (c.month, c.day) <= (z, w) for x, y, z, w in FR_HOLIDAYS):
        c += datetime.timedelta(days=7)
    if c >= D(ms['cstart']):
        return
    ms['award'], ms['cstart'] = a.isoformat(), c.isoformat()


def method_milestones(P):
    names = METHOD_MS.get(P['project'].get('deliv'))
    if not names:
        return
    i = ('en', 'fr', 'ja').index(P['lang'])
    ms = P.setdefault('msName', {})
    for key, n in zip(('start', 'award'), names):
        if n and key not in ms:
            for L, v in zip(('en', 'fr', 'ja'), n):
                if L != P['lang']:
                    TM[L].setdefault(n[i], v)
            ms[key] = n[i]


# ---------------------------------------------------------------- one line per example
# when: start, months of design, procurement, construction. money: change-order limit, holdback %, contingency %, liability per claim, in total,
# cure days, redesign hours, hourly rate. w: weights of method, team, capacity, handover, interfaces, AI (100 in all).
OFF_BLDG = ['curtain_wall', 'boiler', 'heat_exchanger', 'water_heater', 'furniture_casework', 'elevator']
S = {   # sectors, as the proof lines name them
    'pont': ('bridges and interchanges', 'ponts et échangeurs', '橋梁・インターチェンジ'), 'rue': ('streets and water mains', 'rues et aqueducs', '道路・水道管'),
    'ecole': ('schools', 'écoles', '学校'), 'sante': ('occupied hospitals', 'hôpitaux occupés', '稼働中の病院'), 'rail': ('rail lines and stations', 'lignes ferroviaires et gares', '鉄道路線・駅'),
    'tour': ('residential towers', 'tours résidentielles', '高層住宅'), 'usine': ('pharmaceutical plants', 'usines pharmaceutiques', '医薬品工場'), 'bureau': ('occupied office buildings', 'immeubles de bureaux occupés', '使用中のオフィスビル'),
    'metro': ('metro stations', 'stations de métro', '地下鉄駅'), 'logement': ('affordable housing', 'logements abordables', '低廉住宅'), 'labo': ('research laboratories', 'laboratoires de recherche', '研究施設'),
    'stade': ('stadiums and long-span roofs', 'stades et toitures de grande portée', 'スタジアム・大スパン屋根'), 'caserne': ('municipal buildings', 'bâtiments municipaux', '自治体の建物'), 'eau': ('water treatment plants', 'usines d’eau potable', '浄水場'),
    'data': ('data centres', 'centres de données', 'データセンター'), 'conv': ('office-to-housing conversions', 'conversions de bureaux en logements', 'オフィスから住宅への用途変更'), 'tourh': ('acute care hospitals', 'hôpitaux de soins de courte durée', '急性期病院'),
    'bois': ('mass timber schools', 'écoles en bois massif', 'マスティンバーの学校'), 'arena': ('arenas and pools', 'arénas et piscines', 'アリーナ・プール'), 'patri': ('heritage buildings', 'immeubles patrimoniaux', '歴史的建造物'),
    'aero': ('airport terminals', 'aérogares', '空港ターミナル'), 'ww': ('wastewater plants', 'stations d’épuration', '下水処理場'),
}
PR = {
 'electricite-poste': dict(area='514', codes={0: 'SUBST'}),
 'infrastructures-pavillon': dict(build='cm', area='514', codes={2: 'MEP'}, money=(50000, 10, 7, 10000000, 20000000, 15, 300, 170), w=(25, 25, 15, 20, 10, 5)),
 'transports-pont': dict(area='418', sector=S['pont'], when=('2027-03-01', 19, 4, 25), codes={1: 'ROAD'}, money=(40000, 10, 10, 5000000, 10000000, 15, 160, 160), w=(30, 25, 20, 10, 15, 0)),
 'ville-rue': dict(area='819', sector=S['rue'], codes={1: 'LAND'}, money=(10000, 10, 10, 2000000, 2000000, 10, 60, 145), w=(35, 30, 20, 15, 0, 0)),
 'css-ecole': dict(area='418', sector=S['ecole'], when=('2027-02-01', 13, 2.5, 14), award='qbs', fund=('gov', 'Ministry program for new classrooms (program to confirm)', 'Programme ministériel d’ajout d’espace (programme à confirmer)', '教室増設のための省のプログラム（要確認）'),
      codes={2: 'MEP'}, money=(10000, 10, 10, 1000000, 2000000, 10, 60, 140), w=(30, 35, 15, 20, 0, 0), off=['curtain_wall', 'elevator', 'heat_exchanger']),
 'sante-bloc-operatoire': dict(build='cm', gas=True, area='819', sector=S['sante'], when=('2027-04-05', 15, 2, 22), award='qbs', fund=('capital', 'Quebec Infrastructure Plan (PQI)', 'Plan québécois des infrastructures (PQI)', 'ケベック州インフラ計画（PQI）'),
      codes={2: 'MEP'}, money=(30000, 10, 12, 5000000, 10000000, 10, 180, 170), w=(25, 25, 15, 20, 15, 0), on=['vav_box', 'generator', 'specialty_equipment', 'comm_security_device'], off=['curtain_wall', 'roof', 'boiler']),
 'train-grande-vitesse': dict(build='ccp', area='514', sector=S['rail'], when=('2027-05-03', 30, 6, 66), close=4, award='collab', fund=('gov', 'Government appropriations, by phase', 'Crédits gouvernementaux, par phase', '政府予算（段階別）'),
      codes={0: 'RAIL', 1: 'STRUCT', 2: 'SYS', 3: 'CIVIL'}, money=(100000, 10, 15, 25000000, 50000000, 20, 600, 185), w=(25, 25, 20, 10, 20, 0)),
 'promoteur-tour': dict(build='cm', area='514', sector=S['tour'], when=('2027-02-15', 15, 1, 35), award='qp', fund=('capital', 'Developer’s equity and construction loan', 'Mise de fonds du promoteur et prêt à la construction', '開発事業者の自己資金と建設融資'),
      codes={2: 'MEP'}, money=(20000, 10, 5, 5000000, 5000000, 10, 100, 155), w=(30, 25, 30, 10, 0, 5), on=['pile', 'cooling_tower', 'chiller', 'generator']),
 'industriel-usine': dict(build='cm', area='450', sector=S['usine'], when=('2027-01-18', 12, 1.5, 21), award='qp', fund=('capital', 'Company capital budget, phase 2', 'Budget d’immobilisations de l’entreprise, phase 2', '企業の設備投資予算（第2期）'),
      codes={0: 'PROC', 2: 'MEP'}, money=(25000, 10, 8, 10000000, 10000000, 5, 150, 175), w=(20, 20, 25, 15, 20, 0), on=['chiller', 'vav_box', 'generator', 'specialty_equipment'], off=['curtain_wall', 'elevator', 'window', 'furniture_casework', 'ramp']),
 'fonds-immeuble': dict(area='514', sector=S['bureau'], when=('2027-03-15', 9, 2, 15), award='qp', fund=('capital', 'Fund’s building improvement budget', 'Budget d’amélioration de l’immeuble du fonds', 'ファンドの建物改修予算'),
      codes={2: 'MEP', 3: 'SURV'}, money=(15000, 10, 10, 2000000, 5000000, 10, 80, 150), w=(30, 30, 20, 20, 0, 0), on=['vav_box', 'chiller', 'cooling_tower'], off=['footing', 'elevator', 'stair', 'ramp', 'site_terrain', 'paving_parking', 'utility_pipe', 'utility_structure', 'specialty_equipment']),
 'transport-station': dict(area='514', sector=S['metro'], when=('2027-02-08', 16, 4, 31), award='qp', fund=('mixed', 'Accessibility program, agency and government shares', 'Programme d’accessibilité, parts de la société et du gouvernement', 'バリアフリー化事業（事業者と政府の分担）'),
      codes={2: 'MEP'}, money=(20000, 10, 12, 5000000, 5000000, 10, 120, 155), w=(25, 25, 15, 15, 20, 0), on=['elevator', 'retaining_wall', 'signage'], off=['boiler', 'heat_exchanger', 'water_heater', 'plumbing_fixture', 'furniture_casework', 'paving_parking', 'window']),
 'habitation-logements': dict(area='418', sector=S['logement'], when=('2027-03-08', 9, 1, 19), award='qp', fund=('mixed', 'Affordable housing program, municipal share and mortgage', 'Programme de logement abordable, part municipale et prêt hypothécaire', '低廉住宅プログラム、市の負担、住宅ローン'),
      codes={2: 'MEP'}, build='db', money=(10000, 10, 5, 2000000, 5000000, 10, 60, 140), w=(30, 30, 25, 15, 0, 0), off=['curtain_wall', 'heat_exchanger', 'boiler', 'specialty_equipment', 'comm_security_device']),
 'universite-laboratoires': dict(area='819', sector=S['labo'], when=('2027-01-25', 17, 1.5, 27), award='collab', fund=('mixed', 'University capital budget, research grants and donations', 'Budget d’immobilisations de l’université, subventions de recherche et dons', '大学の資本予算、研究助成金、寄付'),
      codes={2: 'MEP'}, build='ipd', money=(40000, 10, 6, 5000000, 10000000, 15, 240, 165), w=(25, 30, 20, 15, 10, 0), on=['vav_box', 'chiller', 'cooling_tower', 'generator', 'specialty_equipment']),
 'stade-toiture': dict(build='ccp', area='514', sector=S['stade'], when=('2027-06-07', 20, 2, 42), award='collab', fund=('gov', 'Government loan and contribution', 'Prêt et contribution du gouvernement', '政府の融資と拠出'),
      codes={2: 'MEP', 3: 'SURV'}, money=(75000, 10, 15, 15000000, 30000000, 15, 400, 180), w=(30, 30, 20, 5, 15, 0), on=['structural_member', 'comm_security_device'],
      off=['door', 'wall_interior', 'wall_exterior', 'ceiling', 'furniture_casework', 'plumbing_fixture', 'elevator', 'water_heater', 'boiler', 'heat_exchanger', 'window', 'curtain_wall', 'air_terminal', 'ramp', 'space', 'zone', 'footing', 'slab', 'paving_parking', 'utility_pipe', 'utility_structure', 'wiring_device']),
 'ville-caserne': dict(area='450', sector=S['caserne'], when=('2027-04-12', 10, 3, 13), award='qp', fund=('mixed', 'City capital program and municipal building grant', 'Programme d’immobilisations de la Ville et subvention pour bâtiments municipaux', '市の資本計画と自治体建物の補助金'),
      codes={2: 'MEP'}, money=(8000, 10, 10, 1000000, 2000000, 10, 40, 140), w=(35, 35, 15, 15, 0, 0), on=['generator'], off=['curtain_wall', 'elevator', 'heat_exchanger', 'ramp', 'specialty_equipment'], small=True),
 'ville-usine-eau': dict(build='ccp', area='450', sector=S['eau'], when=('2027-02-22', 17, 2, 32), award='qp', fund=('mixed', 'City water reserve and government water infrastructure program', 'Réserve pour l’eau de la Ville et programme gouvernemental d’infrastructures d’eau', '市の水道準備金と政府の水道インフラ事業'),
      codes={0: 'PROC', 2: 'MEP'}, money=(35000, 10, 12, 10000000, 10000000, 15, 200, 165), w=(25, 25, 20, 15, 15, 0), on=['generator'], off=OFF_BLDG + ['ceiling', 'window', 'ramp', 'paving_parking']),
 'centre-donnees': dict(area='450', sector=S['data'], when=('2027-01-11', 9, .5, 15), close=1, award='qp', fund=('capital', 'Operator’s capital budget', 'Budget d’immobilisations de l’exploitant', '運営事業者の設備投資予算'),
      codes={2: 'MEP'}, build='db', money=(50000, 5, 5, 10000000, 25000000, 5, 200, 180), w=(20, 20, 35, 15, 10, 0), on=['generator', 'transformer', 'distribution_board', 'cable_carrier', 'chiller', 'cooling_tower', 'comm_security_device'], off=['boiler', 'water_heater', 'curtain_wall', 'window', 'furniture_casework', 'elevator', 'ramp', 'ceiling', 'stair']),
 'bureaux-logements': dict(build='cm', area='514', sector=S['conv'], when=('2027-04-19', 12, 1, 23), award='qp', fund=('capital', 'Developer’s equity and construction loan', 'Mise de fonds du promoteur et prêt à la construction', '開発事業者の自己資金と建設融資'),
      codes={2: 'MEP', 3: 'SURV'}, money=(15000, 10, 12, 3000000, 5000000, 10, 120, 150), w=(30, 25, 25, 10, 5, 5), on=['vav_box', 'cooling_tower'], off=['footing', 'site_terrain', 'paving_parking', 'utility_pipe', 'utility_structure', 'boiler', 'ramp']),
 'on-hospital-p3': dict(gas=True, pool='ca', area='416', sector=S['tourh'], when=('2027-04-05', 18, 1, 44), award='qp', fund=('p3', 'Project company financing, repaid by monthly payments over 30 years', 'Financement de la société de projet, remboursé par paiements mensuels sur 30 ans', 'プロジェクト会社の資金調達、30年間の月次支払で返済'),
      build='db', bld=('HOSP-TWR-C', 'Municipal property roll number (example)'), money=(100000, 10, 5, 25000000, 50000000, 20, 500, 185), w=(25, 20, 20, 25, 10, 0), on=['pile', 'generator', 'chiller', 'cooling_tower', 'vav_box', 'specialty_equipment', 'comm_security_device']),
 'bc-school-timber': dict(pool='ca', area='604', sector=S['bois'], when=('2027-01-18', 12, 1, 15), award='qp', fund=('gov', 'Provincial school capital program', 'Programme provincial d’immobilisations scolaires', '州の学校施設整備プログラム'),
      build='cm', money=(15000, 10, 7, 2000000, 5000000, 10, 80, 160), w=(30, 25, 20, 15, 10, 0), on=['beam', 'structural_member', 'structural_column'], off=['elevator', 'boiler', 'curtain_wall', 'heat_exchanger']),
 'ab-recreation-ipd': dict(pool='ca', area='403', sector=S['arena'], when=('2027-02-01', 14, 1, 27), award='collab', fund=('mixed', 'City capital plan and provincial community facility grant', 'Plan d’immobilisations de la Ville et subvention provinciale aux installations communautaires', '市の資本計画と州のコミュニティ施設助成金'),
      build='ipd', money=(50000, 10, 5, 5000000, 10000000, 15, 220, 165), w=(20, 35, 20, 10, 10, 5), on=['pile', 'chiller', 'vav_box', 'specialty_equipment', 'comm_security_device'], off=['elevator', 'heat_exchanger']),
 'federal-heritage-office': dict(pool='ca', area='613', sector=S['patri'], when=('2027-05-10', 18, 1, 40), award='qp', fund=('capital', 'Department’s long-term capital plan', 'Plan d’immobilisations à long terme du ministère', '省の長期資本計画'),
      build='cm', money=(25000, 10, 15, 5000000, 10000000, 15, 260, 170), w=(25, 25, 20, 15, 10, 5), on=['vav_box', 'elevator', 'comm_security_device', 'generator'], off=['curtain_wall', 'site_terrain', 'paving_parking', 'ramp']),
 'airport-terminal': dict(pool='ca', area='204', sector=S['aero'], when=('2027-03-22', 17, 1.5, 36), award='collab', fund=('other', 'Airport improvement fees and revenue bonds', 'Frais d’améliorations aéroportuaires et obligations', '空港施設使用料と収益債'),
      build='db', money=(75000, 10, 8, 25000000, 25000000, 15, 350, 180), w=(20, 25, 20, 10, 25, 0), on=['pile', 'elevator', 'vav_box', 'signage', 'baggage_handling', 'boarding_bridge', 'comm_security_device', 'curtain_wall'], off=['boiler', 'furniture_casework']),
 'wastewater-upgrade': dict(pool='ca', area='250', sector=S['ww'], when=('2027-02-08', 12, 1, 26), award='qp', fund=('mixed', 'Utility reserve and federal-provincial infrastructure program', 'Réserve du service des eaux et programme fédéral-provincial d’infrastructures', '水道事業の準備金と連邦・州のインフラ事業'),
      build='db', codes={0: 'PROC'}, money=(30000, 10, 12, 5000000, 10000000, 10, 160, 165), w=(25, 20, 25, 15, 15, 0), on=['pile', 'generator', 'pump', 'valve', 'utility_structure'], off=OFF_BLDG + ['ceiling', 'window', 'ramp', 'paving_parking', 'sprinkler']),
 'us-retail-store': dict(pool='us', area='214', sector=None, when=('2027-01-11', 5, 1.5, 8), close=1, award='low', fund=('capital', 'Owner’s store opening program', 'Programme d’ouverture de magasins du propriétaire', '発注者の出店計画'),
      bld=('TX-P45-118', 'County appraisal district parcel ID (example)'), money=(10000, 10, 4, 1000000, 2000000, 7, 24, 150), w=(20, 20, 45, 10, 0, 5), on=['vav_box'], off=['elevator', 'stair', 'ramp', 'boiler', 'heat_exchanger', 'railing', 'curtain_wall']),
}


# What the gallery card of an example says about its people; staff() must not repair it (examples/tools/check_stories.py checks both ways).
NO_COORD = {'electricite-poste': (2,), 'transports-pont': (1,)}   # "has modellers but no BIM coordinator": the firm's index
COORD_PCT = {('promoteur-tour', 2): 15}                          # "only 6 hours a week of BIM coordination"


def staff(P, ex):
    """Weekly hours that answer the plan's own estimate, instead of one team's hours copied everywhere.

    The estimate (hours per role, and each discipline's share of the coordination) comes from the Builder, through the
    example's sheet; it depends on the BIM uses, not on the people. On the two largest project sizes the team sets a higher
    benchmark (P['need']), as step 7 invites it to. Every coordinator then gets the hours of the disciplines their firm
    models, and the other roles share what their role needs, with about 10 % in hand."""
    f = os.path.join(os.path.dirname(HERE), 'sheets', 'en', ex + '.json')
    team = json.load(open(f, encoding='utf-8')).get('team') if os.path.exists(f) else None
    if not team:
        return
    hrs = 37.5 if P.get('country') in (None, '', 'ca') else 40
    up = lambda h, least=10: min(100, max(least, 5 * math.ceil(h / hrs * 20 - 0.01)))
    big = {'large': 1.3, 'major': 1.7}.get(P['project'].get('size'), 1)
    base, split, ppl = team['need'], team['split'], P['people']
    need = {r: round(h * big) for r, h in base.items()}
    if big > 1:
        P['need'] = dict(need)
    share = lambda v, k: sum(w for d, w in split.items() if str((P['resp'].get(d) or {}).get(k, '')) == str(v))
    # someone answers for every discipline, except where the example's story is that nobody does
    have = {str(x['firm']) for x in ppl if x['role'] == 'coord'}
    if ex != 'us-retail-store':
        for i in range(len(P['firms'])):
            if share(i, 'des') and str(i) not in have and i not in NO_COORD.get(ex, ()):
                add_person(P, i, 'coord', 10)
    for x in ppl:
        if x['firm'] == 'c' and x['role'] == 'scan':   # the surveyor works for the civil or survey firm, not for a contractor yet to be named
            civ = (P['resp'].get('civil') or P['resp'].get('str') or {}).get('des')
            sv = next((i for i, g in enumerate(P['firms']) if g.get('code') == 'SURV'), None)
            x['firm'] = int(sv if sv is not None else civ)
    extra = 3   # after the estimate, the Builder adds the coordination hours of the exports the plan asks for
    for x in list(ppl):
        if x['role'] != 'coord' or (ex, x['skill']) == ('css-ecole', 'junior'):   # the story: one day a week
            continue
        if (ex, x['firm']) in COORD_PCT:   # the story: this firm gives too few hours
            x['pct'] = COORD_PCT[(ex, x['firm'])]
            continue
        s = share(x['firm'], 'des')
        if ex == 'us-retail-store' and x['firm'] == 0:   # the story: the architect coordinates for the engineers too
            s += share(1, 'des') + share(2, 'des')
        n = sum(1 for y in ppl if y['role'] == 'coord' and y['firm'] == x['firm'])
        h = 1.1 * (need.get('coord', 0) + extra) * s / n
        if h > hrs and n == 1:   # more than one person's week: the firm names a second coordinator
            add_person(P, x['firm'], 'coord', up(h / 2))
            h /= 2
        x['pct'] = up(h) if s else 20   # the builder's own coordinator checks the others
    if ex in NO_COORD or any(k[0] == ex for k in COORD_PCT):
        # The hours the short firm does not give are carried by the lead firm's coordinators, so the plan still covers its own estimate.
        short = 1.1 * (need.get('coord', 0) + extra) - sum(x['pct'] * hrs / 100 for x in ppl if x['role'] == 'coord')
        lead = [x for x in ppl if x['role'] == 'coord' and x['firm'] == 0]
        while short > 0 and lead:
            for x in lead:
                add = min(100 - x['pct'], up(short / len(lead), 5))
                x['pct'] += add
                short -= add * hrs / 100
            if short > 0:
                add_person(P, 0, 'coord', 5)
                lead = [ppl[-1]]
    for r in {x['role'] for x in ppl} - {'coord', 'mod'}:
        who = [x for x in ppl if x['role'] == r]
        tot = sum(x['pct'] for x in who) or 1
        for x in who:
            x['pct'] = up(1.1 * need[r] * x['pct'] / tot, 5 if r in ('sec', 'code', 'viz') else 10) if r in need else min(x['pct'], 10)


# Building assets in the Builder (ASSETS, group 'building'); any other asset always shows the interface criterion.
BUILDING_ASSETS = {'school', 'hospital', 'office', 'housing', 'residential', 'retail', 'justice', 'lab', 'culture', 'station',
                   'airportb', 'industrialb', 'datacentre', 'telecom'}


def fix_weights(P):
    """Bid points of the criteria the Builder shows (step 12) add up to 100, and AI use is scored.

    The interface criterion only shows for an interfaces or commissioning use, or a non-building asset; points left on a
    hidden criterion would make step 12 total 90. Hidden points go to AI use first (at least 5), then to the approach."""
    W = P.get('weights')
    if not W:
        return
    opts = P.get('opts') or {}
    inter = any(v and k.split('.')[0] in ('interfaces', 'commission') for k, v in opts.items()) \
        or P['project'].get('asset') not in BUILDING_ASSETS
    if not inter and W.get('interfaces'):
        W['ai'] = W.get('ai', 0) + W['interfaces']
        W['interfaces'] = 0
    if W.get('ai', 0) < 5:
        need = 5 - W.get('ai', 0)
        big = max((k for k in W if k != 'ai'), key=lambda k: W[k])
        W[big] -= need
        W['ai'] = 5
    ms = P.get('ms') or {}
    early = (P.get('project') or {}).get('deliv') in ('db', 'ccp', 'ipd', 'ppp', 'pppm', 'cm')
    key = 'start' if early else 'award'   # an early builder is chosen before the mandate starts, not after design
    if ms.get(key) and not (P.get('tender') or {}).get('bidDue'):   # the call for bids closes 3 weeks before that date
        import datetime as _d
        aw = _d.date.fromisoformat(ms[key])
        T = P.setdefault('tender', {})
        T['bidDue'] = (aw - _d.timedelta(days=21)).isoformat()
        T['qDue'] = (aw - _d.timedelta(days=31)).isoformat()
    if W.get('ai', 0) > 15:   # more than 15 points on AI would be odd; spread the rest back to the approach
        W['method'] += W['ai'] - 10
        W['ai'] = 10


def apply(P, ex):
    """Gives example `ex` its own schedule, team, money, identifiers and element rows."""
    pr = PR.get(ex)
    if not pr:
        return P
    L, en = P['lang'], P['lang'] == 'en'
    small_us = ex == 'us-retail-store'
    if en:
        mature_en(P)
        if ex == 'federal-heritage-office':   # work inside an existing building: no site author
            P['discOff'] = {'civil': True}
        elif 'civil' not in P['resp']:
            civil_en(P)
        if small_us:   # the story: neither engineer has a BIM coordinator, and the owner has no BIM representative
            for v in P['resp'].values():
                v['con'] = 'c'
            P['people'][5]['pct'], P['people'][6]['pct'] = 30, 20
        else:
            for f in (1, 2):
                add_person(P, f, 'coord', 40)
            for i, f in enumerate(P['firms']):
                if f.get('code') == 'BHS':
                    f.update(auth='revit')
                    add_person(P, i, 'coord', 40)
                    add_person(P, i, 'mod', 100)
    if pr.get('build'):
        builder(P, pr['build'], models=pr['build'] != 'db')
    partners(P, ex)
    method_milestones(P)
    if pr.get('when'):
        P['ms'] = schedule(*pr['when'], close=pr.get('close', 2))
    c = P['contract']
    if pr.get('fund'):
        c['fund'], c['fundNote'] = pr['fund'][0], t3(L, *pr['fund'][1:])
    if pr.get('award'):
        P['award'] = pr['award']
        if pr['award'] == 'qbs':
            P.setdefault('tender', {}).pop('formula', None)
    if pr.get('money'):
        c['coLimit'], c['hold'], c['cont'], c['pl'], c['plAgg'], c['cureDays'], h, r = pr['money']
        P['owner'].setdefault('design', {}).update(hours=h, rate=r)
    if pr.get('w'):
        P['weights'] = dict(zip(('method', 'team', 'capacity', 'handover', 'interfaces', 'ai'), pr['w']))
        assert sum(pr['w']) == 100, ex
    if P['project'].get('sensitivity') not in (None, 'public', 'normal') and ex != 'japon-entrepot':
        c['cyber'] = max(1000000, (c.get('pl') or 2000000) // 2)
    if P['project'].get('deliv') == 'ipd':   # one agreement: errors are paid from the shared risk pool
        c['coErr'] = 'pool'
    if P['project'].get('deliv') in ('db', 'ccp', 'ppp', 'pppm') and ex != 'japon-entrepot':
        c.setdefault('lev', {}).update(licence=True, bepAcc=True)
        if P['project']['deliv'] in ('ppp', 'pppm'):
            c['lev'].update(auditor=True, handback=True)
    if P['project'].get('juris') == 'private' and L == 'fr' and not (P['owner']['goals'] or {}).get('_'):
        P['owner']['goals'].pop('transparency', None)
    for i, code in (pr.get('codes') or {}).items():
        P['firms'][i]['code'] = code
    if pr.get('bld'):
        P['info']['bldgId'], P['info']['siteId'] = pr['bld']
    for e in pr.get('on', ()):
        P.setdefault('elUse', {})[e] = True
    for e in pr.get('off', ()):
        P.setdefault('elUse', {})[e] = False
    if ex not in KEEP_PROOF:
        for r in P['records']:   # the shared base's campus drawings: each project has its own
            if r.get('type') == 'cad' and r.get('made') == '2019' and r.get('err') == '10':
                r.update(made=str(2012 + Cast(ex, 'qc', '').h % 9), updated='', err=str(3 + Cast(ex, 'qc', '').h % 4))
    if pr.get('small'):
        seen, keep = set(), []
        for x in P['people']:
            k = (x['role'], x['firm']) if x['role'] == 'mod' else x['role'] if x['role'] != 'coord' else ('coord', x['firm'])
            if k in seen or x['role'] == 'energy' or k == ('coord', 3):
                continue
            seen.add(k)
            keep.append(x)
        P['people'] = keep
    for v in (P.get('cls') or {}).values():   # the owner's own coding fields, without the note that asks for their name
        if is_open(v.get('pn')):
            v['pn'] = title(P, v['pn'])
    if pr.get('gas'):   # hospitals: medical gases have their own rows in the LOD matrix
        P['discX'] = [{'id': 'medgas', 'n': t3(L, 'Medical gases', 'Gaz médicaux', '医療ガス'), 'el': [
            [t3(L, 'Sources, manifolds and alarm panels', 'Centrales, rampes et panneaux d’alarme', '供給源、マニホールド、警報盤'), '—,200,300,350,300'],
            [t3(L, 'Medical gas piping and zone valves', 'Tuyauterie et vannes de zone de gaz médicaux', '医療ガス配管と区域遮断弁'), '—,—,300,350,300'],
            [t3(L, 'Outlets and ceiling service units', 'Prises et bras plafonniers', 'アウトレットと天井供給ユニット'), '—,200,300,350,300']]}]
        P['resp']['medgas'] = dict(P['resp']['plumb'])
        old = next((r for r in P['records'] if r.get('disc') == 'mech'), None)
        if old:   # the existing building's ventilation and medical gas drawings
            P['records'].append(dict(old, disc='medgas'))
    staff(P, ex)
    if pr.get('area'):
        cast_people(P, pr, ex)
    return P
