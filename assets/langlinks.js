/* Links between OpenBEP pages keep the reader's language.
   Every site page loads this file (<script src=".../assets/langlinks.js" defer>).
   It rewrites each link to another OpenBEP page so that it opens that page in the
   language of the page you are on:
   - pages with one folder per language (why/, why/fr/, why/ja/) get the folder;
   - pages that translate themselves (the Builder, LOD, Scorecard...) get ?lang=;
   - a page that has no version in this language opens in English, and the link
     gets a small "(in English)" note so nobody is surprised.
   A link that carries hreflang (the language switch, or a card that already says
   "in English") is left exactly as written, and so is a link that opens a plan
   file in the plan's own language (?plan=...&lang=).
   PAGES must list every site page and its languages. CI compares it with the
   files in the repository: node translations/tools/lang_links.js */
(function(){
  if(typeof document==='undefined') return;
  // f: one folder per language (English at the base). q: one page, language in ?lang=. Languages each page exists in.
  var PAGES={
    '':{f:['en','fr','ja']},
    'why/':{f:['en','fr','ja']},
    'formats/':{f:['en','fr','ja']},
    'names/':{f:['en','fr']},
    'examples/':{f:['en','fr']},
    'montreal/':{f:['en','fr']},
    'montreal/requirements/':{f:['en','fr']},
    'app/bep-builder.html':{q:['en','fr','ja']},
    'app/scorecard.html':{q:['en','fr','ja']},
    'lod/':{q:['en','fr','ja']},
    'maturity/':{q:['en','fr','ja']},
    'compliance/':{q:['en','fr','ja']},
    'compliance/model/':{q:['en','fr','ja']},
    'training/':{f:['en','fr','ja']},
    'one-model/':{f:['en']},
    'model-ownership/':{f:['en','fr','ja']}
  };
  var NOTE={fr:' (en anglais)',ja:'（英語）'};
  var me=document.currentScript&&document.currentScript.src;
  var ROOT=me?new URL('../',me):new URL('/',location.href);
  function lang(){var l=(document.documentElement.lang||'en').slice(0,2).toLowerCase(); return /^(en|fr|ja)$/.test(l)?l:'en'}
  // The site page a URL points to, as [key, language it opens in, or '' when it does not say].
  function page(u){
    var rel=null;
    if(u.origin===ROOT.origin&&u.pathname.indexOf(ROOT.pathname)===0) rel=u.pathname.slice(ROOT.pathname.length);
    else if(/^(www\.)?openbep\.com$/.test(u.hostname)) rel=u.pathname.slice(1);
    if(rel===null) return null;
    rel=rel.replace(/(^|\/)index\.html$/,'$1');
    if(PAGES[rel]) return [rel,PAGES[rel].q?(u.searchParams.get('lang')||''):'en'];
    var m=/^(.*?)(fr|ja|en)\/$/.exec(rel);
    if(m&&PAGES[m[1]]&&PAGES[m[1]].f) return [m[1],m[2]];
    return null}
  function target(href,l){
    var u; try{u=new URL(href,location.href)}catch(e){return null}
    var p=page(u); if(!p) return null;
    // A link that opens a plan file in its own language (?plan=...&lang=fr) keeps it: the plan is written in that language.
    if(u.searchParams.get('plan')&&u.searchParams.get('lang')) return null;
    var P=PAGES[p[0]], have=P.f||P.q, t=have.indexOf(l)>=0?l:'en';
    var base=/^(www\.)?openbep\.com$/.test(u.hostname)&&!(u.origin===ROOT.origin)?new URL('https://openbep.com/'):ROOT;
    var n=new URL(p[0]+(P.f&&t!=='en'?t+'/':''),base);
    u.searchParams.forEach(function(v,k){if(k!=='lang') n.searchParams.append(k,v)});
    if(P.q) n.searchParams.set('lang',t);
    n.hash=u.hash;
    return {href:n.href,lang:t,missing:t!==l}}
  function fix(a,l){
    if(!a.getAttribute||a.hasAttribute('hreflang')||a.closest('[data-langlinks-off]')) return;
    var h=a.getAttribute('href'); if(!h||/^(#|mailto:|tel:|javascript:|data:|blob:)/i.test(h)) return;
    var t=target(h,l); if(!t) return;
    if(a.href!==t.href) a.href=t.href;
    var note=a.querySelector('.langnote');
    if(t.missing&&NOTE[l]){
      if(!note){note=document.createElement('span'); note.className='langnote'; note.setAttribute('data-notr','1'); a.appendChild(note)}
      if(note.textContent!==NOTE[l]) note.textContent=NOTE[l];
      if(a.getAttribute('data-langnote')!=='en') a.setAttribute('data-langnote','en')}
    else if(note){note.remove(); a.removeAttribute('data-langnote')}}
  // French brand is PGB ouvert (Sam, 2026-12-08); the header link says it on every French page.
  function brand(l){var bs=document.querySelectorAll('a.home,a.brand'); for(var i=0;i<bs.length;i++){var b=bs[i], t=b.textContent.trim();
    if(l==='fr'&&t==='OpenBEP'){b.textContent='PGB ouvert'; b.setAttribute('data-brand','1')} else if(l!=='fr'&&b.getAttribute('data-brand')){b.textContent='OpenBEP'; b.removeAttribute('data-brand')}}}
  function all(){var l=lang(); brand(l); var as=document.querySelectorAll('a[href]'); for(var i=0;i<as.length;i++) fix(as[i],l)}
  var timer=0; function soon(){if(!timer) timer=setTimeout(function(){timer=0; busy=true; all(); busy=false},60)}
  var busy=false;
  ['click','auxclick','contextmenu','focusin','mouseover','touchstart'].forEach(function(t){
    document.addEventListener(t,function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]'); if(a) fix(a,lang())},true)});
  function start(){busy=true; all(); busy=false; new MutationObserver(function(){if(!busy) soon()}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['lang','href']})}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
  window.openbepLangLinks={pages:PAGES,target:target,fix:all};
})();
