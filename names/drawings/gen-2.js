// OpenBEP parameter illustrations — share 2 (structure, plumbing, site utilities, roads, rail, bridges, tunnels, airport, lines)
// Run: node gen-2.js  -> out-2.json + preview-2.html
const fs = require('fs'), path = require('path');
const K = require('./kit.js');
const { svg, cut, hatch, tok, dimH, dimV, arc, waves, arrow, flame, check, plate, street, D, n } = K;
const P = {};

/* ---------- small helpers ---------- */
const L = (cls, d, dl) => `<path class="${cls}" d="${d}"${dl == null ? '' : D(dl)}/>`;
const dr = (cls, d, dl = 0) => `<path class="${cls} a-draw" pathLength="1" d="${d}"${D(dl)}/>`;
const R = (cls, x, y, w, h, dl, rx) => `<rect class="${cls}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${rx ? ` rx="${rx}"` : ''}${dl == null ? '' : D(dl)}/>`;
const C = (cls, cx, cy, r, dl) => `<circle class="${cls}" cx="${n(cx)}" cy="${n(cy)}" r="${r}"${dl == null ? '' : D(dl)}/>`;
const G = (cls, dl, body) => `<g class="${cls}"${dl == null ? '' : D(dl)}>${body}</g>`;
const ground = (y, x1 = 6, x2 = 154) => L('wall', `M${x1},${y}H${x2}`) + hatch(x1, y, x2 - x1, 5, 6);
const tube = (d, w = '', wet = false, acc = false) => `<path class="tube ${w}${acc ? ' acc' : ''}" d="${d}"/><path class="bore ${w}${wet ? ' wet' : ''}" d="${d}"/>`;
const dbl = (x1, y1, x2, y2, cls, d) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; return arrow(mx, my, x1, y1, cls, d, 'a-fade') + arrow(mx, my, x2, y2, cls, d, 'a-fade'); };
function arcArrow(cx, cy, r, a0, a1, cls, d, both) {
  const rad = a => a * Math.PI / 180;
  const head = (a, dir) => { const x = cx + r * Math.cos(rad(a)), y = cy + r * Math.sin(rad(a)), t = rad(a) + dir * Math.PI / 2, h = 4.2, w = .5;
    const p = s => `${n(x - h * Math.cos(t + s * w))},${n(y - h * Math.sin(t + s * w))}`; return `M${p(1)}L${n(x)},${n(y)}L${p(-1)}`; };
  return `<path class="${cls} a-draw" pathLength="1" d="${arc(cx, cy, r, a0, a1)}"${D(d)}/><path class="${cls} a-fade" d="${head(a1, 1)}${both ? head(a0, -1) : ''}"${D(d + .5)}/>`;
}
function gran(x, y, w, h, step = 7) {   // granular material: scattered dots
  let s = '', k = 0;
  for (let j = y + 2; j < y + h - 1; j += step * .75) { const o = (k++ % 2) * step / 2; for (let i = x + 2 + o; i < x + w - 1; i += step) s += `<circle class="thin" cx="${n(i + ((i * 7 + j * 13) % 3) - 1)}" cy="${n(j + ((i * 11 + j * 5) % 3) - 1)}" r=".9"/>`; }
  return s;
}
const snow = (x, y, r = 5, cls = 'thin') => L(cls, [0, 60, 120].map(a => { const c = Math.cos(a * Math.PI / 180) * r, s = Math.sin(a * Math.PI / 180) * r; return `M${n(x - c)},${n(y - s)}L${n(x + c)},${n(y + s)}`; }).join(''));
const drop = (x, y, cls = 'hl thin', d) => L(cls + (d == null ? '' : ' a-fade'), `M${x},${y - 4}C${x + 3.2},${y} ${x + 3},${y + 3} ${x},${y + 3}C${x - 3},${y + 3} ${x - 3.2},${y} ${x},${y - 4}Z`, d);
const thermo = (x, y, h, d = 0) => R('wall surf', x - 2.5, y, 5, h, null, 2.5) + L('thin', `M${x + 4},${y + 6}h3M${x + 4},${y + 14}h3M${x + 4},${y + 22}h3`) +
  dr('hl', `M${x},${y + h}V${n(y + h * .4)}`, d) + C('fill-acc', x, y + h + 2, 4.5);
const gauge = (x, y, r, d) => G('a-pop', d, C('hl surf', x, y, r) + L('hl thin', `M${x},${y}L${n(x + r * .55)},${n(y - r * .55)}`) + C('fill-acc', x, y, 1.2));
// level / elevation tag: triangle standing on a level line at (x,y), value above or below
const elevTag = (x, y, text, d = 0, above = false) => L('hl a-fade', `M${x - 10},${y}H${x + 10}`, d) + L('hl fill-hl a-pop', `M${x},${y}l-4.5,-7h9z`, d + .2) + (text ? tok(x, above ? y - 11 : y + 11.5, text, 'hl', d + .5) : '');
const sign = (x, y, num, d = 0, unit = 'km/h') => G('a-pop', d, C('hl surf', x, y, 12)) + tok(x, y + 3.3, num, 'hl bare', d + .2, 'a-fade') + tok(x, y + 23, unit, 'hl', d + .4);
const isec = (cx, cy, w, h, tf, tw) => `M${cx - w / 2},${cy - h / 2}h${w}v${tf}h${-(w - tw) / 2}v${h - 2 * tf}h${(w - tw) / 2}v${tf}h${-w}v${-tf}h${(w - tw) / 2}v${-(h - 2 * tf)}h${-(w - tw) / 2}z`;
const lumber = (x, y, w, h) => R('wall surf', x, y, w, h) + L('thin', `M${x},${y}l${w},${h}M${x + w},${y}l${-w},${h}`);
const house = part => `<g transform="translate(6,5)">` + L('thin', 'M0,9L11,0L22,9M3,8V20H19V8M3,14H19') + L('hl', part === 'roof' ? 'M0,9L11,0L22,9' : part === 'floor' ? 'M3,14H19' : 'M3,8V20') + '</g>';
const udl = (x1, x2, y1, y2, k, d = 0, up = false) => { let s = L('hl a-fade', `M${x1},${up ? y2 : y1}H${x2}`, d); for (let i = 0; i < k; i++) { const x = n(x1 + (x2 - x1) * i / (k - 1)); s += up ? arrow(x, y2, x, y1, 'hl thin', d + .1 + i * .06, 'a-fade') : arrow(x, y1, x, y2, 'hl thin', d + .1 + i * .06, 'a-fade'); } return s; };
const bar = (x, y, r = 3) => C('solid', x, y, r);

/* =====================================================================
   ALIGNMENT (plan)
   ===================================================================== */
const AL = [8, 84, 60, 84, 70, 40, 152, 34];
function bez(t) { const p = AL, u = 1 - t;
  const x = u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], y = u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7];
  const dx = 3 * u * u * (p[2] - p[0]) + 6 * u * t * (p[4] - p[2]) + 3 * t * t * (p[6] - p[4]), dy = 3 * u * u * (p[3] - p[1]) + 6 * u * t * (p[5] - p[3]) + 3 * t * t * (p[7] - p[5]), l = Math.hypot(dx, dy);
  return { x, y, nx: -dy / l, ny: dx / l }; }
const alPoly = (t0, t1, off = 0, cont = false) => { let d = ''; for (let i = 0; i <= 24; i++) { const b = bez(t0 + (t1 - t0) * i / 24); d += (i || cont ? 'L' : 'M') + n(b.x + b.nx * off) + ',' + n(b.y + b.ny * off); } return d; };
const alTick = (t, len = 5) => { const b = bez(t); return `M${n(b.x - b.nx * len)},${n(b.y - b.ny * len)}L${n(b.x + b.nx * len)},${n(b.y + b.ny * len)}`; };

P['OB_Element_ChainageRange'] = svg(`
  ${L('fill-hl a-fade', alPoly(.3, .7, -9) + alPoly(.7, .3, 9, true) + 'Z', .5)}
  ${L('thin', alPoly(0, 1, -9) + alPoly(0, 1, 9))}
  ${L('thin dash', alPoly(0, 1))}
  ${L('thin', [.1, .2, .4, .5, .6, .8, .9].map(t => alTick(t, 3)).join(''))}
  ${dr('hl', alPoly(.3, .7), .3)}
  ${L('hl a-fade', alTick(.3, 11) + alTick(.7, 11), .2)}
  ${tok(40, 104, '10+250', 'hl', .9)}${tok(96, 26, '10+780', 'hl', 1.2)}
`);
P['OB_Element_AlignmentReference'] = svg(`
  ${L('thin', alPoly(0, 1, -9) + alPoly(0, 1, 9))}
  ${dr('hl', alPoly(0, 1), .2)}
  ${L('hl thin a-fade', [.1, .2, .3, .4, .5, .6, .7, .8, .9].map(t => alTick(t, 3.5)).join(''), .7)}
  ${C('fill-acc a-pop', 8, 84, 2.4, .1)}
  ${tok(46, 46, 'ML-01', 'hl', 1.1)}
`);
const trackPlan = (y, x1, x2, cls = 'wall') => { let t = ''; for (let x = x1 + 4; x < x2; x += 9) t += `M${x},${y - 7}V${y + 7}`; return L('thin', t) + L(cls, `M${x1},${y - 3.5}H${x2}M${x1},${y + 3.5}H${x2}`); };
P['OB_Track_Identifier'] = svg(`
  ${trackPlan(36, 32, 154)}
  ${R('fill-hl a-growx o-l', 32, 67, 122, 18, .2)}
  ${trackPlan(76, 32, 154, 'hl')}
  ${tok(16, 39.3, '1', 'mut')}${G('a-pop', .6, C('hl surf', 16, 76, 9))}${tok(16, 79.3, '2', 'hl bare', .8, 'a-fade')}
`);

/* =====================================================================
   SIGNS, FURNITURE, EQUIPMENT
   ===================================================================== */
P['OB_Sign_RetroreflectiveSheeting'] = svg(`
  ${L('wall', 'M6,100H154')}
  ${L('wall', 'M120,60V100')}
  ${L('hl fill-hl a-flash', 'M120,14L143,37L120,60L97,37Z', .2)}
  ${L('wall surf', 'M12,62Q26,62 26,71Q26,80 12,80Z')}${L('thin', 'M8,66H12M8,76H12')}
  ${L('thin dash', 'M30,66L100,31')}
  ${arrow(104,44, 32, 78, 'hl', .7, 'a-fade')}
  ${tok(56, 34, 'XI', 'hl', 1.2)}
`);
P['OB_Furniture_SeismicRestraint'] = svg(`
  ${ground(96)}
  ${cut(128, 8, 12, 88)}
  ${R('wall surf', 78, 30, 50, 66)}${L('thin', 'M78,52H128M78,74H128M103,30V96')}
  ${L('hl a-flash', 'M112,30V24H128M84,96V102M122,96V102', .4)}
  ${C('fill-acc a-pop', 128, 24, 2.2, .6)}${C('fill-acc a-pop', 84, 102, 2.2, .7)}${C('fill-acc a-pop', 122, 102, 2.2, .8)}
  ${dbl(14, 86, 58, 86, 'thin', .1)}
  ${check(36, 48, 1.2)}
`);
P['OB_Equipment_UtilityConnections'] = svg(`
  ${L('wall', 'M6,98H134')}
  ${cut(134, 8, 12, 96)}
  ${R('wall surf', 10, 34, 52, 64, null, 3)}${L('thin', 'M16,42H56M16,48H40')}${R('thin', 16, 58, 40, 32, null, 2)}
  ${dr('hl', 'M62,50H134', .2)}${C('hl surf a-pop', 128, 50, 3, .7)}
  ${L('hl thin dash a-fade', 'M62,62H134', .5)}
  ${dr('hl', 'M62,76H134', .7)}${L('hl surf a-pop', 'M94,72L104,80V72L94,80Z', 1.1)}
  ${dr('hl', 'M62,88H112V98', .9)}${L('hl a-fade', 'M106,98H118', 1.4)}
  ${tok(96, 40, '120 V 20 A', 'hl', 1.5)}
`);

