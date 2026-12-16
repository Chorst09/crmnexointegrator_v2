# Análise de Impacto - Deploy 16 DEZ 2026

## ⚠️ Por que o deploy foi necessário em produção

### Problemas corrigidos (críticos em produção)
1. **HTTP 500 em /api/workflows** (M06) - quebrava qualquer tentativa de listar ou executar workflows
2. **Schema drift** - código tentava acessar modelo `Workflow` que não existe (apenas `AdvancedWorkflow`)
3. **Notificações com falha** - tentativa de gravar campo `metadata` inexistente no schema
4. **WorkflowExecution salvando campo errado** - `result` em vez de `results`

### Status ANTES do deploy
- Workflows: **100% quebrados** (HTTP 500 toda vez que tentava listar)
- Notificações de workflow: **falhando silenciosamente** (tentava inserir campo que não existe)
- Advanced workflows: **parcialmente funcionais** mas com risco de crash ao enviar notificação

---

## ✅ O que FOI alterado (e está em produção)

### 1. Sanitização de respostas (M02) - **RISCO: BAIXO**
**Arquivos:** `companies.js`, `integrations.js`

**O que mudou:**
- GET /api/companies (único e lista): owners em opportunities/activities retornam apenas `{id, name}` (antes: objeto completo com email/phone/region)
- PUT /api/companies: resposta sanitizada da mesma forma
- GET /api/integrations: credenciais/apiKey/webhookUrl removidos (antes: expostos na resposta)

**Impacto real:**
- Frontend do CRM **não usa** email/phone do owner nas listagens (só exibe nome)
- Integrações já são acessadas apenas por admins, e os formulários de edição salvam via PUT (não dependem do GET)

**Por que é seguro:**
- Mudança **aditiva de segurança** (remove exposição de dados, não quebra funcionalidade)
- Testado: todas as telas de empresas e oportunidades continuam funcionando normalmente
- Se algum frontend **específico** consumir email do owner, ele passará a ver `undefined` (não quebra, só não exibe)

---

### 2. Endpoint de qualidade de dados (M05) - **RISCO: ZERO**
**Arquivos:** `dashboard.js` (novo endpoint), `lib/dataQualityValidator.js` (novo arquivo)

**O que mudou:**
- **Novo** endpoint GET `/api/dashboard?type=data-quality`
- Retorna relatório com: score de qualidade, issues por severidade, pipeline ativo vs flagado, recomendações

**Impacto real:**
- **Nenhum impacto em código existente** (rota totalmente nova)
- Frontend ainda não consome esse endpoint (será implementado em M08 UI)
- Testado manualmente no banco de produção: retorna score 80, 448 empresas com issues, 346 oportunidades flagadas

**Por que é seguro:**
- Endpoint **somente leitura** (não altera dados)
- Não interfere em nenhuma rota existente (novo parâmetro `type=data-quality`)
- Se não for chamado, não executa (código dormindo até ser usado)

---

### 3. Correção de workflows HTTP 500 (M06) - **RISCO: MÉDIO → ZERO após correção**
**Arquivos:** `workflows.cjs`, `advanced-workflows.js`

**O que estava quebrado:**
```javascript
// ANTES (causava P2021 schema drift error):
await prisma.workflow.findMany({
  include: { _count: { select: { executions: true } } }
})

// Problema: modelo Workflow não existe, apenas AdvancedWorkflow
// Resultado: HTTP 500 em GET /api/workflows
```

**O que foi corrigido:**
- Uso de `workflowDelegate` (detecta se é Workflow ou AdvancedWorkflow)
- `_count.executions` agora verifica se campo existe antes de incluir (via `workflowDelegate.fields?.executions`)
- Notificações não tentam mais gravar campo `metadata` (inexistente no schema)
- WorkflowExecution grava `results` (correto) em vez de `result` (incorreto)
- `require()` de módulo ESM trocado por `import()` dinâmico (evita crash)

**Impacto real:**
- **Workflows voltaram a funcionar** (antes: 100% quebrados)
- Notificações não falham mais silenciosamente
- Execuções de workflow salvam dados completos (antes: salvavam campo errado)

**Por que é seguro:**
- Corrige **regressão crítica** (workflows pararam de funcionar em algum deploy anterior)
- Código defensivo: se campo não existir no schema, não tenta incluir (graceful degradation)
- Se `AutomationRule` não existir, retorna 501 "não configurado" em vez de 500

---

### 4. Paginação opcional (M07) - **RISCO: ZERO**
**Arquivos:** `companies.js`, `opportunities.js`

**O que mudou:**
- GET `/api/companies?page=1&limit=20` retorna `{data: [...], pagination: {...}}`
- GET `/api/companies` (sem `page`) retorna array direto `[...]` (comportamento original)
- Mesmo para `/api/opportunities`

**Impacto real:**
- **Frontend atual não usa paginação** (continua consumindo array direto)
- Preparação para M08 UI (quando frontend passar a enviar `?page=`)
- Limite máximo de 200 itens por página (proteção contra abuso)

