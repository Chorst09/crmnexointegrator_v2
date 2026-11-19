# 🔴 Problema: double.chorstconsult.com.br Inacessível

**Data:** 2026-11-19  
**Servidor:** 200.142.149.2  
**Domínio:** double.chorstconsult.com.br

---

## 🔍 **DIAGNÓSTICO**

### ✅ O que está funcionando:

1. **DNS:** Resolvendo corretamente para 200.142.149.2
2. **Porta 80 (HTTP):** Respondendo e redirecionando para HTTPS
3. **Container Docker site-double-apache:** Running e healthy
4. **Container Docker site-double-app:** Running e healthy  
5. **PM2 processo "Site Double TI + Telecom":** Online na porta 3000

### 🔴 O que NÃO está funcionando:

1. **Porta 443 (HTTPS):** **TIMEOUT** - não responde
2. **Acesso ao site:** Impossível porque redireciona HTTP → HTTPS e HTTPS não funciona

---

## 📊 **Status dos Serviços**

```
HTTP (porta 80):  ✅ Funcionando
HTTPS (porta 443): 🔴 TIMEOUT
DNS:              ✅ Funcionando (200.142.149.2)
Containers:       ✅ Running
PM2:              ✅ Online
```

---

## 🐛 **CAUSA DO PROBLEMA**

A porta 443 está **bloqueada** ou o **certificado SSL** não está configurado corretamente no container Apache.

### Possíveis causas:

1. **Firewall bloqueando porta 443**
   - iptables ou firewalld bloqueando entrada
   
2. **Certificado SSL não configurado/expirado**
   - Apache no container sem SSL válido
   
3. **Apache não escutando na 443**
   - Configuração SSL module desabilitado

---

## 🔧 **SOLUÇÕES**

### Solução 1: Verificar e Abrir Firewall (MAIS PROVÁVEL)

```bash
# Conectar no servidor
ssh root@200.142.149.2

# Verificar firewall
ufw status
iptables -L -n | grep 443

# Abrir porta 443
ufw allow 443/tcp
# OU
iptables -A INPUT -p tcp --dport 443 -j ACCEPT
iptables-save
```

### Solução 2: Verificar Certificado SSL no Container

```bash
# Entrar no container Apache
docker exec -it site-double-apache bash

# Verificar se SSL está habilitado
apache2ctl -M | grep ssl

# Verificar certificados
ls -la /etc/ssl/certs/ | grep double
ls -la /etc/letsencrypt/live/ | grep double

# Verificar configuração SSL
cat /etc/apache2/sites-enabled/*ssl*.conf
```

### Solução 3: Verificar Porta 443 no Container

```bash
# Ver se o container está realmente escutando na 443
docker exec site-double-apache netstat -tlnp | grep 443

# Ver logs do Apache
docker logs site-double-apache --tail 50
```

### Solução 4: Reinstalar Certificado SSL (Let's Encrypt)

```bash
# Se usar certbot
certbot renew --force-renewal -d double.chorstconsult.com.br

# Ou gerar novo
certbot certonly --webroot -w /var/www/html \
  -d double.chorstconsult.com.br \
  --email seu@email.com
```

---

## ⚡ **SOLUÇÃO RÁPIDA (RECOMENDADA)**

Execute estes comandos no servidor:

```bash
# 1. Verificar firewall
sudo ufw status verbose

# 2. Se estiver bloqueando, abrir porta 443
sudo ufw allow 443/tcp
sudo ufw reload

# 3. Verificar Apache dentro do container
docker exec site-double-apache apache2ctl -t

# 4. Reiniciar container
docker restart site-double-apache

# 5. Verificar logs
docker logs site-double-apache --tail 30

# 6. Testar
curl -I https://double.chorstconsult.com.br
```

---

## 📋 **CHECKLIST DE VERIFICAÇÃO**

- [ ] Firewall permite porta 443?
- [ ] Container Apache está rodando?
- [ ] Apache dentro do container escuta porta 443?
- [ ] Certificado SSL existe e é válido?
- [ ] Módulo SSL está ativado no Apache?
- [ ] VirtualHost SSL configurado corretamente?
- [ ] Porta 443 do container está mapeada para host?

---

## 🎯 **PRÓXIMOS PASSOS**

1. **Conectar no servidor** e executar checklist
2. **Verificar firewall** (mais provável)
3. **Verificar certificado SSL**
4. **Reiniciar container** se necessário
5. **Testar acesso** após correção

---

## 📊 **Informações Técnicas**

### Configuração Atual:
```
Servidor: 200.142.149.2
Container Apache: site-double-apache
Container App: site-double-app
PM2 Process: Site Double TI + Telecom
Porta Interna: 3000
Portas Externas: 80 (OK), 443 (TIMEOUT)
```

### Containers Docker:
```
NAMES                PORTS                                         STATUS
nexoscrm-postgres    0.0.0.0:5433->5432/tcp                       Up (healthy)
site-double-apache   0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp    Up (healthy)
site-double-app      3000/tcp                                     Up (healthy)
```

---

**Status:** 🔴 AGUARDANDO CORREÇÃO  
**Prioridade:** ALTA  
**Impacto:** Site completamente inacessível
