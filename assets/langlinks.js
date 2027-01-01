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
    'parameters/':{f:['en','fr','ja']},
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
    'compliance/check/':{q:['en','fr','ja']},
    'compliance/plan/':{f:['en']},
    'compliance/vim-flex/':{f:['en']},
    'training/':{f:['en','fr','ja']},
    'one-model/':{f:['en','fr','ja']},
    'model-ownership/':{f:['en','fr','ja']},
    'ai/':{f:['en','fr','ja']},'ai/local/':{f:['en','fr','ja']},
    'fr/gouvernement/':{o:['fr']},
    'world/':{f:['en']},'world/generate/':{f:['en']}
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
  // French brand is PEB ouvert (Sam, 2026-12-22; was PGB ouvert from 2026-12-08); the header link says it on every French page.
  function brand(l){var bs=document.querySelectorAll('a.home,a.brand'); for(var i=0;i<bs.length;i++){var b=bs[i], t=b.textContent.trim();
    if(l==='fr'&&t==='OpenBEP'){b.textContent='PEB ouvert'; b.setAttribute('data-brand','1')} else if(l!=='fr'&&b.getAttribute('data-brand')){b.textContent='OpenBEP'; b.removeAttribute('data-brand')}}}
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
  window.openbepLangLinks={pages:PAGES,target:target,fix:all,page:page,info:info,root:ROOT,lang:lang};
})();

/* One site menu on every page. The pages grew four kinds of header (home, essays, apps, dashboards),
   each with its own links and its own language switch, so the menu changed from page to page.
   This bar is the same everywhere: the brand, the main pages, then the languages.
   The page's own header keeps what is particular to it (its title, its own links, the Builder's
   country and glossary); links it repeated from this bar are hidden. In the apps (Builder, LOD,
   Scorecard...) a language link sets the app's own language switch instead of reloading. */
