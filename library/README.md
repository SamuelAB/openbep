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

[`compositions.csv`](compositions.csv) lists standard system family types, one row per layer: type name, French name, kind, wall function, layer function (Revit's Structure, Substrate, Insulation, Finish 1, Finish 2, Membrane), OB_ material, thickness in mm, Assembly Code and description. **Build family library** builds them in the open project or template: each type is duplicated from one of Revit's own basic types and given its layers, function, Assembly Code and Description; missing OB_ materials are created with their class. A type that already exists is updated.

- **Names:** `OB_<Kind>_<Function or use>_<Build-up>_<total mm>` (`OB_Wall_EXT_Brick-SteelStud_321`): a proposal, to confirm with the naming rules.
- **Placeholders, not engineered assemblies.** The layers are common Canadian build-ups so a model has real materials and thicknesses from LOD 200. The designer replaces them with the project's own assemblies.
- **Stud cavities** are one layer of insulation with the Structure function; the studs themselves are counted from the wall area, not modelled. Air spaces are left out (no material class for air).
- **Membranes** are 0 mm, as Revit requires.

| Type | French name | Layers (outside to inside, or top to bottom) |
|---|---|---|
| OB_Wall_EXT_Brick-SteelStud_321 | Mur extérieur brique sur colombages d’acier | OB_Masonry_Brick_Red-Matte 90, OB_Insulation_XPS_Board 50, OB_Membrane_AirVapour_SelfAdhered 0, OB_Gypsum_Board_Sheathing 13, OB_Insulation_MineralWool_Batt 152, OB_Gypsum_Board_TypeX 16 |
| OB_Wall_EXT_Concrete-XPS_341 | Mur extérieur béton isolé par l’intérieur | OB_Concrete_CastInPlace_35MPa 250, OB_Insulation_XPS_Board 75, OB_Gypsum_Board_TypeX 16 |
| OB_Wall_EXT_Wood-Frame_183 | Mur extérieur ossature de bois | OB_Wood_Siding_Cedar 19, OB_Membrane_Weather_Barrier 0, OB_Wood_OSB_Sheathing 11, OB_Insulation_MineralWool_Batt 140, OB_Membrane_Vapour_Polyethylene 0, OB_Gypsum_Board_Regular 13 |
| OB_Wall_INT_Gypsum-SteelStud_124 | Cloison gypse sur colombages d’acier | OB_Gypsum_Board_TypeX 16, OB_Insulation_MineralWool_Batt 92, OB_Gypsum_Board_TypeX 16 |
| OB_Wall_INT_ConcreteBlock_190 | Cloison en blocs de béton | OB_Masonry_ConcreteBlock_Normal 190 |
| OB_Floor_Slab_Concrete_200 | Dalle de béton | OB_Concrete_CastInPlace_35MPa 200 |
| OB_Floor_SlabOnGrade_Concrete-XPS_325 | Dalle sur sol isolée | OB_Concrete_CastInPlace_35MPa 125, OB_Membrane_Vapour_Polyethylene 0, OB_Insulation_XPS_Board 50, OB_Earth_Gravel_Granular-A 150 |
| OB_Floor_Oak-on-Slab_219 | Plancher de chêne sur dalle de béton | OB_Wood_Oak_Flooring 19, OB_Concrete_CastInPlace_35MPa 200 |
| OB_Floor_CLT_175 | Plancher en bois lamellé-croisé | OB_Wood_CLT 175 |
| OB_Roof_Flat_SBS-Polyiso-SteelDeck_201 | Toit plat membrane SBS sur isolant et pontage d’acier | OB_Membrane_Roofing_SBS 0, OB_Insulation_Polyiso_Board 150, OB_Membrane_AirVapour_SelfAdhered 0, OB_Gypsum_Board_Sheathing 13, OB_Metal_Steel_Deck 38 |
| OB_Roof_Flat_Inverted-Concrete_300 | Toit plat inversé sur dalle de béton | OB_Insulation_XPS_Board 100, OB_Membrane_Roofing_SBS 0, OB_Concrete_CastInPlace_35MPa 200 |
| OB_Ceiling_Gypsum_16 | Plafond de gypse | OB_Gypsum_Board_Regular 16 |
| OB_Ceiling_AcousticTile_16 | Plafond de tuiles acoustiques | OB_Finish_AcousticTile_Mineral 16 |
| OB_Ceiling_OakSlat_19 | Plafond de lattes de chêne | OB_Wood_Oak_CeilingSlat 19 |

## Build it

1. Install the add-in ([`revit-addin/`](../revit-addin/)) and restart Revit.
2. Click **OpenBEP › Build family library** (no project needs to be open) and pick `library/families.csv` in your copy of this repository.
3. The .rfa files and `OpenBEP-library-report.csv` are written to `library/rfa/Revit<version>/`. The report says, per family, what was built and anything that did not work.

## Rules

- **Names:** `OpenBEP_<Category>_<Name>`, one English identifier; the French name is kept in the list. Type names are sizes.
- **Add a family:** add rows to `families.csv` (one per type) and run `python3 library/check_library.py`; CI runs the same check.
- **Check:** `check_library.py` also checks `compositions.csv` (names, layer functions, OB_ materials and their 12 classes, membranes at 0 mm, the total in the name).
- **Not committed:** the built .rfa files (`library/rfa/`) until a family has been reviewed in Revit.
