/* páginas de edital verticalizado: baixar arquivos, abrir matérias e procurar a prova. Nada é enviado. */
(function(){
var $=function(s,e){return(e||document).querySelector(s)},$$=function(s,e){return[].slice.call((e||document).querySelectorAll(s))},m=$('main[data-t]'),st=$('#st');
if(m){
 var dados=function(){return{t:m.dataset.t,s:'Conteúdo do edital de '+m.dataset.ano+'. Confira o texto completo e as retificações no edital oficial.',nota:m.dataset.nota,url:m.dataset.url,mats:$$('details[data-n]',m).map(function(d){return{n:d.dataset.n,p:+d.dataset.p,c:d.dataset.c,t:$$('li',d).map(function(l){return{n:l.firstChild.nodeValue,i:+$('b',l).textContent.replace(',','.')}})}})}};
 $$('[data-bx]').forEach(function(b){b.onclick=async function(){b.disabled=true;try{var k=b.dataset.bx,d=dados(),f=await CCVert[k](d),a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=CCVert.nome(d,k==='pdf'?'pdf':'xlsx');document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},9000);st.textContent=k==='pdf'?'PDF baixado. Quer que ele se preencha sozinho? Monte o seu cronograma.':'Planilha baixada. Quer que ela se preencha sozinha? Monte o seu cronograma.'}catch(e){st.textContent='Não consegui gerar o arquivo neste navegador. Tente pelo Chrome ou pelo Safari atualizado.'}b.disabled=false}});
 var bt=$('#todas'),D=$$('.evd');bt.onclick=function(){var o=bt.getAttribute('aria-expanded')!=='true';D.forEach(function(d){d.open=o});bt.setAttribute('aria-expanded',o);bt.textContent=o?'Fechar todas':'Abrir todas'};
 var ir=function(){var d=/^#m\d+$/.test(location.hash)&&$(location.hash);if(d){d.open=true;d.scrollIntoView()}};addEventListener('hashchange',ir);ir();
 $$('.evt a').forEach(function(a){a.addEventListener('click',function(){setTimeout(ir,0)})});
 addEventListener('beforeprint',function(){D.forEach(function(d){d.open=true})});
}
var q=$('#q');if(q){var L=$$('.evl li[data-b]'),G=$$('.evg'),n=$('#qn'),z=$('#qz'),f=function(){var w=q.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[\s,]+/).filter(function(x){return x&&!/^(de|da|do|e|o|a|concurso|edital|verticalizado)$/.test(x)}),k=0;L.forEach(function(l){var b=' '+l.dataset.b+' ',ok=w.every(function(x){return x.length<3?b.indexOf(' '+x+' ')>=0:b.indexOf(x)>=0});l.hidden=!ok;if(ok)k++});G.forEach(function(g){g.hidden=!$$('li',g).some(function(l){return!l.hidden})});n.textContent=w.length&&k?k+(k===1?' prova encontrada':' provas encontradas'):'';z.hidden=k>0};q.oninput=f;f()}
})();
