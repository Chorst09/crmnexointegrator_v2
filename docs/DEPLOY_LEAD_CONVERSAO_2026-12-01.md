# Conversão de leads B2B — 01/12/2026

Publicado em https://double.chorstconsult.com.br, servidor 200.142.149.2, backend /var/www/nexoscrm/backend.

Logs confirmaram erro 500 com "Nenhum vendedor disponível": distribuição padrão LOAD_BALANCE buscava apenas SELLER, mas os gerentes existentes usam outros perfis. A conversão manual e o balanceamento padrão agora usam listLeadAccountManagers, respeitando usuário, tenant e acesso ao mercado. As demais estratégias mantêm o fluxo anterior.

Alterados somente lib/leadDistribution.js e api/leadDistribution.js. Backup remoto: /var/www/nexoscrm/backups/lead-conversion-20261201-093618. Reiniciado somente nexoscrm-api.

28 testes locais aprovados. Sintaxe e hashes conferidos no servidor. API health retornou status ok e database connected; página pública /leads HTTP 200. Validação de criação da oportunidade e atualização da empresa com o banco real executada dentro de transação intencionalmente revertida, com conversionValidated true. Nenhum lead permaneceu convertido pelo teste. Follow-up posterior ao commit e interação autenticada no navegador não foram exercitados.

Reversão: restaurar lib-leadDistribution.js e api-leadDistribution.js do backup para suas respectivas pastas e reiniciar nexoscrm-api.
