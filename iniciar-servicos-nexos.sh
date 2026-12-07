#!/bin/bash
# Iniciar serviços do Nexos após reboot

SERVER="209.50.241.25"

echo "=================================="
echo "INICIANDO SERVIÇOS NEXOS"
echo "=================================="
echo ""

echo "1. Listando todos os containers..."
ssh root@$SERVER 'docker ps -a | grep nexos'

echo ""
echo "2. Verificando docker-compose..."
ssh root@$SERVER 'ls -la /var/www/crmnexointegrator_3026/docker-compose.yml 2>/dev/null || echo "❌ docker-compose não encontrado em crmnexointegrator_3026"'

echo ""
echo "3. Procurando docker-compose em outros diretórios..."
ssh root@$SERVER 'find /var/www -name "docker-compose.yml" 2>/dev/null | grep nexos'

echo ""
echo "4. Verificando PM2..."
ssh root@$SERVER 'pm2 list | grep nexos || pm2 list'

echo ""
echo "5. Verificando processos PostgreSQL..."
ssh root@$SERVER 'ps aux | grep postgres | grep -v grep'

echo ""
echo "=================================="
echo "Aguardando análise..."
echo "=================================="
