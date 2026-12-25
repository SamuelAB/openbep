#!/usr/bin/env python3
"""Builds the example plans in examples/plans/ and the examples pages (examples/index.html, examples/fr/index.html).

Each example is a complete, editable BEP Builder plan: it opens from a link (?plan=...), and every dashboard and
graphic is computed from it, so a visitor who changes a value sees the result. Nothing in them is a picture.

Bases (in examples/tools/):
  base-fr.json        a full plan written in Quebec French (a hospital pavilion; owner left unnamed)
  base-power-fr.json  a full plan in Quebec French for a substation (owner left unnamed)
  base-ja.json        the Builder's school example as loaded in Japanese with Country Japan
  base-en.json        the Builder's school example as loaded in English with Country United States
Each example below starts from one base and changes what makes it that owner's plan. Owners stay unnamed on the
public site, except the City of Montréal (its case study is public).

Each example also has its own page (examples/<id>/index.html) that shows what the plan produces: the timeline, the LOD table
and a LOD pack for each firm. Those are taken from the plan as the Builder reads it, by examples/tools/render_sheets.js, which
writes examples/sheets/<id>.json; this script turns each sheet into a page. After changing a plan, run the three in this order:

Usage: python3 examples/tools/make_examples.py           writes the plans and pages
       node examples/tools/render_sheets.js              reads every plan in the Builder and writes its sheet
       python3 examples/tools/make_examples.py           again, so the pages follow the new sheets
       python3 examples/tools/make_examples.py --check   fails when a committed file is out of date (CI)
       node examples/tools/render_sheets.js --check      fails when a sheet no longer matches its plan (CI)
Test:  node examples/tools/test_examples.js               every plan opens with 0 blocking issues and simulates
"""
import copy, json, os, sys

# Japanese pages: decorative 計画 mark before "OpenBEP" (same as translations/build_pages.py KANJI_MARK).
KANJI_MARK = '<svg class="km km-sm" viewBox="0 0 54 28" aria-hidden="true" focusable="false"><use class="k" href="/assets/kanji.svg#km-kei" x="0" y="-.9" width="26" height="26"/><use class="k" href="/assets/kanji.svg#km-kaku" x="28" y="-.9" width="26" height="26"/><path class="dim" d="M1.5 26.5H52.5M1.5 24.5v3.5M52.5 24.5v3.5"/></svg>'

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import art
import japan
import profiles
sys.path.insert(0, os.path.join(HERE, '..', '..', 'translations', 'tools'))
import chibi  # Japanese-only chibi scenes
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'examples', 'plans')
load = lambda n: json.load(open(os.path.join(HERE, n), encoding='utf-8'))
BASE = {k: load(f'base-{k}.json') for k in ('fr', 'power-fr', 'ja', 'en')}


# Every example exists in English, French and Japanese (Sam, 2026-12-09: an English reader must never land on a French page).
# Each plan is written once, in its own language, by the code below; the other two languages are made from it with the
# translation tables in examples/tools/i18n/: plan-<lang>.json maps each sentence of a plan, as written, to that language,
# and cards.json gives the card and page texts of each example. A sentence missing from a table stops the build (--check in CI).
LANGS = ('en', 'fr', 'ja')
I18N = os.path.join(HERE, 'i18n')
TM = {L: json.load(open(os.path.join(I18N, f'plan-{L}.json'), encoding='utf-8')) if os.path.exists(os.path.join(I18N, f'plan-{L}.json')) else {} for L in LANGS}
CARDS = json.load(open(os.path.join(I18N, 'cards.json'), encoding='utf-8')) if os.path.exists(os.path.join(I18N, 'cards.json')) else {}
# Fields that hold codes, identifiers or contact details: never translated.
KEEP = {'code', 'bldgId', 'email', 'phone', 'lang', 'country', 'f', 't', 'viewName'}
MISSING = {L: set() for L in LANGS}
profiles.TM, profiles.BASE = TM, BASE


def _qa_tables():
    """Default check methods of the Builder (UDQA in app/bep-builder.html) and their French and Japanese rows in the
    dictionary, so an example never shows a deliverable with no quality check (a red ring on the step 9 timeline)."""
    import csv, re
    src = open(os.path.join(ROOT, 'app', 'bep-builder.html'), encoding='utf-8').read()
    body = re.search(r"^const UDQA=\{(.*?)\};", src, re.M).group(1)
    udqa = dict(re.findall(r"(\w+):'((?:[^'\\]|\\.)*)'", body))
    rows = {r[0]: r for r in csv.reader(open(os.path.join(ROOT, 'translations', 'canbim_strings.csv'), encoding='utf-8')) if r}
    by = {}
    for t in udqa.values():
        r = rows.get(t)
        if r and r[1] and r[2]:
            v = {'en': t, 'fr': r[1], 'ja': r[2]}
            for x in v.values():
                by[x] = v
    return udqa, by


QA_DEF, QA_T = _qa_tables()


def fill_qa(P):
    L = P.get('lang') or 'en'
    for k, d in (P.get('ud') or {}).items():
        t = QA_DEF.get(k)
        if isinstance(d, dict) and not d.get('qa') and t and t in QA_T:
            d['qa'] = QA_T[t][L]


def words(s):
    """True for a value a reader reads (a sentence, a name), false for a code, a date, a number or an e-mail."""
    import re
    if not s or re.fullmatch(r'[\d\s.,:/+()%-]*', s) or re.fullmatch(r'\S+@\S+', s) or re.fullmatch(r'\d{4}-\d\d-\d\d', s):
        return False
    if re.fullmatch(r'[A-ZÉÈ]\. \S+', s):   # an initial and a surname reads the same in every language
        return False
    if re.fullmatch(r'(?:—|\d+)(?:,(?:—|\d+))+', s):   # levels of a LOD matrix row
        return False
    return bool(re.search(r'[^\x00-\x7f]|\s|[A-Z]', s))


def translate(o, L, key=None):
    if isinstance(o, dict):
        return {k: translate(v, L, k) for k, v in o.items()}
    if isinstance(o, list):
        return [translate(v, L, key) for v in o]
    if isinstance(o, str) and key not in KEEP and words(o):
        if key == 'qa' and o in QA_T:
            return QA_T[o][L]
        if o in TM[L]:
            return TM[L][o]
        MISSING[L].add(o)
    return o


def plan_path(ex, L):
    """The plan file of an example in one language: the plan as written, or its translation."""
    return ex['plan'] if L == ex['lang'] else f"/examples/plans/{ex['id']}.{L}.openbep.json"


def page_path(ex, L):
    return 'examples/' + ex['id'] + '/' + ('' if L == 'en' else L + '/')


def base(k):
    P = copy.deepcopy(BASE[k])
    P['example'] = False   # an opened plan, not one of the Builder's two built-in examples
    for x in ('step', 'versions', 'mck', 'ledMin', 'allIss', 'fold', '_score'):
        P.pop(x, None)
    return P


def firm(P, i, **kw):
    P['firms'][i].update(kw)


def proofs(P, mapping):
    for i, t in mapping.items():
        P['people'][i]['proof'] = t


def uses(P, drop=(), add=()):
    """Switch BIM use options off (a use id drops all its options) or on (use.option)."""
    for d in drop:
        for k in [k for k in P['opts'] if k == d or k.startswith(d + '.')]:
            del P['opts'][k]
    for a in add:
        P['opts'][a] = True


def ud(P, use, **kw):
    P.setdefault('ud', {}).setdefault(use, {}).update(kw)


def els(P, on=(), off=()):
    for e in on:
        P['elUse'][e] = True
    for e in off:
        P['elUse'][e] = False


# ---------------------------------------------------------------- French: a neutral building base
def generic_fr(P):
    """The hospital base made neutral; hospital examples put their own words back."""
    P['records'][1]['parts'] = 'Services municipaux et réseaux privés du site; une partie des conduits privés est inconnue'
    firm(P, 2, disc='Mécanique, plomberie, protection incendie, électricité, régulation, énergie')
    firm(P, 5, disc='Mise en service des systèmes mécaniques et électriques')
    proofs(P, {0: 'Gestionnaire BIM de 3 projets publics', 1: 'Coordination de 2 projets institutionnels', 2: 'Coordination de 2 projets institutionnels',
               8: 'Analyses de code pour des bâtiments publics', 10: 'Mise en service de systèmes de CVCA et électriques',
               11: 'Rendus et réalité virtuelle pour les revues avec les utilisateurs', 12: 'Données d’actifs de bâtiments publics; configuration du système d’entretien',
               14: 'Conseiller en sécurité pour des bâtiments publics'})
    P['owner']['air']['system'] = 'Système de gestion de l’entretien du donneur d’ouvrage; il le nomme, avec ses champs, avant la signature du contrat de conception'
    P['owner']['ops'].update(name='Responsable de l’exploitation du bâtiment (nom à inscrire)', org='Service de l’exploitation du donneur d’ouvrage (à inscrire)')
    P['info']['split'] = 'Une par discipline; le site et le génie civil dans leur propre maquette'
    P['abp']['mech']['info'] = 'Étiquettes d’équipement, numéros de série, emplacement des robinets tels qu’installés'
    P['abp']['elec']['info'] = 'Tableaux de répartition, circuits, conduits dissimulés'
    P['abp']['civil']['info'] = 'Raccordements aux services municipaux, relevés avant remblayage'
    ud(P, 'program', tool='Fiches techniques des locaux dans la plateforme de collaboration, rédigées en ateliers avec les utilisateurs et l’exploitation')
    ud(P, 'vr', qa='Les utilisateurs et le personnel d’entretien signent le compte rendu de la séance')
    ud(P, 'interfaces', tool='Registre des interfaces avec la municipalité, le distributeur d’électricité et les réseaux de télécommunications, vérifié dans la maquette à chaque cycle')
    ud(P, 'handover', tool='Données d’actifs selon le gabarit du donneur d’ouvrage, importées dans son système d’entretien; actifs nommés selon sa convention de nommage')
    # Renovations: the two required existing-conditions uses always have someone responsible and a due milestone.
    ud(P, 'existinfo', tool='Revue des plans et des documents existants, comparés au relevé', by='lead', chk='owner', due='exist')
    ud(P, 'exist', tool='Relevé ou balayage laser des parties conservées, puis maquette des conditions existantes', by='surveyor', chk='owner', due='exist')
    coord_fr(P, 1, proof='Coordination BIM en structure, 4 bâtiments institutionnels')
    coord_fr(P, 3, proof='Coordination BIM en génie civil et travaux de site')
    return P


# ---------------------------------------------------------------- Public owners: adoption-ready details (audit 2026-12-09)
def public_fr(P, award='qbs', fund='capital', fundNote='Plan québécois des infrastructures (PQI)', current='plan'):
    """What a Quebec public owner's plan must say: designers chosen on quality only under the Loi sur les contrats des
    organismes publics (fees per the government tariff), funding from the PQI, the plan written before design starts."""
    import re
    P['award'] = award
    if award == 'qbs':
        P.setdefault('tender', {}).pop('formula', None)
    P['contract']['fund'] = fund
    if fundNote:
        P['contract']['fundNote'] = fundNote
    P['project']['current'] = current
    # Design fees: most of the fee is earned by the end of design, a share during construction, a little at hand-over.
    P['contract']['pay'] = {'concept': 10, 'prelim100': 20, 'final100': 40, 'subst': 25, 'handover': 5}
    for x in P['people']:
        x['name'] = re.sub(r' \d+ \(nom à inscrire\)$', ' (nom à inscrire)', x['name'])
    return P


def civil_fr(P):
    """A bridge or a street, not a building: no functional program, no Revit rules, civil tools, owner's own cost codes."""
    P['owner']['provides']['program'] = False
    P['owner']['goals'].pop('carbon', None)
    for k in ('warnings-max', 'one-level-set', 'elements-on-level', 'worksets-named', 'no-in-place-families', 'real-material', 'one-grid-set'):
        P['mrule'].pop(k, None)
    uses(P, drop=['coord.trades', 'qto.uniformat'])
    P['cls']['est'] = {'sys': 'owner', 'par': 'other', 'pn': 'Code d’ouvrage du bordereau du donneur d’ouvrage (à nommer)'}
    P['cls']['spec'] = {'sys': 'owner', 'par': 'other', 'pn': 'Article du devis du donneur d’ouvrage (à nommer)'}
    ud(P, 'site', tool='Surface du terrain et corridor dans Civil 3D, rattachés au relevé', by='f1')
    ud(P, 'authoring', tool='OpenRoads pour l’ouvrage d’art, Civil 3D pour les chaussées et les réseaux; fichiers natifs remis à chaque jalon')
    ud(P, 'doc2d', tool='Feuillets tirés des maquettes')
    ud(P, 'qto', tool='Quantités tirées des maquettes et classées selon le bordereau du donneur d’ouvrage')
    ud(P, 'interfaces', by='f1', tool='Registre des interfaces avec la municipalité, le distributeur d’électricité, les réseaux de télécommunications et le maintien de la circulation, vérifié dans la maquette à chaque cycle')
    P['info']['datum'] = P['info']['datum'].replace('altitudes selon le CGVD2013', 'altitudes selon le système altimétrique exigé par le donneur d’ouvrage (CGVD28 ou CGVD2013)')
    # Contacts and people named for this kind of work, not the hospital's.
    P['people'] = [x for x in P['people'] if x['role'] != 'sec']
    for x in P['people']:
        if x['role'] == 'energy':
            x['name'] = 'Analyste des risques climatiques' + PH   # the site options keep a climate risk screening
        if (x.get('pc') or {}).get('sw', '').startswith('Revit'):
            x['pc']['sw'] = 'Civil 3D, Navisworks'          # the BIM leads' computers run the civil tools the plan names
    return P


PH = ' (nom à inscrire)'


def rec(type_, disc, cover, made, rel='partial', legib='clear', parts='', madeBy='designer', avail='now', err=''):
    return {'type': type_, 'disc': disc, 'cover': cover, 'parts': parts, 'madeBy': madeBy, 'made': made, 'updated': '', 'legib': legib, 'avail': avail, 'rel': rel, 'err': err}


def coord_fr(P, firm_i, pct=30, proof='Coordination BIM de projets institutionnels', skill='inter'):
    P['people'].append({'name': 'Coordonnateur BIM' + PH, 'role': 'coord', 'firm': firm_i, 'skill': skill, 'pct': pct, 'proof': proof, 'email': f'coord{firm_i}@example.com',
                        'phone': '514-555-0900', 'yrs': 6, 'yrsTool': 6, 'test': 'pass', 'sample': 'good', 'refs': 'sat', 'cv': True})


def team_fr(P, names):
    """Firm names for the design team: names = [architecture, structure, MEP, civil, economist, commissioning, owner]."""
    for i, n in enumerate(names):
        if n:
            P['firms'][i]['name'] = n


EXAMPLES = []


def example(**meta):
    def wrap(f):
        EXAMPLES.append({**meta, 'plan': f"/examples/plans/{meta['id']}.openbep.json", 'make': f})
        return f
    return wrap


# ---------------------------------------------------------------- Quebec public owners (French)
# Montréal belongs to the Montréal case study (montreal/): the gallery links to its plan file, never a second copy.
EXAMPLES.append(dict(id='montreal', lang='fr', group='public', named=True, plan='/montreal/plan/montreal-aquatic-centre.openbep.json',
    title='Ville de Montréal : l’étude de cas',
    who='Le plan simulé de l’étude de cas de Montréal, préparé par PEB ouvert sans la participation de la Ville. Conception-soumission-construction, plusieurs firmes de conception, puis l’entrepreneur à l’adjudication.',
    story='Ouvrez le tableau de bord, puis changez une valeur dans le générateur de plan (un responsable BIM, un délai de révision du donneur d’ouvrage) : le tableau de bord suit.',
    en_title='City of Montréal: the case study',
    en_who='The simulated plan from the Montréal case study, prepared by OpenBEP without the City’s involvement. Design-bid-build, several design firms, then the contractor at award.',
    en_story='Open the dashboard, then change a value in the Builder (a BIM lead, the owner’s review time): the dashboard follows.', make=None))


@example(id='electricite-poste', lang='fr', group='public',
         title='Société d’État d’électricité : poste à 315-25 kV',
         who='Ingénierie de projets d’un grand réseau électrique. Poste en milieu urbain, outils de conception de postes à côté de Revit, SIG d’entreprise.',
         story='Le concepteur du bâtiment de commande n’a que des modélisateurs, sans coordonnateur BIM : sa courbe reste sous la cible. Nommez-lui un coordonnateur à l’étape 7 et regardez-la remonter.',
         en_title='State-owned power utility: 315-25 kV substation', en_who='Project engineering at a large power utility. Urban substation, substation design tools beside Revit, enterprise GIS.',
         en_story='The control building designer has modellers but no BIM coordinator, so its line stays under the target. Name one in step 7 and watch it rise.')
def electricite():
    P = base('power-fr')
    P['project'].update(name='Exemple : nouveau poste à 315-25 kV en milieu urbain', owner='Société d’État d’électricité (exemple)', size='large')
    for f in P['firms']:
        if f.get('role', '').startswith('Ingénieur de postes'):
            f['code'] = 'POSTE'
    P['owner']['lead'].update(name='Représentant BIM du donneur d’ouvrage (nom à inscrire)', org='Ingénierie de projets du donneur d’ouvrage (unité à inscrire)')
    public_fr(P, fund='capital', fundNote='')
    P['msName'] = {**P.get('msName', {}), 'freeze': 'Portée et critères de conception figés'}
    return P


@example(id='infrastructures-pavillon', lang='fr', group='public',
         title='Organisme public de grands projets : nouveau pavillon hospitalier',
         who='Gestionnaire de projet public pour un établissement de santé. Gérance de construction, maquettes natives et IFC publiés à chaque jalon.',
         story='Chaque firme de conception a son coordonnateur BIM. Retirez-en un à l’étape 7 et voyez quelle firme glisse sous la cible au jalon suivant.',
         en_title='Public major-projects agency: new hospital pavilion', en_who='Public project manager for a health establishment. Construction management, native models and IFC published at each milestone.',
         en_story='Each design firm has its own BIM coordinator. Remove one in step 7 and see which firm slips under the target at the next milestone.')
def infrastructures():
    P = base('fr')
    coord_fr(P, 1, proof='Coordination BIM en structure, 2 projets hospitaliers')
    coord_fr(P, 3, proof='Coordination BIM en génie civil et travaux de site')
    P['project'].update(name='Exemple : nouveau pavillon hospitalier (organisme public de grands projets)', owner='Organisme public de grands projets, pour un établissement de santé (exemple)', size='major')
    public_fr(P)
    P['msName'] = {**P.get('msName', {}), 'award': 'Adjudication des premiers lots'}
    # A major hospital pavilion: about two and a half years of design, three years of construction.
    P['ms'] = {'start': '2027-01-11', 'exist': '2027-03-26', 'concept': '2027-06-25', 'freeze': '2027-07-16', 'prelim50': '2027-11-19', 'prelim100': '2028-03-17',
               'final50': '2028-08-25', 'ops60': '2028-09-22', 'final90': '2029-01-26', 'final100': '2029-04-27', 'award': '2029-07-27', 'cstart': '2029-09-04',
               'subst': '2032-09-24', 'handover': '2032-11-19', 'ops12': '2033-11-18'}
    return P


@example(id='transports-pont', lang='fr', group='public',
         title='Ministère des transports : reconstruction d’un pont et d’un échangeur',
         who='Direction des structures d’un ministère. Ouvrage d’art et chaussées, outils civils (Civil 3D, OpenRoads), plus bas soumissionnaire.',
         story='La firme de génie routier n’a que des modélisateurs, sans coordonnateur BIM : elle remet ses données en retard. Nommez-lui un coordonnateur à l’étape 7 et comparez.',
         en_title='Transport ministry: bridge and interchange reconstruction', en_who='Structures branch of a ministry. Bridge and roadway, civil tools (Civil 3D, OpenRoads), lowest bidder.',
         en_story='The road design firm has modellers but no BIM coordinator, so its data arrives late. Name one in step 7 and compare.')
def transports():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : reconstruction d’un pont routier et de son échangeur', owner='Ministère des transports, direction générale des structures (exemple)',
                        asset='bridge', deliv='dbb', size='large', current='prelim', renovation=True, interfaces=True, sensitivity='sensitive')
    P['owner']['lead'].update(name='Ingénieure responsable de la modélisation (nom à inscrire)', org='Direction des structures du Ministère (exemple)')
    P['owner']['ops'].update(name='Responsable de l’inspection des structures (nom à inscrire)', org='Direction de l’entretien des structures (exemple)')
    P['owner']['air']['system'] = 'Système de gestion des structures du Ministère (inventaire et inspections); le Ministère en fixe les champs avant l’appel d’offres'
    P['owner']['air']['classes'] = {'civil': True, 'elec': True}
    team_fr(P, ['Firme de génie en structures d’ouvrages d’art (à inscrire)', 'Firme de génie routier (à inscrire)', 'Firme de génie électrique et éclairage routier (à inscrire)', 'Firme de géotechnique (à inscrire)', None, None, 'Ministère, direction des structures (exemple)'])
    firm(P, 0, code='STRUCT', role='Ingénieur en structures', disc='Pont, culées, piles, appareils d’appui; responsable BIM de l’équipe de conception', auth='openbridge')
    firm(P, 1, code='ROUTE', role='Ingénieur routier', disc='Tracé, profils, chaussées, drainage, signalisation', auth='civil3d')
    firm(P, 2, code='ELEC', role='Ingénieur électricien', disc='Éclairage routier, feux de circulation, systèmes de transport intelligents', auth='civil3d')
    firm(P, 3, code='GEO', role='Géotechnicien', disc='Forages, profils stratigraphiques, fondations', auth='other', authOther='Tableurs et rapports de forage')
    firm(P, 5, role='Surveillant de chantier', name='Firme de surveillance des travaux (à inscrire)', disc='Surveillance des travaux, relevés tel que construit')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, revue des maquettes aux jalons, inspection après la mise en service')
    P['resp'] = {'str': {'des': '0', 'con': 'c'}, 'civil': {'des': '1', 'con': 'c'}, 'geo': {'des': '3', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}, 'sys': {'des': '2', 'con': 'c'}}
    P['mea'] = {}
    els(P, on=['bridge_superstructure', 'bridge_substructure', 'bridge_bearing', 'road_pavement', 'road_barrier', 'signage', 'site_terrain', 'utility_pipe', 'utility_structure', 'footing', 'pile', 'retaining_wall'],
        off=['door', 'wall_interior', 'wall_exterior', 'air_terminal', 'ahu', 'plumbing_fixture', 'roof', 'curtain_wall', 'window', 'ceiling', 'stair', 'ramp', 'railing', 'furniture_casework', 'specialty_equipment',
             'elevator', 'duct', 'damper', 'pipe', 'valve', 'pump', 'boiler', 'fan', 'heat_exchanger', 'water_heater', 'sprinkler', 'fire_alarm_device', 'distribution_board', 'transformer', 'wiring_device',
             'comm_security_device', 'space', 'zone', 'structural_column', 'beam', 'structural_member', 'slab', 'cable_carrier'])
    uses(P, drop=['program', 'vr', 'energy', 'code', 'space', 'maint', 'monitor', 'security', 'commission', 'viz'])
    P['info']['split'] = 'Une maquette par ouvrage (pont, échangeur, chaussées) et par discipline; le terrain et la géotechnique dans leurs propres maquettes'
    P['info']['datum'] = 'NAD83(SCRS) / MTM, fuseau du site; altitudes selon le CGVD2013; chaînage rattaché à l’axe de la route'
    P['comm']['cdeName'] = 'Plateforme de collaboration du Ministère; les quatre états de la norme ISO 19650 y sont tenus sous forme de dossiers et de statuts'
    P['contract']['form'] = 'Contrat de services professionnels du Ministère pour la conception; contrat de construction au plus bas soumissionnaire conforme, avec le cahier des charges et devis généraux (CCDG) et les clauses BIM du présent plan'
    P['records'][1]['parts'] = 'Plans d’origine du pont (1968) numérisés; rapports d’inspection des dix dernières années'
    P['abp'] = {k: v for k, v in P['abp'].items() if k in ('civil', 'str', '_')}
    P['abp']['str'] = {'scope': 'all', 'meth': 'scan', 'by': 'surveyor', 'chk': 10, 'info': 'Appareils d’appui, joints de tablier, armatures vues avant bétonnage'}
    P['abp']['civil'].update(info='Chaussées, drainage et réseaux relevés avant remblayage')
    P['msName'] = {'subst': 'Réception provisoire des travaux', 'award': 'Adjudication du contrat de construction'}
    proofs(P, {0: 'Gestionnaire BIM de 2 projets de ponts', 1: 'Coordination de 2 échangeurs routiers', 2: 'Coordination de projets routiers'})
    P['people'] = [x for x in P['people'] if not (x['firm'] == 1 and x['role'] in ('bimm', 'coord'))]   # the road firm: modellers only
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code')]
    P['discOff'] = {'mech': True}
    P['records'] += [rec('scan', 'str', 'all', '1968', rel='unknown', legib='fair', parts='Plans d’origine du pont'), rec('pdf', 'geo', 'part', '1966', rel='partial', parts='Forages d’origine aux culées seulement'),
                     rec('pdf', 'elec', 'all', '2012', rel='partial', parts='Plans de l’éclairage routier refait en 2012')]
    public_fr(P)
    civil_fr(P)
    P['project']['sensitivity'] = 'public'
    P['records'][1].update(type='pdf', disc='str', cover='all', parts='Rapports d’inspection des dix dernières années', made='2015', madeBy='owner', rel='good')
    for i, c in enumerate(['Ingénieur en structures responsable', 'Ingénieur routier responsable', 'Ingénieur électricien responsable', 'Géotechnicien responsable', 'Estimateur responsable', 'Surveillant responsable']):
        P['firms'][i]['contact'] = c + PH
    firm(P, 4, name='Firme d’estimation (à inscrire)', role='Estimateur')
    names = {'Équipe de modélisation en architecture (4)': 'Équipe de modélisation, ouvrages d’art (4)', 'Modélisateur en structure (nom à inscrire)': 'Modélisateur, génie routier (nom à inscrire)',
             'Équipe de modélisation en mécanique et électricité (3)': 'Équipe de modélisation, éclairage et systèmes de transport intelligents (3)', 'Responsable de la mise en service (nom à inscrire)': 'Surveillant des travaux (nom à inscrire)'}
    for x in P['people']:
        x['name'] = names.get(x['name'], x['name'])
    P['people'] = [x for x in P['people'] if not (x['firm'] == 3 and x['role'] in ('mod', 'coord'))]   # geotechnics: reports, not models
    ud(P, 'existinfo', tool='Revue des plans de 1968 et des rapports d’inspection, avec vérifications sur place', by='f0', chk='owner', due='exist')
    ud(P, 'exist', tool='Balayage laser du pont existant et modélisation des éléments conservés', by='surveyor', chk='owner', due='exist')
    return P


