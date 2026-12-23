/* The last check run on openbep.com/compliance/check/, kept in this browser only (IndexedDB), so the compliance
   dashboard (?local=1) and the model page (?local=1) can show it. Nothing leaves the browser.
   openbepCheckStore.put({ series, elements, vim: { name, buffer } | null, made }) and .get() -> Promise. */
(function(){
  function db(){return new Promise(function(ok,no){var r=indexedDB.open('openbep-check',1);
    r.onupgradeneeded=function(){r.result.createObjectStore('run')};r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)}})}
  function tx(mode,f){return db().then(function(d){return new Promise(function(ok,no){var t=d.transaction('run',mode),s=t.objectStore('run'),q=f(s);
    t.oncomplete=function(){ok(q&&q.result)};t.onerror=function(){no(t.error)};t.onabort=function(){no(t.error)}})})}
  self.openbepCheckStore={
    put:function(x){return tx('readwrite',function(s){return s.put(x,'latest')})},
    get:function(){return tx('readonly',function(s){return s.get('latest')})},
    clear:function(){return tx('readwrite',function(s){return s.delete('latest')})}
  };
})();
