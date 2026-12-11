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
   Every example plan has its own page in each language (examples/<id>/, examples/<id>/fr/,
   examples/<id>/ja/): they are one entry in PAGES, under the key examples/[star]/.
   PAGES must list every site page and its languages. CI compares it with the
   files in the repository: node translations/tools/lang_links.js */
(function(){
  if(typeof document==='undefined') return;
  // f: one folder per language (English at the base). q: one page, language in ?lang=. o: a page written in one language only, inside that language's folder (fr/gouvernement/). Languages each page exists in.
  var PAGES={
    '':{f:['en','fr','ja']},
    'why/':{f:['en','fr','ja']},
    'formats/':{f:['en','fr','ja']},
    'names/':{f:['en','fr','ja']},
    'examples/':{f:['en','fr','ja']},
    'examples/*/':{f:['en','fr','ja']},
    'montreal/':{f:['en','fr']},
    'montreal/requirements/':{f:['en','fr']},
    'app/bep-builder.html':{q:['en','fr','ja']},
    'app/scorecard.html':{q:['en','fr','ja']},
    'lod/':{q:['en','fr','ja']},
    'maturity/':{q:['en','fr','ja']},
    'compliance/':{q:['en','fr','ja']},
    'compliance/model/':{q:['en','fr','ja']},
    'training/':{f:['en','fr','ja']},
    'one-model/':{f:['en','fr','ja']},
    'model-ownership/':{f:['en','fr','ja']},
    'ai/':{f:['en','fr','ja']},'ai/local/':{f:['en','fr','ja']},
    'fr/gouvernement/':{o:['fr']}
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
    if(PAGES[rel]) return [rel,PAGES[rel].q?(u.searchParams.get('lang')||''):PAGES[rel].o?PAGES[rel].o[0]:'en'];
    var m=/^(.*?)(fr|ja|en)\/$/.exec(rel);
    if(m&&PAGES[m[1]]&&PAGES[m[1]].f) return [m[1],m[2]];
    var e=/^(examples\/(?!fr\/|ja\/)[a-z0-9-]+\/)(?:(fr|ja|en)\/)?$/.exec(rel);
    if(e) return [e[1],e[2]||'en'];
    return null}
  function info(k){return PAGES[k]||(/^examples\/[^/]+\/$/.test(k)?PAGES['examples/*/']:null)}
  function target(href,l){
    var u; try{u=new URL(href,location.href)}catch(e){return null}
    var p=page(u); if(!p) return null;
    // A link that opens a plan file in its own language (?plan=...&lang=fr) keeps it: the plan is written in that language.
    if(u.searchParams.get('plan')&&u.searchParams.get('lang')) return null;
    var P=info(p[0]); if(P.o) return null;
    var have=P.f||P.q, t=have.indexOf(l)>=0?l:'en';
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
  // ?lang=fr on a page that has its own French or Japanese folder (/examples/?lang=fr): go to that folder.
  (function(){try{var u=new URL(location.href), w=u.searchParams.get('lang'); if(!w||w===lang()) return; var p=page(u); if(!p) return; var P=info(p[0]); if(!P||!P.f||P.f.indexOf(w)<0) return;
    var n=new URL(p[0]+(w!=='en'?w+'/':''),ROOT); u.searchParams.forEach(function(v,k){if(k!=='lang') n.searchParams.append(k,v)}); n.hash=u.hash; if(n.href!==location.href) location.replace(n.href)}catch(e){}})();
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
  window.openbepLangLinks={pages:PAGES,target:target,fix:all};
})();

/* Animated drawings open on their finished picture (every page loads this file).
   Each drawing tells a short story on a loop, and most loops start empty. Seen at the wrong moment, or caught in a
   screenshot, a drawing looked unfinished. So when a page opens, each drawing's loop is moved to the moment when the
   most of it is on screen; it plays on from there. Reduced motion already shows the last frame and is left alone. */
(function(){
  if(typeof document==='undefined'||!document.getAnimations||matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var done=typeof WeakSet!=='undefined'?new WeakSet():null;
  // What shows of an element: its own opacity times that of every group around it in the drawing.
  function vis(e){var o=1; for(var p=e;p&&p.tagName&&p.tagName.toLowerCase()!=='svg';p=p.parentNode){var v=parseFloat(getComputedStyle(p).opacity); if(!isNaN(v)) o*=v} return o}
  function score(els){var s=0; els.forEach(function(e){var c=getComputedStyle(e), o=vis(e);
    var d=c.strokeDasharray&&c.strokeDasharray!=='none'?parseFloat(c.strokeDashoffset)||0:0; s+=o-(Math.min(1,Math.abs(d)))*.8}); return s}
  function settle(){
    var groups=new Map();
    document.getAnimations().forEach(function(a){var t=a.effect&&a.effect.target; if(!t||!t.closest||(done&&done.has(a))) return;
      var tm=a.effect.getComputedTiming();
      // A drawing that builds itself once is done within 2.5 seconds, so it is never seen half built for long.
      if(tm.iterations!==Infinity){if(tm.endTime>2500&&t.closest('svg')&&a.playState!=='finished'){a.playbackRate=tm.endTime/2500} if(done) done.add(a); return}
      if(!(tm.duration>0)) return;
      var svg=t.closest('svg'); if(!svg) return; if(!groups.has(svg)) groups.set(svg,[]); groups.get(svg).push(a)});
    groups.forEach(function(as){
      var D=0; as.forEach(function(a){var tm=a.effect.getComputedTiming(); D=Math.max(D,tm.duration+(a.effect.getTiming().delay||0))});
      var els=[]; as.forEach(function(a){if(els.indexOf(a.effect.target)<0) els.push(a.effect.target)});
      // The most complete moment, then back to where that picture is first whole, so it stays whole as long as it can.
      var N=60,sc=[],mi=0;
      for(var i=0;i<N;i++){var t0=D*i/N; as.forEach(function(a){a.currentTime=t0}); sc.push(score(els)); if(sc[i]>sc[mi]+1e-3) mi=i}
      var k=mi; while(sc[(k-1+N)%N]>=sc[mi]-.05&&(k-1+N)%N!==mi) k=(k-1+N)%N;
      var best=D*k/N;
      // Hold the whole picture until the drawing has been on screen for a moment, then let the story play.
      as.forEach(function(a){a.currentTime=best; a.pause(); if(done) done.add(a)});
      var svg=as[0].effect.target.closest('svg'), play=function(){setTimeout(function(){as.forEach(function(a){a.play()})},2500)};
      if(typeof IntersectionObserver==='undefined') return play();
      var io=new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting})){io.disconnect(); play()}}); io.observe(svg)});
  }
  function go(){try{settle()}catch(e){}}
  if(document.readyState==='complete') go(); else addEventListener('load',go);
  // Drawings that a page adds later (Builder steps, opened sections) get the same start.
  var t=0; new MutationObserver(function(){clearTimeout(t); t=setTimeout(go,120)}).observe(document.documentElement,{childList:true,subtree:true});
})();