/* =====================================================================
   CONCRETE + REINFORCEMENT
   ===================================================================== */
P['OB_Rebar_Coating'] = svg(`
  ${cut(8, 38, 52, 40)}${bar(20, 66)}${bar(34, 66)}${bar(48, 66)}
  ${C('hl a-pop', 34, 66, 7, .2)}
  ${L('ext a-fade', 'M36,59.3L96,31M36,72.7L96,83', .4)}
  ${G('a-pop', .6, C('hl fill-hl', 112, 57, 31) + C('cut', 112, 57, 25) + L('thin', 'M96,45l8,-8M92,57l22,-22M95,68l30,-30M103,74l28,-28M114,77l19,-19'))}
`);
P['OB_Concrete_Cover'] = svg(`
  ${cut(10, 12, 140, 70)}
  ${C('wall surf', 36, 58, 7)}${C('wall surf', 96, 58, 7)}${C('wall surf', 140, 58, 7)}${C('solid', 36, 58, 4)}${C('solid', 96, 58, 4)}${C('solid', 140, 58, 4)}
  ${R('fill-hl a-growy o-b', 46, 65, 36, 17, .2)}
  ${dimV(64, 65, 82, { ext1: [36, 70], text: '40', d: .4 })}
  ${L('thin', 'M4,82H156')}
`);
P['OB_Concrete_ExposureClass'] = svg(`
  ${cut(14, 56, 132, 28)}${[30, 55, 80, 105, 130].map(x => bar(x, 72)).join('')}
  ${L('wall', 'M24,84V104M136,84V104')}
  ${drop(40, 30, 'hl thin', .2)}${drop(62, 40, 'hl thin', .35)}${drop(84, 28, 'hl thin', .5)}${drop(104, 42, 'hl thin', .65)}
  ${G('a-fade', .8, snow(26, 44, 4.5, 'hl thin') + snow(74, 46, 4.5, 'hl thin') + snow(96, 14, 4.5, 'hl thin'))}
  ${dr('hl', 'M14,56H146', .9)}
  ${tok(132, 26, 'C-1', 'hl', 1.4)}
`);
P['OB_Rebar_Grade'] = svg(`
  ${R('wall surf', 8, 46, 144, 18, null, 2)}
  ${L('thin', 'M8,55H50M110,55H152' + [14, 22, 30, 38, 46, 116, 124, 132, 140, 148].map(x => `M${x},47l-4,7M${x},63l-4,-7`).join(''))}
  ${R('fill-hl a-growx o-l', 52, 47, 56, 16, .3)}
  ${tok(80, 58.4, '400W', 'hl bare', .8, 'a-fade')}
  ${L('ext a-fade', 'M80,46V30', 1)}${C('fill-acc a-pop', 80, 28, 2, 1)}
`);
P['OB_Concrete_ReinforcementRatio'] = svg(`
  ${L('wall sunk', 'M30,40L52,24H116L94,40Z')}${L('wall sunk', 'M94,40L116,24V80L94,96Z')}${R('wall sunk', 30, 40, 64, 56)}
  ${dr('hl', 'M38,48H86V88H38Z', .2)}${dr('hl', 'M46,56H78V80H46Z', .5)}
  ${L('hl thin a-fade', 'M38,48L46,56M86,48L78,56M86,88L78,80M38,88L46,80M38,68H46M78,68H86M62,48V56M62,80V88', .9)}
  ${tok(62, 71.3, '1 m³', 'mut bare')}
  ${tok(132, 62, '180', 'hl', 1.2)}${tok(132, 74, 'kg/m³', 'hl', 1.3)}
`);
P['Bar Diameter'] = svg(`
  ${R('wall surf', 84, 40, 70, 20, null, 2)}${L('thin', 'M84,50H154' + [94, 104, 114, 124, 134, 144].map(x => `M${x},41l-4,8M${x},59l-4,-8`).join(''))}
  ${C('cut', 44, 50, 24)}${L('thin', 'M27,40l24,-12M22,52l40,-20M24,63l42,-21M32,71l35,-18')}
  ${dimH(20, 68, 88, { ext1: [50, 92], ext2: [50, 92], text: '15M', ty: 104, d: .2 })}
`);
P['Spacing (rebar set layout)'] = svg(`
  ${cut(8, 46, 144, 44)}
  ${[30, 80, 130].map(x => bar(x, 76, 4.5)).join('')}
  ${L('thin', [30, 80, 130].map(x => `M${x - 8},76h16M${x},68v16`).join(''))}
  ${dimH(30, 80, 28, { ext1: [70, 23], ext2: [70, 23], text: '300', ty: 22, d: .2 })}
`);

/* =====================================================================
   STEEL / FRAMING
   ===================================================================== */
P['OB_Structure_CorrosionProtection'] = svg(`
  ${L('coat a-fade', isec(66, 56, 60, 80, 10, 8), .3)}
  ${L('cut', isec(66, 56, 60, 80, 10, 8))}
  ${drop(122, 26, 'thin')}${drop(136, 42, 'thin')}${drop(120, 58, 'thin')}
  ${L('thin', 'M117,31l-7,6M131,47l-7,6M115,63l-7,6')}
`);
P['Type Name / Section Name Key (structural families)'] = svg(`
  ${L('fill-hl a-fade', isec(46, 56, 48, 76, 9, 7), .6)}
  ${dr('hl', isec(46, 56, 48, 76, 9, 7), .2)}
  ${L('thin dash', 'M46,10V102M14,56H78')}
  ${tok(118, 59.3, 'W310x97', 'hl', 1.1)}
`);
P['Structural Material (material properties)'] = svg(`
  ${L('cut', isec(40, 46, 36, 52, 7, 6))}
  ${cut(92, 20, 52, 52)}${[[100, 28], [136, 28], [100, 64], [136, 64]].map(p => bar(p[0], p[1])).join('')}${R('thin', 98, 26, 40, 40, null, 2)}
  ${L('hl a-fade', 'M22,84H58', .3)}${L('hl a-fade', 'M92,84H144', .6)}
  ${tok(40, 98, '350W', 'hl', .5)}${tok(118, 98, '35 MPa', 'hl', .8)}
`);
P['OB_Structure_Span'] = svg(`
  ${cut(14, 52, 14, 52)}${cut(132, 52, 14, 52)}
  ${R('wall surf', 10, 38, 140, 14)}${L('thin', 'M10,41.5H150M10,48.5H150')}
  ${L('thin dash', 'M21,58V100M139,58V100')}
  ${dimH(21, 139, 22, { ext1: [36, 17], ext2: [36, 17], text: '9000', ty: 16, d: .2 })}
`);
P['Camber Size'] = svg(`
  ${L('wall surf', 'M12,70l-6,10h12zM148,70l-6,10h12z')}${L('wall', 'M4,80H20M140,80H156')}
  ${L('wall surf', 'M12,60Q80,28 148,60V70Q80,38 12,70Z')}
  ${L('thin dash', 'M12,70H148')}
  ${dimV(80, 54, 70, { text: '20', d: .3 })}
  ${L('thin dash', 'M80,20V40')}
`);
P['Start Connection / End Connection'] = svg(`
  ${R('wall surf', 16, 8, 14, 96)}${R('wall surf', 130, 8, 14, 96)}${L('thin', 'M19,8V104M27,8V104M133,8V104M141,8V104')}
  ${R('wall surf', 30, 42, 100, 20)}${L('thin', 'M30,45.5H130M30,58.5H130')}
  ${R('wall surf', 30, 46.5, 8, 11)}${bar(34, 49, 1)}${bar(34, 52, 1)}${bar(34, 55, 1)}
  ${L('wall heavy', 'M116,40.5H130M116,63.5H130')}${L('thin', 'M130,42H144M130,62H144')}
  ${C('hl a-pop', 34, 52, 14, .3)}${C('hl a-pop', 126, 52, 16, .8)}
`);
P['OB_Structure_DelegatedDesign'] = svg(`
  ${cut(6, 26, 12, 34)}${cut(142, 26, 12, 34)}
  ${R('hl surf', 14, 22, 132, 4)}${R('hl surf', 26, 46, 108, 4)}
  ${dr('hl thin', 'M18,26L32,46L50,26L68,46L86,26L104,46L122,26L136,46L142,26', .2)}
  ${R('wall surf', 28, 64, 40, 40, null, 1.5)}${L('thin', 'M33,71H56M33,77H50M33,83H44')}
  ${G('a-pop', .9, C('hl surf', 56, 90, 8.5) + C('hl thin', 56, 90, 5.5))}
  ${check(112, 84, 1.3)}
`);
P['Structural (walls) / Structural Usage'] = svg(`
  ${cut(14, 30, 132, 10)}
  ${cut(72, 40, 16, 50)}${cut(56, 90, 48, 10)}
  ${L('thin', 'M6,84H56M104,84H154')}
  ${[40, 60, 80, 100, 120].map((x, i) => arrow(x, 8, x, 27, 'hl thin', .2 + i * .08, 'a-fade')).join('')}
  ${L('hl a-fade', 'M36,8H124', .2)}
  ${arrow(98, 44, 98, 82, 'hl', .8, 'a-fade')}${arrow(62, 44, 62, 82, 'hl', .8, 'a-fade')}
  ${check(132, 64, 1.3)}
`);
P['Structure (compound structure)'] = svg(`
  ${cut(10, 24, 100, 10, 4)}${cut(10, 72, 100, 10, 4)}
  ${L('wall', 'M10,34V72M110,34V72')}
  ${L('thin', 'M12,53c4,-12 8,-12 12,0s8,12 12,0s8,-12 12,0s8,12 12,0s8,-12 12,0s8,12 12,0s8,-12 12,0s8,12 10,2')}
  ${R('wall surf', 56, 34, 7, 38)}${L('thin', 'M56,34l7,38M63,34l-7,38')}
  ${dr('dim', 'M122,24V82', .2)}${L('dim a-fade', [24, 34, 72, 82].map(y => `M119,${y + 3}l6,-6`).join(''), .4)}
  ${L('ext a-fade', 'M112,24H126M112,34H126M112,72H126M112,82H126', .2)}
  ${tok(130, 32.5, '16', 'hl start', .7)}${tok(130, 56.5, '92', 'hl start', .9)}${tok(130, 80.5, '16', 'hl start', 1.1)}
`);
// framing spacing: centre to centre, on the member centre lines
P['OB_Floor_FramingSpacing'] = svg(`
  ${house('floor')}
  ${R('cut', 34, 34, 118, 5)}${R('thin surf', 34, 73, 118, 3)}
  ${lumber(47, 39, 6, 34)}${lumber(97, 39, 6, 34)}${lumber(147, 39, 5, 34)}
  ${dimH(50, 100, 96, { ext1: [56, 100], ext2: [56, 100], text: '400', ty: 90, d: .2 })}
`);
P['OB_Roof_FramingSpacing'] = svg(`
  ${house('roof')}
  ${L('wall heavy', 'M34,30.5H152')}${R('cut', 34, 32, 118, 5)}
  ${lumber(47, 37, 6, 38)}${lumber(121, 37, 6, 38)}
  ${L('thin', 'M56,70c3,-10 6,-10 9,0s6,10 9,0s6,-10 9,0s6,10 9,0s6,-10 9,0s6,10 9,0s6,-10 8,0M130,70c3,-10 6,-10 9,0s6,10 9,0')}
  ${dimH(50, 124, 96, { ext1: [56, 100], ext2: [56, 100], text: '600', ty: 90, d: .2 })}
`);
P['OB_Wall_FramingSpacing'] = svg(`
  ${house('wall')}
  ${R('cut', 8, 50, 144, 5)}${R('cut', 8, 79, 144, 5)}
  ${lumber(27, 55, 6, 24)}${lumber(77, 55, 6, 24)}${lumber(127, 55, 6, 24)}
  ${dimH(30, 80, 36, { ext1: [67, 31], ext2: [67, 31], text: '400', ty: 30, d: .2 })}
`);
P['OB_Floor_LoadLiveSpecified'] = svg(`
  ${cut(14, 74, 10, 30)}${cut(136, 74, 10, 30)}${cut(14, 62, 132, 12)}
  ${udl(24, 136, 34, 59, 8, .2)}
  ${tok(80, 25, '4.8 kPa', 'hl', 1)}
`);

