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

Usage: python3 examples/tools/make_examples.py           writes the plans and pages
       python3 examples/tools/make_examples.py --check   fails when a committed file is out of date (CI)
Test:  node examples/tools/test_examples.js               every plan opens with 0 blocking issues and simulates
"""
import copy, json, os, sys, html

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'examples', 'plans')
load = lambda n: json.load(open(os.path.join(HERE, n), encoding='utf-8'))
BASE = {k: load(f'base-{k}.json') for k in ('fr', 'power-fr', 'ja', 'en')}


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
    coord_fr(P, 1, proof='Coordination BIM en structure, 4 bâtiments institutionnels')
    coord_fr(P, 3, proof='Coordination BIM en génie civil et travaux de site')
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
    who='Le plan de l’étude de cas de Montréal, tenu à jour avec elle. Conception-soumission-construction, plusieurs firmes de conception, puis l’entrepreneur à l’adjudication.',
    story='Ouvrez le tableau de bord, puis changez une valeur dans le Builder (un responsable BIM, un délai de révision du donneur d’ouvrage) : le tableau de bord suit.',
    en_title='City of Montréal: the case study',
    en_who='The plan from the Montréal case study, kept in step with it. Design-bid-build, several design firms, then the contractor at award.',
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
    return P


@example(id='infrastructures-pavillon', lang='fr', group='public',
         title='Organisme public de grands projets : nouveau pavillon hospitalier',
         who='Gestionnaire de projet public pour un établissement de santé. Gérance de construction, maquettes natives et IFC publiés à chaque jalon.',
         story='Deux coordonnateurs BIM couvrent l’équipe de conception. Retirez-en un à l’étape 7 et voyez quelle firme glisse sous la cible au jalon suivant.',
         en_title='Public major-projects agency: new hospital pavilion', en_who='Public project manager for a health establishment. Construction management, native models and IFC published at each milestone.',
         en_story='Two BIM coordinators cover the design team. Remove one in step 7 and see which firm slips under the target at the next milestone.')
def infrastructures():
    P = base('fr')
    coord_fr(P, 1, proof='Coordination BIM en structure, 2 projets hospitaliers')
    coord_fr(P, 3, proof='Coordination BIM en génie civil et travaux de site')
    P['project'].update(name='Exemple : nouveau pavillon hospitalier (organisme public de grands projets)', owner='Organisme public de grands projets, pour un établissement de santé (exemple)', size='major')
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
    firm(P, 0, code='STRUCT', role='Ingénieur en structures', disc='Pont, culées, piles, appareils d’appui; responsable BIM de l’équipe de conception', auth='openroads')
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
    P['abp'] = {k: v for k, v in P['abp'].items() if k in ('civil', 'str')}
    P['abp']['str'] = {'scope': 'all', 'meth': 'scan', 'by': 'surveyor', 'chk': 10, 'info': 'Appareils d’appui, joints de tablier, armatures vues avant bétonnage'}
    P['abp']['civil'].update(info='Chaussées, drainage et réseaux relevés avant remblayage')
    P['msName'] = {'subst': 'Réception provisoire des travaux', 'award': 'Adjudication du contrat de construction'}
    proofs(P, {0: 'Gestionnaire BIM de 2 projets de ponts', 1: 'Coordination de 2 échangeurs routiers', 2: 'Coordination de projets routiers'})
    P['people'] = [x for x in P['people'] if not (x['firm'] == 1 and x['role'] in ('bimm', 'coord'))]   # the road firm: modellers only
    P['people'] = [p for p in P['people'] if p['role'] not in ('viz', 'code')]
    P['discOff'] = {'mech': True}
    P['records'] += [rec('scan', 'str', 'all', '1968', rel='unknown', legib='fair', parts='Plans d’origine du pont'), rec('pdf', 'geo', 'part', '1966', rel='partial', parts='Forages d’origine aux culées seulement'),
                     rec('pdf', 'elec', 'all', '2012', rel='partial', parts='Plans de l’éclairage routier refait en 2012')]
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
    P['resp'] = {'civil': {'des': '3', 'con': 'c'}, 'geo': {'des': '3', 'con': 'c'}, 'str': {'des': '1', 'con': 'c'}, 'sys': {'des': '2', 'con': 'c'}, 'elec': {'des': '2', 'con': 'c'}}
    P['mea'] = {}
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
         story='Le procédé est confidentiel : aucune couche publique. Cinq points à examiner du plan nomment la firme d’IAGC et baissent son score; réglez-les et le tableau de bord suit. Les soumissionnaires ne sont pas préqualifiés en BIM (étape 12).',
         en_title='Industrial owner: extension of a running plant', en_who='Facilities engineering at a manufacturer. Confidential process, delivered as EPCM, plant stays in production.',
         en_story='The process is confidential: no public layer. Five review items in the plan name the EPCM firm and lower its score; settle them and the dashboard follows. Bidders are not prequalified on BIM (step 12).')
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
         who='大手ゼネコンのBIM推進部。民間発注者の物流倉庫を設計施工一括で受注、鉄骨と設備は協力会社。',
         story='鉄骨と設備の協力会社にBIMコーディネーターがいないため、ダッシュボードで遅れが見えます。手順7で担当者を追加して変化を確認してください。',
         en_title='Japanese design-build contractor: logistics warehouse in Tokyo', en_who='BIM department of a large design-build contractor. Private client, steel and MEP by subcontractors.',
         en_story='The steel and MEP subcontractors have no BIM coordinator, and the dashboard shows the delay. Add one in step 7 and watch the change.',
         fr_title='Entrepreneur japonais en conception-construction : entrepôt logistique à Tokyo',
         fr_who='Service BIM d’un grand entrepreneur en conception-construction. Client privé; charpente d’acier et mécanique-électricité confiées à des sous-traitants.',
         fr_story='Les sous-traitants en charpente et en mécanique-électricité n’ont pas de coordonnateur BIM, et le tableau de bord montre le retard. Ajoutez-en un à l’étape 7 et regardez la différence.')
def japon():
    P = base('ja')
    P['project'].update(name='例：東京都内の物流倉庫（設計施工一貫）', owner='民間発注者（物流事業者、例）', asset='industrialb', deliv='db', size='large', current='prelim', renovation=False, interfaces=False)
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='敷地測量（JGD2011、基準点は公共基準点に接続）'),
                    rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='地盤調査報告書（ボーリング6本）')]
    P['firms'][0].update(role='設計施工者', name='設計施工者（ゼネコン、例）', disc='意匠・構造・設備の設計統括、施工、BIM統括')
    P['firms'][1].update(role='構造設計者（協力会社）', name='鉄骨ファブリケーター（協力会社、例）', disc='鉄骨構造の設計協力、製作図、建方')
    P['firms'][2].update(role='設備サブコン（協力会社）', name='設備サブコン（協力会社、例）', disc='空調、衛生、電気、防災設備の設計協力と施工')
    P['resp'] = {'arch': {'des': '0', 'con': '0'}, 'str': {'des': '1', 'con': '1'}, 'mech': {'des': '2', 'con': '2'}, 'plumb': {'des': '2', 'con': '2'}, 'fire': {'des': '2', 'con': '2'}, 'elec': {'des': '2', 'con': '2'}}
    P['mea'] = {}
    ptxt = ['物流倉庫2件のBIMマネージャー', '大型倉庫3件のBIM調整', '倉庫プロジェクトのモデル作成', '倉庫プロジェクトのモデル作成', '鉄骨製作図とモデル連携', '鉄骨BIMモデル作成', '設備BIMモデル作成（Rebro）', '数量算出（公共建築数量積算基準）', '発注者側の施設管理']
    for x, t in zip(P['people'], ptxt):
        x['proof'] = t
    P['comm']['cdeName'] = '設計施工者の共通データ環境（クラウド、例）'
    P['info'].update(bldgReg='発注者の物流拠点台帳', siteId='東京都内の地番（例）', terIn='基盤地図情報（国土地理院）による敷地周辺の地形データ')
    P['contract']['form'] = '発注者との設計施工一括請負契約に、本計画のBIM条項を添付'
    ud(P, 'program', tool='発注者の要求水準書（庫内レイアウト、荷捌き、トラックバース）をスプレッドシートの室データシートで管理')
    ud(P, 'handover', tool='発注者の施設管理システム用テンプレート（スプレッドシート）')
    return P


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
    P['info'].update(bldgReg="Owner's store number register", siteId='County appraisal district parcel ID (example)', terIn='Public terrain data (USGS 3D Elevation Program) for the site and 100 m around')
    P['contract']['form'] = "Owner's standard architect agreement and construction contract, with this plan's BIM terms attached"
    ud(P, 'program', tool="The owner's prototype standard P-45, with a site adaptation sheet for each store")
    ud(P, 'handover', tool="Asset data to the owner's facilities template, loaded into its maintenance system before opening day")
    P['msName'] = {'subst': 'Substantial completion and store turnover'}
    return P


def build():
    files = {}
    for ex in EXAMPLES:
        if not ex['make']:
            continue
        P = ex['make']()
        P['lang'] = ex['lang']
        if ex.get('country'):
            P['country'] = ex['country']
        else:
            P['country'] = 'ca'
        files[f"examples/plans/{ex['id']}.openbep.json"] = json.dumps(P, ensure_ascii=False, indent=1) + '\n'
    files['examples/index.html'] = page('en')
    files['examples/fr/index.html'] = page('fr')
    files['examples/examples.json'] = json.dumps([{k: v for k, v in ex.items() if k != 'make'} for ex in EXAMPLES], ensure_ascii=False, indent=1) + '\n'
    return files


# ---------------------------------------------------------------- gallery pages (examples/index.html, examples/fr/index.html)
PAGE = {
 'en': dict(htmllang='en', up='../', title='Example plans you can change', css='../why/why.css',
   desc='Working example BIM plans for public and private owners. Open one in the BEP Builder, change any value, and see its compliance dashboard follow.',
   lede='Each example is a full BIM plan you can open and change. Its dashboard is simulated from the plan itself: change a value in the Builder and the dashboard follows, in the same browser.',
   how=['Open an example in the Builder. It replaces the plan in your browser (save yours first with Download if you have one).',
        'Click <b>See the dashboard for this plan</b>, or open the dashboard link here. It opens in a new tab.',
        'Change something in the Builder: name a BIM coordinator, shorten the owner’s review time, add a milestone. The dashboard simulates again within a few seconds.'],
   sim='The models, firms and numbers in the dashboards are simulated from the plan. No real project was measured. Examples for a named public owner are prepared by OpenBEP from public sources; the owner has not reviewed them.',
   groups={'public': 'Quebec public owners', 'private': 'Quebec private owners', 'other': 'Other countries'},
   open='Open in the Builder', dash='See its dashboard', lang_note={'fr': 'In French', 'ja': 'In Japanese', 'en': ''},
   builder='Open the BEP Builder', other=('fr/', 'fr', 'Français'), how_h='How it works'),
 'fr': dict(htmllang='fr-CA', up='../../', title='Des plans types que vous pouvez modifier', css='../../why/why.css',
   desc='Des plans de gestion BIM types pour donneurs d’ouvrage publics et privés. Ouvrez-en un dans le Builder, changez une valeur et voyez son tableau de bord suivre.',
   lede='Chaque exemple est un plan BIM complet que vous pouvez ouvrir et modifier. Son tableau de bord est simulé à partir du plan lui-même : changez une valeur dans le Builder et le tableau de bord suit, dans le même navigateur.',
   how=['Ouvrez un exemple dans le Builder. Il remplace le plan enregistré dans votre navigateur (téléchargez d’abord le vôtre si vous en avez un).',
        'Cliquez sur <b>Voir le tableau de bord de ce plan</b>, ou ouvrez le lien du tableau de bord ici. Il s’ouvre dans un nouvel onglet.',
        'Changez quelque chose dans le Builder : nommez un coordonnateur BIM, raccourcissez le délai de révision du donneur d’ouvrage, ajoutez un jalon. Le tableau de bord refait la simulation en quelques secondes.'],
   sim='Les maquettes, les firmes et les chiffres des tableaux de bord sont simulés à partir du plan. Aucun projet réel n’a été mesuré. Les exemples associés à un donneur d’ouvrage nommé sont préparés par OpenBEP à partir de sources publiques; le donneur d’ouvrage ne les a pas révisés.',
   groups={'public': 'Donneurs d’ouvrage publics du Québec', 'private': 'Donneurs d’ouvrage privés du Québec', 'other': 'Ailleurs dans le monde'},
   open='Ouvrir dans le Builder', dash='Voir son tableau de bord', lang_note={'en': 'En anglais', 'ja': 'En japonais', 'fr': ''},
   builder='Ouvrir le BEP Builder', other=('../', 'en', 'English'), how_h='Comment ça marche'),
}


def css_v(path='why/why.css'):
    # same stamp as translations/tools/css_version.py, so its CI check passes on the generated pages
    import hashlib
    return hashlib.sha256(open(os.path.join(ROOT, *path.split('/')), 'rb').read()).hexdigest()[:8]


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def page(L):
    P = PAGE[L]
    cards = []
    for g, gname in P['groups'].items():
        items = []
        for ex in EXAMPLES:
            if ex['group'] != g:
                continue
            if L == 'en':
                t, w, st = ex.get('en_title', ex['title']), ex.get('en_who', ex['who']), ex.get('en_story', ex['story'])
            else:
                t, w, st = (ex['title'], ex['who'], ex['story']) if ex['lang'] == 'fr' else (ex['fr_title'], ex['fr_who'], ex['fr_story'])
            q = 'plan=' + ex['plan'] + '&lang=' + ex['lang']
            b = P['up'] + 'app/bep-builder.html?' + q
            note = P['lang_note'][ex['lang']]
            items.append(f"""    <article class="ex" id="{ex['id']}">
      <h3>{esc(t)}</h3>{f'<span class="tag">{note}</span>' if note else ''}
      <p class="who">{esc(w)}</p>
      <p class="story">{esc(st)}</p>
      <p class="acts"><a class="btn pri" href="{esc(b)}">{P['open']}</a> <a class="btn" href="{esc(b + '&view=dashboard')}">{P['dash']}</a></p>
    </article>""")
        if items:
            cards.append(f'  <h2>{gname}</h2>\n  <div class="exs">\n' + '\n'.join(items) + '\n  </div>')
    how = '\n'.join(f'    <li>{h}</li>' for h in P['how'])
    o = P['other']
    return f"""<!doctype html>
