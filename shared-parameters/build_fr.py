#!/usr/bin/env python3
"""Builds the French OpenBEP shared parameter list.

Each French parameter is a real Revit shared parameter: its own name, its own GUID, and the same data
type as the English parameter it maps to. Names follow the scheme in GOVERNANCE.md ("French names"):
OB_ then the key words of the French label, each capitalised, no accents, little words dropped, units in
the Revit data type (only whole-minute ratings keep _min). When the French name would be the same as the
English one (OB_AirHandler_Construction), there is no French copy: the French list uses the English parameter.

The French lock (OpenBEP_Parameters_Lock_FR.csv) works like the English one: once a French name is in
it, its name, GUID and data type never change and it is never deleted. This script only adds names for
English parameters that have none yet; it never renames one already locked.

  python3 shared-parameters/build_fr.py           writes the French .txt, adds new names to the lock and writes
                                                  the BEP Builder's French names (block /*SPFR*/ in app/bep-builder.html)
  python3 shared-parameters/build_fr.py --check   CI: fails if the .txt or the lock is out of date
"""
import csv, json, pathlib, re, sys, unicodedata

SP = pathlib.Path(__file__).resolve().parent
ROOT = SP.parent
sys.path.insert(0, str(SP))
import freeze  # noqa: E402

LOCK_FR = SP / 'OpenBEP_Parameters_Lock_FR.csv'
TXT_FR = SP / 'OpenBEP_ParametresPartages_FR_v0.1.txt'
COLS = ['Nom', 'GUID', 'Type de donnees', 'Depuis la version de liste', 'Statut', 'Remplace par', 'Equivalent anglais']
VERSION = '0.1'
GROUPS_FR = ['01 Identite et actif', '02 Architecture', '03 Structure', '04 Mecanique', '05 Plomberie et protection incendie',
             '06 Electricite et communications', '07 Site et genie civil', '08 Rail, ponts et tunnels', '09 Systemes specialises',
             '10 Transport et postes electriques']
STOP = set("de du des la le les l d au aux a et en un une ou dans".split())

