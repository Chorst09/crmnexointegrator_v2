# HOTFIX - Conversão de Leads (16 DEZ 2026)

## 🔥 Problema Crítico

**Usuária Silvana** tentando converter LEAD em B2B → **HTTP 500 Internal Server Error**

**Erro exibido no frontend:**
```
❌ resolvedProjectName is not defined
```

**Erro nos logs da API:**
```
ReferenceError: resolvedProjectName is not defined
    at createOpportunityForLead (file:///var/www/nexoscrm/backend/lib/leadDistribution.js:553:34)
```

**Requisição que falhava:**
```json
{
  "action": "create-opportunity",
  "companyId": "d2ab537e-b692-416e-abca-7524a20eb9f2",
  "strategy": "LOAD_BALANCE",
  "sellerId": "e32a8ba2-08de-43b4-96ba-bf5df8fe1336"
}
```

---

## ✅ Causa Raiz

Variáveis **não definidas** no código antes de serem usadas:
- `resolvedProjectName`
- `resolvedProjectClientType`
- `leadEntryDate`

**Histórico do problema:**
1. Commit `4261f5b` (histórico) **CORRIGIU** o problema adicionando as 3 variáveis
2. Commit `3a2ce68` (rollback out/2026) **REMOVEU** o fix sem perceber
3. Deploy 16/DEZ manteve versão sem o fix → **LEADS QUEBRADOS**

---

## 🛠️ Correção Aplicada

**Arquivo:** `apps/api/lib/leadDistribution.js`  
**Linhas:** 547-554

**ANTES (quebrado):**
```javascript
const companyTenant = companyWithTenant?.tenantCompanyId ? String(companyWithTenant.tenantCompanyId) : null;
const resolvedTenantCompanyId = companyTenant || options.currentUser?.tenantCompanyId || sellerTenant || null;

const opportunity = await prisma.opportunity.create({
  data: {
    title: `Oportunidade - ${resolvedProjectName}`,  // ❌ NÃO DEFINIDA
    projectName: resolvedProjectName,                 // ❌ NÃO DEFINIDA
    projectClientType: resolvedProjectClientType,     // ❌ NÃO DEFINIDA
```

**DEPOIS (corrigido):**
```javascript
const companyTenant = companyWithTenant?.tenantCompanyId ? String(companyWithTenant.tenantCompanyId) : null;
const resolvedTenantCompanyId = companyTenant || options.currentUser?.tenantCompanyId || sellerTenant || null;

// Preparar dados da oportunidade
const resolvedProjectName = normalizeProjectName(
  projectName,
  `Projeto ${company.name}`
);
const resolvedProjectClientType = normalizeProjectClientType(projectClientType);
const leadEntryDate = company.leadEntryDate || company.createdAt || new Date();

const opportunity = await prisma.opportunity.create({
  data: {
    title: `Oportunidade - ${resolvedProjectName}`,  // ✅ DEFINIDA
    projectName: resolvedProjectName,                 // ✅ DEFINIDA
    projectClientType: resolvedProjectClientType,     // ✅ DEFINIDA
```

---

## 📦 Deploy Realizado

**Horário:** 16 DEZ 2026, 09:06 BRT  
**Servidor:** 200.142.149.2:2222  
**Ambiente:** /var/www/nexoscrm/backend

**Procedimento:**
```bash
# 1. Backup
mkdir -p backups/hotfix-leads-20261216-090616
cp lib/leadDistribution.js backups/hotfix-leads-20261216-090616/

# 2. Deploy
scp apps/api/lib/leadDistribution.js root@200.142.149.2:/var/www/nexoscrm/backend/lib/

# 3. Restart API
kill $(cat /tmp/nexoscrm-api.pid)
nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid

# 4. Validar
curl http://127.0.0.1:3026/api/health
# {"status":"ok","service":"crm-api","database":"connected"}
```

**Downtime:** ~5 segundos (durante restart)  
**PID novo:** 2037943  
**Status:** ✅ Operacional

---

## ✅ Validação

### Testes automatizados:
- ✅ Sintaxe validada: `node --check lib/leadDistribution.js`
- ✅ Health check: HTTP 200 {"status":"ok"}
- ✅ Logs limpos: nenhum `ReferenceError` após restart

### Testes manuais (Silvana):
- ⏳ **Aguardando confirmação** de que conversão de LEAD agora funciona

---

## 🎯 Resultado Esperado

