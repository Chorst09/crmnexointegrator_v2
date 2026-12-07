# Publicação dos campos de contato do lead — 16/11/2026

Publicado no Double: https://double.chorstconsult.com.br.

E-mail e telefone ficam visíveis no cadastro e na edição do lead. O cadastro permite informar os dados sem nome de contato, usando o nome da empresa como identificação. Na edição, a API atualiza o contato por ID dentro da empresa, preservando os demais contatos e seus vínculos; sem contato anterior, cria um contato principal.

Frontend isolado sobre o pacote da publicação anterior de Empresas, com apenas LeadManagement.jsx atualizado. Outras alterações locais não foram incluídas. Backend preparado a partir do handler ativo, acrescentando somente o campo primaryLeadContact na atualização da empresa. Sem migrações de banco; somente nexoscrm-api reiniciada.

- Release: `/var/www/nexoscrm/frontend/releases/20261116-133811-531981`.
- Release anterior: `/var/www/nexoscrm/frontend/releases/20261116-101043-044699`.
- Backup da API e registro de deploy: `/var/www/nexoscrm/backups/lead-contact-20261116-133811`.
- 252 arquivos do frontend verificados por SHA-256 antes da ativação atômica de current. Assets anteriores preservados.
- Pacote SHA-256: `daeb443fad5f27e7778c186db5d14d46a1ea5ba50329e8c2276ec29b82f6b0fa`.
- API publicada SHA-256: `b88fe674d987e992e2bf58fde40bebbe601f18da5107da1719f0a5addf10ebcd`.

Build e três testes obrigatórios de proteção da edição aprovados. Verificações da montagem dos dados de contato aprovadas para criação, edição por ID, remoção de telefone e ausência de alteração quando não enviados. API e frontend online no PM2. Saúde da API na porta configurada 3026: HTTP 200, status ok e banco conectado. HTML e JS/CSS servidos localmente pelo processo do frontend responderam HTTP 200 e correspondem à release. Não foram alterados clientes reais para teste.

Reversão: restaurar companies.js do backup em backend/api/companies.js, reiniciar somente nexoscrm-api e reativar atomicamente current para a release anterior. Não requer reversão do banco.