@example(id='ville-rue', lang='fr', group='public', art='road',
         title='Municipalité : réfection d’une rue et de ses conduites',
         who='Service des infrastructures d’une ville. Chaussée, trottoirs, aqueduc et égouts refaits ensemble, outils civils, plus bas soumissionnaire.',
         story='Les plans des conduites datent de 1958 et personne n’a encore vérifié leur fiabilité : un relevé des regards et des vannes est prévu avant la conception. Déclarez-les peu fiables à l’étape 3 et voyez ce que le plan exige de plus.',
         custom=['Aucun bâtiment : les types d’éléments sont la chaussée, les trottoirs, les conduites, les regards, la signalisation et le terrain.',
                 'Outils civils (Civil 3D) nommés par firme : le plan ne suppose pas Revit.',
                 'Les conduites existantes sont relevées avant la conception, et les nouvelles sont relevées avant le remblayage.',
                 'Les données remises vont dans le système d’information géographique de la Ville, avec l’identifiant de chaque conduite.'],
         en_title='Municipality: rebuilding a street and the pipes under it', en_who='Infrastructure department of a city. Roadway, sidewalks, water main and sewers rebuilt together, civil tools, lowest bidder.',
         en_story='The pipe drawings date from 1958 and nobody has checked how reliable they are yet, so a survey of manholes and valves comes before design. Mark them unreliable in step 3 and see what more the plan asks for.')
def rue():
    P = transports()
    P['project'].update(name='Exemple : réfection d’une rue, de son aqueduc et de ses égouts', owner='Ville, service des infrastructures (exemple)',
                        asset='road', deliv='dbb', size='medium', current='concept', renovation=True, interfaces=True, sensitivity='normal')
    owner_fr(P, 'Ingénieure de projets, service des infrastructures', 'Ville, service des infrastructures (exemple)', 'Contremaître, aqueduc et égouts', 'Ville, travaux publics (exemple)',
             'Système d’information géographique de la Ville; chaque conduite, regard et vanne y porte un identifiant unique')
    team_fr(P, ['Firme de génie civil municipal (à inscrire)', 'Firme d’architecture de paysage (à inscrire)', 'Firme de génie électrique, éclairage et feux (à inscrire)', 'Firme de géotechnique et d’environnement (à inscrire)', None, None, 'Ville, service des infrastructures (exemple)'])
    firm(P, 0, code='CIVIL', role='Ingénieur civil', disc='Chaussée, drainage, aqueduc, égouts; responsable BIM de l’équipe de conception', auth='civil3d')
    firm(P, 1, code='PAYS', role='Architecte paysagiste', disc='Trottoirs, plantations, mobilier urbain', auth='civil3d')
    firm(P, 2, code='ELEC', role='Ingénieur électricien', disc='Éclairage de rue et feux de circulation', auth='civil3d')
    firm(P, 3, code='GEO', role='Géotechnicien', disc='Forages, sols contaminés, structure de chaussée', auth='other', authOther='Tableurs et rapports de forage')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, revue aux jalons, mise à jour du système d’information géographique')
    P['resp'] = {'civil': {'des': '0', 'con': 'c'}, 'geo': {'des': '3', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}, 'sys': {'des': '2', 'con': 'c'}}
    els(P, on=['road_pavement', 'road_barrier', 'signage', 'site_terrain', 'utility_pipe', 'utility_structure'],
        off=['bridge_superstructure', 'bridge_substructure', 'bridge_bearing', 'footing', 'pile', 'retaining_wall'])
    P['discOff'] = {'mech': True, 'str': True}
    P['info']['split'] = 'Une maquette pour la chaussée et les trottoirs, une pour les conduites, une pour l’éclairage; le terrain et la géotechnique dans leurs propres maquettes'
    P['info']['datum'] = 'NAD83(SCRS) / MTM, fuseau du site; altitudes selon le CGVD2013; chaînage rattaché à l’axe de la rue'
    P['comm']['cdeName'] = 'Dossier partagé de la Ville, avec les quatre états (en cours, partagé, publié, archivé) tenus par dossiers'
    P['contract']['form'] = 'Contrat de services professionnels de la Ville pour la conception; contrat de construction au plus bas soumissionnaire conforme, avec le devis de la Ville et les clauses BIM du présent plan'
    P['abp'] = {k: v for k, v in P['abp'].items() if k in ('civil', '_')}
    P['abp']['civil'].update(info='Conduites, regards, vannes et branchements relevés avant le remblayage')
    P['records'] = [rec('survey', 'civil', 'all', '2025', rel='good', parts='Relevé topographique de la rue, des bordures et des regards visibles', madeBy='surveyor'),
                    rec('scan', 'civil', 'part', '1958', rel='unknown', legib='fair', parts='Plans d’origine de l’aqueduc et des égouts; branchements non montrés'),
                    rec('pdf', 'sys', 'most', '1994', rel='partial', parts='Plans de la dernière réfection de la chaussée'),
                    rec('pdf', 'geo', 'all', '2025', rel='good', parts='Étude géotechnique et caractérisation des sols, forages aux 50 m'),
                    rec('pdf', 'elec', 'all', '2012', rel='partial', parts='Plans de l’éclairage de rue refait en 2012')]
    proofs(P, {0: 'Gestionnaire BIM de 2 réfections de rues', 1: 'Coordination de projets d’aménagement urbain', 2: 'Coordination de projets d’éclairage de rue'})
    # A city: municipal law, its own two-envelope formula, its own capital program.
    public_fr(P, award='qp', fund='mixed', fundNote='Programme d’immobilisations de la Ville, avec une aide gouvernementale pour les infrastructures d’eau (programme à préciser)', current='plan')
    P.setdefault('tender', {})['formula'] = 'pts'
    P['project']['sensitivity'] = 'public'
    P['contract']['form'] = ('Contrat de services professionnels de la Ville pour la conception; contrat de construction au plus bas soumissionnaire conforme, avec le devis de la Ville '
                             'et les clauses BIM du présent plan, adjugés selon la Loi sur les cités et villes et le règlement de gestion contractuelle de la Ville')
    P['resp'].pop('sys', None)
    P['discOff']['sys'] = True
    P['records'][2]['disc'] = 'civil'
    els(P, off=['road_barrier'])
    ud(P, 'exist', tool='Relevé des regards, vannes, bornes d’incendie et radiers; inspection télévisée des égouts', by='surveyor', chk='owner', due='exist')
    ud(P, 'existinfo', tool='Revue des plans de 1958 et de 1994, comparés au relevé des regards', by='f0', chk='owner', due='exist')
    P['cls']['est']['pn'] = 'Code d’ouvrage du bordereau de la Ville (à nommer)'
    P['cls']['spec']['pn'] = 'Article du devis de la Ville (à nommer)'
    # One street: about a year of design, one construction season.
    P['ms'] = {'start': '2027-01-11', 'exist': '2027-03-05', 'concept': '2027-04-16', 'freeze': '2027-04-30', 'prelim50': '2027-06-04', 'prelim100': '2027-07-09',
               'final50': '2027-09-17', 'ops60': '2027-10-01', 'final90': '2027-11-12', 'final100': '2027-12-17', 'award': '2028-03-17', 'cstart': '2028-05-08',
               'subst': '2028-11-10', 'handover': '2028-12-15', 'ops12': '2029-11-09'}
    # A medium street job: a small team.
    keep = {'bimm': 1, 'coord': 2}
    team = []
    for x in P['people']:
        if x['role'] in keep:
            if keep[x['role']] == 0: continue
            keep[x['role']] -= 1
        team.append(x)
    P['people'] = team
    for x in P['people']:
        if x['role'] == 'bimm': x['pct'] = 20
        if x['name'].startswith('Équipe de modélisation, ouvrages d’art'): x['name'] = 'Équipe de modélisation, génie civil municipal (2)'
        if x['name'].startswith('Modélisateur, génie routier'): x['name'] = 'Modélisateur, architecture de paysage (nom à inscrire)'
        if x['name'].startswith('Équipe de modélisation, éclairage'): x['name'] = 'Modélisateur, éclairage et feux (nom à inscrire)'
    for i, c in enumerate(['Ingénieur civil responsable', 'Architecte paysagiste responsable', 'Ingénieur électricien responsable', 'Géotechnicien responsable']):
        P['firms'][i]['contact'] = c + PH
    return P


@example(id='css-ecole', lang='fr', group='public',
         title='Centre de services scolaire : agrandissement d’une école primaire',
         who='Petite équipe des ressources matérielles, en région. Huit classes et un gymnase, école de 1962, firmes locales peu outillées en BIM.',
         story='Un plan léger, avec peu d’usages BIM. La coordonnatrice de la firme d’architecture est junior, à une journée par semaine, et les plans de l’école de 1962 ne sont pas fiables. Changez l’un ou l’autre (étape 7 ou 3) et le tableau de bord suit.',
         en_title='School service centre: primary school extension', en_who='Small facilities team in a region. Eight classrooms and a gym on a 1962 school, local firms new to BIM.',
         en_story="A light plan with few BIM uses. The architect's coordinator is junior, one day a week, and the 1962 drawings cannot be trusted. Change either (step 7 or 3) and the dashboard follows.")
def css():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : agrandissement d’une école primaire (8 classes et un gymnase)', owner='Centre de services scolaire en région (exemple)',
                        asset='school', deliv='dbb', size='medium', current='prelim', renovation=True, interfaces=False)
    P['owner'].update(maturity=0, review=10, decide=10)
    P['owner']['lead'].update(name='Régisseur des ressources matérielles (nom à inscrire)', org='Service des ressources matérielles (exemple)', cert=False, yrs=2)
    P['owner']['ops'].update(name='Contremaître de l’entretien des écoles (nom à inscrire)', org='Service des ressources matérielles, entretien (exemple)')
    P['owner']['air']['system'] = 'Logiciel d’entretien du centre de services; les fiches d’équipement à remplir sont fixées avant l’appel d’offres'
    team_fr(P, ['Firme d’architecture régionale (à inscrire)', 'Firme de génie en structure régionale (à inscrire)', 'Firme de génie mécanique et électrique régionale (à inscrire)', 'Firme de génie civil régionale (à inscrire)', None, None, 'Centre de services scolaire (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, revue aux jalons, réception des données d’entretien')
    for x in P['people']:   # the architecture firm's coordinator: junior, one day a week
        if x['firm'] == 0 and x['role'] == 'coord':
            x.update(skill='junior', pct=20, yrs=2, yrsTool=2, proof='Première coordination BIM')
    uses(P, drop=['vr', 'energy', 'code', 'qto', 'interfaces', 'monitor', 'security', 'maint', 'space', 'viz', 'commission'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code', 'integ', 'sec')]
    P['records'] += [rec('scan', 'arch', 'all', '1962', rel='unknown', legib='fair', parts='Plans d’origine numérisés'), rec('scan', 'str', 'most', '1962', rel='unknown', legib='fair', parts='Il manque les feuillets de la charpente du toit'),
                     rec('pdf', 'mech', 'part', '1994', parts='Chaufferie seulement'), rec('cloud', 'all', 'most', '2021', rel='unknown', madeBy='contractor', parts='Toute l’école sauf le gymnase, balayée lors de la réfection de la toiture')]
    P['comm']['cdeName'] = 'Dossier SharePoint du centre de services, avec des sous-dossiers pour les états en cours, partagé, publié et archivé'
    P['contract']['form'] = 'Contrats types d’un organisme public assujetti à la Loi sur les contrats des organismes publics, avec les clauses BIM du présent plan'
    P['msName'] = {'subst': 'Réception provisoire des travaux'}
    return P


@example(id='sante-bloc-operatoire', lang='fr', group='public',
         title='Établissement de santé : réaménagement du bloc opératoire en milieu occupé',
         who='Service immobilier d’un établissement de santé. Travaux par phases dans un hôpital qui reste ouvert, gaz médicaux, équipements médicaux.',
         story='Les relevés de mécanique et de gaz médicaux ne sont pas fiables : la firme de mécanique doit relever avant de modéliser, et elle part en retard. Ajoutez un balayage laser fiable à l’étape 3 et comparez.',
         en_title='Health establishment: operating suite renovation in an occupied hospital', en_who='Real estate service of a health establishment. Phased work in a hospital that stays open, medical gases, medical equipment.',
         en_story='The mechanical and medical gas records are not reliable, so the MEP firm must survey before it models and starts late. Add a reliable laser scan in step 3 and compare.')
def sante():
    P = base('fr')
    coord_fr(P, 1, proof='Coordination BIM en structure, réaménagements en milieu hospitalier')
    P['project'].update(name='Exemple : réaménagement du bloc opératoire et des soins intensifs, pavillon B (milieu occupé)', owner='Établissement de santé, service immobilier (exemple)',
                        asset='hospital', deliv='cm', size='medium', current='prelim', renovation=True, interfaces=True, sensitivity='sensitive')
    P['owner']['lead'].update(name='Chef du service immobilier (nom à inscrire)', org='Établissement de santé, service immobilier (exemple)')
    P['owner']['ops'].update(name='Responsable des services techniques du pavillon B (nom à inscrire)', org='Établissement de santé, services techniques (exemple)')
    P['records'][1].update(parts='Plans du pavillon B (1974) et des réaménagements de 2003; gaz médicaux relevés en partie seulement', rel='partial')
    P['records'] += [rec('pdf', 'arch', 'most', '2003', rel='partial', parts='Plans du réaménagement de 2003'), rec('scan', 'str', 'all', '1974', rel='unknown', legib='fair', parts='Plans de structure d’origine'),
                     rec('cad', 'mech', 'most', '2003', rel='partial', parts='Ventilation et gaz médicaux du pavillon; le bloc opératoire a été modifié depuis sans mise à jour', err='18'), rec('pdf', 'plumb', 'most', '2003', rel='partial', parts='Plomberie du pavillon, réaménagement de 2003'), rec('pdf', 'fire', 'most', '2003', rel='partial', parts='Gicleurs et alarme incendie, réaménagement de 2003'), rec('pdf', 'elec', 'most', '2003', rel='partial', parts='Électricité et réseau essentiel, réaménagement de 2003'), rec('cloud', 'all', 'part', '2026', rel='good', madeBy='surveyor', parts='Bloc opératoire et corridors techniques, balayés en 2026')]
    P['info']['split'] = 'Une par discipline; l’équipement médical et les gaz médicaux dans leur propre maquette; une maquette des phases de travaux en milieu occupé'
    ud(P, 'interfaces', tool='Registre des interfaces avec les zones qui restent ouvertes : coupures de gaz médicaux, de ventilation et d’électricité planifiées avec les soins, mesures de prévention des infections par phase')
    P['contract']['form'] = 'Contrats de services professionnels et de gérance de construction de l’établissement, avec les clauses BIM du présent plan et le devis de prévention des infections'
    P['msName'] = {'subst': 'Réception avec réserve'}
    ud(P, 'existinfo', tool='Revue des plans et des documents existants, comparés au relevé', by='lead', chk='owner', due='exist')
    ud(P, 'exist', tool='Relevé ou balayage laser des parties conservées, puis maquette des conditions existantes', by='surveyor', chk='owner', due='exist')
    return P


@example(id='train-grande-vitesse', lang='fr', group='public',
         title='Projet de train à grande vitesse : tronçon et gare',
         who='Promoteur public d’une ligne ferroviaire à grande vitesse. Partenaire privé de codéveloppement, voie, systèmes, ouvrages et une gare.',
         story='Le partenaire de codéveloppement n’est pas encore choisi : son score vient de ce que l’appel de propositions et le contrat exigent. Retirez la préqualification BIM à l’étape 12 et regardez la phase de construction baisser.',
         en_title='High-speed rail project: line section and station', en_who='Public sponsor of a high-speed rail line. Private co-development partner, track, systems, structures and a station.',
         en_story='The co-development partner is not chosen yet: its score comes from what the call for proposals and the contract ask. Remove the BIM prequalification in step 12 and watch the construction phase drop.')
def tgv():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : tronçon de ligne ferroviaire à grande vitesse et gare intermodale', owner='Promoteur public d’un train à grande vitesse (exemple)',
                        asset='rail', deliv='ccp', size='major', current='concept', renovation=False, interfaces=True, sensitivity='sensitive')
    P['owner']['lead'].update(name='Responsable de la gestion de l’information (nom à inscrire)', org='Promoteur public, direction de l’ingénierie (exemple)')
    P['owner']['ops'].update(name='Responsable de l’exploitation ferroviaire (nom à inscrire)', org='Futur exploitant (à désigner)')
    P['owner']['air']['system'] = 'Système de gestion des actifs ferroviaires du futur exploitant; ses classes d’actifs et ses champs sont fixés au contrat de codéveloppement'
    team_fr(P, ['Firme d’ingénierie ferroviaire (à inscrire)', 'Firme de génie en structures (à inscrire)', 'Firme de systèmes ferroviaires (à inscrire)', 'Firme de génie civil et géotechnique (à inscrire)', None, None, 'Promoteur public (exemple)'])
    firm(P, 0, code='FERRO', role='Ingénieur ferroviaire', disc='Tracé, voie, plateformes, responsable BIM de l’équipe de conception', auth='openroads')
    firm(P, 1, code='STRUCT', role='Ingénieur en structures', disc='Viaducs, ponts, murs de soutènement', auth='openroads')
    firm(P, 2, code='SYST', role='Ingénieur en systèmes', disc='Signalisation, caténaire, télécommunications, alimentation électrique', auth='openroads')
    firm(P, 3, code='CIVIL', role='Ingénieur civil', disc='Terrassements, drainage, géotechnique, raccordements routiers', auth='civil3d')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, contrôle de la qualité aux jalons, interfaces avec les autres exploitants')
    P['resp'] = {'civil': {'des': '3', 'con': 'c'}, 'geo': {'des': '3', 'con': 'c'}, 'str': {'des': '1', 'con': 'c'}, 'sys': {'des': '0', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}}
    P['mea'] = {'sys.1': {'by': {'concept': '2', 'prelim': '2', 'final': '2'}}}   # track and alignment by the rail engineer, signals and power by the systems firm
    els(P, on=['rail_track', 'rail_turnout', 'rail_signal', 'ocs_support', 'rail_platform', 'bridge_superstructure', 'bridge_substructure', 'bridge_bearing', 'retaining_wall', 'site_terrain', 'utility_pipe', 'utility_structure', 'cable_carrier', 'signage'],
        off=['door', 'wall_interior', 'wall_exterior', 'air_terminal', 'ahu', 'plumbing_fixture', 'roof', 'curtain_wall', 'window', 'ceiling', 'stair', 'ramp', 'railing', 'furniture_casework', 'specialty_equipment',
             'elevator', 'duct', 'damper', 'pipe', 'valve', 'pump', 'boiler', 'fan', 'heat_exchanger', 'water_heater', 'sprinkler', 'fire_alarm_device', 'distribution_board', 'transformer', 'wiring_device',
             'comm_security_device', 'space', 'zone', 'structural_column', 'beam', 'structural_member', 'slab', 'paving_parking'])
    uses(P, drop=['program', 'vr', 'code', 'space', 'maint', 'security', 'viz', 'energy'])
    P['info']['split'] = 'Une maquette par tronçon de 5 km et par discipline; la gare dans ses propres maquettes; le terrain et la géotechnique à part'
    P['info']['datum'] = 'NAD83(SCRS) / MTM, fuseaux traversés par la ligne; altitudes selon le CGVD2013; chaînage le long de l’axe de la voie'
    P['comm']['cdeName'] = 'Plateforme de collaboration du promoteur public, partagée avec le partenaire de codéveloppement; états de la norme ISO 19650'
    P['contract']['form'] = 'Entente de codéveloppement avec le partenaire privé, puis contrat de conception-construction; clauses BIM du présent plan jointes à chacun'
    P['records'][1]['parts'] = 'Emprises ferroviaires existantes, réseaux d’utilité publique, levés LiDAR aériens du corridor'
    P['abp'] = {k: v for k, v in P['abp'].items() if k in ('civil', 'elec')}
    P['msName'] = {'subst': 'Mise en service commerciale', 'award': 'Passage à la phase de réalisation'}
    # the co-development partner (contractor) has no BIM people named yet
    P['people'] = [p for p in P['people'] if not (str(p['firm']) == 'c' and p['role'] in ('bimm', 'coord', 'mod')) and p['role'] not in ('viz', 'code')]
    P['owner']['air']['classes'] = {'track': True, 'civil': True, 'elec': True}
    return P


# ---------------------------------------------------------------- Quebec private owners (French)
@example(id='promoteur-tour', lang='fr', group='private',
         title='Promoteur immobilier : tour résidentielle de 32 étages',
         who='Direction conception-construction d’un promoteur privé. Logements locatifs et condos, gérance de construction, firmes engagées de gré à gré.',
         story='La firme de mécanique et d’électricité n’a que 6 heures par semaine de coordination BIM pour une tour de 32 étages. Montez ses heures à l’étape 7 et sa courbe rattrape les autres.',
         en_title='Private developer: 32-storey residential tower', en_who='Design and construction lead at a private developer. Rental units and condos, construction management, firms hired directly.',
         en_story='The MEP firm has only 6 hours a week of BIM coordination for a 32-storey tower. Raise its hours in step 7 and its line catches up.')
def promoteur():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : tour résidentielle de 32 étages, 310 logements locatifs et 48 condos', owner='Promoteur immobilier privé (exemple)',
                        juris='private', asset='residential', deliv='cm', size='large', current='prelim', renovation=False, interfaces=False)
    P['owner'].update(maturity=2, review=5, decide=5)
    P['owner']['lead'].update(name='Directeur conception-construction (nom à inscrire)', org='Promoteur, direction conception-construction (exemple)')
    P['owner']['ops'].update(name='Gestionnaire immobilier (nom à inscrire)', org='Gestion immobilière du promoteur; syndicat de copropriété pour les condos (exemple)')
    P['owner']['air']['system'] = 'Logiciel de gestion immobilière du promoteur; pour les condos, carnet d’entretien remis au syndicat de copropriété'
    team_fr(P, ['Firme d’architecture (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Promoteur, direction conception-construction (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, décisions de conception, revue des maquettes aux jalons')
    uses(P, drop=['interfaces', 'security', 'monitor'])
    for x in P['people']:   # the MEP firm's coordinator: 6 h a week for a 32-storey tower
        if x['firm'] == 2 and x['role'] == 'coord':
            x['pct'] = 15
    P['comm']['cdeName'] = 'Plateforme de collaboration du gérant de construction, transférée au promoteur à la livraison'
    P['comm']['cde'] = 'contractor'
    P['contract']['form'] = 'Contrats de gré à gré du promoteur (services professionnels et gérance de construction), avec les clauses BIM du présent plan'
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': False}
    P['msName'] = {'subst': 'Fin des travaux et livraison des unités'}
    return P


@example(id='industriel-usine', lang='fr', group='private',
         title='Propriétaire industriel : agrandissement d’une usine en exploitation',
         who='Ingénierie des installations d’un fabricant. Procédé confidentiel, réalisé en IAGC (EPCM), usine qui reste en production.',
         story='Le procédé est confidentiel : aucune couche publique. Les soumissionnaires ne sont pas préqualifiés en BIM. Demandez cette préqualification à l’étape 12 et regardez la phase de construction monter.',
         en_title='Industrial owner: extension of a running plant', en_who='Facilities engineering at a manufacturer. Confidential process, delivered as EPCM, plant stays in production.',
         en_story='The process is confidential: no public layer. Bidders are not prequalified on BIM. Ask for it in step 12 and watch the construction phase rise.')
def industriel():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : agrandissement d’une usine de remplissage stérile, phase 2', owner='Propriétaire industriel privé (exemple)',
                        juris='private', asset='plant', deliv='cm', size='large', current='prelim', renovation=True, interfaces=True, sensitivity='sensitive')
    P['owner']['lead'].update(name='Responsable de l’ingénierie des installations (nom à inscrire)', org='Ingénierie des installations (exemple)')
    P['owner']['ops'].update(name='Responsable de la maintenance de l’usine (nom à inscrire)', org='Maintenance et fiabilité (exemple)')
    P['owner']['air']['system'] = 'GMAO de l’usine; les étiquettes d’équipement suivent la norme interne et les schémas de procédé (P&ID)'
    team_fr(P, ['Firme d’IAGC (ingénierie, approvisionnement, gérance de construction) (à inscrire)', 'Firme d’IAGC, structure (à inscrire)', 'Firme d’IAGC, mécanique et électricité (à inscrire)', 'Firme d’IAGC, génie civil (à inscrire)', None, None, 'Propriétaire industriel (exemple)'])
    firm(P, 0, role='Ingénieur de procédé', disc='Procédé, salles propres, équipements, responsable BIM de l’IAGC')
    firm(P, 1, role='Ingénieur en structure', disc='Structure, supports d’équipements lourds')
    firm(P, 2, role='Ingénieur en mécanique et électricité', disc='Utilités propres, tuyauterie de procédé, CVCA des salles propres, électricité, instrumentation')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, sécurité de l’information, réception des données d’entretien')
    P['resp'] = {'process': {'des': '0', 'con': 'c'}, 'arch': {'des': '0', 'con': 'c'}, 'str': {'des': '1', 'con': 'c'}, 'mech': {'des': '2', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}, 'civil': {'des': '3', 'con': 'c'}}
    P['mea'] = {}
    uses(P, drop=['vr', 'code', 'viz', 'space'])
    P['comm']['cdeName'] = 'Plateforme de collaboration du propriétaire, hébergée au Canada, accès nominatif et journalisé'
    P['contract']['form'] = 'Contrat d’IAGC (EPCM) du propriétaire, avec entente de confidentialité et les clauses BIM du présent plan'
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': False}
    P['pub'] = {'lvl': 'none'}
    P['records'] += [rec('cad', 'process', 'all', '2019', rel='good', madeBy='owner', parts='Maquette 3D de l’usine de la phase 1 et schémas de procédé (P&ID) à jour'),
                     rec('cad', 'arch', 'all', '2019', rel='good', madeBy='owner', parts='Maquette de la phase 1'), rec('cloud', 'all', 'most', '2026', rel='good', madeBy='surveyor', parts='Salles techniques et zone de raccordement, balayées en 2026')]
    P['msName'] = {'subst': 'Mise en service et qualification terminées'}
    return P


@example(id='fonds-immeuble', lang='fr', group='private',
         title='Fonds immobilier : rénovation d’un immeuble de bureaux occupé',
         who='Gestion d’actifs d’un fonds institutionnel. Bâtiment existant, réaménagements de locataires, décarbonation, petites firmes.',
         story='Un balayage laser complet est commandé au début du mandat, donc les firmes modélisent sur une base fiable. Retirez-le à l’étape 3 et voyez les firmes ralentir.',
         en_title='Real estate fund: renovation of an occupied office building', en_who='Asset management at an institutional fund. Existing building, tenant fit-outs, decarbonisation, small firms.',
         en_story='A full laser scan is ordered at the start, so the firms model on a reliable base. Remove it in step 3 and watch the firms slow down.')
def fonds():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : rénovation et décarbonation d’un immeuble de bureaux de 12 étages (occupé)', owner='Fonds immobilier institutionnel (exemple)',
                        juris='private', asset='office', deliv='dbb', size='medium', current='plan', renovation=True, interfaces=False)
    P['owner'].update(maturity=1)
    P['owner']['lead'].update(name='Vice-présidente, gestion d’actifs (nom à inscrire)', org='Fonds immobilier, gestion d’actifs (exemple)')
    P['owner']['ops'].update(name='Gestionnaire de l’immeuble (nom à inscrire)', org='Gestionnaire immobilier mandaté (exemple)')
    P['owner']['air']['system'] = 'GMAO du gestionnaire immobilier et outil de reddition de comptes sur le carbone du fonds'
    team_fr(P, ['Firme d’architecture (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme d’arpentage et de balayage laser (à inscrire)', None, None, 'Fonds immobilier (exemple)'])
    firm(P, 3, role='Arpenteur-géomètre', disc='Balayage laser de l’immeuble, maquette des conditions existantes')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, carbone, réception des données d’entretien')
    uses(P, drop=['interfaces', 'security', 'vr', 'code'])
    P['comm']['cdeName'] = 'Plateforme de projet du gestionnaire immobilier; les états en cours, partagé, publié et archivé y sont tenus'
    P['contract']['form'] = 'Contrats types du fonds pour les services professionnels et l’entrepreneur général, avec les clauses BIM du présent plan'
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': False}
    P['records'][0].update(rel='partial')
    P['records'] += [rec('pdf', 'arch', 'most', '1978', rel='unknown', parts='Dessins d’origine et réaménagements de locataires de 1995 à 2019'), rec('cad', 'mech', 'part', '2008', rel='partial', parts='Mécanique des étages 1 à 6, mise à jour en 2008', err='12'),
                     rec('cloud', 'all', 'all', '2027', rel='good', madeBy='surveyor', parts='Balayage laser complet commandé au début du mandat', avail='soon')]
    P['msName'] = {'subst': 'Fin des travaux'}
    return P


