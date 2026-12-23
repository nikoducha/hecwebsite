/* HECprep course navigation, loaded into every course by course.html.
   1. The chapter bar expands with the current chapter's sections (click to jump, highlights where you are).
   2. Header + chapter bar stay pinned while scrolling, slide away after a short pause,
      come back when you scroll up, and are always shown at the top of the page. */
(function(){
 if(window.__hecNav)return;window.__hecNav=1;
 var D=document,R=D.documentElement,top=D.querySelector('.top');
 var HIDE_AFTER_DOWN=3000,HIDE_AFTER_UP=3000,TOP_ZONE=90;
 var st=D.createElement('style');
 st.textContent=
  ':root{--hec-toph:58px}'+
  '.top .hec-unoff{margin:0 0 6px;color:var(--fg);font:600 13.5px/1.3 var(--sans,system-ui,sans-serif);text-align:center}'+
  '.top{transition:transform .28s ease}'+
  '.hec-navwrap,.navwrap{position:sticky!important;top:var(--hec-toph)!important;z-index:15;margin:0 0 18px;background:var(--bg2);border:1px solid var(--line);border-radius:14px;transition:transform .28s ease}'+
  '.hec-navwrap{padding:0}.hec-navwrap>.pagebar{position:static;border:0;background:transparent;margin:0;border-radius:14px}'+
  'html.hec-hide .top{transform:translateY(-110%)}'+
  'html.hec-hide .hec-navwrap,html.hec-hide .navwrap{transform:translateY(calc(-1*(var(--hec-toph) + 100% + 24px)))}'+
  '.hec-secs{display:flex;gap:6px;overflow-x:auto;padding:7px 10px 9px;border-top:1px dashed var(--line);scrollbar-width:thin}'+
  '.hec-secs[hidden]{display:none}'+
  '.hec-secs a{flex:none;display:flex;align-items:center;gap:7px;max-width:260px;padding:4px 11px 4px 5px;border-radius:999px;text-decoration:none;color:var(--fg2);font-size:13px;font-weight:600;border:1px solid transparent;white-space:nowrap}'+
  '.hec-secs a span{overflow:hidden;text-overflow:ellipsis}'+
  '.hec-secs a b{flex:none;display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 5px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:11px;color:var(--fg3,var(--fg2))}'+
  '.hec-secs a:hover{background:var(--card)}'+
  '.hec-secs a.on{background:var(--card);color:var(--acc);border-color:var(--acc)}'+
  '.hec-secs a.on b{background:var(--acc);border-color:var(--acc);color:var(--card)}'+
  '.hec-secs a.done b{background:var(--greenbg,var(--card));border-color:var(--green,var(--line));color:var(--green,var(--fg2))}'+
  '.sec,.glsec{scroll-margin-top:14px}'+
  /* "Report a mistake" link next to each "Got it" button */
  '.hec-report{display:inline-flex;align-items:center;gap:6px;margin:10px 0 0 14px;font-size:13.5px;font-weight:600;line-height:1.3;color:var(--fg3,var(--fg2));text-decoration:underline;text-underline-offset:2px;vertical-align:middle}'+
  '.hec-report:hover{color:var(--acc)}.hec-report:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:4px}.hec-report svg{width:14px;height:14px;flex:none}'+
  '.hec-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}'+
  '.secfoot+.hec-report{margin-left:0}@media print{.hec-report{display:none}}'+
  '@media(prefers-reduced-motion:reduce){.top,.hec-navwrap,.navwrap{transition:none}}'+
  /* course menu always above the rest of the header */
  '.top .cmenu{z-index:50}.cm-t{overflow:hidden;line-height:1.35;padding-bottom:2px;text-overflow:ellipsis;white-space:nowrap;min-width:0}'+
  /* 22 Dec 2026: the header never overlaps. One row when everything fits; otherwise the tabs move to their own row (class hec-two, set by fit()) */
  '.top .homelink,.top .cmenu,.top .ov-prog,.top .themebtn,.top #hec-lang{flex:none}'+
  '.top .cm-btn{margin:0;padding:5px 10px 5px 5px}'+
  '.top .hec-cal{flex:none;display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg);text-decoration:none}.top .hec-cal:hover{border-color:var(--acc)}@media(max-width:700px){.top .hec-cal{display:none!important}}.cm-pop .cm-cal{display:flex;align-items:center;gap:9px}'+
  '.top .cmenu{max-width:none!important}'+
  '.top .tabs{position:relative;overscroll-behavior-x:contain}'+
  '.hec-more-r{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 44px),transparent)}'+
  '.hec-more-l{-webkit-mask-image:linear-gradient(270deg,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(270deg,#000 calc(100% - 44px),transparent)}'+
  '.hec-more-l.hec-more-r{-webkit-mask-image:linear-gradient(90deg,transparent,#000 44px,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(90deg,transparent,#000 44px,#000 calc(100% - 44px),transparent)}'+
  '@media(min-width:701px){'+
   'html.hec-two .top .wrap{flex-wrap:wrap;row-gap:8px}'+
   'html.hec-two .top .cmenu{margin-right:auto}'+
   'html.hec-two .top .tabs{order:9;flex:1 0 100%}'+
  '}'+
  /* course menu: one block per semester */
  '.cm-pop .cm-sems{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px}'+
  '.cm-pop.cm-2{width:560px}'+
  '.cm-sem{display:flex;flex-direction:column;gap:2px;min-width:0;padding:4px}'+
  '.cm-sem+.cm-sem{border-left:1px solid var(--line);padding-left:8px}'+
  '.cm-pop .cm-sem small{display:block;font-size:12px;color:var(--acc2,var(--acc));padding:8px 10px 6px}'+
  /* long rows of filters become one row that scrolls sideways on a phone */
  '.pill{max-width:290px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.pill[aria-pressed=true],.fc-filter button[aria-pressed=true]{color:var(--card)!important}'+
  '.exh select,.fc-filter select,main select{max-width:100%}'+
  /* figure labels are never cut at the edge of the drawing */
  '.hecfig svg{overflow:visible}'+
  'figure .fig svg text:is(.lb,.lb2,.lb3,.lb4){paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}'+
  /* phones: header in two compact rows, chapter bars slimmer, course menu fits the screen */
  '@media(max-width:700px){'+
   '.top{padding-top:8px!important;padding-bottom:8px!important}'+
   '.top .wrap{display:grid!important;grid-template-columns:auto minmax(0,1fr) auto auto;gap:8px;align-items:center}'+
   '.top .homelink{grid-area:1/1;width:38px;height:38px;padding:0;justify-content:center;font-size:0}'+
   '.top .homelink::before{content:"\\2190";font-size:19px;line-height:1}'+
   '.top .cmenu{grid-area:1/2;min-width:0;margin:0;font-size:17px}'+
   '.top .cm-btn{max-width:100%;min-width:0;min-height:38px;gap:8px}'+
   '.top .cm-btn i{flex:none;width:28px;height:28px}'+
   '.top #hec-lang{grid-area:1/3}.top #hec-lang button{padding:8px 9px}'+
   '.top .themebtn{grid-area:1/4;width:38px;height:38px}'+
   '.top .tabs{grid-area:2/1/3/-1;overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none;-webkit-overflow-scrolling:touch}'+
   '.top .tabs::-webkit-scrollbar{display:none}'+
   '.top .tabs button{flex:1 0 auto;white-space:nowrap;padding:8px 11px;font-size:14.5px}'+
   '.top .ov-prog{display:none!important}'+
   '.cm-pop{position:fixed!important;left:12px!important;right:12px!important;top:calc(env(safe-area-inset-top,0px) + var(--hec-toph) + 6px)!important;width:auto!important;max-width:none!important;max-height:calc(100vh - var(--hec-toph) - 30px);overflow-y:auto;overscroll-behavior:contain}'+
   '.cm-pop a{padding:11px 10px}'+
   '.cm-pop.cm-2{width:auto!important}.cm-pop .cm-sems{grid-template-columns:minmax(0,1fr);gap:6px}'+
   '.cm-sem+.cm-sem{border-left:0;border-top:1px solid var(--line);padding-left:4px;padding-top:8px}'+
   '.cm-pop .cm-sem a{padding:9px 10px;min-height:44px}'+
   '.hec-row{flex-wrap:nowrap!important;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;margin-right:-16px;padding:4px 16px 6px 3px;margin-left:-3px}.hec-row::-webkit-scrollbar{display:none}'+
   '.hec-row>*{flex:none}'+
   '.hec-navwrap,.navwrap{margin-bottom:12px;border-radius:12px}'+
   '.pagebar{padding:5px 6px!important;gap:2px!important;scrollbar-width:none}.pagebar::-webkit-scrollbar{display:none}'+
   '.pagebar a{padding:4px 10px 4px 4px!important;font-size:13.5px!important;gap:6px!important}'+
   '.pagebar .ring{width:22px;height:22px}.pagebar .ring::after{width:17px;height:17px}'+
   '.hec-secs{padding:5px 6px 6px;gap:4px;scrollbar-width:none}.hec-secs::-webkit-scrollbar{display:none}'+
   '.hec-secs a{max-width:210px;font-size:12.5px;padding:3px 10px 3px 4px}.hec-secs a b{min-width:20px;height:20px}'+
  '}';
 D.head.appendChild(st);
 /* student notes, not official: first line of the header, so it is on screen when a course opens */
 if(top)(function(){var I=window.HEC_I18N,p=D.createElement('p');p.className='hec-unoff';
  p.textContent=I&&I.t?I.t('unoff_s'):'Student notes, not official HEC material';top.insertBefore(p,top.firstChild)})();
 /* long course names get "…" instead of pushing the buttons off a phone screen */
 (function(b){if(!b)return;[].slice.call(b.childNodes).forEach(function(n){if(n.nodeType===3&&n.textContent.trim()){var s=D.createElement('span');s.className='cm-t';b.replaceChild(s,n);s.appendChild(n)}})})(D.getElementById('cm-btn'));

 /* course menu: the courses are grouped under Semester 1 and Semester 2 */
 (function(p){if(!p)return;var I=window.HEC_I18N,g=function(k,f){var x=I&&I.t?I.t(k):k;return x&&x!==k?x:f};
  var S1=['statistics','mathematics','economics','financial-accounting','computer-models','management-ethics'];
  var links=[].filter.call(p.querySelectorAll('a'),function(a){return !a.classList.contains('cm-home')});if(links.length<4)return;
  var sm=p.querySelector('small');if(sm)sm.remove();
  var box=D.createElement('div');box.className='cm-sems';
  [['sem1','Semester 1',true],['sem2','Semester 2',false]].forEach(function(r){
   var c=D.createElement('div'),h=D.createElement('small');c.className='cm-sem';c.setAttribute('role','group');h.id='hec-'+r[0];h.textContent=g(r[0],r[1]);c.setAttribute('aria-labelledby',h.id);c.appendChild(h);
   links.forEach(function(a){var h2=a.getAttribute('href')||'',m=h2.match(/[?&]c=([a-z-]+)/)||h2.match(/([a-z-]+)(?:\.(?:fr|de|it))?\.html/);if((S1.indexOf(m&&m[1])>=0)===r[2])c.appendChild(a)});
   if(c.children.length>1)box.appendChild(c)});
  p.appendChild(box);p.classList.add('cm-2')})(D.getElementById('cm-pop'));

 /* the calendar page: a button in the header (computers and tablets) and a line in the course menu (everywhere) */
 (function(){var I=window.HEC_I18N,x=I&&I.t?I.t('nv_cal'):'Calendar',IC='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';
  var th=top&&top.querySelector('.themebtn');if(th){var a=D.createElement('a');a.className='hec-cal';a.href='calendar.html';a.title=x;a.setAttribute('aria-label',x);a.innerHTML=IC;th.parentNode.insertBefore(a,th)}
  var p=D.getElementById('cm-pop'),home=p&&p.querySelector('.cm-home');if(p){var b=D.createElement('a');b.href='calendar.html';b.className='cm-home cm-cal';b.innerHTML=IC+'<span></span>';b.lastChild.textContent=x;if(home)home.insertAdjacentElement('afterend',b);else p.insertBefore(b,p.firstChild)}})();

 /* one row if it fits, two if not; soft fade where a row continues sideways */
 var tabs=top&&top.querySelector('.tabs'),ROWS=[];
 function edge(el){var m=el.scrollWidth-el.clientWidth;el.classList.toggle('hec-more-l',m>2&&el.scrollLeft>4);el.classList.toggle('hec-more-r',m>2&&el.scrollLeft<m-4)}
 function watch(el){if(!el||el.__hecRow)return;el.__hecRow=1;ROWS.push(el);el.addEventListener('scroll',function(){edge(el)},{passive:true})}
 function fit(){if(!tabs)return;R.classList.remove('hec-two');if(innerWidth>700&&tabs.scrollWidth>tabs.clientWidth+1)R.classList.add('hec-two');rows()}
 function rows(){[].forEach.call(D.querySelectorAll('.exh,.fc-filter'),function(e){if(e.querySelectorAll('button').length>4){e.classList.add('hec-row');watch(e)}else e.classList.remove('hec-row')});ROWS.forEach(edge)}
 function show(el,row,smooth){if(!el||!row||row.scrollWidth<=row.clientWidth)return;var a=el.getBoundingClientRect(),b=row.getBoundingClientRect(),x=row.scrollLeft+a.left-b.left-(b.width-a.width)/2;row.scrollTo({left:x,behavior:smooth&&!matchMedia('(prefers-reduced-motion:reduce)').matches?'smooth':'auto'})}
 watch(tabs);[].forEach.call(D.querySelectorAll('.pagebar,.partbar'),watch);
 if(tabs)try{new MutationObserver(function(){show(tabs.querySelector('[aria-selected=true]'),tabs)}).observe(tabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']})}catch(e){}
 fit();addEventListener('resize',fit);
 if(D.fonts&&D.fonts.ready)D.fonts.ready.then(fit);
 [300,1200].forEach(function(ms){setTimeout(function(){fit();if(tabs)show(tabs.querySelector('[aria-selected=true]'),tabs)},ms)});
 D.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.tabs button,.exh button,.fc-filter button');if(!b)return;
  var par=b.parentNode,i=[].indexOf.call(par.children,b),x=par.scrollLeft;
  requestAnimationFrame(function(){rows();if(par.isConnected){var n=b.isConnected?b:par.children[i];par.scrollLeft=x;show(n,par,true)}else if(par.id){var q=D.getElementById(par.id);if(q){q.scrollLeft=x;show(q.children[i],q,true)}}})});

 /* sticky needs the window to be the scroller: some pages put overflow on body, which silently breaks it */
 try{if(getComputedStyle(D.body).overflowY!=='visible'||getComputedStyle(D.body).overflowX!=='visible'){
  R.style.setProperty('overflow-x','clip','important');D.body.style.setProperty('overflow','visible','important')}}catch(e){}

 /* real header height (it wraps onto two rows on phones) */
 function measure(){if(top)R.style.setProperty('--hec-toph',Math.round(top.getBoundingClientRect().height)+'px')}
 measure();addEventListener('resize',measure);
 try{new ResizeObserver(measure).observe(top)}catch(e){}

 /* one navigation block per chapter bar */
 var navs=[];
 [].forEach.call(D.querySelectorAll('.pagebar'),function(pb){
  var wrap=pb.closest('.navwrap');
  if(!wrap){wrap=D.createElement('div');wrap.className='hec-navwrap';pb.parentNode.insertBefore(wrap,pb);wrap.appendChild(pb)}
  var secs=D.createElement('nav');secs.className='hec-secs';secs.hidden=true;secs.setAttribute('aria-label','Sections');
  wrap.appendChild(secs);
  var n={pb:pb,wrap:wrap,secs:secs,view:pb.closest('.view')||D.body,topic:null,list:[],cur:-1};
  secs.addEventListener('click',function(e){var a=e.target.closest('a');if(!a)return;e.preventDefault();n.pick=+a.dataset.i;jump(n.list[n.pick])});
  navs.push(n);
 });
 function title(el){var h=el.querySelector('h3,h2');return h?h.textContent.trim():''}
 function rebuild(n){
  var t=n.view.querySelector('.topic.pg');
  var list=t?[].filter.call(t.querySelectorAll('article.sec,article.glsec'),function(a){return title(a)}):[];
  if(t===n.topic&&list.length===n.list.length)return;
  n.topic=t;n.list=list;n.cur=-1;
  n.secs.innerHTML=list.map(function(a,i){var tt=title(a).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]});
   return '<a href="#'+a.id+'" data-i="'+i+'" title="'+tt+'"><b>'+(i+1)+'</b><span>'+tt+'</span></a>'}).join('');
  n.secs.hidden=list.length<2;n.secs.scrollLeft=0;watch(n.secs);edge(n.secs);
  spy();
 }
 function spy(){
  navs.forEach(function(n){
   if(n.secs.hidden||!n.list.length)return;
   var line=innerHeight*0.3,k=0;
   for(var i=0;i<n.list.length;i++){if(n.list[i].getBoundingClientRect().top<=line)k=i;else break}
   if(innerHeight+scrollY>=D.documentElement.scrollHeight-4){for(var q=n.list.length-1;q>k;q--){if(n.list[q].getBoundingClientRect().top<innerHeight*0.85){k=q;break}}}
   if(jumping&&n.pick!=null)k=n.pick;
   var as=n.secs.children;
   for(var j=0;j<as.length;j++)as[j].classList.toggle('done',n.list[j].classList.contains('done'));
   if(k!==n.cur){
    if(as[n.cur])as[n.cur].classList.remove('on'),as[n.cur].removeAttribute('aria-current');
    n.cur=k;var a=as[k];
    if(a){a.classList.add('on');a.setAttribute('aria-current','true');
     n.secs.scrollTo({left:a.offsetLeft-n.secs.clientWidth/2+a.offsetWidth/2,behavior:'smooth'})}
   }
  });
 }
 var pending=0;
 function refresh(){if(pending)return;pending=requestAnimationFrame(function(){pending=0;navs.forEach(rebuild);reports();rows()})}
 navs.forEach(rebuild);

 /* "Report a mistake" next to every "Got it" button: opens the contact form in a new tab,
    already filled in with this course and section (contact.html?topic=error&course=…&section=…&title=…) */
 var SLUG=(new URLSearchParams(location.search).get('c')||'').replace(/[^a-z-]/g,''),I18=window.HEC_I18N;
 function tr(k,f){var x=I18&&I18.t?I18.t(k):k;return x&&x!==k?x:f}
 var REPORT=tr('report_mistake','Report a mistake'),NEWTAB=tr('report_newtab','(opens in a new tab)');
 /* French headings never start a line with ":" "?" or "!" */
 var FR=I18&&I18.lang==='fr';
 function glue(){if(!FR)return;[].forEach.call(D.querySelectorAll('h1,h2,h3,h4,h5,summary b'),function(h){if(h.__g===h.textContent)return;var w=D.createTreeWalker(h,4),n;while(n=w.nextNode())if(/ [:;?!»]/.test(n.data))n.data=n.data.replace(/ (?=[:;?!»])/g,'\u00a0');h.__g=h.textContent})}
 function reports(){glue();
  if(!SLUG)return;
  [].forEach.call(D.querySelectorAll('.got[data-got]'),function(b){
   /* the theme pins .secfoot to the top-right corner of the section: the link goes after it, at the end of the section */
   var spot=b.closest('.secfoot')||b,nx=spot.nextElementSibling;if(nx&&nx.classList.contains('hec-report'))return;
   var sec=b.closest('article.sec,article.glsec,[data-sec]'),h=sec&&sec.querySelector('h3,h2');
   var id=(sec&&sec.id)||b.getAttribute('data-got')||'';
   var a=D.createElement('a');a.className='hec-report';a.target='_blank';a.rel='noopener';
   a.href='contact.html?topic=error&course='+encodeURIComponent(SLUG)+(id?'&section='+encodeURIComponent(id):'')+
    (h?'&title='+encodeURIComponent(h.textContent.replace(/\s+/g,' ').trim().slice(0,150)):'');
   a.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-2 4 2 4H5"/></svg><span></span><span class="hec-sr"></span>';
   a.children[1].textContent=REPORT;a.children[2].textContent=' '+NEWTAB;
   spot.insertAdjacentElement('afterend',a);
  });
 }
 reports();

 /* Header percentage = sections marked "Got it", the same number as the course card on the hub (index.html).
    The course's own figure (notes and practice together) stays in the Tracker tab, under its own name. */
 (function(){
  var txt=D.getElementById('ovtxt'),bar=D.getElementById('ovbar'),box=txt&&txt.closest('.ov-prog'),sum=D.getElementById('tsum');
  if(!txt||!bar)return;
  function put(){
   var all=D.querySelectorAll('.got[data-got]').length,on=D.querySelectorAll('.got[data-got][aria-pressed="true"]').length;if(!all)return;
   var p=Math.min(100,Math.round(100*on/all))+'%';
   if(txt.textContent!==p)txt.textContent=p;
   if(bar.style.width!==p)bar.style.width=p;
   var x=I18&&I18.t?I18.t('prog_secs',on,all):on+' / '+all;if(box&&box.title!==x)box.title=x;
  }
  function name(){var h=sum&&sum.querySelector('.card p'),x=tr('prog_all','Overall: notes and practice');if(h&&h.textContent!==x)h.textContent=x}
  put();name();
  try{new MutationObserver(put).observe(txt,{childList:true,characterData:true,subtree:true});
   if(sum)new MutationObserver(name).observe(sum,{childList:true})}catch(e){}
 })();
 try{new MutationObserver(refresh).observe(D.querySelector('main')||D.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']})}catch(e){}

 /* show / hide */
 var hidden=false,timer=0,lastY=scrollY,hover=false,jumping=0;
 function set(h){if(h===hidden)return;hidden=h;R.classList.toggle('hec-hide',h)}
 function busy(){var p=D.getElementById('cm-pop');return hover||(p&&!p.hidden)||kbFocus()}
 function kbFocus(){var a=D.activeElement;if(!a||a===D.body)return false;var inBar=(top&&top.contains(a))||navs.some(function(n){return n.wrap.contains(a)});try{return inBar&&a.matches(':focus-visible')}catch(e){return false}}
 function arm(ms){clearTimeout(timer);timer=setTimeout(function(){if(scrollY>TOP_ZONE&&!busy())set(true)},ms)}
 function onScroll(){
  var y=scrollY,dy=y-lastY;lastY=y;
  if(y<=TOP_ZONE){clearTimeout(timer);set(false);return}
  if(jumping)return;
  if(dy<-3){set(false);arm(HIDE_AFTER_UP)}
  else if(dy>3&&!hidden)arm(HIDE_AFTER_DOWN);
 }
 addEventListener('scroll',function(){onScroll();spy()},{passive:true});
 function jump(a){
  if(!a)return;
  jumping=1;clearTimeout(timer);
  var y=a.getBoundingClientRect().top+scrollY-14;
  set(y>TOP_ZONE);
  scrollTo({top:y,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  spy();setTimeout(function(){spy();jumping=0;lastY=scrollY;navs.forEach(function(n){n.pick=null})},800);
 }
 function hov(el){if(!el)return;el.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse'){hover=true;clearTimeout(timer)}});
  el.addEventListener('pointerleave',function(e){if(e.pointerType==='mouse'){hover=false;if(!hidden&&scrollY>TOP_ZONE)arm(HIDE_AFTER_UP)}})}
 hov(top);navs.forEach(function(n){hov(n.wrap)});
 /* mouse at the very top edge of the window brings the bar back */
 addEventListener('mousemove',function(e){if(hidden&&e.clientY<14){set(false);arm(HIDE_AFTER_UP)}},{passive:true});
 /* keyboard users: tabbing into the bar shows it */
 D.addEventListener('focusin',function(e){if(hidden&&(top&&top.contains(e.target)||navs.some(function(n){return n.wrap.contains(e.target)}))){set(false);arm(HIDE_AFTER_UP)}});
 /* opening another tab or chapter goes to the top: show the bar */
 D.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[role=tab],.pgb,.pagebar a,.partbar button')){set(false)}},true);
})();
