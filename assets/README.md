# Shared icons

One icon set for the whole site, so every page looks like the same product.

- `icons.svg`: the sprite. Every icon is a `<symbol id="i-...">`. This file is the source.
- `icons/<name>.svg`: one file per line icon, written from the sprite by `build_icons.py`.
  They exist for CSS masks (a mask cannot point inside a sprite).
- `build_icons.py`: run it after changing a line icon in the sprite.

## How to use an icon

In the page (the path starts at the site root, so it works from any folder on openbep.com and
when the repo is served locally with `python3 -m http.server`; it does not work from `file://`):

```html
<svg class="ni" viewBox="0 0 24 24" aria-hidden="true"><use href="/assets/icons.svg#i-plan"/></svg>
```

Before a heading, without touching its text (the text of a `data-i18n` element is its
translation key, so nothing may be added inside it). The rules are in `why/why.css`, section
"Shared icons":

```html
<h2 class="hi hi-plan" data-i18n>What OpenBEP does about it</h2>
```

Icons are decoration: always `aria-hidden="true"`, never the only carrier of meaning.

## Line icons (24 x 24, stroke 1.8, `currentColor`)

| id | file | meaning |
|---|---|---|
| `i-uses` | `icons/uses.svg` | BIM uses: the target the model is aimed at |
| `i-plan` | `icons/plan.svg` | Plan: the BIM Execution Plan sheet |
| `i-lod` | `icons/lod.svg` | Level of development: an element block |
| `i-params` | `icons/params.svg` | Parameters: a data table |
| `i-firm` | `icons/firm.svg` | Firm or team: two people |
| `i-owner` | `icons/owner.svg` | Owner: one person |
| `i-milestone` | `icons/milestone.svg` | Milestone: a flag |
| `i-payment` | `icons/payment.svg` | Payment or contract money: a banknote |
| `i-check` | `icons/check.svg` | Check passed, accepted |
| `i-issue` | `icons/issue.svg` | Issue, clash, problem: a warning triangle |
| `i-info` | `icons/info.svg` | Note, caveat, short answer |
| `i-model` | `icons/model.svg` | Model file: a sheet holding a 3D block |
| `i-export` | `icons/export.svg` | Export or exchange file: an arrow leaving a sheet |
| `i-building` | `icons/building.svg` | Building |
| `i-infra` | `icons/infra.svg` | Infrastructure: a bridge |
| `i-globe` | `icons/globe.svg` | World, language, international |
| `i-label` | `icons/label.svg` | Naming: a label |
| `i-training` | `icons/training.svg` | Training: a person at a board |
| `i-dashboard` | `icons/dashboard.svg` | Dashboard, compliance, evidence: a bar chart |
| `i-terrain` | `icons/terrain.svg` | Terrain, site, existing conditions |
| `i-lock` | `icons/lock.svg` | Access, security, hard problem: a padlock |
| `i-layers` | `icons/layers.svg` | Layers, order of precedence |
| `i-steps` | `icons/steps.svg` | Steps in order: a stair |
| `i-bulb` | `icons/bulb.svg` | Idea, summary: a light bulb |
| `i-book` | `icons/book.svg` | Sources, contents: an open book |
| `i-quote` | `icons/quote.svg` | What people say: a speech bubble |
| `i-print` | `icons/print.svg` | Print or save as PDF |
| `i-download` | `icons/download.svg` | Save or download a file |
| `i-upload` | `icons/upload.svg` | Open a file from your computer |
| `i-plus` | `icons/plus.svg` | Add a row or item |
| `i-reset` | `icons/reset.svg` | Start over or refresh |
| `i-undo` | `icons/undo.svg` | Undo |
| `i-share` | `icons/share.svg` | Share with the team |
| `i-copy` | `icons/copy.svg` | Copy to the clipboard |
| `i-close` | `icons/close.svg` | Close a panel |
| `i-back` | `icons/back.svg` | Go back |
| `i-home` | `icons/home.svg` | Home page |
| `i-eye` | `icons/eye.svg` | Show |
| `i-trend` | `icons/trend.svg` | Compliance over time: a rising line |
| `i-calendar` | `icons/calendar.svg` | Calendar file |
| `i-table` | `icons/table.svg` | A table or CSV |
| `i-person` | `icons/person.svg` | One person (add a person) |

## Menus and action buttons on every page: `icons.css`

Every page links `assets/icons.css` just before `</head>` (Builder and Scorecard: after their `<style>`). It puts an icon
before each top-menu link (matched by where the link goes) and each action button (matched by id or attribute), with a
CSS mask, so no page text changes. A new page: add the link, and a new menu target or button: add one line in
`icons.css`. Then run `python3 translations/tools/css_version.py`.

## Two-tone icons (home page)

Stroke 2, filled with the site colour variables (`--accent`, `--accent-soft`, `--good`,
`--bad`), so they follow the light and dark themes. Keep the `viewBox` on the outer `<svg>`
the same as the symbol's.

| id | viewBox | used for |
|---|---|---|
| `i-globe-duo` | 0 0 48 48 | "Where is the project?" |
| `i-uses-duo` | 0 0 48 48 | step 1, BIM uses |
| `i-matrix-duo` | 0 0 48 48 | step 2, LOD matrix |
| `i-contract-duo` | 0 0 48 48 | step 3, contract |
| `i-dashboard-duo` | 0 0 48 48 | step 4, monthly check |
| `i-plan-duo` | 0 0 56 56 | BEP Builder card |
| `i-open-duo` | 0 0 56 56 | Open a saved project file |
| `i-lod-duo` | 0 0 56 56 | LOD specification card |
| `i-label-duo` | 0 0 56 56 | Naming standards card |
| `i-training-duo` | 0 0 56 56 | Owner training card |
| `i-scorecard-duo` | 0 0 56 56 | Project scorecard card |
| `i-building-duo` | 0 0 48 40 | Buildings |
| `i-road-duo` | 0 0 48 40 | Roads and site works |
| `i-infra-duo` | 0 0 48 40 | Bridges and tunnels |
| `i-rail-duo` | 0 0 48 40 | Rail lines and stations |
| `i-power-duo` | 0 0 48 40 | Power lines and substations |
| `i-bulb-duo` | 0 0 48 48 | Why OpenBEP |
| `i-formats-duo` | 0 0 48 48 | Why a file format won't fix it |
| `i-world-duo` | 0 0 48 48 | One shared model of the world |
| `i-code-duo` | 0 0 48 48 | Source on GitHub |
