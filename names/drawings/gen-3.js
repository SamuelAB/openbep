// OpenBEP parameter illustrations — share 3 (energy, HVAC equipment, electrical, rail OCS, airport, substation / line).
// node gen-3.js  ->  out-3.json + preview-3.html
const fs = require('fs'), path = require('path');
const K = require('./kit.js');
const { svg, cut, hatch, tok, dimH, dimV, arc, waves, arrow, flame, check, plate, D, n, xf } = K;
const params = require('./params-3.json');
const P = {};

/* ---------- small helpers ---------- */
const pa = (cls, d, dl) => `<path class="${cls}" d="${d}"${D(dl)}/>`;
const dr = (cls, d, dl) => `<path class="${cls} a-draw" pathLength="1" d="${d}"${D(dl)}/>`;
const re = (cls, x, y, w, h, dl, rx) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}${D(dl)}/>`;
const ci = (cls, x, y, r, dl) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"${D(dl)}/>`;
const T = (x, y, s, dl = 1.3, cls = 'hl') => tok(x, y, s, cls, dl);
const no = (x, y, d) => `<g transform="translate(${x},${y})"><g class="a-pop"${D(d)}><circle class="thin" r="8.5"/><path class="wall" d="M-3.5,-3.5l7,7M3.5,-3.5l-7,7"/></g></g>`;
const bolt = (x, y, s = 1, cls = 'hl fill-hl', d, anim = 'a-pop') => `<path class="${cls} ${anim}" d="${xf('M2,-8L-4,1L-.5,1L-2,8L4,-1L.5,-1Z', x, y, s)}"${D(d)}/>`;
const grd = (y, x1 = 6, x2 = 154) => hatch(x1, y, x2 - x1, 5, 6) + pa('wall', `M${x1},${y}H${x2}`);
const gnd = (x, y, cls = 'thin') => pa(cls, `M${x},${y}v4M${x - 5},${y + 4}h10M${x - 3},${y + 6.5}h6M${x - 1},${y + 9}h2`);
const sun = (x, y, r = 6, cls = 'fire thin') => ci(cls, x, y, r) + pa(cls, [0, 45, 90, 135, 180, 225, 270, 315].map(a => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return `M${n(x + c * (r + 2.5))},${n(y + s * (r + 2.5))}L${n(x + c * (r + 5.5))},${n(y + s * (r + 5.5))}`; }).join(''));
const snow = (x, y, r = 7, cls = 'hl thin', d) => `<path class="${cls} a-fade" d="${[0, 60, 120].map(a => { const c = Math.cos(a * Math.PI / 180) * r, s = Math.sin(a * Math.PI / 180) * r; return `M${n(x - c)},${n(y - s)}L${n(x + c)},${n(y + s)}`; }).join('')}"${D(d)}/>`;
const drop = (x, y, s = 1, cls = 'hl thin') => pa(cls, xf('M0,-4C2,-1 3,0 3,2A3,3 0 0 1 -3,2C-3,0 -2,-1 0,-4Z', x, y, s));
function wavy(x1, y1, x2, y2, cls, d, anim = 'a-fade') {
  const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1), ns = Math.max(2, Math.round((L - 6) / 6));
  const pt = (t, o) => `${n(x1 + Math.cos(a) * t - Math.sin(a) * o)},${n(y1 + Math.sin(a) * t + Math.cos(a) * o)}`;
  let s = `M${pt(0, 0)}`; const seg = (L - 6) / ns;
  for (let i = 0; i < ns; i++) s += `Q${pt(seg * (i + .5), (i % 2 ? -1 : 1) * 2.8)} ${pt(seg * (i + 1), 0)}`;
  s += `L${pt(L, 0)}M${pt(L - 4, -2.4)}L${pt(L, 0)}L${pt(L - 4, 2.4)}`;
  return `<path class="${cls} ${anim}" d="${s}"${D(d)}/>`;
}
const thermo = (x, y, d, cls = 'hl', fill = 'fill-acc') => `<path class="wall surf" d="M${x - 2.4},${y - 3.2}V${y - 18}a2.4,2.4 0 0 1 4.8,0V${y - 3.2}a4,4 0 1 1 -4.8,0Z"/>${ci(fill, x, y, 2.2)}<path class="${cls} a-growy o-b" d="M${x},${y}V${y - 13}"${D(d)}/>`;
const gauge = (x, y, r = 8, d, a = -40) => ci('wall surf', x, y, r) + pa('thin', arc(x, y, r - 2.5, 150, 390)) + `<path class="hl a-fade" d="M${x},${y}L${n(x + (r - 2.5) * Math.cos(a * Math.PI / 180))},${n(y + (r - 2.5) * Math.sin(a * Math.PI / 180))}"${D(d)}/>` + ci('solid', x, y, 1.2);
const fanSym = (cx, cy, r = 11, hl) => ci(hl ? 'hl fill-hl' : 'wall', cx, cy, r) + ci('thin', cx, cy, n(r * 3 / 11)) +
  `<path class="thin" d="${xf('M0,-3C2,-7 6,-8 9,-6M2.6,1.5C7.1,1.8 9.6,5 8.6,8.5M-2.6,1.5C-5.1,5.2 -9.6,6 -12.6,3.5M-2,-2.5C-4,-6.5 -2,-10.5 2,-11.5', cx, cy, r / 11.6)}"/>`;
// U-tube manometer between two tapping points (pressure difference)
const utube = (xa, ya, xb, yb, x, y, d = .3) => dr('hl thin', `M${xa},${ya}V${y - 8}H${x - 5}V${y}`, d) + dr('hl thin', `M${xb},${yb}V${y - 8}H${x + 5}V${y}`, d) +
  pa('wall', `M${x - 5},${y - 2}V${y + 12}a5,5 0 0 0 10,0V${y - 2}`) + dr('hl', `M${x - 5},${y + 9}V${y + 12}a5,5 0 0 0 10,0V${y + 2}`, d + .5) + pa('ext a-fade', `M${x + 8},${y + 2}h5M${x + 8},${y + 9}h5`, d + .9);
const cnt = (x1, x2, y, text, d = .8) => dr('hl', `M${x1},${y}v4H${x2}v-4`, d) + T((x1 + x2) / 2, y + 15, text, d + .5);
const insul = (x, y1, y2, w = 6, cls = 'wall') => { let d = ''; for (let y = y1 + 3; y < y2 - 1; y += 4) d += `M${x - w / 2 - 2.5},${y}H${x + w / 2 + 2.5}`; return re(cls + ' surf', x - w / 2, y1, w, y2 - y1) + pa(cls === 'wall' ? 'thin' : cls + ' thin', d); };
const coilL = (x, y, k = 4, r = 6, side = 1) => { let d = `M${x},${y}`; for (let i = 0; i < k; i++) d += `a${r},${r} 0 0 ${side} 0,${2 * r}`; return d; };
const dcg = (x, y) => pa('hl', `M${x},${y}h9`) + pa('hl thin dash', `M${x},${y + 3.5}h9`);
function twr(cx, yb, yt, w, arms = [], cls = 'wall') {
  const xw = y => 2 + (w - 2) * (y - yt) / (yb - yt); let d = ''; const N = 4;
  for (let i = 0; i < N; i++) { const y1 = yt + (yb - yt) * i / N, y2 = yt + (yb - yt) * (i + 1) / N; d += `M${n(cx - xw(y1))},${n(y1)}L${n(cx + xw(y2))},${n(y2)}M${n(cx + xw(y1))},${n(y1)}L${n(cx - xw(y2))},${n(y2)}`; }
  let s = pa('thin', d) + pa(cls, `M${cx - w},${yb}L${cx - 2},${yt}H${cx + 2}L${cx + w},${yb}`);
  for (const [y, l] of arms) s += pa(cls, `M${cx - l},${y}H${cx + l}M${cx - l},${y}L${n(cx - xw(y + 7))},${y + 7}M${cx + l},${y}L${n(cx + xw(y + 7))},${y + 7}`);
  return s;
}

/* =====================================================================
   ROOMS (section, exterior wall on the left)
   ===================================================================== */
const room = (o = {}) => `
  ${cut(40, 92, 114, 7, 6)}${cut(40, 8, 114, 7, 6)}${cut(40, 15, 8, 77)}
  ${pa('wall', 'M6,92H40')}${re('wall surf', 146, 15, 4, 77)}`;
const setpoint = (val, season) => svg(`
  ${room()}
  ${season === 'cool' ? sun(22, 36, 6) : snow(22, 36, 8, 'thin')}
  ${season === 'cool' ? wavy(10, 66, 38, 66, 'fire thin', .2) : wavy(72, 78, 10, 78, 'fire thin', .2)}
  ${pa('thin', 'M132,51H139')}${re('hl fill-hl a-pop', 139, 44, 7, 12, .5, 1.5)}
  ${season === 'cool' ? snow(84, 50, 6, 'hl thin', .9) : `<g class="a-fade"${D(.9)}>${sun(84, 50, 4, 'fire thin')}</g>`}
  ${T(112, 54, val + ' °C', 1.1)}`);
P.OB_Room_SetPointCooling = setpoint('24', 'cool');
P.OB_Room_SetPointHeating = setpoint('21', 'heat');
P.OB_Room_AirflowOutdoor = svg(`
  ${re('fill-hl a-growx o-l', 12, 21.6, 110, 8.8, .2)}
  ${room()}
  ${re('fill-hl a-growx o-l', 12, 21.6, 110, 8.8, .2)}
  ${pa('wall', 'M12,21H124V31H118M104,31H12M104,31l-4,5H122l-4,-5')}${pa('wall', 'M12,21v10')}
  ${pa('thin', 'M12,24l5,3M12,27.5l5,3')}
  ${arrow(0, 26, 96, 26, 'hl', .5)}
  ${arrow(106, 40, 96, 54, 'hl', 1.0, 'a-fade')}${arrow(116, 40, 126, 54, 'hl', 1.0, 'a-fade')}
  ${T(110, 72, '180 L/s', 1.4)}`);
P.OB_Room_IlluminanceRequired = svg(`
  ${cut(8, 92, 144, 7, 6)}${cut(8, 8, 144, 7, 6)}${pa('wall', 'M8,15V92M152,15V92')}
  <path class="fill-hl a-fade" d="M66,19L36,64H124L94,19Z"${D(.3)}/>
  ${re('wall surf', 64, 15, 32, 4)}
  ${pa('thin dash', 'M66,19L36,64M94,19L124,64')}
  ${pa('thin', 'M42,68V92M118,68V92')}
  ${re('fill-acc a-growx', 32, 64, 96, 3.2, .7)}
  ${T(80, 84, '500 lx', 1.2)}`);

/* =====================================================================
   WINDOWS / ENVELOPE
   ===================================================================== */
const win = (o = {}) => `
  ${cut(70, 4, 20, 24)}${cut(70, 84, 20, 24)}
  ${re(o.hl ? 'fill-acc' : 'solid', 74, 28, 12, 4)}${re(o.hl ? 'fill-acc' : 'solid', 74, 80, 12, 4)}
  ${pa(o.hl ? 'hl' : 'wall', 'M78,32V80M82,32V80')}${pa('thin', 'M70,84l-6,2.5')}`;
P.OB_Fenestration_AirLeakageRate = svg(`
  ${win()}
  ${arrow(12, 46, 46, 46, 'thin', .1)}${arrow(12, 66, 46, 66, 'thin', .2)}
  ${wavy(58, 30, 112, 30, 'hl', .6)}${wavy(58, 82, 112, 82, 'hl', .8)}
  ${T(124, 60, '0.3 L/s·m²', 1.3)}`);
P.OB_Fenestration_PerformanceClass = svg(`
  ${win({ hl: 1 })}
  ${arrow(8, 40, 60, 40, 'thin', .1)}${arrow(8, 56, 60, 56, 'thin', .25)}${arrow(8, 72, 60, 72, 'thin', .4)}
  ${pa('thin dash', 'M40,8l10,14M52,8l10,14M28,8l10,14')}${drop(64, 31, 1.1, 'thin')}${drop(62, 49, 1.1, 'thin')}${drop(64, 65, 1.1, 'thin')}
  ${re('hl thin dash a-fade', 71, 25, 18, 62, .8, 2)}
  ${T(126, 60, 'CW-PG50', 1.2)}`);
P['Solar Heat Gain Coefficient - analytical properties'] = svg(`
  ${win()}
  ${sun(20, 20, 6)}
  ${wavy(14, 44, 72, 44, 'fire thin', .2)}${wavy(14, 56, 72, 56, 'fire thin', .3)}${wavy(14, 68, 72, 68, 'fire thin', .4)}
  ${wavy(88, 56, 132, 56, 'fire', .9)}
  ${T(124, 80, 'SHGC 0.30', 1.4)}`);
P['Visual Light Transmittance - analytical properties'] = svg(`
  ${win()}
  ${sun(20, 20, 6, 'thin')}
  ${[40, 50, 62, 72].map((y, i) => arrow(16, y, 72, y, 'thin', .2 + i * .08)).join('')}
  ${arrow(88, 50, 136, 50, 'hl', .9)}${arrow(88, 62, 136, 62, 'hl', 1.0)}
  ${T(122, 84, '0.55', 1.4)}`);
P.OB_Fenestration_GlazingMakeUp = svg(`
  ${sun(16, 18, 5, 'thin')}
  ${re('fill-hl a-fade', 66, 12, 30, 58, .5)}
  ${re('sunk', 52, 12, 14, 66)}${re('sunk', 96, 12, 14, 66)}${pa('wall', 'M52,12V78H66V12M96,12V78H110V12')}
  ${re('thin', 66, 70, 30, 8)}${hatch(66, 70, 30, 8, 4)}
  ${pa('thin', 'M46,12h28l3,-4l4,8l3,-4h32')}
  ${dr('hl dash', 'M68,14V70', .8)}
  ${T(81, 46, 'Ar', 1.1, 'hl bare')}
  ${dimH(52, 66, 90, { text: '6', ty: 104, d: .9 })}${dimH(66, 96, 90, { text: '13', ty: 104, d: 1.1 })}${dimH(96, 110, 90, { text: '6', ty: 104, d: 1.3 })}`);
P.OB_Window_OperationPartitioning = svg(`
  ${re('fill-hl a-growx o-l', 40, 20, 38, 72, .3)}${re('fill-hl a-growx o-l', 82, 20, 38, 72, .6)}
  ${re('wall heavy', 36, 16, 88, 80)}
  ${re('hl a-fade', 40, 20, 38, 72, .3)}${re('hl a-fade', 82, 20, 38, 72, .6)}
  ${pa('thin dash', 'M40,20L78,56L40,92M120,20L82,56L120,92')}
  ${T(59, 106.5, '1', 1.0, 'hl bare')}${T(101, 106.5, '2', 1.2, 'hl bare')}`);
P['Thermal Transmittance (U) - analytical properties'] = svg(`
  ${cut(68, 6, 24, 100)}
  ${snow(26, 26, 7, 'thin')}
  ${thermo(128, 38, .2, 'fire', 'fill-firec')}${thermo(40, 38, .2)}
  ${wavy(136, 62, 96, 62, 'fire', .4)}${wavy(96, 62, 64, 62, 'fire thin', .7)}${wavy(64, 62, 24, 62, 'fire thin', 1.0)}
  ${T(122, 88, 'U 1.9', 1.4)}`);
