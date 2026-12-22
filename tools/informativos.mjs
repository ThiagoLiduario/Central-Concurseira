// Confere o número do último informativo do STF e do STJ nas páginas oficiais e atualiza catalogo/informativos.json.
// Só grava número maior que o atual e plausível (no máximo 12 a mais); se a página não abrir, mantém o que havia.
import fs from 'node:fs';
const F='catalogo/informativos.json',J=JSON.parse(fs.readFileSync(F,'utf8'));
const MES={janeiro:1,fevereiro:2,'março':3,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
const data=t=>{const m=String(t).toLowerCase().match(/(\d{1,2})[ºo°]?\s+de\s+([a-zç]+)\s+de\s+(\d{4})/);if(!m||!MES[m[2]])return null;return `${m[3]}-${String(MES[m[2]]).padStart(2,'0')}-${m[1].padStart(2,'0')}`};
const limpa=h=>h.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&ordm;|&#186;/g,'º').replace(/&ccedil;/g,'ç').replace(/&ecirc;/g,'ê').replace(/\s+/g,' ');
async function pega(u){const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143 Safari/537.36','Accept-Language':'pt-BR'},signal:AbortSignal.timeout(40000)});if(!r.ok)throw new Error(r.status);const b=Buffer.from(await r.arrayBuffer());let t=b.toString('utf8');if(t.includes('\uFFFD'))t=b.toString('latin1');return limpa(t)}
const fontes={
 stf:[['https://www.stf.jus.br/arquivo/informativo/documento/informativo.htm',/N[ºo°]\s*(\d{4})\/20\d\d\s+Data de divulga[çc][ãa]o:\s*(\d{1,2}[ºo°]?\s+de\s+\S+\s+de\s+\d{4})/i]],
 stj:[['https://scon.stj.jus.br/jurisprudencia/externo/informativo/',/Informativo(?: de Jurisprud[êe]ncia)?\s+n[ºo°.]*\s*(\d{3,4})\s*-?\s*(\d{1,2}[ºo°]?\s+de\s+\S+\s+de\s+\d{4})/i]]};
let mudou=false;
for(const[k,L]of Object.entries(fontes))for(const[u,re]of L){try{const t=await pega(u),m=t.match(re);if(!m){console.log(k,'página sem o padrão esperado');continue}const n=+m[1],d=data(m[2]);console.log(k,n,d);if(n>J[k].n&&n<=J[k].n+12&&d){J[k]={n,d};mudou=true}break}catch(e){console.log(k,'falhou:',e.message)}}
if(mudou){J.conferido=new Date().toISOString().slice(0,10);fs.writeFileSync(F,JSON.stringify(J,null,1)+'\n');console.log('atualizado')}else console.log('sem mudança');