/* =====================================================================
   FOUNDATIONS
   ===================================================================== */
P['OB_Footing_ResistanceBearingFactored'] = svg(`
  ${L('wall', 'M6,46H50M70,46H154')}${hatch(6, 46, 44, 5, 6)}${hatch(70, 46, 84, 5, 6)}
  ${cut(50, 12, 20, 58)}${cut(20, 70, 80, 14)}
  ${udl(24, 96, 87, 104, 7, .3, true)}
  ${tok(130, 99, '225 kPa', 'hl', 1.1)}
`);
P['OB_Footing_DepthFrostProtection'] = svg(`
  ${R('cut', 8, 30, 52, 5)}
  ${L('wall', 'M72,36H154')}${hatch(72, 36, 82, 5, 6)}
  ${cut(60, 20, 12, 60)}${cut(48, 80, 36, 12)}
  ${G('a-fade', .1, snow(96, 18, 6, 'hl thin') + snow(134, 22, 4.5, 'hl thin'))}
  ${dimV(108, 36, 92, { ext2: [86, 113], text: '1500', d: .3 })}
`);
const RW = 'M70,18H80V84H112V96H52V84H70Z';
const rwSoil = () => L('wall', 'M80,24H154M6,76H70') + hatch(80, 24, 74, 5, 6) + hatch(6, 76, 64, 5, 6);
P['OB_RetainingWall_System'] = svg(`
  ${rwSoil()}
  ${L('fill-hl a-fade', RW, .7)}${dr('hl', RW, .2)}
  ${arrow(94, 40, 83, 40, 'thin', null, '')}${arrow(102, 56, 83, 56, 'thin', null, '')}${arrow(110, 72, 83, 72, 'thin', null, '')}
  ${L('thin', 'M90,34L112,78')}
`);
P['OB_RetainingWall_Drainage'] = svg(`
  ${rwSoil()}
  ${L('fill-hl a-growy o-t', 'M80,30H106L98,84H80Z', .2)}${gran(81, 32, 20, 50, 6)}
  ${L('cut', RW)}
  ${arrow(92, 36, 92, 64, 'hl thin', .7, 'a-fade')}
  ${C('hl surf a-pop', 89, 76, 5.5, 1)}${L('hl thin a-fade', 'M86.5,76h.1M91.5,76h.1M89,73.5v.1', 1.2)}
  ${dr('hl thin', 'M70,80H56', 1.3)}${drop(50, 84, 'hl thin', 1.6)}
`);
P['OB_Pile_DiameterSection'] = svg(`
  ${L('wall', 'M6,34H68M92,34H154')}${hatch(6, 34, 62, 5, 6)}${hatch(92, 34, 62, 5, 6)}
  ${cut(68, 24, 24, 82)}
  ${L('thin dash', 'M80,20V108')}
  ${dimH(68, 92, 14, { ext1: [23, 10], ext2: [23, 10], text: 'Ø 610', tx: 122, ty: 17.3, d: .2 })}
`);
P['OB_Pile_ResistanceAxialDesign'] = svg(`
  ${L('wall', 'M6,34H70M90,34H154')}${hatch(6, 34, 64, 5, 6)}${hatch(90, 34, 64, 5, 6)}
  ${cut(70, 28, 20, 66)}
  ${arrow(80, 2, 80, 26, 'hl', .2, 'a-fade')}
  ${[52, 72].map((y, i) => arrow(63, y + 12, 63, y, 'hl thin', .6 + i * .1, 'a-fade') + arrow(97, y + 12, 97, y, 'hl thin', .6 + i * .1, 'a-fade')).join('')}
  ${arrow(80, 109, 80, 97, 'hl thin', .9, 'a-fade')}
  ${tok(126, 18, '2400 kN', 'hl', 1.2)}
`);
P['OB_Pile_InstallationRecord'] = svg(`
  ${L('wall', 'M6,34H58M72,34H154')}${hatch(6, 34, 52, 5, 6)}${hatch(72, 34, 82, 5, 6)}
  ${L('cut', 'M58,18H72V94L65,102L58,94Z')}
  ${R('wall surf', 53, 3, 24, 9, null, 1.5)}${arrow(65, 12, 65, 17, 'wall', null, '')}
  ${dimV(96, 34, 102, { ext2: [68, 101], text: '22.4 m', d: .3 })}
  ${arrow(46, 90, 46, 101, 'hl thin', 1.1, 'a-fade')}${L('hl thin a-fade', 'M40,102H52', 1.1)}
  ${tok(26, 98, '3 mm', 'hl', 1.3)}
`);

/* =====================================================================
   PUMPS (elevation of an end-suction pump on its base)
   ===================================================================== */
const pump = () => ground(98) + R('wall surf', 20, 90, 96, 6) + L('wall', 'M34,80V90M46,80V90M74,84V90M104,84V90') +
  L('wall surf', 'M33,49V32H47V49') + L('wall heavy', 'M29,32H51') +
  L('wall surf', 'M24,58H15V70H24') + L('wall heavy', 'M15,54V74') +
  C('wall surf', 40, 64, 17) + C('thin', 40, 64, 5) +
  R('wall surf', 57, 59, 9, 10) +
  R('wall surf', 66, 44, 46, 40, null, 4) + L('thin', 'M72,50H106M72,78H106');
P['OB_Pump_BaseType'] = svg(`
  ${pump()}
  ${R('hl fill-hl a-flash', 20, 90, 96, 6, .2)}
  ${L('hl a-fade', 'M34,80V90M46,80V90M74,84V90M104,84V90', .6)}
`);
P['OB_Pump_ConnectionSize'] = svg(`
  ${pump()}
  ${L('hl a-fade', 'M33,48V32M47,48V32M24,58H15M24,70H15', .1)}
  ${dimH(33, 47, 20, { ext1: [30, 16], ext2: [30, 16], text: '80', tx: 62, ty: 23.3, d: .3 })}
  ${dimV(8, 58, 70, { d: .6 })}
`);
P['OB_Pump_DriveConnectionType'] = svg(`
  ${pump()}
  ${L('thin dash', 'M40,64H112')}
  ${R('hl fill-hl a-flash', 57, 59, 9, 10, .2)}
  ${arcArrow(61.5, 64, 15, -150, -30, 'hl', .7)}
`);
P['OB_Equipment_PowerMotorNameplate'] = svg(`
  ${pump()}
  ${R('hl a-fade', 66, 44, 46, 40, .1, 4)}
  ${R('hl fill-hl a-flash', 80, 59, 20, 10, .3, 1)}
  ${dr('ext', 'M100,59L120,32', .6)}
  ${tok(128, 26, '7.5 kW', 'hl', 1)}
`);
P['OB_Pump_HeadDesign'] = svg(`
  ${pump()}
  ${L('hl thin a-fade', 'M19,58V48M47,40H56', .2)}
  ${gauge(19, 41, 7, .3)}${gauge(63, 37, 7, .6)}
  ${arrow(40, 26, 40, 8, 'hl', .9, 'a-rise')}
  ${tok(116, 22, 'Δp 210 kPa', 'hl', 1.3)}
`);
P['OB_Pump_VariableFrequencyDrive'] = svg(`
  ${pump()}
  ${G('a-pop', .2, R('hl surf', 122, 22, 30, 32, null, 2.5) + L('hl thin', 'M126,38q3,-11 6,0t6,0q1.5,-11 3,0t3,0q.8,-11 1.6,0t1.6,0'))}
  ${L('hl thin dash a-fade', 'M130,54V64H112', .7)}
  ${check(138, 82, 1.2)}
`);

/* =====================================================================
   PLUMBING FIXTURES + WATER HEATERS
   ===================================================================== */
P['OB_PlumbingFixture_FlowRate'] = svg(`
  ${cut(8, 8, 10, 96)}
  ${L('wall', 'M18,64H46M114,64H132M132,64V70')}${L('wall surf', 'M46,64C46,90 114,90 114,64')}${L('wall', 'M76,83.5V98M84,83.5V98')}
  ${L('wall surf', 'M28,64V44Q28,32 40,32H68Q80,32 80,44V48H70V44Q70,41 67,41H41Q38,41 38,44V64Z')}
  ${L('wall', 'M33,32V25M26,25H40')}
  ${dr('hl', 'M72,49V82', .2)}${dr('hl', 'M78,49V82', .3)}${dr('hl thin', 'M75,49V83', .4)}
  ${tok(124, 44, '5.7 L/min', 'hl', 1)}
`);
P['OB_PlumbingFixture_FlushVolume'] = svg(`
  ${L('wall', 'M6,100H154')}${cut(8, 8, 10, 92)}
  ${R('wall surf', 20, 26, 28, 38, null, 2)}${L('wall heavy', 'M18,26H50')}
  ${R('fill-hl a-growy o-b', 21.2, 36, 25.6, 26.8, .2)}${L('hl a-fade', 'M21.2,36H46.8', .7)}
  ${L('wall surf', 'M48,62H102Q107,62 105,68C101,82 90,88 80,88L82,100H52L54,88C49,82 48,72 48,62Z')}${L('wall heavy', 'M50,60H104')}
  ${arrow(56, 72, 90, 72, 'hl', .9)}
  ${tok(124, 40, '4.8 L', 'hl', 1.3)}
`);
P['Connector diameter'] = svg(`
  ${cut(142, 8, 10, 96)}
  ${L('wall', 'M14,36H40M120,36H136')}${L('wall surf', 'M40,36C40,62 120,62 120,36')}
  ${tube('M80,55.5V86Q80,97 91,97Q102,97 102,86V78H142')}
  ${dimH(76, 84, 70, { text: '32', tx: 60, ty: 73.3, d: .3 })}
  ${L('ext a-fade', 'M76,64V76M84,64V76', .3)}
`);
P['Fixture Units (plumbing connector / family)'] = svg(`
  ${L('wall', 'M6,34H62')}${L('wall surf', 'M12,34C12,54 56,54 56,34')}
  ${tube('M92,6V106', 'w12')}
  ${tube('M34,49V64Q34,72 42,72Q50,72 50,66V60H86', '', true)}
  ${arrow(54, 60, 82, 60, 'hl thin', .3)}
  ${arrow(92, 62, 92, 98, 'hl', .7, 'a-fade')}
  ${tok(128, 50, '4 DFU', 'hl', 1.1)}
`);
const heater = x => ground(100) + L('wall', `M${x + 8},94V100M${x + 48},94V100`) + L('wall', `M${x + 16},16V6H${x - 14}M${x + 40},16V6H${x + 70}`) + R('wall surf', x, 16, 56, 78, null, 10);
P['OB_WaterHeater_CapacityStorage'] = svg(`
  ${heater(52)}
  ${R('fill-hl a-growy o-b', 54, 20, 52, 72, .2, 8)}
  ${tok(80, 60, '450 L', 'hl bare', .9)}
`);
P['OB_WaterHeater_SetPointStorage'] = svg(`
  ${heater(40)}
  ${R('fill-hl', 42, 20, 52, 72, null, 8)}
  ${L('hl thin a-fade', 'M96,62H120', .2)}${C('fill-acc a-pop', 84, 62, 2.2, .2)}${L('hl thin a-fade', 'M84,62H96', .2)}
  ${thermo(124, 24, 34, .4)}
  ${tok(128, 84, '60 °C', 'hl', 1.2)}
`);
P['OB_WaterHeater_RecoveryRate'] = svg(`
  ${heater(36)}
  ${arrow(8, 6, 20, 6, 'thin', null, '')}
  ${L('fire a-fade', 'M42,84h6l3,-5l6,10l6,-10l6,10l6,-10l6,10l3,-5h2', .2)}
  ${arrow(54, 70, 54, 30, 'hl thin', .5, 'a-rise')}${arrow(74, 70, 74, 30, 'hl thin', .65, 'a-rise')}
  ${arrow(108, 6, 132, 6, 'hl', 1)}
  ${tok(128, 30, '1200 L/h', 'hl', 1.4)}
`);

