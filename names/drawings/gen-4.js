// Share 4: 95 parameter drawings. Run: node gen-4.js  -> out-4.json + preview-4.html
const fs = require('fs'), path = require('path');
const K = require('./kit.js');
const { svg, cut, hatch, tok, dimH, dimV, arc, waves, arrow, flame, check, plate, D, n } = K;
const params = require('./params-4.json');

/* ---------- small primitives ---------- */
const pl = c => /a-draw/.test(c) ? ' pathLength="1"' : '';
const r = (c, x, y, w, h, d, rx) => `<rect class="${c}"${pl(c)} x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${rx ? ` rx="${rx}"` : ''}${D(d)}/>`;
const p = (c, dd, d, extra = '') => `<path class="${c}"${pl(c)} d="${dd}"${extra}${D(d)}/>`;
const ci = (c, x, y, rad, d) => `<circle class="${c}"${pl(c)} cx="${n(x)}" cy="${n(y)}" r="${rad}"${D(d)}/>`;
const g = (c, body, d) => `<g class="${c}"${D(d)}>${body}</g>`;
const at = (x, y, body, s = 1) => `<g transform="translate(${x},${y})${s !== 1 ? ` scale(${s})` : ''}">${body}</g>`;
const ring = (c, x0, y0, x1, y1, t, d) => p(c, `M${x0},${y0}H${x1}V${y1}H${x0}ZM${x0 + t},${y0 + t}V${y1 - t}H${x1 - t}V${y0 + t}Z`, d, ' fill-rule="evenodd"');
const ground = (y, x0 = 6, x1 = 154) => hatch(x0, y, x1 - x0, 5, 6) + p('wall', `M${x0},${y}H${x1}`);

/* ---------- glyphs (origin-centred, placed with at()) ---------- */
const G = {
  shield: c => p(c, 'M0,-10L8,-7V1C8,6 4,9 0,11C-4,9 -8,6 -8,1V-7Z'),
  weight: c => p(c, 'M-10,9L-6.5,-4H6.5L10,9Z') + ci(c.replace('fill-hl', '').replace('surf', ''), 0, -7.5, 3.2),
  person: c => ci(c, 0, -5, 4.2) + p(c, 'M-8.5,9C-8.5,0.5 8.5,0.5 8.5,9'),
  eye: c => p(c, 'M-9,0Q0,-7 9,0Q0,7 -9,0Z') + ci(c, 0, 0, 2.4),
  folder: c => p(c, 'M0,0H7L9,2.5H20V15H0Z'),
  cube: c => p(c, 'M0,0h13v12h-13zM0,0l4,-4h13l-4,4M13,12l4,-4v-12'),
  bird: c => p(c, 'M-8,1Q-4,-6 0,1Q4,-6 8,1'),
  troffer: (c, w = 36, h = 18) => r(c, 0, 0, w, h) + p('thin', `M${w / 3},2V${h - 2}M${2 * w / 3},2V${h - 2}`),
  truck: c => r(c, 0, 0, 16, 10) + p(c, 'M16,3.5h4.5l3,3.5v3h-7.5z') + ci(c, 5, 11.6, 2.4) + ci(c, 19, 11.6, 2.4),
  factory: c => p(c, 'M0,0V-14L8,-20V-14L16,-20V-14L24,-20V0Z') + p(c, 'M26,0V-28H31V0'),
  lock: c => r(c, -6, -2, 12, 10, null, 1.5) + p(c, 'M-3.5,-2V-5.5A3.5,3.5 0 0 1 3.5,-5.5V-2'),
  fan: c => ci(c, 0, 0, 8) + ci(c, 0, 0, 1.6) + p(c, 'M0,-1.6C2,-5 5,-5 6,-3M1.4,.8C5,1 6,4 4.6,6M-1.4,.8C-3.5,4 -6.5,3 -7,1M-.4,-1.6C-2,-5 -1,-7 1,-7.8'),
  db: c => p(c, 'M-16,-9A16,4.5 0 0 1 16,-9V9A16,4.5 0 0 1 -16,9Z') + p(c, 'M-16,-9A16,4.5 0 0 0 16,-9M-16,0A16,4.5 0 0 0 16,0'),
  pin: c => p(c, 'M0,0C-6,-8 -7,-11 -7,-14A7,7 0 1 1 7,-14C7,-11 6,-8 0,0Z') + ci(c.replace('fill-hl', 'surf'), 0, -14, 2.5),
  tower: c => p(c, 'M-9,34L-3,0H3L9,34M-13,6H13M-13,6L-3,0M13,6L3,0M-10,15H10M-10,15L-4.6,6M10,15L4.6,6M-3,0L0,-7L3,0M-4.6,6L7,24M4.6,6L-7,24M-7.2,24H7.2'),
  seal: (c, rr = 13) => ci(c, 0, 0, rr) + ci(c.replace('fill-hl', '') + ' thin', 0, 0, rr - 3.2),
  tick: c => p(c, 'M-4.5,.5l3.2,3.2l6,-7'),
  cloud: c => p(c, 'M-14,9a6.5,6.5 0 0 1 -1,-12.9a9,9 0 0 1 17,-3.6a7.5,7.5 0 0 1 12.5,5.2a5.8,5.8 0 0 1 -1.5,11.3z'),
};
const doc = (c, x, y, w, h, k = 7) => p(c, `M${x},${y}H${x + w - k}L${x + w},${y + k}V${y + h}H${x}Z`) + p(c.replace(/fill-hl|surf|sunk/g, ''), `M${x + w - k},${y}V${y + k}H${x + w}`);
const lines = (c, x, ys, ws, d) => p(c, ys.map((y, i) => `M${x},${y}h${ws[i % ws.length]}`).join(''), d);
const tagShape = (c, x, y, w, h, d) => p(c, `M${x + 8},${y}H${x + w}V${y + h}H${x + 8}L${x},${y + h / 2}Z`, d);
const hex = (c, cx, cy, d) => p(c, `M${cx - 11},${cy}L${cx - 5.5},${cy - 9.5}H${cx + 5.5}L${cx + 11},${cy}L${cx + 5.5},${cy + 9.5}H${cx - 5.5}Z`, d);
const lvl = (x, y, d) => p('hl fill-acc a-pop o-b', `M${x - 4.5},${y - 7}h9l-4.5,7z`, d);
// arc with an open arrow head at its end
function arcArrow(c, cx, cy, rr, a0, a1, d) {
  const e = a1 * Math.PI / 180, x = cx + rr * Math.cos(e), y = cy + rr * Math.sin(e), t = e + Math.PI / 2 * Math.sign(a1 - a0);
  const h = s => `${n(x - 3.6 * Math.cos(t + s * .55))},${n(y - 3.6 * Math.sin(t + s * .55))}`;
  const dd = a1 > a0 ? arc(cx, cy, rr, a0, a1) : `M${n(cx + rr * Math.cos(a0 * Math.PI / 180))},${n(cy + rr * Math.sin(a0 * Math.PI / 180))}A${rr},${rr} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 0 ${n(x)},${n(y)}`;
  return p(c, `${dd}M${h(1)}L${n(x)},${n(y)}L${h(-1)}`, d);
}
const recycle = (cx, cy, rr, c, d) => [0, 120, 240].map((a, i) => arcArrow(c + ' a-fade', cx, cy, rr, a - 80, a + 10, d + i * .15)).join('');

/* ---------- backdrops ---------- */
// pump elevation (same as the approved serial-number sample); tx = where the enlarged label sits
const pump = (ty0 = 30, ty1 = 76, hl = true) => `
  <path class="wall" d="M6,88H68"/>
  <rect class="wall surf" x="10" y="82" width="54" height="4"/>
  <path class="wall" d="M16,82V76M22,82V76M38,82V78M58,82V78"/>
  <circle class="wall surf" cx="19" cy="65" r="11"/><circle class="thin" cx="19" cy="65" r="3"/>
  <path class="wall surf" d="M14,55.5V44H24V55.5"/><path class="wall" d="M12,44H26"/>
  <path class="wall" d="M8,65H5M5,59V71"/>
  <rect class="wall surf" x="30" y="61" width="4" height="8"/>
  <rect class="wall surf" x="34" y="52" width="30" height="26" rx="3"/>
  <path class="thin" d="M38,56H60M38,74H60"/>` + (hl ? `
  <rect class="hl surf a-flash" x="42" y="60" width="14" height="9" rx="1"${D(.1)}/>
  <path class="ext a-draw" pathLength="1" d="M56,60L76,${ty0}"${D(.4)}/><path class="ext a-draw" pathLength="1" d="M56,69L76,${ty1}"${D(.4)}/>` : '');
// nameplate with three slots; one slot carries the value
function plate2(x, y, w, slot, inner, d = 0) {
  const ry = [y + 5, y + 19, y + 33];
  let s = `<g class="a-pop o-l"${D(d)}>` + r('wall surf', x, y, w, 50, null, 2.5) +
    [0, 1, 2].filter(i => i !== slot).map(i => p('thin', `M${x + 10},${ry[i] + 6}h${w - 30 - i * 9}`)).join('') + `</g>`;
  s += r('fill-hl a-growx o-l', x + 5, ry[slot], w - 10, 12, d + .35, 1.5) + inner(ry[slot], d + .75);
  return s;
}
const calendar = (x, y, d, cx = 2, cy = 1) => g('a-pop', r('wall surf', x, y, 48, 44, null, 2.5) + p('wall', `M${x},${y + 10}h48M${x + 12},${y - 3}v6M${x + 36},${y - 3}v6`) +
  [0, 1, 2].map(j => [0, 1, 2, 3].map(i => (i === cx && j === cy) ? '' : ci('thin', x + 9 + i * 10, y + 18 + j * 9, 1.2)).join('')).join(''), d) +
  r('fill-acc a-pop', x + 5 + cx * 10, y + 14 + cy * 9, 8, 8, d + .5, 1.5);
