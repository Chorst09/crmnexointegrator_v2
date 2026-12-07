#!/bin/bash
# Backup Nexos com usuário correto

SERVER="209.50.241.25"
CONTAINER="postgresql_17"

echo "=================================="
echo "BACKUP NEXOS - Usuário Correto"
echo "=================================="
echo ""

echo "1. Verificando variáveis de ambiente do container..."
ssh root@$SERVER "docker exec $CONTAINER env | grep -E 'POSTGRES|PG'"

echo ""
echo "2. Listando usuários do PostgreSQL..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c '\du'"

echo ""
echo "3. Testando conexão com nexoscrm..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c 'SELECT current_database(), current_user, version();'"

echo ""
echo "4. Contando tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c '\dt' | wc -l"

echo ""
echo "5. Contando usuários..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c 'SELECT COUNT(*) as total FROM \"User\";'"

echo ""
echo "6. Contando oportunidades..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c 'SELECT COUNT(*) as total FROM \"Opportunity\";'"

echo ""
echo "7. Primeiros 3 usuários..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c 'SELECT id, name, email, role FROM \"User\" LIMIT 3;'"

echo ""
echo "8. CRIANDO BACKUP DE SEGURANÇA..."
ssh root@$SERVER "docker exec $CONTAINER pg_dump -U nexoscrm -Fc nexoscrm > /BACKUP/safety/nexoscrm-backup-\$(date +%Y%m%d-%H%M%S).dump 2>&1 && ls -lh /BACKUP/safety/*.dump 2>/dev/null | tail -1"

echo ""
echo "9. Listando primeiras 30 tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U nexoscrm -d nexoscrm -c '\dt' | head -35"

echo ""
echo "=================================="
echo "✅ Análise concluída!"
echo "=================================="
