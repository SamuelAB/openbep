#!/usr/bin/env python3
"""Writes montreal/plan/montreal-bibliotheque.openbep.json: the PEB of the FICTIONAL Saint-Michel library
renovation, in Quebec French, as the City would write it in the Générateur de plan.

It starts from the Montréal new-build example (montreal-aquatic-centre.openbep.json) so every Builder setting the
City already chose carries over, then turns it into a renovation: existing records, existing conditions model,
laser scan, occupied phasing, demolition, hazardous materials, and handover of the whole building.
Run: python3 montreal/renovation/tools/make_plan.py [--check]
"""
import json, os, sys, copy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
BASE = os.path.join(ROOT, 'montreal', 'plan', 'montreal-aquatic-centre.openbep.json')
OUT = os.path.join(ROOT, 'montreal', 'plan', 'montreal-bibliotheque.openbep.json')

P = copy.deepcopy(json.load(open(BASE, encoding='utf-8')))
P['example'] = 'montreal-bibliotheque'
P['step'] = 1
P['due'] = 'uses'  # final design in steps: 50%, 90% and 100% ask for different parameters
P['lang'] = 'fr'

P['project'].update({
    'name': 'Projet fictif : rénovation de la bibliothèque de Saint-Michel (Ville de Montréal)',
    'owner': 'Ville de Montréal, Service de la gestion et de la planification des immeubles (donneur d\'ouvrage fictif)',
    'renovation': True, 'asset': 'culture', 'juris': 'qc', 'deliv': 'dbb', 'current': 'plan', 'interfaces': True,
})
P['ms'] = {'start': '2027-01-11', 'exist': '2027-03-26', 'concept': '2027-04-30', 'freeze': '2027-05-14',
           'prelim50': '2027-05-28', 'prelim100': '2027-06-25', 'final50': '2027-09-24', 'ops60': '2027-10-15',
           'final90': '2027-11-26', 'final100': '2028-01-28', 'award': '2028-03-24', 'cstart': '2028-04-24',
           'subst': '2029-03-30', 'handover': '2029-05-25', 'ops12': '2030-05-24'}

o = P['owner']
o['lead']['org'] = 'Ville de Montréal, équipe BIM du service des immeubles (fictif)'
o['air']['system'] = 'Système de gestion de l\'entretien (GMAO) de la Ville, en acquisition (fictif)'
o['ops']['org'] = 'Bibliothèques de Montréal, arrondissement de Villeray–Saint-Michel–Parc-Extension (fictif)'
o['cap']['advOrg'] = 'Mandat d\'accompagnement BIM (fictif)'
o['records'] = 20

# Existing records of a 1968 building with a 2019 expansion (all invented).
P['records'] = [
    # Error rates measured by the existing information audit (spot checks on site, January 2027).
    {'type': 'scan', 'disc': 'arch', 'cover': 'all', 'parts': '', 'madeBy': 'designer', 'made': '1968', 'updated': '', 'legib': 'fair', 'avail': 'now', 'rel': 'partial', 'err': '12'},
    {'type': 'scan', 'disc': 'str', 'cover': 'most', 'parts': 'Feuilles de la charpente du toit manquantes', 'madeBy': 'designer', 'made': '1968', 'updated': '', 'legib': 'fair', 'avail': 'now', 'rel': 'partial', 'err': '15'},
    {'type': 'scan', 'disc': 'mech', 'cover': 'part', 'parts': 'Salle mécanique seulement', 'madeBy': 'designer', 'made': '1968', 'updated': '', 'legib': 'fair', 'avail': 'now', 'rel': 'partial', 'err': '18'},
    {'type': 'cloud', 'disc': 'all', 'cover': 'all', 'parts': 'Balayage laser commandé pour mars 2027 (usage Balayage laser)', 'madeBy': 'surveyor', 'made': '2027', 'updated': '', 'legib': 'na', 'avail': 'soon', 'rel': 'good', 'err': ''},
    {'type': 'pdf', 'disc': 'arch', 'cover': 'part', 'parts': 'Agrandissement de 2019 : ascenseur et toilette accessible', 'madeBy': 'designer', 'made': '2019', 'updated': '', 'legib': 'clear', 'avail': 'now', 'rel': 'good', 'err': ''},
    {'type': 'survey', 'disc': 'civil', 'cover': 'all', 'parts': '', 'madeBy': 'surveyor', 'made': '2026', 'updated': '', 'legib': 'clear', 'avail': 'now', 'rel': 'good', 'err': '2'},
    {'type': 'cad', 'disc': 'civil', 'cover': 'most', 'parts': 'Aqueduc, égouts et conduits de la CSEM autour du parc', 'madeBy': 'owner', 'made': '2019', 'updated': '2024', 'legib': 'na', 'avail': 'now', 'rel': 'partial', 'err': '10'},
    {'type': 'pdf', 'disc': 'all', 'cover': 'part', 'parts': 'Relevé des matières dangereuses de 2022 : sous-sol et chaufferie seulement', 'madeBy': 'owner', 'made': '2022', 'updated': '', 'legib': 'clear', 'avail': 'now', 'rel': 'partial', 'err': ''},
]

