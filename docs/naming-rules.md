# OpenBEP naming rules v0.1

How OpenBEP names things in a Revit project: the rules every list follows, model files, levels, views, and the few built-in parameters whose job is fixed. The lists themselves (parameters, materials, lines, text, families) are on [openbep.com/names](https://openbep.com/names/), built from this file, the [graphics and materials standard](graphics-and-materials-standard.md) and the [shared parameter files](../shared-parameters/).

*Règles de nommage : des noms littéraux et courts, du général au particulier, qui se classent seuls par ordre alphabétique. Les noms restent en anglais et sans accents; l'étiquette française accompagne chaque nom.*

## Rules for every name

| Rule | Write | Not | Règle (FR) |
| --- | --- | --- | --- |
| Literal: anyone outside the project understands it | `OB_Masonry_Brick_Red-Matte` | `OB_Mat07` | Littéral : compris par quelqu'un hors du projet |
| As short as it can be and still be understood; abbreviate when the short form is common | `N-CON-RCP-2ND-FLR` | `New - Construction - Reflected Ceiling Plan - Second Floor` | Aussi court que possible tout en restant compris |
| General to specific: major, then medium, then minor | `Glass_Laminated_Clear` | `Clear_Laminated_Glass` | Du général au particulier |
| No spaces around separators | `Line-Xhatch` | `Line - Xhatch` | Pas d'espaces autour des séparateurs |
| Read the list sorted: values that belong together must sort together and in a sensible order | `Light`, `Medium`, `Wide` | `Light`, `Medium`, `Heavy` | Vérifier la liste triée par ordre alphabétique |
| English, no accents, no brand; the French label sits beside the name | `OB_Finish_Paint_Latex` | `OB_Peinture_AcmeLatex` | Anglais, sans accents ni marque |

Underscores separate the parts of OpenBEP names (`OB_Text_2.5`). Hyphens join the words inside one part of a view name (`PLAN-EGRESS`), where Revit's own view lists already use them.

## Model files

`<Project number>_<Place>_<Project>_<Discipline>_R<year>.rvt`

Example: `24017_Laval_EcoleDesPins_ARCH_R24.rvt`. The Revit version (`R24` for Revit 2024) is in the name because a file opened in a newer version can't go back.

When the plan uses ISO 19650 file naming fields instead, the discipline codes below still fill the role field.

| Code | Model | Modèle (FR) |
| --- | --- | --- |
| `ARCH` | Architecture | Architecture |
| `STRUCT` | Structure | Structure |
| `MEP` | Mechanical, electrical and plumbing in one model | Mécanique, électricité et plomberie dans une seule maquette |
| `MECH` | Mechanical (HVAC) | Mécanique (CVCA) |
| `ELECT` | Electrical | Électricité |
| `PLUMB` | Plumbing | Plomberie |
| `FIRE` | Fire protection and sprinklers | Protection incendie et gicleurs |
| `REFRIG` | Refrigeration | Réfrigération |
| `LIGHT` | Lighting | Éclairage |
| `COMM` | Communications, data and audiovisual | Télécommunications, données et audiovisuel |
| `SECUR` | Security and access control | Sécurité et contrôle d'accès |
| `BAS` | Building automation and controls | Automatisation et régulation du bâtiment |
| `INT` | Interiors | Aménagement intérieur |
| `LAND` | Landscape | Architecture de paysage |
| `SITE` | Site and landscaping | Aménagement du site et paysage |
| `CIVIL` | Civil engineering | Génie civil |
| `LOCATION` | Grids, levels and shared coordinates only | Grilles, niveaux et coordonnées partagées seulement |
| `CON` | Contractor's construction model | Modèle de construction de l'entrepreneur |

Any other discipline follows the same logic and is listed in the plan.

## Levels

One set of levels for the whole project, owned by the `LOCATION` model (or the architect's model when there is none). Every other model copy-monitors them and keeps the same names.

Storeys are named the way people say them: `1ST-FLR`, `2ND-FLR`. No elevation in the name: elevations change and the name would lie. The words for drawings (Ground floor, Rez-de-chaussée) go in each plan's Title on Sheet.

| Code | Level | Building Story | Niveau (FR) |
| --- | --- | --- | --- |
| `BSMNT-2` | Second basement | Yes | Deuxième sous-sol |
| `BSMNT-1.5-LANDING` | Stair landing between the basements | No | Palier entre les sous-sols |
| `BSMNT-1` | First basement | Yes | Premier sous-sol |
| `1ST-FLR` | First floor (ground floor) | Yes | Rez-de-chaussée |
| `1.5-STAIR-LANDING` | Stair landing above the first floor | No | Palier au-dessus du rez-de-chaussée |
| `1.5-MEZZ` | Mezzanine above the first floor | Yes, when it is a storey for code or areas | Mezzanine au-dessus du rez-de-chaussée |
| `1.9-US` | Underside of the 2nd floor structure | No | Dessous de la structure du 2e étage |
| `2ND-FLR` | Second floor | Yes | 2e étage |
| `4-ROOF` | Roof, over a 3rd floor | Yes | Toit |

- **Storeys:** the ordinal and `FLR`: `1ST-FLR`, `2ND-FLR`, `3RD-FLR`, `11TH-FLR`, `21ST-FLR`. The ground floor is `1ST-FLR`, as Canadian codes number it.
- **Roof:** it takes the number after the top floor, then `ROOF`: `4-ROOF` over a `3RD-FLR`.
- **Basements:** `BSMNT-1`, `BSMNT-2`, counting down.
- **Levels in between:** the number of the storey below, a decimal for how far up the storey it sits, then words that say what it is; the number already says which floor. Halfway up is `.5`, just under the next floor is `.9`: `1.5-STAIR-LANDING`, `1.9-US`, and a level about a metre up a 4.5 m storey is `.2`. Between basements, the same after `BSMNT-`: `BSMNT-1.5-LANDING`. The decimal is a rough fraction of a storey height, not a measure; Revit lists levels by elevation.
- **Building Story** is ticked only for real storeys: each becomes one IfcBuildingStorey in an IFC export. Levels in between (top of steel, underside of deck, landing) have it off; elements hosted on them export with the storey below.
- **No parapet level** in most cases: it is easier to give the parapet walls a constant offset from the roof level.
- **Mezzanine:** `1.5-MEZZ`, with Building Story on when it counts as a storey for the building code or areas. The plan says which.
- **Disciplines don't make their own storey levels.** Structure and MEP copy-monitor the storeys and add only the in-between levels they need.

### Example building

| Code | Elevation (m) | Building Story |
| --- | --- | --- |
| `BSMNT-1` | -4.200 | Yes |
| `1ST-FLR` | 0.000 | Yes |
| `1.5-MEZZ` | 2.250 | Yes |
| `1.9-US` | 4.150 | No |
| `2ND-FLR` | 4.500 | Yes |
| `3RD-FLR` | 8.700 | Yes |
| `4-ROOF` | 12.900 | Yes |

## Views

The project browser groups views in four levels: phase, drawing set, view type, then Revit's own view family (Floor Plans, 3D Views). Every view name repeats the phase, set and type, then ends with the level. Names stay consistent, and a view copied into another phase or set never needs renaming later.

### Phases

| Code | Phase | Phase (FR) |
| --- | --- | --- |
| `EX` | Existing | Existant |
| `N` | New Construction | Nouvelle construction |
| `P1` | Phase 1 | Phase 1 |
| `P2` | Phase 2 | Phase 2 |

Revit's own phase names, each with a short code that starts every view name. A project with one new phase uses `N`; a phased project numbers them `P1`, `P2` and the plan lists them.

### Phase filters

Revit's own names, which every firm knows. Three of Revit's seven are deleted because no drawing needs them, and one is added.

| Filter | Shows | Use it for | Keep | New | Existing | Demolished | Temporary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `Show All` | New, existing, demolished and temporary elements | Working and checking views | Yes | By category | Overridden | Overridden | Overridden |
| `Show Complete` | The building as it stands at the end of the view's phase | Existing conditions (view phase `EX`), the finished building | Yes | By category | By category | Not displayed | Not displayed |
| `Show Previous + Demo` | Existing and demolished elements | Demolition plans (`009-PLAN-DEMO`) | Yes | Not displayed | Overridden | Overridden | Not displayed |
| `Show Previous + New` | What stays, and what is new | Plans and schedules of a renovation; the default for every other view. To count only new work, a schedule also filters on Phase Created | Yes | By category | Overridden | Not displayed | Not displayed |
| `Show Existing` | Existing elements that stay, without demolished or new ones | Existing-to-remain plans for coordination and the owner's records | Added | Not displayed | By category | Not displayed | Not displayed |
| `Show New` | Only what is built in the view's phase | Nothing: `Show Previous + New` shows the new work with what stays around it | Deleted | | | | |
| `Show Demo + New` | Demolished and new, without what stays | Nothing: a plan without the walls that stay reads wrong | Deleted | | | | |
| `Show Previous Phase` | Elements of the phase before the view's | Nothing: shows nothing in the first phase, and `Show Complete` in a view of the earlier phase does the job | Deleted | | | | |

The last four columns say how each filter shows elements by their status: by category (as drawn normally), overridden (with the graphic overrides below), or not displayed.

### Phase graphic overrides

Set once in the template (Manage › Phasing › Graphic Overrides), so existing work reads lighter than new work and demolition reads at a glance in black and white.

| Status | Projection and cut lines | Pattern | Halftone | Cut and surface patterns |
| --- | --- | --- | --- | --- |
| Existing | Black, by category weight | `OB_Solid` | Yes | By category |
| Demolished | Black, by category weight | `OB_Demolish` | No | None |
| New | By category | By category | No | By category |
| Temporary | Black, by category weight | `OB_Hidden` | Yes | None |

Each view template sets the phase filter, so a view's filter never has to be picked by hand. Demolition is a status of an element (Phase Demolished), not a phase: there is no `D` phase.

### Drawing sets

`OB_View_DrawingSet` holds the folder name in full words; the view name carries the short code.

| Code | Folder | Holds | Ensemble (FR) |
| --- | --- | --- | --- |
| `AN` | ANALYSIS | Daylight, code, areas, departments, egress | Analyse |
| `BIM` | BIM MANAGEMENT | Georeferencing, grids and levels copy-monitor, scope boxes, export views for viewers | Gestion BIM |
| `CON` | CONSTRUCTION | Views placed on the construction set | Construction |
| `EXPORT` | EXPORT | Views exported to other software (IFC, Navisworks, viewers) | Exportation |
| `PERMIT` | PERMIT | Views placed on the permit set | Permis |
| `PRES` | PRESENTATION | Views for the client, committees or the city; one set each (`PRES-CLIENT`, `PRES-CITY`) | Présentation |
| `QC` | QUALITY CONTROL | Views that isolate each phase, workset and floor | Contrôle de la qualité |
| `WORK` | WORK | Shared working views, including views for one task (rooms, doors, tracing an old drawing) | Travail |
| `Z-USER-<NAME>` | Z-USER-SAM | One person's views | Vues personnelles |
| `Z-WIP` | Z-WIP | Unfinished views, Revit's default `{3D}` | Travail en cours |

Sets starting with `Z-` sort last. A browser filter on `OB_View_DrawingSet` not beginning with `Z-` hides them all, and they are deleted or left out at handover.

### View types

`OB_View_Type` holds the type with a three-digit number in front, so the folders sort in a fixed order: 3D first, then site, then floor plans, ceilings, sections, elevations and details. The first digit is also the sheet series the view goes on (see Sheet series below): a `200-SECT` view goes on an `A-2xx` sheet. The numbers leave gaps; a project adds its own types in the gaps, keeping the first digit of the series, and lists them in the plan. The view name carries the type without its number.

| Type | View | Vue (FR) |
| --- | --- | --- |
| `000-AXO` | Axonometric views | Vues axonométriques |
| `001-PLAN-GEOREF` | Georeferencing and shared coordinates | Géoréférencement et coordonnées partagées |
| `002-PLAN-GRID` | Grids and levels | Grilles et niveaux |
| `003-PLAN-SCOPE` | Scope boxes | Zones de définition |
| `004-AXO-EXPORT` | 3D views for viewers and exports | Vues 3D pour visionneuses et exportations |
| `005-PLAN-SITE` | Site plan | Plan d'implantation |
| `006-PLAN-CIVIL` | Civil plan | Plan de génie civil |
| `007-PLAN-BPAD` | Building pad | Plateforme du bâtiment |
| `009-PLAN-DEMO` | Demolition plan | Plan de démolition |
| `010-PLAN` | Floor plan | Plan d'étage |
| `011-PLAN-ROOF` | Roof plan | Plan de toiture |
| `012-PLAN-CAD` | Plan for tracing old CAD drawings | Plan de calque d'anciens dessins DAO |
| `013-PLAN-ROOM` | Room plan | Plan des locaux |
| `014-PLAN-FIRE` | Fire separation plan | Plan des séparations coupe-feu |
| `015-PLAN-DOOR` | Door plan | Plan des portes |
| `016-PLAN-WALL` | Wall type plan | Plan des types de murs |
| `017-RCP-LIGHT` | Lighting ceiling plan | Plan de plafond, éclairage |
| `018-PLAN-MASSING` | Massing plan | Plan de volumétrie |
| `019-PLAN-PANEL` | Panel layout plan | Plan de calepinage des panneaux |
| `020-PLAN-EGRESS` | Egress plan | Plan d'évacuation |
| `021-PLAN-DEPT` | Department plan | Plan des services |
| `023-PLAN-LIGHT` | Lighting plan | Plan d'éclairage |
| `030-RCP` | Reflected ceiling plan | Plan de plafond réfléchi |
| `050-PLAN-FURN` | Furniture plan | Plan du mobilier |
| `070-PLAN-STAIR` | Enlarged stair plan | Plan agrandi d'escalier |
| `100-PLAN-DETL` | Detail plan | Plan de détail |
| `200-SECT` | Section | Coupe |
| `210-SECT-DET` | Section detail | Coupe de détail |
| `300-ELEV` | Elevation | Élévation |
| `400-DET` | Detail | Détail |
| `410-LEGEND` | Legend drawn as a drafting view | Légende (vue de dessin) |
| `500-3D` | Camera view | Vue caméra |

### View names

`<PHASE>-<SET>-<TYPE>-<Level>`

Example: `N-CON-PLAN-EGRESS-2ND-FLR` is the new construction, construction set, egress plan of the 2nd floor.

- A view with no level ends with what tells it apart: `N-CON-SECT-STAIR-01`, `N-PRES-3D-LOBBY`. A site plan covers the whole site, so it has no level either: `N-CON-PLAN-SITE`.
- Design options end with `-OPT1`, `-OPT2`: `P1-WORK-PLAN-1ST-FLR-OPT2`.
- A person's own views go in their own set: `N-Z-USER-SAM-PLAN-2ND-FLR`.
- Drafting views have no phase, so `DRAFT` takes the phase's place: `DRAFT-CON-DET-PARAPET`, `DRAFT-CON-LEGEND-WALLTYPES`. With `OB_View_DrawingSet` and `OB_View_Type` filled, they still sort into set and type folders under `???`. (Proposal: drafting views have no agreed logic yet.)
- The printed title comes from Title on Sheet, so the codes never reach the drawings.
- Dependent views end with the zone of their scope box: `N-CON-PLAN-2ND-FLR-A`. Scope boxes are named `SB-<Zone>`: `SB-A`, `SB-NORTH`.

The OpenBEP add-in's **Create views** button makes plans and ceiling plans this way for many levels at once, with `OB_View_DrawingSet`, `OB_View_Type`, the template, the phase filter, Title on Sheet and the dependents per scope box ([add-in guide](../revit-addin/OpenBepSync/README.md#create-views)).

### Project browser

Grouped from view parameters, not by reading the name, so a misspelt name still lands in the right folder. `???` shows where a parameter is blank. At the top, it holds the drafting views: they have no phase, so Revit can't put them anywhere else, but their set and type folders still sort them. Inside a phase, it holds views nobody filed, which is how they stand out.

| Browser level | Revit parameter | Set by |
| --- | --- | --- |
| 1 | Phase (built-in) | The view, when it is created |
| 2 | `OB_View_DrawingSet` (OpenBEP shared parameter) | The view template |
| 3 | `OB_View_Type` (OpenBEP shared parameter) | The view template |
| 4 | Family (built-in: Floor Plans, 3D Views) | Revit |
| Sort | Associated Level, then View Name | Revit |

Name the browser organization `Views (Phase-Set-Type-Family)` so everyone knows which one is on.

### View parameters

| Name | Type | Label (EN) | Label (FR) | Holds |
| --- | --- | --- | --- | --- |
| `OB_View_DrawingSet` | TEXT | Drawing set | Ensemble de dessins | The view's drawing set folder, such as `CONSTRUCTION` |
| `OB_View_Type` | TEXT | View type | Type de vue | The view's numbered type, such as `010-PLAN` |

### View templates

`<Discipline>-<TYPE>-<Set>-<scale>`, for example `ARCH-PLAN-CON-100` or `MECH-RCP-CON-50`. Each template sets `OB_View_DrawingSet`, `OB_View_Type` and the phase filter, so a new view files itself and shows the right elements. The template with the scale of the drawing is applied to every view placed on a sheet; a project adds templates for its own disciplines and types by the same pattern and lists them in the plan.

#### Template list

The starting set in the OpenBEP template. Other disciplines (`LAND`, `INT`, `COMM` and the rest) copy the architecture templates they need under their own code.

| Template | View type | Set | Scale | Phase filter |
| --- | --- | --- | --- | --- |
| `ARCH-AXO-WORK-100` | `000-AXO` | WORK | 1:100 | `Show All` |
| `LOCATION-PLAN-GEOREF-BIM-500` | `001-PLAN-GEOREF` | BIM MANAGEMENT | 1:500 | `Show All` |
| `LOCATION-PLAN-GRID-BIM-200` | `002-PLAN-GRID` | BIM MANAGEMENT | 1:200 | `Show All` |
| `ARCH-LEGEND-CON-50` | `410-LEGEND` | CONSTRUCTION | 1:50 | None (drafting view) |
| `ARCH-PLAN-SITE-CON-500` | `005-PLAN-SITE` | CONSTRUCTION | 1:500 | `Show Previous + New` |
| `CIVIL-PLAN-CIVIL-CON-500` | `006-PLAN-CIVIL` | CONSTRUCTION | 1:500 | `Show Previous + New` |
| `ARCH-PLAN-DEMO-CON-100` | `009-PLAN-DEMO` | CONSTRUCTION | 1:100 | `Show Previous + Demo` |
| `ARCH-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-CON-50` | `010-PLAN` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `ARCH-PLAN-WORK-100` | `010-PLAN` | WORK | 1:100 | `Show All` |
| `ARCH-PLAN-ROOF-CON-100` | `011-PLAN-ROOF` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-ROOM-WORK-100` | `013-PLAN-ROOM` | WORK | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-FIRE-PERMIT-200` | `014-PLAN-FIRE` | PERMIT | 1:200 | `Show Complete` |
| `ARCH-PLAN-DOOR-CON-100` | `015-PLAN-DOOR` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-WALL-CON-100` | `016-PLAN-WALL` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-EGRESS-PERMIT-200` | `020-PLAN-EGRESS` | PERMIT | 1:200 | `Show Complete` |
| `ARCH-PLAN-DEPT-PRES-200` | `021-PLAN-DEPT` | PRESENTATION | 1:200 | `Show Complete` |
| `ARCH-RCP-CON-100` | `030-RCP` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-PLAN-FURN-CON-100` | `050-PLAN-FURN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-ELEV-CON-100` | `300-ELEV` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-SECT-CON-100` | `200-SECT` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ARCH-SECT-DET-CON-20` | `210-SECT-DET` | CONSTRUCTION | 1:20 | `Show Previous + New` |
| `ARCH-PLAN-STAIR-CON-50` | `070-PLAN-STAIR` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `ARCH-ELEV-CON-50` | `300-ELEV` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `ARCH-DET-CON-5` | `400-DET` | CONSTRUCTION | 1:5 | None (drafting view) |
| `ARCH-3D-PRES-100` | `500-3D` | PRESENTATION | 1:100 | `Show Complete` |
| `ARCH-AXO-EXPORT-EXPORT-100` | `004-AXO-EXPORT` | EXPORT | 1:100 | `Show Complete` |
| `ARCH-PLAN-QC-200` | `010-PLAN` | QUALITY CONTROL | 1:200 | `Show All` |
| `STRUCT-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `STRUCT-SECT-CON-50` | `200-SECT` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `STRUCT-AXO-WORK-100` | `000-AXO` | WORK | 1:100 | `Show All` |
| `MECH-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `MECH-RCP-CON-50` | `030-RCP` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `MECH-SECT-CON-50` | `200-SECT` | CONSTRUCTION | 1:50 | `Show Previous + New` |
| `PLUMB-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `FIRE-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ELECT-PLAN-CON-100` | `010-PLAN` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ELECT-PLAN-LIGHT-CON-100` | `023-PLAN-LIGHT` | CONSTRUCTION | 1:100 | `Show Previous + New` |
| `ELECT-RCP-LIGHT-CON-100` | `017-RCP-LIGHT` | CONSTRUCTION | 1:100 | `Show Previous + New` |

### Example project browser

- Views (Phase-Set-Type-Family)
  - ???
    - CONSTRUCTION
      - 400-DET
        - Drafting Views
          - DRAFT-CON-DET-PARAPET
      - 410-LEGEND
        - Drafting Views
          - DRAFT-CON-LEGEND-WALLTYPES
  - New Construction
    - ???
      - ???
        - Sections (Building Section)
          - Section 1
    - BIM MANAGEMENT
      - 002-PLAN-GRID
        - Floor Plans
          - N-BIM-PLAN-GRID-1ST-FLR
    - CONSTRUCTION
      - 009-PLAN-DEMO
        - Floor Plans
          - N-CON-PLAN-DEMO-1ST-FLR
      - 010-PLAN
        - Floor Plans
          - N-CON-PLAN-1ST-FLR
          - N-CON-PLAN-2ND-FLR
      - 020-PLAN-EGRESS
        - Floor Plans
          - N-CON-PLAN-EGRESS-2ND-FLR
      - 030-RCP
        - Ceiling Plans
          - N-CON-RCP-2ND-FLR
      - 200-SECT
        - Sections (Building Section)
          - N-CON-SECT-STAIR-01
      - 210-SECT-DET
        - Sections (Wall Section)
          - N-CON-SECT-DET-PARAPET
      - 300-ELEV
        - Elevations (Building Elevation)
          - N-CON-ELEV-NORTH
    - PRESENTATION
      - 500-3D
        - 3D Views
          - N-PRES-3D-LOBBY
    - WORK
      - 000-AXO
        - 3D Views
          - N-WORK-AXO-OPT1
          - N-WORK-AXO-OPT2
      - 013-PLAN-ROOM
        - Floor Plans
          - N-WORK-PLAN-ROOM-1ST-FLR
    - Z-USER-SAM
      - 010-PLAN
        - Floor Plans
          - N-Z-USER-SAM-PLAN-2ND-FLR
    - Z-WIP
      - 000-AXO
        - 3D Views
          - {3D}
  - Existing
    - CONSTRUCTION
      - 010-PLAN
        - Floor Plans
          - EX-CON-PLAN-1ST-FLR

## Sheets

`<Letter>-<Series><Sequence>`, for example `A-001`. One letter for the discipline, as title blocks and drawing lists expect, then three digits.

| Letter | Discipline | Discipline (FR) |
| --- | --- | --- |
| `G` | General (cover, drawing list, code analysis) | Général |
| `C` | Civil engineering | Génie civil |
| `L` | Landscape | Architecture de paysage |
| `A` | Architecture | Architecture |
| `I` | Interiors | Aménagement intérieur |
| `S` | Structure | Structure |
| `M` | Mechanical | Mécanique |
| `P` | Plumbing | Plomberie |
| `F` | Fire protection | Protection incendie |
| `E` | Electrical | Électricité |

### Sheet series

| Series | Holds | Série (FR) |
| --- | --- | --- |
| `0` | Plans: site, demolition, floor, roof, ceiling and coordination plans | Plans : implantation, démolition, étages, toiture, plafonds et coordination |
| `1` | Detail plans | Plans de détail |
| `2` | Sections and section details | Coupes et coupes de détail |
| `3` | Elevations and interior elevations | Élévations et élévations intérieures |
| `4` | Details and legends | Détails et légendes |
| `5` | 3D views and presentation | Vues 3D et présentation |
| `6` | Schedules | Nomenclatures |

The series digit is the first digit of the view type of the sheet's main view (`010-PLAN` on `A-0xx`, `200-SECT` on `A-2xx`), so a view's folder in the project browser already says which sheets it belongs on. Cover, drawing list and general notes go on `G` sheets. Plans number from the lowest level up (`A-001` for `BSMNT-1`, `A-002` for `1ST-FLR`), so the set reads the way the building stacks. The sheet name is plain words, the same as the Title on Sheet of its main view. Schedules (series `6`) are not views in the browser's Views folder. (Proposal: the series follow the view type numbers and are to confirm.)

## Rooms

The storey number, then three digits: `2015` is room 15 on the 2nd floor (`2ND-FLR`), `1003` is room 3 on the ground floor (`1ST-FLR`). Numbers run clockwise from the main entrance and leave gaps for rooms added later (proposal).

- Two-digit storeys keep both digits: `12015` on `12TH-FLR`.
- Basements start with `B`: `B1015` on `BSMNT-1`. Mezzanines add `M`: `1M015` on `1.5-MEZZ`. The roof uses its number: `4001` on `4-ROOF`. (Proposal: basement, mezzanine and roof numbers are to confirm.)
- The room number goes in Revit's built-in `Number`.

## Built-in parameters with a fixed job

Revit already has these; use them for their job and never copy their job into another parameter.

| Parameter | Job | Example | Rôle (FR) |
| --- | --- | --- | --- |
| `Type Mark` | The tag code of a type | Window type `A` | Code d'étiquette du type |
| `Mark` | The unique id of one element; never two the same in one category | Window `101`, `102` | Identifiant unique de l'élément |
| `Type Comments` | Drawing notes only | | Notes de dessin seulement |
| `Description` | Schedule descriptions only | | Descriptions de nomenclature seulement |

## Keep the lists closed

- **Materials, line patterns, line styles, text types, fill patterns:** only the template's. Families from old projects or the internet bring their own and are cleaned out before they're loaded. A list of random text styles is the sign that this rule was broken.
- **Additions:** a firm may add up to five text styles for its own work (red-marking, for example) without asking. Anything more, and any new line pattern, line style or fill pattern, is agreed with the owner's BIM lead and named with `OB_X_` so it shows at handover.
- **Hatching** comes from materials or filled regions, never from model lines, drafting lines or CAD.
- **No text in families**: use a tag or an annotation.
- **Logos on title blocks** are native lines and filled regions, not images.
