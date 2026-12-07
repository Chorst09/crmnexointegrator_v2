#!/bin/bash
# Verificar erros nas APIs

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    VERIFICANDO ERROS DA API"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "1. Logs do container (últimas 100 linhas)..."
ssh root@$SERVER "docker logs nexos-icp --tail 100 2>&1"

echo ""
echo "2. Testar endpoint de usuários com curl..."
ssh root@$SERVER "curl -s http://localhost:3015/api/users 2>&1"

echo ""
echo "3. Testar endpoint de licensing..."
ssh root@$SERVER "curl -s http://localhost:3015/api/licensing/companies 2>&1"

echo ""
echo "4. Verificar se todas as tabelas existem no banco..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c '\dt' | grep -E 'User|License|Company' | head -20"

echo ""
echo "5. Verificar se tem dados nas tabelas principais..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) as users FROM \"User\"; SELECT COUNT(*) as companies FROM \"Company\"; SELECT COUNT(*) as licenses FROM \"CompanyLicense\";'"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "Aguardando análise dos logs..."
echo "════════════════════════════════════════════════════════════"
