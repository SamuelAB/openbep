# Model versions of the Saint-Michel library renovation (fictional)

`../building.json` holds every element: the existing 1968 building, what the renovation demolishes, what it adds,
and the temporary works. Each file here says what one model version contains on its date, as operations applied
to the previous version of the same Revit model, so element ids survive from one version to the next.

Operations:

- `model`: add the listed elements (by key or key prefix) with the status `building.json` gives them.
- `fill`: write the plan's required values on the listed elements (`rate` of them, the rest left empty).
- `set`: write one value on the listed elements (planted problems such as `"TBD"`, or fixes).
- `remove`: delete elements from the model (for example a scope cut), `restore` puts them back with the same key.
- `copyInPlace`: copy elements onto themselves (identical instances).
- `importCad`: import a DWG instead of modelling (the CIVIL problem at V1).
- `warnings`: elements left in a state that raises Revit warnings, to reach the count given.

The story, version by version, is in `story.json`. The Revit runner (`../tools/apply.py`, to be written once
Revit is available) reads both files.