P['Thermal Resistance (R) - analytical properties'] = svg(`
  ${re('fill-hl a-growy o-b', 10, 44, 140, 24, .3)}
  ${cut(10, 68, 140, 9, 6)}
  ${pa('hl thin', 'M10,56' + Array.from({ length: 14 }, (_, i) => `q2.5,${i % 2 ? 14 : -14} 5,0t5,0`).join(''))}
  ${re('hl a-fade', 10, 44, 140, 24, .3)}
  ${pa('wall heavy', 'M10,42H150')}
  ${wavy(50, 106, 50, 80, 'fire', .6)}${wavy(80, 106, 80, 80, 'fire', .7)}${wavy(110, 106, 110, 80, 'fire', .8)}
  ${wavy(80, 38, 80, 24, 'fire thin', 1.1)}
  ${T(118, 30, 'RSI 5.3', 1.4)}`);
P.OB_Roof_SolarReflectanceIndex = svg(`
  ${cut(10, 78, 140, 10, 6)}${cut(10, 62, 7, 16)}${cut(143, 62, 7, 16)}
  ${sun(26, 20, 7)}
  ${arrow(38, 28, 64, 74, 'thin', .2, 'a-fade')}${arrow(50, 22, 86, 74, 'thin', .3, 'a-fade')}
  ${dr('hl', 'M17,76.5H143', .5)}
  ${arrow(68, 72, 96, 26, 'hl', .9, 'a-fade')}${arrow(90, 72, 118, 26, 'hl', 1.0, 'a-fade')}
  ${T(124, 104, 'SRI 82', 1.4)}`);
P.OB_Door_SecurityRating = svg(`
  ${pa('wall', 'M14,98H146')}${pa('wall', 'M48,98V10H112V98')}
  ${re('wall surf', 52, 14, 56, 84)}
  ${ci('thin', 60, 24, 1.5)}${ci('thin', 60, 88, 1.5)}
  ${re('thin', 97, 50, 6, 16, null, 1)}${pa('wall', 'M100,54h-9')}${ci('thin', 100, 61, 1.3)}
  <g class="a-pop"${D(.4)}><path class="hl fill-hl" d="M76,32l14,4.5v11c0,10 -7,16 -14,19.5c-7,-3.5 -14,-9.5 -14,-19.5v-11z"/></g>
  ${T(76, 53.5, '2', .9, 'hl bare')}`);

/* =====================================================================
   AIR HANDLING UNIT (same backdrop as the approved sample)
   ===================================================================== */
function ahu(o = {}) {
  const c = o.coil || 'thin';
  return `${o.pre || ''}
  <rect class="wall surf" x="54" y="42" width="84" height="42"/>
  <path class="wall" d="M12,54H54M12,74H54M60,42V24M74,42V24M138,54H154M138,74H154"/>
  <path class="wall" d="M12,59l6,-3.5M12,64.5l6,-3.5M12,70l6,-3.5M12,74l4,-2.3"/>
  ${o.filter ? re('fill-hl a-fade', 79, 44, 10, 38, .3) : ''}
  <path class="${o.filter ? 'hl' : 'thin'}" d="M82,44l4,4.75l-4,4.75l4,4.75l-4,4.75l4,4.75l-4,4.75l4,4.75l-4,4.75"/>
  ${o.coil ? re((c === 'fire' ? 'fill-fire' : 'fill-hl') + ' a-fade', 93, 46, 6, 34, .3) : ''}
  <rect class="${c}" x="93" y="46" width="6" height="34"/><path class="${c === 'thin' ? 'thin' : c + ' thin'}" d="M93,52l6,-4M93,60l6,-4M93,68l6,-4M93,76l6,-4"/>
  ${fanSym(118, o.fy || 64, o.fr || 11, o.fan)}
  ${arrow(67, 27, 67, 49, 'thin', null, '')}${o.noout ? '' : arrow(141, 64, 152, 64, 'thin', null, '')}${o.noin ? '' : arrow(22, 64, 46, 64, 'thin', null, '')}
  ${o.post || ''}`;
}
P.OB_AirHandler_AirflowOutdoorMin = svg(ahu({
  noin: 1, pre: re('fill-hl a-growx o-l', 13, 54.6, 41, 18.8, .2),
  post: arrow(2, 64, 46, 64, 'hl', .5) + T(32, 92, '2400 L/s', 1.2)
}));
P.OB_AirHandler_AirflowSupplyDesign = svg(ahu({
  noout: 1, pre: re('fill-hl a-growx o-l', 138, 54.6, 18, 18.8, .5),
  post: arrow(126, 64, 158, 64, 'hl', .5) + T(124, 98, '9500 L/s', 1.2)
}));
P.OB_AirHandler_CapacityCoolingTotal = svg(ahu({
  coil: 'hl',
  post: dr('hl thin', 'M94.5,84V96H84', .5) + dr('hl thin', 'M97.5,84V100H84', .6) + snow(104, 30, 7, 'hl thin', .8) + T(124, 101, '180 kW', 1.2)
}));
P.OB_AirHandler_CapacityHeating = svg(ahu({
  coil: 'fire',
  post: dr('fire thin', 'M94.5,84V96H84', .5) + dr('fire thin', 'M97.5,84V100H84', .6) + wavy(96, 36, 96, 14, 'fire thin', .8) + wavy(104, 36, 104, 14, 'fire thin', .9) + T(124, 101, '220 kW', 1.2)
}));
P.OB_AirHandler_PressureStaticExternal = svg(ahu({
  post: utube(32, 74, 146, 74, 88, 94, .3) + T(126, 104, '500 Pa', 1.4)
}));
P.OB_AirHandler_FanArrangement = svg(ahu({
  fan: 1, post: arrow(86, 64, 105, 64, 'hl', .7) + arrow(141, 64, 153, 64, 'hl', 1.0)
}));
P.OB_Fan_PowerMotor = svg(ahu({
  fy: 57, fr: 9,
  post: pa('thin', 'M114,58L112,76M122,58L124,76') + re('hl fill-hl a-pop', 109, 72, 18, 9, .5, 2) + ci('thin', 118, 76.5, 2) +
    dr('hl thin', 'M118,81V96H106', .8) + bolt(99, 96, .9, 'hl fill-hl', 1.0) + T(134, 99, '15 kW', 1.3)
}));
P.OB_AirHandler_FilterRating = svg(ahu({ filter: 1, post: T(84, 99, 'MERV 13', 1.1) }));
P.OB_AirHandler_Construction = svg(`
  ${pa('wall', 'M10,102H150')}${hatch(10, 102, 140, 5, 6)}
  ${re('fill-hl a-fade', 38, 50, 88, 36, .3)}
  ${re('thin', 38, 86, 88, 4)}
  <path class="thin" d="M62,52l4,4l-4,4l4,4l-4,4l4,4l-4,4l4,4l-4,4"/><rect class="thin" x="74" y="54" width="6" height="28"/>${fanSym(102, 68, 10)}
  ${re('hl a-fade', 38, 50, 88, 36, .3)}
  ${dr('hl thin', 'M46,50L82,24L118,50', .7)}${pa('wall', 'M82,4V18')}
  <path class="wall a-fade" d="M82,18a3.5,3.5 0 1 1 -3.5,3.5"${D(.7)}/>
  ${pa('thin dash', 'M30,98H134')}${arrow(26, 92, 26, 78, 'thin', 1.0, 'a-rise')}${arrow(138, 92, 138, 78, 'thin', 1.0, 'a-rise')}`);
P.OB_AirHandler_HeatRecoveryEffectiveness = svg(`
  ${re('wall surf', 36, 22, 88, 64)}${pa('thin', 'M36,54H74M90,54H124')}
  ${pa('wall', 'M10,30H36M10,46H36M10,62H36M10,78H36M124,30H150M124,46H150M124,62H150M124,78H150')}
  ${re('fill-hl a-growy', 74, 26, 16, 56, .3)}${re('hl a-fade', 74, 26, 16, 56, .3)}${hatch(74, 26, 16, 56, 4)}
  ${arrow(148, 38, 94, 38, 'fire', .5, 'a-fade')}${arrow(70, 38, 14, 38, 'thin', .7, 'a-fade')}
  ${arrow(12, 70, 70, 70, 'thin', .5)}${arrow(94, 70, 148, 70, 'fire', 1.0)}
  ${wavy(82, 44, 82, 66, 'fire thin', .9)}
  ${T(80, 102, '70 %', 1.4)}`);
P['Voltage / Number of Poles (connector)'] = svg(ahu({
  post: re('wall surf', 60, 88, 12, 14, null, 1) + pa('wall', 'M66,84V88') + ci('thin', 66, 95, 2.5) +
    dr('hl thin', 'M8,91H60', .4) + dr('hl thin', 'M8,95H60', .5) + dr('hl thin', 'M8,99H60', .6) + bolt(30, 82, .7, 'hl fill-hl', .9) + T(114, 100, '600 V 3~', 1.2)
}));
P['Apparent Load (connector)'] = svg(`
  ${grd(96)}
  ${re('wall surf', 62, 26, 60, 66)}${pa('wall', 'M66,92v4M118,92v4')}
  ${re('thin', 68, 32, 48, 16, null, 1)}${pa('thin', 'M68,56H116M68,62H116M68,68H116')}${ci('thin', 108, 80, 3)}
  ${re('hl fill-hl a-pop', 56, 72, 8, 12, .6, 1)}
  ${dr('hl', 'M6,78H56', .2)}${bolt(30, 64, 1, 'hl fill-hl', .8)}
  ${T(30, 50, '3.2 kW', 1.2)}`);

/* =====================================================================
   CHILLER (condenser shell on top, evaporator below, refrigerant loop)
   ===================================================================== */
function chiller(o = {}) {
  const lp = o.loop ? 'hl' : 'wall';
  return `
  ${o.cw === 0 ? '' : pa('wall', 'M52,26V10M100,26V10')}${o.chw === 0 ? '' : pa('wall', 'M52,82V96M100,82V96')}
  ${re((o.cond ? 'fire fill-fire' : 'wall surf'), 36, 26, 80, 16, null, 8)}${pa('thin', 'M46,31.5H106M46,36.5H106')}
  ${re((o.evap ? 'hl fill-hl' : 'wall surf'), 36, 64, 80, 18, null, 9)}${pa('thin', 'M46,70H106M46,76H106')}
  ${o.loop ? dr('hl', 'M116,73H132V61M132,45V34H116M36,34H22V49M22,57V73H36', .3) : pa('wall', 'M116,73H132V61M132,45V34H116M36,34H22V49M22,57V73H36')}
  ${pa(lp + (o.loop ? '' : ' surf'), 'M18,49h8l-8,8h8z')}
  ${ci((o.comp ? 'hl fill-hl' : lp + ' surf'), 132, 53, 8)}${pa('thin', 'M128,49.5l8,3.5l-8,3.5z')}
  ${o.post || ''}`;
}
P.OB_Chiller_CapacityCooling = svg(chiller({ evap: 1, post: arrow(52, 97, 52, 85, 'hl', .5, 'a-fade') + arrow(100, 84, 100, 97, 'hl', .7, 'a-fade') + snow(76, 53, 6, 'hl thin', .9) + T(76, 100, '1050 kW', 1.2) }));
P.OB_Chiller_HeatRejectionRate = svg(chiller({ cond: 1, post: arrow(52, 9, 52, 22, 'fire', .5, 'a-fade') + arrow(100, 24, 100, 9, 'fire', .7, 'a-fade') + T(134, 18, '1230 kW', 1.2) }));
P.OB_Chiller_PowerInput = svg(chiller({ comp: 1, post: dr('hl', 'M156,53H141', .4) + bolt(148, 40, 1, 'hl fill-hl', .7) + T(132, 96, '172 kW', 1.2) }));
P.OB_Chiller_EfficiencyFullLoad = svg(chiller({ evap: 1, comp: 1, post: arrow(100, 84, 100, 97, 'hl', .5, 'a-fade') + arrow(52, 97, 52, 85, 'hl', .5, 'a-fade') + bolt(150, 53, .9, 'hl fill-hl', .8) + T(76, 100, 'COP 6.1', 1.2) }));
P.OB_Chiller_EfficiencyPartLoad = svg(chiller({
  chw: 0, comp: 1,
  post: pa('thin', 'M40,106H90') + [[44, 4], [56, 8], [68, 12], [80, 16]].map(([x, h], i) => re((i < 3 ? 'fill-acc' : 'fill-hl') + ' a-growy o-b', x, 106 - h, 8, h, .4 + i * .15)).join('') +
    pa('hl thin', 'M80,90h8v16') + T(126, 102, 'IPLV 9.2', 1.3)
}));
P.OB_Chiller_Refrigerant = svg(chiller({ loop: 1, post: T(76, 56.5, 'R-513A', 1.2) }));

/* =====================================================================
   BOILER (elevation: fuel in at the burner, hot water out at the top)
   ===================================================================== */
function boiler(o = {}) {
  return `
  ${grd(98)}
  ${pa('wall', 'M74,34V10H86V34')}
  ${re((o.body ? 'hl fill-hl' : 'wall surf'), 56, 34, 50, 60)}${pa('wall', 'M60,94v4M102,94v4')}
  ${pa((o.sup ? 'hl' : 'wall'), 'M106,44H152')}${pa('wall', 'M106,84H152')}
  ${re((o.burner ? 'hl fill-hl' : 'wall surf'), 40, 68, 16, 16)}${ci('thin', 48, 76, 3)}
  ${pa((o.gas ? 'hl' : 'wall'), 'M8,76H40')}${pa((o.gas ? 'hl' : 'wall') + ' surf', 'M19,72v8l8,-8v8z')}
  ${flame(72, 90, o.fl || .7, o.fd)}
  ${o.post || ''}`;
}
P.OB_Equipment_EnergySource = svg(boiler({ gas: 1, burner: 1, fd: .8, post: arrow(2, 76, 16, 76, 'hl', .3) + dr('hl', 'M27,76H40', .5) + waves(84, 74, [5, 9], 0, 40, 'fire thin', 1.0) }));
P.OB_Equipment_InputRating = svg(boiler({ gas: 1, fd: .7, post: arrow(0, 76, 16, 76, 'hl', .3) + T(28, 62, '650 kW', 1.2) }));
P.OB_Boiler_OutputHeating = svg(boiler({ sup: 1, post: re('fill-hl a-growx o-l', 106, 39, 46, 10, .4) + arrow(108, 44, 152, 44, 'hl', .6) + arrow(152, 84, 110, 84, 'thin', null, '') + T(130, 68, '610 kW', 1.2) }));
P.OB_Boiler_TemperatureSupplyDesign = svg(boiler({ sup: 1, post: arrow(108, 44, 152, 44, 'hl', .4) + thermo(128, 40, .7) + arrow(152, 84, 110, 84, 'thin', null, '') + T(130, 68, '60 °C', 1.2) }));
P.OB_Equipment_EfficiencyThermal = svg(boiler({ gas: 1, sup: 1, post: arrow(0, 76, 16, 76, 'hl', .3) + arrow(108, 44, 152, 44, 'hl', .7) + wavy(80, 14, 80, 0, 'fire thin', 1.0) + T(130, 68, '95 %', 1.3) }));
P.OB_Boiler_PressureRated = svg(boiler({
  body: 1,
  post: arrow(81, 52, 81, 38, 'hl thin', .5, 'a-fade') + arrow(70, 62, 59, 62, 'hl thin', .5, 'a-fade') + arrow(92, 62, 103, 62, 'hl thin', .5, 'a-fade') +
    pa('wall', 'M98,34V28') + gauge(98, 20, 8, .8) + T(132, 24, '1100 kPa', 1.2)
}));
P.OB_Boiler_FiringMode = svg(boiler({
  burner: 1, fl: .95, fd: .9,
  post: `<g class="a-fade"${D(.3)}>${flame(72, 90, .45)}</g><path class="thin" d="M116,74H150M116,74V54"/><path class="hl fill-hl a-growx o-l" d="M116,74L150,56V74Z"${D(.6)}/>`
}));

