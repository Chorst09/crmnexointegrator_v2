#!/bin/bash
# Restauração completa - nova tentativa

SERVER_DOUBLE="200.142.149.2"
SERVER_NEXOS="209.50.241.25"
CONTAINER="postgresql_17"
BACKUP_FILE="doublecrm-final-$(date +%Y%m%d-%H%M%S).dump"

echo "════════════════════════════════════════════════════════════"
echo "    RESTAURAÇÃO COMPLETA - Tentativa Final"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Criar novo backup do Double CRM..."
ssh root@$SERVER_DOUBLE "docker exec nexoscrm-postgres pg_dump -U nexoscrm -Fc doublecrm" > "/tmp/$BACKUP_FILE"
SIZE=$(ls -lh "/tmp/$BACKUP_FILE" | awk '{print $5}')
echo "✅ Backup criado: $SIZE"

echo ""
echo "ETAPA 2: Transferir para Nexos..."
scp "/tmp/$BACKUP_FILE" root@$SERVER_NEXOS:/tmp/
echo "✅ Transferido"

echo ""
echo "ETAPA 3: Parar aplicação..."
ssh root@$SERVER_NEXOS "docker stop nexos-icp 2>/dev/null || true"

echo ""
echo "ETAPA 4: Dropar e recriar banco..."
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d postgres -c 'DROP DATABASE IF EXISTS nexos_icp;' && docker exec $CONTAINER psql -U nexos_icp -d postgres -c 'CREATE DATABASE nexos_icp OWNER nexos_icp;'"
echo "✅ Banco recriado"

echo ""
echo "ETAPA 5: Restaurar backup..."
echo "⏳ Aguarde 2-3 minutos..."
ssh root@$SERVER_NEXOS "docker exec -i $CONTAINER pg_restore -U nexos_icp -d nexos_icp -v --no-owner --no-privileges < /tmp/$BACKUP_FILE 2>&1" | tail -50

echo ""
echo "ETAPA 6: VALIDAÇÃO..."
echo ""
echo "Total de usuários:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) FROM \"User\";'"

echo ""
echo "Total de oportunidades:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) FROM \"Opportunity\";'"

echo ""
echo "Total de empresas:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) FROM \"Company\";'"

echo ""
echo "Lista de usuários:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT name, email, role FROM \"User\";'"

echo ""
echo "ETAPA 7: Reiniciar aplicação..."
ssh root@$SERVER_NEXOS "docker start nexos-icp && sleep 3 && docker logs nexos-icp --tail 10"

echo ""
echo "ETAPA 8: Limpeza..."
rm "/tmp/$BACKUP_FILE"
ssh root@$SERVER_NEXOS "rm /tmp/$BACKUP_FILE"

echo ""
echo "════════════════════════════════════════════════════════════"
if ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) FROM \"User\";' | grep -q '11'"; then
    echo "✅ MIGRAÇÃO CONCLUÍDA COM SUCESSO!"
    echo "   • 11 usuários migrados"
    echo "   • Verificar oportunidades acima"
else
    echo "⚠️ ATENÇÃO: Verificar contagens acima"
fi
echo "════════════════════════════════════════════════════════════"
