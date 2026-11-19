# ✅ PROBLEMA RESOLVIDO: double.chorstconsult.com.br

**Data:** 2026-11-19  
**Servidor:** 200.142.149.2  
**Status:** ✅ **FUNCIONANDO**

---

## 🎯 **PROBLEMA**

Site `double.chorstconsult.com.br` estava **inacessível**:
- HTTP (porta 80) redirecionava para HTTPS
- HTTPS (porta 443) dava **TIMEOUT**
- Resultado: site completamente inacessível

---

## 🔍 **CAUSA RAIZ**

A configuração SSL do Apache dentro do container Docker **não estava ativada**:

1. Módulo SSL carregado ✅
2. Apache escutando porta 443 ✅  
3. Certificado Let's Encrypt válido ✅
4. **MAS:** Configuração SSL comentada ❌

### Arquivo: `/usr/local/apache2/conf/httpd.conf`
```apache
#Include conf/extra/httpd-ssl.conf  ← COMENTADO!
```

Resultado: Apache escutava na 443 mas sem VirtualHost SSL configurado.

---

## 🔧 **CORREÇÕES APLICADAS**

### 1. Descomentou configuração SSL
```bash
sed -i 's/#Include conf\/extra\/httpd-ssl.conf/Include conf\/extra\/httpd-ssl.conf/' /usr/local/apache2/conf/httpd.conf
```

### 2. Ajustou caminhos dos certificados
```bash
# Arquivo: /usr/local/apache2/conf/extra/httpd-ssl.conf

# ANTES:
SSLCertificateFile /usr/local/apache2/conf/server.crt
SSLCertificateKeyFile /usr/local/apache2/conf/server.key

# DEPOIS:
SSLCertificateFile /etc/letsencrypt/live/double.chorstconsult.com.br/fullchain.pem
SSLCertificateKeyFile /etc/letsencrypt/live/double.chorstconsult.com.br/privkey.pem
```

### 3. Ajustou ServerName
```bash
# ANTES:
ServerName www.example.com:443

# DEPOIS:
ServerName double.chorstconsult.com.br:443
```

### 4. Removeu conflito de Listen 443
```bash
# Comentou Listen 443 duplicado no httpd-ssl.conf
# (já estava declarado no httpd.conf principal)
sed -i 's/^Listen 443/#Listen 443/' /usr/local/apache2/conf/extra/httpd-ssl.conf
```

### 5. Reiniciou container
```bash
docker restart site-double-apache
```

---

## ✅ **RESULTADO**

### Testes realizados:

#### HTTP:
```bash
$ curl -I http://double.chorstconsult.com.br
HTTP/1.1 308 Permanent Redirect
Location: https://double.chorstconsult.com.br/
```
✅ Redireciona corretamente para HTTPS

#### HTTPS:
```bash
$ curl -I https://double.chorstconsult.com.br
HTTP/1.1 200 OK
Server: Apache
```
✅ Responde corretamente

### Certificado SSL:
```
Emissor: Let's Encrypt (YR2)
Domínio: double.chorstconsult.com.br
Válido de: 26/10/2026
Válido até: 24/01/2027
Status: ✅ VÁLIDO
```

---

## 📊 **COMANDOS EXECUTADOS**

```bash
# 1. Habilitar configuração SSL
docker exec site-double-apache sed -i 's/#Include conf\/extra\/httpd-ssl.conf/Include conf\/extra\/httpd-ssl.conf/' /usr/local/apache2/conf/httpd.conf

# 2. Ajustar caminhos dos certificados
docker exec site-double-apache sed -i 's|/usr/local/apache2/conf/server.crt|/etc/letsencrypt/live/double.chorstconsult.com.br/fullchain.pem|' /usr/local/apache2/conf/extra/httpd-ssl.conf

docker exec site-double-apache sed -i 's|/usr/local/apache2/conf/server.key|/etc/letsencrypt/live/double.chorstconsult.com.br/privkey.pem|' /usr/local/apache2/conf/extra/httpd-ssl.conf

# 3. Ajustar ServerName
docker exec site-double-apache sed -i 's/ServerName www.example.com:443/ServerName double.chorstconsult.com.br:443/' /usr/local/apache2/conf/extra/httpd-ssl.conf

# 4. Remover conflito Listen 443
docker exec site-double-apache sed -i 's/^Listen 443/#Listen 443/' /usr/local/apache2/conf/extra/httpd-ssl.conf

# 5. Testar configuração
docker exec site-double-apache httpd -t
# Resultado: Syntax OK

# 6. Reiniciar container
docker restart site-double-apache

# 7. Verificar
curl -I https://double.chorstconsult.com.br
# Resultado: HTTP/1.1 200 OK
```

---

## 🎯 **ARQUIVOS MODIFICADOS**

1. `/usr/local/apache2/conf/httpd.conf`
   - Descomentado: `Include conf/extra/httpd-ssl.conf`

2. `/usr/local/apache2/conf/extra/httpd-ssl.conf`
   - Certificado: `/etc/letsencrypt/live/double.chorstconsult.com.br/fullchain.pem`
   - Chave privada: `/etc/letsencrypt/live/double.chorstconsult.com.br/privkey.pem`
   - ServerName: `double.chorstconsult.com.br:443`
   - Listen 443: Comentado (evitar duplicação)

---

## 📝 **LIÇÕES APRENDIDAS**

1. **Apache com SSL mas sem VirtualHost configurado** = Porta aberta mas sem resposta
2. **Configuração comentada** é uma armadilha comum em containers
3. **Certificado Let's Encrypt** precisa caminhos corretos no httpd-ssl.conf
4. **Listen 443 duplicado** causa erro de sintaxe

---

## 🔮 **MANUTENÇÃO FUTURA**

### Renovação de Certificado

O certificado expira em **24/01/2027**. Para renovar:

```bash
# No servidor host (não no container)
certbot renew

# Reiniciar container para carregar novo certificado
docker restart site-double-apache
```

### Verificar Validade do Certificado

```bash
echo | openssl s_client -servername double.chorstconsult.com.br -connect double.chorstconsult.com.br:443 2>/dev/null | openssl x509 -noout -dates
```

### Backup da Configuração

```bash
# Backup do httpd.conf
docker exec site-double-apache cat /usr/local/apache2/conf/httpd.conf > backup-httpd.conf

# Backup do httpd-ssl.conf
docker exec site-double-apache cat /usr/local/apache2/conf/extra/httpd-ssl.conf > backup-httpd-ssl.conf
```

---

## ✅ **STATUS FINAL**

| Item | Status |
|------|--------|
| **DNS** | ✅ Resolvendo (200.142.149.2) |
| **Porta 80 (HTTP)** | ✅ Funcionando (redireciona HTTPS) |
| **Porta 443 (HTTPS)** | ✅ Funcionando |
| **Certificado SSL** | ✅ Válido até 24/01/2027 |
| **Site acessível** | ✅ **SIM** |

---

**Site:** https://double.chorstconsult.com.br  
**Status:** 🟢 **ONLINE**  
**Data da correção:** 2026-11-19 14:57 UTC
