import { createRequire } from 'module';
const { webkit } = createRequire(import.meta.url)('playwright');const S='https://centralconcurseira.com.br/',log=[],T=process.env.SAIDA;
const b=await webkit.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'pt-BR',timezoneId:'America/Sao_Paulo'});await c.route('**/*supabase*/**',r=>r.abort());await c.addInitScript(()=>localStorage.setItem('cc-semconta','1'));
const p=await c.newPage();p.on('pageerror',e=>log.push('ERRO '+e.message.slice(0,200)));const tx=async s=>(await p.innerText(s).catch(()=>'(nada)')).replace(/\s+/g,' ');
await p.goto(S+'index.html?prova=enam-2026-2&cargo=0');await p.waitForTimeout(5000);log.push('versão '+(await p.content()).match(/const VS=(\d+)/)[1]);
try{await p.click('[data-ro=trab]',{timeout:8000});await p.click('#wn');await p.waitForTimeout(5000);await p.click('#wn');await p.waitForTimeout(2500);await p.evaluate(()=>{const x=document.querySelector('#cxDep');x&&x.click()});await p.waitForTimeout(2000);
const n=await p.evaluate(()=>{const k=Object.keys(localStorage).find(x=>/central-concurseira-v1/.test(x)),S=JSON.parse(localStorage.getItem(k)),d=new Date().toLocaleDateString('sv'),D=S.discs.find(x=>/Constitucional/.test(x.nome)),L=S.topicos.filter(t=>t.disc===D.id).slice(0,2);S.errs=[];L.forEach((t,i)=>{t.teo=t.est='2026-12-01';t.rev={st:1,due:d};if(!i)t.notas=[{d:'2026-12-01',txt:'Primeira anotação, feita na versão antiga'}]});localStorage.setItem(k,JSON.stringify(S));return L.map(t=>t.nome)});
await p.goto(S+'index.html?z=1#revisoes');await p.waitForTimeout(3500);await p.evaluate(()=>{const o=document.querySelector('#ov');if(o&&!o.hidden)document.querySelector('#mdx').click()});await p.waitForTimeout(500);log.push('assuntos '+JSON.stringify(n)+' | '+(await tx('#main')).slice(0,60));
for(let i=0;i<2;i++){const f=await tx('.rcard');await p.fill('#rvtx','Escrevi agora');await p.click('.rcard .act .btn');await p.waitForTimeout(500);log.push('cartão '+(i+1)+': '+f.slice(0,150)+' => '+(await tx('.rcard')).slice(0,260));await p.screenshot({path:T+'/vivo90-'+i+'.png'});await p.click('.rcard .nt.p');await p.waitForTimeout(600)}
log.push('depois: '+(await tx('#main')).slice(0,200));
}catch(e){log.push('PAROU '+e.message.slice(0,300));await p.screenshot({path:T+'/vivo90-0.png'})}
await p.goto(S+'cronograma-de-estudos/delegado-de-policia/');await p.waitForTimeout(1200);log.push('site: '+((await tx('body')).match(/As revisões[^.]*\./)||['?'])[0]);
console.log(log.join('\n'));await b.close();process.exit(0);