/* =====================================================================
   COOLING TOWER (section)
   ===================================================================== */
function tower(o = {}) {
  return `
  ${grd(98)}
  ${pa('wall', 'M50,94v4M110,94v4')}
  ${re('wall surf', 44, 84, 72, 10)}${pa((o.open ? 'hl thin' : 'thin'), 'M45,88H115')}
  ${pa('wall', 'M48,84V34H112V84M66,34V24H94V34')}
  ${pa('wall', 'M69,29H91')}${ci('solid', 80, 29, 1.6)}
  ${pa('thin', 'M48,68l5,4M48,74l5,4M48,80l5,4M112,68l-5,4M112,74l-5,4M112,80l-5,4')}
  ${re('thin', 52, 50, 56, 12)}${hatch(52, 50, 56, 12, 4)}
  ${pa((o.open ? 'hl' : 'wall'), 'M152,42H54')}${pa('thin', 'M60,42v3M70,42v3M80,42v3M90,42v3M100,42v3')}
  ${pa((o.open ? 'hl' : 'wall'), 'M116,90H152')}
  ${o.post || ''}`;
}
P.OB_CoolingTower_CircuitType = svg(tower({
  open: 1,
  post: arrow(154, 42, 122, 42, 'hl', .2, 'a-fade') + [60, 70, 80, 90, 100].map((x, i) => `<path class="hl thin dash a-fade" d="M${x},46V50M${x},63V86"${D(.5 + i * .08)}/>`).join('') +
    arrow(118, 90, 154, 90, 'hl', 1.1) + arrow(22, 76, 44, 76, 'thin', .9) + arrow(138, 76, 116, 76, 'thin', .9, 'a-fade')
}));
P.OB_CoolingTower_TemperatureWetBulbDesign = svg(tower({
  post: arrow(6, 76, 44, 76, 'thin', .2) + thermo(24, 52, .5) + pa('hl thin', 'M20.5,47.5h7M19.6,50h8.8M19.6,54h8.8M21,56.5h6') + drop(24, 64, .8) + T(24, 28, '23 °C', 1.2)
}));
P.OB_CoolingTower_CapacityHeatRejection = svg(tower({
  post: wavy(72, 22, 72, 4, 'fire', .4) + wavy(80, 22, 80, 2, 'fire', .5) + wavy(88, 22, 88, 4, 'fire', .6) + T(128, 22, '1250 kW', 1.2)
}));
P.OB_CoolingTower_FlowMakeUpWater = svg(tower({
  post: dr('hl', 'M6,80H40V86', .3) + arrow(8, 80, 30, 80, 'hl', .5) + pa('thin', 'M40,83L52,87') + ci('thin surf', 54, 87.5, 2.2) + drop(40, 91, .6, 'hl thin') + T(24, 70, '1.8 L/s', 1.2)
}));
const cell = (x, d) => re('fill-hl a-fade', x, 34, 44, 50, d) + re('hl a-fade', x, 34, 44, 50, d) + pa('wall', `M${x + 10},34V24H${x + 34}V34M${x + 13},29H${x + 31}`) + ci('solid', x + 22, 29, 1.6) +
  re('thin', x + 4, 48, 36, 10) + hatch(x + 4, 48, 36, 10, 4) + pa('thin', `M${x + 1},88H${x + 43}`);
P.OB_CoolingTower_CellCount = svg(`
  ${grd(98)}${pa('wall', 'M40,94v4M120,94v4M80,94v4')}
  ${cell(36, .3)}${cell(80, .7)}
  ${T(58, 76, '1', 1.0, 'hl bare')}${T(102, 76, '2', 1.3, 'hl bare')}`);

/* =====================================================================
   HEAT EXCHANGER
   ===================================================================== */
function hx(o = {}) {
  return `
  ${re('wall surf', 64, 20, 32, 70)}${pa('thin', 'M69,24V86M74,24V86M79,24V86M84,24V86M89,24V86')}${pa('wall', 'M60,90H100')}
  ${pa((o.pri ? 'hl' : 'wall'), 'M12,32H64M12,78H64')}${pa((o.sec ? 'hl' : 'wall'), 'M96,32H148M96,78H148')}
  ${o.pri ? arrow(14, 32, 60, 32, 'hl', .3) + arrow(60, 78, 14, 78, 'hl', .6, 'a-fade') : arrow(24, 32, 50, 32, 'thin', null, '') + arrow(50, 78, 24, 78, 'thin', null, '')}
  ${o.sec ? arrow(146, 78, 100, 78, 'hl', .3, 'a-fade') + arrow(100, 32, 146, 32, 'hl', .6) : arrow(136, 78, 110, 78, 'thin', null, '') + arrow(110, 32, 136, 32, 'thin', null, '')}
  ${o.post || ''}`;
}
P.OB_HeatExchanger_FlowPrimaryDesign = svg(hx({ pri: 1, post: T(36, 58, '12.0 L/s', 1.2) }));
P.OB_HeatExchanger_FlowSecondaryDesign = svg(hx({ sec: 1, post: T(124, 58, '11.5 L/s', 1.2) }));
P.OB_HeatExchanger_CapacityHeatTransfer = svg(hx({ post: wavy(52, 46, 108, 46, 'fire', .4) + wavy(52, 56, 108, 56, 'fire', .55) + wavy(52, 66, 108, 66, 'fire', .7) + T(80, 104, '800 kW', 1.2) }));
P.OB_HeatExchanger_FlowArrangement = svg(`
  ${re('fill-fire', 18, 34, 124, 21)}${re('fill-hl', 18, 57, 124, 21)}
  ${re('wall', 18, 34, 124, 44)}${pa('wall heavy', 'M18,56H142')}
  ${pa('wall', 'M6,45H18M142,45H154M6,67H18M142,67H154')}
  ${arrow(26, 45, 134, 45, 'fire', .3)}${arrow(134, 67, 26, 67, 'hl', .9, 'a-fade')}
  ${[50, 80, 110].map((x, i) => wavy(x, 48, x, 64, 'fire thin', 1.2 + i * .1)).join('')}`);
P.OB_HeatExchanger_PlateCount = svg(`
  ${pa('wall', 'M34,28H128M34,90H128')}${pa('thin', 'M40,40H116M40,78H116')}
  ${cut(40, 24, 8, 70, 4)}${cut(104, 28, 8, 62, 4)}
  ${pa('wall', 'M26,38H40M26,80H40M124,28V96M40,94v4M108,90v8')}${pa('wall', 'M20,100H140')}
  ${Array.from({ length: 18 }, (_, i) => `<path class="hl thin a-fade" d="M${50.5 + i * 3},30V88"${D(.2 + i * .04)}/>`).join('')}
  ${dimH(49, 103, 14, { ext1: [28, 10], ext2: [28, 10], text: '61', ty: 9, d: .9 })}`);

/* =====================================================================
   FANS, ELEVATOR
   ===================================================================== */
function fan(o = {}) {
  return `
  ${pa('wall', 'M24,96H140')}${pa('wall', 'M40,90H132M46,90v6M126,90v6')}
  ${pa('wall surf', 'M66,32H102V48H88.6' + arc(66, 56, 24, -19.5, 270).replace(/^M[^A]+/, ''))}
  ${ci('thin', 66, 56, 10)}${ci((o.rot ? 'hl' : 'wall'), 66, 56, 3)}
  ${pa('thin', 'M66,46v-5M76,56h5M66,66v5M56,56h-5M73,49l3.5,-3.5M73,63l3.5,3.5M59,63l-3.5,3.5M59,49l-3.5,-3.5')}
  ${re((o.motor ? 'hl fill-hl' : 'wall surf'), 100, 70, 26, 16, null, 3)}${ci('thin', 104, 78, 3)}${pa('thin', 'M66,53L104,75M66,59L104,81')}${pa('wall', 'M104,86v4M122,86v4')}
  ${arrow(104, 40, 118, 40, 'thin', null, '')}
  ${o.post || ''}`;
}
P.OB_Fan_SpeedNominal = svg(fan({ rot: 1, post: dr('hl', arc(66, 56, 16, -60, 200), .3) + pa('hl a-fade', 'M51.9,55.1L51,50.5L47.4,53.4', .9) + T(128, 60, '1150 rpm', 1.2) }));
P.OB_Fan_CapacityControl = svg(fan({
  motor: 1,
  post: re('hl surf a-pop', 116, 22, 38, 24, .4, 2) + dr('hl thin', 'M120,34q1.5,-9 3,0t3,0q2,-9 4,0t4,0q3,-9 6,0t6,0', .8) + dr('hl thin', 'M135,46V58H122V70', .6) + T(136, 14, 'Hz', 1.2)
}));
P.OB_Fan_PressureStatic = svg(`
  ${re('wall surf', 56, 30, 48, 48)}${pa('wall', 'M8,42H56M8,66H56M104,42H152M104,66H152')}
  ${fanSym(80, 54, 15)}
  ${arrow(14, 54, 40, 54, 'thin', null, '')}${arrow(120, 54, 146, 54, 'thin', null, '')}
  ${utube(30, 66, 130, 66, 80, 92, .3)}
  ${T(124, 100, '375 Pa', 1.4)}`);
P.OB_Equipment_DriveType = svg(`
  ${cut(40, 4, 80, 7, 6)}${cut(40, 11, 8, 97)}${cut(112, 11, 8, 97)}
  ${pa('thin', 'M56,11V104M104,11V104')}
  ${re('wall surf', 60, 60, 34, 30)}${pa('thin', 'M77,64V90')}
  ${re('wall sunk', 98, 34, 5, 24)}
  ${pa('wall', 'M77,60V24M100.5,34V24')}
  <g class="a-pop"${D(.5)}>${re('hl fill-hl', 62, 14, 14, 10, null, 2)}${ci('hl fill-hl', 88.7, 24, 11.8)}${ci('hl', 88.7, 24, 3)}</g>
  ${dr('hl thin', arc(88.7, 24, 15.5, 200, 340), 1.0)}`);

/* =====================================================================
   DUCTS, DAMPERS, VAV, AIR TERMINALS
   ===================================================================== */
P.OB_Duct_SectionShape = svg(`
  ${ci('thin', 26, 56, 16)}
  ${re('fill-hl a-pop', 54, 40, 52, 32, .3)}${re('hl a-fade', 54, 40, 52, 32, .3)}
  ${re('thin', 118, 44, 36, 24, null, 12)}
  ${pa('thin', 'M26,53v6M23,56h6M80,53v6M77,56h6M136,53v6M133,56h6')}`);
P.OB_Duct_PressureClass = svg(`
  ${re('wall heavy', 40, 32, 80, 48)}${pa('thin', 'M40,36h-4v-8h8v4M120,36h4v-8h-8v4M40,76h-4v8h8v-4M120,76h4v8h-8v-4')}
  ${arrow(80, 50, 80, 36, 'hl', .3, 'a-fade')}${arrow(80, 62, 80, 76, 'hl', .3, 'a-fade')}${arrow(70, 56, 44, 56, 'hl', .5, 'a-fade')}${arrow(90, 56, 116, 56, 'hl', .5, 'a-fade')}
  ${T(80, 100, '500 Pa', 1.1)}`);
P.OB_Duct_SealClass = svg(`
  ${re('wall surf', 8, 38, 144, 36)}
  ${re('wall surf', 52, 34, 5, 44)}${re('wall surf', 103, 34, 5, 44)}
  ${dr('hl', 'M54.5,34V78', .3)}${dr('hl', 'M105.5,34V78', .5)}${dr('hl dash', 'M8,45H152', .7)}
  ${wavy(30, 34, 30, 18, 'thin', 1.0)}${pa('wall', 'M25,24l10,-6M25,18l10,6')}
  ${T(80, 98, 'A', 1.2)}`);
P['Insulation Type / Insulation Thickness'] = svg(`
  ${re('fill-hl a-pop', 36, 22, 88, 60, .3, 3)}${re('hl a-fade', 36, 22, 88, 60, .3, 3)}
  ${pa('hl thin', 'M39,29q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0M39,77q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0q3,-5 6,0t6,0')}
  ${re('wall heavy surf', 48, 34, 64, 36)}
  ${dimH(112, 124, 96, { ext1: [72, 100], ext2: [84, 100], text: '50', ty: 108, d: .8 })}`);
P['Lining Type / Lining Thickness'] = svg(`
  ${re('fill-hl a-fade', 30, 28, 84, 56, .3)}
  ${re('surf', 37, 35, 70, 42)}${re('hl thin dash a-fade', 37, 35, 70, 42, .5)}
  ${re('wall heavy', 30, 28, 84, 56)}
  ${arrow(60, 56, 84, 56, 'thin', null, '')}
  ${check(136, 56, 1.0)}`);
const sized = (body) => svg(`${body}
  ${dimH(28, 112, 28, { ext1: [42, 23], ext2: [42, 23], text: '300', ty: 22, d: .3 })}
  ${dimV(126, 46, 74, { ext1: [115, 131], ext2: [115, 131], text: '100', d: .9 })}`);
P.Size = sized(re('wall heavy', 28, 46, 84, 28) + pa('thin', 'M28,50h-4v-8h8v4M112,50h4v-8h-8v4M28,70h-4v8h8v-4M112,70h4v8h-8v-4') + arrow(58, 60, 82, 60, 'thin', null, ''));
const trayU = 'M24,46H28V74H112V46H116';
const cables = (cls, rows = [[36, 68, 9], [41, 59, 5]]) => rows.map(([x0, y, k]) => Array.from({ length: k }, (_, i) => ci(cls, x0 + i * 9.5, y, 4.5)).join('')).join('');
P['Width / Height / Diameter(Trade Size)'] = sized(pa('wall heavy', trayU) + cables('thin', [[36, 68.5, 5]]));
function damper(closed, post) {
  return `
  ${pa('wall', 'M8,34H152M8,82H152')}${re('thin', 68, 30, 24, 56)}
  ${closed ? pa('wall heavy', 'M81.5,35L78.5,51M81.5,50L78.5,66M81.5,65L78.5,81') : pa('wall heavy', 'M71,42H89M71,58H89M71,74H89')}
  ${ci('solid', 80, 42.5, 1.5)}${ci('solid', 80, 58, 1.5)}${ci('solid', 80, 73.5, 1.5)}
  ${post}`;
}
P.OB_Damper_AirflowNominal = svg(damper(0, re('fill-hl a-growx o-l', 8, 34.6, 144, 46.8, .2) + pa('wall heavy', 'M71,42H89M71,58H89M71,74H89') + arrow(14, 50, 62, 50, 'hl', .5) + arrow(14, 66, 62, 66, 'hl', .6) + arrow(98, 50, 146, 50, 'hl', .9) + arrow(98, 66, 146, 66, 'hl', 1.0) + T(80, 100, '1200 L/s', 1.3)));
P.OB_Damper_LeakageClosed = svg(damper(1, arrow(14, 50, 62, 50, 'thin', .2) + arrow(14, 66, 62, 66, 'thin', .3) +
  wavy(86, 51, 112, 51, 'hl thin', .8) + wavy(86, 66, 112, 66, 'hl thin', 1.0) + T(124, 100, '12 L/s', 1.3)));
