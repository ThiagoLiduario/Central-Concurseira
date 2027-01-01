const V='cc-v100';
const SHELL=['./','index.html','config.js','conheca.html','marca/site.css','marca/vertical.js','marca/anki.js','marca/lei.js','marca/avatar.js','marca/artigos.js','catalogo/artigos.json','marca/escolha.js','marca/conta.js','marca/plano.webp','manifest.webmanifest','icons/logo.svg','icons/icon-192.png','icons/icon-512.png','icons/maskable-192.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/aviso-96.png','fontes/atkinson.woff2','fontes/digitos.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
/* conteúdo compartilhado de outro app: guarda no aparelho e abre a Central, que pergunta onde colocar */
function guarda(o){return new Promise((ok,no)=>{const r=indexedDB.open('cc-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('f','readwrite');t.objectStore('f').put(o,'recebido');t.oncomplete=()=>ok();t.onerror=()=>no(t.error)}})}
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
  if(r.method==='POST'&&u.origin===location.origin&&u.pathname.endsWith('/compartilhar')){e.respondWith((async()=>{const base=u.pathname.replace(/compartilhar$/,'');try{const f=await r.formData();await guarda({title:f.get('title')||'',text:f.get('text')||'',url:f.get('url')||'',files:f.getAll('files').filter(x=>x&&x.size)});return Response.redirect(base+'?recebido=1#agora',303)}catch(x){return Response.redirect(base+'#agora',303)}})());return}
  if(r.method!=='GET')return;
  // app: rede primeiro (a página sempre confere com o servidor), cache se offline; pdf.js do CDN: cache primeiro
  if(u.origin===location.origin){e.respondWith((r.mode==='navigate'?fetch(r,{cache:'no-cache'}):fetch(r)).then(res=>{if(res.ok&&!u.search){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('index.html'):Response.error()))));return}
  if(u.hostname==='cdnjs.cloudflare.com'){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})))}});
/* ===== Notificações do site =====
   A nuvem manda só o tipo e o horário. O texto vem da agenda que o app deixou neste aparelho, com os números conferidos agora.
   As regras são as mesmas do app Android (Lembretes.java). k: l lembrete, f fim do bloco, p fim da pausa, m dúvida nova, t teste */
const ler=k=>new Promise(ok=>{try{const r=indexedDB.open('cc-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onerror=()=>ok(null);r.onsuccess=()=>{const q=r.result.transaction('f','readonly').objectStore('f').get(k);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null)}}catch(e){ok(null)}});
const dia=()=>{const x=new Date();return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const fmt=m=>{if(m<=0)return'0h';if(m<60)return m+'min';const h=Math.floor(m/60),r=m%60;return h+'h'+(r?String(r).padStart(2,'0'):'')};
function lembrete(o,q){const L=(o&&o.ag||[]).filter(x=>Math.abs(x.at/1000-q)<=60).sort((a,b)=>Math.abs(a.at/1000-q)-Math.abs(b.at/1000-q)),x=L[0],s=o&&o.st,v=s&&s.d===dia();if(!x||v&&s.timer)return null;
  const mi=v?s.min:0,me=x.meta||0,rv=v?s.rev:x.rv||0;for(const c of String(x.cond||'').split(',')){if(c==='nostudy'&&mi>0||c==='behind'&&(me<=0||mi>=me*.6)||c==='metaok'&&(me<=0||mi<me)||c==='rev'&&rv<=0||c.startsWith('lt:')&&mi>=+c.slice(3))return null}
  const f=t=>String(t).split('{feito}').join(fmt(mi)).split('{meta}').join(fmt(me)).split('{falta}').join(fmt(Math.max(0,me-mi))).split('{pct}').join((me>0?Math.min(100,Math.round(mi*100/me)):0)+'%').split('{rev}').join(rv).split('{semfeito}').join(fmt(s?s.sem:0));
  return{t:f(x.t),b:f(x.b),tag:'lembrete',h:x.hash||'agora',c:x.cmd||''}}
async function avisa(d){const k=d.k,q=+d.q||Date.now()/1000,J=await self.clients.matchAll({type:'window',includeUncontrolled:true}),vis=J.some(c=>c.visibilityState==='visible');let n=null;
  if(k==='m')n={t:'Dúvida nova na Central',b:'Alguém pediu ajuda. Toque para responder.',tag:'duvida',h:'ajustes/atende'};
  else if(k==='t')n={t:'Notificações ligadas',b:'É assim que a Central vai te avisar.',tag:'teste',h:'agora'};
  else{let o=null;try{o=JSON.parse(await ler('aviso')||'null')}catch(e){}
    if(k==='l')n=lembrete(o,q);else{const T=o&&o.st&&o.st.timer;if(!vis&&T&&!T.pz&&Math.abs(T.fim/1000-q)<=90)n=k==='p'?{t:'Pausa encerrada',b:'Hora do próximo bloco.',tag:'fim',h:'agora'}:{t:'Bloco concluído!',b:'Toque para registrar a sessão.',tag:'fim',h:'agora'}}}
  const R=self.registration;if(n)return R.showNotification(n.t,{body:n.b,tag:n.tag,renotify:true,icon:'icons/icon-192.png',badge:'icons/aviso-96.png',lang:'pt-BR',data:{h:n.h,c:n.c||''},...(k==='l'?{}:{vibrate:[300,150,300]})});
  /* a situação mudou desde a última conferência (já estudou, por exemplo). O navegador exige mostrar algo, então aparece sem som e some */
  if(!vis){await R.showNotification('Central Concurseira',{body:'Tudo em dia.',tag:'quieto',silent:true,badge:'icons/aviso-96.png'});(await R.getNotifications({tag:'quieto'})).forEach(x=>x.close())}}
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){}e.waitUntil(avisa(d))});
self.addEventListener('notificationclick',e=>{e.notification.close();const a=e.notification.data||{},h=a.h||'agora';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const w=L.find(c=>/\/(index\.html)?([?#]|$)/.test(c.url.slice(self.registration.scope.length-1)));
  if(w)return w.focus().then(c=>(c||w).postMessage({av:{h,c:a.c}}));return self.clients.openWindow(self.registration.scope+'index.html'+(a.c?'?av='+a.c:'')+'#'+h)}))});
