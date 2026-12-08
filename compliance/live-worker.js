// Runs compliance/sim.js off the page's main thread. Loads the simulation and its two tool files as CommonJS modules
// (the same files Node runs in CI), then answers { input, phase } with { phase, series, elements } or { error }.
'use strict';
const REG = { 'node:fs': {}, 'node:path': {} };
async function mod(url, ...names) {
  const src = await (await fetch(url)).text(), m = { exports: {} };
  new Function('module', 'exports', 'require', src)(m, m.exports, n => REG[n] || {});
  names.forEach(n => { REG[n] = m.exports; });
}
const ready = (async () => {
  await mod('tools/reqeval.js', './reqeval.js', './tools/reqeval.js');
  await mod('tools/snapshots_to_series.js', './tools/snapshots_to_series.js');
  await mod('sim.js', 'sim');
})();
self.onmessage = async ev => {
  const { input, phase, job } = ev.data || {};
  try {
    await ready;
    const P = input && input.phases && input.phases[phase];
    if (!P) throw new Error('no-phase');
    const t0 = Date.now(), r = REG.sim.simulatePhase(input.F, P);
    self.postMessage({ job, phase, series: r.series, elements: r.elements, ms: Date.now() - t0 });
  } catch (e) { self.postMessage({ job, phase, error: String(e && e.message || e) }); }
};
