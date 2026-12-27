# Harbour Street Walk-up

A made-up project for the compliance dashboard: a four-storey building with a basement, a shop, a cafe and flats, 1,053 elements, four firms and five milestones. Every name, firm and value is invented. Values are left empty on purpose, and one bedroom has no smoke alarm.

| File | What it is |
|---|---|
| `harbour-street.openbep.json` | The BIM execution plan. [Open it in the BEP Builder](https://openbep.com/app/bep-builder.html?plan=/docs/compliance-dashboard/harbour-street/harbour-street.openbep.json) |
| `requirements.json` | The requirement file the Builder saves from it |
| `firms.json` | Which firm models what |
| `make_building.py`, `profile.json` | The script that writes the building, and how full each firm's values are |
| `json2vim/` | Writes the building as a `.vim` file (from Open Building Code's `tools/ifc2vim`, MIT; needs .NET) |

To rebuild, from this folder: `python3 make_building.py profile.json /tmp/building.json`, then json2vim (`building.json`, `model.vim`, document title), then `../web/build.cjs` with `OUT=site/harbour-street FIRMS=<firms.json>`.
