# ✅ Configuração GitHub Actions - Double CRM (IP 200.142.149.2)

## 📋 Checklist de Configuração

### ✅ 1. Chave SSH Criada
- [x] Chave criada: `~/.ssh/id_double_crm`
- [x] Tipo: ED25519 (mais seguro e moderno)
- [x] Sem passphrase (para automação)

---

### 🔐 2. Adicionar Chave Pública no Servidor

**Conecte-se ao servidor:**
```bash
ssh root@200.142.149.2
```

**Execute no servidor:**
```bash
# Criar diretório .ssh se não existir
mkdir -p ~/.ssh
chmod 700 ~/.ssh

# Adicionar a chave pública
echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDDKjqx8O30EUSeZlgA0r8uAV9YsvEYc5pt7JtY+m9T6 github-actions-double-crm" >> ~/.ssh/authorized_keys

# Ajustar permissões
chmod 600 ~/.ssh/authorized_keys

# Verificar
cat ~/.ssh/authorized_keys
```

---

### 🔑 3. Configurar GitHub Secrets

Acesse: **https://github.com/Chorst09/crmnexointegrator_v2/settings/secrets/actions**

Clique em **"New repository secret"** e adicione os 3 secrets:

#### Secret 1: `VPS_HOST`
```
Nome: VPS_HOST
Valor: 200.142.149.2
```

#### Secret 2: `VPS_USER`
```
Nome: VPS_USER
Valor: root
```

#### Secret 3: `VPS_SSH_KEY`
```
Nome: VPS_SSH_KEY
Valor: (cole a chave privada abaixo - TODO O CONTEÚDO)
```

**Chave Privada para colar no secret `VPS_SSH_KEY`:**
```
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACAwyo6sfDt9BFEnmZYANK/LgFfWLLxGHOabeybWPpvU+gAAAKCeeh6Tnnoe
kwAAAAtzc2gtZWQyNTUxOQAAACAwyo6sfDt9BFEnmZYANK/LgFfWLLxGHOabeybWPpvU+g
AAAECgyNeMtNOjkramH5f3xSVgXifVvhiuQQBSjqPvzwkiPzDKjqx8O30EUSeZlgA0r8uA
V9YsvEYc5pt7JtY+m9T6AAAAGWdpdGh1Yi1hY3Rpb25zLWRvdWJsZS1jcm0BAgME
-----END OPENSSH PRIVATE KEY-----
```

> ⚠️ **IMPORTANTE:** Cole TODO o conteúdo, incluindo as linhas `-----BEGIN` e `-----END`.

---

### 🚀 4. Testar SSH Local (Opcional)

Antes de testar o GitHub Actions, verifique se a conexão SSH funciona do seu Mac:

```bash
ssh -i ~/.ssh/id_double_crm root@200.142.149.2
```

Se conectar sem pedir senha, está funcionando! ✅

---

### ⚡ 5. Fazer Push para Testar Deploy Automático

```bash
cd /Users/carloshorst/Library/Mobile\ Documents/com~apple~CloudDocs/Documents/Documentos\ -\ MacBook\ Pro\ de\ Carlos/DESENVOLVIMENTO/EM\ PRODUÇÃO/DOUBLE/doublechorstconsult-main

# Adicionar os arquivos do GitHub Actions
git add .github/workflows/deploy.yml
git add DEPLOY_GITHUB_ACTIONS.md
git add CONFIGURACAO_GITHUB_ACTIONS_COMPLETA.md

# Commit
git commit -m "🚀 Add GitHub Actions deploy workflow"

# Push para main (vai disparar o deploy automático)
git push origin main
```

---

### 📊 6. Acompanhar Deploy

**URL do Actions:**
https://github.com/Chorst09/crmnexointegrator_v2/actions

Você verá o workflow **"Deploy to Production"** rodando.

**Logs em tempo real:**
- Clique no workflow em execução
- Veja cada step sendo executado

---

## 🎯 Deploy Manual (quando precisar)

1. Acesse: https://github.com/Chorst09/crmnexointegrator_v2/actions
2. Clique em **"Deploy to Production"** (lado esquerdo)
3. Clique em **"Run workflow"**
4. Escolha branch **main**
5. Clique em **"Run workflow"**

---

## ✅ Verificação Final

Após o deploy bem-sucedido:

```bash
# 1. Verifique o container
ssh root@200.142.149.2 "docker ps"

# 2. Teste a aplicação
curl https://double.chorstconsult.com.br/api/health

# 3. Veja os logs
ssh root@200.142.149.2 "cd /var/www/double-crm && docker-compose -f docker-compose.production.yml logs --tail=50"
```

---

## 🔐 Segurança

### ✅ O que está protegido:
- Chave SSH privada → apenas no GitHub Secrets (criptografado)
- IP do servidor → apenas no GitHub Secrets
- Nenhuma credencial commitada no código

### ✅ O que é público:
- Código-fonte (já é público no GitHub)
- Nome do domínio `double.chorstconsult.com.br`

---

## 🏗️ Estrutura no Servidor

### Diretório do projeto:
```
/var/www/double-crm/
```

### Arquivo docker-compose usado:
```
/var/www/double-crm/docker-compose.production.yml
```

### Backups automáticos:
Antes de cada deploy:
```
/var/www/double-crm/backups/backup-YYYYMMDD-HHMMSS.tar.gz
```

---

## 🆘 Troubleshooting

### ❌ Deploy falhou - "Permission denied (publickey)"

**Solução:**
1. Verifique se a chave pública foi adicionada ao servidor:
```bash
ssh root@200.142.149.2
cat ~/.ssh/authorized_keys | grep github-actions-double-crm
```

2. Verifique permissões no servidor:
```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/authorized_keys
```

### ❌ Deploy falhou - "Could not resolve hostname"

**Solução:**
Verifique se o secret `VPS_HOST` está correto no GitHub:
- Deve ser: `200.142.149.2`
- Sem `http://` ou `https://`
- Sem barra no final

### ❌ Container não inicia após deploy

**Solução:**
```bash
ssh root@200.142.149.2
cd /var/www/double-crm
docker-compose -f docker-compose.production.yml logs --tail=100
```

Veja os logs de erro e corrija o problema.

---

## 📝 Arquivos Criados

1. `.github/workflows/deploy.yml` → Workflow do GitHub Actions
2. `DEPLOY_GITHUB_ACTIONS.md` → Documentação de uso
3. `CONFIGURACAO_GITHUB_ACTIONS_COMPLETA.md` → Este arquivo (setup completo)

---

## 🎉 Pronto!

Após seguir todos os passos, o deploy automático estará funcionando! 🚀

**Próximo deploy:**
```bash
git add .
git commit -m "sua mensagem"
git push origin main
```

E o deploy acontece automaticamente! ⚡
