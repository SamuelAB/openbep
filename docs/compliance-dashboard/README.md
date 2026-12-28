# Compliance dashboard: a BIM plan and the building code, on one model

One screen that shows two checks of the same model:

- **BIM Execution Plan**: how many of the values the plan asks for are filled in, at each milestone. The plan is the requirement file saved by the [OpenBEP Builder](https://openbep.com).
- **Building code**: which rules of the National Building Code of Canada 2020, Part 9, pass, fail or need information. The rules and the engine come from [openbuildingcode.ca](https://openbuildingcode.ca).

It exists twice, with the same screen and the same counting:

| | Where | What it needs |
|---|---|---|
| VIM Flex workflow | [vim-flex/ComplianceDashboard](../../vim-flex/ComplianceDashboard) | VIM Flex, a `.vim` file, a requirement file |
| Web page | [web](web) | A browser. The results are worked out beforehand by `web/build.cjs` |

The same folders are in the [openbuildingcode](https://github.com/SamuelAB/openbuildingcode) repository. Take the code and the ideas, and improve on them. The full description of the screen is in [DESIGN.md](DESIGN.md).

## Pictures

Two made-up projects are in the web page: **Harbour Street Walk-up**, a four-storey building with four firms (`?project=harbour-street`, files and script in [harbour-street](harbour-street)), and the small sample house of openbuildingcode.ca, which opens without a parameter.

| Picture | Shows |
|---|---|
| [0-whole.webp](pictures/0-whole.webp) | The whole screen |
| [1-start.webp](pictures/1-start.webp) | The milestones, one row per firm |
| [2-parameter.webp](pictures/2-parameter.webp) | One missing value on the floor plan and in the list |
| [3-code.webp](pictures/3-code.webp) | Building code: one failed check |
| [4-level.webp](pictures/4-level.webp) | Each firm on each floor |
| [5-dark.webp](pictures/5-dark.webp) | Dark theme |
| [6-versions.webp](pictures/6-versions.webp) | An earlier version of the model, and the chart to step through |
| [phone.webp](pictures/phone.webp) | On a phone |

## Shared files

`view.js`, `view.css` and `floor-plan.js` are the screen itself. They live in `vim-flex/ComplianceDashboard/`; the web page carries copies. Change them there, then run `node vim-flex/tools/sync_engine.js` (CI fails if a copy differs). Each place has its own `app.js`, which talks to its 3D viewer.

## Run the web page

Serve `web/site` with any static server (`python3 -m http.server` in that folder) and open it. The 3D viewer loads from public CDNs.

To check another model, from the `web` folder, with `npm install vim-format` done and both repositories cloned:

```
node build.cjs site/model.vim <requirement file.json> <openbep folder> <openbuildingcode folder> "Building name" "plan name" [organized levels.json]
```

`OUT=site/<folder>` writes a project of its own, opened with `?project=<folder>`. `FIRMS=<firms.json>` adds the firms.

### Several versions of the same model

Export the model again from time to time and keep each `.vim`. Run `build.cjs` on each file with the same requirement file and firms file, each into its own `OUT` folder (`EXPORTED=2026-10-30T16:00:00Z` gives the export date when the file's own date is not it). Then, from the `web` folder:

```
node history.cjs <latest data.json> <earlier data.json> [more earlier ones ...]
```

The page then shows a chart of the values filled over time. A step or the play button takes the 3D view, the floor plan, the milestones and the lists to that version, and the **Versions** list says what was filled, what was emptied and by which firm. The 3D view keeps the latest file's shapes and leaves out what an earlier version did not have yet.

`example-plan.openbep.json` is the sample house's plan. Open it in the Builder and save its requirement file on the last step.

## Run it in VIM Flex

Copy the folder [vim-flex/ComplianceDashboard](../../vim-flex/ComplianceDashboard) into the user workflows folder that **Workflows > Manage Workflows** shows, then restart VIM Flex. User workflows need a valid licence. Open a model, then **Compliance**, then **Open the plan**.

## Organized levels

A model often has levels that are not floors: landings, tops of walls. The dashboard uses the model's own levels, unless you give it an organized levels file. In VIM Flex, open that file with the same button as the plan. On the web page, it is the last argument of `build.cjs`.

```
{
  "format": "openbep-organized-levels", "formatVersion": "1.0",
  "levels": ["Ground floor", "Second floor"],
  "elements": [{ "document": "House.rvt", "id": 1234, "level": "Second floor" }]
}
```

- `levels`: every level kept, lowest first.
- `elements`: the Revit element ID, the Revit document it is in, and its level. An element that is not listed keeps the model's own level.

The dashboard only reads the result. It does not work out which level an element should be on.

## Firms

The requirement file does not say which firm models which element. A firms file does. Open it in VIM Flex with the same button as the plan. The first line that fits an element decides; `type` is optional and matches the start of the type name (see `vim-flex/ComplianceDashboard/firms.js`). An example is [harbour-street/firms.json](harbour-street/firms.json).

With it, every score splits by firm, and the project is on target only when all its firms are and nothing due at a past milestone is still missing.

## Known limits

- One model at a time. Several versions of it work on the web page, not in VIM Flex yet.
- For an earlier version, the building code tab keeps the counts, not the list of checks. An element deleted since then still counts in its version, but the 3D view and the floor plan, which come from the latest file, cannot show it.
- The building code check runs on models of up to 20,000 elements. Part 9 is for houses and small buildings.
- Rules that no single Revit parameter can answer are listed as "Asked for, not counted". They do not lower the score.
- The building code reader knows Revit's English parameter names only.
- The building code check cannot read some facts from a `.vim` file yet, such as ceiling heights. They are listed under **To check by hand**.
- It was run in VIM Flex 1.5.9.6 on three test buildings (December 2026). Changes since then are tested against a stand-in for VIM Flex (`vim-flex/test/test_dashboard_flex.js`).
- A `.vim` file holds heights in feet. Some converters write level heights in another unit; the floor plans detect it from the elements on each level, use corrected heights and say so. The rest of the check uses the heights as the file has them.
- Doors are drawn on the floor plan without their swing: the `.vim` file does not say which way they open.

## Where the code comes from

- `engine/reqeval.js`, `snapshots_to_series.js`, `read_plan.js`, `auto_header.js`, `room_check.js`, `vim_snapshot.js`: copies of OpenBEP's `compliance/tools/`.
- `engine/code-*.js`: copies of Open Building Code's `tools/vimflex/BuildingCodeCheck/`. Code MIT, rules and data CC BY 4.0.

Change those at the source, then copy them again.