# ---------------------------------------------------------------- Japan (Japanese)
@example(id='japon-entrepot', lang='ja', group='other', country='jp',
         title='設計施工一貫：東京の物流倉庫',
         who='大手ゼネコンのBIM推進部。民間発注者の物流倉庫を設計施工一貫で受注し、鉄骨と設備の製作・施工は協力会社が担当。',
         story='協力会社2社にはBIMコーディネーターがいません。そのため竣工時点で設備のデータが揃いません。手順7で担当者を追加して、変化を確認してください。',
         en_title='Japanese design-build contractor: logistics warehouse in Tokyo', en_who='BIM department of a large design-build contractor. Private client, steel and MEP by subcontractors.',
         en_story='The two subcontractors have no BIM coordinator, and data on the building services is still missing at completion. Add one in step 7 and watch the change.',
         fr_title='Entrepreneur japonais en conception-construction : entrepôt logistique à Tokyo',
         fr_who='Service BIM d’un grand entrepreneur en conception-construction. Client privé; charpente d’acier et mécanique-électricité confiées à des sous-traitants.',
         fr_story='Les deux sous-traitants n’ont pas de coordonnateur BIM : à la fin des travaux, il manque encore des données sur les systèmes du bâtiment. Ajoutez un coordonnateur à l’étape 7 et regardez la différence.')
def japon():
    return japan.build(base('ja'), rec, ud)


# ---------------------------------------------------------------- United States (English)
@example(id='us-retail-store', lang='en', group='other', country='us',
         title='US retail owner: prototype store',
         who='Design and construction standards at a large retail owner. Repeat prototype, design-bid-build, own facilities team.',
         story='Neither the structural nor the MEP firm has a BIM coordinator named, and the owner has no BIM representative. Name them in steps 7 and 2 and watch the dashboard rise.',
         en_title='US retail owner: prototype store', en_who='Design and construction standards at a large retail owner. Repeat prototype, design-bid-build, own facilities team.',
         en_story='Neither the structural nor the MEP firm has a BIM coordinator named, and the owner has no BIM representative. Name them in steps 7 and 2 and watch the dashboard rise.',
         fr_title='Grand détaillant américain : magasin prototype',
         fr_who='Normes de conception et de construction d’un grand propriétaire de commerces de détail. Prototype répété, conception-soumission-construction, équipe d’entretien interne.',
         fr_story='Ni la firme de structure ni celle de mécanique-électricité n’a de coordonnateur BIM nommé, et le propriétaire n’a pas de représentant BIM. Nommez-les aux étapes 7 et 2 et regardez le tableau de bord remonter.')
def us_retail():
    P = base('en')
    P['project'].update(name='Example: prototype store P-45, Texas', owner='Retail owner, design and construction standards (example)', juris='private', asset='retail', deliv='dbb', size='medium', current='prelim', renovation=False, interfaces=False)
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='ALTA/NSPS land title survey and topography'),
                    rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='Geotechnical report, 8 borings')]
    P['firms'][0].update(role='Architect', name='Architect of record (example)', disc='Architecture, adapts the prototype to the site, BIM lead for the design team')
    P['firms'][1].update(role='Structural engineer', name='Structural engineering firm (example)', disc='Structure: steel joists, tilt-up panels, foundations')
    P['firms'][2].update(role='MEP engineer', name='MEP engineering firm (example)', disc='HVAC rooftop units, refrigeration, plumbing, fire protection, electrical, lighting')
    ptxt = ['BIM manager on 2 store prototypes', 'Coordination on 6 retail stores', 'Modelling on store fit-outs', 'Modelling on store fit-outs', 'Structural BIM for retail boxes', 'Structural models of tilt-up buildings',
            'MEP models for 10 stores', 'Quantity takeoff for store estimates', 'Facilities data for the store portfolio']
    for x, t in zip(P['people'], ptxt):
        x['proof'] = t
    P['comm']['cdeName'] = "Owner's cloud project platform, one folder set per store (example)"
    P['info'].update(crs='other', datum='NAD83(2011) / Texas State Plane, zone set by the surveyor; heights in NAVD88', bldgReg="Owner's store number register", siteId='County appraisal district parcel ID (example)', terIn='Public terrain data (USGS 3D Elevation Program) for the site and 100 m around')
    P['contract']['form'] = "Owner's standard architect agreement and construction contract, with this plan's BIM terms attached"
    ud(P, 'program', tool="The owner's prototype standard P-45, with a site adaptation sheet for each store")
    ud(P, 'handover', tool="Asset data to the owner's facilities template, loaded into its maintenance system before opening day")
    P['msName'] = {'subst': 'Substantial completion and store turnover'}
    return P


# ================================================================ More Quebec public owners (French)
def owner_fr(P, lead, lead_org, ops, ops_org, system):
    P['owner']['lead'].update(name=lead + PH, org=lead_org)
    P['owner']['ops'].update(name=ops + PH, org=ops_org)
    P['owner']['air']['system'] = system


@example(id='transport-station', lang='fr', group='public', art='metro',
         title='Société de transport collectif : ascenseurs dans une station de métro en service',
         who='Bureau de projets d’une société de transport. Station de 1976 qui reste ouverte, deux ascenseurs et un édicule agrandi, norme de dessin et d’actifs propre à la société.',
         story='Les plans de 1976 ne montrent pas les conduits ajoutés depuis. La station est balayée au laser avant la conception, de nuit, et le plan reprend les noms de jalons de la société. Retirez le balayage à l’étape 3 et voyez les firmes ralentir.',
         custom=['Les jalons portent les noms de la société : « Dossier préliminaire approuvé », « Plans et devis définitifs pour appel d’offres », « Mise en service des ascenseurs ».',
                 'Les données d’actifs suivent la nomenclature d’actifs de la société et vont dans son système de gestion de l’entretien, pas dans un gabarit générique.',
                 'Mode traditionnel : services professionnels, puis construction au plus bas soumissionnaire conforme. L’entrepreneur reprend les maquettes à l’adjudication.',
                 'Travaux de nuit dans une station ouverte : le registre des interfaces fixe les fermetures de voie et les coupures électriques avec l’exploitation.'],
         en_title='Public transit agency: elevators in a metro station that stays open', en_who='Project office of a transit agency. A 1976 station that stays in service, two elevators and a larger entrance building, the agency’s own drawing and asset standard.',
         en_story='The 1976 drawings do not show the ducts added since. The station is laser scanned at night before design, and the plan uses the agency’s own milestone names. Remove the scan in step 3 and watch the firms slow down.')
