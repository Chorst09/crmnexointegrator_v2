# 🚀 Deploy Double CRM - Instruções

## ⚡ Deploy Rápido (1 comando)

```bash
./deploy-double.sh
```

Pronto! O script faz tudo automaticamente:
- ✅ Commit e push das mudanças
- ✅ Backup do banco de dados
- ✅ Atualiza código no servidor
- ✅ Rebuild dos containers
- ✅ Restart seguro (mantém postgres rodando)
- ✅ Verificação de saúde
- ✅ Limpeza de imagens antigas

---

## 📋 Deploy Manual (passo a passo)

Se preferir fazer manualmente:

### 1. Commit e Push
```bash
git add .
git commit -m "sua mensagem"
git push origin main
```

### 2. Deploy no servidor
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm

# Backup do banco
docker exec nexoscrm-postgres pg_dump -U nexoscrm -d doublecrm > backups/backup-$(date +%Y%m%d-%H%M%S).sql

# Atualizar código
git pull origin main

# Rebuild containers
docker-compose -f docker-compose.production.yml build --no-cache
docker-compose -f docker-compose.production.yml up -d

# Verificar status
docker-compose -f docker-compose.production.yml ps
```

---

## 🔍 Verificar Status

### Ver containers rodando
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker ps"
```

### Ver logs em tempo real
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "cd /var/www/double-crm && docker-compose -f docker-compose.production.yml logs -f"
```

### Verificar saúde da API
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "curl -s http://localhost:3002/api/health"
```

### Verificar banco de dados
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker exec nexoscrm-postgres psql -U nexoscrm -d doublecrm -c 'SELECT COUNT(*) as empresas FROM \"Company\";'"
```

---

## 🆘 Troubleshooting

### Container não inicia

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm
docker-compose -f docker-compose.production.yml logs --tail=100
```

### Reiniciar containers

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm
docker-compose -f docker-compose.production.yml restart
```

### Restaurar backup do banco

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm/backups
ls -lh  # listar backups disponíveis

# Restaurar (substitua YYYYMMDD-HHMMSS pelo backup desejado)
docker exec -i nexoscrm-postgres psql -U nexoscrm -d doublecrm < doublecrm-YYYYMMDD-HHMMSS.sql
```

### Limpar tudo e recomeçar (CUIDADO!)

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm

# Backup ANTES de limpar
docker exec nexoscrm-postgres pg_dump -U nexoscrm -d doublecrm > backups/backup-antes-limpar-$(date +%Y%m%d-%H%M%S).sql

# Parar containers (mantém postgres)
docker-compose -f docker-compose.production.yml stop backend frontend
docker-compose -f docker-compose.production.yml rm -f backend frontend

# Rebuild completo
docker-compose -f docker-compose.production.yml build --no-cache
docker-compose -f docker-compose.production.yml up -d
```

---

## 🔐 Segurança dos Dados

### ✅ Dados sempre protegidos

- **Container postgres NUNCA é parado** durante deploy
- **Backup automático** antes de cada deploy
- **Últimos 10 backups mantidos** automaticamente
- **Dados atuais:**
  - 352 Empresas
  - 376 Oportunidades
  - Todos os contratos, contatos e históricos

### 📦 Backups armazenados em

```
/var/www/double-crm/backups/
```

### 🔄 Restaurar backup se algo der errado

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
cd /var/www/double-crm/backups
ls -lht | head -5  # últimos 5 backups

# Restaurar (use o nome do backup)
docker exec -i nexoscrm-postgres psql -U nexoscrm -d doublecrm < doublecrm-20261207-123456.sql
```

---

## 🌐 URLs e Portas

| Serviço | Porta | URL |
|---------|-------|-----|
| Backend API | 3002 | http://localhost:3002 |
| Frontend | 8080 | http://localhost:8080 |
| Postgres | 5433 | localhost:5433 |
| Produção | 80/443 | https://double.chorstconsult.com.br |

---

## 📊 Comandos Úteis

### Ver uso de disco
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "df -h"
```

### Ver uso de memória
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "free -h"
```

### Ver tamanho do banco
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker exec nexoscrm-postgres psql -U nexoscrm -d doublecrm -c 'SELECT pg_size_pretty(pg_database_size(current_database()));'"
```

### Limpar imagens Docker antigas
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker image prune -af"
```

### Ver logs de um container específico
```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker logs nexoscrm-backend --tail=50 -f"
ssh -i ~/.ssh/id_double_crm root@200.142.149.2 "docker logs nexoscrm-frontend --tail=50 -f"
```

---

## 🎯 Workflow Recomendado

1. **Desenvolvimento local:**
   - Faça suas alterações
   - Teste localmente
   - Commit

2. **Deploy:**
   ```bash
   ./deploy-double.sh
   ```

3. **Verificação:**
   - Acesse https://double.chorstconsult.com.br
   - Verifique se tudo funciona
   - Monitore logs se necessário

4. **Se algo der errado:**
   - Restaure o backup mais recente
   - Ou reverta o commit e faça novo deploy

---

## 📞 Suporte

**Servidor:** 200.142.149.2  
**Usuário:** root  
**Chave SSH:** `~/.ssh/id_double_crm`  
**Diretório:** `/var/www/double-crm`

**Banco de Dados:**
- Container: `nexoscrm-postgres`
- Porta: `5433`
- Usuário: `nexoscrm`
- Database: `doublecrm`

---

## ⚠️ IMPORTANTE

- **SEMPRE faça backup antes de mudanças críticas**
- **NUNCA execute `docker-compose down`** (mata o postgres e perde dados)
- **Use apenas `stop` e `rm` para backend/frontend**
- **Mantenha os backups em local seguro**
