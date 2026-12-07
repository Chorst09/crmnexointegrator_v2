#!/bin/bash
# Verificar banco de dados Nexos (versão corrigida)

SERVER="209.50.241.25"

echo "=================================="
echo "VERIFICANDO BANCO NEXOS"
echo "=================================="
echo ""

echo "1. Identificando usuário PostgreSQL..."
ssh root@$SERVER 'ps aux | grep postgres | grep -v grep | head -1'

echo ""
echo "2. Verificando usuário ID 70..."
ssh root@$SERVER 'id 70 || getent passwd 70'

echo ""
echo "3. Testando conexão com psql..."
ssh root@$SERVER 'su - $(ps aux | grep "postgres: checkpointer" | grep -v grep | awk "{print \$1}") -c "psql -l" 2>&1 || psql -U nexoscrm -h localhost -l 2>&1'

echo ""
echo "4. Tentando com variáveis de ambiente..."
ssh root@$SERVER 'PGUSER=nexoscrm PGHOST=localhost psql -l 2>&1'

echo ""
echo "5. Verificando configuração PostgreSQL..."
ssh root@$SERVER 'cat /etc/postgresql/*/main/pg_hba.conf 2>/dev/null | grep -v "^#" | grep -v "^$" || echo "Config não encontrado em path padrão"'

echo ""
echo "6. Procurando pg_hba.conf..."
ssh root@$SERVER 'find /etc /var -name pg_hba.conf 2>/dev/null'

echo ""
echo "=================================="
echo "Análise de acesso ao banco..."
echo "=================================="
