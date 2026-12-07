#!/bin/bash
# Verificar banco Chorst09

SERVER="209.50.241.25"
CONTAINER="postgresql_17"
DB_NAME="Chorst09"
DB_USER="Chorst09"

echo "=================================="
echo "VERIFICANDO BANCO CHORST09"
echo "=================================="
echo ""

echo "1. Testando conexão..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT current_database(), current_user, version();'"

echo ""
echo "2. Listando schemas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c '\dn'"

echo ""
echo "3. Contando tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c '\dt' | wc -l"

echo ""
echo "4. Verificando se tem tabela User..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT COUNT(*) as total FROM \"User\";' 2>&1"

echo ""
echo "5. Verificando se tem tabela Opportunity..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT COUNT(*) as total FROM \"Opportunity\";' 2>&1"

echo ""
echo "6. Listando primeiras 30 tabelas..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c '\dt' | head -35"

echo ""
echo "7. Se banco estiver vazio, criar estrutura do Nexos..."
ssh root@$SERVER "docker exec $CONTAINER psql -U $DB_USER -d $DB_NAME -c 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '\''public'\'';'"

echo ""
echo "=================================="
echo "Análise concluída!"
echo "=================================="