# Names chosen by hand where the rule gives a name that is unclear or already taken.
OVERRIDES = {
    'OB_Wall_FramingSpacing': 'OB_Mur_OssatureEspacement', 'OB_Floor_FramingSpacing': 'OB_Plancher_OssatureEspacement', 'OB_Roof_FramingSpacing': 'OB_Toit_OssatureEspacement',
    'OB_Door_GlazingArea': 'OB_Porte_VitrageSurface', 'OB_Wall_GypsumType': 'OB_Mur_PlaquePlatreType', 'OB_Ceiling_GypsumType': 'OB_Plafond_PlaquePlatreType', 'OB_Floor_GypsumType': 'OB_Plancher_PlaquePlatreType',
    'OB_Conductor_ClearanceGroundMin': 'OB_Conducteur_DegagementSolMin', 'OB_SurgeArrester_VoltageOperatingContinuousMax': 'OB_Parafoudre_TensionRegimePermanentMax',
    'OB_TerminalUnit_AirflowRange': 'OB_UniteTerminale_PlageDebitAir',
    'OB_Assembly_STC': 'OB_Assemblage_ITS', 'OB_Assembly_ASTC': 'OB_Assemblage_ITSA', 'OB_Assembly_AcousticRating': 'OB_Assemblage_IndiceAcoustique',
    'OB_Damper_Actuation': 'OB_Registre_ModeManoeuvre', 'OB_Valve_Operation': 'OB_Robinet_ModeManoeuvre',
    'OB_AirHandler_CapacityCoolingTotal': 'OB_CentraleTraitementAir_PuissanceFrigorifiqueTotale',
    'OB_Chiller_PowerInput': 'OB_Refroidisseur_PuissanceAbsorbee', 'OB_Equipment_InputRating': 'OB_Equipement_PuissanceEntree',
    'OB_Window_OperationPartitioning': 'OB_Fenetre_ModeOuvertureDivision',
    'OB_Transformer_PowerApparentRated': 'OB_Transformateur_PuissanceApparenteAssignee',
    'OB_Sprinkler_TemperatureRating': 'OB_Gicleur_TemperatureDeclenchement', 'OB_AirTerminal_Throw': 'OB_BoucheAir_PorteeJet',
    'OB_Assembly_FireRatingFromAbove_min': 'OB_Assemblage_DegreResistanceFeuDessus_min', 'OB_Assembly_FireRatingFromBelow_min': 'OB_Assemblage_DegreResistanceFeuDessous_min',
    'OB_Assembly_FireRatingFromInside_min': 'OB_Assemblage_DegreResistanceFeuInterieur_min', 'OB_Assembly_FireRatingFromOutside_min': 'OB_Assemblage_DegreResistanceFeuExterieur_min',
    'OB_Wall_ExtendsToStructure': 'OB_Mur_JusquaStructure', 'OB_Element_StampedBy': 'OB_Element_ScellePar',
    'OB_Sprinkler_Response': 'OB_Gicleur_Reponse', 'OB_Utility_ServiceType': 'OB_Conduite_TypeReseau', 'OB_Sign_Message': 'OB_Panneau_Message',
    'OB_Chamber_DropStructure': 'OB_Chambre_Chute', 'OB_RoadBarrier_EndTerminal': 'OB_GlissiereSecurite_DispositifExtremite',
    'OB_Element_SupplyInstallResponsibility': 'OB_Element_FourniInstallePar', 'OB_Pump_DriveConnectionType': 'OB_Pompe_TypeRaccordementEntrainement',
    'OB_Floor_IIC': 'OB_Plancher_IIC', 'OB_AirHandler_Construction': 'OB_AirHandler_Construction', 'OB_Impedance': 'OB_Impedance',
    'OB_Sign_TactileBraille': 'OB_Sign_TactileBraille', 'OB_Transformer_Type': 'OB_Transformer_Type',
    'OB_Room_Use': 'OB_Local_Usage', 'OB_Room_Sleeping': 'OB_Local_Sommeil', 'OB_Room_Suite': 'OB_Local_Suite', 'OB_Room_WidthClear': 'OB_Local_LargeurLibre',
    'OB_Door_WidthClear': 'OB_Porte_LargeurLibre', 'OB_Window_Egress': 'OB_Fenetre_Evacuation', 'OB_Window_OpeningClearArea': 'OB_Fenetre_OuvertureLibreSurface',
    'OB_Window_OpeningClearDimensionMin': 'OB_Fenetre_OuvertureLibreCoteMin', 'OB_SmokeAlarm_Interconnected': 'OB_AvertisseurFumee_Interconnecte',
    'OB_Guard_InfillOpeningMax': 'OB_GardeCorps_RemplissageOuvertureMax', 'OB_Code_Applicable': 'OB_Code_Applicable',
    'OB_Site_ProvinceTerritory': 'OB_Site_ProvinceTerritoire', 'OB_Site_Municipality': 'OB_Site_Municipalite',
    'OB_Zoning_Zone': 'OB_Zonage_Zone', 'OB_Zoning_Bylaw': 'OB_Zonage_Reglement', 'OB_Zoning_HeightMax': 'OB_Zonage_HauteurMax',
    'OB_Zoning_StoreysMax': 'OB_Zonage_EtagesMax', 'OB_Zoning_SetbackFront': 'OB_Zonage_MargeAvant', 'OB_Zoning_SetbackSide': 'OB_Zonage_MargeLaterale',
    'OB_Zoning_SetbackRear': 'OB_Zonage_MargeArriere', 'OB_Zoning_LotCoverageMax': 'OB_Zonage_TauxImplantationMax',
    'OB_Building_DwellingUnits': 'OB_Batiment_NombreLogements', 'OB_Building_StoreysAboveGrade': 'OB_Batiment_EtagesHorsSol', 'OB_Building_Area': 'OB_Batiment_Aire',
    'OB_Zoning_Uses': 'OB_Zonage_Usages', 'OB_Zoning_DwellingUnitsMin': 'OB_Zonage_LogementsMin', 'OB_Zoning_DwellingUnitsMax': 'OB_Zonage_LogementsMax', 'OB_Zoning_StoreysMin': 'OB_Zonage_EtagesMin',
    'OB_Zoning_LotCoverageMin': 'OB_Zonage_TauxImplantationMin', 'OB_Building_Height': 'OB_Batiment_Hauteur', 'OB_Site_FireStationDriveTime': 'OB_Site_TempsRouteCaserne', 'OB_Wall_SeparatesSuites': 'OB_Mur_SepareSuites', 'OB_Floor_SeparatesSuites': 'OB_Plancher_SepareSuites',
}


# Names chosen in the subject-first review (December 2026): every name starts with what it is about, in both
# languages (OB_Porte_IssueSecours, OB_Ascenseur_ProfondeurLibreCabine). Same name as the English one = no French copy.
with open(SP / 'french-names.csv', encoding='utf-8', newline='') as _fh:
    OVERRIDES.update({r['English parameter']: r['French name'] for r in csv.DictReader(_fh)})


