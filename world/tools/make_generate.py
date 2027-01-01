#!/usr/bin/env python3
"""Build world/generate/ (unlisted page) from the generator's outputs in the openbep-world repository.

  python3 world/tools/make_generate.py ../openbep-world/generate/out

Reads <out>/12e-avenue (scripted run) and <out>/12e-avenue-ai (AI designer run): report.json, plans.png,
elevations.png, rounds.png. Copies the pictures and writes world/generate/index.html. Regenerate when the
generator changes.
"""
import html
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEST = HERE.parent / "generate"
E = html.escape

LAYER = {"model": "Model", "zoning": "Zoning", "code": "Building code", "plan": "BIM plan (LOD 200)", "design": "Design"}
LAYER_NOTE = {
    "model": "Does the proposal make sense as a building: rooms fill each floor without overlapping, each flat has a kitchen, a bathroom, a bedroom and a door in.",
    "zoning": "By-law 01-283 of Villeray–Saint-Michel–Parc-Extension, grid H03-089, as in force on 1 January 2027.",
    "code": "National Building Code 2015, Part 9, as adopted in Quebec. Article numbers are the NBC's.",
    "plan": "The OpenBEP parameters a BIM plan asks for each element type up to LOD 200. Not blocking yet.",
    "design": "Advice only, never blocking. Each score stores what it measured, so scores learned from people's reactions can replace the published theory later.",
}
STATUS = {"PASS": "Pass", "FAIL": "Fail", "UNKNOWN": "Unknown", "REVIEW": "Review", "ADVICE": "Advice"}


def checks_table(results):
    out = []
    for layer in ("model", "zoning", "code", "plan", "design"):
        rows = [r for r in results if r["layer"] == layer]
        if not rows:
            continue
        n = {}
        for r in rows:
            n[r["status"]] = n.get(r["status"], 0) + 1
        summary = ", ".join(f"{v} {STATUS[k].lower()}" for k, v in sorted(n.items()))
        out.append(f'<details{" open" if layer in ("zoning", "design") else ""}><summary><b>{LAYER[layer]}</b> <span class="n">{E(summary)}</span></summary>')
        out.append(f'<p class="note">{E(LAYER_NOTE[layer])}</p><div class="scroll"><table><thead><tr><th>Check</th><th>Result</th><th>What it found</th><th>Source</th></tr></thead><tbody>')
        for r in rows:
            out.append(f'<tr><td>{E(r["title"])}</td><td><span class="st {r["status"].lower()}">{STATUS[r["status"]]}</span></td>'
                       f'<td>{E(r["detail"])}</td><td class="src">{E(r.get("source") or r["cite"])}</td></tr>')
        out.append("</tbody></table></div></details>")
    return "\n".join(out)


def rounds_table(rounds):
    out = ['<div class="scroll"><table><thead><tr><th>Round</th><th>Proposal</th><th>What the checks said</th><th>What changed next</th></tr></thead><tbody>']
    for r in rounds:
        said = ("<ul>" + "".join(f"<li>{E(f['title'])}: {E(f['detail'])}</li>" for f in r["failed"]) + "</ul>") if r["failed"] else "All hard checks pass."
        nxt = "<ul>" + "".join(f"<li>{E(c)}</li>" for c in r.get("repairs", [])) + "</ul>" if r.get("repairs") else ""
        out.append(f'<tr><td>{r["round"]}</td><td>{E(r["label"])}</td><td>{said}</td><td>{nxt}</td></tr>')
    out.append("</tbody></table></div>")
    return "\n".join(out)


