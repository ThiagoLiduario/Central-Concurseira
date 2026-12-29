import fs from 'node:fs';import { chromium } from 'playwright';
fs.mkdirSync('saida',{recursive:true});const O=[],S='https://centralconcurseira.com.br/';
const g=async(u,r)=>{const x=await fetch(S+u+(u.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'});const t=await x.text();O.push(u+' '+x.status+' '+(r?(t.match(r)||['-'])[0]:t.length));return t};
await g('sw.js',/cc-v\d+/);await g('index.html',/const VS=\d+/);await g('catalogo/editais/dpu-membro-2026.json',/"reg":"[^"]+"/);
for(const p of ['dpu-defensor-publico-federal','cartorios-titular-de-cartorio','dpe-to-defensor-publico','mp-rj-promotor-de-justica-substituto','pc-ms-delegado-de-policia','dpu-agente-administrativo','pc-mg-delegado-de-policia-substituto'])await g('edital-verticalizado/'+p+'/',/<title>[^<]*/);
const b=await chromium.launch(),c=await b.newContext({viewport:{width:390,height:844},locale:'pt-BR',timezoneId:'America/Sao_Paulo'}),p=await c.newPage(),E=[];p.on('pageerror',e=>E.push(e.message));
await p.goto(S+'?prova=dpu-membro-2026&cargo=0');await p.waitForTimeout(3500);O.push('abre: '+(await p.innerText('body')).replace(/\s+/g,' ').slice(0,200));O.push('erros: '+E.join(' | '));await b.close();
fs.writeFileSync('saida/_log.txt',O.join('\n')+'\n');console.log(O.join('\n'));
