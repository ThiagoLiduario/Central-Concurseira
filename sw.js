const V='cc-v86';
const SHELL=['./','index.html','config.js','conheca.html','marca/site.css','marca/vertical.js','marca/anki.js','marca/lei.js','marca/avatar.js','marca/artigos.js','catalogo/artigos.json','marca/escolha.js','marca/conta.js','marca/plano.webp','manifest.webmanifest','icons/logo.svg','icons/icon-192.png','icons/icon-512.png','icons/maskable-192.png','icons/maskable-512.png','icons/apple-touch-icon.png','fontes/atkinson.woff2','fontes/digitos.woff2'];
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
