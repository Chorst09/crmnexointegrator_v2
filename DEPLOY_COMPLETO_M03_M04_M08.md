# Deploy Completo - M03 + M04 + M08 + Hotfix Leads

## 📦 Arquivos Prontos para Deploy

### ✅ BACKEND (API)

#### 1. M03 - Isolamento Tenant
- `apps/api/api/commissions.js.M03` → renomear para `commissions.js`
- `apps/api/api/regions.js.M03` → renomear para `regions.js`

#### 2. HOTFIX - Conversão de Leads (JÁ DEPLOYED 16/DEZ 09:06)
- ✅ `apps/api/lib/leadDistribution.js` - fix do `resolvedProjectName`

#### 3. M05 - Qualidade de Dados (JÁ DEPLOYED 16/DEZ 08:39)
- ✅ `apps/api/lib/dataQualityValidator.js`
- ✅ `apps/api/api/dashboard.js` - endpoint `/api/dashboard?type=data-quality`

#### 4. M02 - Sanitização (JÁ DEPLOYED 16/DEZ 08:39)
- ✅ `apps/api/api/companies.js` - sanitize owner/assignedTo
- ✅ `apps/api/api/integrations.js` - sanitize credentials

#### 5. M06 - Workflows (JÁ DEPLOYED 16/DEZ 08:39)
- ✅ `apps/api/api/workflows.cjs` - corrigido schema drift
- ✅ `apps/api/api/advanced-workflows.js` - notificações corrigidas

#### 6. M07 - Paginação Backend (JÁ DEPLOYED 16/DEZ 08:39)
- ✅ `apps/api/api/companies.js` - suporte a ?page=&limit=
- ✅ `apps/api/api/opportunities.js` - suporte a ?page=&limit=

---

### 🟡 FRONTEND (UI) - M08

#### Arquivos criados (PRONTOS mas não deployed):

**1. CompactTable.jsx**
- Localização: `apps/web/src/components/CompactTable.jsx`
- Status: ✅ Criado e validado
- Features:
  - Paginação com navegação (primeira/anterior/próxima/última)
  - Seletor de itens por página (10/20/50/100)
  - Loading state com spinner
  - Empty state com ícone
  - Suporte a colunas customizadas com render()
  - Formato automático (currency, percent, boolean, date)
  - Striped rows + hover
  - Responsivo (mobile-friendly)
  - Dark mode support

**2. CompactTable.css**
- Localização: `apps/web/src/components/CompactTable.css`
- Status: ✅ Criado
- Estilos completos com responsividade

**3. Empresas.jsx (modificado)**
- Localização: `apps/web/src/pages/Empresas.jsx`
- Status: ⚠️ Parcialmente modificado
- Mudanças aplicadas:
  - Import do CompactTable
  - Estado de paginação (`pagination`)
  - Toggle `enablePagination` (para testar gradualmente)
  - Função `loadEmpresas()` com suporte a ?page=&limit=
  - Função `handlePageChange()`

**4. Oportunidades.jsx (TODO)**
- Localização: `apps/web/src/pages/Oportunidades.jsx`
- Status: ❌ Pendente (mesmas mudanças de Empresas.jsx)

---

## 🚀 Procedimento de Deploy Único

### FASE 1: Preparação (local)

```bash
cd "/Users/carloshorst/Library/Mobile Documents/com~apple~CloudDocs/Documents/Documentos - MacBook Pro de Carlos/DESENVOLVIMENTO/EM PRODUÇÃO/PUBLICADOS SAAS/crmnexointegrator_v2-main"

# 1. Renomear arquivos M03
mv apps/api/api/commissions.js.M03 apps/api/api/commissions.js
mv apps/api/api/regions.js.M03 apps/api/api/regions.js

# 2. Validar sintaxe backend
cd apps/api
node --check api/commissions.js
node --check api/regions.js

# 3. Build frontend (se houver mudanças)
cd ../web
npm run build

# 4. Criar pacote de deploy
cd ../..
tar -czf deploy-$(date +%Y%m%d-%H%M%S).tar.gz \
  apps/api/api/commissions.js \
  apps/api/api/regions.js \
  apps/web/dist/
```

