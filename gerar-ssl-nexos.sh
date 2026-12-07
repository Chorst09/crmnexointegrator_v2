#!/bin/bash
# Gerar certificado SSL para nexos.chorstconsult.com.br

SERVER="209.50.241.25"

echo "=================================="
echo "GERANDO SSL NEXOS"
echo "=================================="
echo ""

echo "1. Verificando configuração atual..."
ssh root@$SERVER "cat /etc/icontainer/apps/nginx/nginx/conf.d/nexos.chorstconsult.com.br.conf 2>/dev/null || echo 'Config não encontrado'"

echo ""
echo "2. Gerando certificado via certbot..."
ssh root@$SERVER "certbot certonly --nginx -d nexos.chorstconsult.com.br -d www.nexos.chorstconsult.com.br --non-interactive --agree-tos --email chorstconsult@gmail.com 2>&1"

echo ""
echo "3. Verificando certificado gerado..."
ssh root@$SERVER "ls -la /etc/letsencrypt/live/nexos.chorstconsult.com.br/ 2>/dev/null"

echo ""
echo "4. Recarregando Nginx..."
ssh root@$SERVER "nginx -t && systemctl reload nginx"

echo ""
echo "5. Testando HTTPS..."
sleep 3
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "=================================="
echo "✅ SSL Configurado!"
echo "=================================="
echo ""
echo "Teste agora: https://nexos.chorstconsult.com.br"