// time axis
const axis = (y, x0 = 12, x1 = 150) => arrow(x0, y, x1, y, 'thin', null, '');
const unitBox = (c, x, y) => r(c, x, y, 26, 20, null, 2) + ci(c.replace('surf', ''), x + 9, y + 10, 5.5) + p(c.replace('surf', ''), `M${x + 18},${y + 5}v10M${x + 21.5},${y + 5}v10`);
// door elevation; ox shifts it
const doorEl = (ox, o = {}) => {
  const x = 44 + ox;
  return p('thin', 'M8,96H152') +
    (o.frame ? ring('hl fill-hl a-fade', x, 16, x + 56, 96, 4, .3) + p('surf', `M${x + 4.8},95.2h46.4v1.6h-46.4z`) : ring('wall surf', x, 16, x + 56, 96, 4) + p('surf', `M${x + 4.6},95.4h46.8v1.4h-46.8z`)) +
    r(o.leaf ? 'hl fill-hl a-fade' : 'wall surf', x + 4, 20, 48, 76, o.leaf ? .3 : null) +
    p('thin', `M${x + 4},30h2.5M${x + 4},58h2.5M${x + 4},86h2.5`) + p('wall', `M${x + 42},60h6`) + ci('wall surf', x + 42, 60, 1.6);
};
// 2 x 3 rooms plan, the zone is the L made of rooms 1, 2 and 5
const zoneL = (y0, y1) => { const m = (y0 + y1) / 2; return `M8,${y0}H104V${y1}H56V${m}H8Z`; };
const rooms6 = (y0, y1) => { const m = (y0 + y1) / 2; return p('wall heavy', `M8,${y0}H152V${y1}H8Z`) + p('wall', `M56,${y0}V${y1}M104,${y0}V${y1}M8,${m}H152`); };
// oblique pavement strip: front face x 36..116, layers at y 40/52/66/96, depth (30,-18)
const pav = (hlLayers, d = .2) => {
  const ys = [40, 52, 66, 96], dx = 30, dy = -18, x0 = 36, x1 = 116; let s = '';
  s += hatch(30, 96, 92, 5, 6);
  s += p('wall surf', `M${x0},40H${x1}L${x1 + dx},${40 + dy}H${x0 + dx}Z`) + p('wall surf', `M${x1},40L${x1 + dx},${40 + dy}V${96 + dy}L${x1},96Z`) + r('wall surf', x0, 40, 80, 56);
  // granular base stipple
  s += p('thin dots', [[44, 74], [58, 82], [70, 72], [84, 86], [98, 76], [108, 88], [50, 90], [92, 70], [76, 90], [124, 70], [136, 58], [130, 80]].map(q => `M${q[0]},${q[1]}h.01`).join(''));
  const a = ys[hlLayers[0]], b = ys[hlLayers[1]];
  s += g('a-fade', p('fill-hl', `M${x0},${a}H${x1}L${x1 + dx},${a + dy}V${b + dy}L${x1},${b}H${x0}Z`) + (hlLayers[0] === 0 ? p('fill-hl', `M${x0},40H${x1}L${x1 + dx},${40 + dy}H${x0 + dx}Z`) : ''), d);
  s += p('wall', `M${x0},52H${x1}l${dx},${dy}M${x0},66H${x1}l${dx},${dy}`);
  s += p('hl a-draw', `M${x0},${a}V${b}H${x1}V${a}` + (hlLayers[0] === 0 ? `H${x0}L${x0 + dx},${a + dy}H${x1 + dx}L${x1},${a}` : `H${x0}`) + `M${x1},${b}L${x1 + dx},${b + dy}V${a + dy}`, d + .1);
  return s;
};
// bar set in plan inside a slab outline
const BY = [36, 45, 54, 63, 72, 81, 90];
const bars = (c, d) => r('thin', 8, 28, 96, 70) + BY.map((y, i) => p(c, `M17,${y + 4}V${y}H95V${y + 4}`, d == null ? null : d + i * .08)).join('');
// footing + column in section; fx = footing left
const footing = fx => p('thin', `M6,44H${fx + 28}M${fx + 52},44H130`) + hatch(6, 44, fx + 22, 5, 6) + hatch(fx + 52, 44, 130 - fx - 52, 5, 6) + cut(fx + 28, 10, 24, 60) + cut(fx, 70, 80, 22);
// room section shell: slabs + side walls
const shell = (top = 8, bot = 94) => cut(8, top, 144, 7, 6) + cut(8, bot, 144, 8, 6) + cut(8, top + 7, 8, bot - top - 7) + cut(144, top + 7, 8, bot - top - 7);
const bridge = (c = 'wall surf') => p('thin', 'M6,84H20M38,84c4,-3 6,3 10,0s6,3 10,0s6,3 10,0s6,3 10,0s6,3 10,0s6,3 10,0s6,3 10,0M140,84H154') +
  p('wall', 'M6,54H16L30,84M154,54H144L130,84') + p('thin', 'M6,29H154M14,29V34M34,29V34M54,29V34M74,29V34M94,29V34M114,29V34M134,29V34') +
  r(c, 6, 34, 148, 5) + r(c, 14, 39, 132, 8) +
  [52, 100].map(x => r(c, x - 3, 47, 14, 5) + r(c, x, 52, 8, 40) + p('wall', `M${x - 6},92h20`)).join('') + r('cut', 6, 39, 8, 15) + r('cut', 146, 39, 8, 15);

/* ---------- drawings ---------- */
const P = {};

/* -- asset records: pump + enlarged label -- */
{
  let x = 84, dd = ''; const pat = [2, 1, 1, 2, 3, 1, 1, 1, 2, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 1, 2, 2, 3, 1, 1, 2, 2, 1, 1, 3, 2, 1, 1, 1, 2, 1];
  pat.forEach((w, i) => { if (i % 2 === 0 && x + w <= 146) dd += `M${x},37h${w}v22h${-w}z`; x += w; });
  P.OB_Asset_Barcode = svg(`${pump(28, 80)}
    ${g('a-pop o-l', r('wall surf', 76, 28, 78, 52, null, 2.5), .7)}
    ${p('fill-acc a-growx o-l', dd, 1.0)}
    ${tok(115, 72.5, 'SQI-000123', 'hl bare', 1.5, 'a-fade')}`);
}
P.OB_Asset_OwnerIdentifier = svg(`${pump(24, 46, false)}
  ${p('thin', 'M56,58C60,40 70,36 84,35')}
  ${tagShape('wall surf a-pop o-l', 78, 24, 76, 22, .3)}${ci('thin', 85, 35, 1.6)}
  ${r('fill-hl a-growx o-l', 91, 28, 59, 14, .6, 1.5)}${tok(120.5, 38.3, 'AHU-0003', 'hl bare', 1.0, 'a-fade')}
  ${p('hl thin dash a-fade', 'M120,46V66', 1.3)}
  ${at(120, 82, G.db('wall surf'))}${p('hl a-fade', 'M110,88.5h20', 1.5)}`);
P.OB_Asset_SerialNumber = svg(`${pump()}${plate(76, 30, 78, 46, 'SN-0049231', .7)}`);
P.Model = svg(`${pump(28, 78)}${plate2(72, 28, 84, 1, (y, d) => tok(114, y + 9.3, 'TRX-24-40K-L', 'hl bare', d, 'a-fade'), .7)}`);
P.Manufacturer = svg(`${pump(28, 78)}${plate2(76, 28, 78, 0, (y, d) => g('a-fade', at(84, y + 10, p('hl thin', 'M0,0V-5L4,-8V-5L8,-8V-5L12,-8V0Z')) + p('hl', `M102,${y + 6}h40`), d), .7)}`);
P.OB_Asset_InstallationDate = svg(`${pump(0, 0, false)}
  ${p('thin', 'M36,6V16M30,22a6,6 0 1 0 6,-6')}
  ${p('hl a-fade', 'M52,12V38M48,34l4,4.5l4,-4.5', .2)}
  ${calendar(92, 16, .5)}
  ${tok(116, 80, '2027-05-14', 'hl', 1.3)}`);
P.OB_Asset_WarrantyStartDate = svg(`${axis(74)}
  ${r('thin dash', 44, 58, 92, 10)}
  ${p('thin', 'M60,74v3M76,74v3M92,74v3M108,74v3M124,74v3')}
  ${p('hl a-draw', 'M44,78V34', .2)}${ci('fill-acc a-pop', 44, 74, 2.6, .2)}
  ${at(44, 24, g('a-pop', G.shield('hl fill-hl') + G.tick('hl thin'), .7), 1)}
  ${tok(46, 94, '2027-06-01', 'hl', 1.2)}`);
P.OB_Asset_WarrantyDuration = svg(`${axis(74)}
  ${p('thin', 'M44,70v8M60,74v3M76,74v3M92,74v3M108,74v3M124,70v8')}
  ${at(26, 46, G.shield('thin') + G.tick('thin'), .8)}
  ${r('fill-hl a-growx o-l', 44, 58, 80, 10, .2)}
  ${dimH(44, 124, 50, { text: 'P5Y', ty: 42, d: .5 })}`);
P.OB_Asset_ServiceLifeExpected = svg(`${axis(88)}
  ${p('thin', 'M30,84v8M54,88v3M78,88v3M102,88v3M126,84v8')}
  ${unitBox('wall surf', 17, 40)}${unitBox('thin dash', 113, 40)}
  ${arcArrow('thin', 126, 30, 6, 150, 400)}
  ${r('fill-hl a-growx o-l', 30, 72, 96, 8, .2)}
  ${dimH(30, 126, 66, { text: 'P20Y', ty: 56, d: .5 })}`);
/* -- provenance -- */
const sheet = () => doc('wall surf', 14, 10, 60, 92) + lines('thin', 22, [24, 31, 38, 45], [36, 44, 30, 40]);
P.OB_Element_StampedDate = svg(`${sheet()}
  ${at(52, 76, G.seal('thin surf', 14) + G.tick('thin'))}
  ${p('ext a-fade', 'M68,76H78', .4)}
  ${calendar(96, 20, .4, 1, 1)}
  ${tok(117, 86, '2027-03-15', 'hl', 1.2)}`);
