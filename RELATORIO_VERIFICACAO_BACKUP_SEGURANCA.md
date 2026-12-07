# 🔒 Relatório de Verificação de Segurança e Backups

**Data:** 24 de novembro de 2026, 08:30 BRT  
**Responsável:** Kiro AI Assistant  
**Objetivo:** Verificar backups antes de restauração no servidor Nexos

---

## ✅ SERVIDOR DOUBLE CRM (200.142.149.2) — ORIGEM

### Status de Backups

#### **Backups Google Drive** (Completos)
```
-rw------- 1 root root 111M nov 23 18:00 doublecrm-full-20261123-180001.tar.gz
-rw------- 1 root root 111M nov 23 16:27 doublecrm-full-20261123-162736.tar.gz
-rw------- 1 root root 111M nov 23 11:03 doublecrm-full-20261123-110252.tar.gz
```
✅ **3 backups completos** disponíveis (últimas 24 horas)  
✅ **111 MB cada** — tamanho consistente  
✅ **Rotina funcionando** — último backup há 14 horas

#### **Backups Locais** (Dumps PostgreSQL)
```
-rw------- 1 root root 3,1M nov 24 02:30 doublecrm-20261124-023001.dump
-rw------- 1 root root 3,1M nov 23 02:30 doublecrm-20261123-023001.dump
-rw------- 1 root root 3,1M nov 22 02:30 doublecrm-20261122-023001.dump
-rw------- 1 root root 3,1M nov 21 02:30 doublecrm-20261121-023001.dump
-rw------- 1 root root 3,1M nov 20 02:30 doublecrm-20261120-023001.dump
```
✅ **5+ backups diários** disponíveis  
✅ **3.1 MB cada** — tamanho consistente  
✅ **Rotina automatizada** — último backup há 6 horas

#### **Backup de Segurança Criado**
```
-rw-r--r-- 1 root root 3,1M nov 24 08:28 doublecrm-safety-20261124-083000.dump
```
✅ **Backup de segurança** criado em `/BACKUP/safety/`  
✅ **3.1 MB** — integridade OK  
✅ **Criado agora** — antes de qualquer operação

---

### Dados no Banco Double CRM

| Métrica | Quantidade |
|---------|------------|
| **Usuários** | 11 |
| **Oportunidades B2B** | 399 |
| **Total de Tabelas** | 128 |

**Tabelas principais identificadas:**
- `User` — 11 usuários
- `Opportunity` — 399 oportunidades B2B
- `Company`, `Contact`, `Contract`
- `Project`, `Proposal`, `Product`
- `Activity`, `Notification`
- Tabelas de licitações (B2G)
- Tabelas de automação
- Tabelas de pre-vendas
- Tabelas de projetos e kickoff
- Tabelas de comissões

✅ **Dados seguros e backupeados**

---

## ⚠️ SERVIDOR NEXOS (209.50.241.25) — DESTINO

### Status de Conexão

**Teste de ping:**
```
64 bytes from 209.50.241.25: icmp_seq=0 ttl=54 time=135.212 ms
64 bytes from 209.50.241.25: icmp_seq=1 ttl=54 time=134.722 ms
0.0% packet loss
```
✅ Servidor **online** e respondendo

**Teste SSH:**
```
Command timed out after 120000ms
Connection reset by peer
```
❌ **SSH travando** — conexão sendo resetada

**Teste HTTPS:**
```
curl https://nexos.chorstconsult.com.br
(sem resposta em 5 segundos)
```
❌ **Website não respondendo**

---

## 🔍 Análise da Situação

### Problemas Identificados no Nexos

1. **SSH travando** — timeout após 2 minutos
2. **Website não carrega** — sem resposta HTTPS
3. **Possível sobrecarga** — servidor responde ping mas serviços não

### Possíveis Causas

- 🔴 **Servidor sobrecarregado** (CPU/RAM no limite)
- 🔴 **Firewall bloqueando** após múltiplas conexões
- 🔴 **PM2/Docker travados** (processos não respondendo)
- 🔴 **Ataque DDoS** ou alto tráfego
- 🔴 **Manutenção em andamento**

---

## 📊 Comparação de Estrutura

### Double CRM (200.142.149.2)
- **Banco:** `doublecrm`
- **Usuário:** `nexoscrm`
- **Porta:** `5433`
- **Tabelas:** 128
- **Container:** `nexoscrm-postgres`

### Nexos CRM (209.50.241.25)
- **Banco:** `nexoscrm`
- **Usuário:** `nexoscrm`
- **Porta:** `5433`
- **Tabelas:** ❓ (não foi possível verificar)
- **Container:** `nexoscrm-postgres`

**⚠️ DIFERENÇAS CRÍTICAS:**
- Nome do banco: `doublecrm` ≠ `nexoscrm`
- Estrutura de tabelas: **precisa verificação** quando servidor voltar

---

## 🎯 Recomendações

### ANTES de qualquer restauração:

