// Optional: which firm models what (openbep-firms 1.0). The requirement file does not say it, so this small file does.
//   { "format": "openbep-firms", "formatVersion": "1.0",
//     "firms": [{ "code": "ARCH", "name": "Architect" }],
//     "models": [{ "category": "Walls", "type": "FW", "firm": "STRUCT" }, { "category": "Walls", "firm": "ARCH" }] }
// "type" is the start of the type name and may be left out. The first line that fits an element wins.
(function () {
  'use strict';
  function problem(W) {
    if (!W || W.format !== 'openbep-firms') return 'This is not a firms file.';
    if (!/^1\./.test(String(W.formatVersion))) return 'This firms file is a newer format (' + W.formatVersion + ') than this page reads.';
    if (!Array.isArray(W.firms) || !W.firms.length || !Array.isArray(W.models)) return 'This firms file is empty.';
    const codes = new Set(W.firms.map(f => f.code)), bad = W.models.find(m => !codes.has(m.firm));
    return bad ? 'This firms file gives ' + bad.category + ' to ' + bad.firm + ', a firm it does not list.' : '';
  }
  // -> the index of the element's firm in W.firms, or null
  function firmOf(W, e) {
    const m = W.models.find(m => m.category === e.category && (!m.type || String(e.type || '').startsWith(m.type)));
    return m ? W.firms.findIndex(f => f.code === m.firm) : null;
  }
  const API = { problem, firmOf };
  if (typeof module === 'object' && module.exports) module.exports = API; else self.OpenbepFirms = API;
})();