P.OB_Element_StampedBy = svg(`${sheet()}
  ${at(52, 76, G.seal('thin surf', 14) + G.tick('thin'))}
  ${at(116, 36, g('a-pop', G.person('hl fill-hl'), .3), 1.5)}
  ${p('thin', 'M86,86H148')}
  ${p('hl a-draw slow', 'M88,80c4,-12 8,-14 8,-4c0,8 5,-12 9,-8c3,3 -4,12 2,10c6,-2 6,-10 10,-8c3,2 -1,8 3,8c5,0 6,-8 10,-6c3,1 2,6 6,5l8,-3', .8)}`);
P.OB_Element_InfoStatus = svg(`${r('wall surf', 56, 6, 48, 24, null, 2)}${lines('thin', 62, [13, 18.5, 24], [30, 36, 22])}
  ${p('thin dash', 'M80,38H128V46M80,38V46')}
  ${p('hl a-draw', 'M80,30V38H32V46', .2)}
  ${at(32, 64, g('a-pop', G.seal('hl fill-hl', 16) + G.tick('hl'), .7))}
  ${ci('thin', 80, 64, 15)}${arcArrow('thin', 80, 64, 7.5, 200, 330)}${arcArrow('thin', 80, 64, 7.5, 20, 150)}
  ${ci('thin', 128, 64, 15)}${tok(128, 67.5, '?', 'mut bare', null, '')}
  ${p('hl a-fade', 'M20,88H44', 1.1)}`);
P.OB_Element_ShareAudience = svg(`${r('wall surf', 56, 22, 52, 72, null, 2)}
  ${r('thin dash', 64, 58, 24, 28, null, 1)}${at(76, 73, g('a-pop', G.lock('hl'), 1), 1)}
  ${at(24, 56, g('a-pop', G.eye('hl fill-hl'), .2), 1.4)}
  ${p('hl dash a-draw', 'M40,56H56', .5)}
  ${at(136, 58, G.person('thin'), 1.2)}
  ${p('thin dash', 'M108,72H124')}
  ${tok(24, 84, 'PUBLIC', 'hl bare', .7, 'a-fade')}
  ${tok(136, 90, 'OWNER', 'mut bare', null, '')}`);
P.OB_Element_ShareDetail = svg(`${r('wall surf', 12, 40, 36, 44, null, 1)}
  ${p('wall surf', 'M62,84V50L80,34L98,50V84Z')}${r('thin', 74, 58, 12, 14, null, 1)}
  ${g('a-pop', p('hl fill-hl', 'M112,84V50L130,34L148,50V84Z') + r('hl thin', 124, 58, 12, 14, null, 1), .3)}
  ${lines('hl thin a-fade', 118, [92, 97], [24, 16], .8)}
  ${tok(30, 102, 'MASS', 'mut bare', null, '')}
  ${tok(80, 102, 'SHAPE', 'mut bare', null, '')}
  ${tok(130, 108, 'SHAPE_DATA', 'hl bare', 1, 'a-fade')}`);
P.OB_Element_InfoSource = svg(`
  ${g('a-pop', doc('hl fill-hl', 20, 22, 44, 58) + doc('hl fill-hl', 12, 30, 44, 58), .1)}
  ${lines('hl thin a-fade', 19, [44, 50, 56], [24, 30, 20], .4)}
  ${tok(34, 76, '2014', 'hl bare', .5, 'a-fade')}
  ${arrow(68, 58, 98, 58, 'hl', .9)}
  ${at(106, 44, G.cube('wall surf'), 2.2)}
  ${lines('thin', 110, [50, 56, 62], [18, 22, 14])}`);
P.OB_Equipment_AutomationReference = svg(`
  ${p('wall', 'M6,70H112M6,92H112')}${p('thin', 'M112,70V92M6,70V92')}
  ${p('wall heavy', 'M40,90L60,72')}${ci('solid', 50, 81, 1.6)}
  ${r('wall surf', 42, 56, 16, 14, null, 1.5)}${p('wall', 'M50,70V81')}
  ${p('hl dash a-draw', 'M50,56V26H92', .3)}${ci('fill-acc a-pop', 50, 56, 2.4, .2)}
  ${g('a-pop', r('hl fill-hl', 92, 10, 58, 32, null, 2.5) + r('hl thin surf', 98, 15, 22, 12, null, 1) + p('hl thin', 'M126,17h18M126,22h12M98,35h4M106,35h4M114,35h4M122,35h4'), .9)}
  ${tok(121, 58, 'AHU3.SAT', 'hl', 1.4)}`);
P.OB_Element_GISFeatureIdentifier = svg(`
  ${p('wall surf', 'M8,18L28,12L48,18L68,12V70L48,76L28,70L8,76Z')}${p('thin', 'M28,12V70M48,18V76M8,40C20,34 30,52 44,46S60,30 68,34M8,60C24,56 36,66 68,54')}
  ${at(38, 46, g('a-pop o-b', G.pin('hl fill-hl'), .2))}
  ${at(128, 40, G.tower('wall'))}${p('wall', 'M112,74H144')}
  ${p('hl thin dash a-draw', 'M50,36H110', .6)}${p('hl a-fade', 'M106,32.5l4,3.5l-4,3.5M54,32.5l-4,3.5l4,3.5', 1.1)}
  ${tok(80, 98, 'LT-3013-0457', 'hl', 1.4)}`);
P.OB_Element_FabricationMark = svg(`${p('wall', 'M6,84H154')}
  ${r('wall surf', 30, 76, 10, 8)}${r('wall surf', 118, 76, 10, 8)}
  ${r('wall surf', 14, 44, 130, 32)}${p('thin', 'M14,49H144M14,71H144')}
  ${r('wall surf', 10, 38, 4, 44)}${p('wall', 'M144,40V80')}${p('thin', 'M132,52h.01M132,68h.01M138,52h.01M138,68h.01', null, ' stroke-linecap="round" stroke-width="2"')}
  ${r('fill-hl a-growx o-l', 46, 53, 52, 14, .3, 1.5)}${tok(72, 63.4, 'C12-L2', 'hl bare', .8, 'a-fade')}
  ${p('thin', 'M80,6V14M74,20a6,6 0 1 0 6,-6M80,26L40,44M80,26L120,44')}`);
P.OB_Element_PositionAccuracy = svg(`
  ${p('thin cl', 'M6,58H154M72,6V106')}
  ${ci('fill-hl a-pop', 72, 58, 34, .2)}${ci('hl thin dash a-fade', 72, 58, 34, .3)}
  ${r('thin dash', 55, 36, 26, 26)}
  ${r('cut', 59, 45, 26, 26)}${p('wall', 'M67,58H77M72,53V63')}
  ${p('dim a-draw', 'M72,58H106', .8)}${p('dim a-fade', 'M103.4,60.6l5.2,-5.2', .8)}
  ${tok(124, 48, '±25', 'hl', 1.4)}`);
/* -- sustainability / documents -- */
const dot = (x, y, rr, d) => `<circle class="fill-acc a-rise" cx="${x}" cy="${y}" r="${rr}"${D(d)}/>`;
P.OB_Element_CarbonEmbodied = svg(`
  <rect class="hl thin dash a-fade" x="5" y="40" width="121" height="54" rx="4"${D(.1)}/>
  <path class="thin" d="M9,88H156"/>
  <path class="wall sunk" d="M10,88L20,71L26,77L32,67L42,88Z"/>
  <path class="thin" d="M45,78l3,3l-3,3M80,78l3,3l-3,3M129,78l3,3l-3,3"/>
  <rect class="wall surf" x="51" y="74" width="16" height="10"/><path class="wall surf" d="M67,77.5h4.5l3,3.5v3h-7.5z"/>
  <circle class="wall surf" cx="56" cy="85.6" r="2.4"/><circle class="wall surf" cx="70" cy="85.6" r="2.4"/>
  <path class="wall surf" d="M112,88V56H117V88"/>
  <path class="wall surf" d="M87,88V72L95,66V72L103,66V72L111,66V88Z"/>
  <path class="wall surf" d="M136,76h13v12h-13zM136,76l4,-4h13l-4,4M149,88l4,-4v-12"/>
  ${dot(27, 61, 1.5, .5)}${dot(29, 54, 1.1, .6)}${dot(61, 68, 1.5, .7)}${dot(63, 61, 1.1, .8)}${dot(114.5, 51, 1.5, .9)}${dot(113, 45, 1.1, 1.0)}
  <g class="a-pop"${D(1.3)}><path class="hl fill-hl" d="M72,31a6.5,6.5 0 0 1 -1,-12.9a9,9 0 0 1 17,-3.6a7.5,7.5 0 0 1 12.5,5.2a5.8,5.8 0 0 1 -1.5,11.3z"/>
  <text class="tok hl bare" x="86" y="27">CO<tspan class="sub" dy="2">2</tspan><tspan dy="-2">e</tspan></text></g>
  ${tok(36, 27, '48.2 kg', 'hl', 1.6)}`);
P.OB_Element_EPDReference = svg(`
  ${at(12, 62, G.cube('wall surf'), 2)}
  ${p('ext a-draw', 'M50,60H70', .2)}
  ${g('a-pop o-l', doc('wall surf', 70, 8, 70, 96) + lines('thin', 78, [40, 47, 54, 61], [40, 52, 46, 34]) + at(122, 54, G.cloud('thin'), .45), .4)}
  ${tok(96, 27, 'EPD', 'hl bare', .9, 'a-fade')}
  ${r('fill-hl a-growx o-l', 76, 74, 58, 14, 1.0, 1.5)}${p('hl a-fade', 'M82,81h4M90,81h26M120,81h8', 1.4)}`);
