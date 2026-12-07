# Publicação ICP por GitHub Actions

Destino: https://nexos.chorstconsult.com.br, VPS 209.50.241.25, checkout /opt/nexos-icp-github, container nexos-icp, porta 127.0.0.1:3015, rede icontainer-network. FinançasZen e outros serviços permanecem separados.

Esta publicação preserva a base 24fad7d já ativa no ICP e aplica a diferença do componente PhaseDeliverablesManager em 86c3345. A main intermediária havia removido a infraestrutura ICP e alterado centenas de arquivos; sua restauração foi autorizada pelo proprietário. O histórico permanece preservado, sem force push.

O workflow deploy.yml executa automaticamente após push na main e manualmente por workflow_dispatch. A chave exclusiva fica no secret ICP_DEPLOY_KEY; sua chave pública usa restrict e forced command /opt/nexos-icp-config/actions-entrypoint.sh. Esse arquivo é uma cópia administrativa de deploy/icp/actions-entrypoint.sh, modo 700. Mudanças nele precisam de instalação administrativa explícita. A chave de host ED25519 está fixada no workflow após conferência pela conexão administrativa existente.

A entrada valida remoto, branch, árvore limpa e SHA atual da main. O deploy usa locks, valida variáveis sem exibir valores, constrói antes de parar, testa um candidato sem porta publicada e valida banco, frontend, JS/CSS e bloqueio de API sem autenticação. A troca mantém volumes, verifica HTTPS e identificador de release e restaura o container anterior em falha. Nenhuma migration, seed ou restauração é executada.

Para disparar novamente: `gh workflow run deploy.yml --repo Chorst09/crmnexointegrator_v2 --ref main`. Para próximos releases, basta commit e push na main.

Rollback: o nome anterior está em /opt/nexos-icp-config/previous-container. Confira a label com.integrator.app=nexos-icp do container atual e anterior; pare e renomeie somente nexos-icp, renomeie o anterior para nexos-icp e inicie-o. Valide /api/health local e por HTTPS. Não remova volumes nem altere banco. Retorne também o código por um novo commit antes do próximo deploy.

Foram retirados do índice dois exports de clientes e dois scripts privados de contas. Cópias locais foram preservadas, e na VPS há cópias em /opt/nexos-icp-config/private-versioned-backup-20261207 com acesso privado. Essa retirada não remove versões anteriores do histórico Git.
