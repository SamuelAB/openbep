# OpenBEP in VIM Flex

Two workflows are here: `OpenBEP/`, described below, and `ComplianceDashboard/`, which reads the requirement file directly and adds the milestones, the firms, floor plans and the building code. See [docs/compliance-dashboard](../docs/compliance-dashboard/README.md).

`OpenBEP/` is a workflow for VIM Flex (VIM's desktop viewer for Revit models). It shows how far a model is from the BIM plan, inside VIM Flex, on the model itself:

- the model is coloured green (every check of the plan is met on the element: all the values it asks are filled), yellow (half or more) or red (less than half);
- lists by category, level, workset, family, type or model, worst first; a click selects those elements in 3D;
- one check of the plan at a time, or all of them;
- **Export CSV…** writes one line per element for Excel or Power BI;
- an MCP tool, `openbep_compliance`, gives an AI client connected to VIM Flex the same numbers.

## How the data gets there

1. Export the model to `.vim` (VIM's Revit exporter), or press **Export snapshot** in the OpenBEP add-in.
2. On [openbep.com/compliance/check/](https://openbep.com/compliance/check/), check it against the plan, then press **Results for VIM Flex**. The file is `openbep-compliance-elements` (format in [compliance/FORMAT.md](../compliance/FORMAT.md)): one row per element with the Revit element id, the Revit document title and which required values are filled.
3. In VIM Flex, open the same `.vim`, then **Workflows › OpenBEP compliance › Open results…**. VIM Flex reads the file from disk with its own DuckDB (`read_text`); nothing goes online. With a VIM Flex project open, the workflow remembers the file and reads it again the next time the model opens, so a newer results file under the same name shows on its own.

Rows are tied to the model by Revit element id within its Revit document (`BimDocuments.title`, with or without `.rvt`). When the results hold one document and VIM Flex one, under different titles, the id alone is used. Rows not found are counted ("Not in this model").

## Install

Copy the three files of `OpenBEP/` (`OpenBEP.vxwf`, `index.html`, `openbep-flex.js`) into a folder named `OpenBEP` inside the **user workflows folder** that **Workflows › Manage Workflows** shows, then rescan or restart VIM Flex. User workflows need a VIM Flex Pro licence. The check page links the three files.

## Files

- `OpenBEP/openbep-flex.js`: the results logic, no VIM Flex call (also used by the check page for its CSV).
- `OpenBEP/index.html`: the page, built from VIM Flex's own components (`vimflex://shell/components/ds/ds.js`, `widgets.js`) and `window.VimFlex` (`data.query`, `scene.colors`, `scene.selection`, `app.pickFile`, `app.saveTextFile`, `mcp.registerTool`).
- `test/test_flex.js`: the logic, then the page against a stand-in of the VIM Flex page API that records what the page asks VIM Flex to do. It follows the published contract (`vim-flex-api.d.ts`); a run in VIM Flex itself is still the real test.