/* =====================================================================
   VALVES
   ===================================================================== */
const vpipe = (wet) => tube('M6,68H154', 'w12', wet);
const bowtie = () => L('wall surf', 'M62,54L98,82V54L62,82Z');
const vstem = () => L('wall', 'M80,68V42');
P['OB_Valve_FlowCoefficient'] = svg(`
  ${vpipe(true)}${bowtie()}${vstem()}${L('wall heavy', 'M68,42H92')}
  ${arrow(10, 68, 56, 68, 'hl', .2)}${arrow(104, 68, 150, 68, 'hl', .6)}
  ${tok(126, 40, 'Kv 25', 'hl', 1.1)}
`);
P['OB_Valve_NormallyOpen'] = svg(`
  ${vpipe(true)}
  ${R('wall surf', 62, 52, 36, 32, null, 5)}${C('wall surf', 80, 68, 12)}
  ${L('hl fill-hl', 'M69.3,63.2H90.7V72.8H69.3Z')}
  ${L('wall', 'M80,52V44')}${R('hl fill-hl a-swing o-l', 76, 40, 44, 7, .2, 3.5)}
  ${arrow(10, 68, 150, 68, 'hl', .8)}
  ${check(138, 28, 1.4)}
`);
P['OB_Valve_Operation'] = svg(`
  ${vpipe()}${bowtie()}${vstem()}
  ${R('hl fill-hl a-flash', 74, 35, 52, 8, .2, 4)}${C('fill-acc a-pop', 80, 39, 2, .2)}
`);
P['OB_Valve_Mechanism'] = svg(`
  ${L('wall', 'M6,50H70M90,50H154M6,86H70M90,86H154')}
  ${R('wall surf', 68, 40, 24, 10, null, 1.5)}${R('wall surf', 68, 86, 24, 10, null, 1.5)}
  ${L('wall', 'M80,40V26M68,26H92')}
  ${arrow(14, 68, 52, 68, 'thin', null, '')}
  ${L('hl fill-hl a-swing', 'M73,85Q85,70 87,51Q75,66 73,85Z', .2)}${C('fill-acc', 80, 68, 2)}
  ${arcArrow(80, 68, 30, -58, -8, 'hl thin', .9)}
`);
P['OB_Valve_PressureWorkingTest'] = svg(`
  ${vpipe(true)}${bowtie()}${vstem()}${L('wall heavy', 'M68,42H92')}
  ${L('hl a-fade', 'M30,62V48', .2)}${gauge(30, 36, 12, .3)}
  ${L('hl thin a-fade', arc(30, 36, 8.5, 150, 390), .5)}
  ${tok(124, 30, '1380 kPa', 'hl', 1)}
`);

/* =====================================================================
   PIPES
   ===================================================================== */
P['OB_Pipe_JointType'] = svg(`
  ${tube('M6,60H78', 'w12')}${tube('M82,60H154', 'w12')}
  ${L('thin', 'M70,54V66M90,54V66')}
  ${G('a-flash', .2, R('hl fill-hl', 66, 49, 28, 22, null, 3) + R('hl fill-hl', 74, 40, 12, 9, null, 1.5) + R('hl fill-hl', 74, 71, 12, 9, null, 1.5) + L('hl thin', 'M80,49V71'))}
  ${C('fill-acc', 80, 44.5, 1.8)}${C('fill-acc', 80, 75.5, 1.8)}
`);
const ringX = (cx, cy, ro, ri) => C('cut', cx, cy, ro) + C('wall surf', cx, cy, ri);
P['OB_Pipe_PressureWorking'] = svg(`
  ${ringX(56, 56, 34, 27)}
  ${[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return arrow(n(56 + 7 * c), n(56 + 7 * s), n(56 + 24 * c), n(56 + 24 * s), 'hl thin', .2 + i * .06, 'a-fade'); }).join('')}
  ${tok(127, 59.3, '1035 kPa', 'hl', 1)}
`);
P['OB_Utility_PipeClass'] = svg(`
  ${C('hl fill-hl a-flash', 54, 52, 34, .2)}${C('hl surf', 54, 52, 28)}
  ${dimH(20, 88, 98, { ext1: [52, 102], ext2: [52, 102], d: .5 })}
  ${dimH(82, 88, 52, { d: .8 })}
  ${tok(128, 55.3, 'DR 35', 'hl', 1.2)}
`);
P['Size / Diameter'] = svg(`
  ${ringX(54, 56, 34, 28)}
  ${dimH(26, 82, 56, { d: .2 })}
  ${tok(128, 59.3, 'DN 50', 'hl', 1)}
`);
P['Fluid Type'] = svg(`
  ${tube('M6,62H154', 'w20', true)}
  ${arrow(26, 62, 134, 62, 'hl', .3)}
  ${G('a-pop', .8, snow(46, 28, 6, 'hl thin'))}${drop(66, 28, 'hl', .9)}
  ${tok(98, 31.3, '30 %', 'hl', 1.1)}
`);
P['Slope'] = svg(`
  ${tube('M10,30L150,51', 'w12', true)}
  ${arrow(52, 36.3, 112, 45.3, 'hl thin', .2)}
  ${L('thin dash', 'M40,66H140')}
  ${L('fill-hl a-fade', 'M40,66H120V78Z', .5)}${dr('hl', 'M40,66L120,78V66', .5)}
  ${tok(134, 86, '2 %', 'hl', 1.1)}
`);
// long section of a pipe run: invert = inside bottom of the pipe, at each end
const off = (x1, y1, x2, y2, o) => { const l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l, ny = (x2 - x1) / l; return `M${n(x1 + nx * o)},${n(y1 + ny * o)}L${n(x2 + nx * o)},${n(y2 + ny * o)}`; };
P['Invert Elevation'] = svg(`
  ${L('wall', off(20, 30, 140, 44, -10) + off(20, 30, 140, 44, 10) + 'M21.2,20.1L18.8,39.9M141.2,34.1L138.8,53.9')}
  ${L('thin', off(20, 30, 140, 44, -7.5))}
  ${dr('hl', off(20, 30, 140, 44, 7.5), .2)}
  ${C('fill-acc a-pop', 19.1, 37.5, 2.4, .7)}${C('fill-acc a-pop', 139.1, 51.5, 2.4, .9)}
  ${L('ext a-fade', 'M19.1,40V68M139.1,54V78', 1)}
  ${elevTag(24, 75, '96.120', 1.1)}${elevTag(134, 85, '', 1.3)}
`);
P['OB_Utility_BeddingClass'] = svg(`
  ${L('wall', 'M6,22H46M114,22H154')}${hatch(6, 22, 40, 5, 6)}${hatch(114, 22, 40, 5, 6)}
  ${L('thin', 'M46,22V102H114V22')}
  ${R('fill-hl a-growy o-b', 46.6, 72, 66.8, 29.4, .2)}${gran(48, 74, 64, 26, 6)}
  ${C('cut', 80, 70, 18)}${C('wall surf', 80, 70, 14.5)}
  ${dr('hl', 'M46.6,72H62M98,72H113.4', .8)}
  ${tok(134, 90, 'B', 'hl', 1.2)}${L('ext a-fade', 'M128,87H110', 1.2)}
`);
P['OB_Utility_DepthCover'] = svg(`
  ${ground(22)}
  ${C('cut', 60, 86, 18)}${C('wall surf', 60, 86, 14.5)}
  ${C('fill-acc a-pop', 60, 68, 2.2, .2)}
  ${dimV(104, 22, 68, { ext2: [62, 109], text: '1800', d: .3 })}
`);
P['OB_Utility_StructureFromTo'] = svg(`
  ${L('thin', 'M26,38V10M34,38V10M134,62V102M126,62V102')}
  ${L('wall', 'M42,45.5H118M42,54.5H118')}
  ${C('wall surf', 30, 50, 13)}${C('thin', 30, 50, 8.5)}${C('wall surf', 130, 50, 13)}${C('thin', 130, 50, 8.5)}
  ${arrow(46, 50, 114, 50, 'hl', .3)}
  ${tok(30, 82, 'MH-12', 'hl', .2)}${tok(130, 30, 'MH-13', 'hl', 1)}
`);
P['OB_Utility_ServiceType'] = svg(`
  ${L('wall', 'M6,38H56M80,38V32H154')}${hatch(6, 38, 50, 5, 6)}${hatch(80, 32, 74, 5, 6)}
  ${L('wall heavy dash', 'M57,38.5H79')}${L('wall', 'M56,38V72H80V38')}
  ${C('thin', 26, 62, 4.5)}${C('thin', 112, 64, 6)}${C('thin', 138, 84, 8)}
  ${drop(62, 12, 'hl thin', .1)}${drop(72, 18, 'hl thin', .25)}${drop(66, 28, 'hl thin', .4)}
  ${dr('hl', 'M68,72V82', .7)}
  ${C('hl fill-hl a-flash', 68, 92, 10.5, .9)}
`);
const culvert = () => L('wall', 'M6,18H154') + hatch(6, 18, 148, 5, 6) + cut(36, 30, 88, 70) + R('wall surf', 46, 40, 68, 50) +
  L('thin', 'M46,82q4.25,-3 8.5,0t8.5,0t8.5,0t8.5,0t8.5,0t8.5,0t8.5,0t8.5,0');
P['OB_Culvert_DepthClear'] = svg(`
  ${culvert()}
  ${dimV(66, 40, 90, { text: '1800', d: .2 })}
`);
P['OB_Culvert_WidthInternal'] = svg(`
  ${culvert()}
  ${dimH(46, 114, 64, { text: '2400', ty: 58, d: .2 })}
`);

/* =====================================================================
   MANHOLES / CHAMBERS
   ===================================================================== */
