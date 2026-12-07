#!/bin/bash
# Diagnosticar problema do nexos-icp

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    DIAGNÓSTICO NEXOS-ICP"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "1. Status do container..."
ssh root@$SERVER "docker ps -a | grep nexos-icp"

echo ""
echo "2. Logs completos do container..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -50"

echo ""
echo "3. Verificar se porta 3015 está disponível..."
ssh root@$SERVER "netstat -tulpn | grep 3015 || ss -tulpn | grep 3015"

echo ""
echo "4. Verificar imagem Docker disponível..."
ssh root@$SERVER "docker images | grep nexos-icp"

echo ""
echo "5. Listar todos containers nexos..."
ssh root@$SERVER "docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Image}}' | grep -E 'NAMES|nexos'"

echo ""
echo "6. Verificar se container existe mas está parado..."
ssh root@$SERVER "docker start nexos-icp 2>&1 && sleep 5 && docker logs nexos-icp --tail 30"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "Aguardando análise..."
echo "════════════════════════════════════════════════════════════"