def transport_station():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : deux ascenseurs et agrandissement de l’édicule, station de métro en service', owner='Société de transport collectif, bureau de projets (exemple)',
                        asset='station', deliv='dbb', size='medium', current='prelim', renovation=True, interfaces=True, sensitivity='sensitive')
    owner_fr(P, 'Chargée de projet, bureau de projets', 'Société de transport, bureau de projets (exemple)', 'Surintendant de l’entretien des stations', 'Société de transport, entretien des infrastructures (exemple)',
             'Système de gestion de l’entretien de la société; chaque actif reçoit son code de la nomenclature d’actifs de la société avant la mise en service')
    team_fr(P, ['Firme d’architecture (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Société de transport, bureau de projets (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, normes de la société, revue aux jalons, réception des données d’actifs')
    uses(P, drop=['energy', 'vr', 'viz', 'monitor', 'space'])
    P['people'] = [p for p in P['people'] if p['role'] != 'viz']
    P['records'][1].update(parts='Plans d’origine de la station (1976) numérisés; les conduits et les câbles ajoutés depuis n’y figurent pas', rel='partial')
    P['records'] += [rec('scan', 'arch', 'all', '1976', rel='unknown', legib='fair', parts='Plans d’architecture d’origine'), rec('scan', 'str', 'all', '1976', rel='partial', legib='fair', parts='Plans de structure d’origine, voûte et murs de soutènement'),
                     rec('cad', 'mech', 'part', '2009', rel='partial', parts='Ventilation de la station, mise à jour en 2009', err='15'), rec('cad', 'elec', 'part', '2014', rel='partial', parts='Distribution électrique et éclairage, mise à jour en 2014'),
                     rec('pdf', 'plumb', 'part', '1976', rel='unknown', parts='Drainage et pompes de la station'), rec('pdf', 'fire', 'most', '2014', rel='partial', parts='Alarme incendie et canalisations d’incendie'),
                     rec('cloud', 'all', 'all', '2027', rel='good', madeBy='surveyor', parts='Station complète, balayée de nuit avant la conception', err='1')]
    P['info']['split'] = 'Une par discipline; l’existant (nuage de points et maquette des conditions existantes) dans sa propre maquette; une maquette des phases de travaux de nuit'
    P['comm']['cdeName'] = 'Plateforme de gestion documentaire de la société; les états en cours, partagé, publié et archivé suivent sa procédure de contrôle des documents'
    P['contract']['form'] = 'Contrats types de la société de transport (services professionnels, puis construction au plus bas soumissionnaire conforme), avec les clauses BIM du présent plan'
    ud(P, 'interfaces', tool='Registre des interfaces avec l’exploitation : fermetures de voie, coupures électriques et travaux de nuit planifiés avec le centre de contrôle')
    ud(P, 'handover', tool='Données d’actifs selon la nomenclature d’actifs de la société, importées dans son système de gestion de l’entretien')
    P['msName'] = {'prelim100': 'Dossier préliminaire approuvé', 'final100': 'Plans et devis définitifs pour appel d’offres', 'subst': 'Mise en service des ascenseurs'}
    ud(P, 'existinfo', tool='Revue des plans de 1976 et des mises à jour de 2009 et 2014, comparés au nuage de points', by='f0', chk='owner', due='exist')
    ud(P, 'exist', tool='Balayage laser de nuit de la station complète, puis maquette des conditions existantes', by='surveyor', chk='owner', due='exist')
    return P


@example(id='habitation-logements', lang='fr', group='public', art='housing',
         title='Office d’habitation : 72 logements abordables en ossature de bois',
         who='Petite équipe de développement d’un office d’habitation. Six étages en bois, budget serré, conception-construction avec un entrepreneur choisi sur qualité et prix.',
         story='Le concepteur-constructeur porte la conception et le chantier : les mêmes firmes modélisent du concept à la remise. Le plan est léger, limité aux LOD 100 à 350, et l’entretien ne demande que les équipements à remplacer.',
         custom=['Conception-construction : le concepteur-constructeur est responsable des maquettes du début à la fin; il n’y a pas de transfert à l’adjudication.',
                 'Niveaux utilisés : LOD 100 à 350 seulement. Pas de LOD 400 ni 500; l’office ne paie pas pour du détail qu’il n’utilisera pas.',
                 'Peu d’usages BIM : conception, coordination 3D, quantités, remise des données d’entretien pour la mécanique, l’électricité et les portes.',
                 'Jalons au nom du programme de financement : « Engagement conditionnel », « Engagement définitif », « Date d’ajustement des intérêts ».'],
         en_title='Housing office: 72 affordable units in wood frame', en_who='Small development team at a housing office. Six storeys in wood, tight budget, design-build with a builder chosen on quality and price.',
         en_story='The design-builder carries design and site work, so the same firms model from concept to handover. The plan is light, limited to LOD 100 to 350, and maintenance asks only for equipment that gets replaced.')
def habitation():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : 72 logements abordables, six étages en ossature légère de bois', owner='Office d’habitation, développement immobilier (exemple)',
                        asset='housing', deliv='db', size='medium', current='concept', renovation=False, interfaces=False)
    P['owner'].update(maturity=0, review=10, decide=10)
    owner_fr(P, 'Directrice du développement immobilier', 'Office d’habitation, développement (exemple)', 'Responsable de l’entretien des immeubles', 'Office d’habitation, entretien (exemple)',
             'Logiciel d’entretien de l’office; seuls les équipements à remplacer ou à inspecter y sont inscrits')
    P['owner']['lead'].update(cert=False, yrs=1)
    team_fr(P, ['Firme d’architecture du concepteur-constructeur (à inscrire)', 'Firme de génie en structure de bois (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Office d’habitation (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Programme, exigences de performance, revue aux jalons')
    P['resp'] = {k: {'des': v['des'], 'con': v['des']} for k, v in P['resp'].items()}
    P['mea'] = {}
    uses(P, drop=['vr', 'viz', 'code', 'interfaces', 'monitor', 'security', 'space', 'maint', 'commission', 'energy'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code', 'integ', 'sec')]
    P['owner']['air']['classes'] = {'mech': True, 'elec': True, 'doors': True}
    P['lvl'] = {'use': ['100', '200', '300', '350'], 'cus': []}
    P['lod'] = {}
    P['comm']['cdeName'] = 'Plateforme de collaboration du concepteur-constructeur; l’office y a un accès en lecture et reçoit une copie à chaque jalon'
    P['comm']['cde'] = 'contractor'
    P['contract']['form'] = 'Contrat de conception-construction à prix forfaitaire de l’office, avec le programme fonctionnel et technique et les clauses BIM du présent plan'
    P['msName'] = {'concept': 'Engagement conditionnel', 'final100': 'Engagement définitif', 'subst': 'Date d’ajustement des intérêts'}
    return P


@example(id='universite-laboratoires', lang='fr', group='public', art='lab',
         title='Université : pavillon de laboratoires de recherche',
         who='Service des immeubles d’une université. Laboratoires humides, hottes, gaz spéciaux, réalisation de projet intégrée avec partage des risques.',
         story='En réalisation de projet intégrée, l’entrepreneur et les sous-traitants clés sont à la table dès le concept : la mécanique monte au LOD 350 avant l’appel d’offres. Chaque entrepreneur spécialisé reçoit son propre tableau LOD pour chiffrer sa modélisation.',
         custom=['Réalisation de projet intégrée : contrat multipartite, entrepreneur et sous-traitants en mécanique et en électricité présents dès le concept.',
                 'La mécanique et l’électricité sont au LOD 350 dès la conception définitive, parce que les sous-traitants modélisent leurs propres réseaux.',
                 'Fiches de locaux de laboratoire tenues dans la plateforme : hottes, gaz, charges, classes de confinement, vérifiées contre la maquette à chaque jalon.',
                 'Mise en service suivie dans la maquette : chaque hotte et chaque système a sa fiche d’essai.'],
         en_title='University: research laboratory pavilion', en_who='Facilities service of a university. Wet labs, fume hoods, specialty gases, integrated project delivery with shared risk.',
         en_story='In integrated project delivery the contractor and key trades sit at the table from concept, so mechanical reaches LOD 350 before tender. Each trade gets its own LOD table to price its modelling.')
def universite():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : pavillon de laboratoires de recherche en sciences de la vie', owner='Université, service des immeubles (exemple)',
                        asset='lab', deliv='ipd', size='large', current='concept', renovation=False, interfaces=True)
    P['owner'].update(maturity=2)
    owner_fr(P, 'Directeur de projets, service des immeubles', 'Université, service des immeubles (exemple)', 'Chef de l’exploitation des bâtiments', 'Université, exploitation des bâtiments (exemple)',
             'Système de gestion de l’entretien de l’université; les hottes et les systèmes de gaz y ont leurs propres fiches d’inspection')
    team_fr(P, ['Firme d’architecture (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Université, service des immeubles (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Programme de recherche, exigences, décisions à la table de projet')
    uses(P, drop=['security', 'vr'])
    for d in ('mech', 'plumb', 'elec'):
        for i in range(5):
            if d == 'plumb' and i > 1:
                break
            P['lod'][f'{d}.{i}.final'] = '350'
    P['lod'].pop('mech.3.final', None); P['lod'].pop('elec.4.final', None); P['lod'].pop('elec.2.final', None)
    ud(P, 'program', tool='Fiches de locaux de laboratoire dans la plateforme : hottes, gaz, charges au plancher, classe de confinement; vérifiées contre la maquette à chaque jalon')
    ud(P, 'commission', tool='Fiches d’essai des hottes et des systèmes liées aux équipements de la maquette')
    P['comm']['cdeName'] = 'Plateforme de collaboration de la table de projet, administrée par l’université; les états en cours, partagé, publié et archivé y sont tenus'
    P['contract']['form'] = 'Contrat multipartite de réalisation de projet intégrée (inspiré du CCDC 30), avec les clauses BIM du présent plan'
    P['msName'] = {'subst': 'Achèvement substantiel et début de la mise en service', 'freeze': 'Validation de la cible de coût'}
    return P


@example(id='stade-toiture', lang='fr', group='public', art='stadium',
         title='Société d’État d’installations sportives : remplacement de la toiture d’un stade',
         who='Direction de la construction d’une société d’État. Ouvrage unique, structure de câbles et d’acier, conception-construction progressive avec un consortium.',
         story='L’ouvrage existant décide de tout : le stade est balayé au complet et la structure existante est modélisée et acceptée avant le concept. La structure est l’auteure principale; l’architecture suit.',
         custom=['Conception-construction progressive : le consortium développe la conception avec le donneur d’ouvrage, puis les deux conviennent du prix avant la construction.',
                 'La maquette des conditions existantes est un jalon payé et accepté par le donneur d’ouvrage avant tout concept.',
                 'L’acier de la nouvelle toiture monte au LOD 400 en construction : les pièces sont fabriquées à partir de la maquette.',
                 'Jalons propres à la société : « Entente de développement signée », « Prix cible convenu », « Toiture étanche ».'],
         en_title='State-owned sports venue corporation: stadium roof replacement', en_who='Construction branch of a state-owned corporation. One-of-a-kind structure, cables and steel, progressive design-build with a consortium.',
         en_story='The existing structure decides everything: the whole stadium is scanned, and the existing structure is modelled and accepted before concept. Structure is the lead author; architecture follows.')
def stade():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : remplacement de la toiture et de l’anneau technique d’un stade', owner='Société d’État d’installations sportives, direction de la construction (exemple)',
                        asset='culture', deliv='ccp', size='major', current='plan', renovation=True, interfaces=True)
    owner_fr(P, 'Directeur de la construction', 'Société d’État, direction de la construction (exemple)', 'Chef de l’entretien des installations', 'Société d’État, entretien et exploitation (exemple)',
             'Système de gestion de l’entretien de la société; la toiture et ses mécanismes y ont un plan d’inspection propre')
    team_fr(P, ['Firme d’architecture du consortium (à inscrire)', 'Firme de génie en structure du consortium (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme d’arpentage et de balayage laser (à inscrire)', None, None, 'Société d’État, direction de la construction (exemple)'])
    firm(P, 1, disc='Structure de la toiture, câbles, anneau technique; responsable BIM du consortium')
    firm(P, 3, role='Arpenteur-géomètre', disc='Balayage laser du stade, maquette des conditions existantes, suivi des déformations')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences de performance, acceptation de la maquette de l’existant, revue aux jalons')
    uses(P, drop=['vr', 'space', 'security', 'code'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('code', 'sec')]
    P['lod'].update({'str.1.constr': '400', 'str.3.constr': '400'})
    P['records'][1].update(parts='Plans d’origine du stade numérisés; plusieurs modifications de la toiture depuis ne sont documentées qu’en partie', rel='partial')
    P['records'] += [rec('scan', 'arch', 'most', '1976', rel='partial', legib='fair', parts='Plans d’architecture d’origine'), rec('scan', 'str', 'all', '1976', rel='partial', legib='fair', parts='Plans de structure d’origine, mât, consoles et anneau'),
                     rec('cad', 'mech', 'part', '1998', rel='partial', parts='Ventilation et drainage de la toiture, refaits en 1998'), rec('pdf', 'elec', 'part', '1998', rel='partial', parts='Éclairage et distribution au niveau de la toiture'),
                     rec('pdf', 'plumb', 'part', '1998', rel='unknown', parts='Drainage pluvial de la toiture'), rec('pdf', 'fire', 'part', '2005', rel='partial', parts='Protection incendie de l’enceinte'),
                     rec('cloud', 'all', 'all', '2027', rel='good', madeBy='surveyor', parts='Stade complet, intérieur et extérieur, balayé avant le concept', err='2')]
    P['comm']['cdeName'] = 'Plateforme de collaboration du projet, administrée par la société d’État; le consortium y publie à chaque jalon'
    P['contract']['form'] = 'Entente de conception-construction progressive de la société d’État (phase de développement, puis prix cible convenu), avec les clauses BIM du présent plan'
    P['msName'] = {'start': 'Entente de développement signée', 'final100': 'Prix cible convenu', 'subst': 'Toiture étanche et réception provisoire'}
    P['mea'].pop('str.1', None)   # the structure engineer models the roof structure from concept
    ud(P, 'existinfo', tool='Revue des plans de 1976 et des modifications de la toiture, comparés au nuage de points', by='f1', chk='owner', due='exist')
    ud(P, 'survey', by='f3')   # one survey firm does the survey, the scan and the existing model
    ud(P, 'exist', tool='Balayage laser du stade complet, puis maquette des conditions existantes de la toiture, des câbles, du mât et de l’anneau', by='f3', chk='owner', due='exist')
    return P


@example(id='ville-caserne', lang='fr', group='public', art='firehall',
         title='Municipalité : nouvelle caserne de pompiers',
         who='Service du génie d’une ville de taille moyenne. Premier projet en BIM, firmes locales, bâtiment simple mais critique.',
         story='Un premier projet BIM, fait pour être réussi : dix usages, trois niveaux de détail, une courte liste pour l’entretien. Le représentant BIM de la Ville en est à son premier projet, et le plan le dit sans détour.',
         custom=['Un plan court pour un premier projet, avec dix usages BIM : conception en BIM, coordination 3D, dessins tirés de la maquette, quantités, remise des données d’entretien.',
                 'Niveaux utilisés : LOD 100, 200 et 300 seulement.',
                 'Mode traditionnel avec appel d’offres public : la maquette est remise aux soumissionnaires à titre d’information.',
                 'Les données d’entretien se limitent aux portes de garage, à la mécanique, à la génératrice et aux systèmes d’alarme.'],
         en_title='Municipality: new fire station', en_who='Engineering department of a mid-size city. First BIM project, local firms, a simple but critical building.',
         en_story='A first BIM project built to succeed: ten uses, three levels of detail, a short list for maintenance. The City’s BIM representative is on a first project, and the plan says so plainly.')
def caserne():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : nouvelle caserne de pompiers à quatre portes', owner='Ville, service du génie (exemple)',
                        asset='telecom', deliv='dbb', size='small', current='concept', renovation=False, interfaces=False)
    P['owner'].update(maturity=0, review=10, decide=15)
    owner_fr(P, 'Ingénieur de projets, service du génie', 'Ville, service du génie (exemple)', 'Contremaître des bâtiments municipaux', 'Ville, travaux publics (exemple)',
             'Tableur d’entretien des bâtiments municipaux; les équipements y sont inscrits avec leur garantie et leur fréquence d’entretien')
    P['owner']['lead'].update(cert=False, yrs=1)
    team_fr(P, ['Firme d’architecture locale (à inscrire)', 'Firme de génie en structure locale (à inscrire)', 'Firme de génie mécanique et électrique locale (à inscrire)', 'Firme de génie civil locale (à inscrire)', None, None, 'Ville, service du génie (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, revue aux jalons, réception des données d’entretien')
    uses(P, drop=['vr', 'viz', 'energy', 'code', 'interfaces', 'monitor', 'security', 'maint', 'space', 'commission', 'program', 'site'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code', 'integ', 'sec')]
    P['owner']['air']['classes'] = {'mech': True, 'elec': True, 'fire': True, 'doors': True}
    P['lvl'] = {'use': ['100', '200', '300'], 'cus': []}
    P['lod'] = {}
    P['comm']['cdeName'] = 'Dossier partagé de la Ville, avec des sous-dossiers pour les états en cours, partagé, publié et archivé'
    P['contract']['form'] = 'Contrat de services professionnels de la Ville, puis contrat de construction après appel d’offres public, avec les clauses BIM du présent plan'
    P['msName'] = {'subst': 'Réception provisoire des travaux', 'award': 'Octroi du contrat par le conseil municipal'}
    return P


@example(id='ville-usine-eau', lang='fr', group='public', art='water',
         title='Ville : mise à niveau d’une usine de production d’eau potable',
         who='Service de l’eau d’une grande ville. Usine en exploitation, procédé, tuyauterie de grand diamètre, automatisation, outils de conception d’usines à côté de Revit.',
         story='L’usine ne peut pas s’arrêter : chaque raccordement est une interface planifiée avec l’exploitation. Le procédé est modélisé par l’ingénieur de procédé avec ses propres outils; le plan nomme les fichiers qu’il remet.',
         custom=['Discipline de procédé ajoutée, avec son équipe et ses types d’éléments : pompes, robinets, tuyauterie de procédé.',
                 'Les étiquettes d’équipement suivent les schémas de procédé (P&ID) de la Ville, pas une convention générique.',
                 'Conception-construction progressive : l’entrepreneur participe à la conception, puis le prix est convenu avant les travaux.',
                 'Le registre des interfaces fixe chaque arrêt partiel avec les opérateurs de l’usine.'],
         en_title='City: upgrade of a drinking water treatment plant', en_who='Water department of a large city. Plant in operation, process, large-diameter piping, automation, plant design tools beside Revit.',
         en_story='The plant cannot stop, so every tie-in is an interface planned with operations. The process engineer models the process with its own tools; the plan names the files it hands over.')
def usine_eau():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : mise à niveau de la filtration et de la désinfection d’une usine de production d’eau potable', owner='Ville, service de l’eau (exemple)',
                        asset='watertp', deliv='ccp', size='large', current='prelim', renovation=True, interfaces=True, sensitivity='sensitive')
    owner_fr(P, 'Ingénieure de projets, service de l’eau', 'Ville, service de l’eau (exemple)', 'Surintendant de l’usine', 'Ville, exploitation des usines d’eau (exemple)',
             'GMAO du service de l’eau; les étiquettes d’équipement suivent les schémas de procédé (P&ID) de la Ville')
    team_fr(P, ['Firme de génie de procédé (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Ville, service de l’eau (exemple)'])
    firm(P, 0, role='Ingénieur de procédé', disc='Procédé de traitement, tuyauterie de procédé, équipements; responsable BIM de l’équipe de conception')
    firm(P, 2, disc='Mécanique du bâtiment, électricité, instrumentation et contrôle')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, arrêts planifiés avec l’exploitation, réception des données d’entretien')
    P['resp'] = {'process': {'des': '0', 'con': 'c'}, 'arch': {'des': '0', 'con': 'c'}, 'str': {'des': '1', 'con': 'c'}, 'mech': {'des': '2', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}, 'civil': {'des': '3', 'con': 'c'}}
    P['mea'] = {}
    uses(P, drop=['vr', 'code', 'viz', 'space', 'energy'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code')]
    P['records'] += [rec('cad', 'process', 'most', '2011', rel='partial', madeBy='owner', parts='Schémas de procédé (P&ID) et plans de tuyauterie, mis à jour en 2011', err='10'), rec('scan', 'arch', 'most', '1985', rel='partial', legib='fair', parts='Plans d’origine de l’usine'),
                     rec('scan', 'str', 'all', '1985', rel='partial', legib='fair', parts='Bassins et galeries de tuyauterie'), rec('cad', 'mech', 'part', '2011', rel='partial', parts='Ventilation des salles de produits chimiques'),
                     rec('cad', 'elec', 'most', '2011', rel='partial', parts='Distribution électrique et centres de commande de moteurs'), rec('cloud', 'all', 'most', '2026', rel='good', madeBy='surveyor', parts='Galeries de tuyauterie et salles des filtres, balayées en 2026')]
    ud(P, 'interfaces', tool='Registre des interfaces avec l’exploitation : chaque arrêt partiel et chaque raccordement est planifié avec les opérateurs et vérifié dans la maquette')
    P['info']['split'] = 'Une par discipline; le procédé dans sa propre maquette, faite avec un outil de conception d’usines et remise aussi en format ouvert'
    P['comm']['cdeName'] = 'Plateforme de collaboration de la Ville; accès nominatif, parce que l’usine est une infrastructure essentielle'
    P['contract']['form'] = 'Entente de conception-construction progressive de la Ville, avec les clauses BIM du présent plan'
    P['msName'] = {'subst': 'Mise en service et essais de performance réussis', 'final100': 'Prix convenu et autorisation de construire'}
    return P


# ---------------------------------------------------------------- More Quebec private owners (French)
@example(id='centre-donnees', lang='fr', group='private', art='datacentre',
         title='Exploitant de centres de données : nouveau bâtiment de 24 MW',
         who='Équipe de construction d’un exploitant privé. Échéancier très court, salles répétées, conception-construction, mécanique et électricité préfabriquées.',
         story='La vitesse commande : les modules de mécanique et d’électricité sont fabriqués à partir de la maquette, donc au LOD 400. La mise en service par niveaux est suivie dans la maquette.',
         custom=['Conception-construction avec préfabrication : les modules de refroidissement et les salles électriques sont modélisés au LOD 400 pour la fabrication.',
                 'Jalons de l’exploitant : « Mise sous tension permanente », « Prêt pour les serveurs ».',
                 'Aucune couche publique : l’emplacement des équipements critiques est confidentiel.',
                 'Les données d’actifs vont dans le système de gestion de l’infrastructure du centre de données de l’exploitant.'],
         en_title='Data centre operator: new 24 MW building', en_who='Construction team of a private operator. Very short schedule, repeated halls, design-build, prefabricated mechanical and electrical.',
         en_story='Speed rules: the mechanical and electrical modules are fabricated from the model, so they are at LOD 400. Level-by-level commissioning is tracked in the model.')
def centre_donnees():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : centre de données de 24 MW, quatre salles', owner='Exploitant de centres de données (exemple)',
                        juris='private', asset='datacentre', deliv='db', size='large', current='prelim', renovation=False, interfaces=True, sensitivity='sensitive')
    P['owner'].update(maturity=3, review=3, decide=3)
    owner_fr(P, 'Directeur de la construction', 'Exploitant, conception et construction (exemple)', 'Chef des opérations du site', 'Exploitant, opérations des installations critiques (exemple)',
             'Système de gestion de l’infrastructure du centre de données de l’exploitant et sa GMAO')
    team_fr(P, ['Firme d’architecture du concepteur-constructeur (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique, installations critiques (à inscrire)', 'Firme de génie civil (à inscrire)', None, None, 'Exploitant (exemple)'])
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences de conception de l’exploitant, revue aux jalons, mise en service')
    P['resp'] = {k: {'des': v['des'], 'con': v['des']} for k, v in P['resp'].items()}
    P['mea'] = {}
    uses(P, drop=['vr', 'viz', 'code', 'space', 'program'], add=['prefab.codes', 'prefab.status'])
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code')]
    P['comm']['cdeName'] = 'Plateforme de collaboration de l’exploitant, hébergée au Canada, accès nominatif et journalisé'
    P['contract']['form'] = 'Contrat de conception-construction de l’exploitant, avec entente de confidentialité et les clauses BIM du présent plan'
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': True}
    ud(P, 'prefab', by='contractor', chk='lead', due='cstart')
    P['pub'] = {'lvl': 'none'}
    P['msName'] = {'subst': 'Mise sous tension permanente', 'handover': 'Prêt pour les serveurs'}
    return P


@example(id='bureaux-logements', lang='fr', group='private', art='conversion',
         title='Promoteur : conversion d’un immeuble de bureaux en 180 logements',
         who='Promoteur privé. Tour de bureaux de 1968 vidée de ses locataires, structure conservée, nouvelle enveloppe, gérance de construction.',
         story='La structure reste, tout le reste change. La maquette de l’existant vient d’un balayage après curetage, donc tard : la structure ne peut rien confirmer avant. Le plan le dit dès le départ, avec un jalon payé pour cette maquette.',
         custom=['Rénovation majeure : chaque élément porte son statut (existant, démoli, nouveau), pour que les quantités ne comptent que les travaux.',
                 'La maquette des conditions existantes est faite après le curetage intérieur, à partir d’un balayage complet.',
                 'Gérance de construction : les lots sont attribués par étapes, et chaque entrepreneur spécialisé reçoit son tableau LOD avec son lot.',
                 'Les données d’entretien sont remises au gestionnaire immobilier; les logements en copropriété reçoivent un carnet d’entretien.'],
         en_title='Developer: conversion of an office building into 180 homes', en_who='Private developer. A 1968 office tower emptied of tenants, structure kept, new envelope, construction management.',
         en_story='The structure stays, everything else changes. The existing-conditions model comes from a scan after strip-out, so it is late and structure can confirm nothing before it. The plan says so from the start, with a paid milestone for that model.')
def conversion():
    P = generic_fr(base('fr'))
    P['project'].update(name='Exemple : conversion d’une tour de bureaux de 1968 en 180 logements', owner='Promoteur immobilier privé (exemple)',
                        juris='private', asset='residential', deliv='cm', size='large', current='plan', renovation=True, interfaces=False)
    P['owner'].update(maturity=1, review=5, decide=5)
    owner_fr(P, 'Directrice de projets', 'Promoteur, direction de projets (exemple)', 'Gestionnaire immobilier', 'Gestion immobilière du promoteur (exemple)',
             'Logiciel de gestion immobilière du promoteur; carnet d’entretien remis au syndicat de copropriété')
    team_fr(P, ['Firme d’architecture (à inscrire)', 'Firme de génie en structure (à inscrire)', 'Firme de génie mécanique et électrique (à inscrire)', 'Firme d’arpentage et de balayage laser (à inscrire)', None, None, 'Promoteur (exemple)'])
    firm(P, 3, role='Arpenteur-géomètre', disc='Balayage laser après curetage, maquette des conditions existantes')
    firm(P, 6, role='Donneur d’ouvrage', disc='Exigences, décisions de conception, revue aux jalons')
    uses(P, drop=['interfaces', 'security', 'monitor', 'vr', 'space'])
    P['records'][1].update(parts='Plans d’origine de la tour (1968) et réaménagements de locataires jusqu’en 2015', rel='partial')
    P['records'] += [rec('scan', 'arch', 'most', '1968', rel='partial', legib='fair', parts='Plans d’architecture d’origine'), rec('scan', 'str', 'all', '1968', rel='partial', legib='fair', parts='Plans de structure d’origine; armature des dalles à confirmer par sondage'),
                     rec('pdf', 'mech', 'part', '1992', rel='unknown', parts='Mécanique d’origine, remplacée en entier'), rec('pdf', 'elec', 'part', '1992', rel='unknown', parts='Entrée électrique et colonnes montantes'),
                     rec('pdf', 'plumb', 'part', '1968', rel='unknown', parts='Colonnes de plomberie d’origine'), rec('pdf', 'fire', 'most', '2010', rel='partial', parts='Gicleurs ajoutés en 2010'),
                     rec('cloud', 'all', 'all', '2027', rel='good', madeBy='surveyor', parts='Tour complète, balayée après le curetage intérieur', avail='soon')]
    P['comm']['cdeName'] = 'Plateforme de collaboration du gérant de construction, transférée au promoteur à la livraison'
    P['comm']['cde'] = 'contractor'
    P['contract']['form'] = 'Contrats de gré à gré du promoteur (services professionnels et gérance de construction), avec les clauses BIM du présent plan'
    P['tender'] = {'formula': 'pts', 'model': 'info', 'prequal': False}
    P['msName'] = {'exist': 'Maquette de l’existant acceptée après curetage', 'subst': 'Fin des travaux et livraison des logements'}
    return P


# ================================================================ Elsewhere in Canada (English)
def en_team(P, owner, lead, ops, system, names, proofs_):
    P['project']['owner'] = owner
    P['owner']['lead'].update(name=lead[0] + ' (name to enter)', org=lead[1])
    P['owner']['ops'].update(name=ops[0] + ' (name to enter)', org=ops[1])
    P['owner']['air']['system'] = system
    for i, (role, name, disc) in enumerate(names):
        P['firms'][i].update(role=role, name=name, disc=disc)
    for x, t in zip(P['people'], proofs_):
        x['proof'] = t
    for f in P['firms']:
        f['host'] = 'canada'


@example(id='on-hospital-p3', lang='en', group='canada', art='hospital',
         title='Ontario hospital: new patient tower as a public-private partnership',
         who='Redevelopment office of a hospital, with a provincial infrastructure agency. Design, build, finance and maintain for 30 years by one project company.',
         story='The project company maintains what it builds for 30 years, so asset data is its own problem and the plan asks for it early. The owner checks the output specification, not the drawings.',
         custom=['Public-private partnership with maintenance: one project company designs, builds, finances and maintains. The plan follows the project agreement and its output specification.',
                 'Milestones use the project agreement’s names: “Financial close”, “Substantial completion”, “Final completion”.',
                 'Asset data goes to the project company’s maintenance system, with a copy the hospital can read without the authors’ software.',
                 'The owner’s compliance team reviews the model against the output specification at each design submission.'],
         en_title='Ontario hospital: new patient tower as a public-private partnership',
         en_who='Redevelopment office of a hospital, with a provincial infrastructure agency. Design, build, finance and maintain for 30 years by one project company.',
         en_story='The project company maintains what it builds for 30 years, so asset data is its own problem and the plan asks for it early. The owner checks the output specification, not the drawings.',
         fr_title='Hôpital en Ontario : nouvelle tour de soins en partenariat public-privé',
         fr_who='Bureau de réaménagement d’un hôpital, avec une agence provinciale d’infrastructure. Une seule société de projet conçoit, construit, finance et entretient pendant 30 ans.',
         fr_story='La société de projet entretient ce qu’elle construit pendant 30 ans : les données d’actifs sont son propre problème, et le plan les demande tôt. Le donneur d’ouvrage vérifie les exigences de performance, pas les dessins.')
def on_hospital():
    P = base('en')
    P['project'].update(name='Example: new patient care tower, 14 storeys', juris='on', asset='hospital', deliv='pppm', size='major', current='concept', renovation=False, interfaces=True, sensitivity='sensitive')
    en_team(P, 'Hospital redevelopment office, with the provincial infrastructure agency (example)', ('Director, redevelopment', 'Hospital redevelopment office (example)'), ('Facilities director', 'Hospital facilities and the project company’s service provider (example)'),
            'The project company’s maintenance management system; the hospital gets read access and a full export every year',
            [('Architect', 'Architect, design-build team of the project company (example)', 'Architecture, clinical planning, BIM lead for the design-build team'), ('Structural engineer', 'Structural engineer, design-build team (example)', 'Structure, foundations, vibration criteria for imaging'),
             ('MEP engineer', 'Mechanical and electrical engineer, design-build team (example)', 'HVAC, medical gases, plumbing, fire protection, electrical, essential power')],
            ['BIM manager on 2 hospital P3 projects', 'Coordination on an acute care tower', 'Modelling on health care projects', 'Modelling on health care projects', 'Room data and equipment modelling', 'Structural models with vibration-sensitive floors',
             'MEP models for 3 hospitals', 'Renderings for clinical user reviews', 'Facilities data for a hospital portfolio'])
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='Legal and topographic survey of the campus'), rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='Geotechnical report, 14 boreholes'),
                    rec('cad', 'civil', 'most', '2019', rel='partial', madeBy='owner', parts='Campus utilities and tunnels; some private services are not located')]
    P['resp'] = {'arch': {'des': '0', 'con': '0'}, 'str': {'des': '1', 'con': '1'}, 'mech': {'des': '2', 'con': '2'}, 'plumb': {'des': '2', 'con': '2'}, 'fire': {'des': '2', 'con': '2'}, 'elec': {'des': '2', 'con': '2'}}
    P['mea'] = {}
    P['comm']['cdeName'] = 'The project company’s cloud platform, with a mirrored copy the owner controls (example)'
    P['info'].update(bldgReg='The hospital’s building register', siteId='Municipal property roll number (example)', terIn='Public terrain data for the campus and 100 m around', crs='utm', datum='CGVD2013, NAD83(CSRS) UTM zone 17')
    P['contract']['form'] = 'Project agreement (design, build, finance and maintain) with its output specification; this plan’s BIM terms are a schedule to it'
    ud(P, 'program', tool='The output specification’s room data sheets, checked against the model at each design submission')
    ud(P, 'handover', tool='Asset data loaded into the project company’s maintenance system before substantial completion; the hospital receives the same data in an open format')
    P['contract'].setdefault('lev', {})['handback'] = True
    P['msName'] = {'start': 'Financial close', 'subst': 'Substantial completion', 'handover': 'Final completion'}
    return P


@example(id='bc-school-timber', lang='en', group='canada', art='school',
         title='British Columbia school district: mass timber elementary school',
         who='Capital projects team of a school district. Mass timber structure fabricated off site, construction management, seismic design.',
         story='The timber is cut by machine from the model, so the structure is at LOD 400 before fabrication and the trades coordinate every hole before it is drilled.',
         custom=['Mass timber: columns, beams and floor panels reach LOD 400 in construction, because the fabricator’s machines cut them from the model.',
                 'Construction management: the manager joins at preliminary design and runs 3D coordination with the timber, mechanical and electrical trades.',
                 'Energy and carbon analysis is a contract deliverable at each design milestone.',
                 'Maintenance data is limited to what the district’s small facilities team will use.'],
         en_title='British Columbia school district: mass timber elementary school', en_who='Capital projects team of a school district. Mass timber structure fabricated off site, construction management, seismic design.',
         en_story='The timber is cut by machine from the model, so the structure is at LOD 400 before fabrication and the trades coordinate every hole before it is drilled.',
         fr_title='Conseil scolaire de la Colombie-Britannique : école primaire en bois massif',
         fr_who='Équipe des projets d’immobilisations d’un conseil scolaire. Structure de bois massif préfabriquée, gérance de construction, conception parasismique.',
         fr_story='Le bois est taillé à la machine à partir de la maquette : la structure est donc au LOD 400 avant la fabrication, et les corps de métier coordonnent chaque percement à l’avance.')
def bc_school():
    P = base('en')
    P['project'].update(name='Example: 450-seat elementary school in mass timber', juris='bc', asset='school', deliv='cm', size='medium', current='prelim', renovation=False, interfaces=False)
    en_team(P, 'School district, capital projects (example)', ('Manager, capital projects', 'School district, capital projects (example)'), ('Facilities supervisor', 'School district, facilities (example)'),
            'The district’s work order system; only equipment with a service interval is loaded',
            [('Architect', 'Architect (example)', 'Architecture, BIM lead for the design team'), ('Structural engineer', 'Structural engineer, mass timber (example)', 'Mass timber structure, seismic system, connections'),
             ('MEP engineer', 'Mechanical and electrical engineer (example)', 'Heat pumps, ventilation, plumbing, fire protection, electrical, lighting')],
            ['BIM manager on 3 schools', 'Coordination on 2 mass timber buildings', 'Modelling on school projects', 'Modelling on school projects', 'Envelope modelling', 'Timber connection models for fabrication',
             'MEP models for 5 schools', 'Renderings for community consultation', 'Facilities data for a school district'])
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='Topographic survey of the school site'), rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='Geotechnical report with seismic site class')]
    uses(P, add=['prefab.codes', 'prefab.status', 'energy.each'])
    P['people'][1]['pct'] = 85
    P['people'].append(dict(copy.deepcopy(P['people'][0]), role='energy', firm=0, skill='senior', proof='Energy and carbon models, 6 projects (schools)'))   # the energy and carbon analysis the story promises
    P['lod'].update({'str.1.constr': '400', 'str.2.constr': '400'})
    P['comm']['cdeName'] = 'The construction manager’s cloud platform; the district keeps a copy at each milestone (example)'
    P['info'].update(bldgReg='The district’s facility register', siteId='Parcel identifier (PID) of the site (example)', terIn='Public lidar terrain data for the site and 100 m around', crs='utm', datum='CGVD2013, NAD83(CSRS) UTM zone 10', bldgId='SD-ELEM-27')
    P['contract']['form'] = 'CCDC 5B construction management contract (services and construction) and the district’s consultant agreement, with this plan’s BIM terms attached'
    P['msName'] = {'subst': 'Substantial performance of the work', 'handover': 'Occupancy and asset data handover'}
    return P


