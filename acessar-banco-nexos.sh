#!/bin/bash
# Acessar banco Nexos via iContainer

SERVER="209.50.241.25"

echo "=================================="
echo "ACESSANDO BANCO NEXOS (iContainer)"
echo "=================================="
echo ""

echo "1. Listando containers Docker..."
ssh root@$SERVER 'docker ps -a'

echo ""
echo "2. Procurando container PostgreSQL..."
ssh root@$SERVER 'docker ps | grep postgres'

echo ""
echo "3. Verificando volumes Docker..."
ssh root@$SERVER 'docker volume ls | grep postgres'

echo ""
echo "4. Verificando serviços iContainer..."
ssh root@$SERVER 'ls -la /etc/icontainer/apps/ 2>/dev/null'

echo ""
echo "5. Tentando acessar via Docker exec (tentativa 1)..."
ssh root@$SERVER 'docker exec -i $(docker ps -q -f "ancestor=postgres") psql -U nexoscrm -d nexoscrm -c "\dt" 2>&1 | head -20'

echo ""
echo "6. Listando todos containers com mais detalhes..."
ssh root@$SERVER 'docker ps --format "{{.ID}} {{.Names}} {{.Image}}"'

echo ""
echo "=================================="
echo "Análise do ambiente..."
echo "=================================="
