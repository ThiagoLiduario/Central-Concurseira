/* Contador anônimo do site. Uma vez por dia por aparelho, soma 1 no total de visitas ("site" é a apresentação, "pag" é edital ou cronograma pronto, "pdf" é quem baixou um PDF ou planilha).
   Só na primeira visita, soma também o canal por onde o aparelho chegou: Instagram, busca, link de amigo ("v-ig", "v-gg", "v-am").
   Vai apenas o nome do tipo, sem identificador, e o servidor guarda apenas o total do dia. Detalhes em /privacidade.html#contagem */
(function(){
var w=window,COD='ig gg wa am tt yt fb ia rd pr ct ou di';
function canal(){try{
 var l=localStorage,s=location.search,u=navigator.userAgent,r='',h='',c,q=(s.match(/[?&]de=([a-z]{2})(?=&|$)/)||[])[1],m=(s.match(/[?&]utm_source=([^&]+)/)||[])[1]||'';
 if(l.getItem('cc-de')||/CCNative/.test(u))return l.getItem('cc-de')||'';
 /* quem já conhecia o site ou o app não é visita nova */
 if(['central-concurseira-v1','cc-cts','cc-pag','cc-ct'].some(function(k){return l.getItem(k)}))return'';
 try{r=sessionStorage.getItem('cc-ref')||document.referrer;h=r?new URL(r).hostname:''}catch(e){}
 if(h===location.hostname||/(^|\.)centralconcurseira\.com(\.br)?$/.test(h))h='';
 var x=(h+' '+m).toLowerCase();
 c=q&&COD.split(' ').indexOf(q)>=0?q
 :/instagram|\big\b/.test(x)||/Instagram/.test(u)?'ig'
 :/tiktok/.test(x)||/musical_ly|TikTok|Bytedance/i.test(u)?'tt'
 :/whatsapp|\bwa\.me\b|telegram|\bt\.me\b/.test(x)||/WhatsApp/.test(u)?'wa'
 :/facebook|\bfb\b|threads/.test(x)||/FBAN|FBAV/.test(u)||/[?&]fbclid=/.test(s)?'fb'
 :/youtu/.test(x)?'yt':/reddit/.test(x)?'rd'
 :/chatgpt|openai|perplexity|claude\.ai|gemini|copilot/.test(x)?'ia'
 :/^(www\.)?google\.|googlequicksearchbox|\bbing\.|duckduckgo|yahoo|ecosia|search\.brave/.test(x)?'gg'
 :h||m?'ou':/[?&]prova=/.test(s)?'am':'di';
 l.setItem('cc-de',c);return c}catch(e){return''}}
function conta(t){try{
 var n=(w.CC_CONFIG||{}).nuvem||{},l=localStorage,k={site:'cc-cts',pdf:'cc-pdf'}[t]||'cc-pag',d=new Date().toLocaleDateString('sv-SE'),c=l.getItem('cc-de'),L=[t];
 /* robôs de busca abrem as páginas, mas não são visita. "Cubot" é marca de celular */
 if(!w.CC_TESTE_CT&&(navigator.webdriver||/(^|[^u])bot|crawl|spider|slurp|headless|lighthouse|inspect|googleother|google-|playstore/i.test(navigator.userAgent)))return;
 if(!n.url||!(/(^|\.)centralconcurseira\.com\.br$/.test(location.hostname)||w.CC_TESTE_CT)||/CCNative/.test(navigator.userAgent)||l.getItem(k)===d)return;
 try{if((JSON.parse(l.getItem('central-concurseira-v1'))||{cfg:{}}).cfg.semCont)return}catch(e){}
 if(c&&!l.getItem('cc-dv'))L.push('v-'+c);
 fetch(n.url+'/rest/v1/rpc/contar',{method:'POST',headers:{apikey:n.chave,'Content-Type':'application/json'},body:JSON.stringify({t:L}),keepalive:true}).then(function(r){if(r.ok){l.setItem(k,d);if(L[1])l.setItem('cc-dv','1')}}).catch(function(){})}catch(e){}}
w.ccConta=conta;canal();
/* tira do endereço o que as redes acrescentam, para não ir junto quando alguém copia o link */
try{if(/[?&](de|fbclid|igsh|utm_\w+)=/.test(location.search)&&!/[?&](prova|modelo|recebido|code|error|pago)=/.test(location.search))history.replaceState(history.state,'',location.pathname+location.hash)}catch(e){}
var e=document.currentScript,t=e&&e.getAttribute('data-conta');if(t)conta(t);
})();