FR_PROOF = ['Gestion BIM de 3 centres culturels publics', 'Coordination de 2 rénovations de bibliothèques', 'Coordination MEP, 4 projets institutionnels',
            'Liste nominative en annexe, maquette type évaluée', 'Structures existantes en béton des années 1960', 'Liste nominative en annexe, maquette type évaluée',
            'Maquettes de site Civil 3D et Revit', 'Modèles énergétiques de 6 bâtiments municipaux', 'Analyses de code pour usages de réunion',
            'Estimations par UNIFORMAT II à partir des maquettes', 'Mise en service de systèmes CVCA', 'Rendus et RV pour les consultations publiques',
            'Responsable des données d\'actifs de la Ville; configuration de la GMAO', 'Données d\'actifs pour 2 arénas',
            'Conseiller en sécurité de la Ville pour les bâtiments municipaux', 'Arpenteur-géomètre, balayage laser et relevés selon le devis DTNI-12A de la Ville']
for p, t in zip(P['people'], FR_PROOF): p['proof'] = t
P['people'][3]['name'] = 'Équipe de modélisation en architecture (4)'
P['people'][5]['name'] = 'Équipe de modélisation MEP (3)'
import copy as _c
_co = _c.deepcopy(P['people'][1]); _co.update({'name': 'M. Ouimet', 'skill': 'inter', 'pct': 45, 'proof': 'Coordination de 3 rénovations occupées; relevés de conditions existantes', 'email': 'm.ouimet@example.com', 'phone': '514-555-0203', 'yrs': 5, 'yrsTool': 5})
_sc = _c.deepcopy(P['people'][1]); _sc.update({'name': 'G. Lefebvre', 'role': 'sched', 'skill': 'senior', 'pct': 10, 'proof': 'Phasage de 4 bâtiments publics restés ouverts pendant les travaux', 'email': 'g.lefebvre@example.com', 'phone': '514-555-0204', 'yrs': 11, 'yrsTool': 7})
P['people'] += [_co, _sc]
for p in P['people']:
    if p['role'] == 'scan': p['pct'] = 75   # the whole building is scanned before design starts
for p in P['people']:
    if p.get('pc', {}).get('gpu'): p['pc']['gpu'] = 'Carte graphique de station de travail'

FIRMS = [('Architecte', 'Firme d\'architecture (fictive)', 'Architecture, aménagement intérieur, responsable BIM de l\'équipe de conception'),
         ('Ingénieur en structure', 'Firme de génie de structure (fictive)', 'Structure existante et renforcements'),
         ('Ingénieur en mécanique-électricité', 'Firme de génie mécanique et électrique (fictive)', 'Mécanique, plomberie, protection incendie, électricité, contrôles, énergie'),
         ('Ingénieur civil', 'Firme de génie civil (fictive)', 'Aménagements extérieurs, branchements d\'aqueduc et d\'égout, rétention pluviale'),
         ('Économiste de la construction', 'Économiste de la construction (fictif)', 'Estimations à chaque jalon, prix des changements'),
         ('Agent de mise en service', 'Agent de mise en service (fictif)', 'Mise en service des systèmes mécaniques et électriques'),
         ('Donneur d\'ouvrage', 'Ville de Montréal, service des immeubles (fictif)', 'Représentant BIM du donneur d\'ouvrage, données d\'actifs, sécurité')]
for f, (role, name, disc) in zip(P['firms'], FIRMS):
    f['role'], f['name'], f['disc'] = role, name, disc
P['firms'][4]['authOther'] = 'Relevé des quantités à partir des maquettes (ne modélise pas)'
P['firms'][5]['authOther'] = 'Lit les maquettes; consigne les essais dans l\'EDC'
P['firms'][6]['authOther'] = 'Révise et vérifie les maquettes; ne modélise pas'