function mh(c, o = {}) {
  return (o.noPipes ? '' : tube(`M${c - 50},88H${c - 24}`, 'w12') + tube(`M${c + 24},88H${c + 50}`, 'w12')) +
    L('wall', `M6,26H${c - 13}M${c + 13},26H154`) + hatch(6, 26, c - 19, 5, 6) + hatch(c + 13, 26, 141 - c, 5, 6) +
    cut(c - 28, 40, 6, 58) + cut(c + 22, 40, 6, 58) + cut(c - 28, 98, 56, 6) +
    L('cut', `M${c - 28},40V34H${c - 10}V40Z`) + L('cut', `M${c + 28},40V34H${c + 10}V40Z`) +
    L('cut', `M${c - 13},34V26H${c - 10}V34Z`) + L('cut', `M${c + 13},34V26H${c + 10}V34Z`) +
    L('wall heavy', `M${c - 10},27.5H${c + 10}`) +
    L('thin', `M${c - 22},92.8H${c + 22}`);
}
P['OB_Chamber_Depth'] = svg(`
  ${mh(50)}
  ${C('fill-acc a-pop', 50, 26, 2.2, .1)}${C('fill-acc a-pop', 50, 92.8, 2.2, .2)}
  ${dimV(116, 26, 92.8, { ext1: [64, 121], ext2: [52, 121], text: '3.4 m', d: .3 })}
`);
P['OB_Chamber_ElevationInvert'] = svg(`
  ${mh(50)}
  ${dr('hl', 'M28,92.8H72', .2)}
  ${C('fill-acc a-pop', 28, 92.8, 2.2, .6)}${C('fill-acc a-pop', 72, 92.8, 2.2, .7)}${C('fill-acc a-pop', 50, 92.8, 2.2, .5)}
  ${L('ext a-fade', 'M72,92.8H114', .8)}
  ${elevTag(124, 92.8, '97.820', .9, true)}
`);
P['OB_Chamber_ElevationRim'] = svg(`
  ${mh(50)}
  ${dr('hl', 'M37,26H63', .2)}${C('fill-acc a-pop', 50, 26, 2.2, .5)}
  ${elevTag(120, 26, '101.250', .7, true)}
`);
P['OB_Chamber_CoverFrame'] = svg(`
  ${mh(80)}
  ${G('a-flash', .2, L('hl fill-hl', 'M67,34V25H70V34ZM93,34V25H90V34Z') + R('hl fill-hl', 70, 25, 20, 4.5))}
  ${C('hl a-pop', 80, 29, 20, .7)}
  ${arrow(80, 0, 80, 20, 'thin', null, '')}
`);
P['OB_Chamber_DropStructure'] = svg(`
  ${tube('M6,54H56', 'w12')}${tube('M108,88H134', 'w12')}
  ${tube('M42,60V88H58', 'w12', true, true)}
  ${mh(84, { noPipes: true })}
  ${arrow(42, 58, 42, 80, 'hl thin', .5, 'a-fade')}
  ${check(134, 56, 1.1)}
`);
P['OB_Chamber_Steps'] = svg(`
  ${mh(80)}
  ${[46, 54, 62, 70, 78, 86].map((y, i) => L('hl a-fade', `M102,${y}H94`, .2 + i * .12)).join('')}
  ${check(136, 58, 1.2)}
`);
const chPlan = () => tube('M4,56H28', 'w12') + tube('M104,56H114', 'w12') + cut(26, 30, 80, 52) + R('wall surf', 34, 38, 64, 36) + C('thin dash', 66, 56, 11);
P['OB_Chamber_LengthDiameter'] = svg(`
  ${chPlan()}
  ${dimH(34, 98, 98, { ext1: [76, 102], ext2: [76, 102], text: '1200', ty: 93, d: .2 })}
`);
P['OB_Chamber_Width'] = svg(`
  ${chPlan()}
  ${dimV(124, 38, 74, { ext1: [100, 129], ext2: [100, 129], text: '1200', d: .2 })}
`);

/* =====================================================================
   ROADS, PAVING, PARKING
   ===================================================================== */
P['OB_Pavement_SlopeCross'] = svg(`
  ${L('cut', 'M14,60L80,48L146,60V68L80,56L14,68Z')}
  ${L('thin', 'M6,78L80,64.5L154,78')}
  ${L('thin dash', 'M80,26V86')}
  ${L('ext a-fade', 'M80,48H146V60', .2)}
  ${dr('hl', 'M80,48L146,60', .4)}
  ${drop(100, 42, 'hl thin', .9)}${arrow(108, 44, 128, 47.6, 'hl thin', 1)}
  ${tok(124, 34, '2 %', 'hl', 1.3)}
`);
P['OB_Pavement_CurbType'] = svg(`
  ${cut(6, 74, 64, 8)}${L('thin', 'M6,92H70')}
  ${L('cut', 'M70,74H92L95,52H110V98H70Z')}
  ${cut(110, 52, 44, 7)}${L('thin', 'M110,68H154')}
  ${dr('hl', 'M70,74H92L95,52H110', .2)}
  ${dimV(48, 52, 74, { ext1: [44, 95], text: '150', d: .7 })}
`);
P['OB_Road_LaneWidth'] = svg(`
  ${R('sunk', 30, 4, 100, 104)}
  ${R('fill-hl a-growx o-l', 80, 4, 40, 104, .2)}
  ${L('wall', 'M30,4V108M130,4V108')}${L('thin', 'M40,4V108M120,4V108')}${L('thin dash', 'M80,4V108')}
  ${R('wall surf', 52, 62, 16, 30, null, 4)}${L('thin', 'M54,70H66M54,84H66')}
  ${dimH(80, 120, 48, { text: '3.5 m', ty: 42, tcls: 'bare', d: .6 })}
`);
const layers = (x, w) => R('cut', x, 26, w, 7) + R('cut', x, 33, w, 10) + R('wall surf', x, 43, w, 20) + gran(x + 1, 45, w - 2, 17, 7) +
  R('wall surf', x, 63, w, 22) + gran(x + 1, 65, w - 2, 19, 10) + L('wall', `M${x - 4},85H${x + w + 4}`) + hatch(x - 4, 85, w + 8, 6, 6);
P['OB_PavementLayer_Function'] = svg(`
  ${layers(14, 104)}
  ${R('hl fill-hl a-flash', 14, 26, 104, 7, .3)}
  ${L('thin', 'M124,38H132M124,53H132M124,74H132')}
  ${L('hl a-fade', 'M124,29.5H140', .6)}${C('fill-acc a-pop', 142, 29.5, 2.4, .8)}
`);
P['OB_PavementLayer_MixSpecification'] = svg(`
  ${layers(10, 78)}
  ${R('hl fill-hl a-flash', 10, 26, 78, 7, .2)}
  ${L('ext a-fade', 'M70,26L106,16M70,33L108,62', .5)}
  ${G('a-pop', .7, C('hl surf', 126, 40, 25) + L('thin sunk', 'M110,34l7,-5l6,4l-2,7l-8,1zM128,24l8,-2l5,6l-6,5l-7,-3zM126,42l9,-2l6,6l-5,7l-9,-2zM111,48l8,-1l3,7l-6,5l-6,-4zM139,38l6,2l-1,7l-5,-2z'))}
  ${tok(124, 82, 'PG 58-28', 'hl', 1.2)}
`);
P['OB_Pavement_Type'] = svg(`
  ${layers(26, 108)}
  ${C('wall surf', 80, 14.4, 11)}${C('thin', 80, 14.4, 4)}
  ${L('fill-hl a-growy o-t', 'M73,26H87L112,85H48Z', .3)}
  ${L('hl thin dash a-fade', 'M73,26L48,85M87,26L112,85', .5)}
  ${arrow(80, 30, 80, 46, 'hl', .9, 'a-fade')}
  ${dr('hl', 'M26,26H134', .2)}
`);
P['OB_Pavement_Marking'] = svg(`
  ${R('sunk', 6, 22, 148, 70)}${L('wall', 'M6,22H154M6,92H154')}
  ${[8, 64, 120].map((x, i) => R('hl fill-hl a-growx o-l', x, 50, 32, 14, .2 + i * .2)).join('')}
  ${dimV(52, 50, 64, { ext1: [42, 57], ext2: [42, 57], d: .9 })}
  ${tok(52, 40, '100', 'hl', 1.3)}
`);
P['OB_Parking_StallCount'] = svg(`
  ${R('wall sunk', 8, 8, 144, 96)}
  ${[...Array(8)].map((_, i) => L('hl thin a-fade', `M${24 + 16 * i},8V36M${24 + 16 * i},76V104`, .2 + i * .08)).join('')}
  ${L('hl thin a-fade', 'M8,36H24M136,36H152M8,76H24M136,76H152', .2)}
  ${[28, 60, 108].map(x => R('thin surf', x, 12, 8, 20, null, 2.5)).join('')}${[44, 92, 124].map(x => R('thin surf', x, 80, 8, 20, null, 2.5)).join('')}
  ${tok(80, 59.5, '84', 'hl', 1)}
`);
P['OB_Parking_Use'] = svg(`
  ${L('wall', 'M8,24H152')}
  ${R('fill-hl a-growy o-t', 67, 24, 26, 66, .2)}
  ${L('thin', [15, 41, 67, 93, 119, 145].map(x => `M${x},24V90`).join(''))}
  ${hatch(93, 24, 26, 66, 7)}
  ${R('thin surf', 20, 34, 16, 34, null, 4)}
  ${G('a-pop', .7, R('hl surf', 75, 8, 10, 16, null, 2) + L('hl thin', 'M81.5,11l-3,5h4l-3,5'))}
  ${dr('hl thin', 'M80,24V40', 1)}
  ${tok(80, 62, 'EV', 'hl bare', 1.2)}
`);
const carPlan = (x, y) => R('wall surf', x, y, 30, 15, null, 4.5) + L('thin', `M${x + 9},${y + 2.5}V${y + 12.5}M${x + 21},${y + 2.5}V${y + 12.5}`);
P['OB_Road_SpeedGeometricDesign'] = svg(`
  ${R('sunk', 6, 60, 148, 40)}${L('wall', 'M6,60H154M6,100H154')}${L('thin dash', 'M6,80H154')}
  ${carPlan(14, 82.5)}
  ${arrow(54, 90, 144, 90, 'hl', .3)}${L('hl thin a-fade', 'M52,85H74M52,95H74', .5)}
  ${sign(112, 20, '80', .8)}
`);
P['OB_Pavement_RoughnessHandover'] = svg(`
  ${L('thin dash', 'M6,90H154')}
  ${dr('hl', 'M6,88C16,82 24,93 34,87S50,82 60,89S78,84 90,88S108,93 118,86S140,84 154,89', .2)}
  ${C('wall surf', 62, 79.5, 9)}${C('thin', 62, 79.5, 2.5)}
  ${L('wall', 'M62,70.5V66l-5,-2.5l10,-5l-10,-5l10,-5l-5,-2.5V42')}
  ${R('wall surf', 46, 24, 32, 18, null, 2)}
  ${dbl(34, 22, 34, 44, 'hl', .9)}
  ${tok(120, 40, '1.2 m/km', 'hl', 1.3)}
`);
P['OB_RoadBarrier_SystemTestLevel'] = svg(`
  ${ground(84)}
  ${R('wall surf', 96, 38, 7, 64)}${R('wall surf', 86, 42, 10, 17)}
  ${dr('hl', 'M86,42C77,42 77,50.5 83,50.5C77,50.5 77,59 86,59', .2)}
  ${L('wall surf', 'M10,78V62Q10,58 14,57L20,46H44L50,57Q54,58 54,62V78Z')}${L('thin', 'M22,49H42L46,57H18Z')}${R('solid', 13, 78, 8, 6, null, 1.5)}${R('solid', 43, 78, 8, 6, null, 1.5)}
  ${arrow(58, 50, 76, 50, 'hl', .7)}
  ${tok(132, 40, 'TL-3', 'hl', 1.2)}
`);
const grPosts = xs => xs.map(x => R('wall surf', x - 2.5, 42, 5, 42)).join('');
const grRail = (x1, x2) => R('wall surf', x1, 46, x2 - x1, 12) + L('thin', `M${x1},52H${x2}`);
P['OB_RoadBarrier_PostSpacing'] = svg(`
  ${ground(84)}${grPosts([20, 60, 100, 140])}${grRail(6, 154)}
  ${L('thin dash', 'M60,34V42M100,34V42')}
  ${dimH(60, 100, 26, { ext1: [38, 21], ext2: [38, 21], text: '1905', ty: 20, d: .2 })}
`);
P['OB_RoadBarrier_EndTerminal'] = svg(`
  ${ground(84)}${grPosts([76, 108, 140])}${R('wall surf', 41.5, 42, 5, 42)}${grRail(26, 154)}
  ${R('hl a-fade', 26, 46, 50, 12, .2)}
  ${R('hl fill-hl a-flash', 10, 38, 16, 28, .4, 2.5)}
  ${L('hl thin a-fade', 'M44,84V72M40,72H48', .8)}
`);
P['OB_RoadBarrier_TransitionSection'] = svg(`
  ${ground(84)}${grPosts([14, 42, 64, 76, 88, 100])}${grRail(6, 60)}
  ${cut(110, 36, 46, 48)}
  ${L('hl fill-hl a-flash', 'M60,46L78,40H114V62H78L60,58Z', .2)}${L('hl thin a-fade', 'M60,52L78,47.3H114M78,54.6H114', .5)}
  ${check(30, 22, 1.2)}
`);
P['OB_RoadBarrier_Moveable'] = svg(`
  ${ground(92)}
  ${L('thin dash', 'M94,92V86L106,74L110,38H118L122,74L134,86V92')}
  ${L('cut', 'M50,92V86L62,74L66,38H74L78,74L90,86V92Z')}
  ${arrow(70, 32, 70, 10, 'hl', .3, 'a-rise')}
  ${dbl(14, 62, 46, 62, 'hl', .7)}
  ${check(138, 24, 1.3)}
`);

