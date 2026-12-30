# Central Concurseira: como publicar

O que já está pronto, o que falta e quem precisa fazer cada parte.

| Parte | Situação |
|---|---|
| Site e app instalável (PWA) | No ar em https://centralconcurseira.com.br/ desde 22/12/2026, publicado a cada mudança no `main` |
| APK Android para instalar sem loja | Gerado sozinho em Releases |
| Pacote da Play Store (AAB) | Compila a cada mudança; só falta a chave para sair assinado |
| Login e sincronização | Ligados em 22/12/2026 (projeto Supabase em São Paulo). Por enquanto, só a equipe do projeto recebe o e-mail de confirmação |
| Política, termos, exclusão de conta | No ar: `privacidade.html`, `termos.html`, `excluir-conta.html` |
| Ficha da Play Store | Textos em `loja/ficha-play-store.md`; imagens no pacote de artes |

## 1. Ligar o login e a nuvem (Supabase)

### 1a. Só para os seus aparelhos (feito em 22/12/2026)
Passos registrados para refazer, se um dia for preciso.

1. Crie a conta em https://supabase.com e um projeto novo. Região: São Paulo.
2. Abra **SQL Editor**, cole o conteúdo inteiro de `nuvem/banco.sql` e execute. Pode rodar de novo sem estragar nada.
3. Em **Authentication › URL Configuration**:
   - Site URL: `https://centralconcurseira.com.br/`
   - Redirect URLs: o mesmo endereço e também `centralconcurseira://entrar`
4. Crie a sua conta dentro do app, com o mesmo e-mail da conta do Supabase: o e-mail embutido só atende quem é da equipe do projeto.
5. Contas de outras pessoas só funcionam depois do passo 1b. Até lá, o app avisa que as contas novas estão em teste.
6. Em **Project Settings › API Keys**, copie o endereço do projeto e a chave **publishable** (ou `anon`).
7. Preencha `config.js`:
   ```js
   nuvem:{url:'https://SEU-PROJETO.supabase.co',chave:'CHAVE-PUBLICA',codigo:true,provedores:[]},
   ```
   Nunca coloque a chave `secret` nem a `service_role` neste arquivo: ele é público.
8. Abra o app em cada aparelho: Ajustes › Entrar ou criar conta › Já tenho conta.

Faça um backup em Ajustes antes do primeiro login. No aparelho com o histórico completo, entre primeiro.

### 1b. Para abrir a outras pessoas
Feito em 22/12/2026: envio pelo Resend, com o remetente conta@centralconcurseira.com.br (smtp.resend.com, porta 465, usuário `resend`, senha = chave de envio do Resend), e os dois modelos com código. Limites: 100 e-mails por dia no plano grátis do Resend e 30 por hora no Supabase (Authentication › Rate Limits). Quatro registros no Registro.br sustentam o envio: `resend._domainkey`, `send`, `rsend` e `_dmarc`. Não apague.
1. **E-mail próprio (SMTP).** O e-mail embutido do Supabase só atende a equipe do projeto. É preciso um domínio seu e um serviço de envio (Brevo ou Resend, por exemplo), configurado em Authentication › Emails › SMTP Settings.
2. **Modelos com código.** No plano grátis, os modelos só podem ser editados depois do SMTP próprio. Use:
   - *Confirm signup*, assunto `Seu código da Central Concurseira`:
     `<h2>Confirme seu e-mail</h2><p>Digite este código no app:</p><p style="font-size:28px"><b>{{ .Token }}</b></p><p>Se não foi você, ignore este e-mail.</p>`
   - *Reset password*, assunto `Código para trocar a senha`:
     `<h2>Trocar a senha</h2><p>Digite este código no app:</p><p style="font-size:28px"><b>{{ .Token }}</b></p><p>Se não foi você, ignore este e-mail.</p>`
   Depois de trocar os modelos, mude `codigo:false` para `codigo:true` em `config.js`.
3. Senha mínima de 8 caracteres (Authentication › Providers › Email). O app já exige 8.
4. **Google, Apple e Facebook**, quando quiser: ative cada um em Authentication › Providers e acrescente em `config.js`, por exemplo `provedores:['google']`.
   - Google: tela de consentimento e credencial OAuth no Google Cloud (grátis).
   - Apple: exige a conta Apple Developer, US$ 99 por ano.
   - Facebook: exige um app no Meta for Developers, aprovado para uso público.
   - Comece por Google. Na App Store, a Apple cobra uma opção de login equivalente quando há login social.