function vav(o = {}) {
  return `
  ${re('wall surf', 48, 32, 56, 48)}
  ${pa('wall', 'M6,48H48M6,64H48M104,36H154M104,76H154')}
  ${o.nodamper ? '' : pa('wall heavy', 'M30,49.5L38,62.5') + ci('solid', 34, 56, 1.5)}
  ${o.nosensor ? '' : pa('thin', 'M14,48V64M11,52h6M11,60h6')}${re('thin', 26, 68, 14, 9, null, 1)}${pa('thin', 'M34,64v4')}
  ${o.post || ''}`;
}
P.OB_TerminalUnit_FanPowered = svg(vav({ post: ci('thin dash', 76, 56, 14) + ci('thin dash', 76, 56, 4) + arrow(112, 56, 146, 56, 'thin', null, '') + no(76, 96, .6) }));
P.OB_TerminalUnit_InletSize = svg(vav({ nosensor: 1, post: dimV(16, 48, 64, { d: .3 }) + T(20, 38, '⌀200', 1.0) }));
P.OB_TerminalUnit_ReheatType = svg(vav({
  post: re('hl fill-hl a-pop', 110, 36, 8, 40, .4) + pa('hl thin', 'M110,42l8,-4M110,50l8,-4M110,58l8,-4M110,66l8,-4M110,74l8,-4') +
    dr('hl thin', 'M112,76V98H96', .7) + dr('hl thin', 'M116,76V102H96', .8) + pa('hl surf', 'M100,95v6l6,-6v6z') + arrow(60, 56, 100, 56, 'thin', null, '') + wavy(122, 48, 150, 48, 'fire thin', 1.1) + wavy(122, 64, 150, 64, 'fire thin', 1.2)
}));
P.OB_TerminalUnit_AirflowRange = svg(vav({
  nodamper: 1,
  post: pa('thin dash', 'M33,49L35,63') + `<path class="hl a-swing" style="--rot:55deg;--d:.3s" d="M27,53L41,59"/>` + ci('solid', 34, 56, 1.5) +
    arrow(110, 46, 124, 46, 'thin', .6) + arrow(110, 64, 150, 64, 'hl', .9) + T(80, 98, '120–420 L/s', 1.3)
}));
// ceiling diffuser in section, centred on cx
const diff = (cx = 80, o = {}) => `
  ${pa('wall', `M8,52H${cx - 20}M${cx + 20},52H152`)}
  ${pa('wall', `M${cx - 10},44V26M${cx + 10},44V26M${cx - 44},12H${cx + 44}M${cx - 44},26H${cx - 10}M${cx + 10},26H${cx + 44}`)}
  ${pa('wall heavy', `M${cx - 20},56H${cx + 20}`)}${pa('wall', `M${cx - 20},56L${cx - 10},44M${cx + 20},56L${cx + 10},44`)}
  ${pa('thin', `M${cx - 12},56l6,-9M${cx + 12},56l-6,-9M${cx - 4},56l2,-7M${cx + 4},56l-2,-7`)}
  ${o.post || ''}`;
P.Flow = svg(diff(80, { post: arrow(50, 19, 76, 19, 'thin', .1) + arrow(80, 24, 80, 42, 'hl', .4, 'a-fade') + arrow(62, 62, 34, 76, 'hl', .7, 'a-fade') + arrow(98, 62, 126, 76, 'hl', .7, 'a-fade') + arrow(74, 62, 66, 82, 'hl thin', .9, 'a-fade') + arrow(86, 62, 94, 82, 'hl thin', .9, 'a-fade') + T(80, 100, '120 L/s', 1.3) }));
P['Connector diameter / width x height'] = svg(diff(80, { post: dimH(70, 90, 35, { d: .3 }) + pa('thin dash', 'M80,22V60') + T(118, 41, '⌀200', 1.0) }));
P.OB_AirTerminal_DamperIntegral = svg(diff(80, { post: `<path class="hl a-swing" style="--rot:-50deg;--d:.3s" d="M72,39L88,31"/>` + ci('fill-acc', 80, 35, 1.8) + pa('hl thin', 'M90,35h5v10') + check(132, 84, 1.0) }));
P['System Classification'] = svg(`
  ${pa('wall', 'M8,52H22M62,52H104M140,52H152')}
  ${pa('wall', 'M32,44V26M52,44V26M8,12H86V26H52M32,26H8')}${pa('wall heavy', 'M22,56H62')}${pa('wall', 'M22,56L32,44M62,56L52,44')}
  ${pa('thin', 'M30,56l6,-9M54,56l-6,-9')}
  ${pa('wall', 'M104,52V46H140V52')}${pa('thin', 'M108,52l4,-5M116,52l4,-5M124,52l4,-5M132,52l4,-5')}${pa('thin', 'M112,46V12H132V46')}
  ${re('fill-hl a-growx o-l', 8, 12.6, 78, 12.8, .2)}
  ${arrow(6, 19, 40, 19, 'hl', .4)}${arrow(42, 26, 42, 44, 'hl', .7, 'a-fade')}
  ${arrow(28, 62, 10, 80, 'hl', 1.0, 'a-fade')}${arrow(56, 62, 74, 80, 'hl', 1.0, 'a-fade')}${arrow(42, 62, 42, 86, 'hl', 1.0, 'a-fade')}
  ${arrow(122, 80, 122, 58, 'thin', null, '')}${arrow(122, 40, 122, 18, 'thin', null, '')}`);
P.OB_AirTerminal_Throw = svg(`
  ${cut(8, 8, 144, 6, 6)}${pa('wall', 'M8,24H16M48,24H152')}
  ${pa('wall heavy', 'M16,28H48')}${pa('wall', 'M16,28L24,20M48,28L40,20M24,20V14M40,20V14')}
  ${dr('hl', 'M50,29C80,28 104,30 124,36', .3)}${dr('hl thin', 'M50,33C76,34 100,38 122,48', .4)}${pa('hl a-fade', 'M119.4,37.6L124,36L120.6,32.6', .9)}
  ${pa('thin', 'M8,98H152')}
  ${dimH(32, 124, 66, { ext1: [32, 70], ext2: [44, 70], text: '3.0 m', d: .9 })}`);
P.OB_AirTerminal_FaceType = svg(`
  ${re('wall surf', 50, 26, 60, 60)}${re('thin', 58, 34, 44, 44)}${re('thin', 66, 42, 28, 28)}${re('thin', 74, 50, 12, 12)}
  ${pa('thin', 'M50,26L74,50M110,26L86,50M50,86L74,62M110,86L86,62')}
  ${arrow(80, 22, 80, 4, 'hl', .3, 'a-fade')}${arrow(114, 56, 136, 56, 'hl', .5)}${arrow(80, 90, 80, 108, 'hl', .7, 'a-fade')}${arrow(46, 56, 24, 56, 'hl', .9, 'a-fade')}`);
P.OB_AirTerminal_FaceShape = svg(`
  ${re('fill-hl a-pop', 22, 24, 64, 64, .3)}${re('thin', 32, 34, 44, 44)}${re('thin', 42, 44, 24, 24)}
  ${re('hl a-fade', 22, 24, 64, 64, .3)}
  ${ci('thin dash', 124, 56, 24)}${ci('thin dash', 124, 56, 14)}`);

/* =====================================================================
   LIGHT FIXTURES (recessed troffer in a suspended ceiling, section)
   ===================================================================== */
function lum(o = {}) {
  return `
  ${pa('wall', 'M8,30H56M104,30H152')}
  ${pa((o.body ? 'hl' : 'wall'), 'M56,30V16H104V30')}${pa((o.lens ? 'hl' : 'wall heavy'), 'M56,30H104')}
  ${o.rays === 0 ? '' : pa('thin', (o.rayd || 'M62,34L50,56M71,34L66,58M80,34V60M89,34L94,58M98,34L110,56'))}
  ${o.post || ''}`;
}
const rays = (cls, len, d = .3) => [[62, -.5], [71, -.2], [80, 0], [89, .2], [98, .5]].map(([x, k], i) => `<path class="${cls} a-draw" pathLength="1" d="M${x},34L${n(x + k * len)},${n(34 + len * Math.sqrt(1 - k * k * .3))}"${D(d + i * .08)}/>`).join('');
P['Initial Intensity (luminous flux option)'] = svg(lum({ lens: 1, rays: 0, post: rays('hl', 44) + T(80, 100, '4000 lm', 1.2) }));
P['Light Loss Factor'] = svg(lum({
  rays: 0,
  post: `<path class="thin dash" d="M56,30L22,94H138L104,30"/><path class="fill-hl a-growy o-t" d="M56,30L28.8,81H131.2L104,30Z"${D(.3)}/>` + dr('hl', 'M28.8,81H131.2', .8) +
    pa('thin', 'M60,27.5h2M68,27.5h3M78,27.5h2M86,27.5h3M96,27.5h2') + arrow(140, 94, 140, 83, 'hl thin', 1.0, 'a-fade') + T(80, 64, '0.8', 1.2, 'hl bare')
}));
P['Apparent Load / Wattage (electrical data - family dependent)'] = svg(lum({
  post: re('wall surf', 110, 12, 10, 10, null, 1) + dr('hl', 'M152,17H120', .3) + dr('hl', 'M110,20H104', .5) + bolt(136, 30, .9, 'hl fill-hl', .8) + re('hl fill-hl a-pop', 60, 19, 14, 7, .6, 1) + T(80, 82, '32 W', 1.2)
}));
P['Voltage (connector)'] = svg(lum({
  post: re('wall surf', 110, 10, 10, 14, null, 1) + dr('hl', 'M154,13H120', .3) + dr('hl', 'M154,21H120', .4) + pa('wall', 'M110,20H104') +
    pa('ext a-fade', 'M140,13V21M138,15l2,-2l2,2M138,19l2,2l2,-2', .8) + T(132, 40, '600 V', 1.2)
}));
P['Initial Color'] = svg(lum({
  rayd: 'M62,34L56,48M71,34L68,50M80,34V51M89,34L92,50M98,34L104,48',
  post: pa('fire', 'M22,88H58') + pa('thin', 'M58,88H102') + pa('hl', 'M102,88H138') + pa('thin', 'M22,85v6M138,85v6M80,86v4') +
    `<path class="fill-acc a-pop" d="M62,85l-4.5,-8h9z"${D(.6)}/>` + T(62, 71, '4000 K', 1.0) + tok(22, 102, '2700', 'mut sm', .3, 'a-fade') + tok(138, 102, '6500', 'mut sm', .3, 'a-fade')
}));
P.OB_Luminaire_ColourRenderingIndex = svg(lum({
  rays: 0,
  post: pa('thin dash', 'M58,34L44,60M102,34L116,60') + [['fill-acc', 0, 0], ['fill-firec', 1, 0], ['fill-goodc', 2, 0], ['fill-hl', 0, 1], ['fill-fire', 1, 1], ['sunk', 2, 1]].map(([c, i, j], k) =>
    re(c + ' a-pop', 52 + i * 19, 62 + j * 17, 17, 15, .3 + k * .1, 1.5)).join('') + re('thin', 49, 59, 62, 38, null, 2) + T(134, 82, 'Ra 90', 1.2)
}));
P.OB_Equipment_HeatGain = svg(lum({
  rays: 0,
  post: wavy(64, 36, 58, 66, 'fire', .3) + wavy(80, 36, 80, 70, 'fire', .45) + wavy(96, 36, 102, 66, 'fire', .6) + wavy(72, 14, 68, 2, 'thin', null, '') + T(80, 90, '28 W', 1.2)
}));
P.OB_Luminaire_IPRating = svg(`
  ${cut(8, 6, 144, 8, 6)}
  ${re('wall surf', 52, 14, 56, 14, null, 2)}${pa('wall heavy', 'M56,28H104')}
  ${re('hl a-fade', 48, 14, 64, 20, .4, 6)}
  ${pa('thin dash', 'M22,84L52,42M138,84L108,42M80,92V44')}${pa('thin', 'M50.7,47.6L52,42L46.9,44.6M109.3,47.6L108,42L113.1,44.6M77.4,49L80,44L82.6,49')}
  ${drop(40, 44, .8, 'thin')}${drop(120, 44, .8, 'thin')}${drop(68, 50, .7, 'thin')}${drop(92, 50, .7, 'thin')}
  ${ci('solid', 30, 30, 1)}${ci('solid', 24, 40, 1)}${ci('solid', 132, 28, 1)}${ci('solid', 140, 42, 1)}${ci('solid', 36, 22, 1)}${ci('solid', 126, 38, 1)}
  ${T(80, 76, 'IP65', 1.0)}`);
P.OB_Luminaire_LightSourceType = svg(`
  ${pa('wall', 'M8,34H36M124,34H152')}${pa('wall', 'M36,34V12H124V34')}${pa('wall heavy', 'M36,34H124')}
  ${re('thin', 44, 18, 72, 5)}
  ${[0, 1, 2, 3, 4, 5].map(i => re('hl fill-hl a-pop', 48 + i * 11.6, 23, 6, 5, .3 + i * .1, 1) + `<path class="hl thin a-fade" d="M${51 + i * 11.6},39v${i % 2 ? 9 : 14}"${D(.9 + i * .05)}/>`).join('')}
  ${T(80, 78, 'LED', 1.3)}`);
P.OB_Luminaire_LightSourceCount = svg(`
  ${pa('wall', 'M8,34H36M124,34H152')}${pa('wall', 'M36,34V12H124V34')}${pa('wall heavy', 'M36,34H124')}
  ${re('hl fill-hl a-pop', 46, 19, 68, 8, .3, 2)}${pa('hl thin', 'M52,23h56')}
  ${pa('thin', 'M50,40L40,58M65,40L60,60M80,40V62M95,40L100,60M110,40L120,58')}
  ${cnt(46, 114, 68, '1', .7)}`);
P.OB_Luminaire_Placing = svg(`
  ${cut(14, 92, 132, 7, 6)}${cut(14, 8, 132, 7, 6)}${pa('wall', 'M14,15V92M146,15V92')}
  ${re('thin dash', 139, 44, 7, 14)}${re('thin dash', 34, 87, 16, 5)}
  <path class="fill-hl a-growy o-t" d="M68,21L48,58H112L92,21Z"${D(.5)}/>
  ${re('hl fill-hl a-pop', 64, 15, 32, 6, .3)}
  ${pa('hl thin', 'M70,25L58,46M80,25V50M90,25L102,46')}`);