**ANTES:** Converter LEAD → HTTP 500 (nenhuma conversão funciona)  
**DEPOIS:** Converter LEAD → HTTP 200 (cria oportunidade em QUALIFICATION)

**Dados criados na conversão:**
```javascript
{
  title: "Oportunidade - Projeto [Nome da Empresa]",
  projectName: "Projeto [Nome da Empresa]",
  projectClientType: "CORPORATE|GOVERNMENT|...",
  description: "Lead convertido para [Nome da Empresa]",
  value: 0,
  probability: 25,
  stage: "QUALIFICATION",
  leadEntryDate: [data de entrada como lead],
  ownerId: [vendedor atribuído],
  companyId: [id da empresa],
  tenantCompanyId: [tenant da empresa/vendedor]
}
```

---

## 📊 Impacto

**Severidade:** 🔴 CRÍTICA  
**Usuários afetados:** TODOS que tentaram converter LEAD desde deploy 16/DEZ  
**Funcionalidade:** Conversão de LEADS (feature core do CRM)  
**Duração do problema:** ~3 horas (06:00 - 09:06 BRT)

**Conversões perdidas durante o problema:**
- Empresa: `d2ab537e-b692-416e-abca-7524a20eb9f2`
- Tentativas da Silvana: pelo menos 3x (vistas nos logs)
- **Ação:** Silvana precisa tentar novamente após o fix

---

## 🔍 Lições Aprendidas

### 1. Rollback cego é perigoso
- Rollback para commit `3a2ce68` em OUT/2026 reverteu fix do `4261f5b`
- **Solução:** Sempre revisar diff completo antes de rollback

### 2. Testes automatizados insuficientes
- Sintaxe OK mas runtime error (variáveis undefined)
- **Solução:** Adicionar teste de integração para conversão de leads

### 3. Monitoramento de erros ausente
- Usuária descobriu o problema, não o sistema
- **Solução:** Implementar Sentry/alertas para HTTP 500

### 4. Deploy sem validação end-to-end
- Deploy 16/DEZ não testou fluxo completo de conversão
- **Solução:** Checklist de smoke tests obrigatório

---

## 📋 Checklist Pós-Hotfix

- [x] Backup criado (`hotfix-leads-20261216-090616`)
- [x] Arquivo corrigido deployed
- [x] API reiniciada (PID 2037943)
- [x] Health check OK
- [x] Logs limpos (sem ReferenceError)
- [ ] **Silvana confirma que conversão funciona**
- [ ] Testar conversão com outro usuário (validação extra)
- [ ] Adicionar teste automatizado para prevenir regressão

---

## 🔗 Referências

**Commits relacionados:**
- `4261f5b` - fix original (tinha as variáveis)
- `3a2ce68` - rollback que removeu as variáveis (causa raiz)
- Hotfix 16/DEZ - reaplica fix do `4261f5b`

**Arquivos modificados:**
- `apps/api/lib/leadDistribution.js` (linhas 547-554)

**Backups:**
- Pré-hotfix: `/var/www/nexoscrm/backend/backups/hotfix-leads-20261216-090616/`
- Pré-M0x: `/var/www/nexoscrm/backend/backups/pre-m0x-20261216-083901/`

---

## ⚠️ Próximos Passos Críticos

### Imediato:
1. ✅ Avisar Silvana para tentar novamente
2. ⏳ Confirmar que conversão funciona
3. ⏳ Validar se oportunidade foi criada corretamente no banco

### Curto prazo (24h):
4. Adicionar teste automatizado:
   ```javascript
   describe('Lead conversion', () => {
     it('should create opportunity with valid projectName', async () => {
       const result = await createOpportunityForLead(companyId);
       expect(result.projectName).toBeDefined();
       expect(result.projectClientType).toBeDefined();
     });
   });
   ```

5. Implementar monitoramento de erros (Sentry)

6. Criar checklist de smoke tests obrigatório para deploys

### Médio prazo (1 semana):
7. Revisar todos os rollbacks anteriores (OUT/2026) para identificar outros fixes perdidos
8. Implementar CI/CD com testes de integração
9. Criar ambiente de staging para validar antes de produção

---

## 📞 Contato

**Se conversão ainda não funcionar:**
1. Verificar logs: `tail -50 /var/log/nexoscrm-api.log`
2. Verificar PID: `ps -p 2037943`
3. Testar health: `curl http://127.0.0.1:3026/api/health`
4. Rollback se necessário: `cp backups/hotfix-leads-20261216-090616/leadDistribution.js lib/`