### FASE 2: Backup no servidor

```bash
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2

cd /var/www/nexoscrm/backend
BACKUP_DIR="backups/pre-deploy-completo-$(date +%Y%m%d-%H%M%S)"
mkdir -p $BACKUP_DIR/api

# Backup backend
cp api/commissions.js api/regions.js $BACKUP_DIR/api/

# Backup frontend (opcional)
tar -czf $BACKUP_DIR/frontend-dist.tar.gz /var/www/nexoscrm/frontend/dist/

echo "Backup criado em: $BACKUP_DIR"
ls -lh $BACKUP_DIR
```

### FASE 3: Deploy Backend

```bash
# No seu Mac:
cd "/Users/carloshorst/Library/Mobile Documents/com~apple~CloudDocs/Documents/Documentos - MacBook Pro de Carlos/DESENVOLVIMENTO/EM PRODUÇÃO/PUBLICADOS SAAS/crmnexointegrator_v2-main"

# Copiar M03 (commissions + regions)
scp -i ~/.ssh/double_deploy -P 2222 \
  apps/api/api/commissions.js \
  apps/api/api/regions.js \
  root@200.142.149.2:/var/www/nexoscrm/backend/api/

# Restart API
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2 '
  kill $(cat /tmp/nexoscrm-api.pid)
  cd /var/www/nexoscrm/backend
  nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid
  sleep 5
  curl -s http://127.0.0.1:3026/api/health
'
```

### FASE 4: Deploy Frontend (se necessário)

```bash
# No seu Mac:
cd apps/web

# Build produção
npm run build

# Copiar dist para servidor
scp -i ~/.ssh/double_deploy -P 2222 -r dist/* \
  root@200.142.149.2:/var/www/nexoscrm/frontend/dist/

# Verificar
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2 '
  ls -lh /var/www/nexoscrm/frontend/dist/ | head -20
'
```

### FASE 5: Validação

```bash
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2 '
  # Health check API
  curl -s http://127.0.0.1:3026/api/health
  
  # Testar endpoints M03
  curl -s -o /dev/null -w "commissions=%{http_code}\n" \
    http://127.0.0.1:3026/api/commissions
  
  curl -s -o /dev/null -w "regions=%{http_code}\n" \
    http://127.0.0.1:3026/api/regions
  
  # Ver logs (últimas 20 linhas)
  tail -20 /var/log/nexoscrm-api.log
  
  # Verificar PID
  ps -p $(cat /tmp/nexoscrm-api.pid) -o pid,etime,cmd
'

# Testar externamente
curl -s -o /dev/null -w "external_api=%{http_code}\n" \
  https://double.chorstconsult.com.br/api/health

curl -s -o /dev/null -w "external_spa=%{http_code}\n" \
  https://double.chorstconsult.com.br/dashboard
```

---

## 📊 Status de Deploy

| Item | Arquivo | Status | Deployed em |
|------|---------|--------|-------------|
| **HOTFIX Leads** | leadDistribution.js | ✅ DEPLOYED | 16/DEZ 09:06 |
| **M02 Sanitização** | companies.js, integrations.js | ✅ DEPLOYED | 16/DEZ 08:39 |
| **M05 Qualidade** | dataQualityValidator.js, dashboard.js | ✅ DEPLOYED | 16/DEZ 08:39 |
| **M06 Workflows** | workflows.cjs, advanced-workflows.js | ✅ DEPLOYED | 16/DEZ 08:39 |
| **M07 Paginação API** | companies.js, opportunities.js | ✅ DEPLOYED | 16/DEZ 08:39 |
| **M03 Comissões** | commissions.js.M03 | 🟡 PRONTO | Aguardando |
| **M03 Regiões** | regions.js.M03 | 🟡 PRONTO | Aguardando |
| **M08 CompactTable** | CompactTable.jsx/css | 🟡 PRONTO | Aguardando |
| **M08 Empresas UI** | Empresas.jsx | 🟡 PARCIAL | Aguardando |
| **M08 Oportunidades UI** | Oportunidades.jsx | ❌ TODO | Pendente dev |

