import { createRequire } from 'module';
const { webkit } = createRequire(import.meta.url)('playwright');const S='https://centralconcurseira.com.br/',log=[],T=process.env.SAIDA;
const b=await webkit.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'pt-BR',timezoneId:'America/Sao_Paulo'});await c.route('**/*supabase*/**',r=>r.abort());await c.addInitScript(()=>localStorage.setItem('cc-semconta','1'));
const p=await c.newPage();p.on('pageerror',e=>log.push('ERRO '+e.message.slice(0,200)));
await p.goto(S+'index.html?prova=trf5-juiz-2026&cargo=0');await p.waitForTimeout(5000);log.push('versão '+(await p.content()).match(/const VS=(\d+)/)[1]);
try{await p.click('[data-ro=trab]',{timeout:8000});await p.click('#wn');await p.waitForTimeout(6000);log.push('pronto: '+(await p.innerText('#main')).replace(/\s+/g,' ').slice(0,120));await p.click('#wn');await p.waitForTimeout(2500);await p.evaluate(()=>{const x=document.querySelector('#cxDep');x&&x.click()});await p.waitForTimeout(2500);
await p.evaluate(()=>{location.hash='agora'});await p.waitForTimeout(1500);log.push('agora: '+(await p.innerText('#main')).replace(/\s+/g,' ').slice(0,200));
await p.evaluate(()=>{location.hash='cronograma'});await p.waitForTimeout(1500);await p.click('#main button:has-text("Ajustar plano")');await p.waitForTimeout(600);await p.click('#mdb button:text-is("Mudar")');await p.waitForTimeout(700);log.push('opções: '+await p.evaluate(()=>JSON.stringify([...document.querySelectorAll('[data-gt]')].map(e=>{const r=e.getBoundingClientRect();return[Math.round(r.width),Math.round(r.height)]}))));await p.screenshot({path:T+'/vivo89.png'});
}catch(e){log.push('PAROU '+e.message.slice(0,300));await p.screenshot({path:T+'/vivo89.png'})}
await p.goto(S+'conheca.html');await p.waitForTimeout(1500);log.push('site: '+await p.evaluate(()=>document.querySelector('img[src*="lei.webp"]').alt));
console.log(log.join('\n'));await b.close();process.exit(0);
