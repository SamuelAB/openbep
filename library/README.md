# OpenBEP family library (v0.2)

Generic Revit families that already carry the OpenBEP shared parameters for their element type, so a model built with them passes the parameter part of the plan from the start. The first step toward a national, Revit-first object library.

The library is a list, not a folder of .rfa files: [`families.csv`](families.csv) names each family, its template, its types and sizes. The Revit add-in's **OpenBEP › Build family library** button turns the list into .rfa files on your own machine, from the metric templates installed with your Revit version.

## What each family has

- **Template:** every family starts from `Metric Generic Model face based.rft`, and its category is then changed to the real one (light fixture, chair, chiller). Doors and windows keep `Metric Door.rft` and `Metric Window.rft`, Revit's wall-hosted templates that cut their opening in the wall.
- **Hosting:** Families are face-based (Sam's rule) so they can be hosted on a level, reference plane or any face; doors and windows are wall-hosted.
- **Geometry:** LOD 200 envelopes only. A box for equipment, fixtures and furniture (Width, Depth and Height parameters drive it), a leaf for doors and a glazing panel for windows (the template's Width and Height drive them). No product detail.
- **Types:** placeholder sizes in millimetres, listed in `families.csv`. They are typical sizes, not products.
- **Identity:** Assembly Code (UniFormat II, unverified), Description and Type Comments saying it is a generic family.
- **Parameters:** every OpenBEP shared parameter the [manifest](../shared-parameters/) lists for the element type, with its fixed GUID, instance or type as the manifest says, in the Data group.

| Family | French name | Element type | Revit category | Types |
|---|---|---|---|---|
| OpenBEP_Door_Single-Flush | Porte simple à âme pleine | Doors | OST_Doors | 4 |
| OpenBEP_Window_Fixed | Fenêtre fixe | Windows and skylights | OST_Windows | 4 |
| OpenBEP_PlumbingFixture_Generic | Appareil de plomberie générique | Plumbing fixtures | OST_PlumbingFixtures | 3 |
| OpenBEP_LightFixture_Generic | Appareil d'éclairage générique | Light fixtures | OST_LightingFixtures | 3 |
| OpenBEP_Furniture_Generic | Mobilier générique | Furniture and casework | OST_Furniture | 3 |
| OpenBEP_Casework_Generic | Ébénisterie générique | Furniture and casework | OST_Casework | 2 |
| OpenBEP_AHU_Generic | Unité de traitement d'air générique | Mechanical equipment - air handling unit | OST_MechanicalEquipment | 2 |
| OpenBEP_Pump_Generic | Pompe générique | Pumps | OST_MechanicalEquipment | 2 |
| OpenBEP_Fan_Generic | Ventilateur générique | Fans | OST_MechanicalEquipment | 1 |
| OpenBEP_Panelboard_Generic | Panneau de distribution générique | Switchboards and panelboards | OST_ElectricalEquipment | 2 |
| OpenBEP_SpecialtyEquipment_Generic | Équipement spécialisé générique | Specialty and owner equipment | OST_SpecialityEquipment | 1 |
| OpenBEP_AirTerminal_Square-Diffuser | Diffuseur carré générique | Air terminals (diffusers, grilles, registers) | OST_DuctTerminal | 2 |
| OpenBEP_Elevator_Passenger | Ascenseur pour passagers générique | Elevators, escalators and moving walks | OST_SpecialityEquipment | 2 |
| OpenBEP_Damper_Fire | Registre coupe-feu générique | Dampers (fire, smoke, control, balancing) | OST_DuctAccessory | 2 |
| OpenBEP_Valve_Isolating | Robinet d’isolement générique | Valves and pipe accessories | OST_PipeAccessory | 2 |
| OpenBEP_Boiler_Water | Chaudière à eau chaude générique | Boilers | OST_MechanicalEquipment | 2 |
| OpenBEP_Chiller_Water-Cooled | Refroidisseur à condensation par eau générique | Chillers | OST_MechanicalEquipment | 2 |
| OpenBEP_CoolingTower_Induced-Draft | Tour de refroidissement à tirage induit générique | Cooling towers and fluid coolers | OST_MechanicalEquipment | 1 |
| OpenBEP_VAVBox_Generic | Boîte à débit variable générique | VAV and terminal units | OST_MechanicalEquipment | 2 |
| OpenBEP_HeatExchanger_Plate | Échangeur de chaleur à plaques générique | Heat exchangers | OST_MechanicalEquipment | 1 |
| OpenBEP_WaterHeater_Storage | Chauffe-eau à accumulation générique | Domestic water heaters | OST_MechanicalEquipment | 1 |
| OpenBEP_Sprinkler_Pendent | Gicleur suspendu générique | Sprinklers | OST_Sprinklers | 1 |
| OpenBEP_FireAlarmDevice_Smoke-Detector | Détecteur de fumée générique | Fire alarm devices | OST_FireAlarmDevices | 1 |
| OpenBEP_Transformer_Dry-Type | Transformateur sec générique | Transformers | OST_ElectricalEquipment | 2 |
| OpenBEP_Generator_Diesel | Groupe électrogène diesel générique | Generators and emergency power | OST_ElectricalEquipment | 1 |
| OpenBEP_WiringDevice_Duplex-Receptacle | Prise double générique | Receptacles, switches and wiring devices | OST_ElectricalFixtures | 1 |
| OpenBEP_DataDevice_Data-Outlet | Prise de données générique | Communication, data and security devices | OST_DataDevices | 1 |
| OpenBEP_Signage_Wall-Sign | Panneau mural générique | Signage (building and road) | OST_SpecialityEquipment | 1 |

## Compositions: wall, floor, roof and ceiling types

[`compositions.csv`](compositions.csv) lists standard system family types, one row per layer: type name, French name, kind, Revit wall function, region (CA, US or Any), climate, layer function (Revit's Structure, Substrate, Insulation, Finish 1, Finish 2, Membrane), OB_ material, thickness in mm, Assembly Code and description. **Build family library** builds them in the open project or template: each type is duplicated from one of Revit's own basic types and given its layers, function, Assembly Code and Description; missing OB_ materials are created with their class. A type that already exists is updated.

- **Names spell the build-up:** `OB_<Kind>_<Use>_<Layers>_<Ratings>_<total mm>`, for example `OB_Wall_INT_GypX16-SteelStud92-GypX16_FRR60_STC45_124`. Layers go in build order (walls outside to inside, floors, roofs and ceilings top to bottom), each as its code and thickness in mm; a membrane is its code alone. Ratings (`FRR<minutes>`, `STC<n>`, `IIC<n>`) only when the type is rated. Sizes are in mm in every country. The codes are in [`assembly-codes.csv`](assembly-codes.csv), and `check_library.py` fails when a name doesn't match its layers.
- **Placeholders, not engineered assemblies.** The layers are common Canadian and US build-ups so a model has real materials and thicknesses from LOD 200. The designer replaces them with the project's own assemblies, and the name follows. Ratings in the examples are examples: the designer takes them from a tested design.
- **Stud and joist cavities** are one layer with the Structure function: insulation when the cavity is filled (`SteelStud152`), the stud material when it is empty (`SteelStudAir92`). The studs themselves are counted from the area, not modelled. Air spaces are left out (no material class for air).
- **Membranes** are 0 mm, as Revit requires.

| Type | French name | Region | Climate | What it is |
|---|---|---|---|---|
| OB_Wall_EXT_Brick90-XPS50-AVB-GypSh13-SteelStud152-GypX16_321 | Mur extérieur brique sur colombages d’acier | CA | Cold | Brick veneer on steel studs, insulated outside the studs. |
| OB_Wall_EXT_Brick90-MinWool100-AVB-CMU190_380 | Mur extérieur brique sur blocs de béton | CA | Cold | Brick veneer on a concrete block backup, insulated in the cavity. |
| OB_Wall_EXT_Siding19-WRB-OSB11-WoodStud140-VB-Gyp13_183 | Mur extérieur ossature de bois | CA | Cold | Wood frame (38x140) with wood siding and a polyethylene vapour barrier on the warm side. |
| OB_Wall_EXT_Siding19-MinWool76-WRB-OSB11-WoodStud140-VB-Gyp13_259 | Mur extérieur ossature de bois isolé par l’extérieur | CA | Very cold | Wood frame with extra insulation outside the sheathing, for the coldest zones. |
| OB_Wall_EXT_Stucco6-EPS100-WRB-GypSh13-SteelStud152-GypX16_287 | Mur extérieur isolant et crépi sur colombages d’acier | Any | Any | Insulation and finish system (EIFS) on steel studs. |
| OB_Wall_EXT_Concrete250-XPS75-GypX16_341 | Mur extérieur béton isolé par l’intérieur | Any | Any | Cast-in-place concrete insulated on the inside. |
| OB_Wall_EXT_InsulPanel76_76 | Mur extérieur en panneau métallique isolé | Any | Any | Insulated metal panel on girts, as on warehouses. |
| OB_Wall_EXT_FC8-WRB-OSB11-WoodStud89-Gyp13_121 | Mur extérieur ossature de bois 2x4, climat chaud | US | Hot-humid | Wood frame (2x4) with fibre cement siding and no interior vapour barrier, as built in hot, humid climates. |
| OB_Wall_EXT_FC8-WRB-OSB11-WoodStud140-VB-Gyp13_172 | Mur extérieur ossature de bois 2x6, climat froid | US | Cold | Wood frame (2x6) with fibre cement siding and a vapour retarder on the warm side. |
| OB_Wall_INT_Gyp13-SteelStudAir92-Gyp13_118 | Cloison gypse sur colombages d’acier | Any | Any | Office partition: one layer of gypsum each side, empty cavity. |
| OB_Wall_INT_GypX16-SteelStud92-GypX16_FRR60_STC45_124 | Cloison coupe-feu gypse type X sur colombages d’acier | Any | Any | Type X gypsum each side, insulated cavity. The rating is an example: the designer takes it from a tested design. |
| OB_Wall_PARTY_GypX16-GypX16-SteelStud92-GypX16-GypX16_FRR120_STC55_156 | Mur mitoyen entre logements | Any | Any | Between dwelling units: two layers of type X each side. The ratings are examples: the designer takes them from a tested design. |
| OB_Wall_SHAFT_GypX25-SteelStudAir64-GypX16-GypX16_FRR120_121 | Mur de gaine | Any | Any | Shaft wall built from one side: liner panel, shaft studs, two layers of type X. |
| OB_Wall_INT_CMU190_190 | Cloison en blocs de béton | Any | Any | Concrete block partition. |
| OB_Wall_FDN_Drain-WP-Concrete250-XPS75_325 | Mur de fondation isolé par l’intérieur | CA | Cold | Basement wall: drainage and waterproofing outside, insulation inside. |
| OB_Floor_STR_Concrete200_200 | Dalle de béton | Any | Any | Suspended concrete slab. |
| OB_Floor_STR_Concrete64-SteelDeck76_140 | Dalle de béton sur tablier métallique | Any | Any | Concrete on composite steel deck. |
| OB_Floor_STR_CLT175_175 | Plancher en bois lamellé-croisé | Any | Any | Cross-laminated timber panel. |
| OB_Floor_STR_Topping38-CLT175_213 | Plancher en bois lamellé-croisé avec chape | Any | Any | CLT panel with a concrete topping for sound and fire. |
| OB_Floor_STR_Ply16-WoodJoist241_257 | Plancher de solives de bois | Any | Any | Wood I-joists with plywood subfloor and insulation between the joists. |
| OB_Floor_SOG_Concrete125-VB-XPS50-Gravel150_325 | Dalle sur sol isolée | CA | Cold | Slab on ground on rigid insulation and a granular base. |
| OB_Floor_SOG_Concrete100-VB-Gravel100_200 | Dalle sur sol non isolée | US | Hot-humid | Slab on ground with no insulation under it, as built in warm climates. |
| OB_Floor_EXP_Concrete200-MinWool100_300 | Dalle exposée à l’air extérieur | CA | Cold | Slab over a parking or an overhang, insulated underneath. |
| OB_Floor_FIN_Oak19_19 | Fini de plancher chêne | Any | Any | Oak flooring, modelled as its own floor on top of the structural floor. |
| OB_Floor_FIN_Tile10_10 | Fini de plancher carreaux de porcelaine | Any | Any | Porcelain tile, modelled as its own floor on top of the structural floor. |
| OB_Roof_LOW_SBS-Polyiso150-AVB-GypSh13-SteelDeck38_201 | Toit plat membrane SBS sur isolant et tablier métallique | CA | Cold | Low-slope roof: SBS membrane on polyiso on a steel deck. |
| OB_Roof_LOW_XPS100-SBS-Concrete200_300 | Toit plat inversé sur dalle de béton | Any | Any | Inverted (protected membrane) roof: insulation above the membrane on a concrete slab. |
| OB_Roof_LOW_TPO-Polyiso100-SteelDeck38_138 | Toit plat membrane TPO sur tablier métallique | US | Hot-humid | Low-slope roof with a light TPO membrane and less insulation, as built in warm climates. |
| OB_Roof_STEEP_Metal1-WRB-Ply16-WoodJoist286-VB-Gyp13_316 | Toit en pente métal sur chevrons de bois | CA | Cold | Sloped roof: metal roofing on plywood, insulated rafters, vapour barrier and gypsum below. |
| OB_Roof_GREEN_Soil150-Drain-XPS100-SBS-Concrete200_450 | Toit végétalisé sur dalle de béton | Any | Any | Green roof: growing medium and drainage over an inverted roof. |
| OB_Ceiling_GRID_ACT16_16 | Plafond de carreaux acoustiques | Any | Any | Acoustic tile in a suspended grid. |
| OB_Ceiling_GRID_Batt50-ACT16_66 | Plafond de carreaux acoustiques avec matelas | Any | Any | Acoustic tile with a batt laid on top, for sound between rooms. |
| OB_Ceiling_GRID_Slat19_19 | Plafond de lattes de chêne | Any | Any | Oak slats on a suspended grid. |
| OB_Ceiling_FRAMED_Gyp16_16 | Plafond de gypse suspendu | Any | Any | Gypsum board on suspended framing. |
| OB_Ceiling_FRAMED_GypMR16_16 | Plafond de gypse résistant à l’humidité | Any | Any | Moisture-resistant gypsum for washrooms and kitchens. |
| OB_Ceiling_DIRECT_Gyp13_13 | Plafond de gypse fixé à la structure | Any | Any | Gypsum board fixed straight to the joists or furring. |

## Build it

1. Install the add-in ([`revit-addin/`](../revit-addin/)) and restart Revit.
2. Click **OpenBEP › Build family library** (no project needs to be open) and pick `library/families.csv` in your copy of this repository.
3. The .rfa files and `OpenBEP-library-report.csv` are written to `library/rfa/Revit<version>/`. The report says, per family, what was built and anything that did not work.

## Rules

- **Names:** `OpenBEP_<Category>_<Name>`, one English identifier; the French name is kept in the list. Type names are sizes.
- **Add a family:** add rows to `families.csv` (one per type) and run `python3 library/check_library.py`; CI runs the same check.
- **Check:** `check_library.py` also checks `compositions.csv` (names, layer functions, OB_ materials and their 12 classes, membranes at 0 mm, the total in the name).
- **Not committed:** the built .rfa files (`library/rfa/`) until a family has been reviewed in Revit.
