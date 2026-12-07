#!/bin/bash
# Encontrar PostgreSQL do ICP

SERVER="209.50.241.25"

echo "=================================="
echo "PROCURANDO POSTGRESQL DO ICP"
echo "=================================="
echo ""

echo "1. Procurando serviços PostgreSQL rodando..."
ssh root@$SERVER "ps aux | grep postgres | grep -v grep"

echo ""
echo "2. Verificando portas PostgreSQL..."
ssh root@$SERVER "netstat -tulpn | grep postgres || ss -tulpn | grep postgres"

echo ""
echo "3. Verificando configuração iContainer PostgreSQL..."
ssh root@$SERVER "cat /etc/icontainer/apps/postgresql/postgresql_17/data/postgresql.conf 2>/dev/null | grep -E 'port|listen_addresses' | grep -v '#'"

echo ""
echo "4. Testando conexão localhost:5432..."
ssh root@$SERVER "PGPASSWORD='Chorst!@l0918' psql -h localhost -p 5432 -U Chorst09 -d Chorst09 -c 'SELECT version();' 2>&1"

echo ""
echo "5. Testando conexão 127.0.0.1:5432..."
ssh root@$SERVER "PGPASSWORD='Chorst!@l0918' psql -h 127.0.0.1 -p 5432 -U Chorst09 -d Chorst09 -c 'SELECT version();' 2>&1"

echo ""
echo "6. Verificando pg_hba.conf do iContainer..."
ssh root@$SERVER "cat /etc/icontainer/apps/postgresql/postgresql_17/data/pg_hba.conf 2>/dev/null | grep -v '^#' | grep -v '^$'"

echo ""
echo "7. Listando todos processos postgres com portas..."
ssh root@$SERVER "lsof -i -P -n | grep postgres || echo 'lsof não disponível'"

echo ""
echo "8. Verificando variáveis de ambiente do nexos-icp..."
ssh root@$SERVER "docker exec nexos-icp env | grep -i database"

echo ""
echo "=================================="
echo "Análise de conectividade..."
echo "=================================="
