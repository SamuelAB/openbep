// OpenBEP parameter illustrations — share 1 (zoning/permit, fire safety, sound, exits/access).
// Run: node gen-1.js  -> out-1.json + preview-1.html
const fs = require('fs'), path = require('path');
const K = require('./kit.js');
const { svg, cut, hatch, tok, dimH, dimV, arc, waves, arrow, flame, check, plate, street, D, n } = K;
const params = require('./params-1.json');
const P = {};

/* ================= helpers (templates) ================= */
const R = (cls, x, y, w, h, extra = '') => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const L = (cls, d, extra = '') => `<path class="${cls}" d="${d}"${extra}/>`;
const C = (cls, cx, cy, r, extra = '') => `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const no = (x, y, d) => `<g transform="translate(${x},${y})"><g class="a-pop"${D(d)}><circle class="nope" r="8.5"/><path class="nope" d="M-3.6,-3.6L3.6,3.6M3.6,-3.6L-3.6,3.6"/></g></g>`;
const ground = (y, x1 = 6, x2 = 154) => hatch(x1, y, x2 - x1, 5, 6) + L('wall', `M${x1},${y}H${x2}`);
// highlighted area: soft fill that grows + accent outline that draws
const area = (x, y, w, h, d = .2, o = 'o-b', g = 'a-growy') => R(`fill-hl ${g} ${o}`, x, y, w, h, D(d)) + R('hl a-draw', x, y, w, h, ` pathLength="1"${D(d)}`);
// code tag: soft accent label carrying a code, optional leader [x1,y1,x2,y2]
const tag = (x, y, code, d = .8, from) => {
  const w = n(code.length * 5.75 + 10);
  return (from ? L('ext a-draw', `M${from[0]},${from[1]}L${from[2]},${from[3]}`, ` pathLength="1"${D(Math.max(0, d - .3))}`) : '') +
    R('fill-hl a-growx o-l', n(x - w / 2), y - 10, w, 14, ` rx="1.5"${D(d)}`) + tok(x, y + .3, code, 'hl bare', d + .4, 'a-fade');
};
// stopwatch; frac = part of the dial swept in accent
const timer = (cx, cy, r = 15, d = .7, frac = 1) => {
  const sweep = frac >= 1 ? `M${cx},${cy - r}A${r},${r} 0 1 1 ${cx - .01},${cy - r}` : arc(cx, cy, r, -90, -90 + 360 * frac);
  return R('thin', cx - 3, n(cy - r - 6.5), 6, 4) + C('thin', cx, cy, r) +
    L('thin', `M${cx},${cy - r + 3}v3M${cx + r - 3},${cy}h-3M${cx},${cy + r - 3}v-3M${cx - r + 3},${cy}h3`) +
    L('hl a-draw slow', sweep, ` pathLength="1"${D(d)}`) + L('wall', `M${cx},${cy}V${cy - r + 5}`) + C('solid', cx, cy, 1.4);
};
const person = (x, y, cls = 'thin', ex = '') => C(cls, x, y - 19, 2.4, ex) + L(cls, `M${x},${y - 16}V${y - 8}M${x - 4},${y - 13}H${x + 4}M${x - 3},${y}L${x},${y - 8}L${x + 3},${y}`, ex);
// wheelchair user (side view, facing right), wheels on y
const wheelchair = (x, y, cls = 'hl', d) => `<g class="a-pop"${D(d)}>` + C(cls, x, y - 19, 2.3) + L(cls, `M${x},${y - 16}V${y - 8.5}H${x + 6}L${x + 8},${y - 1.5}M${x},${y - 12.5}H${x + 5}`) + C(cls, x - 1, y - 5.5, 5.5) + '</g>';
const poly = (cx, cy, r, k, rot = 0) => 'M' + Array.from({ length: k }, (_, i) => { const a = (rot + i * 360 / k) * Math.PI / 180; return `${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`; }).join('L') + 'Z';
const pin = (x, y, d) => `<g class="a-pop o-b"${D(d)}>` + L('hl surf', `M${x},${y}c-5,-7 -7,-10 -7,-14a7,7 0 1 1 14,0c0,4 -2,7 -7,14z`) + C('fill-acc', x, y - 14, 2.2) + '</g>';
// document page with folded corner, muted lines and one highlighted row carrying a code
const doc = (x, y, w, h, code, d = .3) => L('wall surf', `M${x},${y}H${x + w - 9}L${x + w},${y + 9}V${y + h}H${x}Z`) + L('thin', `M${x + w - 9},${y}V${y + 9}H${x + w}`) +
  L('thin', `M${x + 7},${y + 14}h${w - 26}M${x + 7},${y + 21}h${w - 16}M${x + 7},${y + h - 22}h${w - 14}M${x + 7},${y + h - 15}h${w - 22}M${x + 7},${y + h - 8}h${w - 30}`) +
  R('fill-hl a-growx o-l', x + 4, y + 28, w - 8, 14, ` rx="1.5"${D(d)}`) + tok(x + w / 2, y + 38.3, code, 'hl bare', d + .4, 'a-fade');

/* ================= site plans ================= */
const lot = L('lot', 'M30,88V10H130V88') + L('lot front', 'M6,88H154');
const site = body => svg(street(96) + body);

P.OB_Building_Area = site(`${lot}${area(46, 22, 68, 46)}${R('thin', 49.5, 25.5, 61, 39)}${tok(80, 48.5, '182 m²', 'hl bare', 1.0)}`);
const cover = (x, y, w, h, t) => site(`${lot}${area(x, y, w, h)}${tok(80, y + h / 2 + 3.5, t, 'hl bare', 1.0)}`);
P.OB_Zoning_LotCoverageMax = cover(38, 16, 84, 65, '≤ 70 %');
P.OB_Zoning_LotCoverageMin = cover(50, 30, 60, 39, '≥ 30 %');
P.OB_Zoning_SetbackFront = site(`${R('fill-hl a-growy o-b', 30, 64, 100, 24, D(.2))}${lot}${R('cut', 50, 24, 60, 40)}${dimV(80, 64, 88, { text: '3 m', tx: 87, tcls: 'bare', d: .7 })}`);
P.OB_Zoning_SetbackRear = site(`${R('fill-hl a-growy o-t', 30, 10, 100, 24, D(.2))}${lot}${R('cut', 50, 34, 60, 40)}${dimV(80, 10, 34, { text: '3 m', tx: 87, tcls: 'bare', d: .7 })}`);
P.OB_Zoning_SetbackSide = site(`${R('fill-hl a-growx o-l', 30, 10, 36, 78, D(.2))}${R('fill-hl a-growx o-l', 94, 10, 36, 78, D(.2))}${lot}${R('cut', 66, 26, 28, 44)}
  ${dimH(30, 66, 50, { text: '1.5 m', ty: 42, tx: 50, tcls: 'bare', d: .7 })}${dimH(94, 130, 50, { d: .7 })}`);
P.OB_Site_Area = site(`${area(30, 10, 100, 78)}${lot}${R('thin dash', 52, 18, 56, 26)}${tok(80, 66, '12500 m²', 'hl bare', 1.0)}`);

// cadastre: three lots on a street
const cad = (mid, top = '') => site(`${mid}${L('lot', 'M8,88V14H152V88M46,14V88M114,14V88')}${L('lot front', 'M6,88H154')}${top}`);
P.OB_Site_Identifier = cad(area(46, 14, 68, 74), `${R('thin', 16, 40, 22, 30)}${R('thin', 122, 44, 22, 26)}${R('cut', 60, 30, 40, 26)}${tok(80, 74, '1 234 567', 'hl bare', 1.0)}`);
// right-of-way crossing lots, tower in the middle
const tower = (x, y) => R('wall surf', x - 5, y - 5, 10, 10) + L('wall', `M${x - 5},${y - 5}l10,10M${x + 5},${y - 5}l-10,10`);
const row = cls => L(cls, 'M8,30H152M8,58H152') + L('thin', 'M8,44H152') + tower(80, 44);
P.OB_RightOfWay_LotNumber = cad(area(46, 14, 68, 74), `${row('thin dash')}${tok(80, 77, '1 234 567', 'hl bare', 1.0)}`);
P.OB_RightOfWay_LandRight = cad(R('fill-hl a-growx o-l', 8, 30, 144, 28, D(.2)), `${L('hl a-draw', 'M8,30H152', ` pathLength="1"${D(.2)}`)}${L('hl a-draw', 'M8,58H152', ` pathLength="1"${D(.2)}`)}${L('thin', 'M8,44H152')}${tower(80, 44)}${hatchHL(8, 30, 144, 28)}`);
function hatchHL(x, y, w, h) { return hatch(x, y, w, h, 9).replace('class="hatch"', 'class="hl thin weak a-fade" style="--d:.7s"'); }

// zoning map: two rows of lots along a street, zone boundary over them
const zlots = L('thin', 'M8,10H152V44H8ZM8,60H152V94H8Z' + [32, 56, 80, 104, 128].map(x => `M${x},10V44M${x},60V94`).join('')) + R('sunk', 4, 46, 152, 12);
P.OB_Zoning_Zone = svg(`${R('fill-hl a-fade', 32, 6, 96, 92, D(.2))}${zlots}${R('hl dash a-fade', 32, 6, 96, 92, D(.2))}${tok(80, 55.5, '0443', 'hl', .8)}`);
P.OB_Zoning_Uses = svg(`${zlots}${R('hl thin dash', 32, 6, 96, 92)}${[36, 60, 84, 108].map((x, i) => R('hl fill-hl a-pop', x + 3, 20, 10, 16, D(.2 + i * .1)) + R('hl fill-hl a-pop', x + 3, 68, 10, 16, D(.6 + i * .1))).join('')}${tok(80, 55.5, 'H.2-4', 'hl', 1.2)}`);
P.OB_Zoning_Bylaw = svg(`${doc(10, 12, 62, 88, '01-277')}${L('ext a-draw', 'M72,46L92,46', ` pathLength="1"${D(.9)}`)}
  ${L('thin', 'M92,22H150V46H92ZM92,56H150V80H92ZM111,22V46M131,22V46M111,56V80M131,56V80')}${R('sunk', 90, 47.5, 62, 7)}${R('hl dash a-fade', 100, 16, 42, 70, D(1.1))}`);

// maps
const prov = 'M20,34L48,12L90,18L126,8L148,40L134,68L142,96L96,102L70,88L40,98L14,70Z';
const muni = 'M66,42L90,36L106,52L98,72L74,74L60,60Z';
P.OB_Site_Municipality = svg(`${L('thin', prov)}${L('thin dash', 'M48,12L66,42M106,52L148,40M98,72L96,102M60,60L14,70M74,74L70,88M90,36L90,18')}${L('fill-hl a-pop', muni, D(.2))}${L('hl a-draw', muni, ` pathLength="1"${D(.2)}`)}${pin(84, 62, .9)}`);
P.OB_Site_ProvinceTerritory = svg(`${L('fill-hl a-fade', prov, D(.2))}${L('hl a-draw slow', prov, ` pathLength="1"${D(.2)}`)}${L('thin dash', 'M20,34L4,22M148,40L158,36M142,96L158,104M14,70L2,78M126,8L130,2')}${pin(98, 74, 1.0)}${tok(62, 52, 'QC', 'hl bare', 1.3)}`);
P.OB_Site_FireStationDriveTime = svg(`${L('thin', 'M6,84H154M6,40H154M70,6V106M126,6V106')}
  ${R('cut', 14, 54, 34, 22)}${L('thin', 'M20,76V64H30V76M32,76V64H42V76')}${flame(31, 51, .55, .1)}
  ${R('lot', 104, 10, 44, 24)}${R('cut', 114, 15, 20, 13)}
  ${L('hl dash a-fade', 'M48,84H70V40H126V34', D(.4))}${arrow(126, 40, 126, 35, 'hl', .9, 'a-fade')}${C('fill-acc a-pop', 48, 84, 2.4, D(.3))}
  ${tok(98, 66, '8 min', 'hl', 1.2)}`);

/* ================= building elevations ================= */
const bl = (o = {}) => {
  const { x = 26, w = 68, top = 24, fl = 3, base = 92, win = true } = o, h = (base - top) / fl; let s = R('wall surf', x, top, w, base - top), t = '', wd = '';
  for (let i = 1; i < fl; i++) t += `M${x},${n(top + i * h)}H${x + w}`;
  if (win) for (let i = 0; i < fl; i++) for (let j = 0; j < 3; j++) {
    const wx = n(x + w * (.118 + j * .309)), wy = n(top + i * h + h * .27), ws = n(Math.min(10, h * .45));
    wd += (i === fl - 1 && j === 1) ? `M${wx},${base}V${n(base - h * .62)}h10V${base}` : `M${wx},${wy}h10v${ws}h-10z`;
  }
  return s + (t ? L('thin', t) : '') + (wd ? L('thin', wd) : '');
};
P.OB_Building_Height = svg(`${ground(92)}${bl()}${dimV(110, 24, 92, { ext1: [97, 115], text: '11.2 m', d: .2 })}`);
P.OB_Zoning_HeightMax = svg(`${ground(92)}${bl({ x: 14, w: 62, top: 32 })}${L('hl dash a-fade', 'M8,18H98', D(.2))}${dimV(92, 18, 92, { text: '≤ 12.5 m', d: .4 })}`);
// storeys: above-grade storeys banded and counted, basement muted below grade
const storeys = (k, cap, t, nums) => svg(`${hatch(6, 92, 24, 5, 6)}${hatch(98, 92, 56, 5, 6)}
  ${[0, 1, 2].slice(0, k).map(i => R('fill-hl a-growx o-l', 30, 72 - i * 20, 68, 20, D(.2 + i * .25))).join('')}
  ${L('thin dash', 'M30,92V106H98V92')}${bl({ x: 30, w: 68, top: 32 })}${L('wall', 'M6,92H30M98,92H154')}
  ${cap != null ? L('hl dash a-fade', `M22,${cap}H112`, D(.9)) : ''}
  ${nums ? [0, 1, 2].map(i => tok(110, 85.5 - i * 20, String(i + 1), 'hl', .4 + i * .25)).join('') : ''}${t ? tok(130, 65.5, t, 'hl', 1.2) : ''}`);
P.OB_Building_StoreysAboveGrade = storeys(3, null, '', true);
P.OB_Zoning_StoreysMax = storeys(3, 32, '≤ 3');
P.OB_Zoning_StoreysMin = storeys(2, 52, '≥ 2');
// dwelling units: section through a small building, each unit boxed with its entrance door
const unit = (x, y, w, h, i) => R('fill-hl a-pop', x + 3, y + 3, w - 6, h - 6, ` rx="2"${D(.2 + i * .25)}`) + R('hl a-pop', x + 3, y + 3, w - 6, h - 6, ` rx="2"${D(.2 + i * .25)}`) + L('thin', `M${x + w / 2 - 4},${y + h - 3}v-12h8v12`);
const units = (cells, t, num) => svg(`${ground(92)}${R('wall surf', 26, 32, 80, 60)}${L('wall', 'M20,32L66,10L112,32')}
  ${cells.map((c, i) => unit(...c, i) + (num ? tok(c[0] + 12, c[1] + 15, String(i + 1), 'hl bare', .4 + i * .25) : '')).join('')}${t ? tok(134, 65.5, t, 'hl', 1.3) : ''}`);
P.OB_Building_DwellingUnits = units([[26, 62, 80, 30], [26, 32, 40, 30], [66, 32, 40, 30]], '', true);
P.OB_Zoning_DwellingUnitsMax = units([[26, 62, 40, 30], [66, 62, 40, 30], [26, 32, 40, 30], [66, 32, 40, 30]], '≤ 4');
P.OB_Zoning_DwellingUnitsMin = units([[26, 62, 80, 30], [26, 32, 80, 30]], '≥ 2');
P.OB_Building_Identifier = svg(`${ground(92, 6, 74)}${bl({ x: 10, w: 56, top: 30 })}${R('hl surf a-flash', 43, 73, 7, 5, D(.1))}
  ${L('ext a-draw', 'M50,73L78,30', ` pathLength="1"${D(.4)}`)}${L('ext a-draw', 'M50,78L78,76', ` pathLength="1"${D(.4)}`)}${plate(78, 30, 76, 46, 'SSC-0412', .7)}`);
P.OB_Code_Applicable = svg(`${doc(8, 12, 66, 88, 'NBC 2020')}${ground(92, 84, 154)}${bl({ x: 94, w: 50, top: 40 })}${L('ext a-draw', 'M74,47L94,56', ` pathLength="1"${D(.9)}`)}`);
P.OB_Code_MajorOccupancy = svg(`${ground(92)}${R('fill-hl a-growy o-b', 26, 24, 68, 68, D(.2))}${bl().replace('wall surf', 'wall')}${tag(128, 58, 'A-2', .9, [94, 55, 112, 55])}`);

/* ================= fire: assembly between flame and stopwatch ================= */
const frr = (mid, text) => svg(`${L('wall', 'M8,94H152')}${mid}${flame(38, 93, 1.45, .1)}${waves(38, 66, [24, 29], 0, 26, 'fire thin', .4, .15)}${timer(120, 44)}${tok(120, 78, text, 'hl', 1.7)}`);
const joint = (x, y, w, h) => R('fill-hl', x, y, w, h) + R('hl a-flash', x, y, w, h, D(.5));
P.OB_Element_FireResistanceRating_min = frr(cut(70, 10, 14, 84), '60 min');
P['Fire Rating'] = frr(cut(70, 10, 14, 84), '1.5 h');
// closure (door leaf) in the opening of a wall
P.OB_Closure_FireProtectionRating_min = frr(`${cut(70, 10, 14, 20)}${R('solid', 73, 30, 8, 3)}${R('fill-hl', 74.5, 33, 5, 61)}${R('hl a-flash', 74.5, 33, 5, 61, D(.5))}${C('wall surf', 82.5, 64, 1.8)}`, '45 min');
P.OB_Wall_FireRatingHeadJoint_min = frr(`${cut(8, 6, 144, 10)}${cut(70, 23, 14, 71)}${joint(70, 16, 14, 7)}`, '60 min');
P.OB_Wall_FireRatingBaseJoint_min = frr(`${cut(8, 94, 144, 10)}${cut(70, 10, 14, 77)}${joint(70, 87, 14, 7)}`, '60 min');
P.OB_Assembly_FireRatingFromAbove_min = svg(`${cut(8, 60, 144, 12)}${flame(40, 59, 1.2, .1)}${timer(100, 92, 11)}${tok(134, 95.5, '60 min', 'hl', 1.7)}${arrow(64, 30, 64, 54, 'fire thin', .4, 'a-fade')}${arrow(72, 30, 72, 54, 'fire thin', .5, 'a-fade')}`);
P.OB_Assembly_FireRatingFromBelow_min = svg(`${L('wall', 'M8,104H152')}${cut(8, 40, 144, 12)}${flame(40, 103, 1.2, .1)}${waves(40, 80, [20, 25], -90, 28, 'fire thin', .4, .15)}${timer(100, 22, 11)}${tok(134, 25.5, '60 min', 'hl', 1.7)}`);
// exterior wall: inside has floor and ceiling slabs, outside has ground
const extWall = `${cut(73, 8, 14, 86)}${cut(87, 94, 65, 8)}${cut(87, 8, 65, 7)}${hatch(8, 94, 65, 5, 6)}${L('wall', 'M8,94H73')}`;
P.OB_Assembly_FireRatingFromInside_min = svg(`${extWall}${flame(120, 93, 1.3, .1)}${waves(120, 68, [24, 29], 180, 26, 'fire thin', .4, .15)}${timer(36, 44, 14)}${tok(36, 76, '60 min', 'hl', 1.7)}`);
P.OB_Assembly_FireRatingFromOutside_min = svg(`${extWall}${flame(38, 93, 1.3, .1)}${waves(38, 68, [24, 29], 0, 26, 'fire thin', .4, .15)}${timer(120, 46, 14)}${tok(120, 78, '60 min', 'hl', 1.7)}`);
P.OB_Assembly_FireCompartmentBoundary = svg(`${R('wall heavy', 12, 12, 136, 88)}${L('thin', 'M12,58H81M48,58V100M87,48H148M118,48V12')}
  ${R('fill-hl', 81, 12, 6, 88)}${R('hl a-draw', 81, 12, 6, 88, ` pathLength="1"${D(.5)}`)}${flame(34, 50, .95, .1)}${waves(34, 34, [22, 27], 0, 24, 'fire thin', .4, .15)}${check(118, 76, 1.2)}`);
P.OB_Wall_ExtendsToStructure = svg(`${cut(8, 6, 144, 10)}${cut(8, 98, 144, 8)}${L('thin dash', 'M8,40H72M86,40H152')}${L('thin', 'M30,16V40M56,16V40M104,16V40M132,16V40')}
  ${cut(72, 40, 14, 58)}${R('fill-hl a-growy o-b', 72, 16, 14, 24, D(.3))}${R('hl a-fade', 72, 16, 14, 24, D(.3))}${arrow(96, 38, 96, 20, 'hl', .8, 'a-rise')}${check(124, 70, 1.3)}`);
// plan cut through a stud wall: wood studs (rectangle with a cross) between boards
// example is "false": non-combustible steel C-studs (a wood stud would be a rectangle with a cross)
const stud = (x, i) => R('fill-hl', x, 62, 10, 26) + L('hl a-fade', `M${x + 10},65.5V62H${x}V88H${x + 10}V84.5`, D(.3 + i * .12));
P.OB_Assembly_CombustibleConstruction = svg(`${R('wall surf', 8, 57, 144, 5)}${R('wall surf', 8, 88, 144, 5)}${[18, 56, 94, 132].map(stud).join('')}
  ${L('thin', 'M30,75q4,-9 8,0t8,0t8,0M68,75q4,-9 8,0t8,0t8,0M106,75q4,-9 8,0t8,0t8,0')}${flame(52, 52, 1.2, .1)}${no(116, 30, 1.3)}`);
P.OB_Assembly_FlameSpreadRating = svg(`${L('wall', 'M8,98H152')}${cut(118, 8, 14, 90)}${L('hl a-draw slow', 'M117,97V9', ` pathLength="1"${D(.4)}`)}${flame(101, 97, 1.1, .1)}
  ${arrow(104, 58, 104, 22, 'fire', .6, 'a-rise')}${tok(48, 52, 'FSR 25', 'hl', 1.3)}`);
P.OB_Beam_FireProtection = svg(`${cut(8, 6, 144, 10)}${L('fill-hl a-fade', 'M54,16H106V27H87V60H106V74H54V60H73V27H54Z', D(.3))}${L('hl a-draw slow', 'M54,16V27H73V60H54V74H106V60H87V27H106V16', ` pathLength="1"${D(.3)}`)}
  ${L('cut', 'M58,16H102V23H83V64H102V70H58V64H77V23H58Z')}${flame(34, 106, 1.0, .1)}${waves(34, 78, [10, 15], -70, 30, 'fire thin', .4, .15)}${tok(130, 49, '1 h', 'hl', 1.4)}`);

/* ================= doors (plan) ================= */
const doorWall = `${cut(8, 30, 36, 14)}${cut(116, 30, 36, 14)}<path class="solid" d="M44,30H53V40H50V44H44Z"/><path class="solid" d="M116,30H107V40H110V44H116Z"/>`;
const doorOpen = (leaf = 'wall surf', swing = 'thin') => `<path class="${swing} a-draw" pathLength="1" d="M110,44A60,60 0 0 1 50,104"${D(.1)}/><rect class="${leaf} a-swing o-tl" x="50" y="44" width="4" height="60"${D(.1)}/>`;
P.OB_Door_WidthClear = svg(`<rect class="fill-hl a-fade" x="54" y="30" width="53" height="14"${D(.9)}/>${doorWall}${doorOpen()}${dimH(54, 107, 17, { ext1: [43, 12], ext2: [29, 12], text: '860', ty: 11, d: 1.0 })}`);
P.OB_Door_BarrierFree = svg(`<rect class="fill-hl a-fade" x="54" y="30" width="53" height="14"${D(.5)}/>${doorWall}${doorOpen()}${wheelchair(92, 92, 'hl', .8)}${check(134, 76, 1.3)}`);
P.OB_Door_FireExit = svg(`<rect class="fill-hl a-fade" x="54" y="30" width="53" height="14"${D(.5)}/>${doorWall}${doorOpen()}${L('hl a-draw', 'M82,6V76', ` pathLength="1"${D(.7)}`)}${L('hl a-fade', 'M77,70L82,77L87,70', D(1.2))}${check(132, 78, 1.5)}`);
P.OB_Door_OperationType = svg(`${doorWall}${doorOpen('hl fill-hl', 'hl')}${C('fill-acc', 52, 44, 2.2)}`);
P.OB_Door_SelfClosing = svg(`${doorWall}${R('thin dash', 50, 44, 4, 60)}${L('thin', 'M110,44A60,60 0 0 1 50,104')}
  <rect class="hl fill-hl a-swing o-l slow" x="50" y="40" width="60" height="4" style="--d:.3s;--rot:90deg"/>
  ${L('hl a-draw', 'M75,87.3A50,50 0 0 0 99.2,52.7', ` pathLength="1"${D(.3)}`)}${L('hl a-fade', 'M95,56.6L99.2,52.7L102.2,57.6', D(.9))}
  ${R('wall surf', 53, 22, 16, 6)}${L('wall', 'M61,28L72,40')}${check(134, 80, 1.4)}`);
const smoke = (x, d) => L('thin a-rise', `M${x},40c-5,-5 5,-8 0,-13c-4,-4 4,-7 1,-12`, D(d));
P.OB_Door_SmokeStop = svg(`${cut(8, 44, 46, 12)}${cut(106, 44, 46, 12)}${R('solid', 52, 44, 4, 12)}${R('solid', 104, 44, 4, 12)}${L('thin dash', 'M104,56A48,48 0 0 1 56,104')}
  ${R('fill-hl', 56, 48, 48, 4)}${R('hl a-flash', 56, 48, 48, 4, D(.8))}${[26, 44, 62, 80, 98, 118, 136].map((x, i) => smoke(x, .1 + i * .08)).join('')}${L('thin a-rise', 'M54,84c-4,-4 4,-7 0,-11c-3,-3 2,-6 1,-10', D(.9))}${L('thin a-rise', 'M106,80c4,-4 -4,-6 0,-10c2,-2 -1,-5 -1,-7', D(1.0))}${no(128, 84, 1.4)}`);
P.OB_Door_HardwareSet = svg(`${L('wall', 'M10,100H96')}${R('wall surf', 26, 10, 54, 90)}${R('thin', 30, 14, 46, 86)}
  ${[20, 55, 88].map((y, i) => R('hl surf a-pop', 28, y, 4, 8, D(.2 + i * .1))).join('')}
  <g class="a-pop"${D(.5)}>${R('hl surf', 56, 15, 18, 6)}${L('hl', 'M65,21L50,13')}</g><g class="a-pop"${D(.65)}>${C('hl surf', 69, 58, 2.6)}${L('hl', 'M69,58H60')}</g>${R('hl thin fill-hl a-pop', 32, 88, 42, 10, D(.8))}
  ${tag(124, 56, 'HW-07', 1.2, [80, 55, 100, 55])}`);

/* ================= rooms (plan / section) ================= */
P.OB_Floor_SeparatesSuites = svg(`${L('wall', 'M14,10H146M14,102H146M14,10V102M146,10V102')}${R('fill-hl', 14, 50, 132, 10)}${hatch(14, 50, 132, 10)}${R('hl a-draw', 14, 50, 132, 10, ` pathLength="1"${D(.2)}`)}
  ${tok(80, 34, 'U201', 'hl', .8)}${tok(80, 85, 'U101', 'hl', 1.1)}`);
P.OB_Wall_SeparatesSuites = svg(`${L('wall', 'M88,12H12V100H88')}${L('wall', 'M130,4V108')}${L('thin dash', 'M113,8V104')}${arrow(113, 30, 113, 12, 'thin', null, '')}
  ${L('thin', 'M96,2l4,4l-4,4M96,102l4,4l-4,4')}${R('fill-hl', 88, 4, 8, 104)}${hatch(88, 4, 8, 104)}${R('hl a-draw', 88, 4, 8, 104, ` pathLength="1"${D(.2)}`)}
  ${L('solid', 'M88,62h8v3h-8z')}${L('solid', 'M88,84h8v3h-8z')}${R('surf', 89, 65, 6, 19)}${L('thin', 'M88,65H70M88,65A18,18 0 0 0 70,84')}${tok(48, 52, 'U201', 'hl', .8)}`);
const bed = (x, y, cls = 'thin') => R(cls + ' surf', x, y, 30, 24, ' rx="1.5"') + R(cls, x + 3, y + 3, 9, 7, ' rx="1"') + R(cls, x + 3, y + 14, 9, 7, ' rx="1"') + L(cls, `M${x + 16},${y}V${y + 24}`);
const flat = `${R('wall heavy', 14, 10, 132, 92)}${L('wall', 'M80,10V40M80,52V62M14,62H98M110,62H146M100,62V102')}${L('thin', 'M104,16H140V28H116V44H104Z')}${C('thin', 128, 22, 3)}${R('thin', 22, 78, 34, 16, ' rx="3"')}${L('thin', 'M118,102V82H138V102M128,82V102')}`;
P.OB_Room_Use = svg(`${R('fill-hl a-fade', 14, 10, 66, 52, D(.2))}${flat}${R('hl a-draw', 14, 10, 66, 52, ` pathLength="1"${D(.2)}`)}<g class="a-pop"${D(.8)}>${bed(22, 18, 'hl')}</g>`);
P.OB_Room_Sleeping = svg(`${R('fill-hl a-fade', 14, 10, 66, 52, D(.2))}${flat}<g class="a-pop"${D(.5)}>${bed(22, 18, 'hl')}</g>
  ${L('hl fill-hl a-pop', 'M68,34a7.5,7.5 0 1 0 7,10a6,6 0 0 1 -7,-10z', D(.9))}${check(124, 46, 1.4)}`);
// floor of suites along a public corridor
const floorPlan = `${R('wall heavy', 10, 10, 140, 92)}${L('wall', 'M10,76H150M80,10V76')}${L('thin', 'M48,10V44M10,44H48M112,10V44M112,44H150')}`;
P.OB_Room_Suite = svg(`${R('fill-hl a-growx o-l', 10, 10, 70, 66, D(.2))}${floorPlan}${R('hl a-draw', 10, 10, 70, 66, ` pathLength="1"${D(.2)}`)}${tok(46, 63, 'U101', 'hl bare', .9)}${tok(115, 63, 'U102', 'mut bare', 1.1)}`);
const roomPlan = `${R('wall heavy', 24, 12, 112, 86)}${R('surf', 96, 96, 22, 4)}${L('thin', 'M96,98V76M96,76A22,22 0 0 1 118,98')}`;
P.OB_Room_AreaProgram = svg(`${R('fill-hl a-growy o-b', 25, 13, 110, 84, D(.2))}${roomPlan}${R('hl thin dash a-fade', 29, 17, 102, 76, D(.6))}${tok(80, 50, '65 m²', 'hl bare', 1.0)}`);
P.OB_Room_OccupantLoad = svg(`${roomPlan}${Array.from({ length: 32 }, (_, i) => C('fill-acc a-pop', 38 + (i % 8) * 12, 24 + Math.floor(i / 8) * 13, 2.6, D(.1 + i * .03))).join('')}${tok(52, 88, '32', 'hl', 1.3)}`);
P.OB_Room_Classification = svg(`${R('fill-hl a-fade', 25, 13, 110, 84, D(.2))}${roomPlan}${tag(80, 52, '13-…', .6)}`);
P.OB_Room_WidthClear = svg(`${R('fill-hl a-fade', 8, 28, 144, 42, D(.2))}${cut(8, 14, 144, 14)}${cut(8, 84, 144, 14)}${cut(64, 70, 30, 14)}${R('surf', 8, 70, 56, 14)}${R('surf', 94, 70, 58, 14)}${L('wall', 'M8,84H64M94,84H152')}
  ${arrow(16, 56, 52, 56, 'thin', null, '')}${dimV(79, 28, 70, { text: '860', tcls: 'bare', d: .4 })}`);
// room in section with pendent sprinklers under the ceiling
const miniSp = (x, d) => L('wall', `M${x},22V30M${x - 5},32H${x + 5}`) + L('hl thin a-draw', `M${x - 3},35Q${x - 18},40 ${x - 26},78`, ` pathLength="1"${D(d)}`) + L('hl thin a-draw', `M${x + 3},35Q${x + 18},40 ${x + 26},78`, ` pathLength="1"${D(d)}`) + L('hl thin a-draw', `M${x},35V78`, ` pathLength="1"${D(d + .1)}`);
P.OB_Code_Sprinklered = svg(`${cut(8, 6, 144, 8)}${L('wall', 'M8,100H152M12,14V100M148,14V100')}${L('wall heavy', 'M16,22H144')}${miniSp(42, .2)}${miniSp(118, .4)}${check(80, 62, 1.2)}`);

/* ================= sound ================= */
const speaker = '<path class="wall surf" d="M14,48h6l8,-6v22l-8,-6h-6z"/>';
const stc = (t, extra = '') => svg(`${L('wall', 'M8,12H152M8,96H152')}${cut(73, 12, 14, 84)}${speaker}${waves(28, 53, [10, 20, 30, 40], 0, 36, 'hl', .1, .16)}${waves(87, 53, [9, 17], 0, 36, 'hl thin weak', .95, .16)}${extra}${t}`);
P.OB_Assembly_STC = stc(tok(128, 56.3, 'STC 50', 'hl', 1.4));
P.OB_Assembly_AcousticRating = stc(tag(124, 30, 'STC 50', 1.3, [87, 22, 100, 26]));
P.OB_Assembly_ASTC = svg(`${cut(8, 6, 144, 9)}${cut(8, 90, 144, 9)}${cut(73, 15, 14, 75)}${speaker}${waves(28, 53, [10, 20, 30], 0, 36, 'hl', .1, .16)}${waves(87, 53, [9], 0, 36, 'hl thin weak', .8, .16)}
  ${L('hl thin dash a-fade', 'M48,78Q80,112 112,78', D(.9))}${L('hl thin a-fade', 'M106.4,79.2L112,78L110.4,83.5', D(.9))}${L('hl thin dash a-fade', 'M48,27Q80,-7 112,27', D(1.1))}${L('hl thin a-fade', 'M106.4,25.8L112,27L110.4,21.5', D(1.1))}
  ${tok(124, 56.3, 'ASTC 47', 'hl', 1.5)}`);
P.OB_Floor_IIC = svg(`${L('wall', 'M8,104H152M12,8V44M148,8V44M12,56V104M148,56V104')}${cut(8, 44, 144, 12)}${R('wall surf', 44, 22, 14, 16)}${L('wall', 'M51,22V8')}${arrow(66, 14, 66, 34, 'thin', null, '')}
  ${L('hl a-flash', 'M40,42l-5,-4M62,42l5,-4M36,43.2h-7M66,43.2h7', D(.2))}${waves(51, 56, [10, 20, 30], 90, 40, 'hl', .5, .16)}${tok(118, 84, 'IIC 55', 'hl', 1.3)}`);
P.OB_Ceiling_SoundAbsorption = svg(`${cut(8, 4, 144, 7)}${L('thin', 'M32,11V24M80,11V24M128,11V24')}${R('fill-hl a-fade', 8, 24, 144, 8, D(.6))}${R('wall', 8, 24, 144, 8)}${L('thin', 'M44,24V32M80,24V32M116,24V32')}
  ${arrow(34, 96, 74, 35, 'hl', .1, 'a-fade')}${arrow(86, 35, 126, 96, 'hl thin weak', 1.0, 'a-fade')}${waves(80, 32, [5, 9], -90, 50, 'hl thin', .6, .12)}${tok(80, 88, 'NRC 0.70', 'hl', 1.4)}`);
P.OB_AirTerminal_NoiseCriterion = svg(`${L('wall', 'M8,30H58M102,30H152M68,24V6M92,24V6')}${L('wall surf', 'M58,34L68,24H92L102,34Z')}${L('thin', 'M64,34l6,-6M96,34l-6,-6M80,34V28')}
  ${arrow(80, 8, 80, 20, 'thin', null, '')}${arrow(54, 40, 30, 46, 'thin', null, '')}${arrow(106, 40, 130, 46, 'thin', null, '')}${waves(80, 36, [14, 24, 34], 90, 36, 'hl', .2, .16)}${tok(80, 92, 'NC 30', 'hl', 1.0)}`);
P.OB_PowerTransformer_SoundPressureLevel = svg(`${ground(94)}${R('wall surf', 26, 46, 44, 42)}${L('wall', 'M22,88H74M30,88V94M66,88V94')}${L('thin', 'M10,54V84M14,54V84M18,54V84M22,54V84M10,58H26M10,80H26')}
  ${[34, 48, 62].map(x => L('wall', `M${x},46V30M${x - 3},42h6M${x - 3},38h6M${x - 3},34h6`)).join('')}${R('wall surf', 30, 14, 36, 9, ' rx="4.5"')}${L('thin', 'M34,60H62M34,74H62')}
  ${waves(70, 64, [12, 21, 30], 0, 36, 'hl', .2, .16)}${tok(130, 67.5, '72 dB(A)', 'hl', 1.0)}`);

/* ================= elevators ================= */
const carPlan = inner => svg(`${cut(30, 8, 100, 8)}${cut(30, 16, 8, 74)}${cut(122, 16, 8, 74)}${cut(30, 90, 26, 8)}${cut(104, 90, 26, 8)}${R('wall surf', 44, 24, 72, 62)}
  ${R('fill-hl a-fade', 47, 27, 66, 56, D(.2))}${R('thin', 47, 27, 66, 56)}${R('surf', 60, 82, 40, 6)}${L('thin', 'M60,84.5H79M81,86.5H100M58,94H80M80,96H102')}${inner}`);
P.OB_Elevator_CarWidthClear = carPlan(dimH(47, 113, 56, { text: '1600', ty: 49, tcls: 'bare', d: .4 }));
P.OB_Elevator_CarDepthClear = carPlan(dimV(72, 27, 83, { text: '2400', tcls: 'bare', d: .4 }));
const carSec = (inner, sx = 30, fill = true) => `${cut(sx, 4, 8, 104)}${cut(sx + 92, 4, 8, 104)}${L('thin', `M${sx + 50},4V26M${sx + 46},4V26`)}${R('wall surf', sx + 16, 26, 68, 64)}${fill ? R('fill-hl a-fade', sx + 19, 30, 62, 56, D(.2)) : ''}${R('thin', sx + 19, 30, 62, 56)}${inner}`;
P.OB_Elevator_CarHeightClear = svg(carSec(dimV(70, 30, 86, { text: '2400', tcls: 'bare', d: .4 })));
P.OB_Elevator_LoadRated = svg(carSec(`<g class="a-rise"${D(.4)}>${L('hl fill-hl', 'M62,86L67,62H93L98,86Z')}${L('hl', 'M76,62a4,4 0 1 1 8,0')}</g>${tok(80, 48, '1600 kg', 'hl bare', 1.0)}${arrow(110, 62, 110, 82, 'hl', .8, 'a-fade')}`, 30, false));
P.OB_Elevator_PassengersRated = svg(carSec(`${[58, 69, 80, 91, 102].map((x, i) => person(x, 85, 'hl', ` style="--d:${n(.3 + i * .12)}s"`).replace(/class="hl"/g, 'class="hl a-pop"')).join('')}${tok(80, 49, '21', 'hl bare', 1.1)}`, 30, false));
P.OB_Elevator_SpeedRated = svg(`${carSec(L('thin', 'M30,96V104M42,94V104M54,96V104M66,94V104M78,96V104'), 2, false)}${L('hl a-draw', 'M130,78V18', ` pathLength="1"${D(.3)}`)}${L('hl a-fade', 'M125,25L130,17L135,25', D(.8))}${tok(131, 96, '1.75 m/s', 'hl', 1.1)}`);
P.OB_Elevator_FirefighterUse = svg(`${carSec(`<g class="a-pop"${D(.5)}>${L('hl fill-hl', 'M40,72a16,17 0 0 1 32,0z')}${L('hl', 'M34,72H78M56,55v-5')}${L('hl thin', 'M51,72v-7l5,-3l5,3v7')}</g>`, 6, false)}${flame(130, 104, .8, .1)}${check(130, 46, 1.3)}`);
// shaft section: one landing door per stop on the front side
const stopsY = [100, 84, 68, 52, 36, 20];
P.OB_Elevator_StopsOpenings = svg(`${cut(100, 2, 8, 106)}${stopsY.map(y => L('wall', `M8,${y}H60M60,${y - 12}V${y - 16}`)).join('')}${L('wall', 'M60,100V108')}
  ${R('wall surf', 66, 54, 28, 14)}${L('thin', 'M80,54V2')}${stopsY.map((y, i) => L('dim a-fade', `M60,${y}V${y - 12}`, D(.2 + i * .15)) + tok(46, y - 3, String(i + 1), 'mut bare', .2 + i * .15, 'a-fade')).join('')}${tok(132, 58, '6', 'hl', 1.3)}`);
P.OB_Elevator_RegulatorNumber = svg(`${L('wall', 'M4,96H70')}${R('wall surf', 10, 22, 52, 74)}${R('thin', 15, 27, 42, 69)}${L('thin', 'M36,27V96')}${R('thin', 28, 12, 16, 6)}${R('hl surf a-flash', 59, 50, 6, 9, D(.1))}
  ${L('ext a-draw', 'M65,50L78,30', ` pathLength="1"${D(.4)}`)}${L('ext a-draw', 'M65,59L78,76', ` pathLength="1"${D(.4)}`)}${plate(78, 30, 76, 46, '# 048213', .7)}`);

/* ================= stairs, ramps, guards ================= */
const steps = (x, y, k, run, rise) => { let d = `M${x},${y}`; for (let i = 0; i < k; i++) d += `v${-rise}h${run}`; return d; };
// 18 real risers
P['Actual Number of Risers'] = svg(`${L('wall', 'M4,98H30')}${L('cut', steps(14, 98, 18, 6, 4.5) + 'H152V24H126L27,98Z')}
  ${Array.from({ length: 18 }, (_, i) => L('dim a-fade', `M${14 + 6 * i},${98 - 4.5 * i}v-4.5`, D(.1 + i * .06))).join('')}${tok(20, 84, '1', 'mut', .1, 'a-fade').replace('x="20"', 'x="7"')}${tok(46, 36, '18', 'hl', 1.3)}`);
const stairZoom = inner => svg(`${L('wall', 'M4,96H46')}${L('cut', 'M14,96V74H48V52H82V30H152V44H126L46,96Z')}${inner}`);
P['Actual Riser Height'] = stairZoom(`${L('hl', 'M48,74V52')}${dimV(34, 52, 74, { ext1: [30, 46], text: '180', tx: 10, d: .3 })}`);
P['Actual Tread Depth'] = stairZoom(`${L('hl', 'M48,52H82')}${dimH(48, 82, 40, { ext1: [50, 35], ext2: [29, 24], text: '280', ty: 34, d: .3 })}`.replace('M82,29V24', 'M82,45V35'));
P.OB_Stair_NonSlipSurface = stairZoom(`${[[14, 74], [48, 52], [82, 30]].map(([x, y], i) => R('fill-acc a-growx o-l', x, y - 1.6, 11, 3.2, D(.3 + i * .25))).join('')}${[[14, 74], [48, 52], [82, 30]].map(([x, y]) => L('thin', `M${x + 14},${y - 4}h3M${x + 20},${y - 4}h3M${x + 26},${y - 4}h3`)).join('')}${check(124, 80, 1.3)}`);
const flight = `${L('wall', 'M4,98H33')}${L('cut', steps(14, 98, 5, 16, 10) + 'H152V56H100L33,98Z')}`;
P.OB_Stair_Headroom = svg(`${flight}${cut(40, 6, 112, 8)}${L('thin dash', 'M4,94.3L100,34.3')}${dimV(62, 14, 58, { text: '2050', tx: 31, d: .3 })}`);
P.OB_Stair_PartOfExit = svg(`${flight}${L('thin', 'M6,98V62H18V98')}${L('hl a-draw slow', 'M146,30H112L40,75H10', ` pathLength="1"${D(.2)}`)}${L('hl a-fade', 'M16,70L9,75L16,80', D(1.1))}${check(126, 84, 1.5)}`);
P.OB_Element_BarrierFree = svg(`${L('wall', 'M4,98H152')}${L('cut', 'M10,98L112,76H152V98Z')}${L('wall', 'M10,74L112,52H152')}${L('thin', 'M14,97V73M62,87V63M112,76V52M148,76V52')}${wheelchair(130, 76, 'hl', .4)}${check(40, 36, 1.2)}`);
P['Actual Run Width / Width'] = svg(`${cut(18, 6, 10, 100)}${cut(132, 6, 10, 100)}${L('thin', [14, 26, 38, 50, 62, 74, 86, 98].map(y => `M28,${y}H132`).join(''))}${L('thin', 'M32,6V106M128,6V106')}${arrow(48, 100, 48, 12, 'thin', null, '')}
  ${dimH(28, 132, 56, { text: '1100', ty: 50, d: .3 })}`);
const guardSec = `${cut(8, 84, 96, 10)}${R('wall surf', 94, 30, 4, 54)}${C('wall surf', 96, 27, 3.5)}${L('thin', 'M92,84h8')}${C('thin', 96, 46, 1.6)}${C('thin', 96, 62, 1.6)}`;
P['Railing Height'] = svg(`${guardSec}${dimV(120, 23.5, 84, { ext1: [101, 125], ext2: [106, 125], text: '1070', d: .3 })}`);
P.OB_Guard_LoadLineDesign = svg(`${guardSec}${L('thin dash', 'M96,84L104,26')}${arrow(40, 27, 88, 27, 'hl', .3)}${L('hl thin a-fade', 'M30,20v14M24,22v10', D(.5))}${tok(60, 16, '0.75 kN/m', 'hl', 1.0)}`);
P.OB_Handrail_Diameter = svg(`${cut(8, 6, 16, 100)}${L('wall', 'M24,84H70Q80,84 80,76M24,90H74Q86,90 86,76')}${C('fill-hl a-pop', 80, 56, 20, D(.2))}${C('hl', 80, 56, 20)}${L('thin', 'M76,56h8M80,52v8')}
  ${dimH(60, 100, 22, { ext1: [56, 17], ext2: [56, 17], text: '38', ty: 16, d: .5 })}`);
const guardElev = `${cut(6, 100, 148, 7, 6)}${[22, 58, 94, 130].map(x => R('wall surf', x, 17, 6, 69)).join('')}${R('wall surf', 8, 12, 144, 5)}${R('wall surf', 8, 86, 144, 4)}${L('wall', 'M12,90V100M148,90V100')}`;
P.OB_Guard_InfillOpeningMax = svg(`${guardElev}<g class="a-pop"${D(1.2)}><circle class="thin dash sunk" cx="115" cy="58" r="16.6"/></g>${tok(115, 61.3, '100', 'mut bare', 1.3, 'a-fade')}${dimH(64, 94, 42, { text: '95', ty: 36, d: .2 })}`);
const guardFrame = `${cut(6, 100, 148, 7, 6)}${[14, 77, 140].map(x => R('wall surf', x, 17, 6, 73)).join('')}${R('wall surf', 8, 12, 144, 5)}${L('wall', 'M12,90V100M148,90V100')}`;
P.OB_Guard_InfillType = svg(`${guardFrame}${[23, 86].map((x, i) => R('fill-hl a-growy o-b', x, 21, 51, 65, D(.2 + i * .2)) + R('hl a-fade', x, 21, 51, 65, D(.2 + i * .2)) + L('hl thin a-fade', `M${x + 8},44l12,-14M${x + 8},54l20,-24M${x + 30},78l12,-14`, D(.7 + i * .2))).join('')}`);
P['Ramp Max Slope (1/x)'] = svg(`${L('wall', 'M4,92H154')}${L('cut', 'M14,92L134,82H152V92Z')}${L('hl a-draw', 'M14,92L134,82', ` pathLength="1"${D(.2)}`)}
  ${L('hl thin a-fade', 'M44,66H116V60Z', D(.7))}${tok(80, 76.5, '12', 'mut', .9, 'a-fade')}${tok(123, 66, '1', 'mut', .9, 'a-fade')}${tok(62, 40, '1:12', 'hl', 1.2)}${tok(104, 40, '8.3 %', 'mut', 1.4)}`);

/* ================= signs ================= */
const signPost = (y, inner = '') => `${ground(104, 30, 130)}${R('wall surf', 78, y + 60, 4, 104 - y - 60)}${R('wall surf', 50, y, 60, 60, ' rx="3"')}${R('thin', 54, y + 4, 52, 52, ' rx="2"')}${L('thin', `M68,${y + 30}H92M85,${y + 23}l7,7l-7,7`)}${inner}`;
P.OB_Sign_Height = svg(signPost(12, dimV(124, 12, 72, { ext1: [113, 129], ext2: [113, 129], text: '750', d: .3 })));
P.OB_Sign_Width = svg(signPost(28, dimH(50, 110, 18, { ext1: [26, 13], ext2: [26, 13], text: '750', ty: 12, d: .3 })));
P.OB_Sign_Message = svg(`${L('wall', 'M8,8H152')}${L('thin', 'M40,8V30M120,8V30')}${R('wall surf', 22, 30, 116, 54, ' rx="3"')}${R('fill-hl a-growx o-l', 28, 36, 104, 42, ` rx="2"${D(.2)}`)}
  ${arrow(38, 57, 68, 57, 'hl', .6)}${R('fill-acc a-growx o-l', 80, 46, 44, 8, D(.9))}${R('fill-acc a-growx o-l weak', 80, 60, 32, 8, D(1.1))}`);
const oct = (cx, cy, r) => poly(cx, cy, r, 8, 22.5);
P.OB_Sign_Category = svg(`${ground(102)}${L('wall', 'M34,64V102M80,68V102M126,64V102')}${L('fill-hl a-pop', oct(34, 42, 23), D(.3))}${L('hl a-pop', oct(34, 42, 23), D(.3))}${L('hl thin', oct(34, 42, 18))}
  ${L('thin surf', poly(80, 44, 24, 4, 0))}${R('thin surf', 108, 24, 38, 40, ' rx="2"')}`.replace('M34,64V102', 'M34,65V102'));
P.OB_Sign_StandardCode = svg(`${ground(104, 6, 96)}${R('wall surf', 48, 70, 4, 34)}${L('wall surf', oct(50, 44, 30))}${L('thin', oct(50, 44, 25))}${L('thin', 'M36,44H64')}${tag(124, 46, 'Ra-1', .7, [80, 45, 106, 45])}`);
const braille = [[0, 0], [0, 1], [1, 0], [3, 0], [3, 2], [4, 1], [6, 0], [7, 0], [7, 1], [6, 2], [9, 1], [10, 0], [10, 2]];
P.OB_Sign_TactileBraille = svg(`${R('wall surf', 20, 14, 88, 84, ' rx="4"')}${R('thin', 26, 20, 76, 40, ' rx="2"')}${tok(64, 44, '204', 'bare', null, '')}
  ${R('fill-hl a-growx o-l', 26, 66, 76, 26, ` rx="2"${D(.3)}`)}${braille.map(([i, j], k) => C('fill-acc a-pop', 39 + i * 5, 72.5 + j * 5.5, 1.7, D(.6 + k * .05))).join('')}${check(132, 56, 1.5)}`);

/* ================= sprinklers ================= */
const pendent = bulb => `<path class="wall" d="M22,8H138M22,18H75M85,18H138M75,18V25H85V18"/><rect class="wall surf" x="73" y="25" width="14" height="6"/><path class="wall" d="M74.5,31C74.5,43 77,49 80,52C83,49 85.5,43 85.5,31"/><rect class="${bulb || 'fire thin fill-fire'}" x="78.6" y="32.5" width="2.8" height="17" rx="1.4"/><path class="wall heavy" d="M70,54.5H90M80,52v2.5"/>`;
P.OB_Sprinkler_KFactor = svg(`${pendent()}
  <path class="hl a-draw" pathLength="1" d="M71,58Q42,60 27,102"${D(.2)}/><path class="hl a-draw" pathLength="1" d="M89,58Q118,60 133,102"${D(.2)}/>
  <path class="hl thin a-draw" pathLength="1" d="M75.5,58Q60,64 53,102"${D(.35)}/><path class="hl thin a-draw" pathLength="1" d="M84.5,58Q100,64 107,102"${D(.35)}/><path class="hl thin a-draw" pathLength="1" d="M80,59V102"${D(.5)}/>${tok(127, 44, 'K 80', 'hl', 1.2)}`);
// enlarged pendent sprinkler: the glass bulb is the heat-sensitive element
const bigSp = (x, d = .3) => `${R('wall surf', x - 9, 2, 18, 12)}${R('wall surf', x - 17, 14, 34, 9)}${L('wall', `M${x - 15},23C${x - 15},54 ${x - 8},68 ${x},74C${x + 8},68 ${x + 15},54 ${x + 15},23`)}${R('fill-hl', x - 3.5, 25, 7, 45, ' rx="3.5"')}${R('hl a-flash', x - 3.5, 25, 7, 45, ` rx="3.5"${D(d)}`)}${L('wall heavy', `M${x - 22},78H${x + 22}M${x},74v4`)}`;
P.OB_Sprinkler_TemperatureRating = svg(`${bigSp(50)}${flame(50, 110, .75, .1)}${waves(50, 96, [9, 14], -90, 40, 'fire thin', .3, .12).replace(/a-fade/g, 'a-rise')}${tag(120, 48, '68 °C', .9, [54, 47, 100, 47])}`);
P.OB_Sprinkler_Response = svg(`${bigSp(50)}${flame(50, 110, .75, .1)}${waves(50, 96, [9, 14], -90, 40, 'fire thin', .3, .12).replace(/a-fade/g, 'a-rise')}${L('ext a-draw', 'M54,47L103,47', ` pathLength="1"${D(.6)}`)}${timer(120, 48, 15, .9, .16)}`);
P.OB_Sprinkler_Type = svg(`${L('wall', 'M4,8H156')}${R('fill-hl a-pop', 14, 14, 44, 50, ` rx="3"${D(.2)}`)}
  ${L('wall', 'M18,22H54M36,22V30')}${L('hl', 'M31,30H41M32,30C32,40 34,44 36,47C38,44 40,40 40,30M29,49.5H43M36,47v2.5')}${L('hl thin a-fade', 'M32,53Q24,56 20,62M40,53Q48,56 52,62', D(.6))}
  ${L('wall', 'M64,56H104M84,56V48')}${L('wall', 'M79,48H89M80,48C80,38 82,34 84,31C86,34 88,38 88,48M84,31v-2.5')}${L('wall', 'M76,31Q84,24 92,31')}
  ${cut(142, 14, 10, 60)}${L('wall', 'M142,40H134M134,35V45M134,36C124,36 120,38 117,40C120,42 124,44 134,44M117,40h-2.5M114.5,33V44')}${L('wall', 'M114.5,33H124')}`);
P.OB_Sprinkler_HazardClassification = svg(`${cut(8, 4, 144, 7)}${L('wall', 'M8,100H152')}${L('wall', 'M40,11V20M35,22H45')}${L('hl thin a-draw', 'M37,25Q22,30 14,64', ` pathLength="1"${D(.2)}`)}${L('hl thin a-draw', 'M43,25Q58,30 66,64', ` pathLength="1"${D(.2)}`)}
  ${L('thin', 'M18,100V78H62V100M18,84H62M70,100V86H82V100M82,86V70')}${R('thin', 30, 68, 14, 10)}
  ${[0, 1, 2].map(i => R(i === 0 ? 'hl fill-acc a-growy o-b' : 'thin', 104 + i * 14, 84 - i * 14, 9, 16 + i * 14, i === 0 ? D(.8) : '')).join('')}${L('wall', 'M98,100H152')}`);
P.OB_FireProtection_CoverageArea = svg(`${L('thin', 'M8,14H152M8,98H152M38,4V108M122,4V108')}${R('fill-hl a-pop', 38, 14, 84, 84, D(.3))}${R('hl dash a-fade', 38, 14, 84, 84, D(.3))}
  ${[[38, 14], [122, 14], [38, 98], [122, 98]].map(() => '').join('')}${C('wall surf', 80, 56, 6)}${L('wall', 'M76,52l8,8M84,52l-8,8')}${L('hl thin dash a-fade', 'M86,56H122M80,50V14', D(.8))}${tok(80, 82, '81 m²', 'hl bare', 1.1)}`);

/* ================= dampers (duct through a rated wall) ================= */
const duct = (o = {}) => `${cut(70, 4, 14, 34)}${cut(70, 66, 14, 40)}${L('wall', o.gap ? `M8,38H${o.gap[0]}M${o.gap[1]},38H152M8,66H152` : 'M8,38H152M8,66H152')}${R('wall surf', 66, 38, 22, 28)}`;
const curtain = (y2 = 64, cls = 'hl') => { let d = 'M77,40', k = Math.round((y2 - 40) / 6); d += 'l3,3'; for (let i = 0; i < k - 1; i++) d += i % 2 ? 'l6,6' : 'l-6,6'; return L(cls + ' a-draw', d + (k % 2 ? 'l-3,3' : 'l3,3'), ` pathLength="1"${D(.4)}`); };
const stack = R('wall surf', 68, 39.5, 18, 5) + L('thin', 'M68,42H86');
P.OB_Damper_FireResistanceRating = svg(`${duct()}${curtain()}${flame(34, 106, 1.0, .1)}${waves(40, 52, [8, 14], 0, 40, 'fire thin', .3, .12)}${timer(124, 90, 11, .7)}${tok(120, 25, '1.5 h', 'hl', 1.7)}`);
P.OB_Damper_AccessDoor = svg(`${duct({ gap: [98, 124] })}${stack}${L('thin dash', 'M77,45V64')}${L('fill-hl a-fade', 'M98,38L119,21A27,27 0 0 1 125,38Z', D(.3))}${L('hl thin dash a-fade', 'M119,21A27,27 0 0 1 125,38', D(.3))}${L('hl a-fade', 'M98,38L119,21', D(.3))}${L('hl thin dash', 'M98,38H125')}${C('fill-acc', 98, 38, 2)}${check(124, 88, 1.3)}`);
P.OB_Damper_Actuation = svg(`${duct()}${curtain(64, 'wall')}${R('fill-hl a-pop', 96, 8, 30, 20, ` rx="2"${D(.3)}`)}${R('hl a-pop', 96, 8, 30, 20, ` rx="2"${D(.3)}`)}${tok(111, 21.5, 'M', 'hl bare', .6, 'a-fade')}
  ${L('hl thin a-draw', 'M96,22H88', ` pathLength="1"${D(.7)}`)}${L('hl thin dash a-fade', 'M88,22V40', D(.8))}${L('hl a-fade', 'M92,48v12M89,56l3,4.5l3,-4.5', D(1.0))}`.replace('M88,22V40', 'M90,22V38'));
P.OB_Damper_RatingDynamicStatic = svg(`${duct()}${curtain(58)}${L('hl thin a-fade', 'M92,42v10M89,48.5l3,4l3,-4', D(.9))}${arrow(14, 46, 56, 46, 'hl', .1)}${arrow(14, 58, 56, 58, 'hl', .25)}${arrow(100, 60, 142, 60, 'hl thin weak', .5)}`);
P.OB_Damper_TemperatureRelease = svg(`${duct()}${stack}${L('wall', 'M77,44.5V49M77,56V65')}${R('fill-hl', 73.5, 49, 7, 7, ' rx="1"')}${R('hl a-flash', 73.5, 49, 7, 7, ` rx="1"${D(.4)}`)}
  ${waves(34, 52, [8, 14, 20], 0, 34, 'fire thin', .1, .12)}${flame(22, 64, .6, .1)}${tag(122, 22, '74 °C', .9, [80.5, 49, 104, 26])}`);

/* ================= fire alarm, emergency power ================= */
P.OB_FireAlarm_DetectionSetPoint = svg(`${cut(8, 4, 144, 8)}${L('wall surf', 'M64,12H96V17Q96,27 80,27Q64,27 64,17Z')}${L('hl a-flash', 'M72,27.5H88', D(.9))}${C('fill-acc a-flash', 80, 21, 2, D(.9))}
  ${flame(80, 106, 1.0, .1)}${waves(80, 82, [16, 25, 34], -90, 26, 'fire thin', .3, .15).replace(/a-fade/g, 'a-rise')}${tok(128, 56, '57 °C', 'hl', 1.2)}`);
const dev = (x, y, cls = 'wall surf') => C(cls, x, y, 5.5);
P.OB_FireAlarm_DeviceAddress = svg(`${L('thin', 'M38,48H142V90H24V78')}${R('wall surf', 10, 34, 28, 44, ' rx="2"')}${R('thin', 15, 39, 18, 10)}${L('thin', 'M15,56H33M15,62H33M15,68H27')}
  ${[[64, 48], [128, 48], [142, 70], [112, 90], [72, 90]].map(p => dev(p[0], p[1])).join('')}${C('fill-hl', 96, 48, 5.5)}${C('hl a-flash', 96, 48, 5.5, D(.4))}${tag(96, 24, 'L2-D045', .8, [96, 42, 96, 30])}`);
P.OB_FireAlarm_Listing = svg(`${R('wall surf', 14, 28, 46, 62, ' rx="3"')}${R('thin', 20, 34, 34, 28, ' rx="2"')}${L('wall', 'M28,42H46M37,42V54')}${R('hl surf a-flash', 23, 70, 28, 12, ` rx="1"${D(.1)}`)}${L('hl thin', 'M27,74h12M27,78h18')}
  ${L('ext a-draw', 'M51,70L78,30', ` pathLength="1"${D(.4)}`)}${L('ext a-draw', 'M51,82L78,76', ` pathLength="1"${D(.4)}`)}${plate(78, 30, 76, 46, 'ULC-S529', .7)}`);
const rays = (cx, cy, r1, r2, angs, d) => angs.map((a, i) => { const t = a * Math.PI / 180; return L('hl a-flash', `M${n(cx + r1 * Math.cos(t))},${n(cy + r1 * Math.sin(t))}L${n(cx + r2 * Math.cos(t))},${n(cy + r2 * Math.sin(t))}`, D(d)); }).join('');
P.OB_FireAlarm_VisualSignalIntensity = svg(`${cut(8, 6, 12, 100)}${R('wall surf', 20, 36, 22, 40, ' rx="2"')}${L('thin', 'M24,66H38M24,70H38')}${L('fill-hl', 'M42,44h5a6,10 0 0 1 0,20h-5z')}${L('hl', 'M42,44h5a6,10 0 0 1 0,20h-5z')}
  ${rays(46, 54, 16, 38, [-60, -30, 0, 30, 60], .2)}${tok(122, 57.5, '75 cd', 'hl', .9)}`);
P.OB_Luminaire_EmergencyLightingType = svg(`${cut(8, 6, 12, 100)}${L('wall', 'M20,100H152')}${L('fill-hl a-fade', 'M62,24L150,52V100H96Z', D(.3))}${L('hl thin a-fade', 'M62,24L150,52M62,24L96,100', D(.3))}
  ${R('wall surf', 20, 32, 42, 26, ' rx="2"')}${R('thin', 27, 40, 22, 11)}${L('thin', 'M49,43.5h3v4h-3M31,45.5h5M33.5,43v5M41,45.5h4')}${C('wall surf', 30, 25, 6)}${C('hl surf a-flash', 56, 25, 6, D(.1))}${C('fill-acc a-flash', 56, 25, 2.2, D(.1))}`);
P.OB_Generator_FuelAutonomy = svg(`${ground(96, 6, 112)}${R('wall surf', 12, 76, 92, 20)}${R('fill-hl a-growx o-l', 15, 82, 86, 11, D(.3))}${L('hl thin a-fade', 'M15,82H101', D(.3))}
  ${R('wall surf', 20, 46, 44, 30, ' rx="2"')}${L('thin', 'M26,52V70M32,52V70M38,52V70M44,52V70')}${R('wall surf', 64, 52, 30, 24, ' rx="4"')}${C('thin', 79, 64, 6)}${L('wall', 'M52,46V34H62')}
  ${timer(132, 44, 14, .8)}${tok(132, 78, '2 h', 'hl', 1.8)}`);
P.OB_Equipment_EmergencyPower = svg(`${C('wall surf', 26, 34, 13)}${tok(26, 37.5, 'G', 'bare', null, '')}${R('wall surf', 60, 20, 26, 28, ' rx="2"')}${L('thin', 'M73,4V20')}${L('wall', 'M66,34h5l9,-7M80,34h6')}${C('solid', 71, 34, 1.5)}${C('thin', 73, 26, 1.5)}
  ${L('hl a-draw slow', 'M39,34H66M86,34H121V54', ` pathLength="1"${D(.2)}`)}${R('fill-hl a-fade', 102, 54, 38, 46, D(1.0))}${R('hl a-fade', 102, 54, 38, 46, D(1.0))}${L('thin', 'M121,60V94M109,66h8M109,74h8M109,82h8M125,66h8M125,74h8M125,82h8')}${check(40, 78, 1.5)}`);
const alarm = (x, y, d) => `<path class="fill-acc a-flash" d="M${x - 6},${y}A6,4.5 0 0 0 ${x + 6},${y}Z"${D(d)}/>` + waves(x, y + 1, [9.5, 14], 90, 38, 'hl thin', d + .1, .12);
P.OB_SmokeAlarm_Interconnected = svg(`<path class="wall" d="M8,96H136"/><path class="wall" d="M24,96V40L74,10L124,40V96M24,40H124M24,68H124"/><path class="thin" d="M74,40V68"/><path class="thin" d="M40,66c-4,-4 4,-6 0,-10c-3,-3 3,-5 2,-8"/>
  <path class="hl thin dash a-fade" d="M49,40V33H99V40M74,33V68"${D(.7)}/>${alarm(49, 40, .2)}${alarm(99, 40, 1.0)}${alarm(74, 68, 1.3)}${check(142, 56, 1.8)}`);

/* ================= plumbing fixture, windows ================= */
P.OB_PlumbingFixture_BarrierFree = svg(`${cut(134, 6, 12, 100)}${L('wall', 'M8,100H134')}${R('fill-hl a-growy o-b', 100, 62, 34, 38, D(.3))}${R('hl thin dash a-fade', 100, 62, 34, 38, D(.3))}
  ${L('wall surf', 'M134,48H100Q96,48 96,52V56Q112,62 134,62Z')}${L('wall', 'M126,48V40H116V43')}${L('thin', 'M124,62V70H134')}${wheelchair(88, 100, 'hl', .7)}${check(34, 40, 1.3)}`);
const win = inner => svg(`${R('wall surf', 28, 10, 104, 88)}${R('wall', 24, 98, 112, 4)}${inner}${R('thin', 83, 14, 45, 80)}${R('wall', 79, 16, 45, 76)}${L('thin', 'M62,6h12M70,2.5l4,3.5l-4,3.5')}`);
P.OB_Window_OpeningClearArea = win(`${area(32, 14, 46, 80)}${tok(55, 57.5, '0.38 m²', 'hl bare', 1.0)}`);
P.OB_Window_OpeningClearDimensionMin = win(`${R('fill-hl a-fade', 32, 14, 46, 80, D(.2))}${R('thin dash', 32, 14, 46, 80)}${dimH(32, 78, 58, { text: '420', ty: 51, tcls: 'bare', d: .4 })}`);
P.OB_Window_Egress = svg(`${cut(70, 4, 14, 26)}${cut(70, 72, 14, 30)}${cut(84, 96, 68, 6)}${hatch(8, 86, 62, 5, 6)}${L('wall', 'M8,86H70')}${R('fill-hl a-fade', 70, 30, 14, 42, D(.2))}${L('solid', 'M70,30h14v3h-14zM70,69h14v3h-14z')}
  ${L('thin', 'M72,33L44,48')}${person(124, 96)}${L('hl a-draw', 'M112,52H36', ` pathLength="1"${D(.5)}`)}${L('hl a-fade', 'M43,47L35,52L43,57', D(1.0))}${check(36, 24, 1.4)}`);

/* ================= rail platform (section across the track) ================= */
const railI = x => L('wall surf', `M${x - 4.5},88h9v-2h-3v-5h2.5v-3h-8v3h2.5v5h-3z`);
const track = `${L('thin', 'M6,96H104')}${R('wall surf', 20, 88, 52, 5)}${railI(30)}${railI(62)}${L('lot', 'M46,14V104')}${L('cut', 'M96,50H154V106H106V58H96Z')}`;
P.OB_Platform_EdgeOffsetTrack = svg(`${R('thin dash', 16, 22, 60, 52, ' rx="7"')}${track}${dimH(46, 96, 36, { ext2: [49, 31], text: '1600', ty: 30, d: .3 })}`);
P.OB_Platform_HeightAboveRail = svg(`${track}${L('ext a-fade', 'M67,78H91', D(.3))}${dimV(86, 50, 78, { ext1: [81, 95], text: '915', tx: 62, d: .3 })}`);
P.OB_Platform_TactileWarningSurface = svg(`${R('thin dash', 16, 22, 60, 52, ' rx="7"')}${track}${R('fill-acc a-growx o-l', 98, 46.5, 24, 3.5, D(.3))}${[101, 107, 113, 119].map((x, i) => L('hl a-pop', `M${x - 2},46.5a2,2.2 0 0 1 4,0`, D(.6 + i * .1))).join('')}${check(132, 24, 1.3)}`);

/* ================= passenger boarding bridge ================= */
P.OB_BoardingBridge_CabFloorHeightRange = svg(`${ground(96)}${R('wall surf', 4, 14, 16, 82)}${L('thin dash', 'M20,42L88,26V38L20,54')}${R('thin dash', 88, 22, 18, 16)}
  ${L('wall surf', 'M20,42L88,58V70L20,54Z')}${R('wall surf', 88, 54, 18, 16)}${L('wall', 'M70,66V90')}${C('wall surf', 66, 92, 3.5)}${C('wall surf', 74, 92, 3.5)}
  ${L('ext a-fade', 'M107,38H121M107,70H121', D(.2))}${L('dim a-draw', 'M116,70V38', ` pathLength="1"${D(.35)}`)}${L('dim a-fade', 'M113.4,40.6l5.2,-5.2M113.4,72.6l5.2,-5.2', D(.35))}
  ${L('thin dash', 'M116,70V96')}${tok(123, 41.3, '5.9 m', 'hl start', .9)}${tok(123, 73.3, '2.6', 'hl start', 1.1)}`);
P.OB_BoardingBridge_GateNumber = svg(`${cut(4, 4, 152, 12)}${L('thin', 'M112,30C105,37 103,50 103,62V110M112,30C119,37 121,50 121,62V110M103,76L66,98V108M121,76L156,96')}
  ${L('fill-hl a-fade', 'M58,22L66,18L104,52L98,60Z', D(.3))}${L('hl a-draw', 'M58,22L66,18L104,52L98,60Z', ` pathLength="1"${D(.3)}`)}${C('wall surf', 62, 20, 6)}${tag(28, 48, 'B27', .9, [57, 23, 38, 38])}`);

/* ================= output ================= */
const missing = params.filter(p => !P[p.name]).map(p => p.name);
const extra = Object.keys(P).filter(k => !params.some(p => p.name === k));
if (missing.length || extra.length) { console.error('MISSING', missing, 'EXTRA', extra); process.exit(1); }
const out = {}; for (const p of params) out[p.name] = P[p.name].trim();
fs.writeFileSync(path.join(__dirname, 'out-1.json'), JSON.stringify(out, null, 1));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pi = name => `<span class="pi">${out[name]}</span>`;
const cards = params.map((p, i) => `
  <article class="card" data-i="${i}">
    <div class="pair"><div class="pane">${pi(p.name)}</div><div class="pane" data-theme="dark">${pi(p.name)}</div></div>
    <footer><code>${i} ${esc(p.name)}</code><span class="lbl">${esc(p.label)}</span><span class="ex">${esc(p.example)}${p.unit ? ' ' + esc(p.unit) : ''}</span></footer>
  </article>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview-1.html'), `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenBEP · parameter illustrations · share 1 (${params.length})</title>
<style>
:root{--ink:#14201D;--muted:#5A6662;--line:#D5DBD5;--surface:#FFF;--sunk:#E9EDE8;--accent:#1C55C9;--accent-soft:#E3EBFB;--on-accent:#FFF;
  --f-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;--f-sans:system-ui,-apple-system,"Segoe UI",sans-serif}
[data-theme=dark]{--ink:#E4EBE8;--muted:#97A39F;--line:#2A3632;--surface:#151D1B;--sunk:#1B2522;--accent:#7AA2FF;--accent-soft:#1D2A47;--on-accent:#0B1020}
*{box-sizing:border-box}
body{margin:0;padding:20px;background:#F4F6F3;color:var(--ink);font:14px/1.4 var(--f-sans)}
h1{font-size:18px;margin:0 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(352px,1fr));gap:12px}
.card{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}
.pair{display:grid;grid-template-columns:1fr 1fr}
.pane{background:var(--surface);color:var(--ink);padding:10px 8px;display:flex;justify-content:center}
footer{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:7px 10px;border-top:1px solid var(--line)}
code{font:600 12px var(--f-mono);grid-column:1/-1;overflow-wrap:anywhere}
.lbl{color:var(--muted);font-size:12px}.ex{font:12px var(--f-mono);color:var(--accent);text-align:right;max-width:170px;overflow-wrap:anywhere}
</style>
<link rel="stylesheet" href="kit.css"><link rel="stylesheet" href="kit-1.css">
</head><body>
<h1>Parameter illustrations · share 1 · ${params.length} drawings</h1>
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
</body></html>`);
console.log('drawn', Object.keys(out).length, 'of', params.length);
