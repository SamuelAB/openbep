// The web host of the compliance validator: header, theme, the 3D view (vim-web) and the model file.
// Everything else (panel, milestones, floor plan, legend, state) is view.js, shared with VIM Flex.
// ?project=<folder> loads <folder>/data.json and <folder>/model.vim instead of the files beside this page.
{
const $ = s => document.querySelector(s), html = document.documentElement;
const css = v => getComputedStyle(html).getPropertyValue('--' + v).trim();
let proj = new URLSearchParams(location.search).get('project') || '';
if (!/^[\w-]+(\/[\w-]+)*$/.test(proj)) proj = '';                      // a folder beside this page, nothing else
const base = proj ? proj + '/' : '';
let D, V, all, T, mine = false, canHide = false, rooms = new Map(), solid = false, room = 0, last = null, framed = false, job = 0, tint = new Map();

/* ---------- what the shared view asks of this page */
const host = {
  start: { mode: location.hash === '#code' ? 'code' : 'bep' },
  idOf: id => id != null && id >= 0 ? String(id) : '',
  look(L) { last = L; show3d(false); },
  changed(s) { dated(s.version); if (location.hash !== '#' + s.mode) history.replaceState(null, '', location.pathname + location.search + '#' + s.mode); },
};
const view = window.ComplianceView.mount(host);

/* ---------- 3D */
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return new T.Color().setRGB((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
// Shading darkens a large face, so the model wears the legend's colours a step lighter.
const colour = state => { if (!tint.has(state)) tint.set(state, rgb(view.color(state)).lerp(new T.Color(1, 1, 1), dark() ? .12 : .34)); return tint.get(state); };
// The viewer draws every hidden element as glass. An element that a version does not have yet must not be there at all, so its
// "hidden" flag gets a second value, 2, that the glass skips as well. If a later viewer has no such flag, it stays glass.
function absent(o) { const a = canHide && o._visibleAttribute; if (!a || !a.toNumber) return false; a.toNumber = v => v === 'absent' ? 2 : v ? 0 : 1; return 'absent'; }
function hideAbsent() { try { const m = V.core.materials.ghostMaterial, t = m.vertexShader.replace('if (ignore == 0.0)', 'if (ignore == 0.0 || ignore > 1.5)'); canHide = t !== m.vertexShader; m.vertexShader = t; m.needsUpdate = true; } catch (x) { console.warn(x); } }
function show3d(force) { const L = last; if (!all || !L) return;
  const gone = L.gone || new Set();
  const shown = new Set(L.shown);
  const glass = L.whole && !solid;                                       // hidden elements are drawn as glass
  for (const [id, o] of all) { const c = L.colors.get(id); o.visible = gone.has(id) ? absent(o) : id === L.el || (L.whole ? !(glass && (!c || c === 'met' || c === 'none')) : shown.has(id)); o.color = c ? colour(c) : undefined; o.outline = id === L.el; }
  const few = !L.whole && L.shown.length <= 60;                         // rooms are drawn only when the list is about a few of them
  V.core.materials.ghostOpacity = few ? .05 : .16;
  for (const [id, o] of rooms) { const c = L.colors.get(id); o.visible = few && shown.has(id); o.color = o.visible && c ? colour(c) : undefined; o.outline = o.visible && id === L.el; }
  mine = true; try { if (L.el == null && V.core.selection.any && V.core.selection.any()) V.core.selection.clear(); } finally { mine = false; }
  $('#solid').hidden = !L.whole;
  if (!L.frame && !force) return;
  const first = !framed, j = ++job; framed = true;
  let ids = L.whole || first ? [...all.keys()] : L.shown.filter(i => all.has(i) || few && rooms.has(i)); if (!ids.length) return;
  const whole = ids.length === all.size; if (ids.length > 800) ids = ids.filter((_, k) => k % Math.ceil(ids.length / 800) === 0);
  (async () => { const box = new T.Box3(); let n = 0;
    for (const i of ids) { const b = await (all.get(i) || rooms.get(i)).getBoundingBox(); if (j !== job) return; if (b) { box.union(b); n++; } }
    if (n) { const s = box.getSize(new T.Vector3()).length(); if (whole) room = s; box.expandByScalar(whole ? 0 : n < 4 ? Math.max(s * .7, room * .1) : s * .1); const go = () => V.core.camera.lerp(first ? .01 : .7).frame(box, first ? new T.Vector3(-1, -1, -.6) : undefined); go();
      if (first) setTimeout(() => { if (j === job) go(); }, 600); } })().catch(() => {}); }   // once more when the page has settled: a phone lays out late
function stageColours() { if (!V) return; try { V.core.renderer.background = rgb(css('stage')); V.core.materials.ghostColor = rgb(css('ghost')); V.core.materials.ghostOpacity = .16; } catch (x) { console.error(x); } }
async function start3d(buffer) {
  const say = t => $('#loadText').textContent = t;
  try {
    const K = window.VIMReact; if (!K) throw new Error('the viewer script did not load');
    say('Drawing the model'); T = K.THREE;
    V = await K.React.Webgl.createViewer($('#vim'), { isolation: { showGhost: true, ghostOpacity: .06, autoIsolate: false }, ui: { panelBimTree: false, panelBimInfo: false, panelLogo: false, panelPerformance: false, miscProjectInspector: false, miscSettings: false, miscHelp: false, miscMaximise: false, visibilityClearSelection: false, visibilityShowAll: false, visibilityToggle: false, visibilityIsolate: false, visibilityAutoIsolate: false, visibilitySettings: false, cameraAuto: false, cameraFrameSelection: false } }, { background: { color: rgb(css('stage')) } });
    const vim = await V.load({ buffer }).getVim(); const m = new Map(); rooms = new Map(); for (const e of vim.getAllElements()) if (e.hasMesh) (e.isRoom ? rooms : m).set(Number(e.elementId), e);
    window.__viewer = V; hideAbsent(); stageColours(); all = m; $('#load').hidden = true;
    V.core.selection.onSelectionChanged.sub(() => { if (mine) return; const s = V.core.selection.getAll().filter(x => x.type === 'Element3D'); if (s.length === 1) view.select(Number(s[0].elementId)); else if (!s.length && view.state().el != null && !view.state().focus) view.select(null); });
    show3d(true);
  } catch (x) { say('The 3D view could not be loaded: ' + (x && x.message || x)); $('#loadBar').remove(); console.error(x); }
}
async function model() {
  const say = t => $('#loadText').textContent = t; let buffer;
  try {
    const r = await fetch(base + 'model.vim'); if (!r.ok) throw new Error('model file ' + r.status);
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; say(`Loading the model, ${(got / 1048576).toFixed(1)} MB`); if (D.modelBytes) $('#loadBar').value = 100 * got / D.modelBytes; }
    buffer = await new Blob(parts).arrayBuffer();
  } catch (x) { say('The model could not be loaded: ' + (x && x.message || x)); $('#loadBar').remove(); view.setPlans(null); console.error(x); return; }
  // The floor plans are cut from the same bytes; they do not wait for the 3D view and do not need it.
  window.FloorPlan.build({ read: window.FloorPlan.reader(buffer), key: 'id' }).then(p => view.setPlans(p), x => { console.error(x); view.setPlans({ error: true, floors: [] }); });
  await start3d(buffer);
}

$('#solid').addEventListener('click', () => { solid = !solid; $('#solid').setAttribute('aria-pressed', solid); show3d(false); });

/* ---------- header: which views, which theme */
const phone = matchMedia('(max-width:900px)');
function show(k) { if (phone.matches && k === 'both') k = '3d'; $('main').dataset.show = k; for (const b of $('#show').children) b.setAttribute('aria-pressed', b.dataset.show === k); }
$('#show').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) show(b.dataset.show); });
phone.addEventListener('change', () => show(phone.matches ? '3d' : 'both'));
show('both');
const dark = () => html.dataset.theme === 'dark';
const themeLabel = () => $('#theme').textContent = dark() ? 'Light theme' : 'Dark theme';
$('#theme').addEventListener('click', () => { html.dataset.theme = dark() ? 'light' : 'dark'; try { localStorage.setItem('openbep-compliance-theme', html.dataset.theme); } catch (x) {} themeLabel(); tint = new Map(); stageColours(); view.redraw(); });
themeLabel();

function dated(v) { if (!D) return; $('#sub').textContent = `${D.revit ? 'Revit ' + D.revit + ' model' : 'Model'} of ${new Date(v ? v.exported : D.exported).toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric' })}, checked against the ${D.plan} and the National Building Code 2020`; }

fetch(base + 'data.json').then(r => { if (!r.ok) throw new Error('data file ' + r.status); return r.json(); }).then(d => { D = d;
  $('#name').textContent = D.building; document.title = D.building + ' compliance';
  dated();
  view.setData(D); model(); }).catch(x => { $('#panel').textContent = 'The results could not be read: ' + x.message; $('#loadText').textContent = 'No model to show.'; $('#loadBar').remove(); console.error(x); });
}