/* =====================================================================
   RAILWAY TRACK (cross-section unless noted)
   ===================================================================== */
const railP = (c, y) => `M${c - 4},${y}h8v4h-2.5v6h4.5v4h-12v-4h4.5v-6h-2.5z`;
const BALLAST = 'M8,92L28,62H132L152,92Z';
function trackX(o = {}) {
  return ground(92) + L('wall sunk', BALLAST) + (o.under || '') + gran(20, 72, 120, 18, 9) +
    R(o.tie || 'wall surf', 26, 58, 108, 10, o.tie ? .2 : null) + L('wall solid', railP(46, 44)) + L('wall solid', railP(114, 44));
}
P['OB_Track_Gauge'] = svg(`
  ${trackX()}
  ${dimH(50, 110, 26, { ext1: [47, 21], ext2: [47, 21], text: '1435', ty: 20, d: .2 })}
`);
P['OB_Track_BallastDepth'] = svg(`
  ${trackX({ under: R('fill-hl a-growy o-t', 26, 68, 108, 24, .2) })}
  ${dimV(80, 68, 92, { text: '300', d: .5 })}
`);
P['OB_Track_Ballasted'] = svg(`
  ${trackX({ under: L('hl fill-hl a-flash', BALLAST, .2) })}
  ${check(138, 30, 1.1)}
`);
P['OB_Track_TieType'] = svg(`
  ${trackX({ tie: 'hl fill-hl a-flash' })}
  ${L('hl thin a-fade', 'M80,58V40', .7)}${C('fill-acc a-pop', 80, 38, 2.4, .8)}
`);
P['OB_Track_Cant'] = svg(`
  ${ground(96)}${L('wall sunk', 'M6,96L24,68L136,50L154,96Z')}${gran(24, 78, 112, 16, 9)}
  <g transform="rotate(-9 46 44)">${R('wall surf', 26, 58, 108, 10)}${L('wall solid', railP(46, 44))}${L('wall solid', railP(114, 44))}</g>
  ${dimV(142, 33.4, 44, { ext1: [113, 147], ext2: [46, 147], text: '75', d: .3 })}
`);
const bigRail = (c, y) => `M${c - 13},${y + 2}Q${c - 13},${y} ${c - 10},${y}H${c + 10}Q${c + 13},${y} ${c + 13},${y + 2}V${y + 10}Q${c + 13},${y + 13} ${c + 5},${y + 15}L${c + 4},${y + 38}Q${c + 6},${y + 44} ${c + 26},${y + 47}V${y + 52}H${c - 26}V${y + 47}Q${c - 6},${y + 44} ${c - 4},${y + 38}L${c - 5},${y + 15}Q${c - 13},${y + 13} ${c - 13},${y + 10}Z`;
P['OB_Track_RailSection'] = svg(`
  ${L('thin dash', 'M52,14V98')}
  ${L('fill-hl a-fade', bigRail(52, 30), .8)}${dr('hl slow', bigRail(52, 30), .2)}
  ${tok(122, 59.3, '115RE', 'hl', 1.3)}
`);
P['OB_Track_FasteningSystem'] = svg(`
  ${cut(10, 73, 140, 26)}
  ${R('wall surf', 36, 68, 88, 5)}
  ${L('cut', bigRail(80, 16))}
  ${R('wall surf', 40, 61, 7, 7)}${R('wall surf', 113, 61, 7, 7)}
  ${L('hl a-flash', 'M44,61C40,48 56,48 57,57C58,62 63,61 66,60', .3)}${L('hl a-flash', 'M116,61C120,48 104,48 103,57C102,62 97,61 94,60', .5)}
  ${C('hl a-pop', 52, 58, 13, .9)}${C('hl a-pop', 108, 58, 13, 1.1)}
`);
P['OB_Track_ContinuousWeldedRail'] = svg(`
  ${R('wall sunk', 6, 82, 148, 16)}${gran(8, 84, 144, 13, 9)}
  ${[14, 40, 66, 92, 118].map(x => lumber(x, 68, 14, 14)).join('')}${lumber(144, 68, 10, 14)}
  ${R('wall surf', 6, 48, 148, 20)}${L('thin', 'M6,54H154M6,63.5H154')}
  ${G('a-flash', .3, R('hl fill-hl', 77, 46.5, 6, 23, null, 1.5))}
  ${dr('hl', 'M6,48H154', .6)}
  ${check(128, 24, 1.3)}
`);
P['OB_Track_TieSpacing'] = svg(`
  ${[28, 62, 96, 130].map(x => R('wall surf', x - 5, 40, 10, 52)).join('')}
  ${L('wall heavy', 'M6,52H154M6,80H154')}
  ${L('thin dash', 'M62,34V98M96,34V98')}
  ${dimH(62, 96, 24, { ext1: [38, 19], ext2: [38, 19], text: '610', ty: 18, d: .2 })}
`);
P['OB_Track_SpeedLineMax'] = svg(`
  ${trackPlan(84, 6, 154)}
  ${arrow(18, 64, 140, 64, 'hl', .3)}
  ${sign(112, 22, '80', .8)}
`);

/* ---- turnouts (plan): main straight, diverging route curving to the left of travel ---- */
const TOC = [40, -154];
const toBG = (o = {}) => { let t = ''; for (let x = 10; x < 154; x += 10) t += `M${x},57V75`; return L('thin', t) + L('wall', 'M6,62H154M6,70H154') + L(o.div || 'wall', arc(40, -154, 216, 61, 90) + arc(40, -154, 224, 62, 90), o.dd); };
const DIVC = 'M40,66A220,220 0 0 0 143.3,40.2';
P['OB_Turnout_RadiusDiverging'] = svg(`
  ${toBG()}
  ${dr('hl', DIVC, .2)}
  ${arrow(99.5, 10, 115.2, 52.7, 'hl thin', .8, 'a-fade')}
  ${tok(60, 30, 'R 190 m', 'hl', 1.2)}
`);
P['OB_Turnout_SpeedDivergingMax'] = svg(`
  ${toBG()}
  ${dr('hl', DIVC, .2)}${arrow(136.4, 43.6, 143.3, 40.2, 'hl', .8, 'a-fade')}
  ${sign(40, 24, '40', .9)}
`);
P['OB_Turnout_Hand'] = svg(`
  ${toBG({ div: 'hl a-fade', dd: .3 })}
  ${arrow(8, 88, 36, 88, 'thin', null, '')}
  ${dr('hl thin', 'M44,88Q92,88 122,70', .6)}${arrow(116, 73.4, 124, 68.6, 'hl thin', 1.1, 'a-fade')}
  ${L('thin dash', 'M44,88H124')}
`);
P['OB_Turnout_PointMachineCount'] = svg(`
  ${toBG()}
  ${G('a-pop', .3, R('hl fill-hl', 36, 84, 16, 10, null, 2) + L('hl', 'M44,84V62'))}
  ${G('a-pop', .6, R('hl fill-hl', 62, 84, 16, 10, null, 2) + L('hl', 'M70,84V63'))}
  ${tok(96, 93, '2', 'hl', 1.1)}
`);
P['OB_Turnout_SwitchHeater'] = svg(`
  ${toBG()}
  ${dr('hl', 'M40,59.5H78', .2)}${dr('hl', 'M40,72.5H78', .35)}
  ${[46, 58, 70].map((x, i) => L('fire thin a-rise', `M${x},54q-3,-3.5 0,-7t0,-7`, .7 + i * .12)).join('')}
  ${snow(18, 30, 6, 'thin')}
  ${tok(110, 94, '2×1.5 kW', 'hl', 1.2)}
`);
P['OB_Turnout_Type'] = svg(`
  ${toBG()}
  ${L('fill-acc a-fade', 'M99.5,62H122L121,54.5Z', .3)}
  ${C('hl a-pop', 104, 60, 14, .5)}
  ${tok(104, 96, '#10', 'hl', 1)}
`);

/* ---- signals, overhead contact system, platforms ---- */
const signal = (x, o = {}) => L(o.mast || 'wall', `M${x},96V58M${x - 5},96H${x + 5}`) + R((o.head || 'wall') + ' surf', x - 9, 14, 18, 44, null, 6) +
  [24, 36, 48].map((y, i) => C(o.lamp || 'thin', x, y, 4.2, o.ld != null ? o.ld + i * .25 : null)).join('');