@example(id='ab-recreation-ipd', lang='en', group='canada', art='arena',
         title='Alberta municipality: recreation centre by integrated project delivery',
         who='Facility planning group of a city. Twin arenas, pool and gym, one multi-party contract with shared savings and shared risk.',
         story='One contract, one team, one shared model budget: the owner, designers, builder and key trades all sign. Trade partners model their own systems from preliminary design.',
         custom=['Integrated project delivery under one multi-party contract: owner, architect, engineers, builder and key trades share risk and reward.',
                 'Trade partners model their own systems from preliminary design, so mechanical and electrical reach LOD 350 before construction starts.',
                 'Milestones follow the contract’s phases: “Validation report accepted”, “Target cost set”.',
                 'The team works in one shared platform with one issue list.'],
         en_title='Alberta municipality: recreation centre by integrated project delivery', en_who='Facility planning group of a city. Twin arenas, pool and gym, one multi-party contract with shared savings and shared risk.',
         en_story='One contract, one team, one shared model budget: the owner, designers, builder and key trades all sign. Trade partners model their own systems from preliminary design.',
         fr_title='Municipalité de l’Alberta : centre récréatif en réalisation de projet intégrée',
         fr_who='Groupe de planification des installations d’une ville. Deux arénas, une piscine et un gymnase, un seul contrat multipartite avec partage des économies et des risques.',
         fr_story='Un contrat, une équipe, un budget de modélisation commun : le donneur d’ouvrage, les concepteurs, l’entrepreneur et les corps de métier clés signent tous. Les corps de métier modélisent leurs propres systèmes dès la conception préliminaire.')
def ab_rec():
    P = base('en')
    P['project'].update(name='Example: community recreation centre with twin arenas and aquatics', juris='ab', asset='culture', deliv='ipd', size='large', current='concept', renovation=False, interfaces=False)
    en_team(P, 'City, facility planning and delivery (example)', ('Project manager, facility delivery', 'City, facility planning and delivery (example)'), ('Facility operations lead', 'City, recreation facility operations (example)'),
            'The City’s asset management system; refrigeration and pool equipment carry their inspection schedules',
            [('Architect', 'Architect (example)', 'Architecture, BIM lead for the integrated team'), ('Structural engineer', 'Structural engineer (example)', 'Long-span roof, pool tank, foundations'),
             ('MEP engineer', 'Mechanical and electrical engineer (example)', 'Refrigeration plant, pool systems, HVAC with heat recovery, plumbing, fire protection, electrical')],
            ['BIM manager on 2 IPD projects', 'Coordination on 2 recreation centres', 'Modelling on recreation projects', 'Modelling on recreation projects', 'Pool and arena modelling', 'Structural models of arenas and pools',
             'MEP models with refrigeration plants', 'Renderings for public engagement', 'Facilities data for recreation facilities'])
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='Legal and topographic survey of the site'), rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='Geotechnical report, 10 boreholes')]
    for k in ('mech.0', 'mech.1', 'mech.2', 'plumb.1', 'fire.0', 'elec.0', 'elec.3'):
        P['lod'][k + '.final'] = '350'
    P['comm']['cdeName'] = 'One cloud platform for the whole integrated team, administered by the City (example)'
    P['info'].update(bldgReg='The City’s facility register', siteId='Legal land description of the site (example)', terIn='Public lidar terrain data for the site and 100 m around', crs='other', datum='CGVD2013, NAD83(CSRS) 3TM', bldgId='REC-014')
    P['contract']['form'] = 'CCDC 30 integrated project delivery contract, with this plan’s BIM terms as a contract document'
    P['msName'] = {'concept': 'Validation report accepted', 'freeze': 'Target cost set', 'subst': 'Substantial performance of the work'}
    return P


@example(id='federal-heritage-office', lang='en', group='canada', art='heritage',
         title='Federal department: rehabilitation of a heritage office building',
         who='Real property branch of a federal department. A 1930s stone building, occupied in phases, heritage fabric to protect, bilingual deliverables.',
         story='Nothing is square and nothing is as drawn. The building is scanned before design and heritage elements carry their own status, so nobody demolishes what must stay. Remove the scan in step 3 and watch the design firms slow down.',
         custom=['Heritage rehabilitation: every element carries a status (existing to keep, existing to remove, new), and character-defining elements are named in the model.',
                 'The existing-conditions model, built from a full laser scan, is accepted by the owner before design starts.',
                 'Construction management with phased occupancy: the phasing model is a deliverable.',
                 'Deliverables in English and French: parameter names stay in English, labels and reports come in both languages.'],
         en_title='Federal department: rehabilitation of a heritage office building', en_who='Real property branch of a federal department. A 1930s stone building, occupied in phases, heritage fabric to protect, bilingual deliverables.',
         en_story='Nothing is square and nothing is as drawn. The building is scanned before design and heritage elements carry their own status, so nobody demolishes what must stay. Remove the scan in step 3 and watch the design firms slow down.',
         fr_title='Ministère fédéral : réhabilitation d’un immeuble de bureaux patrimonial',
         fr_who='Direction des biens immobiliers d’un ministère fédéral. Immeuble de pierre des années 1930, occupé par phases, éléments patrimoniaux à protéger, livrables bilingues.',
         fr_story='Rien n’est d’équerre et rien n’est conforme aux plans. L’immeuble est balayé avant la conception et les éléments patrimoniaux portent leur propre statut, pour que personne ne démolisse ce qui doit rester. Retirez le balayage à l’étape 3 et voyez les firmes de conception ralentir.')
def federal_office():
    P = base('en')
    P['project'].update(name='Example: rehabilitation of a 1930s heritage office building', juris='fed', asset='office', deliv='cm', size='large', current='plan', renovation=True, interfaces=False, sensitivity='sensitive')
    en_team(P, 'Federal department, real property branch (example)', ('Senior project manager', 'Federal department, real property branch (example)'), ('Property and facility manager', 'Federal department, property management (example)'),
            'The department’s maintenance management system, run by its property management contractor',
            [('Architect', 'Architect with heritage conservation (example)', 'Architecture, heritage conservation, BIM lead for the design team'), ('Structural engineer', 'Structural engineer (example)', 'Seismic upgrade, masonry stabilisation, new cores'),
             ('MEP engineer', 'Mechanical and electrical engineer (example)', 'New HVAC in limited ceiling space, plumbing, fire protection, electrical, security systems')],
            ['BIM manager on 2 heritage rehabilitations', 'Coordination on a federal office renovation', 'Modelling from point clouds', 'Modelling from point clouds', 'Heritage element modelling', 'Structural models of masonry buildings',
             'MEP models in existing buildings', 'Renderings for heritage review', 'Facilities data for federal buildings'])
    P['records'] = [rec('scan', 'arch', 'all', '1934', rel='partial', legib='fair', parts='Original architectural drawings, scanned'), rec('scan', 'str', 'most', '1934', rel='partial', legib='fair', parts='Original structural drawings; steel frame partly undocumented'),
                    rec('cad', 'mech', 'part', '1988', rel='partial', parts='Mechanical renovation of 1988', err='15'), rec('pdf', 'elec', 'part', '1988', rel='partial', parts='Electrical renovation of 1988'),
                    rec('pdf', 'plumb', 'part', '1988', rel='unknown', parts='Plumbing risers'), rec('pdf', 'fire', 'most', '2004', rel='partial', parts='Sprinkler retrofit of 2004'),
                    rec('cloud', 'all', 'all', '2026', rel='good', madeBy='surveyor', parts='Whole building, interior and exterior, scanned in 2026', err='1')]
    P['comm']['cdeName'] = 'The department’s project collaboration platform, hosted in Canada (example)'
    P['info'].update(bldgReg='Directory of Federal Real Property', siteId='Property number in the federal directory (example)', terIn='Public terrain data for the site and 100 m around', crs='utm', datum='CGVD2013, NAD83(CSRS) UTM zone 18', bldgId='FED-OFF-0031')
    P['contract']['form'] = 'The department’s consultant agreement and construction management contract, with this plan’s BIM terms attached'
    ud(P, 'handover', tool='Asset data to the department’s template, in English and French, loaded into its maintenance system')
    P['msName'] = {'exist': 'Existing-conditions model accepted', 'subst': 'Substantial performance and first phase occupancy'}
    return P


@example(id='airport-terminal', lang='en', group='canada', art='airport',
         title='Airport authority: terminal expansion with baggage handling',
         who='Infrastructure group of an airport authority. New pier, baggage handling system, work beside live operations, progressive design-build.',
         story='The baggage handling system is its own discipline with its own team and its own model. Airside work stops for nothing, so every tie-in is in the interface register. The baggage supplier gets a LOD pack with only its own rows.',
         custom=['Specialty systems discipline added: the baggage handling system and the passenger boarding bridges have their own element types, team and LOD rows.',
                 'Progressive design-build: the design-builder develops the design with the authority, then they agree the price.',
                 'Sensitive project: no public layer, named access to the platform.',
                 'Asset data follows the authority’s own asset classes, not a generic list.'],
         en_title='Airport authority: terminal expansion with baggage handling', en_who='Infrastructure group of an airport authority. New pier, baggage handling system, work beside live operations, progressive design-build.',
         en_story='The baggage handling system is its own discipline with its own team and its own model. Airside work stops for nothing, so every tie-in is in the interface register. The baggage supplier gets a LOD pack with only its own rows.',
         fr_title='Administration aéroportuaire : agrandissement d’une aérogare avec système de bagages',
         fr_who='Groupe des infrastructures d’une administration aéroportuaire. Nouvelle jetée, système de traitement des bagages, travaux à côté d’une exploitation continue, conception-construction progressive.',
         fr_story='Le système de traitement des bagages est une discipline à part, avec son équipe et sa maquette. Côté piste, rien ne s’arrête : chaque raccordement est au registre des interfaces. Le fournisseur du système de bagages reçoit un tableau LOD limité à ses propres lignes.')
def airport():
    P = base('en')
    P['project'].update(name='Example: terminal pier expansion, 8 gates, with baggage handling', juris='other', asset='airportb', deliv='ccp', size='major', current='prelim', renovation=False, interfaces=True, sensitivity='sensitive')
    en_team(P, 'Airport authority, infrastructure and development (example)', ('Director, terminal development', 'Airport authority, infrastructure (example)'), ('Manager, terminal maintenance', 'Airport authority, maintenance (example)'),
            'The authority’s enterprise asset management system, with its own asset classes',
            [('Architect', 'Architect, design-build team (example)', 'Architecture, passenger flow, BIM lead for the design-build team'), ('Structural engineer', 'Structural engineer, design-build team (example)', 'Long-span roof, apron-level structure, foundations'),
             ('MEP engineer', 'Mechanical and electrical engineer, design-build team (example)', 'HVAC, plumbing, fire protection, electrical, airport systems')],
            ['BIM manager on an airport terminal', 'Coordination on 2 terminal projects', 'Modelling on transport buildings', 'Modelling on transport buildings', 'Passenger flow and signage modelling', 'Structural models of terminal buildings',
             'MEP models for terminals', 'Renderings for airline and tenant reviews', 'Asset data for an airport authority'])
    P['firms'].append({'role': 'Baggage handling system supplier', 'name': 'Baggage handling system supplier (example)', 'disc': 'Baggage handling system, conveyors, screening, controls', 'code': 'BHS', 'contact': 'Project lead (name to enter)', 'email': 'bhs@example.com', 'phone': '555-0140'})
    P['resp'] = {'arch': {'des': '0', 'con': '0'}, 'str': {'des': '1', 'con': '1'}, 'mech': {'des': '2', 'con': '2'}, 'plumb': {'des': '2', 'con': '2'}, 'fire': {'des': '2', 'con': '2'}, 'elec': {'des': '2', 'con': '2'}, 'spec': {'des': '3', 'con': '3'}}
    P['mea'] = {}
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='Survey of the apron and the terminal face'), rec('cad', 'civil', 'most', '2021', rel='partial', madeBy='owner', parts='Apron utilities, fuel lines and duct banks'),
                    rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='Geotechnical report')]
    P['comm']['cdeName'] = 'The authority’s project platform, named access only (example)'
    P['info'].update(bldgReg='The authority’s asset register', siteId='Airport lease parcel (example)', terIn='The authority’s airfield terrain model', crs='utm', datum='CGVD2013, NAD83(CSRS) UTM, tied to the airport control network', bldgId='T1-PIER-G')
    P['contract']['form'] = 'The authority’s progressive design-build agreement (development phase, then agreed price), with this plan’s BIM terms attached'
    ud(P, 'interfaces', tool='Interface register with airside operations, the airlines and the baggage system: every tie-in and closure is planned and checked in the model')
    P['pub'] = {'lvl': 'none'}
    P['msName'] = {'final100': 'Price agreed and notice to proceed', 'subst': 'Operational readiness and substantial completion'}
    return P


@example(id='wastewater-upgrade', lang='en', group='canada', art='water',
         title='Regional utility: wastewater treatment plant upgrade',
         who='Capital delivery team of a regional water utility. Plant in operation, process and large pipes, plant design tools beside Revit, design-build.',
         story='The plant treats sewage every hour of the project. The process engineer leads, models in its own tool and hands over named files. Existing tanks are scanned; buried pipes are located before design.',
         custom=['Process discipline added, led by the process engineer, with pumps, valves and process pipes as element types.',
                 'Equipment tags follow the utility’s P&ID tag standard.',
                 'Design-build: one firm designs and builds; the same team models from concept to handover.',
                 'Buried services are located and accepted by the owner before design goes forward.'],
         en_title='Regional utility: wastewater treatment plant upgrade', en_who='Capital delivery team of a regional water utility. Plant in operation, process and large pipes, plant design tools beside Revit, design-build.',
         en_story='The plant treats sewage every hour of the project. The process engineer leads, models in its own tool and hands over named files. Existing tanks are scanned; buried pipes are located before design.',
         fr_title='Service régional des eaux : mise à niveau d’une station d’épuration',
         fr_who='Équipe de réalisation d’un service régional des eaux. Station en exploitation, procédé et conduites de grand diamètre, outils de conception d’usines à côté de Revit, conception-construction.',
         fr_story='La station traite les eaux usées à chaque heure du projet. L’ingénieur de procédé dirige, modélise dans son propre outil et remet des fichiers nommés. Les bassins existants sont balayés; les conduites enfouies sont localisées avant la conception.')
def wastewater():
    P = base('en')
    P['project'].update(name='Example: secondary treatment upgrade of a wastewater treatment plant', juris='other', asset='wastewater', deliv='db', size='large', current='prelim', renovation=True, interfaces=True)
    en_team(P, 'Regional water utility, capital delivery (example)', ('Project engineer, capital delivery', 'Regional water utility, capital delivery (example)'), ('Plant superintendent', 'Regional water utility, plant operations (example)'),
            'The utility’s computerized maintenance management system; equipment tags follow its P&ID tag standard',
            [('Process engineer', 'Process engineer, design-build team (example)', 'Treatment process, process piping and equipment, BIM lead for the design-build team'), ('Structural engineer', 'Structural engineer, design-build team (example)', 'Tanks, channels, pipe galleries, buildings'),
             ('MEP engineer', 'Electrical and controls engineer, design-build team (example)', 'Building services, power distribution, motor control centres, instrumentation and controls')],
            ['BIM manager on 2 treatment plants', 'Coordination on a plant upgrade', 'Plant modelling', 'Plant modelling', 'Process piping modelling', 'Structural models of water structures',
             'Electrical and controls models for plants', '3D views for operator reviews', 'Asset data for a water utility'])
    P['resp'] = {'process': {'des': '0', 'con': '0'}, 'arch': {'des': '0', 'con': '0'}, 'str': {'des': '1', 'con': '1'}, 'mech': {'des': '2', 'con': '2'}, 'elec': {'des': '2', 'con': '2'}, 'civil': {'des': '1', 'con': '1'}}
    P['mea'] = {}
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='Site survey with located buried services'), rec('cad', 'process', 'most', '2008', rel='partial', madeBy='owner', parts='P&IDs and piping drawings from the 2008 upgrade', err='10'),
                    rec('scan', 'str', 'most', '1979', rel='partial', legib='fair', parts='Original tank and gallery drawings'), rec('cad', 'elec', 'most', '2008', rel='partial', parts='Power distribution and motor control centres'),
                    rec('pdf', 'arch', 'most', '1979', rel='partial', parts='Original building drawings'), rec('pdf', 'mech', 'part', '2008', rel='partial', parts='Building ventilation'),
                    rec('cloud', 'all', 'most', '2026', rel='good', madeBy='surveyor', parts='Galleries, blower building and tanks, scanned in 2026')]
    P['comm']['cdeName'] = 'The utility’s project platform; the design-builder publishes to it at each milestone (example)'
    P['info'].update(bldgReg='The utility’s facility register', siteId='Property roll number of the plant (example)', terIn='Public terrain data for the plant and 100 m around', crs='utm', datum='CGVD2013, NAD83(CSRS) UTM', bldgId='WWTP-02',
                     split='One per discipline; the process in its own model, made with a plant design tool and also handed over in an open format')
    P['contract']['form'] = 'The utility’s design-build agreement (CCDC 14 with supplementary conditions), with this plan’s BIM terms attached'
    ud(P, 'interfaces', tool='Interface register with plant operations: each bypass, shutdown and tie-in is planned with the operators and checked in the model')
    P['msName'] = {'subst': 'Commissioning and performance tests passed'}
    return P



