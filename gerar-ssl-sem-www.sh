#!/bin/bash
# Gerar SSL apenas para nexos.chorstconsult.com.br (sem www)

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    GERANDO SSL NEXOS - Sem WWW"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Parar Nginx..."
ssh root@$SERVER "systemctl stop nginx 2>/dev/null || true"
echo "✅ Nginx parado"

echo ""
echo "ETAPA 2: Gerar certificado (SOMENTE nexos.chorstconsult.com.br)..."
ssh root@$SERVER "certbot certonly --standalone -d nexos.chorstconsult.com.br --non-interactive --agree-tos --email chorstconsult@gmail.com 2>&1"

echo ""
echo "ETAPA 3: Verificar certificado..."
ssh root@$SERVER "ls -la /etc/letsencrypt/live/nexos.chorstconsult.com.br/ 2>&1"

echo ""
echo "ETAPA 4: Atualizar configuração Nginx (sem www)..."
ssh root@$SERVER 'cat > /etc/nginx/sites-available/nexos.chorstconsult.com.br << "EOF"
server {
    listen 80;
    listen [::]:80;
    server_name nexos.chorstconsult.com.br;
    
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name nexos.chorstconsult.com.br;

    ssl_certificate /etc/letsencrypt/live/nexos.chorstconsult.com.br/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nexos.chorstconsult.com.br/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;

    add_header Strict-Transport-Security "max-age=31536000" always;

    location / {
        proxy_pass http://127.0.0.1:3015;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF'
echo "✅ Configuração atualizada"

echo ""
echo "ETAPA 5: Testar configuração..."
ssh root@$SERVER "nginx -t"

echo ""
echo "ETAPA 6: Iniciar Nginx..."
ssh root@$SERVER "systemctl start nginx && systemctl status nginx --no-pager | head -10"

echo ""
echo "ETAPA 7: Aguardar 3 segundos..."
sleep 3

echo ""
echo "ETAPA 8: Testar HTTPS..."
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ SSL CONFIGURADO COM SUCESSO!"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "🌐 Acesse: https://nexos.chorstconsult.com.br"
echo ""
