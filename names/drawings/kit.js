// OpenBEP parameter illustrations — generator.
// Building blocks (functions) -> 12 sample fragments in ./svg + sample.html. Run: node build.js
const fs = require('fs'), path = require('path');
const n = v => +(+v).toFixed(2);
const D = d => d == null ? '' : ` style="--d:${n(d)}s"`;
const svg = body => `<svg class="pi-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 112" width="160" height="112" aria-hidden="true" focusable="false">\n${body.trim().split('\n').map(l => '  ' + l.trim()).filter(l => l.trim()).join('\n')}\n</svg>\n`;

/* ---------- building blocks ---------- */
// 45° hatch clipped to a rectangle (no <pattern>, no ids: fragments stay self-contained)
function hatch(x, y, w, h, step = 5) {
  let d = '';
  for (let c = x + y + step; c < x + w + y + h - 0.5; c += step) {
    const a = c - y <= x + w ? [c - y, y] : [x + w, c - x - w];
    const b = c - x <= y + h ? [x, c - x] : [c - y - h, y + h];
    d += `M${n(a[0])},${n(a[1])}L${n(b[0])},${n(b[1])}`;
  }
  return `<path class="hatch" d="${d}"/>`;
}
// wall / slab cut by the view: poché + hatch + outline
const cut = (x, y, w, h, step) => `<rect class="cut" x="${x}" y="${y}" width="${w}" height="${h}"/>${hatch(x, y, w, h, step)}`;
// token: number / unit / code
const tok = (x, y, s, cls = '', d, anim = 'a-pop') => `<text class="tok ${cls} ${anim}" x="${x}" y="${y}"${D(d)}>${s}</text>`;
// dimension line with 45° ticks, optional witness lines [from,to] at each end, value token
function dimH(x1, x2, y, o = {}) {
  const d = o.d || 0, t = 2.6; let s = '';
  if (o.ext1) s += `<path class="ext a-fade" d="M${x1},${o.ext1[0]}V${o.ext1[1]}"${D(d)}/>`;
  if (o.ext2) s += `<path class="ext a-fade" d="M${x2},${o.ext2[0]}V${o.ext2[1]}"${D(d)}/>`;
  s += `<path class="dim a-draw" pathLength="1" d="M${x1},${y}H${x2}"${D(d + .15)}/>`;
  s += `<path class="dim a-fade" d="M${x1 - t},${y + t}l${2 * t},${-2 * t}M${x2 - t},${y + t}l${2 * t},${-2 * t}"${D(d + .15)}/>`;
  if (o.text) s += tok(o.tx ?? (x1 + x2) / 2, o.ty ?? y - 5, o.text, 'hl ' + (o.tcls || ''), d + .7);
  return s;
}
function dimV(x, y1, y2, o = {}) {   // drawn from y2 (bottom) to y1 (top)
  const d = o.d || 0, t = 2.6; let s = '';
  if (o.ext1) s += `<path class="ext a-fade" d="M${o.ext1[0]},${y1}H${o.ext1[1]}"${D(d)}/>`;
  if (o.ext2) s += `<path class="ext a-fade" d="M${o.ext2[0]},${y2}H${o.ext2[1]}"${D(d)}/>`;
  s += `<path class="dim a-draw" pathLength="1" d="M${x},${y2}V${y1}"${D(d + .15)}/>`;
  s += `<path class="dim a-fade" d="M${x - t},${y1 + t}l${2 * t},${-2 * t}M${x - t},${y2 + t}l${2 * t},${-2 * t}"${D(d + .15)}/>`;
  if (o.text) s += tok(o.tx ?? x + 6, o.ty ?? (y1 + y2) / 2 + 3.3, o.text, 'hl start ' + (o.tcls || ''), d + .7);
  return s;
}
// circular arc, angles in degrees, 0 = +x, positive = clockwise on screen
function arc(cx, cy, r, a0, a1) {
  const p = a => [n(cx + r * Math.cos(a * Math.PI / 180)), n(cy + r * Math.sin(a * Math.PI / 180))];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0},${y0}A${r},${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1},${y1}`;
}
// sound waves: concentric arcs around a direction (deg), appearing one after the other
const waves = (cx, cy, radii, dir, half, cls, d = 0, step = .15) =>
  radii.map((r, i) => `<path class="${cls} a-fade" d="${arc(cx, cy, r, dir - half, dir + half)}"${D(d + i * step)}/>`).join('');
// arrow with open head
function arrow(x1, y1, x2, y2, cls, d, anim = 'a-slide') {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 4.2, w = .5;
  const hx = (s) => `${n(x2 - h * Math.cos(a + s * w))},${n(y2 - h * Math.sin(a + s * w))}`;
  return `<path class="${cls} ${anim}" d="M${x1},${y1}L${x2},${y2}M${hx(1)}L${x2},${y2}L${hx(-1)}"${D(d)}/>`;
}
// flame, base centre at (x,y), 20 x 30 at scale 1
const xf = (d, x, y, s) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${n(x + a * s)},${n(y + b * s)}`);
const flame = (x, y, s, d) => `<g class="a-pop o-b"${D(d)}>` +
  `<path class="fire fill-fire" d="${xf('M0,0C-9,0 -12,-8 -8,-16C-7,-12 -4,-11 -3,-14C-2,-20 -5,-24 0,-30C1,-24 6,-21 8,-15C11,-8 9,0 0,0Z', x, y, s)}"/>` +
  `<path class="fire thin" d="${xf('M0,-2.5C-4,-2.5 -5,-7 -2,-11C-1,-9 1,-9 1,-13C4,-9 5,-2.5 0,-2.5Z', x, y, s)}"/></g>`;
// yes token: circled check in the "good" colour
const check = (x, y, d) => `<g transform="translate(${x},${y})"><g class="a-pop"${D(d)}><circle class="good" r="8.5"/><path class="good" d="M-4,.5l3,3l5.5,-6.5"/></g></g>`;
// nameplate tag: riveted plate, muted data rows, one highlighted row carrying the code
function plate(x, y, w, h, code, d = 0) {
  const r = 1, rows = [y + 10, y + 16];
  return `<g class="a-pop o-l"${D(d)}><rect class="wall surf" x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5"/>` +
    [[x + 4, y + 4], [x + w - 4, y + 4], [x + 4, y + h - 4], [x + w - 4, y + h - 4]].map(p => `<circle class="thin" cx="${p[0]}" cy="${p[1]}" r="${r}"/>`).join('') +
    `<path class="thin" d="M${x + 10},${rows[0]}h${w - 34}M${x + 10},${rows[1]}h${w - 20}M${x + 10},${y + h - 9}h${w - 44}"/></g>` +
    `<rect class="fill-hl a-growx o-l" x="${x + 6}" y="${y + 22}" width="${w - 12}" height="14" rx="1.5"${D(d + .35)}/>` +
    tok(x + w / 2, y + 32.3, code, 'hl bare', d + .75, 'a-fade');
}
// street edge for site plans: curb + carriageway + centre line (the side the FRONT lot line faces)
const street = (yCurb) => `<rect class="sunk" x="4" y="${yCurb}" width="152" height="${112 - yCurb}"/><path class="thin" d="M4,${yCurb}H156"/><path class="thin dash" d="M8,${yCurb + 9.5}H152"/>`;

/* ---------- the 12 samples ---------- */

module.exports = { n, D, svg, hatch, cut, tok, dimH, dimV, arc, waves, arrow, xf, flame, check, plate, street };