<html lang="{P['htmllang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{P['title']} · OpenBEP</title>
<meta name="description" content="{esc(P['desc'])}">
<!-- Made by examples/tools/make_examples.py: edit that file, not this one. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<link rel="stylesheet" href="{P['css']}?v={css_v()}">
<style>
.wrap{{max-width:60rem}}
.exs{{display:grid;grid-template-columns:repeat(auto-fill,minmax(17rem,1fr));gap:14px;margin:12px 0 28px}}
.ex{{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:var(--r);padding:14px 16px;display:flex;flex-direction:column}}
.ex h3{{margin:0 0 4px;font-size:1.05rem;display:inline}}
.ex .tag{{display:inline-block;font-size:.75rem;font-weight:600;padding:1px 7px;border-radius:10px;background:var(--sunk);color:var(--muted);margin-left:6px;vertical-align:2px;align-self:flex-start;margin:4px 0 0}}
.ex .who{{color:var(--muted);font-size:.92rem;margin:8px 0 6px}}
.ex .story{{font-size:.95rem;margin:0 0 12px;flex:1}}
.ex .acts{{display:flex;flex-wrap:wrap;gap:8px;margin:0}}
.ex .btn{{display:inline-block;padding:7px 12px;border:1px solid var(--line);border-radius:8px;text-decoration:none;color:var(--ink);font-weight:600;font-size:.9rem;background:var(--surface)}}
.ex .btn.pri{{background:var(--accent);border-color:var(--accent);color:#fff}}
.ex .btn:hover{{border-color:var(--accent)}}
.sim{{background:var(--accent-soft);border:1px solid var(--accent);border-radius:var(--r);padding:10px 14px;font-size:.95rem}}
</style>
<link rel="stylesheet" href="{P['up']}assets/icons.css?v={css_v('assets/icons.css')}">
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="{P['up']}{'fr/' if L == 'fr' else ''}">OpenBEP</a>
    <nav class="top-links">
      <a href="{P['up']}app/bep-builder.html?lang={L}">{P['builder']}</a>
      <a href="{o[0]}" hreflang="{o[1]}" lang="{o[1]}">{o[2]}</a>
    </nav>
  </div>
</header>
<main class="wrap">
  <h1>{P['title']}</h1>
  <p class="lede">{P['lede']}</p>
  <p class="sim">{P['sim']}</p>
  <h2>{P['how_h']}</h2>
  <ol>
{how}
  </ol>
{chr(10).join(cards)}
</main>
<script src="{P['up']}assets/langlinks.js" defer></script>
</body>
</html>
"""


if __name__ == '__main__':
    files = build()
    if '--check' in sys.argv:
        stale = [n for n, t in files.items() if not os.path.exists(os.path.join(ROOT, n)) or open(os.path.join(ROOT, n), encoding='utf-8').read() != t]
        if stale:
            sys.exit('examples out of date (' + ', '.join(stale) + '): run python3 examples/tools/make_examples.py')
        print(f'examples up to date ({len(EXAMPLES)} plans)')
    else:
        for n, t in files.items():
            os.makedirs(os.path.dirname(os.path.join(ROOT, n)), exist_ok=True)
            open(os.path.join(ROOT, n), 'w', encoding='utf-8').write(t)
        print(f'wrote {len(files)} files')