6. O projeto grátis é pausado depois de uma semana sem uso. Com usuários de verdade, considere o plano Pro (US$ 25 por mês).

## 2. Google Play

1. **Domínio (feito em 22/12/2026).** O endereço antigo, no github.io, redireciona para o novo. Não troque de novo: os dados de quem usa sem conta ficam presos ao endereço do site. Outra troca faria o app abrir vazio para quem não tem conta nem backup.
2. **Nome do pacote:** `br.com.centralconcurseira` (definido em 22/12/2026, em `android/app/build.gradle`). Não muda depois do primeiro envio. Convive com o APK de teste no mesmo aparelho; os dados passam de um para o outro pela conta.
3. **Conta (feita e verificada em 22/12/2026)** em https://play.google.com/console, tipo pessoal, nome Central Concurseira.
4. **Chave de envio.** Feita uma vez, no computador do dono, com a página "Chave de assinatura.html" (funciona sem internet). Dois segredos em Settings › Secrets and variables › Actions: `UPLOAD_KEYSTORE_BASE64` e `UPLOAD_STORE_PASSWORD`. O nome interno da chave é `upload` e a senha da chave é a mesma do arquivo. Guarde o arquivo e a senha fora do GitHub.
5. **Pacote.** Em Actions › Android APK › Run workflow. O arquivo sai em *Artifacts*, com o nome `central-concurseira-play-store`.
6. **Ficha.** Copie de `loja/ficha-play-store.md`.
7. **Teste fechado.** Conta pessoal nova precisa de 12 testadores inscritos por 14 dias seguidos antes de pedir a produção. Convide uns 20, porque alguém sempre sai.
8. **Produção.** Responda às perguntas sobre o teste e peça acesso. A análise costuma levar até 7 dias.

## 3. App Store (iPhone)

Deixe para depois da Play Store. Pede Mac com Xcode, US$ 99 por ano e recursos nativos, porque a Apple recusa apps que são só um site embrulhado (regra 4.2). Até lá, no iPhone: abrir o site no Safari › Compartilhar › Adicionar à Tela de Início.

## 4. Assinatura

Está pronta e desligada. Com `assinatura:false` em `config.js`, tudo fica liberado e nenhuma tela fala de plano. A conta do dono vê a prévia em Ajustes › Administração › Prévia da assinatura.

**Como funciona.** Quem cria conta usa tudo por 30 dias, sem cartão. Depois, o estudo do dia continua grátis, e o completo libera vários concursos no mesmo cronograma, leis sem limite, todos os artigos que mais caem (com filtros e PDF; no grátis, os 10 primeiros de cada carreira), simulado marcado, proporção livre e previsão. O caderno de erros não tem limite para ninguém. O pagamento é único (1 ano por R$ 99,90, 3 meses por R$ 39,90 ou 1 mês por R$ 19,90, por Pix ou cartão) e não renova sozinho. O que passa do limite é pausado, nunca apagado, e volta quando a pessoa assina.

Antes de ligar, nesta ordem:

1. **Cargo e empresa.** Resposta por escrito de advogado sobre atividade remunerada no seu cargo, e em nome de quem a cobrança será feita.
2. **Marca.** Consulta sobre o nome antes de vender.
3. **Banco.** No Supabase, SQL Editor, rode `nuvem/assinatura.sql`. Nada muda para ninguém enquanto `plano_config` estiver vazia.
4. **Pagamento.** Conta no Mercado Pago, aplicação com Checkout Pro e webhook de "Pagamentos" apontando para `https://qusztxsvuvtdfhfsyjal.supabase.co/functions/v1/pagamento/aviso`. No Supabase, Edge Functions, publique `nuvem/funcoes/pagamento` com "Verify JWT" desligado (a função confere quem pede) e cadastre os segredos `MP_TOKEN` e `MP_SEGREDO`. Esses valores nunca entram no repositório.
5. **Teste com dinheiro de verdade.** Uma compra por Pix, uma por cartão e uma devolução, com uma conta sua que não seja a de dono.
6. **Textos.** Termos (preço, prazo, sem renovação automática, devolução em 7 dias), privacidade (Mercado Pago como operador) a pergunta "É grátis mesmo?" da apresentação e os textos "grátis" e "sem cadastro" da página de artigos (`tools/artigos.py`), que passa a mostrar 10 por carreira para quem não assina.
7. **Quem chegou antes.** Cupons para testadores e prêmios, criados na tabela `cupons`.
8. **Aviso.** Pelo menos 30 dias antes, mensagem no app e por e-mail para quem já tem conta.
9. **Ligar.** Data em `plano_config` e o mesmo objeto em `config.js`. Para desligar, volte `assinatura:false`: tudo fica liberado de novo na hora.

