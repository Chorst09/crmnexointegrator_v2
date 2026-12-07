# 🔄 Restauração de Backups — Implementação Completa

## 📋 Resumo

Implementada funcionalidade completa de **restauração de backups** via interface web para ambos os sistemas de backup do CRM Double (200.142.149.2).

---

## ✅ O Que Foi Implementado

### 1. **Backend APIs**

#### **Local Backup API** (`/api/admin/local-backup/*`)
- **GET `/list`** — Lista todos os backups locais (dumps PostgreSQL)
- **GET `/download/:filename`** — Download de backup específico
- **POST `/validate`** — Valida integridade do backup (pg_restore --list)
- **POST `/restore`** — Restaura backup no banco de produção
- **GET `/restore-log`** — Visualiza log da última restauração

#### **Drive Backup API** (atualizada)
- **POST `/admin/drive-backup/restore`** — Restaura backup do Google Drive

### 2. **Frontend Components**

#### **LocalBackup.jsx** (NOVO)
Interface completa para gerenciar backups locais:
- Listagem com data, hora e tamanho
- Botão "Validar" — verifica integridade antes de restaurar
- Botão "Restaurar" — restauração com confirmação e backup de segurança automático
- Botão "Download" — baixa backup localmente
- Visualização de logs de restauração em tempo real

#### **DriveBackup.jsx** (ATUALIZADO)
Adicionado botão "🔄 Restaurar" para cada backup do Google Drive:
- Confirmação com aviso de substituição do banco
- Backup de segurança automático antes da restauração
- Feedback em tempo real

### 3. **Interface Web**

Nova aba adicionada em **Configurações → Backup**:
- 🛡️ **Rotina Automatizada** (Diário às 02h30)
- ☁️ **Google Drive** · Diário às 18h
- 💾 **Backups Locais (PostgreSQL)** ← NOVO
- 💾 **Exportação / Restauração Manual (.json)**

---

## 🔐 Segurança

### Proteções Implementadas

1. **Confirmação dupla** — Dialog JavaScript + Header HTTP
2. **Backup de segurança automático** — Criado antes de qualquer restauração
3. **Validação prévia obrigatória** — Botão "Restaurar" só ativa após validação
4. **Lock files** — Previne restaurações simultâneas
5. **Rollback automático** — Em caso de erro, reverte para backup de segurança
6. **Logs detalhados** — Todas operações registradas com timestamp

### Headers de Confirmação

```javascript
// Local Backup
headers['x-restore-confirmation'] = 'RESTAURAR_BANCO'

// Google Drive Backup
headers['x-restore-confirmation'] = 'RESTAURAR_DOUBLECRM'
```

---

## 🚀 Como Usar

### Via Interface Web

1. Acesse **https://double.chorstconsult.com.br**
2. Login como MASTER ou ADMIN
3. Menu **Administração** → **Configurações** → **Backup**
4. Clique na aba **💾 Backups Locais (PostgreSQL)** ou **☁️ Google Drive**

#### Restauração de Backup Local:

1. Clique em **"Validar"** no backup desejado
2. Aguarde confirmação ✅ (verifica integridade)
3. Clique em **"Restaurar"**
4. Confirme a operação no dialog
5. Aguarde conclusão (1-2 minutos)
6. Visualize o log da restauração

#### Restauração de Backup do Google Drive:

1. Clique em **"Preparar restauração"** (baixa do Drive)
2. Aguarde download e validação de checksum
3. Clique em **"🔄 Restaurar"**
4. Confirme a operação no dialog
5. Aguarde conclusão (2-3 minutos)

### Via CLI (alternativo)

```bash
# Restaurar backup local
bash /BACKUP/restore-doublecrm.sh doublecrm-20261123-023000.dump

# Restaurar backup do Google Drive
bash /BACKUP/restore-doublecrm.sh doublecrm-full-20261123-110252.tar.gz
```

---

## 📂 Arquivos Criados/Modificados

### Backend
- `/var/www/nexoscrm/backend/api/local-backup.cjs` (NOVO)
- `/var/www/nexoscrm/backend/api/drive-backup.cjs` (ATUALIZADO)
- `/var/www/nexoscrm/backend/server.js` (rotas registradas nas linhas 157-158)
- `/BACKUP/restore-doublecrm.sh` (NOVO — script bash de restauração)

### Frontend
- `apps/web/src/components/LocalBackup.jsx` (NOVO)
- `apps/web/src/components/DriveBackup.jsx` (ATUALIZADO)
- `apps/web/src/pages/Administracao.jsx` (ATUALIZADO — nova aba)

---

## 🔍 Testes Realizados

✅ Build do frontend — Concluído sem erros  
✅ Deploy para produção — `/var/www/nexoscrm/frontend/current/`  
✅ APIs funcionando — Health check OK  
✅ PM2 ativo — nexoscrm-api online (27 minutos uptime)  
✅ Rotas registradas — `/api/admin/local-backup/*` e `/api/admin/drive-backup/*`  

---

## ⚠️ Notas Importantes

1. **Apenas usuários MASTER e ADMIN** podem restaurar backups
2. **A API fica indisponível** durante a restauração (1-3 minutos)
3. **Sempre valide** o backup antes de restaurar
4. **Backup de segurança** é criado automaticamente em `/BACKUP/safety/`
5. **Em caso de erro**, o sistema tenta reverter automaticamente
6. **Faça download** de backups importantes para armazenamento externo

---

## 📊 Localização dos Backups

| Tipo | Diretório | Retenção |
|------|-----------|----------|
| **Local (Rotina 02h30)** | `/BACKUP/` | 14 dias |
| **Google Drive (18h)** | `/BACKUP/GOOGLE_DRIVE/` | 3 cópias |
| **Backup de Segurança** | `/BACKUP/safety/` | Manual |

---

## 🎯 Deploy Realizado

**Data:** 23 de novembro de 2026  
**Servidor:** 200.142.149.2 (double.chorstconsult.com.br)  
**Status:** ✅ Produção — Funcionando  

---

## 📞 Suporte

Em caso de problemas:
1. Verifique os logs: `pm2 logs nexoscrm-api`
2. Consulte o log de restauração via interface ou em `/BACKUP/restore.log`
3. Backup de segurança disponível em `/BACKUP/safety/` (caso precise reverter)

---

**Implementado por:** Kiro AI Assistant  
**Última atualização:** 23/11/2026 16:17 BRT