c = P['comm']
c['cdeName'] = 'Site Microsoft 365 du projet de la Ville (SharePoint et Teams), structuré selon les états ISO 19650 (fictif)'
c['hol'] = [{'n': 'Vacances de la construction', 'f': '2027-07-25', 't': '2027-08-07'},
            {'n': 'Fermeture des Fêtes', 'f': '2027-12-19', 't': '2028-01-01'},
            {'n': 'Vacances de la construction', 'f': '2028-07-23', 't': '2028-08-05'},
            {'n': 'Fermeture des Fêtes', 'f': '2028-12-24', 't': '2029-01-06'}]
P['info']['split'] = 'Une maquette par discipline; le site et le génie civil dans leur propre maquette; la maquette des conditions existantes est reprise par chaque discipline'
P['info']['datum'] = 'NAD83 / MTM fuseau 8 (EPSG:32188), rattaché au réseau géodésique de la Ville; système altimétrique confirmé par l\'arpenteur de la Ville'
P['abp'] = {k: dict(v) for k, v in P['abp'].items()}
ABP = {'arch': 'Finis des locaux, portes, cloisons déplacées au chantier, éléments existants conservés',
       'str': 'Ouvertures et renforcements tels que réalisés, conditions cachées découvertes en démolition',
       'mech': 'Étiquettes des équipements, numéros de série, emplacement des vannes',
       'plumb': 'Conduites cachées, regards de nettoyage, robinets d\'arrêt',
       'fire': 'Têtes de gicleurs, vannes, appareils d\'alarme',
       'elec': 'Tableaux, circuits, conduits cachés',
       'civil': 'Branchements d\'aqueduc et d\'égout, conduits de la CSEM, bassin de rétention, relevés selon le DTNI-12A'}
for k, t in ABP.items():
    if k in P['abp']: P['abp'][k]['info'] = t
P['contract']['form'] = ('Convention de services professionnels de la Ville pour l\'équipe de conception; Cahier des clauses '
                         'administratives générales de la Ville (CCAG, édition d\'avril 2026) pour l\'entrepreneur, avec les clauses BIM '
                         'de ce plan au cahier des clauses administratives spéciales (CCAS)')
P['contract'].update({'consist': True, 'ownModel': True, 'scopeFixed': True})

U = P['ud']
FR = {
 'survey': ('Station totale et GNSS sur le réseau géodésique de la Ville; géoradar pour les réseaux', 'Cheminement fermé sur les repères de la Ville; réseaux vérifiés par sondages aux croisements', 'Repères manquants rétablis avant que la modélisation s\'y fie'),
 'site': ('Maquette de site Revit liée aux surfaces Civil 3D', 'Maquette de site vérifiée par rapport au relevé à 25 mm près', ''),
 'program': ('Fiches de locaux dans l\'EDC, rédigées en ateliers avec l\'arrondissement et le personnel de la bibliothèque', 'Superficies de la maquette à 3 % près du programme; chaque fiche de local complète', 'Si le programme est en retard, la conception avance sur des hypothèses consignées au registre des décisions'),
 'authoring': ('Revit (les fichiers natifs sont les maquettes contractuelles)', 'Chaque firme vérifie les exigences par élément avant chaque dépôt', ''),
 'doc2d': (None, 'Vérification maquette-plans avant chaque émission : une valeur que le plan nomme est la même sur les plans et dans la maquette', None),
 'review': ('Comptes de visualisation du donneur d\'ouvrage dans l\'EDC; commentaires en BCF', 'Chaque commentaire a un responsable et une échéance; les commentaires fermés sont confirmés dans la maquette suivante', None),
 'vr': ('Séances de RV dans la salle de conception intégrée de la Ville', 'Le personnel de la bibliothèque et de l\'entretien signe le compte rendu de séance', None),
 'viz': ('Vues 3D au trait tirées de la maquette', None, None),
 'energy': ('Modèle énergétique à chaque jalon; carbone intrinsèque de l\'enveloppe et de la toiture', 'Les intrants correspondent à la conception; résultats revus par un deuxième analyste', None),
 'code': ('Plans d\'analyse du code et vérification de l\'accessibilité à partir de la maquette', 'Chaque résultat revu par le consultant en code', None),
 'qto': ('Quantités par UNIFORMAT II à partir des maquettes, démolition comprise', 'Quantités rapprochées de l\'estimation à 3 % près; fourchettes P50 et P90 à chaque jalon', None),
 'coord': ('Détection d\'interférences à chaque cycle de partage de deux semaines, existant compris', 'Aucune interférence critique ouverte au jalon; rapport revu par le coordonnateur BIM', 'Si une discipline manque un cycle, ses interférences passent au cycle suivant et sont signalées au donneur d\'ouvrage'),
 'interfaces': ('Registre des interfaces avec la CSEM, le service de l\'eau, l\'arrondissement et Hydro-Québec, vérifié dans la maquette à chaque cycle', 'Chaque interface a un responsable, une date et l\'élément de maquette visé', None),
 'commission': ('Résultats d\'essais liés aux systèmes dans l\'EDC', 'Critères de réussite fixes; changements signalés', None),
 'change': ('Les ordres de changement renvoient aux versions et aux éléments de la maquette', 'Chaque changement lié à des éléments et à un coût', None),
 'asbuilt': ('Maquette tel que construit de tout le bâtiment, existant conservé compris; services cachés vérifiés avant fermeture', 'Vérification ponctuelle du donneur d\'ouvrage sur le dossier tel que construit', None),
 'handover': ('Gabarit de données d\'actifs de la Ville, importé dans la GMAO; vaut aussi pour les équipements existants conservés', 'Données vérifiées par rapport aux exigences d\'information sur les actifs avant la réception; import d\'essai à 50 % des travaux', None),
 'space': ('Liste des locaux et superficies à la remise, selon la norme de la Ville', None, None),
 'maint': ('Tâches d\'entretien par type d\'équipement; accès d\'entretien vérifiés dans la maquette', 'Le personnel d\'entretien revoit les accès dans la maquette avant le définitif 90 %', None),
 'monitor': ('Compteurs placés et identifiés dans la maquette', None, None),
 'security': ('Éléments de sécurité incendie identifiés pour le Service de sécurité incendie', None, None),
}
for k, (tool, qa, cont) in FR.items():
    if k not in U: continue
    if tool is not None: U[k]['tool'] = tool
    if qa is not None: U[k]['qa'] = qa
    if cont is not None: U[k]['cont'] = cont