# ---------------------------------------------------------------- what the cards and pages say about each example
# art: the drawing on the card (examples/tools/art.py). custom: what was fitted to this owner, in the plan's language.
EXTRA = {
 'montreal': dict(art='pool', custom=['Mode traditionnel : plusieurs firmes de conception, puis l’entrepreneur à l’adjudication.',
                                      'Le plan accompagne l’étude de cas de Montréal et l’ébauche d’exigences BIM préparée pour la Ville.']),
 'electricite-poste': dict(art='substation', custom=['Discipline de postes et de lignes ajoutée, avec ses types d’éléments : transformateurs, disjoncteurs, jeux de barres, portiques.',
                                                    'Les outils de conception de postes sont nommés à côté de Revit, avec les fichiers que chacun remet.',
                                                    'Chaque équipement porte l’identifiant du SIG d’entreprise, pour que la maquette et le réseau parlent du même actif.']),
 'infrastructures-pavillon': dict(art='hospital', custom=['Gérance de construction : les lots sont attribués par étapes; chaque entrepreneur spécialisé reçoit son tableau LOD.',
                                                         'Maquettes natives et copies IFC publiées à chaque jalon.',
                                                         'L’équipement médical a sa propre maquette et son propre responsable.']),
 'transports-pont': dict(art='bridge', custom=['Outils civils (Civil 3D, OpenRoads) nommés par firme : le plan ne suppose pas Revit.',
                                              'Types d’éléments d’ouvrage d’art et de chaussée; les éléments de bâtiment sont retirés.',
                                              'Plus bas soumissionnaire conforme : la maquette est remise aux soumissionnaires à titre d’information, avec le CCDG.',
                                              'Les données vont dans le système de gestion des structures du Ministère.']),
 'css-ecole': dict(art='school', custom=['Un plan léger pour une petite équipe : peu d’usages BIM, pas de réalité virtuelle ni d’analyse énergétique.',
                                        'Les plans de 1962 sont déclarés non fiables : le relevé est prévu et payé avant la conception.',
                                        'La plateforme est un simple dossier SharePoint, avec les quatre états.']),
 'sante-bloc-operatoire': dict(art='hospital', custom=['Travaux par phases en milieu occupé : une maquette des phases et un registre des coupures de gaz médicaux, de ventilation et d’électricité.',
                                                      'Les gaz médicaux et l’équipement médical ont leur propre maquette.',
                                                      'Gérance de construction, avec le devis de prévention des infections au contrat.']),
 'train-grande-vitesse': dict(art='rail', custom=['Codéveloppement avec un partenaire privé qui n’est pas encore choisi : les rôles sont nommés, les firmes viendront.',
                                                 'Voie, systèmes et ouvrages : types d’éléments linéaires et gare dans le même plan.',
                                                 'Le score du partenaire vient de ce que l’appel de propositions et le contrat exigent.']),
 'promoteur-tour': dict(art='tower', custom=['Gérance de construction, firmes engagées de gré à gré, sans préqualification BIM.',
                                            'La plateforme est celle du gérant de construction, transférée au promoteur à la livraison.',
                                            'Remise double : logiciel de gestion immobilière pour le locatif, carnet d’entretien pour le syndicat de copropriété.']),
 'industriel-usine': dict(art='factory', custom=['Procédé confidentiel : aucune couche publique, accès nominatif et journalisé.',
                                                'Réalisé en IAGC (EPCM) : une seule firme porte le procédé, la structure, la mécanique et l’électricité.',
                                                'Les étiquettes d’équipement suivent la norme interne et les schémas de procédé (P&ID).']),
 'fonds-immeuble': dict(art='office', custom=['Immeuble occupé : un balayage laser complet est commandé au début du mandat.',
                                             'Le carbone est un objectif du donneur d’ouvrage : l’analyse énergétique est un livrable à chaque jalon.',
                                             'Petites firmes : le plan garde peu d’usages et des exigences courtes.']),
 'japon-entrepot': dict(art='warehouse', custom=['設計施工一貫：社内の意匠・構造・設備設計部が設計し、鉄骨と設備は施工段階で協力会社が引き継ぎます。',
                                               '確認申請はBIM図面審査：同じモデルから出力したPDF図面とIFCを、実施設計90%の時点で提出します。',
                                               '要素の表は日本の値：JISの鋼材、200 Vと100 V、JGD2011、公共建築工事内訳書標準書式、時間外労働の上限。']),
 'us-retail-store': dict(art='store', custom=['The owner’s prototype standard drives the plan: each store adapts prototype P-45 to its site.',
                                             'Design-bid-build with the owner’s own agreements; this plan’s BIM terms are attached.',
                                             'Asset data goes to the owner’s facilities template before opening day.']),
}
for _ex in EXAMPLES:
    for _k, _v in EXTRA.get(_ex['id'], {}).items():
        _ex.setdefault(_k, _v)

SECTOR = {'school': 'edu', 'lab': 'edu', 'hospital': 'health', 'office': 'civic', 'justice': 'civic', 'telecom': 'civic', 'housing': 'housing', 'residential': 'housing', 'retail': 'industry', 'industrialb': 'industry',
          'datacentre': 'industry', 'plant': 'industry', 'culture': 'culture', 'station': 'transport', 'airportb': 'transport', 'rail': 'transport', 'road': 'transport', 'bridge': 'transport', 'tunnel': 'transport',
          'airfield': 'transport', 'port': 'transport', 'generating': 'utility', 'substation': 'utility', 'transmission': 'utility', 'watertp': 'utility', 'wastewater': 'utility', 'network': 'utility', 'pipeline': 'utility',
          'damwall': 'utility', 'park': 'culture', 'campus': 'edu'}
# The five tiles of the home pages, plus the other works.
KIND = {'road': 'road', 'bridge': 'bridge', 'tunnel': 'bridge', 'rail': 'rail', 'station': 'rail', 'substation': 'power', 'transmission': 'power', 'generating': 'power',
        'watertp': 'works', 'wastewater': 'works', 'network': 'works', 'pipeline': 'works', 'damwall': 'works', 'airfield': 'works', 'port': 'works'}
MODE = {'dbb': 'dbb', 'cm': 'cm', 'db': 'db', 'ccp': 'pdb', 'ipd': 'ipd', 'ppp': 'p3', 'pppm': 'p3'}
LABEL = {
 'en': {'asset': {'building': 'Buildings', 'road': 'Roads and site works', 'bridge': 'Bridges and tunnels', 'rail': 'Rail lines and stations', 'power': 'Power lines and substations', 'works': 'Water and other works'},
        'sector': {'edu': 'Education and research', 'health': 'Health', 'civic': 'Public buildings and offices', 'housing': 'Housing', 'industry': 'Industrial and commercial', 'culture': 'Culture and sport',
                   'transport': 'Transport', 'utility': 'Energy and water'},
        'work': {'new': 'New construction', 'reno': 'Existing asset'},
        'where': {'qc': 'Quebec public owners', 'fed': 'Federal government', 'prov': 'Other Canadian public owners', 'private': 'Private owners in Canada', 'us': 'United States', 'jp': 'Japan'},
        'mode': {'dbb': 'Design-bid-build', 'cm': 'Construction management', 'db': 'Design-build', 'pdb': 'Progressive design-build', 'ipd': 'Integrated project delivery', 'p3': 'Public-private partnership'}},
 'fr': {'asset': {'building': 'Bâtiments', 'road': 'Routes et aménagements', 'bridge': 'Ponts et tunnels', 'rail': 'Voies ferrées et stations', 'power': 'Lignes et postes électriques', 'works': 'Eau et autres ouvrages'},
        'sector': {'edu': 'Éducation et recherche', 'health': 'Santé', 'civic': 'Édifices publics et bureaux', 'housing': 'Habitation', 'industry': 'Industriel et commercial', 'culture': 'Culture et sport',
                   'transport': 'Transport', 'utility': 'Énergie et eau'},
        'work': {'new': 'Construction neuve', 'reno': 'Ouvrage existant'},
        'where': {'qc': 'Donneurs d’ouvrage publics du Québec', 'fed': 'Gouvernement fédéral', 'prov': 'Autres donneurs d’ouvrage publics canadiens', 'private': 'Donneurs d’ouvrage privés au Canada', 'us': 'États-Unis', 'jp': 'Japon'},
        'mode': {'dbb': 'Mode traditionnel', 'cm': 'Gérance de construction', 'db': 'Conception-construction', 'pdb': 'Conception-construction progressive', 'ipd': 'Réalisation de projet intégrée', 'p3': 'Partenariat public-privé'}},
 'ja': {'asset': {'building': '建築物', 'road': '道路・外構', 'bridge': '橋梁・トンネル', 'rail': '鉄道・駅', 'power': '送電線・変電所', 'works': '上下水道・その他の施設'},
        'sector': {'edu': '教育・研究', 'health': '医療', 'civic': '公共建築・事務所', 'housing': '住宅', 'industry': '産業・商業施設', 'culture': '文化・スポーツ',
                   'transport': '交通', 'utility': 'エネルギー・水道'},
        'work': {'new': '新築', 'reno': '既存施設'},
        'where': {'qc': 'ケベック州の公共発注者', 'fed': 'カナダ連邦政府', 'prov': 'その他のカナダの公共発注者', 'private': 'カナダの民間発注者', 'us': '米国', 'jp': '日本'},
        'mode': {'dbb': '設計・施工分離発注', 'cm': 'CM方式', 'db': '設計施工一貫', 'pdb': '段階的な設計施工一括', 'ipd': 'IPD（統合プロジェクト・デリバリー）', 'p3': 'PPP（官民連携）'}},
}


def plan_of(ex, files):
    if ex['make']:
        return json.loads(files[ex['plan'].lstrip('/')])
    return json.load(open(os.path.join(ROOT, ex['plan'].lstrip('/')), encoding='utf-8'))


def tags(ex, P):
    pr = P['project']
    return {'asset': KIND.get(pr.get('asset'), 'building'), 'sector': SECTOR.get(pr.get('asset'), 'civic'), 'work': 'reno' if pr.get('renovation') else 'new', 'mode': MODE.get(pr.get('deliv') or 'dbb', 'dbb'), 'where': where_of(P)}


def where_of(P):
    # Whose rules the plan follows: the country first, then the kind of Canadian owner.
    c, j = P.get('country') or 'ca', P['project'].get('juris') or 'other'
    if c in ('jp', 'us'):
        return c
    return j if j in ('qc', 'fed', 'private') else 'prov'


def sheet_of(ex, L):
    f = os.path.join(ROOT, 'examples', 'sheets', L, ex['id'] + '.json')
    return json.load(open(f, encoding='utf-8')) if os.path.exists(f) else None


# BIM uses a plan may leave out. The others (existing information, authoring, drawings...) are required by the Builder from the project itself.
OPTIONAL_USES = {'vr', 'energy', 'space', 'code', 'monitor', 'security', 'viz', 'commission', 'maint', 'interfaces', 'sched', 'qto', 'prefab', 'program'}


def build():
    files = {}
    for ex in EXAMPLES:
        if not ex['make']:
            continue
        P = ex['make']()
        P['lang'] = ex['lang']
        P['country'] = ex.get('country') or 'ca'
        profiles.apply(P, ex['id'])   # its own dates, team, money, codes and element rows
        # Nothing left from a BIM use the plan does not have: its deliverable text, inherited from the base plan, goes.
        on = {k.split('.')[0] for k, v in (P.get('opts') or {}).items() if v}
        for u in [u for u in (P.get('ud') or {}) if u not in on and u in OPTIONAL_USES]:
            del P['ud'][u]
        profiles.method_dates(P)      # construction management awards its first packages during design
        profiles.fix_weights(P)       # step 12 points of the criteria shown add up to 100
        fill_qa(P)                    # every deliverable says how it is checked
        # A due milestone must be one the plan uses: 'Existing conditions model accepted' is only on for a renovation (the Builder's own order: exist, concept, start).
        if not P['project'].get('renovation'):
            for d in (P.get('ud') or {}).values():
                if d.get('due') == 'exist':
                    d['due'] = 'concept' if (P['project'].get('stages') or {}).get('concept', True) else 'start'
        files[f"examples/plans/{ex['id']}.openbep.json"] = json.dumps(P, ensure_ascii=False, indent=1) + '\n'
    for ex in EXAMPLES:
        P = plan_of(ex, files)
        ex['tags'] = tags(ex, P)
        ex['plans'] = {L: plan_path(ex, L) for L in LANGS}
        for L in LANGS:
            if L != ex['lang']:
                T = translate(P, L)
                T['lang'] = L
                files[plan_path(ex, L).lstrip('/')] = json.dumps(T, ensure_ascii=False, indent=1) + '\n'
    files['examples/index.html'] = page('en')
    files['examples/fr/index.html'] = page('fr')
    files['examples/ja/index.html'] = page('ja')
    for ex in EXAMPLES:
        for L in LANGS:
            sh = sheet_of(ex, L)
            if sh:
                files[page_path(ex, L) + 'index.html'] = sheet_page(ex, sh, L)
    files['examples/examples.css'] = EX_CSS + art.CSS
    files['examples/examples.json'] = json.dumps([{k: v for k, v in ex.items() if k != 'make'} for ex in EXAMPLES], ensure_ascii=False, indent=1) + '\n'
    return files


# ---------------------------------------------------------------- pages
EX_CSS = """/* Made by examples/tools/make_examples.py: edit that file, not this one. */
.wrap{max-width:68rem}
.exf{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:end;margin:18px 0 6px;padding:12px 14px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r)}
.exf label{display:grid;gap:3px;font-size:.8rem;font-weight:600;color:var(--muted)}.exf select{font:inherit;font-size:.95rem;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);min-width:12rem}
.exf .n{margin-left:auto;font-size:.9rem;color:var(--muted)}
.exs{display:grid;grid-template-columns:repeat(auto-fill,minmax(19rem,1fr));gap:14px;margin:12px 0 28px}
.ex{background:var(--surface);border:1px solid var(--line);border-radius:10px;display:flex;flex-direction:column;overflow:hidden}
.ex[hidden]{display:none}
.grp h2 .gl{font:500 .85rem 'IBM Plex Sans',system-ui,sans-serif;color:var(--muted);margin-left:8px}
.tags .br{flex-basis:100%;height:0;padding:0;margin:0;background:none;border:0}
.ex .cnt{font-size:.82rem;color:var(--muted);margin:0 0 10px}
.vw{justify-self:start;display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;align-self:end}.vw button{font:inherit;font-size:.9rem;font-weight:600;padding:6px 12px;border:0;background:var(--surface);color:var(--ink);cursor:pointer}
.vw button[aria-pressed="true"]{background:var(--accent);color:#fff}
.exlist .exs{grid-template-columns:1fr;gap:0;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}
.exlist .ex{border:0;border-top:1px solid var(--line);border-radius:0}.exlist .ex:first-child{border-top:0}.exlist .ex .pic,.exlist .ex .who,.exlist .ex .acts .btn:not(.pri){display:none!important}
.exlist .ex .in{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1.5fr) max-content auto;gap:4px 16px;align-items:center;padding:8px 14px}
.exlist .ex h3,.exlist .ex .tags,.exlist .ex .cnt,.exlist .ex .acts{margin:0}.exlist .ex h3{font-size:.95rem}.exlist .tags .br{display:none}.exlist .tags{gap:0 6px}.exlist .ex .cnt{white-space:nowrap}.exlist .tags li,.exlist .tags li.m{background:none;padding:0;font-weight:500;font-size:.82rem;color:var(--muted)}.exlist .tags li:not(:last-child)::after{content:' ·'}.exlist .tags li.br::after{content:none}.exlist .ex .acts .btn{padding:5px 10px;font-size:.85rem}
@media (max-width:760px){.exlist .ex .in{grid-template-columns:1fr auto}.exlist .ex h3{grid-column:1/-1}.exlist .ex .cnt{display:none}}
.ex .pic{display:block;background:var(--bg);border-bottom:1px solid var(--line);padding:6px 10px 0}
.ex .in{padding:12px 16px 14px;display:flex;flex-direction:column;flex:1}
.ex h3{margin:0 0 6px;font-size:1.05rem;line-height:1.3}.ex h3 a{color:inherit;text-decoration:none}.ex h3 a:hover{text-decoration:underline}
.tags{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 8px;padding:0;list-style:none}
.tags li{font-size:.75rem;font-weight:600;padding:2px 8px;border-radius:10px;background:var(--sunk);color:var(--muted)}.tags li.m{background:var(--accent-soft);color:var(--ink)}.tags li.l{border:1px solid var(--line);background:none}
.ex .who{color:var(--muted);font-size:.92rem;margin:0 0 12px;flex:1}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.btn{display:inline-block;padding:7px 12px;border:1px solid var(--line);border-radius:8px;text-decoration:none;color:var(--ink);font-weight:600;font-size:.9rem;background:var(--surface)}
.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.btn:hover{border-color:var(--accent)}
.sim{background:var(--accent-soft);border:1px solid var(--accent);border-radius:var(--r);padding:10px 14px;font-size:.95rem}
.none{color:var(--muted);padding:20px 0}
/* one example */
.hero{display:grid;grid-template-columns:minmax(0,1fr) 20rem;gap:20px;align-items:start;margin:8px 0 6px}.hero .pic{margin-top:6px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 14px 0}
.hero h1{margin:0 0 8px}.crumb{font-size:.9rem;margin:14px 0 0}.crumb a{text-decoration:none}
.cust{display:grid;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));gap:10px;padding:0;margin:12px 0;list-style:none}
.cust li{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:8px;padding:10px 14px;font-size:.95rem}
dl.facts{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;margin:10px 0;font-size:.95rem}dl.facts dt{color:var(--muted);font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;padding-top:3px}dl.facts dd{margin:0}
.fig{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px;overflow-x:auto;margin:10px 0}.fig svg{display:block;min-width:720px}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
table.lodx{border-collapse:collapse;width:100%;font-size:.9rem}table.lodx th,table.lodx td{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:middle;white-space:nowrap}table.lodx td:first-child{white-space:normal;min-width:13rem}
table.lodx thead th{background:var(--sunk);font-size:.8rem}table.lodx thead .fc{display:block;margin:3px 0 0;color:var(--ink)}table.lodx tr.d td{background:var(--sunk);font-weight:700}
.lv{display:inline-block;min-width:2.6em;text-align:center;padding:1px 6px;border-radius:4px;font:600 .82rem ui-monospace,Menlo,Consolas,monospace;border:1px solid var(--line)}
.fc{display:inline-block;margin-left:6px;padding-left:5px;border-left:5px solid var(--c,#888);font:600 .78rem ui-monospace,Menlo,Consolas,monospace;color:var(--muted)}
.key{display:flex;flex-wrap:wrap;gap:6px 16px;margin:10px 0;padding:0;list-style:none;font-size:.88rem}.key .fc{margin-left:0;color:var(--ink)}
.packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:10px;padding:0;margin:12px 0;list-style:none}
.packs li{background:var(--surface);border:1px solid var(--line);border-top:5px solid var(--c,#888);border-radius:8px;padding:10px 14px;display:flex;flex-direction:column;gap:6px}
.packs .btn{margin-top:auto;align-self:start}.packs b.code{font:700 1rem ui-monospace,Menlo,Consolas,monospace}.packs small{color:var(--muted)}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr));gap:14px}.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 16px}.card h3{margin:0 0 6px}
.fig.live{position:relative;left:50%;transform:translateX(-50%);width:calc(100vw - 48px);max-width:1900px;box-sizing:border-box}.fig.live iframe{display:block;width:100%;height:0;border:0;visibility:hidden}.fig.live.on iframe{visibility:visible}.fig.live.on>svg{display:none}.fig.live.on{padding:10px 12px;overflow:hidden}
.lodhint{font-size:.92rem;color:var(--muted);margin:6px 0}
button.lvb{cursor:pointer;font:600 .82rem ui-monospace,Menlo,Consolas,monospace;line-height:inherit}button.lvb:hover,button.lvb.on{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--ink)}button.lvb:focus-visible{outline:3px solid var(--accent);outline-offset:2px}button.lvb.flash{animation:lvf .65s ease-in-out 4}
@keyframes lvf{50%{box-shadow:0 0 0 2px var(--surface),0 0 0 6px var(--accent)}}
table.lodx tr.lreq>td{white-space:normal;background:var(--bg);padding:0;border-bottom:2px solid var(--ink)}
.lq{padding:12px 14px 14px;border-left:4px solid var(--ink)}.lq-h{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;font-size:.98rem;margin-bottom:8px}.lq-h span{color:var(--muted)}
.lq-x{font:inherit;font-size:.85rem;font-weight:600;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);padding:3px 9px;cursor:pointer;white-space:nowrap}
.lq-et{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin:8px 0}.lq-et h4{margin:0 0 6px;font-size:1rem}.lq-et h5{margin:0 0 4px;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}.lq-et h5 b{color:var(--ink)}
.lq-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr));gap:8px 28px}.lq-et ul{margin:0;padding-left:1.1rem;font-size:.92rem}.lq-et li{margin:2px 0}
.lq-et h5{display:flex;align-items:center;gap:8px;padding-bottom:4px;border-bottom:1px solid var(--line);margin-bottom:6px}
.lq-n{display:inline-block;min-width:1.6em;padding:0 .45em;border-radius:999px;background:var(--sunk,var(--line));border:1px solid var(--line);color:var(--ink);font:700 .75rem/1.45 var(--f-body,system-ui);text-align:center;letter-spacing:0;text-transform:none}
.lq-g{display:flex;align-items:center;gap:8px;margin:10px 0 4px;font-size:.86rem;font-weight:600}.lq-g .lq-n{margin-left:auto}.lq-g.old{color:var(--muted)}ul.old{color:var(--muted)}
table.lodx .lq .lv{display:inline-block;margin:0;width:auto}
.lq-hint{margin:0 0 4px;font-size:.82rem;color:var(--muted)}
ul.lq-lp{list-style:none;padding:0}ul.lq-lp li{margin:1px 0}
.lq-pb{display:flex;gap:10px;align-items:center;width:100%;text-align:left;background:none;border:1px solid transparent;border-radius:6px;padding:3px 6px 3px 3px;font:inherit;color:inherit;cursor:pointer}
button.lq-pb:hover,.lq-pb[aria-expanded=true]{border-color:var(--line);background:var(--bg)}button.lq-pb:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.lq-pb .lq-th{flex:none;width:58px;height:41px;padding:1px;border-radius:4px;background:var(--surface);border:1px solid var(--line);overflow:hidden}.lq-pb .lq-th svg{display:block;width:100%;height:100%}
.lq-pt{display:flex;flex-direction:column;min-width:0;line-height:1.3}.lq-pt code{font-size:.8rem;font-weight:600;overflow-wrap:anywhere}.lq-pl{font-size:.86rem}ul.old .lq-pt code{font-weight:500}
.lq-card{display:flex;flex-wrap:wrap;gap:12px 16px;margin:4px 0 10px;padding:10px 12px;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:8px;background:var(--bg);font-size:.88rem;color:var(--ink)}
.lq-card>div{flex:1 1 13rem;min-width:0}.lq-card p{margin:3px 0}.lq-card code{overflow-wrap:anywhere}.lq-big{flex:none}.lq-big svg{display:block;width:160px;height:112px}
.lq-cn code{font-size:.9rem;font-weight:700}.lq-cn small,.lq-guid{color:var(--muted);font-size:.78rem;overflow-wrap:anywhere}.lq-cl{font-weight:600}.lq-opt,.lq-fill{color:var(--muted)}
.lq-card dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:6px 0}.lq-card dt{color:var(--muted)}.lq-card dd{margin:0}
.lq-vals code{display:inline-block;margin:1px 2px 1px 0;padding:0 5px;border:1px solid var(--line);border-radius:4px;font-size:.8rem}.lq-go a{font-weight:600}
.lq-sk{margin:2px 0 8px;width:170px}.lq-sk svg{display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:6px}
.lq-no,.lq-same{color:var(--muted);font-size:.92rem;margin:2px 0}
@media print{.fig.live{width:auto;left:0;transform:none}.fig.live iframe{display:none}.fig.live.on>svg{display:block}.lq-x{display:none}}
.narrow{display:none}
.msl{list-style:none;margin:10px 0;padding:0;border:1px solid var(--line);border-radius:10px;background:var(--surface);overflow:hidden}.msl li{display:grid;grid-template-columns:7.2rem 1fr;gap:10px;padding:7px 12px;border-top:1px solid var(--line);font-size:.92rem}
.msl li:first-child{border-top:0}.msl li.sg{display:block;background:var(--sunk);font-weight:700;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}.msl b{font-weight:600;font-variant-numeric:tabular-nums}
.dvl{list-style:none;margin:10px 0;padding:0;border:1px solid var(--line);border-radius:10px;background:var(--surface)}.dvl li{padding:7px 12px;border-top:1px solid var(--line);font-size:.92rem}.dvl li:first-child{border-top:0}.dvl small{display:block;color:var(--muted)}
@media (max-width:760px){.hero{grid-template-columns:1fr}.hero .pic{max-width:20rem}
.wide{display:none}.narrow{display:block}ol.narrow,ul.narrow{display:block}
dl.facts{grid-template-columns:1fr;gap:0}dl.facts dd{margin:0 0 10px;overflow-wrap:anywhere}
.scroll{overflow:visible}table.lodx{table-layout:fixed;font-size:.78rem}table.lodx th,table.lodx td{padding:6px 3px;white-space:normal;overflow-wrap:break-word;hyphens:manual;vertical-align:top}
table.lodx th:first-child,table.lodx td:first-child{width:27%;min-width:0;padding-left:8px}table.lodx thead th{font-size:.62rem;line-height:1.2;position:sticky;top:0}
table.lodx .lv{display:block;width:max-content;margin:0 0 2px}table.lodx .fc{display:block;font-size:.55rem;letter-spacing:-.02em;padding-left:3px;margin:0;border-left-width:4px;white-space:nowrap}
.exf{display:grid;grid-template-columns:1fr 1fr;gap:10px}.exf select{width:100%;min-width:0}.exf .n{grid-column:1/-1;margin:0}}
@media print{header.top,.acts,.crumb,.exf{display:none}.fig,.scroll{overflow:visible;border:0}.lv,.fc{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
"""