P.OB_Luminaire_CatalogueNumber = svg(`
  ${pa('wall', 'M4,40H16M56,40H66')}${pa('wall', 'M16,40V28H56V40')}${pa('wall heavy', 'M16,40H56')}
  ${pa('thin', 'M24,44L18,58M36,44V60M48,44L54,58')}
  ${re('hl surf a-flash', 40, 30, 12, 7, .1, 1)}
  ${dr('ext', 'M52,30L70,46', .4)}${dr('ext', 'M52,37L70,92', .4)}
  ${plate(70, 46, 86, 46, 'TRX24-4000LM-…', .7).replace('tok hl bare', 'tok hl bare sm')}`);
P['Photometric Web File (Revit does not keep a link to the file)'] = svg(`
  ${ci('thin', 80, 44, 18)}${ci('thin', 80, 44, 36)}${pa('thin', 'M40,44H120M80,6V82M54.5,69.5L105.5,18.5M105.5,69.5L54.5,18.5')}
  <path class="hl fill-hl a-pop o-t" d="M80,44C64,47 62,66 71,73C76,77 84,77 89,73C98,66 96,47 80,44Z"${D(.4)}/>
  ${re('wall surf', 69, 40, 22, 5, null, 1)}
  ${T(80, 100, 'TRX24-40K.ies', 1.2)}`);
// panel on the left, one breaker feeding the element
const miniPanel = (x, y, hlRow) => re('wall surf', x, y, 30, 70, null, 1.5) + re('thin', x + 10, y + 4, 10, 7) +
  Array.from({ length: 7 }, (_, i) => (i === hlRow ? '' : re('thin', x + 4, y + 16 + i * 7, 9, 5)) + re('thin', x + 17, y + 16 + i * 7, 9, 5)).join('');
P['Panel / Circuit Number (read-only, from electrical circuits)'] = svg(`
  ${miniPanel(10, 18, 6)}${re('hl fill-hl a-flash', 14, 76, 9, 5, .2)}
  ${pa('wall', 'M92,36H104M140,36H152')}${pa('wall', 'M104,36V24H140V36')}${pa('wall heavy', 'M104,36H140')}${pa('thin', 'M110,40L104,52M122,40V54M134,40L140,52')}
  ${dr('hl', 'M14,78.5H4V8H122V24', .5)}
  ${T(100, 84, 'LP-2A-14', 1.3)}`);
P.Mounting = svg(`
  ${cut(66, 4, 22, 104)}
  ${re('surf', 70, 30, 18.6, 52)}${re('hl fill-hl a-slide', 70, 30, 18, 52, .3)}
  ${pa('hl thin', 'M74,38h10M74,44h10M74,50h10M74,56h10M74,62h10M74,68h10M74,74h10')}
  ${dr('hl', 'M90,26V86', .8)}${pa('thin', 'M90,56h4')}
  ${arrow(128, 56, 100, 56, 'hl', 1.0, 'a-fade')}
  ${pa('thin', 'M88,100H152')}`);

/* =====================================================================
   WIRING DEVICES (elevation of the wall plate)
   ===================================================================== */
const wplate = (x = 54, w = 52, cls = 'wall surf') => re(cls, x, 12, w, 88, null, 4) + ci('thin', x + w / 2, 19, 1.5) + ci('thin', x + w / 2, 93, 1.5);
const socket = (cx, cy, cls = 'wall surf', d) => `<g class="a-fade"${D(d)}><path class="${cls}" d="M${cx - 9},${cy - 13}H${cx + 9}A14,14 0 0 1 ${cx + 9},${cy + 13}H${cx - 9}A14,14 0 0 1 ${cx - 9},${cy - 13}Z"/><path class="wall" d="M${cx - 6},${cy - 8}v8M${cx + 6},${cy - 7}v6"/><path class="wall" d="M${cx - 3},${cy + 9}v-3a3,3 0 0 1 6,0v3z"/></g>`;
P.OB_WiringDevice_CSAConfiguration = svg(`
  ${re('wall surf', 30, 8, 68, 80, null, 5)}
  <path class="thin" d="M50,20H78A30,30 0 0 1 78,76H50A30,30 0 0 1 50,20Z"/>
  <g class="a-pop"${D(.4)}><path class="hl" d="M52,32V52M52,42H44"/><path class="hl" d="M76,34V50"/><path class="hl fill-hl" d="M59,68v-6a5,5 0 0 1 10,0v6z"/></g>
  ${T(126, 52, '5-20R', 1.0)}`);
P.OB_WiringDevice_GroundFaultProtected = svg(`
  ${wplate()}${socket(80, 36)}${socket(80, 76)}
  ${re('hl fill-hl a-pop', 66, 52.5, 11, 7, .4, 1)}${re('hl fill-hl a-pop', 83, 52.5, 11, 7, .6, 1)}
  ${check(130, 56, 1.0)}`);
P.OB_WiringDevice_SocketCount = svg(`
  ${wplate()}${socket(80, 36, 'hl fill-hl', .3)}${socket(80, 76, 'hl fill-hl', .7)}
  ${T(124, 39.5, '1', .6, 'hl')}${T(124, 79.5, '2', 1.0, 'hl')}`);
const toggle = (cx) => re('thin', cx - 7, 38, 14, 36, null, 1.5) + re('wall surf', cx - 4, 44, 8, 14, null, 1);
P.OB_WiringDevice_GangCount = svg(`
  ${re('fill-hl a-pop', 36, 12, 44, 80, .3, 4)}
  ${re('thin dash', 80, 12, 44, 80, null, 4)}
  ${re('hl a-fade', 36, 12, 44, 80, .3, 4)}${ci('thin', 58, 19, 1.5)}${ci('thin', 58, 85, 1.5)}${toggle(58)}
  ${T(58, 106, '1', .9)}`);
P.OB_WiringDevice_SwitchFunction = svg(`
  ${wplate(22, 44)}${re('thin', 33, 34, 22, 44, null, 2)}
  ${re('hl fill-hl a-pop', 36, 37, 16, 19, .3, 1.5)}${pa('hl', 'M44,42v8')}${ci('wall', 44, 67, 4)}
  ${dr('hl', 'M66,56H104', .7)}
  ${ci('wall surf', 120, 56, 12)}${pa('thin', 'M112,48l16,16M128,48l-16,16')}
  <path class="hl thin a-flash" d="M120,38v-6M133,43l4,-4M138,56h6M133,69l4,4M120,74v6M107,69l-4,4M107,43l-4,-4"${D(1.0)}/>`);

/* =====================================================================
   DISTRIBUTION TRANSFORMER (two windings on a core, schematic)
   ===================================================================== */
function xfm(o = {}) {
  return `
  ${o.pre || ''}
  ${pa('wall heavy', 'M78,26V86M82,26V86')}
  ${pa((o.pri ? 'hl' : 'wall'), 'M18,32H70' + coilL(70, 32, 4, 6, 1).slice(coilL(70, 32, 0).length) + 'H18')}
  ${pa((o.sec ? 'hl' : 'wall'), 'M142,32H90' + coilL(90, 32, 4, 6, 0).slice(coilL(90, 32, 0).length) + 'H142')}
  ${o.post || ''}`;
}
const vbetween = (x, d) => pa('ext a-fade', `M${x},36V44M${x},68V76M${x - 2.5},39.5L${x},36L${x + 2.5},39.5M${x - 2.5},72.5L${x},76L${x + 2.5},72.5`, d);
P.OB_Transformer_VoltagePrimary = svg(xfm({ pri: 1, post: vbetween(36, .5) + T(36, 59.5, '600 V', 1.0) }));
P.OB_Transformer_VoltageSecondary = svg(xfm({ sec: 1, post: vbetween(124, .5) + T(124, 59.5, '120/208 V', 1.0) }));
P.OB_Transformer_PowerApparentRated = svg(xfm({ pre: re('fill-hl a-pop', 50, 16, 60, 78, .3, 3) + re('hl a-fade', 50, 16, 60, 78, .3, 3), post: T(80, 107, '150 kVA', 1.0) }));
P.OB_Transformer_Efficiency = svg(xfm({
  post: arrow(18, 24, 50, 24, 'thin', .2) + arrow(110, 24, 144, 24, 'hl', .8) + wavy(80, 22, 80, 4, 'fire thin', 1.0) + T(80, 104, '98.6 %', 1.3)
}));
P.OB_Transformer_ImpedanceShortCircuit = svg(xfm({
  post: dr('hl', 'M142,32V80', .3) + ci('fill-acc', 142, 32, 1.8) + ci('fill-acc', 142, 80, 1.8) + dr('hl thin', arc(116, 56, 10, -140, 140), .7) + pa('hl thin a-fade', 'M105.5,59.8L108.3,62.4L111.4,59', 1.2) +
    vbetween(36, .9) + T(36, 59.5, '5.75 %', 1.3)
}));
P.OB_Transformer_VectorGroup = svg(`
  <path class="hl a-draw" pathLength="1" d="M30,34L48,66H12Z"${D(.3)}/>
  ${dr('hl', 'M130,52V36M130,52L116,64M130,52L144,64', .6)}${ci('fill-acc', 130, 52, 2)}${pa('thin', 'M130,52h-12')}
  ${ci('wall surf', 80, 50, 22)}${pa('thin', 'M80,31v4M99,50h-4M80,69v-4M61,50h4M89.5,33.5l-2,3.5M96.5,40.5l-3.5,2')}
  ${pa('wall heavy', 'M80,50V33')}<path class="hl a-swing" style="--rot:-30deg;--d:1s;transform-origin:0 100%" d="M80,50L87,37.9"/>${ci('solid', 80, 50, 1.6)}
  ${T(80, 96, 'Dyn1', 1.5)}`);
P.OB_Transformer_Type = svg(`
  ${grd(98)}
  ${re('wall surf', 44, 20, 72, 74)}${pa('wall', 'M48,94v4M112,94v4')}
  ${pa('thin', 'M50,26h18M50,29h18M50,32h18M92,26h18M92,29h18M92,32h18M50,82h18M50,85h18M50,88h18M92,82h18M92,85h18M92,88h18')}
  ${[56, 80, 104].map(x => re('thin', x - 7, 40, 14, 36, null, 3) + pa('thin', `M${x - 7},46h14M${x - 7},52h14M${x - 7},58h14M${x - 7},64h14M${x - 7},70h14`)).join('')}${pa('wall', 'M49,38H111M49,78H111')}
  ${wavy(68, 76, 68, 42, 'hl', .3)}${wavy(92, 76, 92, 42, 'hl', .5)}
  ${arrow(26, 88, 44, 86, 'hl thin', .2)}${arrow(134, 88, 116, 86, 'hl thin', .2, 'a-fade')}${wavy(60, 18, 56, 4, 'hl thin', .8)}${wavy(100, 18, 104, 4, 'hl thin', .8)}
  ${thermo(138, 48, .9, 'fire', 'fill-firec')}${T(138, 68, '150 °C', 1.3)}`);

/* =====================================================================
   CABLE TRAYS, CONDUIT
   ===================================================================== */
const hang = pa('thin', 'M20,4V82M120,4V82') + re('thin', 14, 78, 112, 4);
P.OB_Raceway_FillRatio = svg(`
  ${hang}${re('thin dash', 28.6, 46, 82.8, 27.4)}
  ${[[36, 68.5, 8], [40.7, 60.4, 5]].map(([x0, y, k], j) => Array.from({ length: k }, (_, i) => ci('hl fill-hl a-pop', x0 + i * 9.5, y, 4.5, .3 + (j * 8 + i) * .05)).join('')).join('')}
  ${pa('wall heavy', trayU)}
  ${T(138, 63, '40 %', 1.2)}`);
P.OB_Raceway_Cover = svg(`
  ${hang}${cables('thin', [[36, 68.5, 8], [40.7, 60.4, 4]])}${pa('wall heavy', trayU)}
  ${pa('thin dash', 'M24,40V34H116V40')}
  ${no(70, 20, .6)}`);
P['Service Type'] = svg(`
  ${hang}${cables('hl fill-hl', [[36, 68.5, 8], [40.7, 60.4, 5]])}${pa('wall heavy', trayU)}
  ${bolt(70, 26, 1.6, 'hl fill-hl', .6)}`);
P.OB_Raceway_Type = svg(`
  ${ci('fill-hl a-pop', 34, 50, 20, .3)}${ci('surf', 34, 50, 17.5)}${ci('hl a-fade', 34, 50, 20, .3)}${ci('hl thin a-fade', 34, 50, 17.5, .3)}
  ${ci('thin sunk', 28, 46, 5)}${ci('thin sunk', 40, 46, 5)}${ci('thin sunk', 34, 56.4, 5)}
  ${re('wall surf', 68, 42, 86, 16)}${pa('surf', 'M152,40h6v20h-6z')}${pa('thin', 'M154,42q-3,4 0,8t0,8')}
  ${re('wall surf', 98, 38, 26, 24, null, 2)}${pa('wall', 'M105,38v-5M102,33h6M117,38v-5M114,33h6')}${pa('thin', 'M111,38V62')}
  ${T(80, 96, 'EMT', 1.0)}`);

/* =====================================================================
   GENERATOR SET
   ===================================================================== */
function gen(o = {}) {
  return `
  ${grd(98)}
  ${re((o.tank ? 'hl surf' : 'wall surf'), 18, 82, 124, 16)}${o.tank ? re('fill-hl a-growx o-l', 19, 87, 122, 10.2, .4) + pa('hl thin', 'M19,87H141') : ''}
  ${re('wall surf', 34, 42, 50, 40)}${re('wall surf', 22, 38, 12, 44)}${pa('thin', 'M26,42V78M30,42V78')}
  ${pa('thin', 'M40,50H78M40,58H78M44,66h6M56,66h6M68,66h6')}${pa('wall', 'M62,42V26H84')}${pa('thin', 'M84,23v6')}
  ${re((o.alt ? 'hl fill-hl' : 'wall surf'), 88, 50, 36, 32, null, 5)}${pa('wall', 'M84,66H88')}${re('wall surf', 98, 38, 18, 12, null, 1)}
  ${o.post || ''}`;
}
P.OB_Generator_FuelTankCapacity = svg(gen({ tank: 1, post: pa('hl thin', 'M132,82V74h6') + T(130, 28, '1800 L', 1.2) }));
P.OB_Generator_OutputRated = svg(gen({ post: dr('hl', 'M116,44H156', .3) + arrow(134, 44, 156, 44, 'hl', .6) + bolt(138, 28, 1, 'hl fill-hl', .8) + T(128, 16, '500 kW', 1.2) }));
P.OB_Generator_Efficiency = svg(gen({ alt: 1, post: arrow(66, 72, 94, 72, 'thin', .3) + dr('hl', 'M116,44H156', .5) + arrow(134, 44, 156, 44, 'hl', .8) + wavy(106, 34, 106, 16, 'fire thin', 1.0) + T(138, 28, '94 %', 1.3) }));

/* =====================================================================
   SWITCHBOARDS AND PANELBOARDS (elevation, cover off)
   ===================================================================== */