(function(){
  if(typeof document==='undefined'||!window.openbepLangLinks) return;
  var LL=window.openbepLangLinks;
  var MENU=[
    ['app/bep-builder.html',{en:'BEP Builder',fr:'Générateur de plan',ja:'BEP Builder'}],
    ['examples/',{en:'Examples',fr:'Exemples',ja:'計画例'}],
    ['lod/',{en:'LOD specification',fr:'Spécification LOD',ja:'詳細度仕様'}],
    ['names/',{en:'Naming standards',fr:'Normes de nommage',ja:'命名基準'}],
    ['parameters/',{en:'Parameters',fr:'Paramètres',ja:'パラメータ'}],
    ['training/',{en:'Owner training',fr:'Formation',ja:'発注者向け研修'}],
    ['app/scorecard.html',{en:'Project scorecard',fr:'Suivi du projet',ja:'プロジェクト・スコアカード'}]];
  // Every page, at the foot of every page: the bar shows only the main ones.
  var ALL=[[{en:'Tools',fr:'Outils',ja:'ツール'},MENU.concat([
      ['compliance/',{en:'Compliance over time',fr:'Conformité dans le temps',ja:'適合率の推移'}],
      ['maturity/',{en:'Owner BIM maturity self-assessment',fr:'Autoévaluation de la maturité BIM du donneur d’ouvrage',ja:'発注者のBIM成熟度 自己評価'}]])],
    [{en:'Read',fr:'À lire',ja:'読む'},[
      ['why/',{en:'Why OpenBEP',fr:'Pourquoi PEB ouvert',ja:'OpenBEPが必要な理由'}],
      ['formats/',{en:'Formats won’t fix vague BIM',fr:'Les formats ne régleront pas le BIM flou',ja:'ファイル形式では曖昧なBIMは直らない'}],
      ['model-ownership/',{en:'Whoever pays for the building gets the model',fr:'Qui paie le bâtiment reçoit la maquette',ja:'建物の費用を払う者がモデルを受け取る'}],
      ['one-model/',{en:'One shared model of the world',fr:'Une maquette commune du monde',ja:'世界でひとつの共有モデル'}],
      ['ai/',{en:'AI on BIM projects',fr:'L’IA dans les projets BIM',ja:'BIMプロジェクトでのAI'}],
      ['ai/local/',{en:'Setting up local AI in a firm',fr:'Mettre en place l’IA locale dans une firme',ja:'社内にローカルAIを導入する'}],
      ['fr/gouvernement/',{fr:'Le BIM dans les projets publics : une règle commune'},['fr']],
      ['montreal/',{en:'Montréal case study',fr:'Étude de cas : Montréal',ja:'モントリオールの事例'}]]]];
  var MORE={en:'All pages',fr:'Toutes les pages',ja:'すべてのページ'};
  var KEYS=MENU.map(function(m){return m[0]}).concat(['']);
  var LANGS=[['en','English'],['fr','Français'],['ja','日本語']];
  var ARIA={en:'OpenBEP pages',fr:'Pages de PEB ouvert',ja:'OpenBEPのページ'};
  var BRAND={en:'OpenBEP',fr:'PEB ouvert',ja:'OpenBEP'};
  function here(){var p=LL.page(new URL(location.href)); return p?p[0]:null}
  function langSel(){return document.querySelector('select[data-i18n-lang],select#langSel')}
  function langHref(key,l){
    if(key===null) return new URL(l==='en'?'':l+'/',LL.root).href;
    var P=LL.info(key), have=P&&(P.f||P.q||P.o)||[];
    if(have.indexOf(l)<0) return new URL(l==='en'?'':l+'/',LL.root).href;
    var u=new URL(location.href), n;
    if(P.o) return new URL(key,LL.root).href;
    if(P.q){n=new URL(u.href); n.searchParams.set('lang',l); return n.href}
    n=new URL(key+(l!=='en'?l+'/':''),LL.root); n.hash=u.hash; return n.href}
  function a(href,text,cls){var e=document.createElement('a'); e.href=href; e.textContent=text; if(cls) e.className=cls; return e}
  var bar=null, built='';
  function build(){
    var l=LL.lang(), key=here(), sig=l+'|'+key; if(bar&&built===sig) return; built=sig;
    var nav=bar||document.createElement('nav'); nav.className='ob-site'; nav.setAttribute('data-notr','1'); nav.setAttribute('aria-label',ARIA[l]); nav.innerHTML='';
    var inn=document.createElement('div'); inn.className='ob-in'; nav.appendChild(inn);
    var b=a(new URL(l==='en'?'':l+'/',LL.root).href,BRAND[l],'ob-brand'); b.setAttribute('hreflang',l); inn.appendChild(b);
    var links=document.createElement('div'); links.className='ob-links'; inn.appendChild(links);
    MENU.forEach(function(m){var t=LL.target(new URL(m[0],LL.root).href,l), e=a(t?t.href:new URL(m[0],LL.root).href,m[1][l]);
      if(key===m[0]) e.setAttribute('aria-current','page'); links.appendChild(e)});
    var al=a('#ob-all',MORE[l]+' ↓','ob-alllink'); inn.appendChild(al);
    var lg=document.createElement('div'); lg.className='ob-lang'; inn.appendChild(lg);
    LANGS.forEach(function(x){var e=a(langHref(key,x[0]),x[1]); e.setAttribute('hreflang',x[0]); e.setAttribute('lang',x[0]);
      if(x[0]===l) e.setAttribute('aria-current','true');
      e.addEventListener('click',function(ev){var s=langSel(); if(!s||![].some.call(s.options,function(o){return o.value===x[0]})) return;
        ev.preventDefault(); s.value=x[0]; s.dispatchEvent(new Event('change',{bubbles:true})); setTimeout(build,50)});
      lg.appendChild(e)});
    if(!bar){bar=nav; document.body.insertBefore(nav,document.body.firstChild)}
    foot(l,key); next(l,key);
    // On a phone the links scroll sideways: the edge fades, with an arrow, as long as there is more to the right.
    // The arrow is a real button: a tap scrolls the links instead of opening the half-hidden link under it.
    var mb=document.createElement('button'); mb.type='button'; mb.className='ob-morebtn';
    mb.setAttribute('aria-label',({en:'More links',fr:'Autres liens',ja:'その他のリンク'})[l]||'More links');
    mb.addEventListener('click',function(){links.scrollBy({left:Math.max(120,links.clientWidth*0.7),behavior:'smooth'})}); inn.appendChild(mb);
    var hint=function(){inn.classList.toggle('ob-more',links.scrollWidth-links.clientWidth-links.scrollLeft>8)};
    links.addEventListener('scroll',hint,{passive:true}); nav._hint=hint; setTimeout(hint,0); setTimeout(hint,600);
    tidy()}
  function foot(l,key){var f=document.getElementById('ob-all'); if(!f){f=document.createElement('nav'); f.id='ob-all'; f.className='ob-foot'; f.setAttribute('data-notr','1'); document.body.appendChild(f)}
    f.setAttribute('aria-label',MORE[l]); f.innerHTML='';
    var inn=document.createElement('div'); inn.className='ob-in'; f.appendChild(inn);
    ALL.forEach(function(g){var c=document.createElement('div'); var h=document.createElement('h2'); h.textContent=g[0][l]; c.appendChild(h); var ul=document.createElement('ul');
      g[1].forEach(function(m){if(m[2]&&m[2].indexOf(l)<0) return; var t=LL.target(new URL(m[0],LL.root).href,l); var li=document.createElement('li'), e=a(t?t.href:new URL(m[0],LL.root).href,m[1][l]);   /* fix() adds the '(English)' note once */
        if(key===m[0]) e.setAttribute('aria-current','page'); li.appendChild(e); ul.appendChild(li)}); c.appendChild(ul); inn.appendChild(c)})}
  // The end of each reading page: one thing to do next, and the next page to read.
  var B='app/bep-builder.html';
  var NEXT={
    'why/':[[B,'',{en:'Start a plan in the BEP Builder',fr:'Commencer un plan dans le générateur de PEB',ja:'BEP Builderで計画を始める'}],'formats/'],
    'formats/':[[B,'8',{en:'Set formats and software in the BEP Builder, step 8',fr:'Choisir formats et logiciels dans le générateur de PEB, étape 8',ja:'BEP Builderのステップ8で形式とソフトウェアを決める'}],'model-ownership/'],
    'model-ownership/':[[B,'11',{en:'Put these rules in your contract: BEP Builder, step 11',fr:'Mettre ces règles dans votre contrat : générateur de PEB, étape 11',ja:'これらのルールを契約に入れる（BEP Builder ステップ11）'}],'one-model/'],
    'one-model/':[['parameters/','',{en:'See the shared parameters every model uses',fr:'Voir les paramètres partagés que chaque maquette utilise',ja:'すべてのモデルが使う共有パラメータを見る'}],'ai/'],
    'ai/':[[B,'10',{en:'Set the AI rules for your project: BEP Builder, step 10',fr:'Fixer les règles sur l’IA de votre projet : générateur de PEB, étape 10',ja:'プロジェクトのAIルールを決める（BEP Builder ステップ10）'}],'training/'],
    'training/':[[B,'2',{en:'Take the owner readiness test: BEP Builder, step 2',fr:'Faire le test de préparation du donneur d’ouvrage : générateur de PEB, étape 2',ja:'発注者準備度テストを受ける（BEP Builder ステップ2）'}],'maturity/'],
    'maturity/':[['training/','',{en:'Prepare with the owner training',fr:'Se préparer avec la formation des donneurs d’ouvrage',ja:'発注者向け研修で準備する'}],'why/'],
    'montreal/':[['examples/montreal/','',{en:'Open the Montréal plan as an example',fr:'Ouvrir le plan de Montréal comme exemple',ja:'モントリオールの計画を例として開く'}],'examples/']};
  var NX={en:['Next step','Next to read'],fr:['Prochaine étape','À lire ensuite'],ja:['次にすること','次に読む']};
  function title(k,l){var r=null; ALL.forEach(function(g){g[1].forEach(function(m){if(m[0]===k) r=m[1][l]})}); if(!r&&k==='examples/') r=MENU[1][1][l]; return r}
  function next(l,key){var n=NEXT[key], old=document.getElementById('ob-next'); if(old) old.remove(); if(!n) return; var main=document.querySelector('main')||document.body;
    var box=document.createElement('nav'); box.id='ob-next'; box.className='ob-next'; box.setAttribute('data-notr','1'); box.setAttribute('aria-label',NX[l][0]);
    var t=LL.target(new URL(n[0][0],LL.root).href,l), u=new URL(t?t.href:new URL(n[0][0],LL.root).href); if(n[0][1]) u.searchParams.set('step',n[0][1]);
    var go=a(u.href,n[0][2][l]+' →','ob-go'); var c1=document.createElement('div'); var h1=document.createElement('span'); h1.textContent=NX[l][0]; c1.appendChild(h1); c1.appendChild(go); box.appendChild(c1);
    var t2=LL.target(new URL(n[1],LL.root).href,l), nm=title(n[1],l); if(nm){var c2=document.createElement('div'); var h2=document.createElement('span'); h2.textContent=NX[l][1]; c2.appendChild(h2); c2.appendChild(a(t2?t2.href:new URL(n[1],LL.root).href,nm,'ob-rd')); box.appendChild(c2)}
    main.appendChild(box)}
  // Hide what the page's own header repeats from the bar; hide that header when nothing of its own is left.
  function tidy(){
    document.documentElement.classList.add('ob-on');
    var hs=[].slice.call(document.querySelectorAll('body > header, body > .page > header, header.top, nav.sitenav:not(.ob-site), nav[aria-label="OpenBEP pages"]:not(.ob-site)'));
    [].forEach.call(hs,function(h){if(h.closest('.ob-site')||h.closest('main')&&!h.classList.contains('top')) return;
      [].forEach.call(h.querySelectorAll('a[href]'),function(e){
        if(e.classList.contains('brand')||e.classList.contains('home')||e.classList.contains('lg')||e.hasAttribute('hreflang')){e.setAttribute('data-ob-dup',''); return}
        var p=null; try{p=LL.page(new URL(e.getAttribute('href'),location.href))}catch(er){}
        if(p&&KEYS.indexOf(p[0])>=0&&!/\bplan=/.test(e.getAttribute('href'))) e.setAttribute('data-ob-dup','')});
      [].forEach.call(h.querySelectorAll('[data-lang-switcher],select[data-i18n-lang],select#langSel'),function(e){e.setAttribute('data-ob-dup','');
        if(e.id){var lb=document.querySelector('label[for="'+e.id+'"]'); if(lb) lb.setAttribute('data-ob-dup','')}});
      var left=[].some.call(h.querySelectorAll('h1,.tag,a,button,select,input,span,p'),function(e){return !e.closest('[data-ob-dup]')&&e.offsetParent!==null&&!e.querySelector('a,button,select')&&(e.textContent.trim()||/^(SELECT|INPUT|BUTTON)$/.test(e.tagName))});
      if(!left) h.setAttribute('data-ob-empty',''); else h.removeAttribute('data-ob-empty')});
    bleed()}
  // The bar spans the window even when the page's body has padding or a maximum width.
  function bleed(){if(!bar) return; bar.style.marginLeft=bar.style.marginRight='0'; bar.style.width='';
    var r=bar.getBoundingClientRect(), W=document.documentElement.clientWidth; if(r.left||Math.round(r.width)!==W){bar.style.marginLeft=(-r.left)+'px'; bar.style.width=W+'px'}}
  window.addEventListener('resize',function(){bleed(); if(bar&&bar._hint) bar._hint()});
  // Two footnote numbers side by side read 3,7 and not 37; numbers with words between them get no comma.
  function notes(){[].forEach.call(document.querySelectorAll('sup + sup'),function(e){var p=e.previousSibling; if(p&&(p.nodeType===1||!p.textContent.trim()&&p.previousSibling===e.previousElementSibling)) e.classList.add('nx')})}
  function start(){build(); notes(); new MutationObserver(function(){build()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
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
