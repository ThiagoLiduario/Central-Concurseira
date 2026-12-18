# Central Concurseira — como publicar

O app é um PWA: um site que se instala como aplicativo e funciona offline.
Tudo fica no aparelho do usuário (localStorage + IndexedDB), sem servidor.

## 1. Hospedar (grátis)
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta.
2. Em Settings › Pages, publique a branch `main`.
3. Abra o endereço no celular: o navegador oferece "Instalar app".
   (Alternativas: Netlify ou Cloudflare Pages — é só arrastar a pasta.)

## 2. Google Play
1. Acesse https://www.pwabuilder.com, cole o endereço do app e gere o pacote Android.
2. Crie a conta no Play Console (taxa única de US$ 25).
3. Conta pessoal nova: teste fechado com 12 testadores por 14 dias seguidos antes
   de pedir acesso à produção. Conta de empresa (com D-U-N-S) não tem essa exigência.
4. Publique o arquivo `assetlinks.json` gerado pelo PWABuilder em `/.well-known/`
   do seu site (sem ele o app abre com barra de navegador).

## 3. App Store (iPhone)
1. Precisa de um Mac com Xcode e da conta Apple Developer (US$ 99/ano).
2. Empacote com Capacitor:
   npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios
   npx cap init "Central Concurseira" br.com.centralconcurseira --web-dir .
   npx cap add ios && npx cap open ios
3. Atenção à regra 4.2 da Apple (apps que são só um site embrulhado são recusados).
   Antes de enviar, acrescente recursos nativos: notificações locais nos horários
   dos blocos (@capacitor/local-notifications), widget com o próximo bloco,
   compartilhamento/abertura de PDFs pelo app de Arquivos.

## 4. O que as lojas pedem
- Política de privacidade publicada (modelo em PRIVACIDADE.md).
- Ícones (pasta icons), capturas de tela do celular e descrição.
- Classificação etária: livre. Categoria: Educação.

## Observações técnicas
- A leitura de PDF do edital usa pdf.js (cdnjs). Na primeira leitura precisa de internet;
  depois fica em cache.
- A sincronização direta com o Anki usa o complemento AnkiConnect no computador.
  Inclua o endereço do app em `webCorsOriginList` nas configurações do AnkiConnect.
- Para sincronizar entre aparelhos no futuro, o caminho mais simples é Firebase ou Supabase.

## App Android (widgets e cronômetro nativo)

- O projeto fica em `android/`. Ele abre o mesmo site (`https://thiagoliduario.github.io/Central-Concurseira/`) dentro do app e acrescenta: widgets (Agora, Hoje, Revisões, Semana, Prova), cronômetro em notificação com aviso no fim do bloco, tela acesa durante o foco, arquivos salvos em Downloads e PDFs abertos no leitor.
- Cada push que muda `android/` roda o GitHub Actions (`.github/workflows/android.yml`), que gera o APK e publica em Releases.
- Link fixo para a última versão: https://github.com/ThiagoLiduario/Central-Concurseira/releases/latest/download/central-concurseira.apk
- Mudanças no site (index.html) chegam ao app sozinhas; só mudanças em `android/` pedem instalar um APK novo (ele atualiza por cima, sem perder dados).
- A chave em `android/keystore/` serve só para instalar fora da loja durante os testes. Para a Play Store, gerar uma chave privada nova e guardá-la fora do repositório (o Google assina a versão final pelo Play App Signing).
- Os dados do app Android ficam separados dos do navegador: use Ajustes › Baixar backup no navegador e Ajustes › Restaurar backup no app.