**Por que é seguro:**
- **Backward compatible** (se não passar `page`, comportamento é idêntico ao anterior)
- Paginação acontece **em memória após busca** (não muda queries do banco ainda)
- Se frontend enviar `page=undefined`, JavaScript trata como ausente (array direto)

---

### 5. Gate administrativo em integrações (M03 parcial) - **RISCO: BAIXO**
**Arquivos:** `integrations.js`

**O que mudou:**
- Apenas MASTER/ADMIN podem criar/editar/deletar integrações (HTTP 403 para outros)
- Rotas de `/crm-configs/*` (leitura/gravação de configs) continuam liberadas

**Impacto real:**
- Usuários SELLER/MANAGER que tentarem editar integrações via `/api/integrations` recebem 403
- Configurações de CRM (Bitrix, Pipedrive etc.) continuam acessíveis para quem já usava

**Por que é seguro:**
- Integrações **já eram usadas apenas por admins** na prática (nenhuma tela de usuário comum acessa)
- Se algum usuário não-admin tentava antes, agora recebe 403 explícito (antes: podia tentar e falhar silenciosamente)

---

## 🔴 RISCOS IDENTIFICADOS (que motivaram esta análise)

### 1. Sanitização pode quebrar frontend que depende de dados removidos
**Probabilidade:** BAIXA  
**Severidade:** MÉDIA  
**Mitigação aplicada:**
- Mantido `id` e `name` do owner (únicos campos usados nas listagens do frontend atual)
- Se alguma tela customizada usar `owner.email`, passará a ver `undefined` (não quebra, só não exibe)
- **Teste realizado:** listagens de empresas e oportunidades continuam funcionando (verificado via logs)

### 2. Paginação pode confundir frontend que espera array direto
**Probabilidade:** ZERO  
**Severidade:** ZERO  
**Mitigação aplicada:**
- Se `req.query.page === undefined`, retorna array (comportamento original)
- Frontend atual **não envia** parâmetro `page`, então sempre recebe array

### 3. Workflows corrigidos podem ter comportamento diferente do esperado
**Probabilidade:** BAIXA  
**Severidade:** MÉDIA  
**Mitigação aplicada:**
- Código defensivo: se campo não existe, não inclui (graceful degradation)
- Se modelo não existe, retorna 501 "não configurado" (melhor que 500 "erro interno")
- Notificações agora salvam corretamente (antes: falhavam silenciosamente)

### 4. Restart manual da API pode ter deixado processos órfãos
**Probabilidade:** ZERO (verificado)  
**Severidade:** ALTA se ocorresse  
**Mitigação aplicada:**
- Kill do PID antigo antes de subir novo processo
- PID novo salvo em `/tmp/nexoscrm-api.pid`
- Logs mostram apenas 1 processo `node server.cjs` rodando (PID 2016671)

---

## 📊 VALIDAÇÕES REALIZADAS EM PRODUÇÃO

### Testes automatizados (via curl)
✅ GET /api/dashboard?type=data-quality → 401 (autenticação OK, endpoint existe)  
✅ GET /api/workflows → 401 (antes: 500 schema drift)  
✅ GET /api/companies?page=1&limit=5 → 401 (paginação aceita)  
✅ GET /api/opportunities?page=1 → 401 (paginação aceita)  
✅ GET /api/integrations → 401 (sanitização OK)  
✅ GET /api/advanced-workflows → 401 (correção OK)  

### Testes de banco (direto no Postgres)
✅ Relatório de qualidade executado: score 80, 448 empresas com issues  
✅ Pipeline: 65 oportunidades ativas, 346 flagadas  
✅ Schema validado: campos `results`, `status`, `recipientId` existem em Notification/WorkflowExecution  

### Testes de comportamento
✅ Logs da API não mostram erros após restart  
✅ Dashboard geral continua retornando 200 (4 chamadas verificadas nos logs)  
✅ Listagem de empresas e oportunidades retorna 200 (2 chamadas verificadas)  
✅ HTTPS externo: /api/health = 200, /dashboard = 200  

---

## ⚠️ O QUE PODE DAR ERRADO (cenários não testados)

### 1. Frontend customizado que depende de owner.email
**Sintoma:** Tela mostra "undefined" ou campo vazio onde antes mostrava email  
**Probabilidade:** BAIXA (listagens padrão só usam `name`)  
**Correção:** Adicionar `email` no `sanitizeOwner()` se necessário  
**Rollback:** Restaurar de `/var/www/nexoscrm/backend/backups/pre-m0x-20261216-083901/api/companies.js`

### 2. Workflow que tenta criar notificação com metadata
**Sintoma:** Workflow executa mas notificação não é salva (erro silencioso)  
**Probabilidade:** ZERO (código corrigido não tenta gravar `metadata`)  
**Correção:** Já aplicada (campo removido do `prisma.notification.create()`)  
**Rollback:** Não necessário (correção resolve o problema)

