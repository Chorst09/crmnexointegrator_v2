# Análise de edital/TR — 30/11/2026

Destino: `https://nexos.chorstconsult.com.br`, Docker `nexos-icp`, porta
`127.0.0.1:3015`. Outros sistemas não participam desta atualização.

## Diagnóstico confirmado

- O container publicado não possui `python3`, `antiword` ou `pdftotext`.
- A VPS resolve o PNCP, mas a conexão HTTPS expira no host e no container.
  A consulta local ao PNCP retorna cinco anexos para `29507878000108/2026/34`.
- A API publicada devolve lista vazia nessa falha, causando 404 no documento 4.
- O fallback do navegador acessa o PNCP diretamente e encontra CORS inválido.
- A análise síncrona espera até 120 segundos pela IA, excedendo o prazo de
  proxies HTTP. Aumentar apenas o timeout do Express não resolve esse problema.

## Correções

Instalar extratores na imagem e reconhecer PDF/DOC/DOCX pelo conteúdo.
O download não redireciona a requisição fetch para o PNCP. Anexos preservados
em disco continuam disponíveis durante falhas do portal; a indisponibilidade
sem cache retorna erro explícito, nunca lista vazia de sucesso.

O frontend inicia `POST /api/analise-tr/processar-arquivo-async` e consulta
`GET /api/analise-tr/processar-arquivo/status/:jobId`. A resposta inicial é
202, sem esperar pela IA. Resultados temporários expiram em 30 minutos e
são acessíveis apenas pelo mesmo usuário e organização. Reiniciar o processo
descarta tarefas temporárias; as análises já salvas continuam no banco.
Há limite de quatro tarefas concorrentes e uma por usuário/organização.
O endpoint síncrono permanece para clientes anteriores.

## Verificação

Testes de extração DOCX, cache, download e tarefas assíncronas, incluindo
isolamento entre usuários e organizações. Build Vite completo.
O TR oficial nº 4 foi baixado e produziu 125.103 caracteres localmente.
O Word oficial nº 2 produziu 17.362 caracteres localmente.

Os cinco anexos oficiais podem ser preservados no volume exclusivo de anexos,
com metadados de nome e sequencial. SHA-256 do TR nº 4:
`262cee5bebffa6400b0848b08530bc46d83deb4ee505d8a512a0dc46b2235144`.

## Publicação e reversão

Usar `deploy/icp/deploy.sh`: build antes da troca, candidato sem porta pública,
health check, banco e assets, troca exclusiva do CRM e rollback automático
em falha. Não executar migrações nem restaurar bancos. O container anterior
fica preservado; seu nome está em `/opt/nexos-icp-config/previous-container`.

## Evidências de produção

Publicação concluída no commit `e3a64d25b366eadc1c0207a3f04e85d3d7a337a0`.
Release: `20261130T185328Z-e3a64d25b366-22477`.

- Build Docker real concluído na VPS; candidato validado antes da troca.
- Health check com banco conectado, HTML, JS/CSS e bloqueio de API sem token
  passaram antes e depois da troca.
- Download HTTPS do documento 4: HTTP 200, `application/pdf`, `disk-cache`,
  SHA-256 idêntico ao documento oficial.
- Lista HTTPS: cinco anexos, sequenciais 1 a 5, recuperados do cache local.
- Início autenticado: HTTP 202 em 71 ms. Consulta sem token: HTTP 401.
- Análise concluída em 38.229 ms, status `done`/`extracted`, dois documentos
  processados: 125.103 e 17.362 caracteres. Um item identificado na ficha.
- O teste não salvou registros de análise no banco. Somente os arquivos
  temporários novos produzidos pelo teste foram removidos ao terminar.
- Container atual saudável; demais containers preservaram seu tempo de execução.
- 28 testes locais passaram, além dos três checks de edição B2B do prebuild.

A conexão direta da VPS ao PNCP continua indisponível. Os cinco documentos
públicos deste edital foram preservados no volume exclusivo do CRM. Para outro
edital sem cache, o sistema informa a indisponibilidade e permite o envio dos
originais; esta correção não afirma ter resolvido a conectividade externa.
Não foi executado login manual pelo navegador; a análise foi verificada pela
API autenticada, sem exibir tokens, senhas ou dados de clientes.
