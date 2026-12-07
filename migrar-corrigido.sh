#!/bin/bash
# Migração corrigida usando Docker

SERVER_NEXOS="209.50.241.25"
CONTAINER="postgresql_17"
BACKUP_FILE="doublecrm-para-nexos-20261124-104731.dump"

echo "════════════════════════════════════════════════════════════"
echo "    MIGRAÇÃO CORRIGIDA - Via Docker"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Parar aplicação nexos-icp..."
ssh root@$SERVER_NEXOS "docker stop nexos-icp"
echo "✅ Aplicação parada"

echo ""
echo "ETAPA 2: Fechar conexões via Docker..."
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d postgres -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'nexos_icp' AND pid <> pg_backend_pid();\""

echo ""
echo "ETAPA 3: Dropar banco via Docker..."
ssh root@$SERVER_NEXOS "docker exec $CONTAINER dropdb -U nexos_icp --if-exists nexos_icp"
echo "✅ Banco dropado"

echo ""
echo "ETAPA 4: Criar novo banco via Docker..."
ssh root@$SERVER_NEXOS "docker exec $CONTAINER createdb -U nexos_icp nexos_icp"
echo "✅ Banco criado"

echo ""
echo "ETAPA 5: Restaurar backup (modo completo)..."
echo "⏳ Aguarde 2-3 minutos..."
ssh root@$SERVER_NEXOS "cat /tmp/$BACKUP_FILE | docker exec -i $CONTAINER pg_restore -U nexos_icp -d nexos_icp -v --no-owner --no-privileges 2>&1 | tail -50"

echo ""
echo "ETAPA 6: VALIDAÇÃO COMPLETA..."
echo ""
echo "Usuários:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) as total FROM \"User\";'"

echo ""
echo "Oportunidades:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) as total FROM \"Opportunity\";'"

echo ""
echo "Empresas:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT COUNT(*) as total FROM \"Company\";'"

echo ""
echo "Todos os usuários:"
ssh root@$SERVER_NEXOS "docker exec $CONTAINER psql -U nexos_icp -d nexos_icp -c 'SELECT name, email, role FROM \"User\";'"

echo ""
echo "ETAPA 7: Reiniciar aplicação..."
ssh root@$SERVER_NEXOS "docker start nexos-icp && sleep 5 && docker logs nexos-icp --tail 20"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ MIGRAÇÃO CORRIGIDA CONCLUÍDA!"
echo "════════════════════════════════════════════════════════════"