P.OB_Element_ContentRecycled = svg(`
  ${r('fill-hl a-growx o-l', 20, 58, 30, 30, .3)}
  ${r('wall', 20, 58, 120, 30)}${p('thin', 'M80,58V88M110,58V88')}
  ${p('hl a-fade', 'M50,52V94', .8)}
  ${recycle(35, 30, 10.5, 'hl', .9)}
  ${tok(35, 104, '25 %', 'hl', 1.5)}${tok(140, 104, '100', 'mut', null, '')}${p('thin', 'M20,92v4M140,92v4')}`);
P.OB_Element_SpecificationSection = svg(`
  ${r('wall surf', 14, 14, 66, 86, null, 2)}${p('wall', 'M24,14V100')}${lines('thin', 32, [28, 35, 42], [38, 30, 34])}
  ${[22, 36, 64, 78].map(y => r('thin surf', 80, y, 7, 11)).join('')}
  ${r('hl fill-acc a-growx o-l', 80, 50, 9, 11, .3)}
  ${r('fill-hl a-growx o-l', 30, 50, 46, 11, .4)}${p('hl thin a-fade', 'M34,55.5h30', .7)}
  ${p('ext a-draw', 'M89,55.5H100', .6)}
  ${tok(128, 59, '26 51 13', 'hl', 1.0)}`);
{
  const node = (x, y, w, c, d) => r(c, x, y - 8, w, 16, d, 2);
  P['Assembly Code'] = svg(`
    ${p('thin', 'M12,24H22M12,88H22M36,56H44V24H56M44,56V88H56M82,56H90V84H102')}
    ${node(2, 24, 10, 'thin')}${node(2, 88, 10, 'thin')}${node(56, 24, 20, 'thin')}${node(56, 88, 20, 'thin')}${node(102, 84, 30, 'thin')}
    ${p('hl a-draw', 'M8,56H22', .1)}${p('hl a-draw', 'M36,56H52', .5)}${p('hl a-draw', 'M82,56H90V28H100', .9)}
    ${g('a-pop', node(22, 56, 14, 'hl fill-hl'), .2)}${tok(29, 59.4, 'C', 'hl bare', .3, 'a-fade')}
    ${g('a-pop', node(52, 56, 30, 'hl fill-hl'), .6)}${tok(67, 59.4, 'C10', 'hl bare', .7, 'a-fade')}
    ${g('a-pop', node(100, 28, 42, 'hl fill-hl'), 1.1)}${tok(121, 31.4, 'C1020', 'hl bare', 1.2, 'a-fade')}`);
}
P['Export to IFC As / IFC Predefined Type (names vary by Revit version - verify)'] = svg(`
  ${at(10, 42, G.troffer('wall surf', 44, 24))}
  ${arrow(60, 54, 86, 54, 'hl', .3)}
  ${g('a-pop o-l', doc('wall surf', 92, 10, 56, 90), .6)}
  ${tok(116, 30, 'IFC', 'hl bare', 1.0, 'a-fade')}
  ${r('fill-hl a-growx o-l', 99, 42, 42, 11, 1.1, 1.5)}${p('hl a-fade', 'M103,47.5h30', 1.4)}
  ${p('thin', 'M104,53V63.5H110')}
  ${r('fill-hl a-growx o-l', 110, 58, 31, 11, 1.4, 1.5)}${p('hl a-fade', 'M114,63.5h20', 1.7)}
  ${lines('thin', 99, [80, 87], [30, 22])}`);
P.Description = svg(`
  ${at(10, 22, G.troffer('wall surf', 30, 60))}
  ${p('ext a-draw', 'M40,52H58', .2)}
  ${r('fill-hl a-growx o-l', 58, 22, 94, 60, .4, 3)}
  ${p('hl a-draw', 'M66,36H138', .8)}${p('hl a-draw', 'M66,48H126', 1.0)}
  ${tok(66, 72, '600x1200', 'hl bare start', 1.3, 'a-fade')}${p('hl a-draw', 'M66,60H110', 1.2)}`);
/* -- type / instance identity -- */
const inst = (y) => [12, 62, 112].map(x => at(x, y, G.troffer('wall surf'))).join('');
P['Type Name'] = svg(`${inst(74)}
  ${p('hl thin a-draw', 'M80,32V52M30,74V52H130V74M80,52V74', .6)}
  ${r('hl fill-hl a-pop', 38, 12, 84, 20, .1, 3)}${tok(80, 25.4, 'LF-A1 2x4', 'hl bare', .4, 'a-fade')}`);
P['Type Mark'] = svg(`${inst(70)}
  ${[30, 80, 130].map((x, i) => p('thin', `M${x},48V70`) + g('a-pop', hex('hl fill-hl', x, 36), .2 + i * .3) + tok(x, 39.4, 'A1', 'hl bare', .35 + i * .3, 'a-fade')).join('')}`);
P.Mark = svg(`
  ${cut(6, 20, 12, 10)}${cut(44, 20, 23, 10)}${cut(93, 20, 23, 10)}${cut(142, 20, 12, 10)}
  ${[18, 67, 116].map(x => p('thin', `M${x + 26},30A26,26 0 0 1 ${x},56`) + r('wall surf', x, 30, 2.5, 26) + p('thin', `M${x + 13},${58}V68`)).join('')}
  ${r('thin surf', 16, 68, 30, 16, null, 8)}${p('thin', 'M24,76h14')}${r('thin surf', 114, 68, 30, 16, null, 8)}${p('thin', 'M122,76h14')}
  ${r('hl fill-hl a-pop', 52, 68, 56, 16, .3, 8)}${tok(80, 79.4, 'D-2.014', 'hl bare', .7, 'a-fade')}`);
P['Design Option'] = svg(`
  ${ring('cut', 8, 28, 72, 100, 4)}${ring('cut', 88, 28, 152, 100, 4)}
  ${p('hl a-draw', 'M40,32V70H12M40,70H68', .3)}
  ${p('thin dash', 'M92,58H148M120,58V96')}
  ${ci('hl fill-acc a-pop', 40, 13, 8, .1)}<text class="tok bare a-fade" x="40" y="16.4" style="fill:var(--on-accent);--d:.2s">1</text>
  ${ci('thin', 120, 13, 8)}${tok(120, 16.4, '2', 'mut bare', null, '')}`);
{
  const layer = (c, y, d) => p(c, `M14,${y}H98L146,${y - 20}H62Z`, d);
  P.Workset = svg(`
    ${layer('thin surf', 100)}${p('thin', 'M42,100L90,80M70,100L118,80M38,90H122')}
    ${layer('hl fill-hl a-rise', 72, .3)}${p('hl a-draw', 'M50,57H118M66,67L90,57M88,72L112,62M78,62H102', .8)}
    ${layer('thin surf', 44)}${p('wall', 'M28,41H92L128,27H64Z')}`);
}
P['Phase Created / Phase Demolished (map to IFC Status on export)'] = svg(`
  ${p('hl fill-hl a-fade', 'M8,10H152V18H16V102H8Z', .2)}
  ${p('hl a-draw', 'M8,10H152V18H16V102H8Z', .2)}
  ${r('thin dash', 66, 18, 7, 50)}${p('thin dash', 'M73,40h14M66,68h7')}
  ${cut(16, 72, 96, 8)}${cut(122, 72, 30, 8)}${cut(144, 18, 8, 54)}
  ${p('thin', 'M122,72A10,10 0 0 0 112,62')}${p('wall', 'M112,72V62')}`);
/* -- rooms -- */
const roomTag = (nameHl) => r('wall surf', 50, 40, 60, 34, null, 2) + p('thin', 'M50,57H110') +
  (nameHl ? r('fill-acc a-growx o-l', 58, 45.5, 44, 6, .4, 3) + tok(80, 69, '2.014', 'mut bare', null, '')
    : p('thin', 'M60,48.5H100') + r('fill-hl a-growx o-l', 54, 60, 52, 11, .4, 1.5) + tok(80, 69, '2.014', 'hl bare', .8, 'a-fade'));
const roomPlan = () => ring('cut', 10, 8, 150, 104, 5) + r('surf', 24, 98.4, 18, 6.2) + p('thin', 'M42,99A18,18 0 0 0 24,81') + p('wall', 'M24,99V81') +
  [26, 52, 78, 104].map(x => r('thin', x, 20, 16, 8)).join('') + [78, 104].map(x => r('thin', x, 84, 16, 8)).join('');
P.Name = svg(`${roomPlan()}${roomTag(true)}`);
P.Number = svg(`${roomPlan()}${roomTag(false)}`);
P['Room / Space (calculated, read-only)'] = svg(`
  ${r('fill-hl a-fade', 13, 13, 83, 86, .2)}
  ${ring('cut', 8, 8, 152, 104, 5)}${r('cut', 96, 13, 5, 86)}
  ${at(26, 24, G.troffer('wall surf', 30, 16))}
  ${p('hl thin dash a-draw', 'M41,40V58', .5)}
  ${r('hl surf a-pop', 22, 58, 50, 18, .8, 2)}${tok(47, 70.4, '2.014', 'hl bare', 1.0, 'a-fade')}
  ${r('thin', 112, 58, 28, 18, null, 2)}${p('thin', 'M118,67h16')}`);
P.Department = svg(`
  ${r('fill-hl a-fade', 8, 12, 36, 34, .2)}${r('fill-hl a-fade', 44, 12, 36, 34, .45)}${r('fill-hl a-fade', 8, 62, 48, 38, .7)}
  ${r('sunk', 80, 12, 72, 34)}${r('sunk', 104, 62, 48, 38)}
  ${p('wall', 'M44,12V46M80,12V46M116,12V46M8,46H152M8,62H152M56,62V100M104,62V100')}${p('wall heavy', 'M8,12H152V100H8Z')}
  ${p('hl a-draw', 'M8,12H80V46H8ZM8,62H56V100H8Z', .9)}`);
