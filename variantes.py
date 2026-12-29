import re,os,subprocess
s=open('novo/index.html',encoding='utf-8').read();os.makedirs('va',exist_ok=True)
i=s.rindex('<script>\n')+len('<script>\n') if '<script>\n' in s else None
fim=s.rindex('</script>');js=s[i:fim];print('tamanho do script',len(js),len(js.encode()))
def g(n,j,ext=False):
    d=f'va/{n}';os.makedirs(d,exist_ok=True)
    if ext:open(d+'/app.js','w',encoding='utf-8').write(j);h=s[:i-9]+'<script src="app.js">'+s[fim:]
    else:h=s[:i]+j+s[fim:]
    open(d+'/index.html','w',encoding='utf-8').write(h)
    for x in ('config.js','marca','catalogo'):
        if not os.path.exists(f'{d}/{x}'):os.symlink(os.path.abspath('novo/'+x) if 0 else f'../../novo/{x}',f'{d}/{x}')
tm=next(l for l in js.split('\n') if l.startswith('const tmin='))
g('a-externo',js,True)
g('b-tmin-antes',js.replace(tm+'\n','',1).replace('let VIRA=0;',tm+'\nlet VIRA=0;',1))
g('c-tmin-function',js.replace(tm,'function tmin(s){const[h,m]=String(s||"0:0").split(":").map(Number);return(h||0)*60+(m||0)}',1))
g('d-vira-const',js.replace('function viraSet(){const a=tmin(S.cfg.acorda),z=tmin(S.cfg.dorme);VIRA=z>0&&z<a-60?Math.min(z+60,a-60):0}','const viraSet=()=>{const a=tmin(S.cfg.acorda),z=tmin(S.cfg.dorme);VIRA=z>0&&z<a-60?Math.min(z+60,a-60):0};',1))
g('e-iife','(()=>{'+js+'\n})();')
g('f-strict',"'use strict';"+js)
g('g-menor',re.sub(r'\n/\*[\s\S]*?\*/','\n',js))
def velho(c,n):
    d=f'va/{n}';os.makedirs(d,exist_ok=True);open(d+'/index.html','wb').write(subprocess.run(['git','-C','app','show',c+':index.html'],capture_output=True).stdout)
    for x in ('config.js','marca','catalogo'):
        if not os.path.exists(f'{d}/{x}'):os.symlink(f'../../novo/{x}',f'{d}/{x}')
for c,n in (('02c9e40b','h01-dez18'),('42233615','h02'),('1c11d315','h33'),('9ea94696','h50'),('704d04bc','h60'),('eed16a70','h70'),('a0efbbe5','h79'),('9bf836fb','h81'),('802f523b','h83')):velho(c,n)
