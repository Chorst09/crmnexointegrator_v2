#!/bin/bash
# Backup e comparação Nexos

SERVER="209.50.241.25"
CONTAINER="postgresql_17"

echo "=================================="
echo "BACKUP E ANÁLISE NEXOS"
echo "=================================="
echo ""

echo "1. Listando bancos no container..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -l"

echo ""
echo "2. Verificando banco nexoscrm..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c 'SELECT current_database(), current_user;'"

echo ""
echo "3. Contando tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c '\dt' | wc -l"

echo ""
echo "4. Contando usuários..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c 'SELECT COUNT(*) as total_usuarios FROM \"User\";'"

echo ""
echo "5. Contando oportunidades..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c 'SELECT COUNT(*) as total_oportunidades FROM \"Opportunity\";'"

echo ""
echo "6. Amostra de usuários (primeiros 3)..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c 'SELECT name, email, role FROM \"User\" LIMIT 3;'"

echo ""
echo "7. CRIANDO BACKUP DE SEGURANÇA..."
ssh root@$SERVER "docker exec $CONTAINER pg_dump -U postgres -Fc nexoscrm > /BACKUP/safety/nexoscrm-pre-migration-\$(date +%Y%m%d-%H%M%S).dump && ls -lh /BACKUP/safety/*.dump | tail -1"

echo ""
echo "8. Listando tabelas do Nexos..."
ssh root@$SERVER "docker exec $CONTAINER psql -U postgres -d nexoscrm -c '\dt' | grep 'public |' > /tmp/nexos-tables.txt && cat /tmp/nexos-tables.txt | wc -l && echo 'Primeiras 20 tabelas:' && head -20 /tmp/nexos-tables.txt"

echo ""
echo "=================================="
echo "✅ Coleta concluída!"
echo "=================================="
