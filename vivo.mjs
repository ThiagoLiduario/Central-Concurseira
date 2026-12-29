import fs from 'fs';import { createRequire } from 'module';
const { webkit } = createRequire(import.meta.url)('playwright');const S='https://centralconcurseira.com.br/',log=[];
const b=await webkit.launch();const c=await b.newContext({viewport:{width:390,height:780},isMobile:true,hasTouch:true,locale:'pt-BR',timezoneId:'America/Sao_Paulo'});await c.route('**/*supabase*/**',r=>r.abort());
for(let i=0;i<30;i++){const t=await(await c.request.get(S+'sw.js?x='+i+Date.now())).text();if(t.includes('cc-v86')){log.push('no ar na tentativa '+i);break}await new Promise(r=>setTimeout(r,8000))}
const p=await c.newPage();p.on('pageerror',e=>log.push('ERRO '+e.message.slice(0,200)));const tx=async()=>(await p.innerText('#main').catch(()=>'(nada)')).replace(/\s+/g,' ').slice(0,130);
await p.goto(S+'index.html?x='+Date.now());await p.waitForTimeout(6000);log.push('app: '+await tx());
await p.goto(S+'index.html?prova=tjsp-serv-2026&cargo=0');await p.waitForTimeout(4500);
try{await p.click('[data-ro=trab]',{timeout:6000});await p.click('#wn');await p.waitForTimeout(2500);await p.click('#wn');await p.waitForTimeout(1500);await p.click('#cxDep');await p.waitForTimeout(3500);log.push('agora: '+await tx());await p.click('#tgo');await p.waitForTimeout(1500);log.push('estudando: '+await tx());log.push('barra: '+(await p.innerText('#bn')).replace(/\s+/g,' '))}catch(e){log.push('FALHOU '+e.message.split('\n')[0])}
console.log('== Safari '+b.version()+'\n'+log.join('\n'));await b.close();process.exit(0);