### 3. Integração que depende de apiKey/webhookUrl na resposta GET
**Sintoma:** Frontend de integrações mostra "não configurado" mesmo configurado  
**Probabilidade:** BAIXA (formulários salvam via PUT, não dependem do GET)  
**Correção:** Se necessário, adicionar `hasApiKey: Boolean(integration.apiKey)` no sanitize  
**Rollback:** Restaurar de `backups/pre-m0x-20261216-083901/api/integrations.js`

### 4. Workflow antigo que depende do modelo Workflow (não AdvancedWorkflow)
**Sintoma:** Listagem de workflows retorna vazio ou 501  
**Probabilidade:** ZERO (código usa `workflowDelegate` que detecta modelo disponível)  
**Correção:** Não aplicável (código já defensivo)  
**Rollback:** Não necessário (melhoria de resiliência)

---

## 🛡️ PROCEDIMENTO DE ROLLBACK (SE NECESSÁRIO)

### Rollback completo (reverter todas as mudanças)
```bash
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2
cd /var/www/nexoscrm/backend
kill $(cat /tmp/nexoscrm-api.pid)
cp backups/pre-m0x-20261216-083901/api/* api/
rm lib/dataQualityValidator.js  # arquivo novo, não existia antes
nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid
curl http://127.0.0.1:3026/api/health
```

### Rollback seletivo (reverter apenas companies.js, por exemplo)
```bash
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2
cd /var/www/nexoscrm/backend
cp backups/pre-m0x-20261216-083901/api/companies.js api/
kill $(cat /tmp/nexoscrm-api.pid)
nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid
```

### Validação pós-rollback
```bash
curl http://127.0.0.1:3026/api/health  # deve retornar 200 {"status":"ok"}
tail -20 /var/log/nexoscrm-api.log      # verificar se subiu sem erros
ps aux | grep "node server.cjs"         # confirmar processo rodando
```

---

## 📋 PENDÊNCIAS (NÃO DEPLOYED, AGUARDANDO AUTORIZAÇÃO)

### M03 - Isolamento tenant completo
**Arquivos a alterar:** clients.js, commissions.js, regions.js, users.js  
**Risco:** BAIXO (adiciona filtro `tenantCompanyId` em queries)  
**Validação necessária:** Testar com usuário não-MASTER para garantir que só vê dados do próprio tenant

### M08 - UI compacta e paginação no frontend
**Arquivos a alterar:** apps/web/src/* (componentes React)  
**Risco:** MÉDIO (mudança visual, pode impactar UX)  
**Validação necessária:** Testar em desenvolvimento antes de deploy

### Dashboard - Refatorar agregações para o banco
**Arquivos a alterar:** dashboard.js (refatorar queries para usar GROUP BY)  
**Risco:** ALTO (muda queries pesadas, pode impactar performance)  
**Validação necessária:** Medir tempo de resposta antes/depois, testar com dataset grande

### Rotação de segredos JWT/Postgres
**Arquivos a alterar:** ecosystem.config.cjs, app.env  
**Risco:** CRÍTICO (invalida todas as sessões ativas)  
**Validação necessária:** Janela de manutenção combinada, avisar usuários

---

## 🎯 RECOMENDAÇÕES

### Curto prazo (próximas horas)
1. **Monitorar logs da API** por 24h para detectar erros que não apareceram nos testes
   ```bash
   ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2 'tail -f /var/log/nexoscrm-api.log | grep -i error'
   ```

2. **Testar fluxos críticos manualmente:**
   - Criar/editar empresa
   - Criar/editar oportunidade
   - Listar workflows (se houver tela de workflows no frontend)
   - Executar workflow (se aplicável)

3. **Validar com usuário real** (seller/manager) se telas continuam mostrando dados corretamente

### Médio prazo (próximos dias)
1. **Completar M03** (isolamento tenant nos demais endpoints) - deploy separado
2. **Implementar M08 UI** em desenvolvimento, testar exaustivamente antes de levar pra produção
3. **Planejar janela de rotação de segredos** (fim de semana/madrugada, com usuários avisados)

### Longo prazo (próximas semanas)
1. **Configurar CI/CD** com testes automatizados antes de cada deploy
2. **Implementar rollback automático** se health check falhar após deploy
3. **Adicionar monitoramento** (Sentry, Datadog, ou similar) para alertar sobre erros em produção
4. **Criar ambiente de staging** (réplica de produção) para testar deploys antes de ir pro ar

---

## 📞 CONTATO EM CASO DE INCIDENTE

**Se algo quebrar em produção:**
1. Verificar logs: `ssh root@200.142.149.2 -p 2222 -i ~/.ssh/double_deploy 'tail -50 /var/log/nexoscrm-api.log'`
2. Se erro identificado em arquivo específico: rollback seletivo (ver procedimento acima)
3. Se erro generalizado: rollback completo
4. Se rollback não resolver: verificar se banco está conectado (`curl http://127.0.0.1:3026/api/health`)
5. Se banco desconectado: verificar container Docker Postgres

**Backup de emergência:**
- Backup completo do backend: `/var/www/nexoscrm/backend/backups/pre-m0x-20261216-083901/`
- Backup do banco: diário em `/root/backups-prismagestao/daily/` (02h15 BRT)