No app da Play Store, a compra digital passa pelo Google Play (hoje 15% nas assinaturas no Brasil), e o app não pode mandar a pessoa pagar no site. Pede uma versão nova do app Android com a cobrança do Google e os produtos cadastrados no Play Console. Até lá, quem assinou pelo site usa o completo também no app, porque o plano fica na conta.

## 4b. Notificações do site (Web Push)
Quem usa pelo navegador recebe os mesmos lembretes do app Android. O responsável também liga o aviso de dúvida nova em Ajustes › Atendimento.

1. No Supabase, SQL Editor: rode `nuvem/avisos.sql`.
2. Edge Functions › Deploy a new function › Via Editor: nome `avisar`, cole `nuvem/funcoes/avisar/index.ts` e publique. Nas configurações da função, desligue **Verify JWT** (quem confere é o segredo entre o banco e a função).
3. SQL Editor: `select public.aviso_prepara();`. Em alguns segundos, `select pub is not null from public.avisos_cfg;` precisa dar `true`. Não há chave para copiar nem segredo para configurar.
4. No site: Ajustes › Notificações › Ligar notificações › Enviar uma de teste.

Para acompanhar: `select status_code, content from net._http_response order by id desc limit 5;` mostra os últimos envios (só totais). Para parar tudo: `select cron.unschedule('avisos');`.

## 5. Manutenção

**Grupos de estudo.** As tabelas e funções estão em `nuvem/grupos.sql`. Quando esse arquivo mudar, rode de novo no SQL Editor do Supabase; ele não apaga nada. As denúncias chegam em Ajustes, Atendimento, com um botão para ver o grupo.

**Números e canais.** O contador soma só totais por dia. Quando `nuvem/contador.sql` mudar, rode de novo no SQL Editor do Supabase; ele não apaga nada. Desde a versão 50 ele também soma por onde o aparelho chegou na primeira visita. Instagram, busca, TikTok, YouTube e IA são reconhecidos sozinhos. Nos outros lugares, use o link com o fim certo:

| Onde você vai pôr o link | Endereço |
|---|---|
| Grupo de WhatsApp ou Telegram | `centralconcurseira.com.br/?de=wa` |
| Professor ou perfil parceiro | `centralconcurseira.com.br/?de=pr` |
| Cartaz com QR | `centralconcurseira.com.br/?de=ct` |
| Reddit ou fórum | `centralconcurseira.com.br/?de=rd` |

O resultado aparece em Ajustes, Números do app, em "Por onde chegaram".

- Site: cada alteração enviada ao ramo `main` entra no ar sozinha em 1 a 2 minutos (GitHub Pages). A partir da versão 33, o app confere sozinho se há versão nova ao abrir e ao voltar para ele, e troca quando não há cronômetro, janela aberta nem texto sendo digitado. Em Ajustes, no fim da lista, "Buscar atualização" faz isso na hora.
- Play Store: o app da loja abre o mesmo conteúdo do site, então telas e funções novas não dependem de revisão. Só mudanças em `android/` (ícone, widgets, notificações) exigem enviar um novo AAB no Play Console e esperar a análise do Google.
- `.github/workflows/radar.yml` procura concursos novos nas bancas todo dia às 6h40, lê o edital e coloca na biblioteca. O que ele não lê com segurança entra em `catalogo/radar.json`, só com o endereço oficial.
- Em `catalogo/fontes.json`, `tit: true` força a leitura por títulos de matéria; aumentar `v` manda reler aquele edital.
- `catalogo/informativos.json` se atualiza sozinho duas vezes por dia (robô em `.github/workflows/informativos.yml`).
- `catalogo/novidades.json` é a lista "Mudou na lei". Precisa de alguém para acrescentar as leis novas.
- Mudou `index.html` ou outro arquivo do site: aumente o número em `sw.js` para os aparelhos baixarem a versão nova, e deixe `VS`, no `index.html`, com o mesmo número (é a versão que aparece em Ajustes).
- Só mudanças em `android/` pedem instalar um APK novo. Ele atualiza por cima, sem perder dados.
- Link fixo do APK: https://github.com/ThiagoLiduario/Central-Concurseira/releases/latest/download/central-concurseira.apk
- A chave em `android/keystore/` serve só para o APK de teste e é pública de propósito. Nunca use na loja.
- Anki: o complemento AnkiConnect precisa do endereço do app em `webCorsOriginList`.