def plain(t):
    t = (t or '').replace('œ', 'oe').replace('Œ', 'Oe').replace('æ', 'ae').replace('’', "'")
    return ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c))


def fr_name(en, label):
    if en in OVERRIDES: return OVERRIDES[en]
    words = [w for w in re.split(r'[^A-Za-z0-9]+', plain(re.sub(r'\([^)]*\)', '', label))) if w and w.lower() not in STOP]
    name = 'OB_' + ''.join(w if w.isupper() else w[0].upper() + w[1:] for w in words)
    return name + ('_min' if en.endswith('_min') else '')


def english():
    """Active English shared parameters: name -> guid, type, group, French label, English label."""
    lock = {r['Name']: r for r in freeze.read_lock() if r['Status'] == 'active'}
    _, params = freeze.read_txt()
    with open(ROOT / 'names' / 'openbep-parameters.csv', encoding='utf-8-sig', newline='') as fh:
        labels = {r['Revit name']: r for r in csv.DictReader(fh)}
    out = {}
    for n, r in lock.items():
        p = params[n]; lab = labels.get(n, {})
        out[n] = {'guid': r['GUID'], 'type': r['Data type'], 'group': p['group'], 'fr': lab.get('Label (FR)') or n, 'en': lab.get('Label (EN)') or n}
    return out


def read_lock_fr():
    if not LOCK_FR.exists(): return []
    with open(LOCK_FR, encoding='utf-8-sig', newline='') as fh: return list(csv.DictReader(fh))


def write_lock_fr(rows):
    with open(LOCK_FR, 'w', encoding='utf-8', newline='') as fh:
        w = csv.DictWriter(fh, COLS, lineterminator='\n'); w.writeheader()
        for r in sorted(rows, key=lambda r: r['Nom']): w.writerow(r)


def plan():
    """The French lock as it should be, the .txt text, and errors."""
    en = english(); lock = read_lock_fr(); errors = []
    by_en = {r['Equivalent anglais']: r for r in lock}
    en_names = set(r['Name'] for r in freeze.read_lock())
    rows = list(lock)
    # A French name chosen by hand that differs from the active locked one: a French rename. Like an English one, the
    # old name is retired (never reused) and points to the new one, which gets its own GUID.
    for r in list(rows):
        n = r['Equivalent anglais']; f = OVERRIDES.get(n)
        if r['Statut'] != 'active' or not f or f == r['Nom'] or n not in en: continue
        r['Statut'] = 'retired'; r['Remplace par'] = f
        if f != n and f not in {x['Nom'] for x in rows}:
            rows.append({'Nom': f, 'GUID': freeze.guid_for(f), 'Type de donnees': r['Type de donnees'], 'Depuis la version de liste': VERSION,
                         'Statut': 'active', 'Remplace par': '', 'Equivalent anglais': n})
        by_en[n] = rows[-1]
    for n, e in sorted(en.items()):
        if n in by_en: continue
        f = fr_name(n, e['fr'])
        if f == n: continue  # same name in both languages: the French list uses the English parameter
        rows.append({'Nom': f, 'GUID': freeze.guid_for(f), 'Type de donnees': e['type'], 'Depuis la version de liste': VERSION,
                     'Statut': 'active', 'Remplace par': '', 'Equivalent anglais': n})
    # An English parameter that was retired takes its French name with it: retired too, pointing to the French
    # names of the parameters that replace it. Never deleted, like the English one.
    en_lock = {r['Name']: r for r in freeze.read_lock()}
    fr_of = {r['Equivalent anglais']: r['Nom'] for r in rows}
    for r in rows:
        e = en_lock.get(r['Equivalent anglais'])
        if r['Statut'] == 'active' and e and e['Status'] == 'retired':
            r['Statut'] = 'retired'
            r['Remplace par'] = '; '.join(fr_of.get(x.strip(), x.strip()) for x in e['Replaced by'].split(';') if x.strip())
    seen_n, seen_g = {}, {r['GUID']: r['Name'] for r in freeze.read_lock()}
    for r in rows:
        f = r['Nom']
        if not re.fullmatch(r'OB_[A-Za-z0-9_]+', f): errors.append(f'{f}: a French name is OB_ then plain letters, digits or _ (no accents)')
        if f in seen_n: errors.append(f'{f} is the French name of both {seen_n[f]} and {r["Equivalent anglais"]}: give one a name in OVERRIDES')
        if f in en_names: errors.append(f'{f} is already an English parameter name')
        if r['GUID'] in seen_g: errors.append(f'{f} has the GUID of {seen_g[r["GUID"]]}')
        seen_n[f] = r['Equivalent anglais']; seen_g[r['GUID']] = f
        e = en.get(r['Equivalent anglais'])
        if r['Statut'] == 'active':
            if not e: errors.append(f'{f} maps to {r["Equivalent anglais"]}, which is not an active English parameter: retire it')
            elif e['type'] != r['Type de donnees']: errors.append(f'{f} is {r["Type de donnees"]} but {r["Equivalent anglais"]} is {e["type"]}')
    L = ['# This is a Revit shared parameter file.', '# Do not edit manually.', '*META\tVERSION\tMINVERSION', 'META\t2\t1', '*GROUP\tID\tNAME']
    L += [f'GROUP\t{i + 1}\tOpenBEP FR {g}' for i, g in enumerate(GROUPS_FR)]
    L.append('*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE\tDESCRIPTION\tUSERMODIFIABLE')
    act = [r for r in rows if r['Statut'] == 'active' and r['Equivalent anglais'] in en]
    for r in sorted(act, key=lambda r: (en[r['Equivalent anglais']]['group'], r['Nom'])):
        e = en[r['Equivalent anglais']]
        desc = freeze.ascii_(f"{e['fr']}. Equivalent anglais : {r['Equivalent anglais']}.")[:250]
        L.append(f"PARAM\t{r['GUID']}\t{r['Nom']}\t{r['Type de donnees']}\t\t{e['group']}\t1\t{desc}\t1")
    # Same name in both languages: the English parameter itself, so the French file is complete on its own.
    mapped = {r['Equivalent anglais'] for r in act}
    for n, e in sorted(en.items(), key=lambda x: (x[1]['group'], x[0])):
        if n in mapped: continue
        desc = freeze.ascii_(f"{e['fr']}. Meme nom en anglais et en francais.")[:250]
        L.append(f"PARAM\t{e['guid']}\t{n}\t{e['type']}\t\t{e['group']}\t1\t{desc}\t1")
    return rows, '\r\n'.join(L) + '\r\n', errors