function panel(o = {}) {
  const b = o.brk ? 'hl fill-hl a-fade' : 'thin';
  const bars = o.bars3 ? [72, 80, 88] : [77, 80, 83];
  return `
  ${o.pre || ''}
  ${re((o.box ? 'hl fill-hl' : 'wall surf'), 48, 8, 64, 98, null, 2)}
  ${pa('wall', 'M80,2V8')}
  ${o.plain ? '' : re((o.main ? 'hl fill-hl' : 'wall surf'), 68, 13, 24, 12, null, 1) + pa((o.main ? 'hl thin' : 'thin'), 'M80,16v6')}
  ${o.plain ? '' : bars.map((x, i) => (o.bus ? dr('hl', `M${x},25V100`, .3 + i * .15) : pa('wall', `M${x},25V100`))).join('')}
  ${o.plain ? '' : Array.from({ length: 9 }, (_, i) => re(b, 53, 30 + i * 8, o.bars3 ? 15 : 20, 6, .2 + i * .07) + re(b, o.bars3 ? 92 : 87, 30 + i * 8, o.bars3 ? 15 : 20, 6, .25 + i * .07)).join('')}
  ${o.post || ''}`;
}
P['Max #1 Pole Breakers'] = svg(panel({ brk: 1, post: tok(38, 36.5, '1', 'mut', .3, 'a-fade') + tok(122, 36.5, '2', 'mut', .3, 'a-fade') + tok(34, 100.5, '41', 'mut', .9, 'a-fade') + T(126, 100.5, '42', 1.1) }));
P['MCB Rating'] = svg(panel({ main: 1, post: dr('ext', 'M92,19H112', .5) + T(136, 22.3, '225 A', .9) }));
P.Mains = svg(panel({ bus: 1, post: dr('hl', 'M80,0V13', .1) + T(136, 60, '400 A', 1.0) }));
P['Number of Poles'] = svg(panel({ bus: 1, bars3: 1, post: pa('hl thin', 'M72,2V8M88,2V8') + tok(24, 40, '1', 'mut', .4, 'a-fade') + tok(24, 60, '2', 'mut', .55, 'a-fade') + T(24, 80, '3', .7) + pa('ext a-fade', 'M30,37H72M30,57H80M30,77H88', .4) + ci('fill-acc', 72, 37, 1.8) + ci('fill-acc', 80, 57, 1.8) + ci('fill-acc', 88, 77, 1.8) }));
P['Short Circuit Rating'] = svg(panel({
  box: 1,
  post: bolt(80, 58, 2.6, 'fire fill-fire', .5, 'a-flash') + waves(80, 58, [16, 22], 0, 30, 'fire thin', .8) + waves(80, 58, [16, 22], 180, 30, 'fire thin', .8) + T(136, 60, '42 kA', 1.2)
}));
P.Enclosure = svg(panel({
  box: 1, plain: 1,
  post: re('hl', 53, 13, 54, 88, null, 1) + ci('hl', 100, 57, 2.5) + pa('thin', 'M53,24h3M53,86h3') + pa('thin dash', 'M12,50H40M12,64H40') + pa('thin', 'M36,47l4,3l-4,3M36,61l4,3l-4,3') +
    ci('thin', 22, 34, 1)+ ci('thin', 30, 28, 1) + ci('thin', 16, 76, 1) + ci('thin', 30, 80, 1) + T(137, 60, '1 / IP20', 1.0, 'hl sm')
}));
P['Voltage / Distribution System'] = svg(`
  ${re('wall surf', 110, 14, 40, 84, null, 2)}${re('thin', 122, 20, 16, 9, null, 1)}${Array.from({ length: 6 }, (_, i) => re('thin', 115, 36 + i * 9, 12, 6) + re('thin', 133, 36 + i * 9, 12, 6)).join('')}
  ${pa('wall heavy', 'M6,36H110M6,56H110M6,76H110')}
  ${dimV(60, 36, 56, { d: .3 })}${T(34, 49.5, '600 V', .9)}
  ${pa('thin dash', 'M86,56V76')}`);
P.OB_Panelboard_Main = svg(`
  ${pa('wall', 'M4,50H34')}${bolt(14, 38, .8, 'thin')}${arrow(6, 50, 30, 50, 'thin', .1)}
  ${re('wall surf', 34, 22, 30, 56, null, 2)}${re('wall surf', 42, 27, 14, 8, null, 1)}${Array.from({ length: 4 }, (_, i) => re('thin', 38, 42 + i * 8, 9, 5) + re('thin', 51, 42 + i * 8, 9, 5)).join('')}
  ${dr('wall', 'M64,50H96', .4)}
  ${re('hl fill-hl a-pop', 96, 22, 30, 56, .6, 2)}${Array.from({ length: 6 }, (_, i) => re('hl thin', 100, 28 + i * 8, 9, 5) + re('hl thin', 113, 28 + i * 8, 9, 5)).join('')}
  ${no(111, 96, 1.1)}`);

/* =====================================================================
   COMMUNICATION, DATA AND SECURITY DEVICES
   ===================================================================== */
const cam = (x, y) => pa('wall', `M${x - 14},${y - 18}V${y - 6}H${x - 4}`) + re('wall surf', x - 6, y - 10, 26, 13, null, 2) + re('wall surf', x + 20, y - 7.5, 5, 8) + ci('thin', x + 2, y - 3.5, 2);
const sw = (x, y, hlPort, k = 8) => re('wall surf', x, y, k * 8 + 6, 18, null, 2) + Array.from({ length: k }, (_, i) => re(i === hlPort ? 'hl fill-hl a-flash' : 'thin', x + 4 + i * 8, y + 5, 6, 6, i === hlPort ? .9 : null)).join('');
P.OB_CommunicationDevice_NetworkReference = svg(`
  ${pa('wall', 'M4,12H60')}${cam(28, 30)}
  ${sw(78, 58, 5)}
  ${dr('hl', 'M22,33V50C22,84 125,96 125,69', .3)}
  ${T(112, 46, 'SW-2A / 14', 1.3)}`);
P.OB_CommunicationDevice_PowerSource = svg(`
  ${pa('wall', 'M4,12H60')}${cam(28, 30)}
  ${sw(78, 58, 2)}
  ${dr('hl', 'M22,33V50C22,84 101,96 101,69', .3)}
  ${bolt(54, 80, 1, 'hl fill-hl', .9)}${pa('hl thin a-fade', 'M64,96l3,-3l3,3l3,-3l3,3', 1.0)}
  ${T(112, 46, 'PoE+', 1.3)}`);
P.OB_CommunicationDevice_SecurityZone = svg(`
  ${re('fill-hl a-growx o-l', 76, 18, 66, 76, .3)}
  ${re('wall heavy', 18, 18, 124, 76)}
  ${pa('wall heavy', 'M76,18V48M76,64V94')}${pa('thin', 'M76,64H60')}${pa('thin', arc(76, 64, 16, 180, 270))}
  ${pa('wall', 'M40,94v8M56,94v8')}
  ${re('hl a-fade', 76, 18, 66, 76, .5)}
  ${re('fill-acc a-pop', 70, 40, 4, 7, .9, 1)}${waves(70, 43.5, [5, 8], 180, 40, 'hl thin', 1.0)}
  ${tok(44, 40, 'A', 'mut bare', .2, 'a-fade')}${T(110, 60, 'B', 1.1, 'hl bare')}`);
P.OB_CommunicationDevice_VideoResolution = svg(`
  ${re('fill-hl a-fade', 26, 34, 96, 54, .2)}
  ${pa('thin', 'M26,74L52,52L70,66L88,46L122,76')}${ci('thin', 44, 46, 4)}
  ${pa('hl thin', Array.from({ length: 5 }, (_, i) => `M${98 + i * 6},64V88`).join('') + Array.from({ length: 4 }, (_, i) => `M98,${64 + i * 6}H122`).join(''))}
  ${re('hl a-fade', 26, 34, 96, 54, .2)}
  ${dimH(26, 122, 20, { ext1: [32, 15], ext2: [32, 15], text: '3840', ty: 14, d: .4 })}
  ${dimV(134, 34, 88, { ext1: [124, 139], ext2: [124, 139], d: 1.0 })}${T(140, 104, '2160', 1.5)}`);

/* =====================================================================
   OVERHEAD CONTACT SYSTEM (cross-section of the track at a support)
   ===================================================================== */
function ocs(o = {}) {
  const pt = o.top || 12;
  return `
  ${o.pre || ''}
  ${pa('thin', 'M40,98H154')}${re('thin', 68, 93, 58, 3)}${re('solid', 79, 88, 3.5, 5)}${re('solid', 111.5, 88, 3.5, 5)}
  ${pa('thin dash', 'M97,60V100')}
  ${cut(17, 96, 15, 10, 4)}${re((o.pole ? 'hl fill-hl' : 'wall surf'), 22, pt, 5, 96 - pt)}
  ${pa('wall', 'M27,30L94,24M27,62L94,26M62,43H100M100,43L97,52')}${pa('thin', 'M31,29.6l5,-.5M31,60l5,-2.5M33,26.5v6M34,56.5v6')}
  ${pa('thin', 'M94,26L97,52')}
  ${ci((o.mes ? 'fill-acc' : 'solid'), 94, 24, 2)}${ci((o.con ? 'fill-acc' : 'solid'), 97, 53, 2)}
  ${o.post || ''}`;
}
P.OB_Catenary_ContactWireHeight = svg(ocs({ con: 1, post: dimV(140, 53, 88, { ext1: [101, 145], ext2: [117, 145], d: .3 }) + T(124, 74, '5600', 1.0) }));
P.OB_Catenary_SystemHeight = svg(ocs({ con: 1, mes: 1, post: dimV(120, 24, 53, { ext1: [98, 125], ext2: [101, 125], text: '1200', d: .3 }) }));
P.OB_Catenary_PoleHeight = svg(ocs({ pole: 1, post: dimV(10, 12, 96, { ext1: [5, 21], ext2: [5, 16], d: .3 }) + T(52, 80, '9.0 m', 1.0) }));
P.OB_Catenary_ElectricalClearance = svg(ocs({
  top: 20, mes: 1, con: 1,
  pre: cut(40, 0, 116, 8, 6),
  post: ci('hl thin dash a-pop', 94, 24, 16, .3) + dimV(94, 8, 22, { d: .6 }) + T(132, 22, '250', 1.2)
}));
P.OB_OverheadLine_SpanLength = svg(`
  ${pa('wall', 'M4,96H156')}${pa('thin', 'M4,99H156')}
  ${re('wall surf', 22, 16, 4, 80)}${re('wall surf', 134, 16, 4, 80)}
  ${pa('wall', 'M26,24H36M26,46H36M26,46L36,24M138,24H148M138,46H148M138,46L148,24')}
  ${pa('wall', 'M4,30Q20,26 36,24Q92,58 148,24Q154,25 158,26')}${pa('wall', 'M4,48H158')}
  ${pa('thin', 'M50,31.5V48M64,37V48M78,40V48M92,41V48M106,40V48M120,37V48M134,31.5V48'.replace('M134,31.5V48', ''))}
  ${dimH(24, 136, 72, { ext1: [56, 77], ext2: [56, 77], text: '55 m', d: .3 })}`);
P.OB_Catenary_Stagger = svg(`
  ${pa('thin', Array.from({ length: 12 }, (_, i) => `M${12 + i * 12.4},34V78`).join(''))}
  ${pa('wall heavy', 'M4,40H156M4,72H156')}${pa('thin dash', 'M4,56H156')}
  ${re('solid', 37, 10, 6, 6)}${re('solid', 117, 96, 6, 6)}${pa('wall', 'M40,16V45M120,96V67')}
  ${dr('hl', 'M0,61L40,45L120,67L160,56', .3)}${ci('fill-acc', 40, 45, 2)}${ci('fill-acc', 120, 67, 2)}
  ${dimV(40, 45, 56, { d: .8 })}${T(22, 28, '200', 1.3)}${pa('ext a-fade', 'M28,31L37,48', 1.3)}`);

/* =====================================================================
   AIRPORT
   ===================================================================== */
P.OB_BaggageSystem_ControlZone = svg(`
  ${grd(98)}
  ${re('fill-hl a-growx o-l', 44, 40, 112, 36, .5)}${pa('hl thin dash a-fade', 'M44,40V76', .5)}
  ${re('wall surf', 40, 58, 120, 9, null, 4.5)}${ci('thin', 45, 62.5, 2.5)}${ci('thin', 80, 62.5, 2.5)}${ci('thin', 116, 62.5, 2.5)}${ci('thin', 152, 62.5, 2.5)}
  ${pa('wall', 'M52,67V98M110,67V98M148,67V98')}
  ${re('wall surf', 88, 42, 26, 16, null, 3)}${pa('thin', 'M96,42v-3h10v3')}
  ${re('wall surf', 62, 72, 16, 10, null, 2)}${pa('thin', 'M70,72V67')}
  ${re('hl fill-hl a-pop', 8, 44, 22, 54, .2, 1.5)}${pa('hl thin', 'M12,50h14M12,55h14')}${ci('hl thin', 19, 66, 3)}
  ${dr('hl', 'M30,86H70V82', .7)}
  ${T(94, 24, 'MCP-04', 1.2)}${pa('ext a-fade', 'M74,27L24,43', 1.2)}`);
function bridge(o = {}) {
  return `
  ${grd(100)}
  ${cut(4, 14, 10, 86, 5)}
  ${pa('wall surf', 'M14,36L96,42V58L14,52Z')}${pa('thin', 'M14,40L96,46M36,37.6V53.6M58,39.2V55.2M80,40.8V56.8')}
  ${re('wall surf', 96, 38, 16, 24, null, 2)}${pa('wall', 'M112,42l6,3v12l-6,3')}
  ${pa('wall', 'M76,57V92M88,58V92M70,92H94')}${ci('wall surf', 74, 95.5, 4)}${ci('wall surf', 90, 95.5, 4)}
  ${pa('wall', 'M160,36C140,36 124,42 119,54C124,62 140,68 160,69')}${pa('thin', 'M132,46h10l4,5h-16z')}${pa('wall', 'M146,69V92')}${ci('wall surf', 146, 95, 4.5)}
  ${o.post || ''}`;
}
P.OB_BoardingBridge_GroundPower400Hz = svg(bridge({
  post: re('hl fill-hl a-pop', 96, 64, 18, 11, .3, 1.5) + bolt(105, 69.5, .55, 'hl', .5) + dr('hl', 'M114,70C126,70 124,86 134,82C140,79.5 138,70 140,66.5', .6) + ci('fill-acc', 140, 66, 1.8) + T(40, 76, '400 Hz', 1.1) + check(134, 16, 1.4)
}));
P.OB_BoardingBridge_PreconditionedAir = svg(bridge({
  post: re('hl fill-hl a-pop', 28, 56, 26, 13, .3, 1.5) + snow(41, 62.5, 4.5, 'hl thin', .5) +
    dr('hl', 'M54,60C70,62 60,84 84,86C110,88 128,84 138,69', .6) + dr('hl', 'M54,65C66,67 58,89 84,91C112,93 134,88 143,69.5', .6) + arrow(96, 88.8, 116, 87.6, 'hl thin', 1.1) + check(134, 16, 1.4)
}));

