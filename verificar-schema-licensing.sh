#!/bin/bash
# Verificar schema de licensing

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    VERIFICANDO SCHEMA DE LICENSING"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "1. Verificar estrutura da tabela TenantCompany..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c '\d \"TenantCompany\"'"

echo ""
echo "2. Verificar dados em TenantCompany..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c 'SELECT * FROM \"TenantCompany\" LIMIT 5;'"

echo ""
echo "3. Verificar estrutura da tabela CompanyLicense..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c '\d \"CompanyLicense\"'"

echo ""
echo "4. Verificar dados em CompanyLicense..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c 'SELECT * FROM \"CompanyLicense\" LIMIT 5;'"

echo ""
echo "5. Verificar logs de erro do container (filtrar por 'licensing')..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | grep -i 'licensing\|error\|exception' | tail -30"

echo ""
echo "6. Fazer requisição de teste e ver erro exato..."
ssh root@$SERVER "docker exec nexos-icp node -e \"
const http = require('http');
http.get('http://localhost:3000/api/licensing/companies', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('Response:', res.statusCode, data));
}).on('error', err => console.error('Error:', err));
\" 2>&1"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "Aguardando análise..."
echo "════════════════════════════════════════════════════════════"