# Renovation uses.
U['existinfo'] = {'tool': 'Revue des plans de 1968 et de 2019 et du relevé des matières dangereuses de 2022', 'by': 'lead', 'chk': 'owner', 'due': 'exist',
                  'qa': 'Rapport de fiabilité par discipline (utilisable, à corriger ou à refaire), accepté par la Ville', 'cont': 'Les documents jugés non fiables sont remplacés par le balayage laser', 'fmts': {'native': True}}
U['scan'] = {'tool': 'Balayage laser géoréférencé de tout le bâtiment, intérieur et extérieur', 'by': 'surveyor', 'chk': 'owner', 'due': 'exist',
             'qa': 'Couverture et précision déclarées par zone; écart maquette-nuage vérifié sur les éléments touchés par les travaux', 'cont': 'Les zones inaccessibles sont balayées de nouveau dès qu\'elles sont dégagées', 'fmts': {'native': True}}
U['exist'] = {'tool': 'Maquette des conditions existantes de tout le bâtiment à partir du balayage, une par discipline', 'by': 'lead', 'chk': 'owner', 'due': 'exist',
              'qa': 'Chaque élément porte sa phase (existant, à démolir, nouveau, temporaire); tout le bâtiment est modélisé, pas seulement les zones modifiées', 'cont': 'Les conditions cachées découvertes en démolition sont ajoutées à la maquette dans la semaine', 'fmts': {'native': True}}
U['sched'] = {'tool': 'Diagrammes de phasage à partir de la maquette, joints aux documents d\'appel d\'offres : étape 1 avec le 2e étage ouvert au public, étape 2 bâtiment fermé', 'by': 'lead', 'chk': 'owner', 'due': 'final100',
              'qa': 'Issues et cloisons temporaires de chaque étape vérifiées par la Ville avant le début de l\'étape', 'cont': '', 'fmts': {'native': True}}
U['decon'] = {'tool': 'Inventaire des matériaux démolis et des matières dangereuses à partir de la maquette', 'by': 'lead', 'chk': 'owner', 'due': 'final100',
              'qa': 'Chaque élément à démolir qui contient une matière dangereuse est identifié avant l\'émission des plans de démolition', 'cont': '', 'fmts': {'native': True}}
for k in ['existinfo.desk', 'existinfo.spot', 'existinfo.report', 'exist.drawings', 'exist.verified', 'exist.scanbased', 'exist.hidden',
          'scan.full', 'scan.deviation', 'scan.repeat', 'sched.phasing', 'decon.main']:
    P['opts'][k] = True
P['mrule']['worksets-named']['p']['names'] = ['Niveaux et quadrillages partagés']

def main():
    text = json.dumps(P, ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if open(OUT, encoding='utf-8').read() != text: sys.exit('montreal-bibliotheque.openbep.json is out of date: run make_plan.py')
        print('plan is up to date'); return
    open(OUT, 'w', encoding='utf-8').write(text); print('wrote', os.path.relpath(OUT, ROOT))

if __name__ == '__main__':
    main()
