#!/bin/bash
# Script para coletar informações do servidor Nexos
# Execute no seu terminal: bash script-coleta-info-nexos.sh

SERVER="209.50.241.25"

echo "=================================="
echo "Coletando informações do Nexos..."
echo "=================================="
echo ""

echo "1. Testando conexão..."
ssh root@$SERVER 'echo "✅ SSH conectado"'

echo ""
echo "2. Uptime do servidor..."
ssh root@$SERVER 'uptime'

echo ""
echo "3. Status do Docker..."
ssh root@$SERVER 'docker ps | grep nexoscrm'

echo ""
echo "4. Contando tabelas no banco..."
ssh root@$SERVER 'docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "\dt" | wc -l'

echo ""
echo "5. Contando usuários..."
ssh root@$SERVER 'docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "SELECT COUNT(*) FROM \"User\";"'

echo ""
echo "6. Contando oportunidades..."
ssh root@$SERVER 'docker exec nexoscrm-postgres psql -U nexoscrm -d nexoscrm -c "SELECT COUNT(*) FROM \"Opportunity\";"'

echo ""
echo "7. Verificando backups existentes..."
ssh root@$SERVER 'ls -lth /BACKUP/*.dump 2>/dev/null | head -3'

echo ""
echo "8. Espaço em disco..."
ssh root@$SERVER 'df -h /BACKUP'

echo ""
echo "=================================="
echo "✅ Coleta concluída!"
echo "=================================="
echo ""
echo "Por favor, copie TODA a saída acima e cole de volta no chat."
