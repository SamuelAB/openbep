/* OpenBEP parameter cards: click a parameter anywhere on the site and see, in place, what the parameters page says about it.
   Markup: any element with data-pc="<Revit name>" opens or closes the card. Inside a table row it opens as a new row under it;
   elsewhere it opens right after the element. An element with data-pcth="<Revit name>" gets the parameter's drawing.
   Data: parameters/card.json (+ fr/, ja/) written by names/build_names.py, and assets/param-drawings.json.
   Use: <script src="/assets/param-card.js"></script>, then OBPC.paint() after the page redraws (the page's language is read from
   <html lang>, or set with OBPC.lang = 'fr'). */
(function(){
  var ROOT=(function(){var s=document.currentScript&&document.currentScript.src||''; return s?s.replace(/assets\/param-card\.js.*$/,''):'/'})();
  var T={
    en:{col:': ',per:'What it holds depends on the element',bi:'Built into Revit',sh:'OpenBEP shared parameter',dt:'Data type',sc:'Set on',t:'Type',i:'Instance',grp:'Group',vals:'Allowed values, type one exactly as shown',valsm:'Allowed values, type one or more, joined with " / "',fmt:'Exact format',eg:'For example:',list:"Pick from Revit's own list",open:'Open on the parameters page',alt:'In French:',opt:'Optional: asked only when the owner switches it on.',show:'Show what it means',hide:'Close',none:'Not on the OpenBEP parameter list. The owner or the team describes it in the plan.'},
    fr:{col:'\u00a0: ',per:'Ce qu’il contient dépend de l’élément',bi:'Intégré à Revit',sh:'Paramètre partagé PEB ouvert',dt:'Type de donnée',sc:'Se remplit sur',t:'Type',i:'Occurrence',grp:'Groupe',vals:'Valeurs permises, en écrire une exactement comme ci-dessous',valsm:'Valeurs permises, en écrire une ou plusieurs, séparées par « / »',fmt:'Format exact',eg:'Par exemple :',list:'Choisir dans la liste de Revit (noms anglais)',open:'Ouvrir dans la page des paramètres',alt:'En anglais :',opt:'Facultatif : demandé seulement si le donneur d’ouvrage l’active.',show:'Voir ce qu’il veut dire',hide:'Fermer',none:'Pas dans la liste de paramètres PEB ouvert. Le donneur d’ouvrage ou l’équipe le décrit dans le plan.'},
    ja:{col:'：',per:'入力内容は要素によって異なります',bi:'Revit に組み込み',sh:'OpenBEP 共有パラメータ',dt:'データ型',sc:'入力先',t:'タイプ',i:'インスタンス',grp:'グループ',vals:'使用できる値（1つを表記どおりに入力）',valsm:'使用できる値（1つ以上を「 / 」でつないで入力）',fmt:'書式',eg:'例：',list:'Revit標準のリストから選択（英語名）',open:'パラメータのページで開く',alt:'',opt:'任意：発注者が有効にした場合のみ求められます。',show:'意味を見る',hide:'閉じる',none:'OpenBEP のパラメータ一覧にはありません。発注者またはチームが計画書で説明します。'}};
  var CARD={}, DRAW=null, asked={}, askedD=0;
  function L(){var l=OBPC.lang||(document.documentElement.lang||'en').slice(0,2); return T[l]?l:'en'}
  function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function load(){var l=L();
    if(!asked[l]){asked[l]=1; fetch(ROOT+'parameters/'+(l==='en'?'':l+'/')+'card.json').then(function(r){return r.json()}).then(function(c){CARD[l]=c; paint()}).catch(function(){})}
    if(!askedD){askedD=1; fetch(ROOT+'assets/param-drawings.json').then(function(r){return r.json()}).then(function(d){DRAW=d; paint()}).catch(function(){})}}
  function get(n){var c=CARD[L()]; return c&&c[n]||null}
  function pic(c){return DRAW&&c&&c.pi&&DRAW[c.pi]||''}
  function codes(a){return '<span class="pc-vals">'+a.map(function(x){return '<code>'+esc(x)+'</code>'}).join(' ')+'</span>'}
  function card(n){var t=T[L()], c=get(n);
    if(!CARD[L()]) return '<div class="pc-card" data-pcok="0" data-notr><p class="pc-no">…</p></div>';
    if(!c) return '<div class="pc-card" data-pcok="1" data-notr><div><p class="pc-cn"><code>'+esc(n)+'</code></p><p class="pc-no">'+esc(t.none)+'</p></div></div>';
    var sc=c.s==='both'?t.t+' / '+t.i:c.s==='type'?t.t:c.s==='instance'?t.i:'';
    var how=(c.fill?'<p class="pc-fill">'+esc(c.fill)+'</p>':'')+
      (c.list?'<p><b>'+esc(t.list)+'</b></p>'+c.list.map(function(x){return '<p>'+esc(x[0])+': '+codes(x[1])+'</p>'}).join(''):'')+
      (c.vals?'<p><b>'+esc(c.many?t.valsm:t.vals)+'</b>'+(c.part?' '+esc(c.part):'')+'</p><p>'+codes(c.vals)+'</p>':c.fmt?'<p><b>'+esc(t.fmt)+'</b> '+esc(c.fmt)+'</p>':'')+
      (c.ex&&!c.vals?'<p>'+esc(t.eg)+' <code>'+esc(c.ex)+'</code></p>':'')+
      (c.per?'<p><b>'+esc(t.per)+'</b></p><ul class="pc-per">'+c.per.map(function(x){return '<li><b>'+esc(x[0])+'</b>'+t.col+esc(x[1])+(x[2]?' <code>'+esc(x[2])+'</code>':'')+'</li>'}).join('')+'</ul>':'');
    return '<div class="pc-card" data-pcok="1" data-notr>'+(pic(c)?'<span class="pc-big pi">'+pic(c)+'</span>':'')+'<div>'+
      '<p class="pc-cn"><code>'+esc(c.n)+'</code> <small>'+esc(c.b?t.bi:t.sh)+'</small></p>'+
      (c.g?'<p class="pc-guid">GUID '+esc(c.g)+'</p>':'')+(c.a&&t.alt?'<p class="pc-guid">'+esc(t.alt)+' '+esc(c.a)+'</p>':'')+
      '<p class="pc-cl">'+esc(c.l)+'</p>'+(c.d?'<p>'+esc(c.d)+'</p>':'')+(c.opt?'<p class="pc-opt">'+esc(t.opt)+'</p>':'')+
      '<dl>'+(c.t?'<dt>'+esc(t.dt)+'</dt><dd>'+esc(c.t)+(c.u?' ('+esc(c.u)+')':'')+'</dd>':'')+(sc?'<dt>'+esc(t.sc)+'</dt><dd>'+esc(sc)+'</dd>':'')+(c.gr?'<dt>'+esc(t.grp)+'</dt><dd>'+esc(c.gr)+'</dd>':'')+'</dl>'+how+
      '<p class="pc-go"><a href="'+esc(ROOT+'parameters/'+(L()==='en'?'':L()+'/')+'#'+encodeURIComponent(c.n))+'" target="_blank" rel="noopener">'+esc(t.open)+' →</a></p></div></div>'}
  // The card that belongs to a trigger: the next sibling, or the next table row.
  function slot(b){var tr=b.hasAttribute('data-pcrow')&&b.closest('tr'); if(tr){var nx=tr.nextElementSibling; return nx&&nx.classList.contains('pc-row')&&nx.dataset.pcfor===b.dataset.pc?nx:null}
    var x=b.nextElementSibling; return x&&x.classList.contains('pc-card')?x:null}
  function toggle(b){var cur=slot(b), n=b.dataset.pc; load();
    if(cur){cur.remove(); b.setAttribute('aria-expanded','false'); return}
    var tr=b.hasAttribute('data-pcrow')&&b.closest('tr');
    if(tr){var r=document.createElement('tr'); r.className='pc-row'; r.dataset.pcfor=n; r.innerHTML='<td colspan="'+tr.children.length+'">'+card(n)+'</td>'; tr.after(r)}
    else b.insertAdjacentHTML('afterend',card(n));
    b.setAttribute('aria-expanded','true')}
  // Fill drawings and cards that were waiting for the data.
  function paint(){
    if(DRAW) [].forEach.call(document.querySelectorAll('[data-pcth]'),function(s){if(s.firstChild) return; var c=get(s.dataset.pcth)||{pi:s.dataset.pcth}; var p=pic(c); if(p){s.innerHTML=p; s.classList.add('on','pi')}});
    [].forEach.call(document.querySelectorAll('[data-pc][aria-expanded="true"]'),function(b){var cur=slot(b); if(!cur) return; var k=cur.querySelector('.pc-card')||cur; if(k.dataset.pcok!=='1'&&CARD[L()]) k.outerHTML=card(b.dataset.pc)});
    // A name marked data-pcn shows the parameter's name in the page language (the French list on French pages).
    [].forEach.call(document.querySelectorAll('[data-pc] code[data-pcn]'),function(k){var c=get(k.closest('[data-pc]').dataset.pc); var n=c&&c.n||k.dataset.pcn; if(k.textContent!==n) k.textContent=n});
    if(document.querySelector('[data-pcth],[data-pcn]')) load()}
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-pc]'); if(!b||e.target.closest('a')) return; e.preventDefault(); e.stopPropagation(); toggle(b)},true);
  var css='.pc-card{display:flex;flex-wrap:wrap;gap:12px 16px;margin:6px 0 10px;padding:10px 12px;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:8px;background:var(--bg);font-size:.88rem;color:var(--ink);text-align:left;font-weight:400;white-space:normal}'+
    '.pc-card>div{flex:1 1 13rem;min-width:0}.pc-card p{margin:3px 0}.pc-card code{overflow-wrap:anywhere;font-family:var(--f-mono,ui-monospace,monospace)}.pc-big{flex:none}.pc-big svg{display:block;width:160px;height:112px}'+
    '.pc-cn code{font-size:.92rem;font-weight:700}.pc-cn small,.pc-guid{color:var(--muted);font-size:.78rem;overflow-wrap:anywhere}.pc-cl{font-weight:600}.pc-opt,.pc-fill{color:var(--muted)}.pc-fill{font-weight:600;color:var(--ink)}'+
    '.pc-card dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:6px 0}.pc-card dt{color:var(--muted)}.pc-card dd{margin:0}'+
    '.pc-per{margin:4px 0 6px;padding-left:18px}.pc-per li{margin:2px 0}'+
    '.pc-vals code{display:inline-block;margin:1px 2px 1px 0;padding:0 5px;border:1px solid var(--line);border-radius:4px;font-size:.8rem}.pc-go a{font-weight:600}.pc-no{color:var(--muted)}'+
    'tr.pc-row>td{background:var(--sunk,var(--bg));padding:4px 8px}'+
    '.pcb{display:flex;gap:8px;align-items:flex-start;width:100%;text-align:left;background:none;border:1px solid transparent;border-radius:6px;padding:2px 4px 2px 2px;font:inherit;color:inherit;cursor:pointer}'+
    '.pcb:hover,.pcb[aria-expanded=true]{border-color:var(--line);background:var(--bg)}.pcb:focus-visible{outline:2px solid var(--accent);outline-offset:1px}'+
    '.pcb .pc-nm{display:flex;flex-direction:column;min-width:0;line-height:1.3}.pcb code{font-family:var(--f-mono,ui-monospace,monospace);font-size:.82rem;font-weight:700;overflow-wrap:anywhere;color:var(--accent)}'+
    '.pcb .pc-more{font-size:.75rem;color:var(--accent);white-space:nowrap}'+
    '.pc-th{flex:none;width:52px;height:37px;border-radius:4px;background:var(--surface,var(--bg));border:1px solid var(--line);overflow:hidden}.pc-th svg{display:block;width:100%;height:100%}.pc-th.pi{display:block;margin:0}.pc-th:not(.on){visibility:hidden}'+
    '.pc-sc{display:inline-block;margin-top:2px;padding:0 6px;border:1px solid var(--line);border-radius:999px;font-size:.72rem;color:var(--muted);width:max-content}'+
    '@media print{.pc-card,.pc-row{display:none}}';
  if(!document.querySelector('link[href*="param-drawings.css"]')){var lk=document.createElement('link'); lk.rel='stylesheet'; lk.href=ROOT+'assets/param-drawings.css'; document.head.appendChild(lk)}
  var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
  window.OBPC={lang:null,paint:paint,card:card,load:load,T:T};
  // Pages that switch language after loading (translations/i18n.js sets <html lang>) get their cards and names again.
  new MutationObserver(function(){if(!OBPC.lang) paint()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if(document.readyState!=='loading') paint(); else document.addEventListener('DOMContentLoaded',paint);
})();