P.OB_Zone_MemberSpaces = svg(`
  ${p('fill-hl a-fade', zoneL(10, 102), .2)}${rooms6(10, 102)}
  ${p('hl dash a-fade', zoneL(10, 102), .4)}
  ${tok(32, 36, '2.010', 'hl bare', .6)}${tok(80, 36, '2.011', 'hl bare', .85)}${tok(80, 82, '2.014', 'hl bare', 1.1)}`);
P.OB_Zone_Area = svg(`${rooms6(10, 102)}
  ${p('fill-hl a-fade', zoneL(10, 102), .2)}${p('thin', 'M56,10V56M8,56H56')}
  ${p('hl a-draw slow', zoneL(10, 102), .3)}
  ${tok(68, 44, '840 m²', 'hl bare', 1.2)}`);
P.OB_Zone_Type = svg(`${rooms6(8, 70)}
  ${p('fire fill-fire a-fade', zoneL(8, 70), .2)}
  ${p('thin', 'M56,8V39M8,39H56')}
  ${flame(68, 34, .55, .6)}
  ${ci('hl fill-hl a-pop', 40, 92, 12, 1.0)}${flame(40, 100, .5, 1.1)}
  ${ci('thin', 80, 92, 12)}${at(80, 92, G.fan('thin'), .85)}
  ${ci('thin', 120, 92, 12)}${at(120, 93, G.lock('thin'), .9)}`);
P.OB_Room_AreaFloorGross = svg(`
  ${r('fill-hl a-growy o-b', 15, 13, 130, 86, .2)}
  ${ring('cut', 10, 8, 150, 104, 5)}${r('surf', 24, 98.4, 18, 6.2)}${p('thin', 'M42,99A18,18 0 0 0 24,81')}${p('wall', 'M24,99V81')}
  ${r('thin dash', 104, 24, 14, 14)}${r('thin', 118, 70, 27, 29)}
  ${r('hl a-draw', 15, 13, 130, 86, .3)}
  ${tok(72, 60, '68.9 m²', 'hl bare', 1.2)}`);
P.Area = svg(`${ground(94)}
  ${p('fill-hl a-growy o-b', 'M12,20H148V94H12ZM28,48H54V94H28ZM86,40H128V68H86Z', .2, ' fill-rule="evenodd"')}
  ${p('hl a-draw slow', 'M12,94V20H148V94M28,94V48H54V94', .3)}${r('hl a-draw', 86, 40, 42, 28, .8)}
  ${p('thin', 'M107,40V68')}${ci('thin', 50, 72, 1.4)}
  ${tok(60, 36, '18.4 m²', 'hl bare', 1.3)}`);
P.Volume = svg(`
  ${g('a-fade', p('fill-hl', 'M24,40H104L136,22V78L104,96H24Z') + p('fill-hl weak', 'M24,40H104L136,22H56Z'), .2)}
  ${p('thin dash', 'M56,22V78H136M56,78L24,96')}
  ${p('hl a-draw slow', 'M24,40H104V96H24ZM24,40L56,22H136L104,40M136,22V78L104,96', .3)}
  ${tok(64, 72, '173 m³', 'hl bare', 1.3)}`);
P['Floor Finish / Wall Finish / Ceiling Finish / Base Finish'] = svg(`${shell(4, 96)}
  ${p('thin', 'M40,11V26M120,11V26')}
  ${p('hl a-draw', 'M16.8,26H143.2', .2)}${tok(80, 39, 'ACT-1', 'hl', .5)}
  ${p('hl a-draw', 'M17.2,27V88', .7)}${tok(24, 61, 'PT-2', 'hl start', 1.0)}
  ${r('fill-acc a-pop', 140, 87, 3.4, 8.2, 1.2)}${p('ext a-fade', 'M138,88L128,76', 1.3)}${tok(134, 72, 'RB-1', 'hl end', 1.4)}
  ${p('hl a-draw', 'M18,95.2H139', 1.6)}${tok(72, 89, 'RF-1', 'hl', 1.9)}`);
P['Unbounded Height'] = svg(`${shell(6, 94)}
  ${r('fill-hl a-growy o-b', 16.6, 13.6, 126.8, 79.8, .2)}
  ${dimV(70, 13.6, 93.4, { text: '2700', d: .5 })}`);
P['Height Offset From Level'] = svg(`${shell(6, 94)}
  ${p('thin', 'M36,13V34M80,13V34M124,13V34')}
  ${r('hl fill-hl a-growx o-l', 16.6, 34, 126.8, 4.5, .2)}
  ${lvl(34, 93.4, .5)}
  ${dimV(70, 38.5, 93.4, { text: '2700', d: .7 })}`);
P.OB_Ceiling_Accessible = svg(`${cut(8, 6, 144, 8, 6)}
  ${p('thin', 'M20,14V60M56,14V60M92,14V60M128,14V60')}
  ${r('thin surf', 102, 24, 42, 18)}${p('thin', 'M108,24V42M138,24V42')}
  ${p('wall', 'M8,62H56M92,62H152M8,66H18M22,66H54M94,66H126M130,66H152')}${p('wall', 'M17,66h6M53,66h6M89,66h6M125,66h6M20,62V66M56,62V66M92,62V66M128,62V66')}
  ${p('hl fill-hl a-fade', 'M58,58L88,36L90.5,39.4L60.5,61.4Z', .3)}
  ${p('hl a-rise', 'M74,100V70M70,74l4,-4.5l4,4.5', .7)}
  ${check(138, 90, 1.3)}`);
const gypCeil = (y) => r('fill-hl a-growx o-l', 8, y, 144, 6, .3) + r('hl a-fade', 8, y, 144, 6, .3) + p('thin', `M56,${y}v6M104,${y}v6`);
P.OB_Ceiling_GypsumType = svg(`${cut(8, 6, 144, 8, 6)}
  ${p('thin', 'M30,14V44M80,14V44M130,14V44')}${p('wall', 'M12,44H148')}
  ${[24, 52, 80, 108, 136].map(x => p('wall', `M${x - 5},52h2.5v-6h5v6h2.5`)).join('')}
  ${gypCeil(52)}
  ${flame(40, 106, .8, .7)}
  ${p('ext a-fade', 'M100,60V72', 1.0)}${tok(100, 84, 'X', 'hl', 1.1)}`);
P.OB_Floor_GypsumType = svg(`${cut(8, 18, 144, 6, 5)}
  ${[18, 74, 130].map(x => r('wall surf', x, 24, 9, 36) + p('thin', `M${x},24l9,36M${x + 9},24l-9,36`)).join('')}
  ${p('thin', 'M27,42c6,-8 10,8 16,0s10,8 16,0s10,8 15,0M83,42c6,-8 10,8 16,0s10,8 16,0s10,8 15,0')}
  ${gypCeil(60)}
  ${flame(40, 108, .75, .7)}
  ${p('ext a-fade', 'M100,68V78', 1.0)}${tok(100, 90, 'X', 'hl', 1.1)}`);
P.OB_Wall_GypsumType = svg(`
  ${[26, 80, 134].map(x => p('wall', `M${x + 7},61.6H${x}V88.4H${x + 7}`)).join('')}
  ${p('thin', 'M36,75c5,-9 9,9 14,0s9,9 14,0s9,9 13,0M90,75c5,-9 9,9 14,0s9,9 14,0s9,9 13,0')}
  ${[55, 89].map(y => r('fill-hl a-growx o-l', 8, y, 144, 6, .3) + r('hl a-fade', 8, y, 144, 6, .3) + p('thin', `M62,${y}v6M116,${y}v6`)).join('')}
  ${flame(36, 50, .8, .7)}
  ${p('ext a-fade', 'M104,53V40', 1.0)}${tok(104, 34, 'X', 'hl', 1.1)}`);
P.OB_Ceiling_System = svg(`
  ${r('fill-hl a-fade', 44, 30, 24, 24, .2)}
  ${p('wall', 'M20,30H116V102H20ZM44,30V102M68,30V102M92,30V102M20,54H116M20,78H116')}
  ${r('thin', 72, 58, 16, 16)}${p('thin', 'M72,58l16,16M88,58l-16,16')}
  ${r('hl a-draw', 44, 30, 24, 24, .3)}
  ${dimH(44, 68, 19, { ext1: [29, 14], ext2: [29, 14], text: '600', ty: 12, d: .6 })}
  ${dimV(128, 30, 54, { ext1: [117, 133], ext2: [117, 133], text: '600', d: 1.0 })}`);
P.OB_Ceiling_Finish = svg(`${cut(8, 6, 144, 7, 6)}${p('thin', 'M30,13V30M80,13V30M130,13V30')}
  ${r('wall surf', 8, 30, 144, 6)}${p('thin', 'M44,30v6M80,30v6M116,30v6')}
  ${p('hl a-draw', 'M8,36.8H152', .2)}
  ${at(30, 92, G.eye('wall surf'), 1.1)}${p('thin dash', 'M34,82L52,42M38,84L80,42')}
  ${p('ext a-draw', 'M96,37L90,52', .6)}${p('ext a-draw', 'M134,37L140,52', .6)}
  ${g('a-pop', ci('hl fill-hl', 115, 72, 27) + p('hl thin', 'M98,62l7,-2M110,70l5,3M121,58l6,1M102,80l6,-3M118,84l8,-2M128,70l5,2M112,54l3,4M96,72l4,1') + p('hl thin dots', 'M106,66h.01M116,64h.01M124,76h.01M112,90h.01M132,82h.01M103,88h.01M122,66h.01M130,62h.01M108,58h.01M100,68h.01', null, ' stroke-width="1.6"'), .9)}`);
P.OB_Element_FinishColour = svg(`
  ${r('fill-hl a-fade', 12, 26, 60, 60, .2)}${r('hl a-draw slow', 12, 26, 60, 60, .2)}
  ${r('thin', 20, 34, 44, 44)}${r('thin', 28, 42, 28, 28)}${r('thin', 36, 50, 12, 12)}${p('thin', 'M12,26l24,24M72,26l-24,24M12,86l24,-24M72,86l-24,-24')}
  ${p('ext a-draw', 'M72,56H90', .8)}
  ${g('a-pop o-l', r('wall surf', 90, 30, 62, 52, null, 3) + r('hl fill-hl', 96, 36, 50, 24, null, 1.5), 1.0)}
  ${tok(121, 75, 'RAL 9010', 'hl bare', 1.4, 'a-fade')}`);
