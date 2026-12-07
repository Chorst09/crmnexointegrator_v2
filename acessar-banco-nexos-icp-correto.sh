#!/bin/bash
# Acessar banco nexos_icp corretamente

SERVER="209.50.241.25"
CONTAINER="postgresql_17"
DB_NAME="nexos_icp"
DB_USER="nexos_icp"
DB_PASS="NexosCRM2024Secure123"

echo "=================================="
echo "ACESSANDO BANCO NEXOS_ICP"
echo "=================================="
echo ""

echo "1. Testando conexão..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT current_database(), current_user, version();'"

echo ""
echo "2. Contando tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c '\dt' | wc -l"

echo ""
echo "3. Contando usuários..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT COUNT(*) as total_usuarios FROM \"User\";'"

echo ""
echo "4. Contando oportunidades..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT COUNT(*) as total_oportunidades FROM \"Opportunity\";'"

echo ""
echo "5. Primeiros 3 usuários..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT id, name, email, role FROM \"User\" LIMIT 3;'"

echo ""
echo "6. CRIANDO BACKUP DE SEGURANÇA DO NEXOS..."
ssh root@$SERVER "docker exec $CONTAINER pg_dump -U $DB_USER -Fc $DB_NAME > /BACKUP/safety/nexos_icp-pre-migration-\$(date +%Y%m%d-%H%M%S).dump 2>&1 && ls -lh /BACKUP/safety/*.dump | tail -1"

echo ""
echo "7. Listando primeiras 40 tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c '\dt' | head -45"

echo ""
echo "=================================="
echo "✅ Coleta e Backup concluídos!"
echo "=================================="