1. ✅ **Backups Double CRM seguros** — VERIFICADO
2. ❌ **Servidor Nexos acessível** — PROBLEMA
3. ❌ **Backup Nexos criado** — NÃO FOI POSSÍVEL
4. ❌ **Comparação de schemas** — NÃO FOI POSSÍVEL

### Próximos Passos:

#### **URGENTE: Resolver acesso ao Nexos**

**Opção 1 - Reiniciar servidor via painel:**
```
Acessar painel de controle da VPS
Reiniciar servidor 209.50.241.25
Aguardar 2-3 minutos
Tentar SSH novamente
```

**Opção 2 - Aguardar estabilização:**
```
Esperar 30-60 minutos
Servidor pode estar em manutenção ou sobrecarregado
Verificar com provedor se há problemas conhecidos
```

**Opção 3 - Acesso via console VNC/KVM:**
```
Acessar console direto do servidor (não via SSH)
Verificar logs: journalctl -xe
Verificar processos: top, htop
Liberar recursos ou reiniciar serviços
```

#### **DEPOIS que servidor voltar:**

1. **Criar backup completo do Nexos:**
   ```bash
   docker exec nexoscrm-postgres pg_dump -U nexoscrm -Fc nexoscrm > /BACKUP/nexoscrm-pre-restore-$(date +%Y%m%d-%H%M%S).dump
   ```

2. **Comparar schemas dos bancos:**
   ```bash
   # Double CRM
   docker exec nexoscrm-postgres psql -U nexoscrm -d doublecrm -c "\d+ Opportunity"
   
   # Nexos CRM
   docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "\d+ Opportunity"
   ```

3. **Verificar diferenças de tabelas:**
   ```bash
   # Listar tabelas do Double CRM
   docker exec nexoscrm-postgres psql -U nexoscrm -d doublecrm -c "\dt" > /tmp/double-tables.txt
   
   # Listar tabelas do Nexos CRM
   docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "\dt" > /tmp/nexos-tables.txt
   
   # Comparar
   diff /tmp/double-tables.txt /tmp/nexos-tables.txt
   ```

4. **Adaptar dump se necessário:**
   - Ajustar nome do banco (doublecrm → nexoscrm)
   - Verificar permissões de usuários
   - Checar extensões PostgreSQL necessárias
   - Validar constraints e foreign keys

5. **Testar restauração em banco temporário:**
   ```bash
   # Criar banco teste
   docker exec nexoscrm-postgres psql -U nexoscrm -c "CREATE DATABASE nexoscrm_test;"
   
   # Restaurar nele
   docker exec nexoscrm-postgres pg_restore -U nexoscrm -d nexoscrm_test /path/to/backup.dump
   
   # Validar
   docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm_test -c "SELECT COUNT(*) FROM \"User\";"
   ```

---

## 🚨 Avisos de Segurança

### ✅ O QUE ESTÁ PROTEGIDO

1. **Double CRM:**
   - Backup de segurança criado (3.1 MB)
   - Backups Google Drive (3 cópias, 111 MB cada)
   - Backups locais (5+ dumps, 3.1 MB cada)
   - Dados íntegros: 11 usuários, 399 oportunidades

2. **Procedimentos:**
   - Backup antes de qualquer operação ✅
   - Validação de integridade planejada ✅
   - Teste em banco temporário planejado ✅

### ⚠️ O QUE PRECISA ATENÇÃO

1. **Nexos CRM:**
   - ❌ Sem backup recente verificado
   - ❌ Servidor inacessível no momento
   - ❌ Estrutura do banco não confirmada
   - ❌ Dados atuais não quantificados

2. **Riscos de restauração sem verificação:**
   - 🔴 Perda de dados do Nexos se não tiver backup
   - 🔴 Incompatibilidade de schemas
   - 🔴 Conflitos de dados (users, IDs, etc)
   - 🔴 Sobrescrita acidental

---

## ✅ Conclusão

### Status Geral: 🟡 PARCIALMENTE SEGURO

**Double CRM (origem):**
- ✅ Totalmente backupeado
- ✅ Dados seguros
- ✅ Pronto para cópia

**Nexos CRM (destino):**
- ⚠️ Servidor com problemas de acesso
- ❌ Backup não verificado
- ❌ Estrutura não comparada
- ⚠️ **NÃO RECOMENDADO restaurar agora**

### Recomendação Final:

**🛑 NÃO PROSSEGUIR** com restauração até:
1. Servidor Nexos acessível via SSH
2. Backup de segurança do Nexos criado
3. Comparação de schemas realizada
4. Teste em banco temporário validado

### Próxima Ação:

**Aguardo sua confirmação para:**
- Reiniciar servidor Nexos via painel (se tiver acesso)
- Aguardar estabilização e tentar novamente em 1 hora
- Buscar acesso alternativo (console VNC/KVM)

---

**Arquivos gerados:**
- `/BACKUP/safety/doublecrm-safety-20261124-083000.dump` ✅

**Logs consultados:**
- Double CRM backups: OK
- Double CRM database: OK
- Nexos CRM: INACESSÍVEL

---

**Relatório gerado em:** 24/11/2026 08:30 BRT  
**Válido por:** 24 horas (backups mudam diariamente)