P.OB_Element_MountingType = svg(`${cut(6, 30, 12, 9, 5)}${cut(58, 30, 96, 9, 5)}
  ${p('hl fill-hl a-fade', 'M18,39V24H58V39Z', .2)}${p('hl a-draw', 'M18,39V24H58V39', .2)}${p('hl', 'M22,39H54')}
  ${p('hl thin a-fade', 'M26,45l-5,14M38,45v16M50,45l5,14', .8)}
  ${r('thin surf', 74, 39, 28, 7)}
  ${p('thin', 'M118,39V62M142,39V62')}${r('thin surf', 114, 62, 32, 7)}
  ${p('wall', 'M6,100H154')}`);
P.OB_CurtainWall_System = svg(`
  ${r('thin surf', 8, 30, 62, 9)}${p('thin', 'M8,34.5H70')}${r('thin surf', 90, 30, 62, 9)}${p('thin', 'M90,34.5H152')}
  ${p('hl fill-hl a-growy o-t', 'M66,24H79.4V86H70V42H66Z', .2)}${p('hl fill-hl a-growy o-t', 'M94,24H80.6V86H90V42H94Z', .2)}
  ${p('thin', 'M66,26h28')}${ci('solid', 68, 40.5, 1)}${ci('solid', 92, 40.5, 1)}
  ${dimV(112, 24, 86, { ext1: [97, 117], ext2: [93, 117], text: '150', d: .8 })}`);
P.OB_Roof_MembraneSystem = svg(`${cut(8, 78, 120, 12, 6)}
  ${r('thin surf', 8, 58, 120, 20)}${p('thin', 'M8,78l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l7,20l7,-20l1,3')}
  ${cut(128, 22, 18, 68, 6)}
  ${p('hl a-draw slow', 'M8,56.4H126.2V20.4H148', .2)}${p('hl a-draw slow', 'M8,52.6H122.6V16.6H148', .6)}
  ${tok(64, 38, '2× SBS', 'hl', 1.4)}`);
/* -- doors -- */
P.OB_Fenestration_FrameMaterial = svg(`${doorEl(-24, { frame: true })}
  ${p('ext a-draw', 'M76,40L104,34', .6)}${p('ext a-draw', 'M76,44L104,70', .6)}
  ${g('a-pop o-l', ci('wall surf', 124, 52, 24) + p('thin', 'M100,52H112M136,62H148') + p('hl', 'M112,58V40H124V46H130V40H138V66H132V58H126'), .9)}`);
P.OB_Door_LeafMaterial = svg(`${doorEl(-24, { leaf: true })}
  ${p('ext a-draw', 'M68,40L104,34', .6)}${p('ext a-draw', 'M68,44L104,70', .6)}
  ${g('a-pop o-l', ci('wall surf', 124, 52, 24) + r('hl fill-hl', 106, 45, 36, 14) + p('hl thin', 'M110,52c5,-5 9,5 14,0s9,5 14,0M110,48c5,-4 9,4 14,0s9,3 14,0M110,56c5,-4 9,4 14,0s9,3 14,0'), .9)}`);
P.OB_Door_GlazingArea = svg(`${doorEl(-34)}
  ${ring('wall surf', 66, 16, 90, 96, 4)}
  ${r('fill-hl a-growy o-b', 42, 26, 14, 26, .3)}${r('hl a-fade', 42, 26, 14, 26, .3)}
  ${r('fill-hl a-growy o-b', 70, 20, 16, 72, .5)}${r('hl a-fade', 70, 20, 16, 72, .5)}
  ${p('thin', 'M45,38l6,-7M74,40l8,-9M74,48l8,-9')}
  ${tok(102, 60, '0.45 m²', 'hl start', 1.2)}`);
P.Height = svg(`${doorEl(-14)}
  ${dimV(104, 20, 96, { ext1: [88, 109], text: '2134', d: .3 })}`);
P['Material / Structural Material / compound structure'] = svg(`
  ${r('fill-hl a-fade', 22, 26, 60, 60, .2)}${r('hl a-draw slow', 22, 26, 60, 60, .2)}
  ${r('thin', 29, 33, 46, 46, null, 3)}${[[33, 37], [71, 37], [33, 75], [71, 75], [52, 37], [52, 75]].map(q => ci('solid', q[0], q[1], 2)).join('')}
  ${p('hl thin a-fade', 'M42,48l3,-4l3,4zM60,60l3,-4l3,4zM40,66l2.5,-3.5l2.5,3.5zM62,46l2,-3l2,3zM50,56l2,-3l2,3z', .6)}
  ${p('hl thin dots a-fade', 'M38,56h.01M56,46h.01M48,68h.01M66,68h.01M58,52h.01M44,60h.01M66,54h.01M52,62h.01M46,42h.01', .6, ' stroke-width="1.5"')}
  ${p('ext a-draw', 'M82,56H96', .9)}
  ${tok(100, 59.4, '35 MPa', 'hl start', 1.2)}`);
/* -- furniture / casework -- */
P.OB_Element_SupplyInstallResponsibility = svg(`${p('wall', 'M6,84H154')}
  ${r('wall surf', 14, 54, 32, 30)}${p('thin', 'M14,54l32,30M46,54l-32,30M14,64h32M14,74h32')}
  ${arrow(56, 68, 92, 68, 'hl', .5)}
  ${cut(142, 24, 10, 60, 5)}
  ${r('wall surf', 104, 48, 38, 36)}${p('thin', 'M123,52V80M104,80H142')}${p('wall', 'M100,45H142V48H100Z')}
  ${p('hl a-fade', 'M136,56H148M136,74H148', 1.0)}
  ${tok(30, 100, 'OF', 'hl', .3)}${tok(123, 100, 'CI', 'hl', 1.1)}`);
P.OB_Furniture_BuiltIn = svg(`${cut(10, 8, 10, 88, 5)}${p('wall', 'M6,96H154')}
  ${r('wall surf', 20, 60, 44, 36)}${p('thin', 'M42,62V90M20,90H64')}${p('wall', 'M20,56H68V60H20Z')}
  ${r('wall surf', 20, 14, 30, 24)}${p('thin', 'M35,16V36')}
  ${p('hl a-draw', 'M12,20H27', .3)}${p('hl a-draw', 'M12,32H27', .45)}${p('hl a-draw', 'M12,68H27', .6)}${p('hl a-draw', 'M12,84H27', .75)}
  ${p('hl a-fade', 'M27,17.5v5M27,29.5v5M27,65.5v5M27,81.5v5', .9)}
  ${p('thin', 'M112,96V76H134V96M112,76V52M110,76H136')}${p('thin dash', 'M104,104H142M107,101l-3,3l3,3M139,101l3,3l-3,3')}
  ${check(84, 34, 1.3)}`);
P.OB_Furniture_DimensionsNominal = svg(`
  ${p('wall surf', 'M124,42V71H120V44')}${p('wall surf', 'M30,52L50,40H126L106,52Z')}
  ${r('wall surf', 30, 52, 76, 4)}${p('wall surf', 'M106,52L126,40V44L106,56Z')}
  ${r('wall surf', 32, 56, 4, 27)}${r('wall surf', 100, 56, 4, 27)}
  ${dimH(30, 106, 94, { ext1: [85, 99], ext2: [85, 99], text: '1800', ty: 106, d: .2 })}
  ${p('dim a-draw', 'M24,47L44,35', .8)}${p('dim a-fade', 'M22.2,44l3.6,6M42.2,32l3.6,6', .8)}${tok(22, 30, '750', 'hl', 1.2)}
  ${dimV(136, 40, 71, { ext1: [128, 141], ext2: [126, 141], text: '740', d: 1.4 })}`);
P.Cost = svg(`${p('wall', 'M6,94H96')}
  ${p('wall surf', 'M12,56H84V60H12Z')}${p('wall', 'M16,60V94M80,60V94')}${r('thin surf', 56, 60, 24, 20)}${p('thin', 'M56,70h24M66,65h4M66,75h4')}
  ${p('thin', 'M84,57C88,44 92,42 97,41')}
  ${tagShape('wall surf a-pop o-l', 90, 28, 64, 26, .3)}${ci('thin', 98, 41, 1.6)}
  ${r('fill-hl a-growx o-l', 103, 33, 47, 16, .6, 1.5)}${tok(126.5, 44.4, '1450 CAD', 'hl bare sm', 1.0, 'a-fade')}`);
/* -- envelope / yes-no -- */
P.OB_Fenestration_GlazingBirdFriendly = svg(`${p('wall', 'M62,102H154')}
  ${r('wall surf', 70, 10, 76, 92)}${p('wall', 'M108,10V102')}
  ${p('hl dots a-fade', [18, 28, 38, 48, 58, 68, 78, 88, 98].slice(0, 9).map(y => [76, 85, 94, 103, 113, 122, 131, 140].map(x => `M${x},${y - 1}h.01`).join('')).join(''), .2, ' stroke-width="2.3"')}
  ${p('hl thin dash a-draw', 'M6,74C40,74 62,62 60,46C58,32 46,27 36,27', .6)}
  ${at(24, 25, g('a-pop', G.bird('wall'), 1.2), 1.1)}
  ${check(30, 94, 1.6)}`);
P.Function = svg(`
  ${ring('hl fill-hl a-fade', 14, 22, 112, 98, 7, .2)}
  ${p('cut', 'M58,29H62V91H58Z')}${p('cut', 'M62,56H105V60H62Z')}
  ${ci('thin', 136, 22, 6)}${p('thin', 'M136,10v3M136,31v3M124,22h3M145,22h3M127.5,13.5l2,2M142.5,28.5l2,2M144.5,13.5l-2,2M129.5,28.5l-2,2')}
  ${p('thin', 'M122,48l-4,8M130,52l-4,8M124,66l-4,8')}
  ${check(138, 86, 1.0)}`);
