// OpenBEP element results (openbep-compliance-elements 0.1, compliance/FORMAT.md) read into lists, colours and a
// table. Used by the OpenBEP workflow for VIM Flex (index.html beside this file) and by openbep.com/compliance/check/
// for its CSV download. No VIM Flex call in here, so it runs the same in Node, a browser and VIM Flex.
//
//   parse(text)                -> { data } or { error }
//   stateOf(data, row, mask)   -> 'ok' | 'part' | 'bad' | 'none'   (every check met / half or more / less / nothing asked)
//   A check is met on an element when every value of it the plan asks of that element is filled (one bit per check).
//   groups(data, by, mask)     -> [{ name, rows: [row index], elements, required, filled, missing }]
//   checks(data)               -> [{ index, label, parameter, required, filled, missing }]
//   summary(data, mask)        -> { elements, required, filled, missing, pct, byState }
//   matchKey(model, id)        -> the key that ties a row to an element of the loaded model (document title + Revit id)
//   toCsv(data)                -> one line per element, for Excel or Power BI (join on ElementId + Model)
'use strict';
(function (root) {
  const FORMAT = 'openbep-compliance-elements';
  const BY = { model: 1, workset: 2, category: 3, family: 4, type: 5, level: 6 };
  const COLOURS = { ok: [46, 155, 87, 255], part: [224, 161, 0, 255], bad: [210, 70, 60, 255] };   // same as /compliance/model/
  const pop = x => { let n = 0; for (x >>>= 0; x; x &= x - 1) n++; return n; };

  function parse(text) {
    let d;
    try { d = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return { error: 'This file is not JSON.' }; }
    if (!d || typeof d !== 'object') return { error: 'This file is not an OpenBEP results file.' };
    if (d.format === 'openbep-compliance-series') return { error: 'This is the series file (the timeline). Open the element results file instead: on openbep.com/compliance/check/, press "Results for VIM Flex".' };
    if (d.format === 'openbep-model-snapshot') return { error: 'This is a model snapshot, not results. Check it first on openbep.com/compliance/check/, then press "Results for VIM Flex".' };
    if (d.format === 'openbep-requirements') return { error: 'This is the plan\'s requirement file, not results. Check your model against it on openbep.com/compliance/check/.' };
    if (d.format !== FORMAT) return { error: 'This is not an OpenBEP element results file (format ' + FORMAT + ').' };
    if (!Array.isArray(d.elements) || !Array.isArray(d.strings) || !Array.isArray(d.checks)) return { error: 'The results file is incomplete (elements, strings or checks missing).' };
    const bad = d.elements.findIndex(r => !Array.isArray(r) || r.length < 9);
    if (bad >= 0) return { error: 'Row ' + (bad + 1) + ' of the results file is not complete.' };
    return { data: d };
  }

  const name = (d, row, by) => d.strings[d.elements[row][BY[by]]] || '';
  function stateOf(d, row, mask) {
    const r = d.elements[row], q = pop(r[7] & mask);
    if (!q) return 'none';
    const m = pop(r[8] & r[7] & mask);
    return m === q ? 'ok' : m * 2 >= q ? 'part' : 'bad';
  }
  function count(d, rows, mask) {
    let required = 0, filled = 0, elements = 0;
    for (const i of rows) { const r = d.elements[i], q = pop(r[7] & mask); if (!q) continue; elements++; required += q; filled += pop(r[8] & r[7] & mask); }
    return { elements, required, filled, missing: required - filled };
  }
  function groups(d, by, mask) {
    if (!BY[by]) throw new Error('unknown grouping ' + by);
    const m = new Map();
    d.elements.forEach((r, i) => { if (!(r[7] & mask)) return; const k = name(d, i, by); if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    return [...m].map(([k, rows]) => ({ name: k, rows, ...count(d, rows, mask) }))
      .sort((a, b) => (a.filled / a.required) - (b.filled / b.required) || b.missing - a.missing || a.name.localeCompare(b.name));
  }
  function checks(d) {
    return d.checks.slice(0, 30).map((c, b) => { const all = d.elements.map((_, i) => i); return { index: b, id: c.id, label: c.label || c.id, parameter: c.parameter || '', help: c.help || '', ...count(d, all, 1 << b) }; })
      .filter(c => c.required);
  }
  function allMask(d) { return (2 ** Math.min(d.checks.length, 30)) - 1; }
  function summary(d, mask) {
    const all = d.elements.map((_, i) => i), c = count(d, all, mask), byState = { ok: 0, part: 0, bad: 0 };
    for (const i of all) { const s = stateOf(d, i, mask); if (s !== 'none') byState[s]++; }
    return { ...c, pct: c.required ? 100 * c.filled / c.required : 100, byState };
  }
  // Revit's document title, as the .vim (BimDocuments.title) and the add-in (Document.Title) give it: some setups add ".rvt".
  const normDoc = s => String(s || '').trim().toLowerCase().replace(/\.rvt$/, '');
  const matchKey = (model, id) => normDoc(model) + '|' + String(id);
  function missingLabels(d, row) {
    const r = d.elements[row], out = [];
    d.checks.slice(0, 30).forEach((c, b) => { if ((r[7] >> b) & 1 && !((r[8] >> b) & 1)) out.push(c.label || c.id); });
    return out;
  }
  const cell = v => { const s = String(v == null ? '' : v); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
  function toCsv(d) {
    const head = ['ElementId', 'Model', 'Workset', 'Category', 'Family', 'Type', 'Level', 'Checks required', 'Checks met', 'Compliance %', 'State', 'Missing'];
    const word = { ok: 'Every check met', part: 'Half or more met', bad: 'Less than half met' }, mask = allMask(d);
    const lines = [head.join(',')];
    d.elements.forEach((r, i) => {
      const q = pop(r[7]), f = pop(r[8] & r[7]);
      lines.push([r[0], name(d, i, 'model'), name(d, i, 'workset'), name(d, i, 'category'), name(d, i, 'family'), name(d, i, 'type'), name(d, i, 'level'),
        q, f, q ? (100 * f / q).toFixed(1) : '', word[stateOf(d, i, mask)] || '', missingLabels(d, i).join('; ')].map(cell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';   // the BOM makes Excel read accents right
  }

  const API = { FORMAT, BY, COLOURS, pop, parse, stateOf, groups, checks, summary, allMask, normDoc, matchKey, missingLabels, toCsv, name };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.OpenbepFlex = API;
})(typeof self !== 'undefined' ? self : this);