const loco = () => L('wall surf', 'M8,90V64Q8,56 16,56H48L58,72V90Z') + L('thin', 'M34,60H46L52,71H34Z') + C('wall surf', 20, 92, 4) + C('wall surf', 46, 92, 4);
P['OB_RailSignal_AspectCount'] = svg(`
  ${ground(96)}${signal(66, { lamp: 'hl fill-hl a-pop', ld: .2 })}
  ${L('ext a-fade', 'M77,24H90M77,36H90M77,48H90M90,24V48', .9)}
  ${tok(104, 39.3, '3', 'hl', 1.2)}
`);
P['OB_RailSignal_Type'] = svg(`
  ${ground(96)}
  ${G('a-flash', .2, signal(80, { mast: 'hl', head: 'hl fill-hl', lamp: 'hl surf' }))}
  ${C('fill-acc a-pop', 80, 24, 4.2, .8)}
  ${L('hl thin a-fade', 'M89,20H98M89,32H98M89,44H98', 1)}
`);
P['OB_RailSignal_SpeedOnApproach'] = svg(`
  ${ground(96)}${loco()}${signal(136)}
  ${arrow(64, 80, 118, 80, 'hl', .3)}
  ${sign(90, 28, '70', .8)}
`);
P['OB_RailSignal_DistanceSightingRequired'] = svg(`
  <g transform="translate(0,-10)">${ground(96)}${loco()}${signal(136, { lamp: 'thin' })}</g>
  ${C('fill-acc a-pop', 50, 52, 2.2, .1)}${C('fill-acc a-pop', 136, 26, 4.2, .9)}
  ${L('hl thin dash a-fade', 'M53,51L131,27.5', .5)}
  ${dimH(50, 136, 102, { ext1: [56, 106], ext2: [88, 106], text: '250 m', ty: 99, d: .2 })}
`);
const ocs = (o = {}) => ground(98) + R('wall surf', 64, 90, 60, 5) + R('solid', 74, 84, 4, 6) + R('solid', 110, 84, 4, 6) +
  R((o.pole || 'wall') + ' surf', 24, 8, 6, 90, o.pd) + L('wall heavy', 'M30,22h5M30,56h5') +
  L(o.arm || 'wall', 'M35,22L96,26M35,56L96,26M56,46L93,53', o.ad) + L('thin', 'M95.5,26V52') + C('solid', 96, 25, 1.8) + C('solid', 94, 53.5, 1.8);
P['OB_Catenary_SupportType'] = svg(`
  ${ocs({ pole: 'hl fill-hl a-fade', pd: .2, arm: 'hl a-flash', ad: .5 })}
`);
P['OB_Catenary_PoleStrength'] = svg(`
  ${ocs({ pole: 'hl fill-hl a-fade', pd: .2 })}
  ${arrow(2, 22, 21, 22, 'hl', .5)}
  ${arcArrow(27, 96, 15, -78, -8, 'hl', .9)}
  ${tok(64, 76, '60 kN·m', 'hl', 1.4)}
`);
P['OB_Platform_Length'] = svg(`
  ${trackPlan(92, 6, 154)}
  ${R('wall sunk', 20, 50, 120, 28)}${L('thin dash', 'M20,73H140')}${R('thin surf', 62, 55, 36, 10)}
  ${dr('hl', 'M20,78H140', .2)}
  ${dimH(20, 140, 32, { ext1: [48, 27], ext2: [48, 27], text: '120 m', ty: 26, d: .4 })}
`);

/* =====================================================================
   BRIDGES
   ===================================================================== */
P['OB_Bridge_LoadLiveDesignCode'] = svg(`
  ${L('thin', 'M24,98q4.6,-3 9.2,0t9.2,0t9.2,0t9.2,0M96,98q4.6,-3 9.2,0t9.2,0t9.2,0t9.2,0')}
  ${cut(6, 52, 16, 54)}${cut(138, 52, 16, 54)}${R('wall surf', 76, 60, 8, 46)}
  ${R('wall surf', 6, 46, 148, 6)}${R('wall surf', 20, 52, 120, 8)}
  ${[[40, 9], [55.2, 15], [60.4, 15], [88, 21], [116, 18]].map((a, i) => arrow(a[0], 44 - a[1], a[0], 44, 'hl thin', .2 + i * .12, 'a-fade')).join('')}
  ${L('hl a-fade', 'M36,22H120', .1)}
  ${tok(80, 13, 'CL-625', 'hl', 1.1)}
`);
// bearing between girder and pier cap, seen along the bridge (side of the girder) or across it (girder cut)
function bearing(o = {}) {
  const top = R('wall surf', 56, 36, 48, 4) + (o.cross ? L('cut', 'M52,36V28H75V4H85V28H108V36Z') : R('wall surf', 8 - (o.shift || 0), 22, 144, 14) + L('thin', `M${8 - (o.shift || 0)},30h144`));
  return cut(40, 60, 80, 46) + R('wall surf', 56, 56, 48, 4) + R('wall surf', 62, 40, 36, 16) + L('thin', 'M62,44H98M62,48H98M62,52H98') +
    (o.shift ? `<g transform="translate(${o.shift},0)">${top}</g>` : top);
}
P['OB_BridgeBearing_DisplacementAccommodated'] = svg(`
  ${bearing()}
  ${dr('hl', 'M56,40H104', .2)}
  ${arrow(52, 48, 28, 48, 'hl', .5, 'a-fade')}${arrow(108, 48, 132, 48, 'hl', .5, 'a-fade')}
  ${check(140, 84, 1.1)}
`);
P['OB_BridgeBearing_RotationAccommodated'] = svg(`
  ${bearing()}
  ${arcArrow(80, 48, 38, -118, -62, 'hl', .3, true)}
  ${C('fill-acc a-pop', 80, 48, 2.4, .2)}
  ${check(140, 84, 1.1)}
`);
P['OB_BridgeBearing_MovementLongitudinalDesign'] = svg(`
  ${bearing()}
  ${L('thin dash', 'M80,4V60')}
  ${dimH(56, 80, 14, { ext1: [20, 9], ext2: [20, 9], text: '75', ty: 9, d: .2 })}${dimH(80, 104, 14, { ext2: [20, 9], text: '75', ty: 9, d: .5 })}
  ${dbl(112, 46, 140, 46, 'hl thin', .9)}
`);
P['OB_BridgeBearing_MovementTransverseDesign'] = svg(`
  ${bearing({ cross: true })}
  ${dimH(66, 80, 14, { ext1: [20, 9], ext2: [20, 9], text: '10', tx: 52, ty: 17.3, d: .2 })}${dimH(80, 94, 14, { ext2: [20, 9], text: '10', tx: 108, ty: 17.3, d: .5 })}
  ${dbl(114, 46, 140, 46, 'hl thin', .9)}
`);
P['OB_BridgeBearing_CapacityVertical'] = svg(`
  ${bearing()}
  ${R('fill-hl a-flash', 62.6, 40.6, 34.8, 14.8, .6)}
  ${arrow(80, 2, 80, 38, 'hl', .2, 'a-fade')}
  ${tok(120, 13, '3500 kN', 'hl', 1)}
`);
P['OB_BridgeBearing_SettingTemperaturePreset'] = svg(`
  ${bearing({ shift: 10 })}
  ${L('thin dash', 'M80,6V60M90,6V36')}
  ${dimH(80, 90, 14, { ext1: [20, 9], ext2: [20, 9], text: '12', tx: 66, ty: 17.3, d: .2 })}
  ${thermo(138, 44, 30, .7)}
  ${tok(138, 100, '15 °C', 'hl', 1.3)}
`);
P['OB_Bridge_Prestressing'] = svg(`
  ${L('cut', 'M34,12H106V20L76,30V68L96,78V98H44V78L64,68V30L34,20Z')}
  ${[86, 92].map((y, j) => [50, 56, 62, 68, 74, 80, 86, 90].map((x, i) => C('fill-acc a-pop', x, y, 1.7, .2 + (i + j * 8) * .04)).join('')).join('')}
  ${C('hl a-pop', 90, 92, 5, 1)}${L('ext a-fade', 'M95,92H110', 1)}
  ${tok(132, 95.3, 'Ø 15.2', 'hl', 1.2)}
`);
P['OB_Bridge_ScourProtection'] = svg(`
  ${L('thin', 'M6,36q4.4,-3 8.8,0t8.8,0t8.8,0t8.8,0t8.8,0t8.8,0t8.8,0M92,36q4.4,-3 8.8,0t8.8,0t8.8,0t8.8,0t8.8,0t8.8,0t8.8,0')}
  ${R('wall surf', 44, 4, 72, 7)}${cut(70, 11, 20, 95)}
  ${L('wall', 'M6,72H70M90,72H154')}
  ${L('hl thin dash a-fade', 'M32,72Q60,74 68,96M112,72Q98,74 92,96', .9)}
  ${[42, 50, 58, 65, 95, 102, 109].map((x, i) => C('hl fill-hl a-pop', x, 68.5 - (i % 2), 3.6, .2 + i * .07)).join('')}
  ${dimV(118, 72, 96, { ext2: [94, 123], text: '2.5 m', d: 1.1 })}
`);
P['OB_Bridge_WearingSurfaceWaterproofing'] = svg(`
  ${cut(8, 58, 124, 38)}${L('cut', 'M8,58V22H20L28,58Z')}
  ${R('fill-hl a-growx o-l', 28, 42, 104, 14, .5)}${gran(29, 43, 102, 12, 6)}${L('hl thin a-fade', 'M28,42H132', .5)}
  ${dr('hl', 'M27,57H132', .2)}
  ${dimV(140, 42, 56, { ext1: [133, 145], ext2: [133, 145], text: '90', tx: 145.5, ty: 37, d: .9 })}
`);

/* =====================================================================
   TUNNELS
   ===================================================================== */
const sector = (cx, cy, r1, r2, a0, a1) => { const p = (r, a) => `${n(cx + r * Math.cos(a * Math.PI / 180))},${n(cy + r * Math.sin(a * Math.PI / 180))}`; return `M${p(r2, a0)}A${r2},${r2} 0 0 1 ${p(r2, a1)}L${p(r1, a1)}A${r1},${r1} 0 0 0 ${p(r1, a0)}Z`; };
P['OB_Tunnel_DiameterInternal'] = svg(`
  ${ringX(64, 56, 47, 40)}${L('thin', 'M31,78.6H97')}
  ${dimH(24, 104, 54, { text: '5800', ty: 48, d: .2 })}
`);
P['OB_Tunnel_LiningThickness'] = svg(`
  ${ringX(64, 56, 48, 37)}${L('thin', 'M34,78H94')}
  ${L('hl fill-hl a-flash', sector(64, 56, 37, 48, -20, 20), .2)}
  ${dimH(101, 112, 56, { d: .6 })}
  ${tok(136, 59.3, '300', 'hl', 1.1)}
`);
P['OB_Tunnel_RingSegmentType'] = svg(`
  ${ringX(64, 56, 48, 40)}
  ${L('wall', [-80, -23.3, 33.3, 90, 146.7, 203.3, 260].map(a => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return `M${n(64 + 40 * c)},${n(56 + 40 * s)}L${n(64 + 48 * c)},${n(56 + 48 * s)}`; }).join(''))}
  ${L('hl fill-hl a-flash', sector(64, 56, 40, 48, -100, -80), .3)}
  ${tok(64, 59.3, '6+1', 'hl', .9)}
`);
P['OB_Tunnel_GasketWaterproofing'] = svg(`
  ${cut(10, 36, 69, 58)}${cut(81, 36, 69, 58)}
  ${drop(72, 12, 'hl thin', .1)}${drop(86, 16, 'hl thin', .2)}${drop(80, 26, 'hl thin', .3)}
  ${dr('hl thin', 'M80,36V45', .5)}
  ${G('a-pop', .7, R('fill-acc', 73, 45, 14, 9, null, 1.5))}
  ${G('a-pop', 1, R('hl fill-hl', 76, 62, 8, 5, null, 1))}
  ${L('thin', 'M79,54V62M81,54V62M79,67V94M81,67V94')}
  ${C('hl a-pop', 80, 54, 19, 1.2)}
`);

/* =====================================================================
   AIRPORT: passenger boarding bridge (plan) and baggage conveyors
   ===================================================================== */