PAGE = {
 'en': dict(htmllang='en', up='../', title='Example plans that look like your project', css='examples.css',
   desc='Working BIM execution plans for public and private owners: hospitals, schools, transit, bridges, plants, housing. Each one shows how it was fitted to its owner and what it produces.',
   lede='Find a project that looks like yours. Each example is a full BIM execution plan fitted to one kind of owner, with its own standard and its own contract method. Open its page to see what it produces: the timeline, the LOD table, and a LOD table for each firm.',
   sim='These owners and projects are made up to show what a plan looks like for each kind of client. The models, firms and numbers in the dashboards are simulated from the plan. No real project was measured, and no owner has reviewed its example.',
   groups={'public': 'Quebec public owners', 'private': 'Quebec private owners', 'canada': 'Elsewhere in Canada', 'other': 'Other countries'},
   see='See this example', open='Open in the Builder', dash='See its dashboard', lang_note={'fr': 'In French', 'ja': 'In Japanese', 'en': ''}, grp_note={'fr': 'plans in French', 'ja': 'plans in Japanese'}, v_cards='Cards', v_list='List', v_lab='View', cnt=('milestones', 'BIM uses', 'element types'),
   builder='Open the BEP Builder', other=[('fr/', 'fr', 'Français'), ('ja/', 'ja', '日本語')], f_where='Owner and rules', f_asset='Kind of asset', f_sector='Sector', f_work='New or existing', f_mode='Contract method', f_all='All', f_n='examples', f_n1='example', f_none='No example matches these choices yet. Change one of them.'),
 'fr': dict(htmllang='fr-CA', up='../../', title='Des plans types qui ressemblent à votre projet', css='../examples.css',
   desc='Des plans d’exécution BIM complets pour donneurs d’ouvrage publics et privés : hôpitaux, écoles, transport collectif, ponts, usines, habitation. Chacun montre comment il a été adapté et ce qu’il produit.',
   lede='Trouvez un projet qui ressemble au vôtre. Chaque exemple est un plan d’exécution BIM complet, adapté à un type de donneur d’ouvrage, avec sa propre norme et son propre mode de réalisation. Ouvrez sa page pour voir ce qu’il produit : l’échéancier, le tableau LOD et un tableau LOD pour chaque firme.',
   sim='Ces donneurs d’ouvrage et ces projets sont fictifs : ils montrent à quoi ressemble un plan pour chaque type de client. Les maquettes, les firmes et les chiffres des tableaux de bord sont simulés à partir du plan. Aucun projet réel n’a été mesuré, et aucun donneur d’ouvrage n’a révisé son exemple.',
   groups={'public': 'Donneurs d’ouvrage publics du Québec', 'private': 'Donneurs d’ouvrage privés du Québec', 'canada': 'Ailleurs au Canada', 'other': 'Ailleurs dans le monde'},
   see='Voir cet exemple', open='Ouvrir dans le générateur', dash='Voir son tableau de bord', lang_note={'en': 'En anglais', 'ja': 'En japonais', 'fr': ''}, grp_note={'en': 'plans en anglais', 'ja': 'plans en japonais'}, v_cards='Fiches', v_list='Liste', v_lab='Affichage', cnt=('jalons', 'usages BIM', 'types d’éléments'),
   builder='Ouvrir le générateur de plan', other=[('../', 'en', 'English'), ('../ja/', 'ja', '日本語')], f_where='Donneur d’ouvrage et règles', f_asset='Type d’actif', f_sector='Secteur', f_work='Neuf ou existant', f_mode='Mode de réalisation', f_all='Tous', f_n='exemples', f_n1='exemple', f_none='Aucun exemple ne correspond encore à ces choix. Changez-en un.'),
 'ja': dict(htmllang='ja', up='../../', title='自分のプロジェクトに近い計画例', css='../examples.css',
   desc='公共・民間の発注者向けのBIM実行計画書の作成例：病院、学校、交通、橋梁、工場、住宅。それぞれ、発注者に合わせた調整と、計画から作られるものを示します。',
   lede='自分のプロジェクトに近い例を探してください。各例は、ある種類の発注者に合わせた完全なBIM実行計画書で、それぞれの基準と発注方式を持っています。例のページでは、計画から作られるもの（工程、詳細度表、各社の詳細度表）を確認できます。',
   sim='これらの発注者とプロジェクトは、発注者の種類ごとに計画がどうなるかを示すための架空のものです。ダッシュボードのモデル、会社、数値は計画からシミュレーションしたものです。実際のプロジェクトは測定しておらず、発注者による確認も受けていません。',
   groups={'other': 'カナダ以外の国', 'canada': 'カナダ（ケベック州以外）', 'public': 'ケベック州の公共発注者', 'private': 'ケベック州の民間発注者'},
   see='この例を見る', open='Builderで開く', dash='ダッシュボードを見る', lang_note={'fr': 'フランス語', 'en': '英語', 'ja': ''}, grp_note={'fr': 'フランス語の計画', 'en': '英語の計画'}, v_cards='カード', v_list='一覧', v_lab='表示', cnt=('マイルストーン', 'BIM活用', '要素の種類'),
   builder='BEP Builderを開く', other=[('../', 'en', 'English'), ('../fr/', 'fr', 'Français')], f_where='発注者と適用ルール', f_asset='施設の種類', f_sector='分野', f_work='新築・既存', f_mode='発注方式', f_all='すべて', f_n='件', f_n1='件', f_none='この条件に合う例はまだありません。条件を1つ変えてください。'),
}

# The page of one example, in the language of its plan.
SHEET = {
 'en': dict(htmllang='en', back='All examples', open='Open in the Builder and change it', dash='See its dashboard', builder='Open the BEP Builder',
   sim='A made-up owner and project. The firms, models and dashboard numbers are simulated from the plan; no real project was measured.',
   h_cust='How the plan was fitted to this owner', h_facts='The plan in short', ms_names='Milestones under the owner’s own names',
   h_time='Project timeline', p_time='Drawn from the plan’s milestone dates. The width of each stage shows how long it lasts.',
   h_lod='LOD table: who models what, to which level', p_lod='One line per kind of element, one column per stage. Each cell gives the level of development (LOD) and the team that models the element at that stage.',
   h_packs='A LOD table for each firm', p_packs='Each firm gets only its own rows, with the other teams faded as context. It prices its modelling from this pack, and can test its own model against it before it submits.',
   pack='Open its LOD pack', rows='rows', types='element types', p_deliv_n='Each BIM deliverable, the first milestone where it is due, and who produces it.', h_deliv='Delivery timeline', p_deliv='Every BIM deliverable, who produces it and the milestone where it is due. The diamonds on the dark band are the owner’s acceptances.',
   h_next='Make it yours', p_next='Open the plan in the Builder and change anything: the owner, the firms, the milestones, a level in the matrix. Everything on this page is produced from the plan, so it follows.',
   uses='BIM uses in this plan', levels='Levels', teams='Teams', blocking='blocking issues',
   p_zoom='Loading the timeline you can zoom…', t_time='Project timeline, with zoom', t_deliv='Delivery timeline, with zoom',
   lod_hint='Click a level in the table to see what it requires for that element: what must be drawn in 3D and which Revit parameters must be filled in.',
   l_draw='What must be drawn in 3D', l_par='Revit parameters to fill in', l_new='New at this stage', l_none='Not modelled at this stage', l_2d='2D drawing only: nothing to model in 3D',
   l_sym='A symbol or an allowance is enough: no measured 3D geometry yet', l_close='Close', l_by='Modelled by', l_noet='The plan lists no element type under this line.', l_nothing='Nothing more', l_same='Same level as the stage before: nothing new to add.', l_old='Kept from the stage before', l_lvl='LOD', q_hint='Click a parameter to see what it means and how to fill it in.', q_bi='Built into Revit', q_sh='OpenBEP shared parameter', q_dt='Data type', q_sc='Set on', q_t='Type', q_i='Instance', q_grp='Group', q_vals='Allowed values, type one exactly as shown', q_valsm='Allowed values, type one or more, joined with " / "', q_fmt='Exact format', q_eg='For example:', q_list="Pick from Revit's own list", q_open='Open on the parameters page', q_alt='In French:', q_opt='Optional: asked only when the owner switches it on.'),
 'fr': dict(htmllang='fr-CA', back='Tous les exemples', open='Ouvrir dans le générateur et le modifier', dash='Voir son tableau de bord', builder='Ouvrir le générateur de plan',
   sim='Un donneur d’ouvrage et un projet fictifs. Les firmes, les maquettes et les chiffres du tableau de bord sont simulés à partir du plan; aucun projet réel n’a été mesuré.',
   h_cust='Ce qui a été adapté à ce donneur d’ouvrage', h_facts='Le plan en bref', ms_names='Jalons nommés à la façon du donneur d’ouvrage',
   h_time='Échéancier du projet', p_time='Tracé à partir des dates des jalons du plan. La largeur de chaque étape montre sa durée.',
   h_lod='Tableau LOD : qui modélise quoi, à quel niveau', p_lod='Une ligne par type d’élément, une colonne par étape. Chaque case donne le niveau de développement (LOD) et l’équipe qui modélise l’élément à cette étape.',
   h_packs='Un tableau LOD pour chaque firme', p_packs='Chaque firme reçoit seulement ses propres lignes, avec les autres équipes en retrait, pour le contexte. Elle chiffre sa modélisation à partir de ce tableau et peut y confronter sa propre maquette avant de la déposer.',
   pack='Ouvrir son tableau LOD', rows='lignes', types='types d’éléments', p_deliv_n='Chaque livrable BIM, le premier jalon où il est dû et qui le produit.', h_deliv='Échéancier des livrables', p_deliv='Chaque livrable BIM, qui le produit et le jalon où il est dû. Les losanges de la bande foncée sont les acceptations du donneur d’ouvrage.',
   h_next='Faites-en le vôtre', p_next='Ouvrez le plan dans le générateur de plan et changez ce que vous voulez : le donneur d’ouvrage, les firmes, les jalons, un niveau du tableau. Tout ce que montre cette page est produit à partir du plan, donc tout suit.',
   uses='Usages BIM de ce plan', levels='Niveaux', teams='Équipes', blocking='problèmes bloquants',
   p_zoom='Chargement de l’échéancier avec zoom…', t_time='Échéancier du projet, avec zoom', t_deliv='Échéancier des livrables, avec zoom',
   lod_hint='Cliquez sur un niveau dans le tableau pour voir ce qu’il exige pour cet élément : ce qui doit être dessiné en 3D et les paramètres Revit à remplir.',
   l_draw='Ce qui doit être dessiné en 3D', l_par='Paramètres Revit à remplir', l_new='Nouveau à cette étape', l_none='Non modélisé à cette étape', l_2d='Dessin 2D seulement : rien à modéliser en 3D',
   l_sym='Un symbole ou une provision suffit : pas encore de géométrie 3D mesurable', l_close='Fermer', l_by='Modélisé par', l_noet='Le plan ne liste aucun type d’élément sous cette ligne.', l_nothing='Rien de plus', l_same='Même niveau qu’à l’étape précédente : rien de nouveau à ajouter.', l_old='Repris de l’étape précédente', l_lvl='LOD', q_hint='Cliquez sur un paramètre pour voir ce qu’il veut dire et comment le remplir.', q_bi='Intégré à Revit', q_sh='Paramètre partagé PEB ouvert', q_dt='Type de donnée', q_sc='Se remplit sur', q_t='Type', q_i='Occurrence', q_grp='Groupe', q_vals='Valeurs permises, en écrire une exactement comme ci-dessous', q_valsm='Valeurs permises, en écrire une ou plusieurs, séparées par « / »', q_fmt='Format exact', q_eg='Par exemple :', q_list='Choisir dans la liste de Revit (noms anglais)', q_open='Ouvrir dans la page des paramètres', q_alt='En anglais :', q_opt='Facultatif : demandé seulement si le donneur d’ouvrage l’active.'),
 'ja': dict(htmllang='ja', back='すべての例', open='Builderで開いて編集する', dash='ダッシュボードを見る', builder='BEP Builderを開く',
   sim='架空の発注者とプロジェクトです。会社、モデル、ダッシュボードの数値は計画からシミュレーションしたもので、実際のプロジェクトを測定したものではありません。',
   h_cust='この発注者に合わせた点', h_facts='計画の概要', ms_names='発注者独自のマイルストーン名',
   h_time='プロジェクト工程', p_time='計画のマイルストーン日付から作図しています。各段階の幅は期間を表します。',
   h_lod='LOD表：誰が何をどのレベルまでモデル化するか', p_lod='要素の種類ごとに1行、段階ごとに1列。各セルは、その段階のLOD（詳細度）とモデル化を担当するチームを示します。',
   h_packs='会社ごとのLOD表', p_packs='各社には自社の行だけを渡し、他チームの行は参考として薄く表示します。この表でモデル作成の見積りができ、提出前に自社モデルを確認できます。',
   pack='LOD表を開く', rows='行', types='要素タイプ', p_deliv_n='各BIM成果物、最初の期限となるマイルストーン、作成者です。', h_deliv='成果物の工程', p_deliv='各BIM成果物、作成者、期限となるマイルストーン。濃い帯のひし形は発注者の承認です。',
   h_next='自分の計画にする', p_next='Builderで計画を開き、発注者、会社、マイルストーン、LODなどを変更してください。このページの内容はすべて計画から作られるため、変更に追従します。',
   uses='この計画のBIM活用項目', levels='レベル', teams='チーム', blocking='重大な課題',
   p_zoom='拡大できる工程表を読み込んでいます…', t_time='プロジェクト工程（拡大可）', t_deliv='成果物の工程（拡大可）',
   lod_hint='表のレベルをクリックすると、その要素に求められる内容（3Dで作図するものと、入力するRevitパラメータ）が表示されます。',
   l_draw='3Dで作図するもの', l_par='入力するRevitパラメータ', l_new='この段階で追加', l_none='この段階ではモデル化しません', l_2d='2D図面のみ：3Dモデルは不要',
   l_sym='記号または概算で足ります：寸法のある3D形状はまだ不要', l_close='閉じる', l_by='モデル作成', l_noet='この行に要素タイプはありません。', l_nothing='追加なし', l_same='前の段階と同じレベルです。追加はありません。', l_old='前の段階から継続', l_lvl='LOD', q_hint='パラメータをクリックすると、意味と入力方法が表示されます。', q_bi='Revit に組み込み', q_sh='OpenBEP 共有パラメータ', q_dt='データ型', q_sc='入力先', q_t='タイプ', q_i='インスタンス', q_grp='グループ', q_vals='使用できる値（1つを表記どおりに入力）', q_valsm='使用できる値（1つ以上を「 / 」でつないで入力）', q_fmt='書式', q_eg='例：', q_list='Revit標準のリストから選択（英語名）', q_open='パラメータのページで開く', q_alt='', q_opt='任意：発注者が有効にした場合のみ求められます。'),
}


def css_v(name='why/why.css', text=None):
    # same stamp as translations/tools/css_version.py, so its CI check passes on the generated pages
    import hashlib
    data = text.encode('utf-8') if text is not None else open(os.path.join(ROOT, name), 'rb').read()
    return hashlib.sha256(data).hexdigest()[:8]


def esc(t):
    return str(t).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def head(lang, title, desc, up, canonical, extra=''):
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} · {'PEB ouvert' if lang.startswith('fr') else 'OpenBEP'}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="https://openbep.com/{canonical}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<!-- Made by examples/tools/make_examples.py: edit that file, not this one. -->
<link rel="stylesheet" href="{up}assets/fonts/fonts.css?v={css_v('assets/fonts/fonts.css')}">
<link rel="stylesheet" href="{up}why/why.css?v={css_v()}">
<link rel="stylesheet" href="{up}examples/examples.css?v={css_v(text=EX_CSS + art.CSS)}">
<link rel="stylesheet" href="{up}assets/icons.css?v={css_v('assets/icons.css')}">{extra}
</head>"""


def texts(ex, L):
    if ex['lang'] == L:
        return ex['title'], ex['who'], ex['story']
    if L == 'en' and 'en_title' in ex:
        return ex['en_title'], ex['en_who'], ex['en_story']
    c = CARDS.get(ex['id'], {}).get(L)
    if not c:
        MISSING[L].add('card text of ' + ex['id'])
        return ex['title'], ex['who'], ex['story']
    return c['title'], c['who'], c['story']


def custom(ex, L):
    if ex['lang'] == L:
        return ex.get('custom', [])
    c = CARDS.get(ex['id'], {}).get(L, {}).get('custom')
    if c is None or len(c) != len(ex.get('custom', [])):
        MISSING[L].add('custom list of ' + ex['id'])
        return ex.get('custom', [])
    return c


def tag_list(ex, L, note=''):
    lab, t = LABEL[L], ex['tags']
    g = lambda k: LABEL[L][k].get(t[k]) or LABEL['en'][k][t[k]]
    return ('<ul class="tags">' + f'<li>{esc(g("sector"))}</li><li>{esc(g("work"))}</li><li class="br" aria-hidden="true"></li><li class="m">{esc(g("mode"))}</li>'
            + (f'<li class="l">{esc(note)}</li>' if note else '') + '</ul>')


def page(L):
    P = PAGE[L]
    cards = []
    for g, gname in P['groups'].items():
        items = []
        for ex in EXAMPLES:
            if ex['group'] != g:
                continue
            t, w, st = texts(ex, L)
            sh = sheet_of(ex, L) or {}
            cnt = ' · '.join(f'{n} {lab}' for n, lab in zip((len(sh.get('ms', [])), len(sh.get('uses', [])), sh.get('ntypes', 0)), P['cnt']) if n)
            b = P['up'] + 'app/bep-builder.html?plan=' + plan_path(ex, L) + '&lang=' + L
            own = P['up'] + page_path(ex, L)
            tg = ex['tags']
            items.append(f"""    <article class="ex" id="{ex['id']}" data-asset="{tg['asset']}" data-sector="{tg['sector']}" data-work="{tg['work']}" data-mode="{tg['mode']}" data-where="{tg['where']}">
      <a class="pic" href="{own}" tabindex="-1" aria-hidden="true">{art.svg(ex.get('art'))}</a>
      <div class="in">
      <h3><a href="{own}">{esc(t)}</a></h3>
      {tag_list(ex, L)}
      <p class="who">{esc(w)}</p>
      <p class="cnt">{cnt}</p>
      <p class="acts"><a class="btn pri" href="{own}">{P['see']}</a> <a class="btn" href="{esc(b)}">{P['open']}</a></p>
      </div>
    </article>""")
        if items:
            cards.append(f'  <section class="grp"><h2>{gname}</h2>\n  <div class="exs">\n' + '\n'.join(items) + '\n  </div></section>')
    o = P['other']
    used = {k: [v for v in LABEL[L][k] if any(ex['tags'][k] == v for ex in EXAMPLES)] for k in ('where', 'asset', 'sector', 'work', 'mode')}
    opt = lambda k: f'<option value="">{P["f_all"]}</option>' + ''.join(f'<option value="{v}">{esc(LABEL[L][k][v])}</option>' for v in used[k])
    return head(P['htmllang'], P['title'], P['desc'], P['up'], 'examples/' + ('' if L == 'en' else L + '/')) + f"""
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="{P['up']}{'' if L == 'en' else L + '/'}">{'PEB ouvert' if L == 'fr' else (KANJI_MARK + 'OpenBEP') if L == 'ja' else 'OpenBEP'}</a>
    <nav class="top-links">
      <a href="{P['up']}app/bep-builder.html?lang={L}">{P['builder']}</a>
      {' '.join(f'<a href="{x[0]}" hreflang="{x[1]}" lang="{x[1]}">{x[2]}</a>' for x in o)}
    </nav>
  </div>
</header>
<main class="wrap">
  <h1>{P['title']}</h1>
  <p class="lede">{P['lede']}</p>
  <form class="exf" id="exf" hidden>
    <label>{P['f_where']}<select data-f="where">{opt('where')}</select></label>
    <label>{P['f_asset']}<select data-f="asset">{opt('asset')}</select></label>
    <label>{P['f_sector']}<select data-f="sector">{opt('sector')}</select></label>
    <label>{P['f_work']}<select data-f="work">{opt('work')}</select></label>
    <label>{P['f_mode']}<select data-f="mode">{opt('mode')}</select></label>
    <span class="vw" role="group" aria-label="{P['v_lab']}"><button type="button" data-v="cards" aria-pressed="true">{P['v_cards']}</button><button type="button" data-v="list" aria-pressed="false">{P['v_list']}</button></span>
    <span class="n" id="exn" aria-live="polite"></span>
  </form>
  <p class="none" id="exnone" hidden>{P['f_none']}</p>
{chr(10).join(cards)}
  <p class="sim">{P['sim']}</p>