APP = ROOT / 'app' / 'bep-builder.html'


def app_block(rows):
    """The BEP Builder's French names: {parameter id: [French name, French GUID]} between /*SPFR*/ and /*/SPFR*/."""
    app = APP.read_text(encoding='utf-8')
    i = app.index('const SP={'); sp = json.loads(app[i + 9:app.index('\n', i)].rstrip(';'))
    fr = {r['Equivalent anglais']: r for r in rows if r['Statut'] == 'active'}
    d = {pid: [fr[m[0]]['Nom'], fr[m[0]]['GUID']] for pid, m in sorted(sp['p'].items()) if m[0] in fr}
    g = ['OpenBEP FR ' + x for x in GROUPS_FR]
    block = json.dumps({'p': d, 'g': g}, separators=(',', ':'), ensure_ascii=False)
    a, b = '/*SPFR*/', '/*/SPFR*/'
    j, k = app.index(a) + len(a), app.index(b)
    return app, app[:j] + block + app[k:]


def check_locked(rows):
    """Locked French rows never change: compare with what is committed."""
    errors = []; now = {r['Nom']: r for r in rows}
    for r in read_lock_fr():
        n = now.get(r['Nom'])
        if not n: errors.append(f'{r["Nom"]} is locked but gone')
        elif (n['GUID'], n['Type de donnees']) != (r['GUID'], r['Type de donnees']): errors.append(f'{r["Nom"]}: locked GUID or data type changed')
    return errors


if __name__ == '__main__':
    rows, txt, errors = plan(); errors += check_locked(rows)
    if errors: print('FRENCH PARAMETER LIST FAILED'); [print('  ' + e) for e in errors]; sys.exit(1)
    if sys.argv[1:] == ['--check']:
        app, new = app_block(rows)
        if len(rows) != len(read_lock_fr()) or not TXT_FR.exists() or TXT_FR.read_bytes() != txt.encode('utf-8') or app != new: sys.exit('French parameter list out of date: run python3 shared-parameters/build_fr.py')
        print(f'French parameter list OK: {len(rows)} French parameters, each mapped to an English one with the same data type'); sys.exit()
    write_lock_fr(rows); TXT_FR.write_bytes(txt.encode('utf-8'))
    app, new = app_block(rows)
    if app != new: APP.write_text(new, encoding='utf-8')
    print(f'{TXT_FR.name}: {sum(r["Statut"] == "active" for r in rows)} French parameters; {LOCK_FR.name}: {len(rows)} rows')
