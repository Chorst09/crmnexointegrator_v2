# Pendências M03 + M08 - NÃO DEPLOYED

## 📋 Status das Melhorias

### ✅ JÁ DEPLOYED (16 DEZ 2026, VPS 200.142.149.2)
- **M02**: Sanitização de respostas (companies.js, integrations.js)
- **M05**: Relatório de qualidade de dados (dashboard.js, lib/dataQualityValidator.js)
- **M06**: Correção de workflows HTTP 500 (workflows.cjs, advanced-workflows.js)
- **M07**: Paginação opcional (companies.js, opportunities.js)
- **M03 parcial**: Gate administrativo em integrations.js

**Backup deployed:** `/var/www/nexoscrm/backend/backups/pre-m0x-20261216-083901/`

---

### 🟡 PRONTO MAS NÃO DEPLOYED (M03 completo)

#### Arquivos novos criados (sufixo .M03):
- `apps/api/api/commissions.js.M03` - Isolamento tenant via opportunity → company
- `apps/api/api/regions.js.M03` - Filtro tenant em users/companies relacionados + gate admin

#### O que foi adicionado:

**commissions.js.M03:**
- GET: filtra comissões por `opportunity.company.tenantCompanyId` para usuários não-MASTER
- POST: valida se `opportunityId` fornecida pertence ao tenant antes de criar
- PUT: valida se comissão pertence ao tenant antes de atualizar
- M02: sanitiza `seller.email` nas respostas (retorna apenas `{id, name}`)

**regions.js.M03:**
- GET: filtra `users` e `companies` relacionadas ao tenant (regiões são globais mas exibem apenas dados do tenant)
- POST/PUT/DELETE: apenas MASTER/ADMIN podem gerenciar regiões (são entidades globais)
- _count também respeita filtro de tenant

#### Validação de sintaxe:
```bash
cd apps/api
node --check api/commissions.js.M03  # OK
node --check api/regions.js.M03       # OK
```

#### Deploy manual (quando autorizado):
```bash
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2
cd /var/www/nexoscrm/backend
mkdir -p backups/pre-m03-$(date +%Y%m%d-%H%M%S)
cp api/commissions.js api/regions.js backups/pre-m03-$(date +%Y%m%d-%H%M%S)/

# Copiar arquivos locais:
scp -i ~/.ssh/double_deploy -P 2222 apps/api/api/commissions.js.M03 root@200.142.149.2:/var/www/nexoscrm/backend/api/commissions.js
scp -i ~/.ssh/double_deploy -P 2222 apps/api/api/regions.js.M03 root@200.142.149.2:/var/www/nexoscrm/backend/api/regions.js

# Restart:
kill $(cat /tmp/nexoscrm-api.pid)
cd /var/www/nexoscrm/backend && nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid
curl http://127.0.0.1:3026/api/health
```

#### Validação pós-deploy:
```bash
# Testar com usuário não-MASTER (deve ver apenas comissões do próprio tenant):
curl -H "Authorization: Bearer <token_non_master>" http://127.0.0.1:3026/api/commissions

# Testar criação de comissão com opportunityId de outro tenant (deve retornar 403):
curl -X POST -H "Authorization: Bearer <token_non_master>" -H "Content-Type: application/json" \
  -d '{"opportunityId":"<id_outro_tenant>","sellerId":"...","percentage":10,"amount":1000}' \
  http://127.0.0.1:3026/api/commissions
```

---

### 🔴 PENDENTE (Refatoração Dashboard - M04)

**Problema:** Dashboard geral faz agregações pesadas em memória após buscar TODOS os registros.

**Arquivos a refatorar:**
- `apps/api/api/dashboard.js` (linhas ~200-350, função `buildGeneralDashboard`)

**O que fazer:**
1. Substituir `.findMany()` seguido de loop por `.groupBy()` ou queries com `_count`, `_sum`, `_avg`
2. Exemplo atual (ineficiente):
   ```javascript
   const opportunities = await prisma.opportunity.findMany({ where });
   const wonCount = opportunities.filter(o => o.stage === 'WON').length;
   const wonValue = opportunities.filter(o => o.stage === 'WON').reduce((sum, o) => sum + o.value, 0);
   ```
   
3. Exemplo refatorado (eficiente):
   ```javascript
   const wonStats = await prisma.opportunity.aggregate({
     where: { ...where, stage: 'WON' },
     _count: { id: true },
     _sum: { value: true }
   });
   const wonCount = wonStats._count.id;
   const wonValue = wonStats._sum.value || 0;
   ```

4. Aplicar refatoração em:
   - Contagem de oportunidades por estágio (usar `groupBy({ by: ['stage'], _count: true })`)
   - Soma de valores por vendedor (usar `groupBy({ by: ['ownerId'], _sum: { value: true } })`)
   - Contagem de atividades vencidas (usar `count({ where: { dueDate: { lt: now }, status: { notIn: ['COMPLETED'] } } })`)