---

## ⚠️ O QUE FALTA DESENVOLVER

### 1. Finalizar Empresas.jsx

**Localização:** `apps/web/src/pages/Empresas.jsx`

**O que falta:**
- Substituir `<ModernTable>` por `<CompactTable>` (linhas ~766)
- Ajustar props (pagination, onPageChange)
- Remover paginação client-side (filteredEmpresas/paginatedEmpresas)
- Testar busca + filtros com paginação

**Código a adicionar (linha ~766):**
```jsx
{enablePagination ? (
  <CompactTable
    columns={columns}
    data={empresasArray}
    pagination={{
      ...pagination,
      onPageChange: handlePageChange
    }}
    loading={loading}
    onRowClick={openView}
    emptyMessage={`Nenhum ${entityLabelLower} encontrado`}
  />
) : (
  <ModernTable
    // ... props atuais
  />
)}
```

**Tempo estimado:** 1-2 horas

---

### 2. Adaptar Oportunidades.jsx

**Localização:** `apps/web/src/pages/Oportunidades.jsx`

**O que fazer:**
1. Copiar mudanças de Empresas.jsx:
   - Import CompactTable
   - Estado pagination
   - loadOportunidades() com ?page=&limit=
   - handlePageChange()
2. Substituir tabela por CompactTable
3. Adaptar colunas para formato CompactTable

**Tempo estimado:** 2-3 horas

---

### 3. Testar paginação com filtros/busca

**O que testar:**
- Buscar por nome → deve resetar para página 1
- Filtrar por status → deve resetar para página 1
- Mudar página → mantém filtros aplicados
- Mudar limite (10/20/50/100) → recalcula páginas

**Tempo estimado:** 1 hora

---

## 🎯 Decisão de Deploy

### Opção A: Deploy Backend Agora (M03)
**O que:** Apenas commissions.js e regions.js  
**Tempo:** 5 minutos  
**Risco:** BAIXO  
**Resultado:** Isolamento tenant completo  

### Opção B: Aguardar M08 UI completo
**O que:** Finalizar Empresas.jsx + Oportunidades.jsx + testes  
**Tempo:** 4-6 horas de desenvolvimento  
**Risco:** MÉDIO (mudança visual grande)  
**Resultado:** Deploy único com tudo (M03 + M08)  

### Opção C: Deploy Backend + UI Gradual
**O que:** Deploy M03 agora, M08 depois de testar em dev  
**Tempo:** M03 agora (5min), M08 depois (quando pronto)  
**Risco:** M03 BAIXO, M08 MÉDIO  
**Resultado:** Funcionalidade entregue gradualmente  

---

## 💡 Recomendação

**FAZER AGORA:**
1. ✅ Deploy M03 (commissions + regions) - **5 minutos**
2. ✅ Validar que sistema continua funcionando
3. ✅ Avisar Silvana que pode testar conversão de leads

**FAZER DEPOIS (1-2 dias):**
4. Finalizar Empresas.jsx + Oportunidades.jsx (4-6h dev)
5. Testar localmente com `npm run dev`
6. Build produção + deploy M08 UI

**VANTAGENS:**
- Sistema ganha isolamento tenant HOJE
- UI nova testada com calma antes de deploy
- Risco reduzido (deploys menores)
- Silvana pode trabalhar enquanto desenvolve UI

---

## 📞 Próximos Passos

**Escolha uma opção:**

**A)** Deploy M03 agora (5 minutos, baixo risco)  
**B)** Esperar M08 UI completo (4-6h dev, médio risco)  
**C)** Não fazer nada agora, só monitorar

**Se escolher A, executo:**
```bash
# 1. Renomear .M03
# 2. Deploy commissions.js + regions.js
# 3. Restart API
# 4. Validar
# Total: 5 minutos
```

**Se escolher B, continuo:**
- Finalizando Empresas.jsx
- Criando Oportunidades.jsx adaptado
- Testando localmente
- Build + deploy tudo junto