function pbb(extended, tc = 'wall surf') {
  const s = cut(6, 8, 8, 96) + L('wall', 'M14,51H19M14,61H19');
  const rot = C('wall surf', 26, 56, 8) + C('thin', 26, 56, 1.6);
  return s + (extended
    ? R(tc, 92, 52, 26, 8) + R(tc, 62, 50.5, 34, 11) + R(tc, 33, 49, 33, 14) + R('wall surf', 116, 47, 10, 18, null, 3.5)
    : R(tc, 54, 52, 18, 8) + R(tc, 46, 50.5, 22, 11) + R(tc, 33, 49, 33, 14) + R('wall surf', 70, 47, 10, 18, null, 3.5)) + rot;
}
const fuselage = (x, cls = 'thin') => L(cls, `M${x},108V44Q${x},18 ${x + 18},6`) + L(cls, `M${x},50v10`);
P['OB_BoardingBridge_LengthExtended'] = svg(`
  ${pbb(true)}${fuselage(128)}
  ${L('thin dash', 'M26,56H126')}
  ${dimH(26, 126, 88, { ext1: [58, 92], ext2: [67, 92], text: '36000', ty: 82, d: .2 })}
`);
P['OB_BoardingBridge_LengthRetracted'] = svg(`
  ${pbb(false)}
  ${L('thin dash', 'M80,49H126V63H80')}
  ${dimH(26, 80, 88, { ext1: [58, 92], ext2: [67, 92], text: '19500', ty: 82, d: .2 })}
`);
P['OB_BoardingBridge_Type'] = svg(`
  ${pbb(true, 'hl fill-hl')}${fuselage(128)}
  ${R('wall surf', 100, 43, 9, 5, null, 1.5)}${R('wall surf', 100, 64, 9, 5, null, 1.5)}${L('wall', 'M104.5,48V52M104.5,60V64')}
  ${tok(48, 38, '1', 'hl', .3)}${tok(78, 38, '2', 'hl', .6)}${tok(104, 36, '3', 'hl', .9)}
`);
P['OB_BoardingBridge_AircraftServed'] = svg(`
  ${pbb(true)}
  ${G('a-fade', .2, fuselage(127, 'hl thin'))}
  ${G('a-fade', .7, L('hl thin dash', 'M137,108V50Q137,30 150,20'))}
  ${R('hl fill-hl a-flash', 116, 47, 10, 18, .4, 3.5)}
  ${tok(84, 28, 'C–E', 'hl', 1.2)}
`);
const conv = (y = 54) => ground(98) + L('wall', `M30,${y + 8}V98M130,${y + 8}V98M24,98H36M124,98H136`) + R('wall surf', 12, y, 136, 8, null, 4) + C('thin', 16, y + 4, 2) + C('thin', 144, y + 4, 2);
const bag = (x, y, cls = 'wall surf', d) => G('a-fade', d, R(cls, x, y - 15, 22, 15, null, 3) + L(cls.split(' ')[0], `M${x + 7},${y - 15}v-3h8v3`));
P['OB_BaggageSystem_ThroughputDesign'] = svg(`
  ${conv()}
  ${bag(22, 54, 'hl fill-hl', .2)}${bag(62, 54, 'hl fill-hl', .45)}${bag(102, 54, 'hl fill-hl', .7)}
  ${arrow(46, 26, 124, 26, 'hl', 1)}
  ${tok(80, 16, '1200/h', 'hl', 1.4)}
`);
P['OB_BaggageSystem_BeltSpeed'] = svg(`
  ${conv()}${bag(24, 54)}
  ${dr('hl', 'M16,54H144', .2)}
  ${arrow(62, 42, 122, 42, 'hl', .6)}
  ${tok(96, 30, '0.5 m/s', 'hl', 1.1)}
`);
P['OB_BaggageSystem_BeltHeightTop'] = svg(`
  ${conv()}${bag(24, 54)}
  ${dr('hl', 'M14,54H146', .2)}
  ${dimV(80, 54, 98, { text: '750', d: .5 })}
`);
P['OB_BaggageSystem_BeltWidth'] = svg(`
  ${R('wall surf', 6, 34, 148, 46)}${R('sunk', 6.6, 41, 146.8, 32)}${L('thin', 'M6,41H154M6,73H154')}
  ${R('wall surf', 26, 47, 28, 19, null, 3)}${L('wall', 'M54,53h3v7h-3')}
  ${arrow(66, 57, 92, 57, 'thin', null, '')}
  ${dimV(112, 41, 73, { text: '1000', d: .2 })}
`);
P['OB_BaggageSystem_ConveyorSectionIdentifier'] = svg(`
  ${R('wall surf', 6, 46, 42, 26)}${R('wall surf', 112, 46, 42, 26)}
  ${L('thin', [14, 22, 30, 38, 120, 128, 136, 144].map(x => `M${x},46V72`).join(''))}
  ${R('hl fill-hl a-flash', 50, 46, 60, 26, .2)}
  ${tok(80, 62.3, 'CI03-12', 'hl bare', .7, 'a-fade')}
  ${arrow(12, 86, 36, 86, 'thin', null, '')}${arrow(118, 86, 142, 86, 'thin', null, '')}
  ${L('ext a-fade', 'M80,46V30', .9)}${C('fill-acc a-pop', 80, 28, 2.4, 1)}
`);
P['OB_BaggageSystem_Function'] = svg(`
  ${[38, 82, 126].map(x => L('wall surf', `M${x - 10},42L${x - 24},100H${x - 6}L${x + 8},42Z`)).join('')}
  ${R('wall surf', 6, 24, 148, 18)}
  ${R('thin surf', 12, 28, 14, 10, null, 2)}${R('thin surf', 56, 28, 14, 10, null, 2)}${R('thin surf', 100, 28, 14, 10, null, 2)}
  ${[38, 82, 126].map((x, i) => L('hl a-swing o-tl', `M${x - 12},24L${x + 6},41`, .2 + i * .25) + arrow(x - 2, 50, x - 13, 90, 'hl thin', .6 + i * .25, 'a-fade')).join('')}
  ${arrow(10, 14, 40, 14, 'thin', null, '')}
`);

/* =====================================================================
   TRANSMISSION LINES
   ===================================================================== */
const tower = x => L('wall', `M${x - 7},96L${x - 2},28H${x + 2}L${x + 7},96M${x - 13},36H${x + 13}`) + L('thin', `M${x - 6},84L${x + 4},60L${x - 3},44M${x + 6},84L${x - 4},60L${x + 3},44`);
P['OB_Conductor_TensionDesign'] = svg(`
  ${ground(96)}${tower(20)}${tower(140)}
  ${L('thin', 'M7,36Q4,40 0,41M153,36Q156,40 160,41')}
  ${dr('hl slow', 'M33,36Q80,66 127,36', .2)}
  ${arrow(64, 62, 40, 52, 'hl', .9, 'a-fade')}${arrow(96, 62, 120, 52, 'hl', .9, 'a-fade')}
  ${tok(80, 82, '45 kN', 'hl', 1.3)}
`);
P['OB_Tower_Type'] = svg(`
  ${ground(100)}
  ${dr('hl slow', 'M54,100L72,44L75,10H85L88,44L106,100', .2)}
  ${L('hl a-fade', 'M46,44H114M56,26H104', .7)}
  ${L('hl thin a-fade', 'M57,90L100,82L62,72L94,62L67,54L89,46M103,90L60,82L98,72L66,62L93,54L71,46M72,44L87,26L74,26L88,44', .9)}
  ${[48, 112, 58, 102].map((x, i) => L('wall heavy a-fade', `M${x},${i < 2 ? 44 : 26}v11`, 1.2) + C('solid a-fade', x, (i < 2 ? 44 : 26) + 13, 1.8, 1.3)).join('')}
`);
P['OB_Tower_FoundationType'] = svg(`
  ${L('wall', 'M40,36L54,4M120,36L106,4')}${L('thin', 'M40,36L110,10M120,36L50,10')}
  ${L('wall', 'M6,40H33M47,40H113M127,40H154')}${hatch(6, 40, 27, 5, 6)}${hatch(47, 40, 66, 5, 6)}${hatch(127, 40, 27, 5, 6)}
  ${R('fill-hl a-growy o-t', 33, 36, 14, 64, .2)}${R('hl a-fade', 33, 36, 14, 64, .2)}
  ${R('fill-hl a-growy o-t', 113, 36, 14, 64, .5)}${R('hl a-fade', 113, 36, 14, 64, .5)}
  ${L('hl thin dash a-fade', 'M40,40V96M120,40V96', .9)}
`);

/* =====================================================================
   OUTPUT
   ===================================================================== */
const params = require('./params-2.json');
const missing = params.filter(p => !P[p.name]).map(p => p.name);
const extra = Object.keys(P).filter(k => !params.some(p => p.name === k));
if (missing.length || extra.length) { console.error('MISSING', missing, 'EXTRA', extra); process.exit(1); }
const out = {}; for (const p of params) out[p.name] = P[p.name].trim();
fs.writeFileSync(path.join(__dirname, 'out-2.json'), JSON.stringify(out, null, 1));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = params.map(p => `
  <article class="card">
    <div class="pair"><div class="pane"><span class="pi">${out[p.name]}</span></div><div class="pane" data-theme="dark"><span class="pi">${out[p.name]}</span></div></div>
    <footer><code>${esc(p.name)}</code><span class="lbl">${esc(p.label)}</span><span class="ex">${esc(p.example)}${p.unit ? ' ' + esc(p.unit) : ''}</span></footer>
  </article>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview-2.html'), `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenBEP · parameter illustrations · share 2 (${params.length})</title>
<style>
:root{--ink:#14201D;--muted:#5A6662;--line:#D5DBD5;--surface:#FFF;--sunk:#E9EDE8;--accent:#1C55C9;--accent-soft:#E3EBFB;--on-accent:#FFF;
  --f-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;--f-sans:system-ui,-apple-system,"Segoe UI",sans-serif}
[data-theme=dark]{--ink:#E4EBE8;--muted:#97A39F;--line:#2A3632;--surface:#151D1B;--sunk:#1B2522;--accent:#7AA2FF;--accent-soft:#1D2A47;--on-accent:#0B1020}
*{box-sizing:border-box}
body{margin:0;padding:20px;background:#F4F6F3;color:var(--ink);font:14px/1.4 var(--f-sans)}
h1{font-size:18px;margin:0 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:12px}
.card{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}
.pair{display:grid;grid-template-columns:1fr 1fr}
.pane{background:var(--surface);color:var(--ink);padding:12px 6px;display:flex;justify-content:center}
footer{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:7px 10px;border-top:1px solid var(--line)}
code{font:600 11.5px var(--f-mono);grid-column:1/-1;overflow-wrap:anywhere}
.lbl{color:var(--muted);font-size:12.5px}.ex{font:11.5px var(--f-mono);color:var(--accent);text-align:right;max-width:170px}
</style>
<link rel="stylesheet" href="kit.css"><link rel="stylesheet" href="kit-2.css">
</head><body>
<h1>Parameter illustrations · share 2 · ${params.length} drawings</h1>
<main class="grid">${cards}
</main>
<script>
(function(){
  var els=[].slice.call(document.querySelectorAll('.pi'));
  function play(el){el.classList.remove('go');void el.getBoundingClientRect();el.classList.add('go');}
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('go');io.unobserve(e.target);}});},{threshold:.6});
    els.forEach(function(el){io.observe(el);});
  }
  els.forEach(function(el){el.addEventListener('mouseenter',function(){play(el);});});
})();
</script>
</body></html>
`);
console.log('ok', Object.keys(out).length, 'drawings');