**Risco:** ALTO (muda queries críticas do dashboard principal)  
**Validação necessária:**
- Medir tempo de resposta antes/depois com `console.time('dashboard')` / `console.timeEnd('dashboard')`
- Testar com dataset grande (>1000 oportunidades)
- Validar que resultados são idênticos aos atuais

**Deploy:** Apenas após validação extensiva em desenvolvimento

---

### 🔴 PENDENTE (UI Compacta + Paginação - M08)

**Arquivos frontend a criar/alterar:**
- `apps/web/src/components/ui/CompactTable.tsx` (novo)
- `apps/web/src/components/ui/CompactHeader.tsx` (novo)
- `apps/web/src/pages/Empresas.tsx` (consumir paginação)
- `apps/web/src/pages/Oportunidades.tsx` (consumir paginação)

**O que fazer:**

#### 1. CompactTable.tsx (componente reutilizável)
```tsx
interface CompactTableProps<T> {
  columns: Array<{
    key: keyof T;
    label: string;
    render?: (item: T) => React.ReactNode;
  }>;
  data: T[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
    onPageChange: (page: number) => void;
  };
  loading?: boolean;
}

export function CompactTable<T>({ columns, data, pagination, loading }: CompactTableProps<T>) {
  return (
    <div className="compact-table">
      <table>
        <thead>
          <tr>
            {columns.map(col => <th key={String(col.key)}>{col.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={columns.length}>Carregando...</td></tr>
          ) : data.length === 0 ? (
            <tr><td colSpan={columns.length}>Nenhum registro encontrado</td></tr>
          ) : (
            data.map((item, idx) => (
              <tr key={idx}>
                {columns.map(col => (
                  <td key={String(col.key)}>
                    {col.render ? col.render(item) : String(item[col.key] || '')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      
      {pagination && (
        <div className="pagination">
          <button 
            disabled={pagination.page === 1}
            onClick={() => pagination.onPageChange(pagination.page - 1)}
          >
            Anterior
          </button>
          <span>Página {pagination.page} de {pagination.pages} ({pagination.total} registros)</span>
          <button 
            disabled={pagination.page === pagination.pages}
            onClick={() => pagination.onPageChange(pagination.page + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}
```

#### 2. Empresas.tsx (consumir paginação)
```tsx
// Estado atual (sem paginação):
const [companies, setCompanies] = useState([]);

// Estado novo (com paginação):
const [companies, setCompanies] = useState([]);
const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 0 });
const [loading, setLoading] = useState(false);

// Função de carregamento atual:
const loadCompanies = async () => {
  const response = await fetch('/api/companies');
  const data = await response.json();
  setCompanies(data);
};

// Função de carregamento nova:
const loadCompanies = async (page = 1, limit = 20) => {
  setLoading(true);
  try {
    const response = await fetch(`/api/companies?page=${page}&limit=${limit}`);
    const data = await response.json();
    
    // Backend retorna {data, pagination} quando page está presente
    if (data.data) {
      setCompanies(data.data);
      setPagination(data.pagination);
    } else {
      // Fallback para backend antigo (array direto)
      setCompanies(data);
      setPagination({ page: 1, limit: data.length, total: data.length, pages: 1 });
    }
  } finally {
    setLoading(false);
  }
};

// Usar CompactTable:
<CompactTable
  columns={[
    { key: 'name', label: 'Nome' },
    { key: 'document', label: 'CNPJ/CPF' },
    { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status} /> }
  ]}
  data={companies}
  pagination={{
    ...pagination,
    onPageChange: (page) => loadCompanies(page, pagination.limit)
  }}
  loading={loading}
/>
```

**Risco:** MÉDIO (mudança visual significativa)  
**Validação necessária:**
- Testar em desenvolvimento com diferentes tamanhos de dataset
- Validar que filtros continuam funcionando com paginação
- Testar ordenação (se aplicável)
- Garantir que links de navegação (ex: clicar numa empresa pra ver detalhes) continuam funcionando

**Deploy:** Apenas após aprovação visual do usuário

---

### 🔴 CRÍTICO (Rotação de Segredos - ver SECURITY_AUDIT.md)

**Arquivos afetados:**
- `ecosystem.config.cjs` (legado, porta 3026)
- `/opt/nexos-icp-config/app.env` (ICP Docker, se aplicável)
- Variáveis de ambiente no servidor Double

**Segredos a rotacionar:**
1. `JWT_SECRET` (atualmente: `CRM_Nexo_Integrator_JWT_Secret_Key_v2_Production`)
2. `JWT_REFRESH_SECRET` (atualmente: `CRM_Nexo_Integrator_Refresh_Secret_Key_v2_Production`)
3. `SESSION_SECRET` (atualmente: `CRM_Nexo_Integrator_Session_Secret_v2_2026`)
4. Senha do PostgreSQL `nexoscrm` (atualmente: `NexosCRM@2024!`)