P.OB_Element_Prefabricated = svg(`${p('wall', 'M6,90H154')}
  ${at(8, 90, G.factory('wall surf'))}
  ${p('thin dash', 'M44,80H58')}
  ${at(60, 76.2, G.truck('wall surf'), 1)}${r('hl fill-hl a-slide', 58, 62, 22, 14, .3)}${p('hl thin a-slide', 'M65,62v14M72,62v14', .3)}
  ${arrow(90, 80, 104, 80, 'thin', null, '')}
  ${p('wall', 'M112,90V40H148V90M112,65H148')}${r('hl fill-hl a-pop', 113, 66, 34, 23, .9)}${p('hl thin a-fade', 'M124,66v23M136,66v23', .9)}
  ${p('thin dash', 'M113,41h34v23h-34z')}
  ${check(30, 30, 1.4)}`);
/* -- weights -- */
P.OB_Element_MassGross = svg(`
  ${p('thin', 'M80,4V12M74,18a6,6 0 1 0 6,-6M80,24L48,44M80,24L112,44')}
  ${r('wall surf', 44, 44, 72, 36, null, 2)}${ci('wall', 96, 62, 11)}${ci('thin', 96, 62, 3)}${p('thin', 'M52,52h22M52,58h22M52,64h22M52,70h22')}
  ${p('hl a-fade', 'M64,84V104M59.5,99l4.5,5l4.5,-5', .3)}
  ${tok(76, 100, '1850 kg', 'hl start', .8)}`);
P.OB_Rebar_Mass = svg(`${bars('hl a-draw', .1)}
  ${at(128, 48, g('a-pop o-b', G.weight('hl fill-hl'), .9), 1.3)}
  ${tok(130, 78, '1840 kg', 'hl sm', 1.3)}`);
P.Quantity = svg(`${bars('wall')}
  ${BY.map((y, i) => ci('fill-acc a-pop', 114, y, 2, .2 + i * .1)).join('')}
  ${p('ext a-fade', 'M97,36H126M97,90H126', .2)}
  ${dimV(122, 36, 90, { text: '48', d: .9 })}`);
P['Total Bar Length'] = svg(`${bars('hl a-draw', .1)}
  ${p('hl thin a-fade', 'M112,36V90M108,36h4M108,90h4', .9)}
  ${tok(134, 66.4, '612 m', 'hl', 1.3)}${tok(134, 52, 'Σ', 'hl', 1.2)}`);
/* -- site / civil -- */
P.OB_Site_CoordinateReferenceSystem = svg(`
  ${ci('wall surf', 36, 50, 28)}${p('thin', 'M36,22V78M8,50H64M12,36Q36,44 60,36M12,64Q36,56 60,64M36,22C20,34 20,66 36,78M36,22C52,34 52,66 36,78')}
  ${p('hl fill-hl a-pop', 'M36.5,40.5Q43,40 47.5,38.5Q49,44 49,50H36.5Z', .2)}
  ${p('ext a-draw', 'M47.5,38.5L92,20', .5)}${p('ext a-draw', 'M49,50L92,74', .5)}
  ${g('a-pop o-l', r('hl fill-hl', 92, 20, 54, 54) + p('hl thin', 'M110,20V74M128,20V74M92,38H146M92,56H146'), .8)}
  ${p('hl a-fade', 'M92,74V8M88.5,12l3.5,-4l3.5,4M92,74H158M154,70.5l4,3.5l-4,3.5', 1.2)}
  ${tok(119, 96, 'MTM 8', 'hl', 1.5)}`);
P.OB_Earthworks_VolumeCutFill = svg(`
  ${p('fill-hl a-fade', 'M6,40C36,28 58,36 80,60H6Z', .2)}${p('hl a-fade', 'M6,40C36,28 58,36 80,60', .2)}
  ${p('fill-hl weak a-fade', 'M80,60C100,82 128,86 154,78V60Z', .9)}${g('a-fade', hatch(84, 60, 70, 24, 5).replace('class="hatch"', 'class="hl thin"'), .9)}
  ${p('surf', 'M80,60.6C100,82.6 128,86.6 154,78.6V90H80Z')}
  ${p('thin dash', 'M6,40C36,28 58,36 80,60C100,82 128,86 154,78')}
  ${p('wall', 'M6,60H154')}
  ${p('hl a-rise', 'M36,56V30M32,34l4,-4.5l4,4.5', .4)}${tok(38, 20, '3200 m³', 'hl', .6)}
  ${p('hl a-fade', 'M120,34V56M116,52l4,4.5l4,-4.5', 1.1)}${tok(118, 104, '2750 m³', 'hl', 1.3)}`);
P.OB_Site_SurveySourceDate = svg(`
  ${p('wall', 'M6,82C30,78 50,86 80,82S130,76 154,80')}${p('thin', 'M6,90C30,86 50,94 80,90S130,84 154,88')}
  ${p('wall', 'M30,56L18,82M30,56L42,81M30,56V80')}${r('wall surf', 23, 44, 14, 12, null, 2)}${p('wall', 'M37,48h6v4h-6')}
  ${p('wall', 'M124,80V34')}${p('hl fill-hl a-pop', 'M124,24l5,6l-5,6l-5,-6z', .9)}
  ${p('hl thin dash a-draw', 'M44,50L118,31', .3)}
  ${at(64, 22, g('a-pop', G.person('hl fill-hl'), 1.1), 1)}
  ${tok(80, 104, '2026-04-12', 'hl', 1.4)}`);
P.OB_Site_GeotechnicalReport = svg(`
  ${doc('wall surf', 10, 6, 22, 28, 6)}${lines('thin', 14, [16, 21, 26], [12, 14, 9])}
  ${tok(40, 24, 'GEO-2026-014', 'hl start', 1.2)}
  ${hatch(6, 46, 148, 5, 6)}${p('wall', 'M6,46H154')}
  ${p('thin', 'M6,66C40,62 70,70 100,66S140,62 154,66M6,86C40,90 70,82 100,86S140,90 154,86')}
  ${p('thin dots', 'M20,76h.01M60,78h.01M88,74h.01M120,78h.01M146,74h.01M30,98h.01M70,96h.01M112,98h.01M140,96h.01')}
  ${[44, 104, 134].map((x, i) => r('hl fill-hl a-growy o-t', x - 3, 46, 6, [56, 44, 50][i], .2 + i * .25) + g('a-pop', ci('hl surf', x, 46, 4.5) + p('fill-acc', `M${x},41.5A4.5,4.5 0 0 1 ${x},50.5Z`), .2 + i * .25)).join('')}`);
P.OB_PavementLayer_Thickness = svg(`${pav([0, 1])}
  ${dimV(27, 40, 52, { ext1: [34, 22], ext2: [34, 22], d: .7 })}${tok(13, 49.4, '50', 'hl', 1.3)}`);
P.OB_Pavement_Thickness = svg(`${pav([0, 3])}
  ${dimV(27, 40, 96, { ext1: [34, 22], ext2: [34, 22], d: .7 })}${tok(13, 71.4, '450', 'hl', 1.3)}`);
P.OB_PavementLayer_Volume = svg(`${pav([0, 1])}
  ${tok(92, 16, '420 m³', 'hl', 1.2)}${p('ext a-fade', 'M92,20V30', 1.1)}`);
P.OB_PavementLayer_MassTotal = svg(`${pav([0, 1])}
  ${at(17, 60, g('a-pop o-b', G.weight('hl fill-hl'), .9), 1.2)}
  ${tok(17, 88, '985 000 kg', 'hl sm', 1.3)}`);
P.OB_Bridge_InspectionElementReference = svg(`${bridge()}
  ${g('a-fade', r('hl fill-hl', 97, 47, 14, 5) + r('hl fill-hl', 100, 52, 8, 40), .3)}
  ${p('ext a-draw', 'M108,66L122,60', .7)}
  ${r('hl fill-hl a-pop o-l', 120, 52, 34, 16, .9, 3)}${p('hl a-fade', 'M126,60h6M136,60h12', 1.2)}`);
P.OB_Bridge_StructureNumber = svg(`${bridge('hl fill-hl a-fade')}
  ${p('wall', 'M24,29V16')}${r('hl fill-hl a-pop o-b', 10, 2, 46, 16, .6, 2)}${tok(19, 13.4, '#', 'hl bare', .9, 'a-fade')}${p('hl a-fade', 'M27,10h8M39,10h11', .9)}`);
/* -- thicknesses / lengths / heights -- */
P['Default Thickness'] = svg(`
  ${cut(22, 62, 14, 42)}${cut(8, 44, 114, 18)}
  ${p('surf', 'M118,42h8v22h-8z')}${p('wall', 'M122,40l-3,7l6,4l-6,5l6,4l-3,6')}
  ${dimV(138, 44, 62, { ext1: [127, 143], ext2: [127, 143], d: .2 })}${tok(138, 34, '200', 'hl', .9)}`);
P.Width = svg(`${cut(8, 92, 144, 10)}
  ${cut(64, 24, 28, 68)}${p('wall', 'M67,24V92M89,24V92')}
  ${p('surf', 'M60,20h36v6h-36z')}${p('wall', 'M61,26l8,-3l5,5l7,-6l6,5l8,-3')}
  ${dimH(64, 92, 14, { ext1: [34, 9], ext2: [34, 9], text: '200', ty: 9, d: .2 })}`);
P['Foundation Thickness'] = svg(`${footing(26)}
  ${dimV(122, 70, 92, { ext1: [108, 127], ext2: [108, 127], text: '600', d: .2 })}`);
P['Elevation at Bottom'] = svg(`${footing(14)}
  ${p('hl a-draw', 'M14,92.8H94', .2)}
  ${p('ext a-draw', 'M94,92.8H156', .6)}${lvl(106, 92.4, .9)}
  ${tok(116, 88, '98.450', 'hl start', 1.2)}`);
