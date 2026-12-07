#!/bin/bash
# Investigar qual banco o Nexos ICP está usando

SERVER="209.50.241.25"

echo "=================================="
echo "INVESTIGANDO BANCO NEXOS ICP"
echo "=================================="
echo ""

echo "1. Verificando variáveis de ambiente do nexos-icp..."
ssh root@$SERVER "docker exec nexos-icp env | grep -E 'DATABASE|DB|POSTGRES|PG' | sort"

echo ""
echo "2. Verificando arquivos .env do nexos-icp..."
ssh root@$SERVER "docker exec nexos-icp cat .env 2>/dev/null | grep -E 'DATABASE|DB|POSTGRES|PG' || echo '.env não encontrado no container'"

echo ""
echo "3. Procurando .env no host..."
ssh root@$SERVER "find /var/www -name '.env' -path '*/nexos*' 2>/dev/null | head -5"

echo ""
echo "4. Verificando diretório do projeto nexos-icp..."
ssh root@$SERVER "ls -la /var/www/ | grep nexos"

echo ""
echo "5. Lendo .env do projeto crmnexointegrator_3026..."
ssh root@$SERVER "cat /var/www/crmnexointegrator_3026/.env 2>/dev/null | grep -E 'DATABASE|DB|POSTGRES|PG'"

echo ""
echo "6. Listando TODOS os bancos no PostgreSQL..."
ssh root@$SERVER "docker exec postgresql_17 psql -U postgres -d postgres -c '\l'"

echo ""
echo "7. Verificando conexões ativas..."
ssh root@$SERVER "docker exec postgresql_17 psql -U postgres -d postgres -c 'SELECT datname, usename, application_name, client_addr FROM pg_stat_activity WHERE datname IS NOT NULL;'"

echo ""
echo "8. Logs do nexos-icp (últimas 20 linhas)..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -20"

echo ""
echo "=================================="
echo "Aguardando informações do painel ICP..."
echo "=================================="
echo ""
echo "Por favor, forneça as informações do banco de dados"
echo "que aparecem no painel ICP para nexos.chorstconsult.com.br:"
echo ""
echo "- Nome do banco:"
echo "- Usuário:"
echo "- Host/Porta:"
echo ""
