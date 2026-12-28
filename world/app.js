// Map of the shared layers: MapLibre with OpenFreeMap tiles (OpenStreetMap data), no account, no cookies.
import * as maplibregl from './vendor/maplibre-gl.mjs';

const NAMES = ['Anyone', 'Fire and police', 'City and permits', 'Owner'];
const COLORS = ['#2563eb', '#dc2626', '#d97706', '#6b7280'];
const DETAIL = { MASS: 'simple volume only', SHAPE: 'shape only, no data', SHAPE_DATA: 'shape and shared data' };

const map = new maplibregl.Map({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/liberty',
  center: [-73.60195, 45.5623], zoom: 18.7, pitch: 60, bearing: -25,
  attributionControl: false,
});
const phone = matchMedia('(max-width: 640px)').matches;
map.addControl(new maplibregl.AttributionControl({ compact: true }), phone ? 'top-left' : 'bottom-right');
if (phone) map.setZoom(18.1);
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

let who = 0, feats = [], real = true;
const filterFor = w => ['all', ['<=', ['get', 'rank'], w], ['!=', ['get', 'detail'], 'MASS']];

map.on('load', async () => {
  // Real ground: open elevation tiles (Mapterhorn, terrarium encoding), as 3D terrain plus hill shading.
  map.addSource('dem', { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], tileSize: 512, encoding: 'terrarium', maxzoom: 15,
    attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>' });
  map.addSource('dem-shade', { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], tileSize: 512, encoding: 'terrarium', maxzoom: 15 });
  const firstSymbol = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
  map.addLayer({ id: 'hills', type: 'hillshade', source: 'dem-shade', paint: { 'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#5b6158' } }, firstSymbol);
  map.setTerrain({ source: 'dem', exaggeration: 1 });
  // Woods everywhere (OpenStreetMap, from the base map's own tiles) as a forest canopy: Mount Royal, parks, ravines.
  map.addLayer({ id: 'woods', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'landcover', minzoom: 11, maxzoom: 15.2,
    filter: ['==', ['get', 'class'], 'wood'],
    paint: { 'fill-extrusion-color': '#557f43', 'fill-extrusion-height': 15, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.82 } });
  // Every public tree in Montreal (City inventory), loaded by small cells around what is on screen.
  map.addSource('trees', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Trees: Ville de Montréal (CC BY 4.0)' });
  map.addLayer({ id: 'trees', type: 'fill-extrusion', source: 'trees', minzoom: 14.5,
    paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-opacity': 0.92 } });
  treesInit();
  map.setSky?.({ 'sky-color': '#cfe3f3', 'horizon-color': '#eef3f6', 'sky-horizon-blend': 0.6 });
  // Neighbouring buildings stay as quiet context.
  if (map.getLayer('building-3d')) map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.35);
  const data = await (await fetch('data/mtl-bibliotheque-saint-michel.geojson')).json();
  feats = data.features;
  map.addSource('bldg', { type: 'geojson', data });
  map.addLayer({ id: 'mass', type: 'fill-extrusion', source: 'bldg', filter: ['==', ['get', 'detail'], 'MASS'],
    paint: { 'fill-extrusion-color': '#9ca3af', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.25 } });
  const color = ['match', ['get', 'rank'], 0, COLORS[0], 1, COLORS[1], 2, COLORS[2], COLORS[3]];
  const glass = ['in', ['get', 'category'], ['literal', ['Windows', 'Doors']]];
  map.addLayer({ id: 'shell', type: 'fill-extrusion', source: 'bldg', filter: ['all', ['==', ['get', 'rank'], 0], ['!=', ['get', 'detail'], 'MASS'], ['!', glass], ['!=', ['get', 'category'], 'Roofs']],
    paint: { 'fill-extrusion-color': COLORS[0], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.85 } });
  map.addLayer({ id: 'parts', type: 'fill-extrusion', source: 'bldg', filter: ['all', filterFor(0), ['>', ['get', 'rank'], 0], ['!', glass]],
    paint: { 'fill-extrusion-color': color, 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.85 } });
  map.addLayer({ id: 'glass', type: 'fill-extrusion', source: 'bldg', filter: ['all', filterFor(0), glass],
    paint: { 'fill-extrusion-color': ['match', ['get', 'rank'], 0, '#93c5fd', 1, '#fca5a5', 2, '#fcd34d', '#d1d5db'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.95 } });
  map.addLayer({ id: 'roof', type: 'fill-extrusion', source: 'bldg', filter: ['all', filterFor(0), ['==', ['get', 'category'], 'Roofs']],
    paint: { 'fill-extrusion-color': COLORS[0], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.3 } });
  show(0);
  setReal(true);
  let tries = 0; const t = setInterval(() => { if (ground() || ++tries > 40) clearInterval(t); }, 750);
  if (phone) map.setPadding({ bottom: document.getElementById('panel').offsetHeight });
  map.on('click', ['parts', 'shell', 'glass', 'roof'], e => {
    const p = e.features[0].properties;
    new maplibregl.Popup().setLngLat(e.lngLat).setHTML(
      `<strong>${esc(p.label)}</strong><br>Open to: ${NAMES.slice(p.rank).join(', ')}<br>They get: ${DETAIL[p.detail]}`).addTo(map);
  });
  map.on('click', 'trees', e => {
    if (map.queryRenderedFeatures(e.point, { layers: ['parts', 'shell', 'glass', 'roof'] }).length) return;
    const p = e.features[0].properties;
    new maplibregl.Popup().setLngLat(e.lngLat).setHTML(
      p.wood ? `<strong>Woodland</strong><br>Stand-in tree: the City does not list trees inside its woods. Area from OpenStreetMap.` : `<strong>${esc(p.en || p.fr)}</strong> <i>${esc(p.latin)}</i><br>Trunk ${p.dhp} cm${p.planted ? `, planted ${p.planted}` : ''}<br>Height about ${p.h} m (estimated)`).addTo(map);
  });
  map.on('mouseenter', ['parts', 'shell', 'glass', 'roof'], () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', ['parts', 'shell', 'glass', 'roof'], () => map.getCanvas().style.cursor = '');
});

function show(w) {
  who = w;
  const glass = ['in', ['get', 'category'], ['literal', ['Windows', 'Doors']]];
  if (map.getLayer('parts')) {
    map.setFilter('parts', ['all', filterFor(w), ['>', ['get', 'rank'], 0], ['!', glass]]);
    // Looking inside: the public skin turns see-through.
    map.setPaintProperty('shell', 'fill-extrusion-opacity', w === 0 ? 0.85 : 0.25);
    map.setPaintProperty('glass', 'fill-extrusion-opacity', w === 0 ? 0.95 : 0.4);
    map.setLayoutProperty('roof', 'visibility', w === 0 ? 'visible' : 'none');
    map.setFilter('glass', ['all', filterFor(w), glass]);
    map.setFilter('roof', ['all', filterFor(w), ['==', ['get', 'category'], 'Roofs']]);
  }
  const n = feats.filter(f => f.properties.rank <= w && f.properties.detail !== 'MASS').length;
  document.getElementById('count').textContent = `${NAMES[w]}: ${n} parts of the model visible, plus the building's volume.`;
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

document.querySelectorAll('input[name=who]').forEach(r => r.addEventListener('change', () => show(+r.value)));
const panel = document.getElementById('panel'), hide = document.getElementById('hide');
hide.addEventListener('click', () => {
  const closed = panel.classList.toggle('closed');
  hide.textContent = closed ? 'Show panel' : 'Hide panel';
  hide.setAttribute('aria-expanded', String(!closed));
});

// Ground height under the building, read from the terrain.
function ground() {
  const h = map.queryTerrainElevation?.([-73.60195, 45.5623]);
  const el = document.getElementById('ground');
  if (!el || h == null || h < 1) return false;
  el.textContent = `Ground here: about ${Math.round(h / map.getTerrain().exaggeration)} m above sea level. The map uses real elevations, so the building sits on the ground at its true height.`;
  return true;
}
const HOME = { center: [-73.60195, 45.5623], zoom: phone ? 18.1 : 18.7, pitch: 60, bearing: -25 };
const HILLS = { center: phone ? [-73.592, 45.522] : [-73.596, 45.545], zoom: phone ? 12.4 : 13.4, pitch: 72, bearing: 192 };
let wide = false;
document.getElementById('view').addEventListener('click', e => {
  wide = !wide;
  map.flyTo({ ...(wide ? HILLS : HOME), duration: 2500, essential: true });
  e.currentTarget.textContent = wide ? 'Back to the building' : 'Zoom out to the hills';
});

// Realistic (natural ground colours, solid neighbour buildings) or plain map.
// The base map's own colours are kept so the plain map can come back exactly.
const REAL = { background: ['background-color', '#d9d6c7'], park: ['fill-color', '#a9c98f'], landcover_grass: ['fill-color', '#9fc483'],
  landcover_wood: ['fill-color', '#7fae6a'], landuse_residential: ['fill-color', '#dcd8ca'], landuse_pitch: ['fill-color', '#8fbf7a'],
  landuse_school: ['fill-color', '#d8d2bf'], building: ['fill-color', '#cfc8b8'] };
let plain = null;
function setReal(on) {
  real = on;
  if (!plain) plain = Object.fromEntries(Object.entries(REAL).filter(([id]) => map.getLayer(id)).map(([id, [k]]) => [id, map.getPaintProperty(id, k)]));
  for (const [id, [k, v]] of Object.entries(REAL)) if (map.getLayer(id)) map.setPaintProperty(id, k, on ? v : plain[id]);
  if (map.getLayer('hills')) map.setPaintProperty('hills', 'hillshade-exaggeration', on ? 0.35 : 0.5);
  if (map.getLayer('building-3d')) {
    map.setPaintProperty('building-3d', 'fill-extrusion-color', on ? '#e7e2d8' : '#d6d3cd');
    map.setPaintProperty('building-3d', 'fill-extrusion-opacity', on ? 0.9 : 0.35);
  }
  const b = document.getElementById('mode');
  b.textContent = on ? 'Plain map' : 'Realistic view';
  b.setAttribute('aria-pressed', String(on));
}
document.getElementById('mode').addEventListener('click', () => setReal(!real));

// ---- Trees: City of Montreal inventory, one small file per 0.01 degree cell (world/tools/make_tree_cells.py).
const CONIFER = /^(Pinus|Picea|Abies|Thuja|Larix|Tsuga|Juniperus|Taxus|Pseudotsuga|Metasequoia|Taxodium)/;
let cellList = null, species = null;
const cells = new Map();
async function treesInit() {
  [cellList, species] = await Promise.all([fetch('data/trees/cells.json').then(r => r.json()), fetch('data/trees/species.json').then(r => r.json())]);
  cellList = new Set(cellList);
  map.on('moveend', drawTrees);
  drawTrees();
}
function circle(lon, lat, r, n) {
  const kx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), ky = 1 / 110574, pts = [];
  for (let i = 0; i <= n; i++) { const a = 2 * Math.PI * (i % n) / n; pts.push([lon + r * Math.cos(a) * kx, lat + r * Math.sin(a) * ky]); }
  return { type: 'Polygon', coordinates: [pts] };
}
let drawing = 0;
async function drawTrees() {
  const src = map.getSource('trees');
  if (!src || !cellList) return;
  if (map.getZoom() < 14.5) { src.setData({ type: 'FeatureCollection', features: [] }); return; }
  const job = ++drawing;
  const c = map.getCenter(), b = map.getBounds();
  // Around the centre, at most about 1.2 km out, even when the camera looks to the horizon.
  const w = Math.max(b.getWest(), c.lng - 0.016), e = Math.min(b.getEast(), c.lng + 0.016);
  const s = Math.max(b.getSouth(), c.lat - 0.011), n = Math.min(b.getNorth(), c.lat + 0.011);
  const keys = [];
  for (let ix = Math.floor((w + 180) * 100); ix <= Math.floor((e + 180) * 100); ix++)
    for (let iy = Math.floor((s + 90) * 100); iy <= Math.floor((n + 90) * 100); iy++)
      if (cellList.has(`${ix}_${iy}`)) keys.push(`${ix}_${iy}`);
  await Promise.all(keys.filter(k => !cells.has(k)).map(k => fetch(`data/trees/${k}.json`).then(r => r.json()).then(d => cells.set(k, d.t)).catch(() => cells.set(k, []))));
  if (job !== drawing) return;
  const feats = [];
  for (const k of keys) {
    const [ix, iy] = k.split('_').map(Number);
    for (const [dx, dy, dhp, sp, year] of cells.get(k)) {
      const lon = ix / 100 - 180 + dx / 1e6, lat = iy / 100 - 90 + dy / 1e6;
      if (lon < w || lon > e || lat < s || lat > n) continue;
      const d = dhp > 0 ? dhp : 10, h = Math.min(22, Math.max(3, 2 + 0.3 * d)), r = Math.min(7, Math.max(1, 0.8 + 0.08 * d));
      const [latin, fr, en] = species[sp], con = CONIFER.test(latin);
      const props = { en, fr, latin, dhp: d, planted: year || '', h: Math.round(h * 10) / 10 };
      const parts = [[0, h * (con ? 0.2 : 0.35), Math.max(0.15, d / 200), '#6b4f32', 6]].concat(con
        ? [[h * 0.15, h * 0.5, r, '#2f5d34', 10], [h * 0.45, h * 0.8, r * 0.66, '#356b3a', 10], [h * 0.75, h, r * 0.33, '#3b7741', 10]]
        : [[h * 0.35, h * 0.85, r, '#4d8a3c', 10], [h * 0.8, h, r * 0.65, '#5a9a45', 10]]);
      for (const [base, top, rad, color, sides] of parts)
        feats.push({ type: 'Feature', properties: { ...props, base, top, color }, geometry: circle(lon, lat, rad, sides) });
    }
  }
  forest(feats, c);
  src.setData({ type: 'FeatureCollection', features: feats });
}
if (location.hash === '#debug') window.obepMap = map;

// Woods up close: the City does not list trees in its woods (Mount Royal, ravines), so fill each
// OpenStreetMap wood with stand-in trees on a jittered 10 m grid, the same every time.
function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPoly(x, y, rings) { if (!inRing(x, y, rings[0])) return false; for (let k = 1; k < rings.length; k++) if (inRing(x, y, rings[k])) return false; return true; }
function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// The base map's tiles may arrive after a move: draw again once, when more woods are loaded.
let woodsSeen = 0;
map.on('idle', () => {
  if (map.getZoom() < 14.5 || !cellList) return;
  const n = map.querySourceFeatures('openmaptiles', { sourceLayer: 'landcover', filter: ['==', ['get', 'class'], 'wood'] }).length;
  if (n > woodsSeen) drawTrees();
});
function forest(feats, c) {
  if (map.getZoom() < 14.5) return;
  const woods = map.querySourceFeatures('openmaptiles', { sourceLayer: 'landcover', filter: ['==', ['get', 'class'], 'wood'] });
  woodsSeen = woods.length;
  if (!woods.length) return;
  const polys = [];
  for (const f of woods) {
    const g = f.geometry;
    for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) {
      let w = 180, e = -180, s = 90, n = -90;
      for (const [x, y] of rings[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
      polys.push({ rings, w, e, s, n });
    }
  }
  const STEP = 10, kx = 1 / (111320 * Math.cos(c.lat * Math.PI / 180)), ky = 1 / 110574, R = 450;
  const gx0 = Math.floor((c.lng - R * kx) / (STEP * kx)), gx1 = Math.ceil((c.lng + R * kx) / (STEP * kx));
  const gy0 = Math.floor((c.lat - R * ky) / (STEP * ky)), gy1 = Math.ceil((c.lat + R * ky) / (STEP * ky));
  let made = 0;
  for (let gx = gx0; gx <= gx1 && made < 7000; gx++) for (let gy = gy0; gy <= gy1 && made < 7000; gy++) {
    const lon = (gx + hash(gx, gy) * 0.8) * STEP * kx, lat = (gy + hash(gy, gx) * 0.8) * STEP * ky;
    if (!polys.some(p => lon >= p.w && lon <= p.e && lat >= p.s && lat <= p.n && inPoly(lon, lat, p.rings))) continue;
    const r3 = hash(gx * 7, gy * 3), con = r3 < 0.25, h = 12 + r3 * 12, r = 3 + hash(gx * 3, gy * 7) * 3;
    const props = { en: 'Woodland tree (stand-in)', fr: 'Arbre de boisé (représentatif)', latin: '', dhp: '', planted: '', h: Math.round(h), wood: 1 };
    const parts = con ? [[h * 0.15, h * 0.6, r * 0.8, '#2f5d34'], [h * 0.55, h, r * 0.45, '#356b3a']] : [[h * 0.3, h * 0.85, r, '#4a8239'], [h * 0.8, h, r * 0.65, '#548f40']];
    for (const [base, top, rad, color] of parts) feats.push({ type: 'Feature', properties: { ...props, base, top, color }, geometry: circle(lon, lat, rad, 8) });
    made++;
  }
}
