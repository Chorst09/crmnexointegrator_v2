#!/bin/bash
# Verificar configuração SSL do Nexos

SERVER="209.50.241.25"

echo "=================================="
echo "VERIFICANDO SSL NEXOS"
echo "=================================="
echo ""

echo "1. Verificando Apache/Nginx configs..."
ssh root@$SERVER "ls -la /etc/apache2/sites-enabled/ 2>/dev/null || ls -la /etc/nginx/sites-enabled/ 2>/dev/null"

echo ""
echo "2. Procurando VirtualHost do nexos.chorstconsult.com.br..."
ssh root@$SERVER "grep -r 'nexos.chorstconsult.com.br' /etc/apache2/ /etc/nginx/ /etc/icontainer/ 2>/dev/null | head -20"

echo ""
echo "3. Verificando certificados SSL..."
ssh root@$SERVER "ls -la /etc/letsencrypt/live/ 2>/dev/null"

echo ""
echo "4. Verificando portas abertas..."
ssh root@$SERVER "netstat -tulpn | grep -E ':80|:443' || ss -tulpn | grep -E ':80|:443'"

echo ""
echo "5. Verificando proxy reverso..."
ssh root@$SERVER "cat /etc/nginx/sites-enabled/nexos* 2>/dev/null || cat /etc/apache2/sites-enabled/nexos* 2>/dev/null"

echo ""
echo "6. Testando endpoint HTTP..."
curl -I http://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "7. Testando endpoint HTTPS (ignorando SSL)..."
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "8. Verificando DNS..."
nslookup nexos.chorstconsult.com.br | grep -A2 "Name:"

echo ""
echo "=================================="
echo "Análise SSL..."
echo "=================================="
