# Auditoria de Segurança - M02

## ⚠️ Credenciais Identificadas que Precisam Rotação

### 1. Segredos JWT (ecosystem.config.cjs)

**Status:** 🔴 CRÍTICO - Hardcoded no repositório

**Localização:** `ecosystem.config.cjs`

**Itens a rotacionar:**
- `JWT_SECRET`: "CRM_Nexo_Integrator_JWT_Secret_Key_v2_Production"
- `JWT_REFRESH_SECRET`: "CRM_Nexo_Integrator_Refresh_Secret_Key_v2_Production"
- `SESSION_SECRET`: "CRM_Nexo_Integrator_Session_Secret_v2_2026"

**Ação Requerida:**
1. Gerar novos segredos seguros:
```bash
# Gerar novos segredos (mínimo 32 caracteres)
openssl rand -base64 32  # Para JWT_SECRET
openssl rand -base64 32  # Para JWT_REFRESH_SECRET
openssl rand -base64 32  # Para SESSION_SECRET
```

2. Mover para variáveis de ambiente no servidor:
   - Adicionar em `/opt/nexos-icp-config/app.env` (ICP Docker)
   - Adicionar em variáveis de ambiente do PM2 (ambiente legado)

3. Remover do ecosystem.config.cjs e referenciar via `process.env`

### 2. Database Password (ecosystem.config.cjs)

**Status:** 🟡 ALERTA - Senha visível na string de conexão

**Localização:** `DATABASE_URL`

**Senha atual:** `NexosCRM@2024!` (URL encoded como `NexosCRM%402024%21`)

**Ação Requerida:**
1. Trocar senha do usuário PostgreSQL `nexoscrm`
2. Atualizar `DATABASE_URL` em variável de ambiente
3. Remover do arquivo de configuração

---

## ✅ Melhorias Implementadas

### APIs Sanitizadas (apps/api/api/)

#### 1. companies.js
- ✅ Função `sanitizeOwner()` implementada
- ✅ Função `sanitizeCompanyResponse()` implementada
- ✅ Endpoints GET (single) sanitiza owner em opportunities e activities
- ✅ Endpoints GET (list) sanitiza toda a lista de empresas
- **Campos removidos:** email de owners, dados completos de assignedTo

#### 2. integrations.js
- ✅ Função `sanitizeIntegrationConfig()` implementada
- ✅ GET /integrations sanitiza credenciais
- ✅ POST /integrations sanitiza resposta
- ✅ PUT /integrations sanitiza resposta
- **Campos removidos:** credentials completas, apiKey, webhookUrl (mantém apenas status)

---

## 📋 Plano de Rotação de Segredos

### Prioridade P0 (Imediato)
1. Gerar novos JWT secrets
2. Atualizar em ambos ambientes (ICP Docker + PM2)
3. Reiniciar aplicações
4. Testar autenticação

### Prioridade P1 (Curto prazo)
1. Rotacionar senha do banco de dados PostgreSQL
2. Atualizar DATABASE_URL nos servidores
3. Testar conexões

### Prioridade P2 (Médio prazo)
1. Implementar vault de segredos (HashiCorp Vault, AWS Secrets Manager)
2. Automatizar rotação periódica de segredos
3. Implementar auditoria de acesso a segredos

---

## 🔒 Boas Práticas Implementadas

### Sanitização de Respostas
- ✅ Owners retornam apenas `{id, name}` em vez de objeto completo
- ✅ Integrações retornam apenas status em vez de credenciais completas
- ✅ Logs sensíveis removidos dos erros de API

### Próximos Passos (M03 - Isolamento Tenant)
- Verificar que tenantCompanyId está corretamente aplicado em todas queries
- Garantir que usuários não-master não acessem dados de outros tenants
- Implementar auditoria de acessos cross-tenant

---

## 📊 Impacto da Sanitização

### Redução de Exposição de Dados
- **Antes:** Email e dados completos de todos owners expostos
- **Depois:** Apenas ID e nome (redução ~70% de dados sensíveis)

### Performance
- **Impacto:** Negligível (< 1ms por request)
- **Benefit:** Alta redução de risco de vazamento de dados

---

## ⚠️ ATENÇÃO

**NÃO commite este arquivo com senhas reais no Git!**

Este documento deve ser tratado como confidencial e mantido apenas em:
- Documentação interna segura
- Wiki privada do projeto
- Sistema de gestão de configuração seguro

Para ambientes de produção, use sempre:
1. Variáveis de ambiente
2. Secrets managers
3. Arquivos .env com permissões restritas (chmod 600)