P['Elevation at Top'] = svg(`${hatch(6, 22, 24, 5, 6)}${hatch(100, 22, 54, 5, 6)}${p('thin', 'M6,22H30M100,22H154')}
  ${cut(30, 16, 70, 30)}
  ${[40, 78].map(x => r('cut', x, 40, 12, 60) + hatch(x, 46, 12, 54, 4) + p('wall', `M${x - 2},100l5,-3l6,5l5,-3`)).join('')}
  ${p('hl a-draw', 'M40,40H52M78,40H90', .2)}
  ${p('ext a-draw', 'M90,40H156', .5)}${lvl(112, 39.6, .9)}
  ${tok(120, 60, '97.900', 'hl start', 1.2)}`);
P['Unconnected Height'] = svg(`
  ${r('sunk', 6, 26, 62, 58)}${hatch(6, 26, 62, 5, 6)}${p('wall', 'M6,26H68')}
  ${hatch(80, 76, 74, 5, 6)}${p('wall', 'M80,76H154')}
  ${cut(68, 18, 12, 66)}${cut(44, 84, 68, 10)}
  ${dimV(106, 26, 76, { ext1: [82, 111], text: '3500', d: .3 })}`);
P['Cut Length / Length'] = svg(`${cut(10, 14, 12, 88)}${cut(138, 14, 12, 88)}
  ${r('wall surf', 27, 40, 106, 20)}${p('thin', 'M27,43.5H133M27,56.5H133')}
  ${p('thin', 'M22,44h5M22,56h5M133,44h5M133,56h5')}
  ${dimH(27, 133, 78, { ext1: [62, 83], ext2: [62, 83], text: '4200', ty: 92, d: .2 })}`);
P.Length = svg(`
  ${p('wall', 'M8,88H128V12M8,68H108V12')}${p('thin', 'M8,68V88M108,12H128M60,68V88M108,44H128')}
  ${p('hl cl a-draw slow', 'M8,78H118V12', .2)}
  ${p('hl a-fade', 'M8,73.5v9M113.5,12h9', .2)}
  ${tok(58, 56, '12.4 m', 'hl', 1.2)}`);
P['Sill Height'] = svg(`${cut(8, 96, 82, 8)}${p('thin', 'M90,100H154')}${hatch(90, 100, 64, 5, 6)}
  ${cut(70, 62, 22, 34)}${cut(70, 6, 22, 14)}
  ${r('wall surf', 76, 20, 10, 5)}${r('wall surf', 76, 57, 10, 5)}${p('thin', 'M79.5,25V57M82.5,25V57')}${p('wall', 'M92,62H98V64.5H92')}
  ${p('hl a-draw', 'M64,62H92', .2)}
  ${dimV(40, 62, 95.4, { ext1: [62, 35], text: '900', d: .4 })}`);
P['Elevation from Level'] = svg(`${ground(96)}
  ${r('thin', 14, 22, 36, 74)}${ci('thin', 44, 62, 1.4)}
  ${r('wall surf', 72, 34, 18, 20, null, 2)}${p('wall', 'M77,40h8M81,40v8')}
  ${p('hl thin a-fade', 'M76,44H86M81,39V49', .2)}${ci('fill-acc a-pop', 81, 44, 1.8, .2)}
  ${dimV(112, 44, 95.4, { ext1: [92, 117], text: '1200', d: .4 })}`);
P['Elevation from Level / Offset'] = svg(`${cut(16, 6, 10, 90, 5)}${cut(8, 96, 144, 8)}
  ${r('wall surf', 26, 30, 16, 30, null, 2)}
  ${p('wall surf', 'M34,62H90C90,76 78,80 74,86V96H52V84C44,80 38,74 34,62Z')}${p('thin', 'M40,59H88')}
  ${p('hl a-draw', 'M34,62H90', .2)}
  ${dimV(114, 62, 95.4, { ext1: [92, 119], text: '430', d: .4 })}`);
const lav = () => cut(8, 10, 144, 10) + r('wall surf', 44, 20, 72, 50, null, 9) + p('thin', 'M54,34C54,26 106,26 106,34V48C106,66 54,66 54,48Z') + ci('thin', 80, 46, 2) + p('wall', 'M80,22V32') + ci('thin', 70, 25, 1.6) + ci('thin', 90, 25, 1.6);
P.OB_PlumbingFixture_LengthNominal = svg(`${lav()}
  ${dimH(44, 116, 86, { ext1: [72, 91], ext2: [72, 91], text: '560', ty: 100, d: .2 })}`);
P.OB_PlumbingFixture_WidthNominal = svg(`${lav()}
  ${dimV(128, 20, 70, { ext1: [118, 133], ext2: [118, 133], text: '460', d: .2 })}`);
/* -- systems -- */
P['System Name'] = svg(`
  ${r('wall surf', 8, 62, 38, 30, null, 2)}${ci('wall', 27, 77, 9)}${ci('thin', 27, 77, 2.5)}
  ${p('hl a-draw slow', 'M46,77H132V44M72,77V44M102,77V44', .2)}
  ${[72, 102, 132].map((x, i) => g('a-pop', r('hl fill-hl', x - 8, 28, 16, 16) + p('hl thin', `M${x - 8},28l16,16M${x + 8},28l-16,16`), .8 + i * .2)).join('')}
  ${tok(34, 54, 'AHU-3', 'hl', 1.5)}`);
/* -- views -- */
P.OB_View_DrawingSet = svg(`
  ${p('thin', 'M16,8V84H24M16,20H24M16,52H24')}
  ${at(24, 12, G.folder('thin surf'))}${p('thin', 'M50,20h30')}
  ${at(24, 76, G.folder('thin surf'))}${p('thin', 'M50,84h38')}
  ${at(24, 44, g('a-pop', G.folder('hl fill-hl'), .2))}
  ${p('ext a-draw', 'M46,52H58', .5)}
  ${[60, 92, 124].map((x, i) => g('a-pop', doc('wall surf', x, 34, 26, 36, 6) + p('thin', [`M${x + 5},48h16v14h-16zM${x + 13},48v14`, `M${x + 5},46h16M${x + 5},56h16M${x + 5},64h16M${x + 8},46v18M${x + 18},46v18`, `M${x + 5},64h16M${x + 7},64v-14h12v14`][i]), .7 + i * .2)).join('')}`);
P.OB_View_Type = svg(`
  ${r('hl fill-hl a-pop', 8, 16, 44, 44, .2, 2)}${ring('hl thin', 15, 23, 45, 53, 3)}${p('hl thin', 'M30,26V38H18M40,50A8,8 0 0 0 32,42')}
  ${r('thin', 58, 16, 44, 44, null, 2)}${p('thin', 'M64,26H96M64,29H96M64,48H96M64,51H96M68,29V48M92,29V48')}
  ${r('thin', 108, 16, 44, 44, null, 2)}${p('thin', 'M114,52H146M118,52V26H142V52M123,31h5v5h-5zM132,31h5v5h-5zM123,41h5v5h-5zM132,41h5v11')}
  ${tok(30, 76, '010', 'hl', .7)}${p('thin', 'M72,73h16M122,73h16')}`);

/* ---------- output + checks ---------- */
const dir = __dirname;
const missing = params.filter(q => !P[q.name]).map(q => q.name);
const extra = Object.keys(P).filter(k => !params.some(q => q.name === k));
if (missing.length || extra.length) { console.error('MISSING', missing, 'EXTRA', extra); process.exit(1); }
const out = {}; for (const q of params) out[q.name] = P[q.name].trim();
fs.writeFileSync(path.join(dir, 'out-4.json'), JSON.stringify(out, null, 1));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = params.map((q, i) => `
  <article class="card" data-i="${i}">
    <div class="pair"><div class="pane"><span class="pi">${out[q.name]}</span></div><div class="pane" data-theme="dark"><span class="pi">${out[q.name]}</span></div></div>
    <footer><code>${i} · ${esc(q.name)}</code><span class="lbl">${esc(q.label)}</span><span class="ex">${esc(q.example)}${q.unit ? ' ' + esc(q.unit) : ''}</span></footer>
  </article>`).join('');
fs.writeFileSync(path.join(dir, 'preview-4.html'), `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenBEP · parameter illustrations · share 4</title>
<style>
:root{--ink:#14201D;--muted:#5A6662;--line:#D5DBD5;--surface:#FFF;--sunk:#E9EDE8;--accent:#1C55C9;--accent-soft:#E3EBFB;--on-accent:#FFF;
  --f-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;--f-sans:system-ui,-apple-system,"Segoe UI",sans-serif}
[data-theme=dark]{--ink:#E4EBE8;--muted:#97A39F;--line:#2A3632;--surface:#151D1B;--sunk:#1B2522;--accent:#7AA2FF;--accent-soft:#1D2A47;--on-accent:#0B1020}
*{box-sizing:border-box}
body{margin:0;padding:20px;background:#F4F6F3;color:var(--ink);font:14px/1.4 var(--f-sans)}
h1{font-size:18px;margin:0 0 14px}
.grid{display:grid;grid-template-columns:repeat(3,372px);gap:12px}
.card{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}
.pair{display:grid;grid-template-columns:1fr 1fr}
.pane{background:var(--surface);color:var(--ink);padding:12px 8px;display:flex;justify-content:center}
footer{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:7px 10px;border-top:1px solid var(--line)}
code{font:600 11px var(--f-mono);grid-column:1/-1;overflow-wrap:anywhere}
.lbl{color:var(--muted);font-size:12px}.ex{font:11px var(--f-mono);color:var(--accent);max-width:170px;text-align:right}
</style>
<link rel="stylesheet" href="kit.css"><link rel="stylesheet" href="kit-4.css">
</head><body>
<h1>Parameter illustrations · share 4 (${params.length})</h1>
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
console.log('ok', Object.keys(out).length, 'of', params.length);