/* =====================================================================
   SUBSTATION — power transformer (elevation)
   ===================================================================== */
function ptx(o = {}) {
  const f = o.liquid ? 'hl fill-hl' : 'wall surf';
  return `
  ${o.pre || ''}
  ${grd(96)}${re('thin', 38, 92, 100, 4)}
  ${re(f, 46, 46, 60, 46)}${pa('wall', 'M46,52H106')}
  ${re((o.rad ? 'hl fill-hl' : f), 110, 52, 28, 36)}${pa((o.rad ? 'hl thin' : 'thin'), 'M115,52V88M120,52V88M125,52V88M130,52V88M134,52V88')}${pa('wall', 'M106,56H110M106,84H110')}
  ${re(f, 112, 26, 30, 11, null, 5.5)}${pa('wall', 'M118,37V46H106M136,37V52')}
  ${[52, 62, 72].map(x => insul(x, 16, 46, 4, o.hv ? 'hl' : 'wall') + ci(o.hv ? 'fill-acc' : 'solid', x, 14, 1.8)).join('')}
  ${[86, 92, 98].map(x => insul(x, 37, 46, 3, o.lv ? 'hl' : 'wall') + ci(o.lv ? 'fill-acc' : 'solid', x, 35.5, 1.5)).join('')}
  ${o.fans ? ci(o.fans + ' surf', 118, 80, 5) + ci(o.fans + ' surf', 130, 80, 5) + pa(o.fans + ' thin', 'M115,80h6M118,77v6M127,80h6M130,77v6') : ''}
  ${o.post || ''}`;
}
P.OB_PowerTransformer_CoolingClass = svg(ptx({ rad: 1, fans: 'hl', post: arrow(150, 82, 140, 82, 'hl thin', .6, 'a-fade') + wavy(144, 72, 148, 46, 'hl thin', .9) + T(80, 108.5, 'ONAN/ONAF', 1.2) }));
P.OB_PowerTransformer_PowerRatedByCoolingMode = svg(ptx({
  fans: 'wall',
  post: pa('thin', 'M6,88H40') + [[9, 16], [19, 22], [29, 28]].map(([x, h], i) => re('fill-acc a-growy o-b', x, 88 - h, 8, h, .4 + i * .25)).join('') + T(80, 108.5, '60/80/100 MVA', 1.3)
}));
P.OB_PowerTransformer_InsulatingLiquidVolume = svg(ptx({ liquid: 1, post: pa('thin dash', 'M30,96V104H146V96') + drop(24, 62, 1.6) + T(130, 16, '45000 L', 1.2) }));
P.OB_PowerTransformer_WindingVoltages = svg(ptx({ hv: 1, lv: 1, post: tok(30, 22, '315', 'hl', 1.0) + pa('ext a-fade', 'M40,18H48', 1.0) + T(80, 108.5, '315 / 25 kV', 1.3) }));
P.OB_Element_VoltageRatedMax = svg(ptx({
  hv: 1,
  post: pa('thin', 'M22,18V86M18,86h8') + dr('hl', 'M22,86V24', .4) + pa('hl a-fade', 'M16,24H28', .9) + pa('thin', 'M18,30h8') + pa('ext a-fade', 'M28,24C38,24 40,16 48,15', .9) + T(130, 16, '≤ 330 kV', 1.3)
}));
P.OB_Element_VoltageSystemNominal = svg(ptx({
  post: dr('hl', 'M0,10H52V14', .3) + pa('hl thin', 'M6,10v-1.5M4,10') + dr('hl thin', 'M8,30q4,-10 8,0t8,0q4,-10 8,0t8,0', .7) + T(24, 50, '315 kV', 1.2)
}));
P.OB_HVEquipment_BasicInsulationLevel = svg(ptx({
  hv: 1,
  post: `<path class="wall surf" d="M12,17a5,5 0 0 1 2,-9.6a7,7 0 0 1 13,-1a6,6 0 0 1 5,10.6z"/>` + bolt(34, 26, 1.7, 'fire fill-fire', .3, 'a-flash') + dr('fire', 'M39,36L50,15', .5) +
    pa('thin', 'M6,84H40M8,86V58') + dr('hl', 'M8,84L11,62C18,66 28,76 40,80', .9) + T(130, 16, '1050 kV', 1.4)
}));
P.OB_PowerTransformer_SwitchingImpulseLevel = svg(ptx({
  hv: 1,
  post: pa('wall', 'M0,10H14M32,10H52V13') + `<path class="wall a-swing o-l" style="--rot:22deg;--d:.2s" d="M14,10L31,2"/>` + ci('solid', 14, 10, 1.6) + ci('solid', 32, 10, 1.6) +
    pa('fire thin a-flash', 'M26,8l3,-4M30,12l4,2M24,13l1,4', .7) + pa('thin', 'M6,84H40M8,86V58') + dr('hl', 'M8,84C12,60 18,60 22,66C28,74 34,80 40,82', .9) + T(130, 16, '850 kV', 1.4)
}));
P.OB_PowerTransformer_TapChanger = svg(ptx({
  post: re('hl fill-hl a-pop', 30, 54, 16, 32, .3, 1) + ci('hl', 38, 64, 4) + pa('hl thin', 'M38,64l2.5,-3') + pa('hl thin', 'M38,86v6M34,92h8') +
    pa('thin', coilL(66, 58, 5, 3, 0)) + pa('hl thin a-fade', 'M46,64H60M63,61h-3v12h3M63,67h-3M63,73h-3', .7) + T(20, 44, '±16', 1.1)
}));

/* =====================================================================
   SUBSTATION — live-tank circuit breaker (elevation)
   ===================================================================== */
function cb(o = {}) {
  const g = o.gas ? 'hl' : 'wall';
  return `
  ${grd(98)}
  ${pa('wall', 'M44,98V72M76,98V72M40,72H80')}${pa('thin', 'M44,96L76,74M76,96L44,74')}
  ${re((o.mech ? 'hl fill-hl' : 'wall surf'), 50, 76, 20, 16, null, 1)}${o.mech ? '' : pa('thin', 'M54,80h12')}
  ${o.gas ? re('fill-hl a-growy o-b', 57, 12, 6, 60, .3) : ''}
  ${insul(60, 42, 72, 6, g)}${insul(60, 12, 40, 6, g)}
  ${re('wall surf', 55, 39.5, 10, 3)}${re('wall surf', 56, 9, 8, 3)}
  ${pa((o.path ? 'hl' : 'wall'), 'M22,41H55M64,10.5H100')}
  ${o.post || ''}`;
}
const sf6 = (x, y, d) => `<text class="tok hl a-pop" x="${x}" y="${y}"${D(d)}>SF<tspan class="sub" dy="2">6</tspan></text>`;
const gasdots = [[59, 20], [61.5, 28], [58.5, 34], [61, 50], [59, 58], [61.5, 66]].map(([x, y], i) => ci('fill-acc a-fade', x, y, 1, .5 + i * .08)).join('');
P.OB_HVEquipment_InsulatingMedium = svg(cb({ gas: 1, post: gasdots + pa('ext a-fade', 'M68,30H98', 1.0) + sf6(114, 33.3, 1.2) }));
P.OB_HVEquipment_InsulatingGasMass = svg(cb({
  gas: 1,
  post: gasdots + re('wall surf', 110, 60, 12, 38, null, 5) + pa('wall', 'M114,60v-4h4v4') + dr('hl thin', 'M116,56V48C116,40 96,52 66,50', .8) + pa('thin', 'M104,98H128') + T(126, 34, '42 kg', 1.2)
}));
P.OB_Substation_VoltageControl = svg(cb({ mech: 1, post: dr('hl thin', 'M70,84H96V98', .5) + T(120, 80, '129 V', 1.0) + `<g class="a-fade"${D(1.2)}>${dcg(115.5, 86)}</g>` }));
P.OB_Switchgear_OperatingMechanism = svg(cb({
  mech: 1,
  post: dr('ext', 'M70,76L92,46', .4) + dr('ext', 'M70,92L92,96', .4) + re('wall surf a-pop o-l', 92, 46, 62, 50, .6, 2.5) +
    dr('hl', 'M102,58h6l2,-5l4,10l4,-10l4,10l4,-10l4,10l4,-10l2,5h6', 1.0) + pa('wall', 'M102,52v12M144,52v12') +
    ci('thin', 112, 82, 7) + pa('thin', 'M108.5,84.5v-5l3.5,3l3.5,-3v5') + ci('thin', 132, 82, 5) + pa('thin', 'M119,82h8M132,77V64')
}));
P.OB_Switchgear_CurrentContinuousRated = svg(cb({
  path: 1,
  post: dr('hl', 'M22,41H60V10.5H100', .3) + arrow(4, 41, 30, 41, 'hl', .3) + arrow(84, 10.5, 110, 10.5, 'hl', .9) + T(120, 40, '3150 A', 1.2)
}));
const zoom = (body, d = .5) => dr('ext', 'M64,14L100,10', .3) + dr('ext', 'M64,38L100,62', .3) + re('wall surf a-pop o-l', 100, 10, 52, 52, d, 2.5) + body;
P.OB_Switchgear_CurrentBreakingShortCircuitRated = svg(cb({
  post: zoom(re('wall heavy surf', 122, 14, 8, 14) + re('wall heavy surf', 122, 44, 8, 14) + pa('thin', 'M118,28h16M118,44h16') +
    `<path class="fire a-flash" d="M126,28l-3,4l5,3l-5,4l3,5"${D(1.0)}/>` + waves(126, 36, [8, 12], 0, 30, 'fire thin', 1.2) + waves(126, 36, [8, 12], 180, 30, 'fire thin', 1.2)) + T(126, 80, '50 kA', 1.5)
}));
P.OB_HVEquipment_CurrentWithstandShortTimeRated = svg(cb({
  path: 1,
  post: zoom(re('wall heavy surf', 108, 30, 22, 8) + re('wall heavy surf', 122, 27, 22, 14, null, 2) + dr('hl', 'M104,34H148', .9) + pa('hl a-fade', 'M144,31l4,3l-4,3', 1.2) +
    ci('thin', 126, 50, 6) + pa('thin', 'M126,50V46.5M126,50h2.5M124,42.5h4')) + T(126, 80, '50 kA', 1.5)
}));
P.OB_Substation_SingleLineDiagramReference = svg(`
  ${pa('wall heavy', 'M10,18H150')}${pa('wall', 'M70,18V34M70,46V54M70,68V100')}${ci('solid', 70, 18, 2)}
  ${pa('wall', 'M70,46L62,34')}${pa('thin', 'M67,34h6')}
  ${re('hl fill-hl a-pop', 63, 54, 14, 14, .3)}
  ${ci('thin', 70, 82, 4)}${ci('thin', 70, 87, 4)}
  ${pa('wall', 'M67,96L70,101L73,96')}
  ${dr('ext', 'M77,61H96', .6)}${T(116, 64.3, '52-3', 1.0)}`);
// three phases on a steel support, front elevation
const post3 = (xs, o = {}) => grd(98) + pa('wall', 'M24,98V78M136,98V78M18,78H142') + pa('thin', 'M18,82H142') +
  xs.map((x, i) => insul(x, 36, 78, 6, o.hl === i ? 'hl' : 'wall') + ci(o.hl === i ? 'hl fill-hl' : 'wall surf', x, 31, 5)).join('');
P.OB_HVEquipment_PhaseSpacing = svg(`
  ${post3([36, 80, 124])}
  ${pa('thin dash', 'M36,20V40M80,20V40')}
  ${dimH(36, 80, 14, { ext1: [26, 9], ext2: [26, 9], text: '4500', tx: 112, ty: 17.3, d: .3 })}`);
P.OB_Conductor_Phase = svg(`
  ${post3([36, 80, 124], { hl: 0 })}
  ${T(36, 18, 'A', .5)}${tok(80, 18, 'B', 'mut', .2, 'a-fade')}${tok(124, 18, 'C', 'mut', .2, 'a-fade')}`);
P.OB_HVEquipment_ClearancePhaseGround = svg(`
  ${grd(98)}
  ${pa('wall', 'M40,98V74M64,98V74M36,74H68')}${insul(52, 38, 74, 6)}
  ${pa('wall heavy', 'M30,33H74')}${ci('fill-acc', 74, 33, 2.4)}
  ${re('wall surf', 126, 12, 7, 86)}${pa('thin', 'M126,20l7,8M126,36l7,8M126,52l7,8M126,68l7,8M126,84l7,8M133,20l-7,8M133,36l-7,8M133,52l-7,8M133,68l-7,8M133,84l-7,8')}
  ${pa('wall', 'M133,90H144')}${gnd(144, 90, 'wall')}
  ${ci('hl thin dash a-pop', 74, 33, 52, .2).replace('<circle', '<path').replace(/cx="74" cy="33" r="52"/, `d="${arc(74, 33, 52, -40, 40)}"`)}
  ${dimH(76.4, 126, 33, { text: '2100', ty: 27, d: .5 })}`);
// instrument transformer (current transformer symbol on a conductor)
const ct = (o = {}) => `
  ${pa('wall heavy', 'M8,34H152')}
  ${ci((o.core ? 'hl' : 'wall') + ' surf', 60, 34, 12)}${pa('wall heavy', 'M46,34H74')}
  ${pa((o.sec ? 'hl' : 'wall'), 'M54,45V72H98M66,45V60H98')}
  ${re('wall surf', 98, 52, 30, 28, null, 2)}${pa('thin', arc(113, 74, 12, 215, 325))}${pa((o.sec ? 'hl' : 'wall'), 'M113,74L119,63')}${ci('solid', 113, 74, 1.4)}
  ${pa('wall', 'M54,72V84')}${gnd(54, 84)}
  ${o.post || ''}`;
P.OB_InstrumentTransformer_AccuracyClass = svg(ct({ sec: 1, post: re('hl thin dash a-fade', 94, 48, 38, 36, .6, 3) + T(118, 100, '0.3B1.8', 1.1) }));
P.OB_InstrumentTransformer_TransformationRatio = svg(ct({ core: 1, sec: 1, post: arrow(96, 34, 146, 34, 'hl', .3) + pa('hl a-fade', 'M96,31V37', .3) + arrow(72, 66, 90, 66, 'hl thin', .9) + T(124, 22, '2000', .7) + T(80, 99, '5', 1.2) + T(124, 104, '2000:5', 1.5) }));
P.OB_SurgeArrester_VoltageOperatingContinuousMax = svg(`
  ${grd(98)}
  ${pa('wall heavy', 'M8,14H152')}${pa('wall', 'M60,14V22')}
  ${pa('thin', 'M48,24a12,4 0 0 1 24,0')}
  ${re('fill-hl a-growy o-b', 56, 24, 8, 56, .3)}${insul(60, 24, 80, 8, 'hl')}
  ${pa('wall', 'M52,80H68M60,80V98M48,98V88M72,98V88M48,88H72')}${pa('wall', 'M72,92H84')}${gnd(84, 92, 'wall')}
  ${dr('hl thin', 'M92,48q4,-12 8,0t8,0q4,-12 8,0t8,0q4,-12 8,0t8,0', .7)}${pa('thin', 'M90,48H142')}
  ${T(116, 72, '209 kV', 1.2)}`);