</main>
<script>
(function(){{var f=document.getElementById('exf'),n=document.getElementById('exn'),none=document.getElementById('exnone'),S=[].slice.call(f.querySelectorAll('select')),q=new URLSearchParams(location.search);
f.hidden=false;S.forEach(function(s){{var v=q.get(s.dataset.f);if(v&&[].some.call(s.options,function(o){{return o.value===v}}))s.value=v}});
function go(){{var k=0;[].forEach.call(document.querySelectorAll('.ex'),function(c){{var ok=S.every(function(s){{return !s.value||c.dataset[s.dataset.f]===s.value}});c.hidden=!ok;if(ok)k++}});
[].forEach.call(document.querySelectorAll('.grp'),function(g){{g.hidden=!g.querySelector('.ex:not([hidden])')}});n.textContent=k+' '+(k===1?'{P['f_n1']}':'{P['f_n']}');none.hidden=k>0;
var p=S.filter(function(s){{return s.value}}).map(function(s){{return s.dataset.f+'='+s.value}}).join('&');if(/[?&]lang=/.test(location.search)) return;history.replaceState(null,'',location.pathname+(p?'?'+p:'')+location.hash)}}
S.forEach(function(s){{s.addEventListener('change',go)}});go();
var B=[].slice.call(f.querySelectorAll('.vw button'));function view(v){{document.body.classList.toggle('exlist',v==='list');B.forEach(function(b){{b.setAttribute('aria-pressed',String(b.dataset.v===v))}});try{{localStorage.setItem('openbep-ex-view',v)}}catch(e){{}}}}
B.forEach(function(b){{b.addEventListener('click',function(){{view(b.dataset.v)}})}});try{{if(localStorage.getItem('openbep-ex-view')==='list')view('list')}}catch(e){{}}}})();
</script>
<script src="{P['up']}assets/langlinks.js" defer></script>
</body>
</html>
"""


# What the example page does in the browser: puts the Builder's own timeline (with its zoom) in place of the drawing, and opens what a level
# requires under the line that was clicked. Without scripts, and on paper, the page keeps the drawings and the table as they are.
SHEET_JS = r"""(function(){
var figs=[].slice.call(document.querySelectorAll('.fig.live'));
function load(f){if(f.querySelector('iframe'))return;var fr=document.createElement('iframe');fr.src=f.dataset.src;fr.title=f.dataset.title;fr.setAttribute('scrolling','no');f.appendChild(fr)}
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){load(e.target);io.unobserve(e.target)}})},{rootMargin:'900px'});figs.forEach(function(f){io.observe(f)})}else figs.forEach(load);
var D=JSON.parse(document.getElementById('lodreq').textContent),T=D.T,tbl=document.getElementById('lodx'),open=null;
function esc(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function chip(v){var c=D.lodcol[v]||['transparent','inherit'];return '<span class="lv" style="background:'+c[0]+';color:'+c[1]+';border-color:'+(D.lodcol[v]?c[0]:'var(--line)')+'">'+esc(v)+'</span>'}
function isLv(v){return /^\d+$/.test(v)}
// Parameters: the Revit name a modeller types, its label, a drawing of what it means; a click opens what the parameters page says about it.
var CARD=null,DRAW=null,asked=0,IL=window.OPENBEP_LOD_ILL;
function loadP(){if(asked)return;asked=1;
  fetch(D.card).then(function(r){return r.json()}).then(function(c){CARD=c;fillP()}).catch(function(){});
  fetch(D.draw).then(function(r){return r.json()}).then(function(c){DRAW=c;fillP()}).catch(function(){})}
function pic(c){return DRAW&&c&&c.pi&&DRAW[c.pi]||''}
function fillP(){if(!open)return;[].forEach.call(open.tr.querySelectorAll('.lq-pb'),function(b){var m=D.pm[b.dataset.p],c=CARD&&CARD[m[0]],th=b.querySelector('.lq-th');
  if(c)b.querySelector('code').textContent=c.n;
  if(th&&!th.firstChild&&pic(c)){th.innerHTML=pic(c);th.classList.add('go')}
  var x=b.nextElementSibling;if(x&&x.classList.contains('lq-card')&&x.dataset.ok!=='1')x.outerHTML=card(m[0])})}
function cnt(n){return '<span class="lq-n">'+n+'</span>'}
function codes(a){return '<span class="lq-vals">'+a.map(function(x){return '<code>'+esc(x)+'</code>'}).join(' ')+'</span>'}
function card(n){var c=CARD&&CARD[n];if(!c)return '<div class="lq-card" data-ok="0"><p class="lq-no">…</p></div>';
  var how=(c.fill?'<p class="lq-fill">'+esc(c.fill)+'</p>':'')+
    (c.list?'<p><b>'+esc(T.q_list)+'</b></p>'+c.list.map(function(x){return '<p>'+esc(x[0])+': '+codes(x[1])+'</p>'}).join(''):'')+
    (c.vals?'<p><b>'+esc(c.many?T.q_valsm:T.q_vals)+'</b>'+(c.part?' '+esc(c.part):'')+'</p><p>'+codes(c.vals)+'</p>':
     c.fmt?'<p><b>'+esc(T.q_fmt)+'</b> '+esc(c.fmt)+'</p>':'')+
    (c.ex&&!c.vals?'<p>'+esc(T.q_eg)+' <code>'+esc(c.ex)+'</code></p>':'');
  var sc=c.s==='both'?T.q_t+' / '+T.q_i:c.s==='type'?T.q_t:c.s==='instance'?T.q_i:'';
  return '<div class="lq-card" data-ok="1">'+(pic(c)?'<span class="lq-big pi go">'+pic(c)+'</span>':'')+'<div>'+
    '<p class="lq-cn"><code>'+esc(c.n)+'</code> <small>'+esc(c.b?T.q_bi:T.q_sh)+'</small></p>'+
    (c.g?'<p class="lq-guid">GUID '+esc(c.g)+'</p>':'')+(c.a&&T.q_alt?'<p class="lq-guid">'+esc(T.q_alt)+' '+esc(c.a)+'</p>':'')+
    '<p class="lq-cl">'+esc(c.l)+'</p>'+(c.d?'<p>'+esc(c.d)+'</p>':'')+(c.opt?'<p class="lq-opt">'+esc(T.q_opt)+'</p>':'')+
    '<dl>'+(c.t?'<dt>'+esc(T.q_dt)+'</dt><dd>'+esc(c.t)+(c.u?' ('+esc(c.u)+')':'')+'</dd>':'')+(sc?'<dt>'+esc(T.q_sc)+'</dt><dd>'+esc(sc)+'</dd>':'')+(c.gr?'<dt>'+esc(T.q_grp)+'</dt><dd>'+esc(c.gr)+'</dd>':'')+'</dl>'+how+
    '<p class="lq-go"><a href="'+esc(D.pp+'?q='+encodeURIComponent(c.n))+'">'+esc(T.q_open)+' →</a></p></div></div>'}
function item(i,kind){if(kind==='g')return '<li>'+esc(D.tx[i])+'</li>';var m=D.pm[i]||['',''],c=CARD&&CARD[m[0]];
  if(!m[0])return '<li><span class="lq-pb lq-own"><span class="lq-th"></span><span class="lq-pt"><span class="lq-pl">'+esc(m[1])+'</span></span></span></li>';
  return '<li><button type="button" class="lq-pb" data-p="'+i+'" aria-expanded="false"><span class="pi lq-th'+(pic(c)?' go':'')+'" aria-hidden="true">'+pic(c)+'</span><span class="lq-pt"><code>'+esc(c?c.n:m[0])+'</code><span class="lq-pl">'+esc(m[1])+'</span></span></button></li>'}
function list(ids,old,none,kind,v,p){if(!ids.length)return '<p class="lq-no">'+esc(none)+'</p>';var seen={};(old||[]).forEach(function(i){seen[i]=1});
  var nw=ids.filter(function(i){return old&&!seen[i]}),rest=ids.filter(function(i){return !old||seen[i]});
  function ul(a,o){return '<ul class="lq-l'+kind+(o?' old':'')+'">'+a.map(function(i){return item(i,kind)}).join('')+'</ul>'}
  if(!old||!nw.length||!rest.length)return ul(ids);
  return '<p class="lq-g nw">'+chip(v)+'<span>'+esc(T.l_new)+'</span>'+cnt(nw.length)+'</p>'+ul(nw)+'<p class="lq-g old">'+chip(p)+'<span>'+esc(T.l_old)+'</span>'+cnt(rest.length)+'</p>'+ul(rest,1)}
function sketch(e,v){if(!IL||!e.id||!IL.of(e.id))return '';return '<figure class="lq-sk" aria-hidden="true">'+IL.svg(IL.of(e.id),v).replace(/ role="img" aria-label="[^"]*"/,'')+'</figure>'}
function panel(k,s){var ets=D.rows[k]||[],by=(D.by[k]||[])[s],v0=null;
  var cards=ets.map(function(e){var v=e.lv[s],p=null;for(var j=s-1;j>=0;j--){if(isLv(e.lv[j])){p=e.lv[j];break}}
    var h='<section class="lq-et"><h4>'+esc(e.n)+' '+chip(v)+'</h4>';
    if(!isLv(v))return h+'<p class="lq-no">'+esc(v==='2D'?T.l_2d:T.l_none)+'</p>'+(e.d2&&v==='2D'?'<p class="lq-no">'+esc(e.d2)+'</p>':'')+'</section>';
    var a=e.by[v]||{g:[],p:[]},o=p&&p!==v?e.by[p]:null,same=p===v;
    return h+(same?'<p class="lq-same">'+esc(T.l_same)+'</p>':'')+'<div class="lq-two"><div><h5><span>'+esc(T.l_draw)+'</span>'+cnt(a.g.length)+'</h5>'+sketch(e,v)+list(a.g,o&&o.g,+v<=100?T.l_sym:T.l_nothing,'g',v,p)+
      '</div><div><h5><span>'+esc(T.l_par)+'</span>'+cnt(a.p.length)+'</h5>'+(a.p.length?'<p class="lq-hint">'+esc(T.q_hint)+'</p>':'')+list(a.p,o&&o.p,T.l_nothing,'p',v,p)+'</div></div></section>'}).join('');
  var btn=tbl.querySelector('.lvb[data-r="'+k+'"][data-s="'+s+'"]'),v=btn?btn.dataset.v:'';
  return '<div class="lq"><div class="lq-h"><div><b>'+esc(D.names[k])+'</b> · '+esc(D.stages[s])+' · '+chip(v)+' <span>'+esc(D.lodtxt[v]||'')+'</span>'+(by?' · <span>'+esc(T.l_by)+' '+esc(by)+'</span>':'')+'</div><button type="button" class="lq-x">'+esc(T.l_close)+' ×</button></div>'+(ets.length?cards:'<p class="lq-no">'+esc(T.l_noet)+'</p>')+'</div>'}
function shut(){if(!open)return;open.tr.remove();open.b.setAttribute('aria-expanded','false');open.b.classList.remove('on');open=null}
function show(b){var same=open&&open.b===b;shut();if(same)return;var row=b.closest('tr'),tr=document.createElement('tr');tr.className='lreq';tr.innerHTML='<td colspan="'+row.children.length+'">'+panel(b.dataset.r,+b.dataset.s)+'</td>';row.after(tr);b.setAttribute('aria-expanded','true');b.classList.add('on');open={tr:tr,b:b};loadP();fillP()}
tbl.addEventListener('click',function(e){var b=e.target.closest('.lvb');if(b){show(b);return}
  var q=e.target.closest('.lq-pb[data-p]');if(q){var x=q.nextElementSibling,on=q.getAttribute('aria-expanded')==='true';if(x&&x.classList.contains('lq-card'))x.remove();q.setAttribute('aria-expanded',String(!on));if(!on)q.insertAdjacentHTML('afterend',card(D.pm[q.dataset.p][0]));return}if(e.target.closest('.lq-x')){var f=open&&open.b;shut();if(f)f.focus()}});
addEventListener('message',function(e){if(e.origin!==location.origin||!e.data)return;var d=e.data;
  if(d.openbepEmbed){var f=document.querySelector('.fig.live[data-view="'+d.openbepEmbed+'"]'),fr=f&&f.querySelector('iframe');if(fr&&d.h>60){fr.style.height=d.h+'px';f.classList.add('on')}}
  if(d.openbepLod){var cs=[].slice.call(tbl.querySelectorAll('.lvb[data-s="'+d.stage+'"][data-v="'+d.openbepLod+'"]'));if(!cs.length)cs=[].slice.call(tbl.querySelectorAll('.lvb[data-v="'+d.openbepLod+'"]'));
    cs.sort(function(a,b){return (D.rows[b.dataset.r]?1:0)-(D.rows[a.dataset.r]?1:0)});if(cs.length){if(!open||cs.indexOf(open.b)<0)show(cs[0]);cs.forEach(function(c){c.classList.add('flash')});setTimeout(function(){cs.forEach(function(c){c.classList.remove('flash')})},2600);cs[0].closest('tr').scrollIntoView({block:'center',behavior:'smooth'})}}});
})();"""


def count(f, L):
    """'1 row · 6 element types'; a firm whose rows hold no element type shows its rows only."""
    r, t = f['rows'], f['types']
    if L == 'ja':
        return f'{r}行' + (f'・要素タイプ{t}種' if t else '')
    one = (lambda n: n == 1) if L == 'en' else (lambda n: n < 2)
    R, Y = (('row', 'rows'), ('element type', 'element types')) if L == 'en' else (('ligne', 'lignes'), ('type d’élément', 'types d’éléments'))
    return f'{r} {R[0 if one(r) else 1]}' + (f' · {t} {Y[0 if one(t) else 1]}' if t else '')


SHY = {w.replace('|', ''): w.replace('|', '&shy;') for w in (
    'Prelimi|nary', 'Cons|truc|tion', 'Concep|tion', 'prélimi|naire', 'défini|tive', 'Exploi|tation', 'exploi|tation', 'opera|tions', 'Hand|over', 'Con|cept', 'Reinforce|ment', 'Contreven|tements')}


def stage_head(s):
    """A stage name with the places where a narrow phone column may break it."""
    return ' '.join(SHY.get(w, esc(w)) for w in s.split(' '))


def sheet_page(ex, sh, L):
    T = SHEET[L]
    up = '../../' if L == 'en' else '../../../'
    t, w, st = texts(ex, L)
    b = up + 'app/bep-builder.html?plan=' + plan_path(ex, L) + '&lang=' + L
    NAMES = {'en': 'English', 'fr': 'Français', 'ja': '日本語'}
    switch = ' '.join(f'<a href="{up}{page_path(ex, o)}" hreflang="{o}" lang="{o}">{NAMES[o]}</a>' for o in LANGS if o != L)
    gal = up + 'examples/' + ('' if L == 'en' else L + '/')
    lc = sh['lodcol']
    fcol = {f['v']: f for f in sh['firms']}

    ncol = len(sh['stages'])
    cols = [{c[1] for d in sh['lod'] for r in d['rows'] for c in [r['cells'][j]] if c[0] != '—'} for j in range(ncol)]
    solo = [next(iter(x)) if len(x) == 1 and next(iter(x)) in fcol else None for x in cols]   # one author for the whole stage: named once, in the heading

    def cell(c, k, j):
        v, a = c
        if v == '—':
            return '<td><span class="lv" style="border-style:dashed;color:var(--muted)">—</span></td>'
        col = lc.get(v) or ['#ddd', '#111']
        f = None if solo[j] else fcol.get(a)
        return (f'<td><button type="button" class="lv lvb" data-r="{k}" data-s="{j}" data-v="{esc(v)}" aria-expanded="false" style="background:{col[0]};color:{col[1]};border-color:{col[0]}">{esc(v)}</button>'
                + (f'<span class="fc" style="--c:{f["col"]}">{esc(f["code"])}</span>' if f else '') + '</td>')

    req = sh.get('lodreq') or {'tx': [], 'rows': {}}
    data = json.dumps({'tx': req['tx'], 'rows': req['rows'], 'stages': sh['stages'], 'lodtxt': sh['lodtxt'], 'lodcol': lc,
                       'names': {r['k']: r['n'] for d in sh['lod'] for r in d['rows']},
                       'by': {r['k']: [(fcol.get(c[1]) or {}).get('name', '') for c in r['cells']] for d in sh['lod'] for r in d['rows']},
                       'pm': req.get('pm', []), 'card': up + 'parameters/' + ('' if L == 'en' else L + '/') + 'card.json', 'draw': up + 'assets/param-drawings.json',
                       'pp': up + 'parameters/' + ('' if L == 'en' else L + '/'),
                       'T': {k: v for k, v in T.items() if k.startswith(('l_', 'q_'))}},
                      ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')

    rows = ''.join(f'<tr class="d"><td colspan="{len(sh["stages"]) + 1}">{esc(d["n"])}</td></tr>'
                   + ''.join(f'<tr><td>{stage_head(r["n"])}</td>' + ''.join(cell(c, r['k'], j) for j, c in enumerate(r['cells'])) + '</tr>' for r in d['rows']) for d in sh['lod'])
    usedlv = [v for v in ['—', '2D'] + sorted(k for k in lc if k.isdigit()) if any(c[0] == v for d in sh['lod'] for r in d['rows'] for c in r['cells'])]
    lvkey = ''.join(f'<li><span class="lv" style="background:{(lc.get(v) or ["transparent", "inherit"])[0]};color:{(lc.get(v) or ["", "inherit"])[1]}">{esc(v)}</span> {esc(sh["lodtxt"].get(v, ""))}</li>' for v in usedlv)
    firmkey = ''.join(f'<li><span class="fc" style="--c:{f["col"]}">{esc(f["code"])}</span> {esc(f["name"])}</li>' for f in sh['firms'])
    packs = ''.join(f"""<li style="--c:{f['col']}"><b class="code">{esc(f['code'])}</b><span>{esc(f['name'])}</span><small>{count(f, L)}</small>
      <a class="btn" href="{esc(b + '&view=pack&firm=' + f['v'])}">{T['pack']}</a></li>""" for f in sh['firms'])
    facts = ''.join(f'<dt>{esc(k)}</dt><dd>{esc(v)}</dd>' for k, v in sh['facts'])
    if sh.get('msNames'):
        facts += f'<dt>{esc(T["ms_names"])}</dt><dd>{esc(" · ".join(sh["msNames"]))}</dd>'
    msl, last = '', None
    for n, d, stg in sh.get('ms', []):
        if stg != last:
            msl += f'<li class="sg">{esc(stg)}</li>'
            last = stg
        msl += f'<li><b>{esc(d) if d else "–"}</b><span>{esc(n)}</span></li>'
    dvl = ''.join(f'<li><span>{esc(n)}</span>' + (f'<small>{esc(" · ".join(x for x in (m, by) if x))}</small>' if m or by else '') + '</li>' for n, m, by in sh.get('deliv', []))
    cust = ''.join(f'<li>{esc(c)}</li>' for c in custom(ex, L))
    pd = f'\n<link rel="stylesheet" href="{up}assets/param-drawings.css?v={css_v("assets/param-drawings.css")}">'
    return head(T['htmllang'], t, w, up, page_path(ex, L), pd) + f"""
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="{up}{'fr/' if L == 'fr' else 'ja/' if L == 'ja' else ''}">{'PEB ouvert' if L == 'fr' else (KANJI_MARK + 'OpenBEP') if L == 'ja' else 'OpenBEP'}</a>
    <nav class="top-links">
      <a href="{gal}">{T['back']}</a>
      <a href="{up}app/bep-builder.html?lang={L}">{T['builder']}</a>
      {switch}
    </nav>
  </div>
</header>
<main class="wrap">
  <p class="crumb"><a href="{gal}">‹ {T['back']}</a></p>
  <div class="hero">
    <div>
      <h1>{esc(t)}</h1>
      {tag_list(ex, L)}
      <p class="lede">{esc(w)}</p>
      <p>{esc(st)}</p>
      <p class="acts"><a class="btn pri" href="{esc(b)}">{T['open']}</a> <a class="btn" href="{esc(b + '&view=dashboard')}">{T['dash']}</a></p>
    </div>
    <div class="pic">{art.svg(ex.get('art'))}</div>
  </div>
  <p class="sim">{T['sim']}</p>

  <h2>{T['h_cust']}</h2>
  <ul class="cust">{cust}</ul>
  <h2>{T['h_facts']}</h2>
  <dl class="facts">{facts}</dl>

  <h2>{T['h_time']}</h2>
  <p>{T['p_time']}</p>
  <div class="fig live wide" data-view="tl-p" data-src="{esc(b + '&view=tl-p')}" data-title="{esc(T['t_time'])}">{sh['project']}</div>
  <ol class="msl narrow">{msl}</ol>

  <h2>{T['h_lod']}</h2>
  <p>{T['p_lod']}</p>
  <p class="lodhint">{T['lod_hint']}</p>
  <ul class="key">{firmkey}</ul>
  <div class="scroll"><table class="lodx" id="lodx"><thead><tr><th></th>{''.join(f'<th>{stage_head(s)}' + (f'<span class="fc" style="--c:{fcol[solo[j]]["col"]}">{esc(fcol[solo[j]]["code"])}</span>' if solo[j] else '') + '</th>' for j, s in enumerate(sh['stages']))}</tr></thead><tbody>{rows}</tbody></table></div>
  <ul class="key">{lvkey}</ul>

  <h2>{T['h_packs']}</h2>
  <p>{T['p_packs']}</p>
  <ul class="packs">{packs}</ul>

  <h2>{T['h_deliv']}</h2>
  <p class="wide">{T['p_deliv']}</p>
  <div class="fig live wide" data-view="tl-d" data-src="{esc(b + '&view=tl-d')}" data-title="{esc(T['t_deliv'])}">{sh['timeline']}</div>
  <p class="narrow">{T['p_deliv_n']}</p>
  <ul class="dvl narrow">{dvl}</ul>

  <h2>{T['h_next']}</h2>
  <p>{T['p_next']}</p>
  <p class="acts"><a class="btn pri" href="{esc(b)}">{T['open']}</a> <a class="btn" href="{esc(b + '&view=dashboard')}">{T['dash']}</a> <a class="btn" href="{gal}">{T['back']}</a></p>
</main>
<script type="application/json" id="lodreq">{data}</script>
<script src="{up}lod/illustrations.js"></script>
<script>{SHEET_JS}</script>
<script src="{up}assets/langlinks.js" defer></script>
</body>
</html>
"""


if __name__ == '__main__':
    files = build()
    # Japanese-only chibi scenes (Sam 2026-12-09): gallery and the Tokyo warehouse example
    for n, key in (('examples/ja/index.html', 'examples/gallery'), ('examples/japon-entrepot/ja/index.html', 'examples/japon-entrepot')):
        if n in files:
            files[n] = chibi.inject(files[n], key)
    if any(MISSING.values()):
        os.makedirs('/tmp/openbep-missing', exist_ok=True)
        for L, m in MISSING.items():
            json.dump(sorted(m), open(f'/tmp/openbep-missing/{L}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        sys.exit('missing translations: ' + ', '.join(f'{L} {len(m)}' for L, m in MISSING.items() if m)
                 + ' (listed in /tmp/openbep-missing/<lang>.json; add them to examples/tools/i18n/)')
    if '--check' in sys.argv:
        stale = [n for n, t in files.items() if not os.path.exists(os.path.join(ROOT, n)) or open(os.path.join(ROOT, n), encoding='utf-8').read() != t]
        missing = [f"{ex['id']} ({L})" for ex in EXAMPLES for L in LANGS if not sheet_of(ex, L)]
        if missing:
            sys.exit('no sheet for ' + ', '.join(missing) + ': run node examples/tools/render_sheets.js, then python3 examples/tools/make_examples.py')
        if stale:
            sys.exit('examples out of date (' + ', '.join(stale) + '): run python3 examples/tools/make_examples.py')
        print(f'examples up to date ({len(EXAMPLES)} plans)')
    else:
        for n, t in files.items():
            os.makedirs(os.path.dirname(os.path.join(ROOT, n)), exist_ok=True)
            open(os.path.join(ROOT, n), 'w', encoding='utf-8').write(t)
        print(f'wrote {len(files)} files')
