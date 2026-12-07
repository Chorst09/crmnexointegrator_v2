#!/bin/bash
# Gerar SSL usando standalone (sem plugin nginx)

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    GERANDO SSL NEXOS - Modo Standalone"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Parar Nginx temporariamente..."
ssh root@$SERVER "systemctl stop nginx"
echo "✅ Nginx parado"

echo ""
echo "ETAPA 2: Gerar certificado SSL (standalone)..."
ssh root@$SERVER "certbot certonly --standalone -d nexos.chorstconsult.com.br -d www.nexos.chorstconsult.com.br --non-interactive --agree-tos --email chorstconsult@gmail.com 2>&1"

echo ""
echo "ETAPA 3: Verificar certificado gerado..."
ssh root@$SERVER "ls -la /etc/letsencrypt/live/nexos.chorstconsult.com.br/ 2>&1"

echo ""
echo "ETAPA 4: Criar configuração Nginx com SSL..."
ssh root@$SERVER 'cat > /etc/nginx/sites-available/nexos.chorstconsult.com.br << "EOF"
server {
    listen 80;
    listen [::]:80;
    server_name nexos.chorstconsult.com.br www.nexos.chorstconsult.com.br;
    
    # Redirect HTTP to HTTPS
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name nexos.chorstconsult.com.br www.nexos.chorstconsult.com.br;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/nexos.chorstconsult.com.br/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nexos.chorstconsult.com.br/privkey.pem;

    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Proxy to nexos-icp container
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
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # Health check
    location /health {
        proxy_pass http://127.0.0.1:3015/health;
        access_log off;
    }
}
EOF'
echo "✅ Configuração criada"

echo ""
echo "ETAPA 5: Habilitar site..."
ssh root@$SERVER "ln -sf /etc/nginx/sites-available/nexos.chorstconsult.com.br /etc/nginx/sites-enabled/"
echo "✅ Site habilitado"

echo ""
echo "ETAPA 6: Testar configuração Nginx..."
ssh root@$SERVER "nginx -t"

echo ""
echo "ETAPA 7: Iniciar Nginx..."
ssh root@$SERVER "systemctl start nginx && systemctl status nginx | head -10"

echo ""
echo "ETAPA 8: Aguardar 5 segundos..."
sleep 5

echo ""
echo "ETAPA 9: Testar HTTPS..."
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -20

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ SSL CONFIGURADO!"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "🌐 Acesse agora: https://nexos.chorstconsult.com.br"
echo ""