P.OB_Conductor_Ampacity = svg(`
  ${grd(98)}${pa('wall', 'M34,98V84M46,98V84M114,98V84M126,98V84M30,84H50M110,84H130')}
  ${insul(40, 42, 84, 6)}${insul(120, 42, 84, 6)}
  ${re('fill-hl a-growx o-l', 4, 30, 152, 10, .3)}${re('wall', 4, 30, 152, 10)}${re('wall surf', 36, 38, 8, 4)}${re('wall surf', 116, 38, 8, 4)}
  ${arrow(12, 35, 62, 35, 'hl', .5)}${arrow(92, 35, 148, 35, 'hl', .8)}
  ${thermo(80, 22, 1.0, 'fire', 'fill-firec')}
  ${T(80, 66, '2000 A', 1.3)}`);
P.OB_Battery_Capacity = svg(`
  ${grd(98)}${pa('wall', 'M18,98V40M142,98V40M14,66H146M14,94H146')}
  ${[44, 72].map((y, r) => Array.from({ length: 7 }, (_, i) => { const x = 23 + i * 17; return re('fill-hl a-growy o-b', x, y + 6, 12, 16, .2 + (r * 7 + i) * .05) + re('wall', x, y, 12, 22, null, 1) + pa('thin', `M${x + 2.5},${y}v-2.5M${x + 9.5},${y}v-2.5`) + (i < 6 ? pa('wall', `M${x + 9.5},${y - 2.5}H${x + 19.5}`) : ''); }).join('')).join('')}
  ${pa('thin', 'M24,34h4M26,32v4M132,34h4')}
  ${T(80, 24, '400 Ah', 1.2)}`);
P.OB_Substation_BayDesignation = svg(`
  ${pa('wall heavy', 'M8,12H152M8,20H152')}
  ${[26, 62, 98, 134].map((x, i) => (i === 2 ? re('fill-hl a-growy o-t', x - 14, 8, 28, 82, .3) + re('hl thin dash a-fade', x - 14, 8, 28, 82, .3) : '') +
    pa('wall', `M${x},12V30M${x},40V46M${x},58V82`) + ci('solid', x, i % 2 ? 20 : 12, 1.8) + pa('wall', `M${x},40L${x - 6},30`) + re(i === 2 ? 'hl surf' : 'wall surf', x - 6, 46, 12, 12) + pa('wall', `M${x - 3},78L${x},83L${x + 3},78`)).join('')}
  ${tok(26, 104, '1', 'mut', .2, 'a-fade')}${tok(62, 104, '2', 'mut', .2, 'a-fade')}${T(98, 104, '3', .9)}${tok(134, 104, '4', 'mut', .2, 'a-fade')}`);

/* =====================================================================
   BURIED: grounding, cables, duct banks
   ===================================================================== */
const soil = (y) => pa('wall', `M6,${y}H154`) + pa('thin', `M14,${y}l-3,-5M17,${y}l0,-6M20,${y}l3,-5M130,${y}l-3,-5M133,${y}l0,-6M136,${y}l3,-5`) +
  [[20, 14], [44, 30], [30, 52], [140, 20], [128, 44], [146, 60], [16, 70], [54, 64]].filter(([x, dy]) => y + dy < 108).map(([x, dy]) => ci('thin', x, y + dy, .8)).join('');
P.OB_Element_DepthBurial = svg(`
  ${soil(30)}
  ${pa('thin dash', 'M48,30V72q0,6 6,6H98q6,0 6,-6V30')}
  ${pa('hl thin dash', 'M54,71H98')}
  ${ci('hl fill-hl a-pop', 76, 71, 5, .3)}
  ${dimV(118, 30, 71, { ext2: [83, 123], text: '500', d: .6 })}`);
P.OB_Grounding_ResistanceMeasured = svg(`
  ${soil(54)}
  ${re('wall surf', 60, 14, 40, 26, null, 2)}${re('fill-hl a-fade', 65, 19, 30, 11, .9, 1)}${T(80, 28, '0.4 Ω', 1.1, 'hl bare')}${ci('thin', 68, 35, 1.5)}${ci('thin', 80, 35, 1.5)}${ci('thin', 92, 35, 1.5)}
  ${dr('hl', 'M28,54V100', .2)}${pa('hl', 'M24,54h8')}
  ${dr('wall', 'M60,30H28V54', .4)}${dr('wall', 'M88,40V46H102V54', .5)}${dr('wall', 'M100,30H138V54', .6)}
  ${pa('wall', 'M102,54v12M138,54v12')}
  ${waves(28, 78, [12, 20, 28], 0, 50, 'hl thin', .8, .12)}`);
P.OB_Cable_Insulation = svg(`
  ${ci('wall surf', 54, 56, 40)}${ci('thin dash', 54, 56, 35)}
  ${ci('hl fill-hl a-pop', 54, 56, 31, .3)}
  ${ci('wall sunk', 54, 56, 14)}${[[54, 56], [54, 48], [54, 64], [47, 52], [61, 52], [47, 60], [61, 60]].map(([x, y]) => ci('thin', x, y, 4)).join('')}
  ${dr('ext', 'M76,46L108,34', .7)}${T(128, 34, 'XLPE', 1.0)}`);
P.OB_Conductor_TypeSize = svg(`
  ${ci('hl thin dash a-fade', 50, 52, 39, .5)}
  ${Array.from({ length: 18 }, (_, i) => { const a = i * 20 * Math.PI / 180; return ci('wall surf', n(50 + 30.5 * Math.cos(a)), n(52 + 30.5 * Math.sin(a)), 5.3); }).join('')}
  ${Array.from({ length: 12 }, (_, i) => { const a = (i * 30 + 15) * Math.PI / 180; return ci('wall surf', n(50 + 20 * Math.cos(a)), n(52 + 20 * Math.sin(a)), 5.2); }).join('')}
  ${Array.from({ length: 6 }, (_, i) => { const a = i * 60 * Math.PI / 180; return ci('solid', n(50 + 9.4 * Math.cos(a)), n(52 + 9.4 * Math.sin(a)), 4.7); }).join('')}${ci('solid', 50, 52, 4.7)}
  ${T(124, 56, 'ACSR', 1.0)}${T(124, 70, '1354', 1.2)}`);
P.OB_Circuit_Designation = svg(`
  ${re('wall surf', 6, 44, 24, 30, null, 2)}${pa('wall heavy', 'M12,50V68')}${pa('thin', 'M12,54h8M12,64h8')}
  ${re('wall surf', 130, 44, 24, 30, null, 2)}${pa('wall heavy', 'M148,50V68')}${pa('thin', 'M148,54h-8M148,64h-8')}
  ${dr('hl', 'M30,59H130', .3)}
  ${pa('thin', 'M56,54V64M52,54h8M104,54V64M100,54h8')}
  ${re('fill-hl a-pop', 54, 20, 52, 18, .8, 2)}${re('hl a-fade', 54, 20, 52, 18, .8, 2)}${pa('ext a-fade', 'M80,38V59', .8)}
  ${T(80, 32.5, 'L3013', 1.1, 'hl bare')}`);
function bank(o = {}) {
  let s = soil(16) + pa('thin dash', 'M34,16V104M126,16V104') + cut(44, 30, 72, 72, 6);
  let k = 0;
  for (const y of [44, 66, 88]) for (const x of [58, 80, 102]) { const spare = o.spare && o.spare.includes(k); s += ci(((o.all || spare) ? 'hl' : 'wall') + (spare ? ' fill-hl a-pop' : ' surf'), x, y, 8, spare ? .4 + k * .1 : null) + (o.cables && !spare ? ci('thin sunk', x, y, 4.5) : ''); k++; }
  return s + (o.post || '');
}
P.OB_DuctBank_DuctArrangement = svg(bank({ all: 1, post: dimH(72, 88, 44, { d: .5 }).replace(/M72,44H88/, 'M72,66H88').replace(/M69.4,46.6/, 'M69.4,68.6').replace(/M85.4,46.6/, 'M85.4,68.6') + T(141, 50, '3×3', .9) + T(141, 70, '⌀150', 1.2) }));
P.OB_DuctBank_SpareDuctCount = svg(bank({ cables: 1, spare: [2, 5], post: T(141, 58, '2', 1.2) }));

/* =====================================================================
   TRANSMISSION LINES
   ===================================================================== */
const span = (o = {}) => `
  ${grd(98)}
  ${twr(18, 98, 22, 9, [[28, 12]])}${twr(142, 98, 22, 9, [[28, 12]])}
  ${o.chord ? pa('thin dash', 'M18,30H142') : ''}
  ${pa((o.hl ? 'hl' : 'wall'), 'M0,36Q8,32 18,30Q80,110 142,30Q152,32 160,36')}
  ${o.post || ''}`;
P.OB_Conductor_ClearanceGroundMin = svg(span({ post: dimV(80, 70, 98, { text: '8.5 m', tcls: 'bare', d: .4 }) }));
P.OB_Conductor_SagDesign = svg(span({ chord: 1, hl: 1, post: dimV(80, 30, 70, { text: '14.2 m', d: .4 }) }));
P.OB_Tower_Height = svg(`
  ${grd(98)}${cut(36, 94, 12, 8, 4)}${cut(88, 94, 12, 8, 4)}
  ${twr(68, 94, 10, 26, [[18, 30], [34, 34], [50, 30]])}
  ${[18, 34, 50].map((y, i) => pa('thin', `M${68 - [30, 34, 30][i]},${y}v7M${68 + [30, 34, 30][i]},${y}v7`)).join('')}
  ${dimV(114, 10, 94, { ext1: [74, 119], ext2: [102, 119], text: '42.5 m', d: .3 })}`);
P.OB_Tower_LineAngle = svg(`
  ${pa('thin', 'M74,40V84')}
  ${pa('wall', 'M6,62H74')}${pa('thin dash', 'M74,62H154')}
  ${dr('wall', 'M74,62L148.2,45.5', .2)}
  ${re('solid', 70, 58, 8, 8)}
  ${dr('hl', arc(74, 62, 56, -12.5, 0), .6)}${pa('fill-hl a-fade', `M74,62L130,62A56,56 0 0 0 128.7,49.9Z`, .6)}
  ${T(124, 80, '12.5°', 1.2)}`);
P.OB_Conductor_CountPerPhase = svg(`
  ${cut(30, 6, 100, 8, 6)}
  ${insul(80, 14, 54, 6)}
  ${pa('wall surf', 'M80,54L62,70H98Z')}
  ${ci('hl fill-hl a-pop', 62, 76, 6, .3)}${ci('hl fill-hl a-pop', 98, 76, 6, .5)}${pa('thin', 'M68,76H92')}
  ${cnt(56, 104, 86, '2', .8)}`);
P.OB_Conductor_InsulatorString = svg(`
  ${cut(30, 4, 100, 8, 6)}${pa('wall', 'M80,12V16M80,88V93')}
  ${Array.from({ length: 18 }, (_, i) => `<path class="hl fill-hl a-fade" d="M73,${19 + i * 4}a7,2.2 0 0 1 14,0Z"${D(.2 + i * .04)}/>`).join('')}${pa('thin', 'M80,16V88')}
  ${ci('wall surf', 80, 97, 4)}
  ${dimV(100, 16, 88, { text: '18', d: 1.0 })}`);
const rowSec = (post) => `
  ${pa('wall', 'M4,86H156')}
  ${twr(80, 86, 12, 9, [[18, 22], [32, 26]])}${[[58, 25], [102, 25], [54, 39], [106, 39]].map(([x, y]) => ci('solid', x, y, 1.6)).join('')}
  ${[14, 148].map(x => pa('thin', `M${x},86V70`) + ci('thin surf', x, 60, 11) + ci('thin surf', x - 5, 66, 7) ).join('')}
  ${post}`;
P.OB_RightOfWay_Width = svg(rowSec(re('fill-hl a-growx', 28, 86.6, 104, 5, .3) + pa('lot', 'M28,6V96M132,6V96') + dimH(28, 132, 98, { text: '60 m', ty: 109, d: .5 })));
P.OB_RightOfWay_VegetationClass = svg(rowSec(pa('lot', 'M28,6V96M132,6V96') +
  [[40, 0], [52, .15], [104, .3], [116, .45], [64, .6], [96, .75]].map(([x, d]) => `<path class="hl fill-hl a-growy o-b" d="M${x - 6},86a3.5,4 0 0 1 3,-6.5a3.5,3.5 0 0 1 6,0a3.5,4 0 0 1 3,6.5Z"${D(.4 + d)}/>`).join('') +
  dr('hl thin dash', 'M28,74H132', 1.0) + pa('hl thin', 'M32,104H128M32,101v6M128,101v6')));
P.OB_ControlPanel_Function = svg(`
  ${re('wall surf', 10, 10, 50, 92, null, 2)}${re('thin', 16, 52, 38, 14, null, 1)}${re('thin', 16, 72, 38, 14, null, 1)}${pa('thin', 'M20,92h8M32,92h8M44,92h8')}
  ${re('hl fill-hl a-pop', 16, 18, 38, 26, .3, 1.5)}${T(35, 34.5, 'A', .7, 'hl bare')}
  ${pa('wall heavy', 'M124,4V34M124,48V108')}${re('wall surf', 117, 34, 14, 14)}${ci('wall surf', 124, 74, 6)}
  ${dr('thin dash', 'M118,74H80V38H54', .6)}${pa('thin', 'M59,35.5L54,38L59,40.5')}
  ${dr('hl dash', 'M54,24H90V41H117', 1.0)}${pa('hl a-fade', 'M112,38.5L117,41L112,43.5', 1.4)}`);

/* =====================================================================
   OUTPUT
   ===================================================================== */
const missing = params.filter(p => !P[p.name]).map(p => p.name);
const extra = Object.keys(P).filter(k => !params.some(p => p.name === k));
if (missing.length || extra.length) { console.error('MISSING', missing, 'EXTRA', extra); process.exit(1); }
const out = {}; for (const p of params) out[p.name] = P[p.name].trim();
fs.writeFileSync(path.join(__dirname, 'out-3.json'), JSON.stringify(out, null, 1));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = params.map((p, i) => `
  <article class="card" data-i="${i}">
    <div class="pair"><div class="pane"><span class="pi">${out[p.name]}</span></div><div class="pane" data-theme="dark"><span class="pi">${out[p.name]}</span></div></div>
    <footer><code>${i} · ${esc(p.name)}</code><span class="lbl">${esc(p.label)}</span><span class="ex">${esc(p.example)}${p.unit ? ' ' + esc(p.unit) : ''}</span></footer>
  </article>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview-3.html'), `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenBEP · parameter illustrations · share 3 (${params.length})</title>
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
code{font:600 11px var(--f-mono);grid-column:1/-1;overflow-wrap:anywhere}
.lbl{color:var(--muted);font-size:12px}.ex{font:11px var(--f-mono);color:var(--accent);text-align:right;max-width:170px}
</style>
<link rel="stylesheet" href="kit.css"><link rel="stylesheet" href="kit-3.css">
</head><body>
<h1>Parameter illustrations · share 3 · ${params.length} drawings</h1>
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
