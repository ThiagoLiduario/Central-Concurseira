/* Configuração da Central Concurseira.
   nuvem: endereço e chave PÚBLICA (publishable) do projeto Supabase. Ligam o login e a sincronização.
          Nunca coloque aqui a chave secreta (secret/service_role): este arquivo é público.
   codigo: true quando o e-mail do Supabase usar o modelo com {{ .Token }}; false enquanto for o modelo padrão, que traz um link.
   provedores: 'google', 'apple' e 'facebook', só os que já estiverem ativados no Supabase.
   assinatura: false deixa tudo liberado. Só mude para true quando a cobrança estiver funcionando. */
window.CC_CONFIG={
  nuvem:{url:'https://qusztxsvuvtdfhfsyjal.supabase.co',chave:'sb_publishable_2tBtGRIJSsfH89KVLJ1DGw_eCt3Dz0x',codigo:false,provedores:[]},
  assinatura:false
};
