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

let who = 0, feats = [];
const filterFor = w => ['all', ['<=', ['get', 'rank'], w], ['!=', ['get', 'detail'], 'MASS']];

map.on('load', async () => {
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
  if (phone) map.setPadding({ bottom: document.getElementById('panel').offsetHeight });
  map.on('click', ['parts', 'shell', 'glass', 'roof'], e => {
    const p = e.features[0].properties;
    new maplibregl.Popup().setLngLat(e.lngLat).setHTML(
      `<strong>${esc(p.label)}</strong><br>Open to: ${NAMES.slice(p.rank).join(', ')}<br>They get: ${DETAIL[p.detail]}`).addTo(map);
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
