# 🚀 Deploy via GitHub Actions - Double CRM

## ✅ Configuração Completa

### 1️⃣ Configurar GitHub Secrets

Acesse: https://github.com/Chorst09/crmnexointegrator_v2/settings/secrets/actions

Clique em **"New repository secret"** e adicione:

#### Secret 1: VPS_HOST
```
Nome: VPS_HOST
Valor: 200.142.149.2
```

#### Secret 2: VPS_USER
```
Nome: VPS_USER
Valor: root
```

#### Secret 3: VPS_SSH_KEY
```
Nome: VPS_SSH_KEY
Valor: [sua chave privada SSH completa]
```

**Como obter a chave SSH:**

```bash
# No seu Mac, copie a chave privada:
cat ~/.ssh/id_rsa

# Cole TODO o conteúdo (incluindo -----BEGIN e -----END) no secret VPS_SSH_KEY
```

---

## 🔄 Deploy Automático (já configurado)

Sempre que você fizer **push para a branch main**, o deploy acontece automaticamente:

```bash
git add .
git commit -m "sua mensagem"
git push origin main
```

**O GitHub Actions vai:**
1. ✅ Clonar o código no servidor
2. 🏗️ Fazer build da imagem Docker
3. 🛑 Parar o container antigo
4. 🚀 Iniciar o novo container
5. 🏥 Verificar se está funcionando

---

## 🎯 Deploy Manual (quando precisar)

Você pode disparar o deploy manualmente no GitHub:

1. Acesse: https://github.com/Chorst09/crmnexointegrator_v2/actions
2. Clique em **"Deploy to Production"** (lado esquerdo)
3. Clique no botão **"Run workflow"**
4. Escolha a branch **main** e clique em **"Run workflow"**

---

## 📊 Acompanhar o deploy

- **URL Actions:** https://github.com/Chorst09/crmnexointegrator_v2/actions
- Veja os **logs em tempo real**
- Deploy demora cerca de **2-3 minutos**

---

## 🔐 Segurança

### ✅ Segredos configurados (GitHub Secrets):
- `VPS_HOST`: 200.142.149.2
- `VPS_USER`: root
- `VPS_SSH_KEY`: chave privada RSA (nunca commitada no código)

**Tudo seguro!** A chave SSH não está gravada em nenhum lugar do repositório ou workflows.

---

## 🏗️ Estrutura no Servidor

### Diretório do projeto:
```
/var/www/double-crm/
```

### Backups automáticos:
Antes de cada deploy, um backup é criado em:
```
/var/www/double-crm/backups/backup-YYYYMMDD-HHMMSS.tar.gz
```

### Containers Docker:
```bash
# Ver status
docker ps

# Ver logs
docker-compose -f /var/www/double-crm/docker-compose.production.yml logs -f

# Restart manual (se necessário)
docker-compose -f /var/www/double-crm/docker-compose.production.yml restart
```

---

## 🆘 Troubleshooting

### Deploy falhou?

1. **Verifique os logs:**
   - https://github.com/Chorst09/crmnexointegrator_v2/actions

2. **Acesse o servidor via SSH:**
```bash
ssh root@200.142.149.2
cd /var/www/double-crm
docker-compose -f docker-compose.production.yml logs --tail=100
```

3. **Restaurar backup (se necessário):**
```bash
ssh root@200.142.149.2
cd /var/www/double-crm
ls -lh backups/  # listar backups disponíveis
tar -xzf backups/backup-YYYYMMDD-HHMMSS.tar.gz
docker-compose -f docker-compose.production.yml up -d
```

---

## 🌐 URLs

- **Produção:** https://double.chorstconsult.com.br
- **IP Server:** 200.142.149.2
- **GitHub Actions:** https://github.com/Chorst09/crmnexointegrator_v2/actions

---

## 📝 Workflow File

O arquivo de configuração está em:
```
.github/workflows/deploy.yml
```

Para modificar o workflow, edite este arquivo e faça commit normalmente.
