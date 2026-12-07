# Publicação do clique em Empresas — 16/11/2026

Publicado no Double às 10h05 de Brasília: https://double.chorstconsult.com.br.

A linha da empresa abre o modal de detalhes, com suporte a Enter e Espaço. Controles internos continuam com suas ações próprias.

Frontend preparado em diretório isolado a partir de HEAD b807563, incluindo somente as alterações de ModernTable.jsx e Empresas.jsx desta tarefa. As outras alterações locais em andamento não integraram o pacote.

- Release ativa: `/var/www/nexoscrm/frontend/releases/20261116-100553-867042`.
- Release anterior preservada: `/var/www/nexoscrm/frontend/releases/release-20261113-084339`.
- Apontamento ativo confirmado pelo PM2: `/var/www/nexoscrm/frontend/current`.
- 252 arquivos conferidos por SHA-256 antes da troca atômica de current. Assets anteriores preservados para abas abertas.
- SHA-256 do pacote: `75728a4c503ac835ea668b5d35f3f253f76aa337e9b9139174fa17b127d8769b`.
- Build de produção e três testes obrigatórios de proteção da edição aprovados.
- HTML público e JS/CSS de entrada conferidos contra a release; página, assets e saúde da API responderam HTTP 200.

Publicação somente de frontend, sem alterações no banco, configuração ou backend. Não houve reinício da API. O teste local de navegador confirmou abertura por clique, Enter e Espaço e seleção sem abrir o modal; a etapa de edição do teste foi interrompida porque a barra de seleção cobriu o botão na viewport utilizada. Não foi feito teste autenticado em clientes reais após a publicação.

Para reverter, trocar atomicamente o link current para a release anterior. O link dist legado não é o apontamento usado pelo processo atual e foi preservado.


## Correção do destino do clique — 10h10 de Brasília

O usuário esclareceu que o clique deve abrir **Editar Lead**. A primeira publicação abria a visualização da empresa e foi substituída.

A página Empresas agora reutiliza o próprio formulário de LeadManagement em modo de edição, diretamente sobre a lista, com os campos e o salvamento existentes de Lead. Ao salvar, a lista é atualizada; cancelar/fechar encerra o formulário. O ícone de olho mantém a visualização da empresa. O comportamento B2G foi preservado.

- Nova release ativa: `/var/www/nexoscrm/frontend/releases/20261116-101043-044699`.
- Release anterior: `/var/www/nexoscrm/frontend/releases/20261116-100553-867042`.
- Pacote SHA-256: `58f4fe198c58e79b2778265b26d3c1f730136be0ddbac085e26aa922fe97e363`.
- 252 arquivos verificados antes da troca atômica de current.
- Build isolado inclui ModernTable.jsx, Empresas.jsx e LeadManagement.jsx, sobre a mesma base da publicação anterior.
- Teste de navegador com API simulada aprovado: clique abre exclusivamente Editar Lead, preenche dados, salva nome/origem/histórico sem enviar status nem contatos; Enter, Cancelar, seleção e ícone de visualização funcionam.
- Build e três testes obrigatórios aprovados. HTML público, JS/CSS de entrada e chunk de Empresas conferidos por hash, HTTP 200. Saúde da API HTTP 200.
- Sem alterações no banco ou backend; sem reinícios de serviços e sem edição de clientes reais nos testes.