**Procedimento:**
```bash
# 1. Gerar novos segredos:
openssl rand -base64 32  # JWT_SECRET
openssl rand -base64 32  # JWT_REFRESH_SECRET
openssl rand -base64 32  # SESSION_SECRET
openssl rand -base64 24  # Senha Postgres

# 2. Atualizar ecosystem.config.cjs (legado) OU app.env (ICP):
# IMPORTANTE: Fazer em janela de manutenção, avisar usuários

# 3. Rotacionar senha do Postgres:
docker exec nexoscrm-postgres psql -U postgres -c "ALTER USER nexoscrm WITH PASSWORD '<nova_senha>';"

# 4. Atualizar DATABASE_URL com nova senha

# 5. Restart da API (todos os tokens existentes serão invalidados)
kill $(cat /tmp/nexoscrm-api.pid)
nohup node server.cjs > /var/log/nexoscrm-api.log 2>&1 & echo $! > /tmp/nexoscrm-api.pid

# 6. Atualizar script de backup:
vim /usr/local/sbin/backup-prismagestao-data
# Trocar senha hardcoded na linha PGPASSWORD="..."
```

**Risco:** CRÍTICO (invalida todas as sessões ativas)  
**Validação necessária:**
- Janela de manutenção combinada (fim de semana/madrugada)
- Avisar usuários com antecedência (todos precisarão fazer login novamente)
- Testar autenticação após rotação
- Validar que backup automático continua funcionando

---

## 📊 Resumo Executivo

| Melhoria | Status | Risco | Deploy |
|----------|--------|-------|--------|
| M02 Sanitização | ✅ Deployed | BAIXO | 16/DEZ ✅ |
| M05 Qualidade de dados | ✅ Deployed | ZERO | 16/DEZ ✅ |
| M06 Workflows fix | ✅ Deployed | MÉDIO→ZERO | 16/DEZ ✅ |
| M07 Paginação | ✅ Deployed | ZERO | 16/DEZ ✅ |
| M03 Integrations gate | ✅ Deployed | BAIXO | 16/DEZ ✅ |
| **M03 Comissões** | 🟡 Pronto | BAIXO | **Aguardando autorização** |
| **M03 Regiões** | 🟡 Pronto | BAIXO | **Aguardando autorização** |
| **M04 Dashboard refactor** | 🔴 Pendente | ALTO | Validação extensa necessária |
| **M08 UI Compacta** | 🔴 Pendente | MÉDIO | Aprovação visual necessária |
| **Rotação segredos** | 🔴 Crítico | CRÍTICO | Janela de manutenção |

---

## 🎯 Próximos Passos Recomendados

### Curto prazo (próximas 24-48h):
1. ✅ Monitorar logs do deploy 16/DEZ por 24-48h
2. ✅ Validar com usuário real que telas continuam funcionando
3. ⏳ **Se tudo OK**: autorizar deploy M03 (commissions + regions)

### Médio prazo (próxima semana):
4. Implementar M08 UI em desenvolvimento
5. Testar exaustivamente M08 antes de levar pra produção
6. Refatorar dashboard (M04) em branch separada
7. Medir performance antes/depois do M04

### Longo prazo (próximas 2-3 semanas):
8. Planejar janela de manutenção para rotação de segredos
9. Avisar usuários com 1 semana de antecedência
10. Executar rotação em horário de baixo tráfego
11. Configurar CI/CD + testes automatizados
12. Implementar monitoramento (Sentry/Datadog)

---

## 📞 Validação Pré-Deploy M03

Antes de fazer deploy dos arquivos .M03, executar:

```bash
# 1. Backup completo do banco:
ssh -i ~/.ssh/double_deploy -p 2222 root@200.142.149.2 \
  'docker exec postgresql_17 pg_dump -U nexos_icp nexos_icp > /root/backup-pre-m03-$(date +%Y%m%d).sql'

# 2. Validar sintaxe:
cd apps/api
node --check api/commissions.js.M03
node --check api/regions.js.M03

# 3. Testar em desenvolvimento (se houver ambiente):
# - Criar comissão com opportunity de outro tenant (deve dar 403)
# - Listar regiões como não-MASTER (deve filtrar users/companies)
# - Tentar criar região como SELLER (deve dar 403)

# 4. Se tudo OK, seguir procedimento de deploy acima
```

---

## ⚠️ IMPORTANTE

**NÃO FAZER DEPLOY AUTOMÁTICO** dos arquivos .M03 até:
1. Deploy 16/DEZ ser validado por 24-48h SEM ERROS
2. Usuário autorizar explicitamente o próximo deploy
3. Backup do banco ser confirmado

**EM CASO DE DÚVIDA:**
- Consultar `ANALISE_IMPACTO_DEPLOY_20261216.md` (causas raiz + procedimentos)
- Testar em desenvolvimento ANTES de produção
- Manter backups recentes SEMPRE disponíveis
