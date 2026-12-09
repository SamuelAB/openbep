/* Long essay pages (why, formats, model-ownership, one-model) made easier to scan, in every language.
   - "On this page": a list of the sections, under the summary box.
   - A long section shows its first paragraphs; the rest opens with one click. Nothing is removed:
     find in page, a link to an anchor inside, and printing all open the folded text.
   - The source list is folded too; a footnote number opens it at the right source. */
(function(){
  if(typeof document==='undefined') return;
  var L=(document.documentElement.lang||'en').slice(0,2);
  var T={
    en:{toc:'On this page',more:'Read the rest of this section',less:'Fold this section',src:'Show the {n} sources',srcOpen:'Hide the sources'},
    fr:{toc:'Sur cette page',more:'Lire la suite de cette section',less:'Replier cette section',src:'Afficher les {n} sources',srcOpen:'Masquer les sources'},
    ja:{toc:'このページの内容',more:'このセクションの続きを読む',less:'このセクションを閉じる',src:'出典{n}件を表示',srcOpen:'出典を閉じる'}
  }[L]||null;
  if(!T) T={toc:'On this page',more:'Read the rest of this section',less:'Fold this section',src:'Show the {n} sources',srcOpen:'Hide the sources'};
  // Keep at least this many blocks open at the top of a section, and only fold a section that is really long.
  var KEEP=2, MIN_BLOCKS=4, MIN_CHARS=1500;
  function slug(s,i){return 'sec-'+(s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||i)}
  function run(){
    var main=document.querySelector('main'); if(!main||main.dataset.essay) return; main.dataset.essay='1';
    var heads=[].filter.call(main.children,function(e){return e.tagName==='H2'});
    if(heads.length<4) return;
    heads.forEach(function(h,i){if(!h.id) h.id=slug(h.textContent,i)});
    // Sections: an h2 and the blocks after it, up to the next h2.
    heads.forEach(function(h){
      if(h.id==='sources'||h.hasAttribute('data-nofold')) return;
      var blocks=[],n=h.nextElementSibling;
      while(n&&n.tagName!=='H2'&&!(n.querySelector&&n.querySelector(':scope > h2'))){blocks.push(n);n=n.nextElementSibling}
      var chars=blocks.reduce(function(s,b){return s+b.textContent.length},0);
      if(blocks.length<MIN_BLOCKS||chars<MIN_CHARS) return;
      // Keep the first blocks, plus a picture right after them; fold the rest.
      var k=KEEP; while(k<blocks.length&&blocks[k-1]&&/^(FIGURE|H3|H4)$/.test(blocks[k-1].tagName)) k++;
      var rest=blocks.slice(k); if(rest.length<2) return;
      var d=document.createElement('details'); d.className='more';
      var s=document.createElement('summary'); s.textContent=T.more; d.appendChild(s);
      rest[0].parentNode.insertBefore(d,rest[0]); rest.forEach(function(b){d.appendChild(b)});
      d.addEventListener('toggle',function(){s.textContent=d.open?T.less:T.more});
    });
    // Sources: folded, with their count.
    var ol=main.querySelector('ol.sources');
    if(ol&&!ol.closest('details')){
      var n=ol.querySelectorAll(':scope > li').length, d=document.createElement('details'); d.className='more srcs';
      var s=document.createElement('summary'), lab=T.src.replace('{n}',n); s.textContent=lab; d.appendChild(s);
      ol.parentNode.insertBefore(d,ol); d.appendChild(ol);
      d.addEventListener('toggle',function(){s.textContent=d.open?T.srcOpen:lab});
    }
    // On this page.
    var nav=document.createElement('nav'); nav.className='toc'; nav.setAttribute('aria-label',T.toc);
    nav.innerHTML='<b></b><ol></ol>'; nav.firstChild.textContent=T.toc;
    heads.forEach(function(h){var li=document.createElement('li'),a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent.trim();li.appendChild(a);nav.lastChild.appendChild(li)});
    var key=main.querySelector(':scope > .box.key');
    if(key) key.parentNode.insertBefore(nav,key.nextSibling); else heads[0].parentNode.insertBefore(nav,heads[0]);
    // A link to something folded opens it first.
    function reveal(id){var t=id&&document.getElementById(id); if(!t) return;
      for(var p=t;p;p=p.parentElement) if(p.tagName==='DETAILS'&&!p.open) p.open=true;
      t.scrollIntoView({block:'start'})}
    document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]'); if(!a) return; var id=decodeURIComponent(a.getAttribute('href').slice(1)), t=document.getElementById(id); if(!t||!t.closest('details:not([open])')) return; e.preventDefault(); history.pushState(null,'','#'+id); reveal(id)});
    addEventListener('hashchange',function(){reveal(decodeURIComponent(location.hash.slice(1)))});
    if(location.hash) reveal(decodeURIComponent(location.hash.slice(1)));
    addEventListener('beforeprint',function(){[].forEach.call(document.querySelectorAll('details.more'),function(d){d.open=true})});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',run); else run();
})();
