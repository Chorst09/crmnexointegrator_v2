#!/bin/bash
# Teste rápido após reboot do Nexos

SERVER="209.50.241.25"

echo "=================================="
echo "TESTE PÓS-REBOOT - NEXOS"
echo "=================================="
echo ""

echo "1. Testando ping..."
ping -c 2 $SERVER

echo ""
echo "2. Testando SSH..."
ssh root@$SERVER 'echo "✅ SSH FUNCIONANDO!" && uptime'

echo ""
echo "3. Verificando Docker..."
ssh root@$SERVER 'docker ps | grep nexoscrm'

echo ""
echo "4. Testando banco de dados..."
ssh root@$SERVER 'docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "SELECT COUNT(*) as usuarios FROM \"User\";"'

echo ""
echo "=================================="
echo "✅ Se tudo apareceu acima, está OK!"
echo "=================================="
