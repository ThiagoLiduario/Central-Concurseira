/* Configuração da Central Concurseira.
   nuvem: preencha com o endereço e a chave PÚBLICA (publishable/anon) do projeto Supabase para ligar login e sincronização.
          Nunca coloque aqui a chave secreta (secret/service_role): este arquivo é público.
   provedores: 'google', 'apple' e 'facebook', só os que já estiverem ativados no Supabase.
   assinatura: false deixa tudo liberado. Só mude para true quando a cobrança estiver funcionando. */
window.CC_CONFIG={
  nuvem:{url:'',chave:'',provedores:[]},
  assinatura:false
};
