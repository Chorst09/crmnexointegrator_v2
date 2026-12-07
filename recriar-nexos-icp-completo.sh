#!/bin/bash
# Recriar nexos-icp com todas variáveis de ambiente

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    RECRIANDO NEXOS-ICP COM TODAS VARIÁVEIS"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Parar e remover container..."
ssh root@$SERVER "docker stop nexos-icp 2>/dev/null; docker rm nexos-icp 2>/dev/null"
echo "✅ Container removido"

echo ""
echo "ETAPA 2: Recriar container com TODAS as variáveis..."
ssh root@$SERVER 'docker run -d \
  --name nexos-icp \
  --restart unless-stopped \
  --network bridge \
  -p 127.0.0.1:3015:3000 \
  -e DATABASE_URL="postgresql://nexos_icp:NexosCRM2024Secure123@postgresql_17:5432/nexos_icp?schema=public" \
  -e JWT_SECRET="NexoCRM2026_9f4K2mX8pQ7vL1zR5wT3yB6nC0jH4dA9" \
  -e NODE_ENV="production" \
  -e PORT="3000" \
  nexos-icp:20261124T123750Z-5e6c5aa-13359'

echo ""
echo "ETAPA 3: Aguardar inicialização (15 segundos)..."
sleep 15

echo ""
echo "ETAPA 4: Verificar status..."
ssh root@$SERVER "docker ps | grep nexos-icp"

echo ""
echo "ETAPA 5: Ver logs de inicialização..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -30"

echo ""
echo "ETAPA 6: Testar health endpoint..."
ssh root@$SERVER "curl -s http://localhost:3015/api/health 2>&1"

echo ""
echo "ETAPA 7: Testar API de usuários..."
ssh root@$SERVER "curl -s http://localhost:3015/api/users 2>&1 | head -50"

echo ""
echo "ETAPA 8: Testar HTTPS externo..."
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ CONTAINER RECRIADO!"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "🌐 Acesse: https://nexos.chorstconsult.com.br"
echo ""
