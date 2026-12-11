#!/usr/bin/env python3
"""Puts the Montréal aquatic centre example plan in Quebec French (Sam, 2026-12-06: all Quebec material in French).
The plan's own values (names, firms, sentences) are what the Builder shows as typed, so they must be French; the
Builder translates only its own interface. Idempotent: values already in French are left alone.
Run: python3 montreal/tools/plan_fr.py [--check]
Then: node montreal/tools/test_plan.js --write, node montreal/tools/simulate.js, compliance/tools/read_plan.js.
"""
import json, os, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
F = os.path.join(ROOT, 'montreal', 'plan', 'montreal-aquatic-centre.openbep.json')

FR = {
 'Simulation: Montréal borough aquatic centre (City of Montréal as owner)': 'Simulation : centre aquatique d\'arrondissement (Ville de Montréal, donneur d\'ouvrage)',
 'City of Montréal, buildings service (simulated owner)': 'Ville de Montréal, service des immeubles (donneur d\'ouvrage simulé)',
 'City of Montréal, buildings service, BIM team (simulated)': 'Ville de Montréal, équipe BIM du service des immeubles (simulé)',
 "City's maintenance management system (CMMS), being acquired (simulated)": 'Système de gestion de l\'entretien (GMAO) de la Ville, en acquisition (simulé)',
 'Borough aquatic facilities operations (simulated)': 'Exploitation des installations aquatiques de l\'arrondissement (simulé)',
 'BIM support mandate (simulated)': 'Mandat d\'accompagnement BIM (simulé)',
 'Water, sewer and CSEM conduits around the site; private utilities partly unknown': 'Aqueduc, égouts et conduits de la CSEM autour du site; réseaux privés en partie inconnus',
 'Geotechnical and environmental site studies': 'Études géotechniques et environnementales du site',
 'BIM manager on 3 public recreation centres': 'Gestionnaire BIM de 3 centres récréatifs publics',
 'Workstation GPU': 'Carte graphique de station de travail',
 'Coordination on 2 aquatic centres': 'Coordination de 2 centres aquatiques',
 'MEP coordination, 4 institutional projects': 'Coordination MEP, 4 projets institutionnels',
 'Architecture modelling team (4)': 'Équipe de modélisation en architecture (4)',
 'Named list in annex, sample model assessed': 'Liste nominative en annexe, maquette type évaluée',
 'Structural models of pool basins': 'Maquettes de structure de bassins de piscine',
 'MEP modelling team (3)': 'Équipe de modélisation MEP (3)',
 'Civil 3D and Revit site models': 'Maquettes de site Civil 3D et Revit',
 'Energy models for 6 municipal buildings': 'Modèles énergétiques de 6 bâtiments municipaux',
 'Code analyses for assembly occupancies': 'Analyses de code pour usages de réunion',
 'Model-based estimates by UNIFORMAT II': 'Estimations par UNIFORMAT II à partir des maquettes',
 'Commissioning of pool and HVAC systems': 'Mise en service de systèmes de piscine et de CVCA',
 'Renderings and VR for public consultations': 'Rendus et RV pour les consultations publiques',
 'City asset data lead; maintenance system configuration': 'Responsable des données d\'actifs de la Ville; configuration de la GMAO',
 'Asset data for 2 arenas': 'Données d\'actifs pour 2 arénas',
 'City security adviser for municipal buildings': 'Conseiller en sécurité de la Ville pour les bâtiments municipaux',
 "Land surveyor (arpenteur-géomètre), as-built surveys to the City's DTNI-12A specification": 'Arpenteur-géomètre, relevés tels que construits selon le devis DTNI-12A de la Ville',
 'Architect': 'Architecte', 'Structural engineer': 'Ingénieur en structure', 'MEP engineer': 'Ingénieur en mécanique-électricité',
 'Civil engineer': 'Ingénieur civil', 'Construction economist': 'Économiste de la construction', 'Commissioning agent': 'Agent de mise en service',
 'Owner': 'Donneur d\'ouvrage',
 'Architecture firm (simulated)': 'Firme d\'architecture (simulée)',
 'Architecture, landscape, BIM lead for the design team': 'Architecture, paysage, responsable BIM de l\'équipe de conception',
 'Structural engineering firm (simulated)': 'Firme de génie de structure (simulée)',
 'Structure, pool basins and tanks': 'Structure, bassins et réservoirs',
 'Mechanical and electrical engineering firm (simulated)': 'Firme de génie mécanique et électrique (simulée)',
 'Mechanical, pool water treatment, plumbing, fire protection, electrical, controls, energy': 'Mécanique, traitement de l\'eau des bassins, plomberie, protection incendie, électricité, contrôles, énergie',
 'Revit add-in': 'Module d\'extension Revit',
 'Civil engineering firm (simulated)': 'Firme de génie civil (simulée)',
 'Site works, water and sewer connections, stormwater retention': 'Aménagements extérieurs, branchements d\'aqueduc et d\'égout, rétention pluviale',
 'Construction economist (simulated)': 'Économiste de la construction (simulé)',
 'Cost estimates at each milestone, change pricing': 'Estimations à chaque jalon, prix des changements',
 'Laptop GPU': 'Carte graphique d\'ordinateur portable',
 'Quantity take-off from the models (no authoring)': 'Relevé des quantités à partir des maquettes (ne modélise pas)',
 'Commissioning agent (simulated)': 'Agent de mise en service (simulé)',
 'Commissioning of mechanical, pool and electrical systems': 'Mise en service des systèmes mécaniques, de piscine et électriques',
 'Reads the models; records tests in the CDE': 'Lit les maquettes; consigne les essais dans l\'EDC',
 'City of Montréal, buildings service (simulated)': 'Ville de Montréal, service des immeubles (simulé)',
 'Owner BIM representative, asset data, security': 'Représentant BIM du donneur d\'ouvrage, données d\'actifs, sécurité',
 'Reviews and checks the models; does not author': 'Révise et vérifie les maquettes; ne modélise pas',
 "City's Microsoft 365 project site (SharePoint and Teams), structured by ISO 19650 states (simulated)": 'Site Microsoft 365 du projet de la Ville (SharePoint et Teams), avec les quatre états ISO 19650 (travail en cours, partagé, publié, archivé) comme dossiers et statuts; site simulé pour l’étude de cas',
 'Quebec construction holiday': 'Vacances de la construction', 'Christmas and New Year shutdown': 'Fermeture des Fêtes',
 'Quebec construction holiday (expected dates)': 'Vacances de la construction (dates prévues)',
 'One per discipline; site and civil in their own model': 'Une maquette par discipline; le site et le génie civil dans leur propre maquette',
 'NAD83 / MTM zone 8 (EPSG:32188), tied to the City geodetic control; height datum as the City surveyor confirms': 'NAD83 / MTM fuseau 8 (EPSG:32188), rattaché au réseau géodésique de la Ville; système altimétrique confirmé par l\'arpenteur de la Ville',
 'Room finishes, doors, partitions moved on site': 'Finis des locaux, portes, cloisons déplacées au chantier',
 'Pool basin and slab openings as built, embedded items': 'Bassins et ouvertures de dalles tels que construits, éléments noyés',
 'Equipment tags, serial numbers, valve locations, pool water treatment as installed': 'Étiquettes des équipements, numéros de série, emplacement des vannes, traitement de l\'eau tel qu\'installé',
 'Concealed pipes, cleanouts, shut-off valves': 'Conduites cachées, regards de nettoyage, robinets d\'arrêt',
 'Sprinkler heads, valves, alarm devices': 'Têtes de gicleurs, vannes, appareils d\'alarme',
 'Panel schedules, circuits, concealed conduits': 'Tableaux, circuits, conduits cachés',
 'Water and sewer connections, CSEM conduits, retention tank, surveyed to DTNI-12A': 'Branchements d\'aqueduc et d\'égout, conduits de la CSEM, bassin de rétention, relevés selon le DTNI-12A',
 "City of Montréal professional services agreement for the design team; the City's general administrative clauses for construction (CCAG, April 2026 edition) for the contractor, with this plan's BIM clauses added in the special clauses (CCAS)": 'Convention de services professionnels de la Ville pour l\'équipe de conception; Cahier des clauses administratives générales de la Ville (CCAG, édition d\'avril 2026) pour l\'entrepreneur, avec les clauses BIM de ce plan au cahier des clauses administratives spéciales (CCAS)',
 'Total station and GNSS on City geodetic control; ground-penetrating radar for utilities': 'Station totale et GNSS sur le réseau géodésique de la Ville; géoradar pour les réseaux',
 'Closed traverse on City control points; utility locations checked by test pits at crossings': 'Cheminement fermé sur les repères de la Ville; réseaux vérifiés par sondages aux croisements',
 'Missing control points re-established before modelling relies on them': 'Repères manquants rétablis avant que la modélisation s\'y fie',
 'Revit site model linked to Civil 3D surfaces': 'Maquette de site Revit liée aux surfaces Civil 3D',
 'Site model checked against the survey within 25 mm': 'Maquette de site vérifiée par rapport au relevé à 25 mm près',
 'Room data sheets in the CDE, written in integrated design workshops with the borough and the operators': 'Fiches de locaux dans l\'EDC, rédigées en ateliers de conception intégrée avec l\'arrondissement et les exploitants',
 'Model room areas within 3 % of the program; every room data sheet complete': 'Superficies de la maquette à 3 % près du programme; chaque fiche de local complète',
 'If the program is late, design proceeds on assumptions recorded in the decision log': 'Si le programme est en retard, la conception avance sur des hypothèses consignées au registre des décisions',
 'Revit (native files are the contract models)': 'Revit (les fichiers natifs sont les maquettes contractuelles)',
 'Each firm runs the element requirements check before every upload': 'Chaque firme vérifie les exigences par élément avant chaque dépôt',
 'Revit sheets': 'Feuilles Revit',
 'Model-to-sheet check before each issue': 'Vérification maquette-plans avant chaque émission',
 'Owner viewer accounts on the CDE; comments as BCF': 'Comptes de visualisation du donneur d\'ouvrage dans l\'EDC; commentaires en BCF',
 'Every comment has an owner and a due date; closed comments are confirmed in the next model': 'Chaque commentaire a un responsable et une échéance; les commentaires fermés sont confirmés dans la maquette suivante',
 'VR sessions in the City integrated design room': 'Séances de RV dans la salle de conception intégrée de la Ville',
 'Operators and maintenance staff sign the session record': 'Les exploitants et le personnel d\'entretien signent le compte rendu de séance',
 'Line-work 3D views from the model': 'Vues 3D au trait tirées de la maquette',
 'Energy model at each milestone; embodied carbon of structure and envelope': 'Modèle énergétique à chaque jalon; carbone intrinsèque de la structure et de l\'enveloppe',
 'Model inputs match the design; results reviewed by a second analyst': 'Les intrants correspondent à la conception; résultats revus par un deuxième analyste',
 'Code analysis plans and accessibility checks from the model': 'Plans d\'analyse du code et vérification de l\'accessibilité à partir de la maquette',
 'Every rule result reviewed by the code consultant': 'Chaque résultat revu par le consultant en code',
 'Quantities by UNIFORMAT II from the models': 'Quantités par UNIFORMAT II à partir des maquettes',
 'Quantities reconciled with the estimate within 3 %; P50 and P90 ranges at every milestone': 'Quantités rapprochées de l\'estimation à 3 % près; fourchettes P50 et P90 à chaque jalon',
 'Clash tests every two-week sharing cycle': 'Détection d\'interférences à chaque cycle de partage de deux semaines',
 'No open critical clash at the milestone; clash report reviewed by the BIM coordinator': 'Aucune interférence critique ouverte au jalon; rapport revu par le coordonnateur BIM',
 'If a discipline misses a cycle, its clashes are carried to the next cycle and reported to the owner': 'Si une discipline manque un cycle, ses interférences passent au cycle suivant et sont signalées au donneur d\'ouvrage',
 'Interface register with the CSEM, the water service, the borough and Hydro-Québec, checked in the model each cycle': 'Registre des interfaces avec la CSEM, le service de l\'eau, l\'arrondissement et Hydro-Québec, vérifié dans la maquette à chaque cycle',
 'Each interface has an owner, a date and the model element it touches': 'Chaque interface a un responsable, une date et l\'élément de maquette visé',
 'Test records linked to systems in the CDE': 'Résultats d\'essais liés aux systèmes dans l\'EDC',
 'Fixed pass criteria; changes reported': 'Critères de réussite fixes; changements signalés',
 'Change orders reference model versions and elements': 'Les ordres de changement renvoient aux versions et aux éléments de la maquette',
 'Each change linked to elements and cost': 'Chaque changement lié à des éléments et à un coût',
 'Record model from contractor changes; hidden services checked before close-in': 'Maquette tel que construit à partir des changements de l\'entrepreneur; services cachés vérifiés avant fermeture',
 'Owner spot check against the as-built package': 'Vérification ponctuelle du donneur d\'ouvrage sur le dossier tel que construit',
 "City asset data template, imported into the City's maintenance system": 'Gabarit de données d\'actifs de la Ville, importé dans la GMAO',
 'Data checked against the asset information requirements before acceptance; test import at 50 % of construction': 'Données vérifiées par rapport aux exigences d\'information sur les actifs avant la réception; import d\'essai à 50 % des travaux',
 'Room list and areas at handover, to the City room data standard': 'Liste des locaux et superficies à la remise, selon la norme de la Ville',
 'Maintenance tasks per equipment type; maintenance access checked in the model': 'Tâches d\'entretien par type d\'équipement; accès d\'entretien vérifiés dans la maquette',
 'Operators review access in the model before final design 90 %': 'Les exploitants revoient les accès dans la maquette avant le définitif 90 %',
 'Meters located and tagged in the model': 'Compteurs placés et identifiés dans la maquette',
 'Life-safety elements tagged for the fire department': 'Éléments de sécurité incendie identifiés pour le Service de sécurité incendie',
 'Shared Levels and Grids': 'Niveaux et quadrillages partagés', 'Links': 'Liens',
}

def tr(x):
    if isinstance(x, dict): return {k: tr(v) for k, v in x.items()}
    if isinstance(x, list): return [tr(v) for v in x]
    if isinstance(x, str) and x in FR: return FR[x]
    return x

def main():
    old = open(F, encoding='utf-8').read()
    text = json.dumps(tr(json.loads(old)), ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if text != old: sys.exit('montreal-aquatic-centre.openbep.json has English values: run montreal/tools/plan_fr.py')
        print('aquatic centre plan is in French'); return
    open(F, 'w', encoding='utf-8').write(text); print('wrote', os.path.relpath(F, ROOT))

if __name__ == '__main__': main()