def main(src):
    src = Path(src)
    s, a = src / "12e-avenue", src / "12e-avenue-ai"
    rs, ra = json.loads((s / "report.json").read_text()), json.loads((a / "report.json").read_text())
    DEST.mkdir(exist_ok=True)
    for d, f in ((a, "plans.png"), (a, "elevations.png"), (s, "rounds.png")):
        shutil.copyfile(d / f, DEST / f"{'ai' if d == a else 'script'}-{f}")
    ai_round = ra["rounds"][-1]
    inc = rs["incremental"]
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenBEP world: a building generated from zoning, checked by rules</title>
<meta name="robots" content="noindex">
<meta name="description" content="Proof of concept: a triplex generated on a real Montreal lot from its zoning, made of real building elements, and checked against zoning, building code, BIM plan and design rules.">
<link rel="stylesheet" href="../../assets/fonts/fonts.css?v=78f818a0">
<link rel="stylesheet" href="../../assets/icons.css?v=7bc84630">
<script src="../../assets/langlinks.js" defer></script>
<style>
:root{{--ink:#1d2321;--muted:#5b6461;--line:#d6dbd8;--bg:#fff;--soft:#f4f6f5;--pass:#15803d;--fail:#b91c1c;--rev:#b45309;--adv:#1d4ed8}}
@media (prefers-color-scheme:dark){{:root{{--ink:#e8ece9;--muted:#a8b0ad;--line:#38403d;--bg:#161a19;--soft:#1f2523;--pass:#4ade80;--fail:#f87171;--rev:#fbbf24;--adv:#93c5fd}}}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:1040px;margin:0 auto;padding:28px 18px 60px}}
h1,h2{{font-family:"Archivo","Helvetica Neue",Arial,sans-serif;line-height:1.2}}
h1{{font-size:30px;margin:0 0 10px}} h2{{font-size:22px;margin:40px 0 10px}}
.lede{{font-size:18px;color:var(--muted);margin:0 0 18px;max-width:780px}}
p,li{{max-width:780px}} a{{color:var(--adv)}}
.facts{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:18px 0}}
.facts div{{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:10px 12px}}
.facts b{{display:block;font-size:20px;font-family:"Archivo",sans-serif}}
.facts span{{color:var(--muted);font-size:14px}}
figure{{margin:16px 0}} figure img{{width:100%;height:auto;border:1px solid var(--line);border-radius:8px;background:#fff}}
figure.plan img{{max-width:720px;display:block}}
figcaption{{color:var(--muted);font-size:14px;margin-top:6px}}
.two{{display:grid;grid-template-columns:1fr 1fr;gap:16px}} @media (max-width:760px){{.two{{grid-template-columns:1fr}}}}
.quote{{border-left:3px solid var(--line);padding:4px 0 4px 14px;color:var(--ink)}}
.caveat{{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:12px 14px}}
.scroll{{overflow-x:auto}}
table{{border-collapse:collapse;width:100%;font-size:14px;margin:8px 0}}
th,td{{text-align:left;vertical-align:top;padding:7px 8px;border-bottom:1px solid var(--line)}}
th{{font-weight:600;background:var(--soft)}} td ul{{margin:0;padding-left:18px}}
td.src{{color:var(--muted);min-width:160px}}
details{{border:1px solid var(--line);border-radius:8px;margin:10px 0;padding:6px 12px}}
summary{{cursor:pointer;padding:6px 0;font-size:16px}} summary .n{{color:var(--muted);font-weight:400;margin-left:6px}}
.st{{font-weight:600;white-space:nowrap}} .st.pass{{color:var(--pass)}} .st.fail,.st.unknown{{color:var(--fail)}} .st.review{{color:var(--rev)}} .st.advice{{color:var(--adv)}}
.note{{color:var(--muted);font-size:14px}}
code{{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:.92em}}
@media (max-width:600px){{h1{{font-size:24px}} .lede{{font-size:16px}} table,tbody,tr,td{{display:block;width:auto}} thead{{display:none}} tr{{border-bottom:1px solid var(--line);padding:8px 0}} td{{border:0;padding:2px 0}} td:first-child{{font-weight:600}} td.src{{min-width:0;font-size:13px}}}}
</style>
</head>
<body>
<main>
<h1>A building generated from zoning, checked by rules</h1>
<p class="lede">An AI proposes a triplex on a real Montreal lot. Rules reject what breaks the zoning or the building code, and it tries again until nothing hard fails. The result is made of real building elements (walls, floors, doors, windows, stair, smoke alarms) with OpenBEP parameters, and every value says where it came from.</p>

<div class="facts">
<div><b>{E(rs['address'])}</b><span>Real lot, {rs['lot_area_m2']} m², Saint-Michel. Fictional project: the 1956 building would be replaced.</span></div>
<div><b>Zone H03-089</b><span>2 storeys exactly, 9 m, 60 % coverage, front wall 3 to 4.5 m back, no separate basement flat.</span></div>
<div><b>5 layers of checks</b><span>Model, zoning, building code, BIM plan, design. The first three block; the design layer only advises.</span></div>
<div><b>{inc['ran']} of {inc['ran'] + inc['reused']}</b><span>checks ran again after one window changed. The rest were reused, because each rule says what it reads.</span></div>
</div>

<h2>The AI designer's plan</h2>
<p><b>Designed by:</b> Claude (Opus 5.5), writing the proposal by hand in a Claude Code session, from the same prompt the live designer sends.</p>
<p>The designer gets the brief, the lot, the zoning rules in force, and how to write a proposal. It places every room itself. After each round it sees what failed and the design advice, and writes the next proposal.</p>
<p class="quote"><b>{E(ai_round['label'])}.</b> {E(ai_round.get('why', ''))}</p>
<figure class="plan"><img src="ai-plans.png" alt="Plans of levels 1 and 2: a family flat on the ground floor, and two flats upstairs reached by a landing along the shared wall" loading="lazy">
<figcaption>Plans. Lot outline from the Ville de Montréal open assessment map (CC BY 4.0), not the legal cadastre. Layout generated; sizes assumed.</figcaption></figure>
<figure><img src="ai-elevations.png" alt="Front and side elevations of the generated triplex" loading="lazy"><figcaption>Elevations, with the 9 m height limit.</figcaption></figure>
<div class="caveat">
<p><b>How this run was made.</b> It passed every hard check in round {ai_round['round']}. That says less than it seems: no API key was set where it was made, so Claude (Opus 5.5) answered the prompt by hand in the same session that wrote the checks, and it knew them. The real test is a live run, where a model gets only the prompt. The code for that is ready (<code>--designer claude</code>).</p>
<p><b>What the checks missed, found by looking:</b> flat B's bathroom is 3.2 m², too small for a tub, and flat A's hall and windowless storage waste about 27 m². Those are the next rules to add.</p>
</div>

<h2>Every check on the AI's plan</h2>
{checks_table(ra['final']['results'])}

<h2>The scripted run: how the rules steer</h2>
<p><b>Designed by:</b> a small script, not an AI: a fixed first guess and one fixed repair per failed rule. Before the AI designer, a small script played its part: a generic first guess, then one repair for each failed rule. It shows what the rules catch on this lot.</p>
<figure><img src="script-rounds.png" alt="Four footprints on the lot, one per round, from a three-storey Plateau-style triplex to a two-storey triplex that passes" loading="lazy"><figcaption>One footprint per round.</figcaption></figure>
{rounds_table(rs['rounds'])}

<h2>Where every value comes from</h2>
<p>Each value is marked <b>measured</b> (from the lot data), <b>source</b> (read from the by-law or the code), <b>derived</b> (computed from the model) or <b>assumed</b> (a choice nobody checked yet). A photo or a brief can't show what is inside a wall, so the model never pretends it knows. The biggest assumptions here: the ground floor 0.6 m above the sidewalk, flat ground, typical window openings, and the neighbour at 7619 built on the shared line.</p>

<h2>Not checked yet</h2>
<p>Second ways out of the upper flats, the back balcony stair, fire spread to the side lot line, energy, structure, accessibility, plumbing, ventilation, parking and landscaping, and neighbours' shade on the sun scores. The design review (PIIA) is a committee's decision, so it shows as "review".</p>

<p class="note">Early concept from OpenBEP's shared model of the world. The output is in the format of Open Building Code's test buildings, so it can be built in Revit once that work resumes. Lot: Ville de Montréal, Unités d'évaluation foncière (CC BY 4.0). Zoning: by-law 01-283, grid H03-089. Code: NBC 2015 Part 9.</p>
</main>
</body>
</html>
"""
    (DEST / "index.html").write_text(page, encoding="utf-8")
    print(f"wrote {DEST / 'index.html'}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "../openbep-world/generate/out")
