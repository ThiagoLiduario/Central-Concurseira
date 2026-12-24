/* Configuração da Central Concurseira.
   nuvem: endereço e chave PÚBLICA (publishable) do projeto Supabase. Ligam o login e a sincronização.
          Nunca coloque aqui a chave secreta (secret/service_role): este arquivo é público.
   codigo: true quando o e-mail do Supabase usar o modelo com {{ .Token }}; false enquanto for o modelo padrão, que traz um link.
   provedores: 'google', 'apple' e 'facebook', só os que já estiverem ativados no Supabase.
   assinatura: false deixa tudo liberado, e nada sobre planos aparece. Não mexa antes de cumprir a lista "Assinatura" de PUBLICAR.md.
          No dia de cobrar, troque false por {inicio:'2027-03-01',teste:30,ano:99.9,tri:39.9}. inicio e teste precisam ser iguais aos do banco (plano_config),
          e os preços, iguais aos de nuvem/funcoes/pagamento. */
window.CC_CONFIG={
  nuvem:{url:'https://qusztxsvuvtdfhfsyjal.supabase.co',chave:'sb_publishable_2tBtGRIJSsfH89KVLJ1DGw_eCt3Dz0x',codigo:true,provedores:[]},
  assinatura:false
};
