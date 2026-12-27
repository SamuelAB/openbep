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
  // Montreal's public trees, height and crown estimated from trunk diameter.
  map.addSource('trees', { type: 'geojson', data: 'data/trees.geojson', attribution: 'Trees: Ville de Montréal (CC BY 4.0)' });
  map.addLayer({ id: 'trees', type: 'fill-extrusion', source: 'trees', minzoom: 14,
    paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-opacity': 0.92 } });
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
      `<strong>${esc(p.en || p.fr)}</strong> <i>${esc(p.latin)}</i><br>Trunk ${p.dhp} cm${p.planted ? `, planted ${p.planted}` : ''}<br>Height about ${p.h} m (estimated)`).addTo(map);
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
