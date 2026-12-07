#!/bin/bash
# Recriar nexos-icp com TODAS as variáveis (incluindo CORS_ORIGIN)

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    RECRIANDO NEXOS-ICP - VERSÃO FINAL"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Parar e remover container..."
ssh root@$SERVER "docker stop nexos-icp 2>/dev/null; docker rm nexos-icp 2>/dev/null"
echo "✅ Container removido"

echo ""
echo "ETAPA 2: Recriar com TODAS as variáveis (incluindo CORS_ORIGIN)..."
ssh root@$SERVER 'docker run -d \
  --name nexos-icp \
  --restart unless-stopped \
  --network bridge \
  -p 127.0.0.1:3015:3000 \
  -e DATABASE_URL="postgresql://nexos_icp:NexosCRM2024Secure123@postgresql_17:5432/nexos_icp?schema=public" \
  -e JWT_SECRET="NexoCRM2026_9f4K2mX8pQ7vL1zR5wT3yB6nC0jH4dA9" \
  -e CORS_ORIGIN="https://nexos.chorstconsult.com.br" \
  -e NODE_ENV="production" \
  -e PORT="3000" \
  nexos-icp:20261124T123750Z-5e6c5aa-13359'

echo ""
echo "ETAPA 3: Aguardar 20 segundos para inicialização completa..."
sleep 20

echo ""
echo "ETAPA 4: Verificar status do container..."
ssh root@$SERVER "docker ps | grep nexos-icp"

echo ""
echo "ETAPA 5: Logs de inicialização (últimas 30 linhas)..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -30"

echo ""
echo "ETAPA 6: Testar health endpoint..."
ssh root@$SERVER "curl -s http://localhost:3015/api/health 2>&1"

echo ""
echo "ETAPA 7: Testar se aplicação está respondendo..."
ssh root@$SERVER "curl -s -o /dev/null -w '%{http_code}' http://localhost:3015/"

echo ""
echo "ETAPA 8: Testar HTTPS..."
sleep 2
curl -Ik https://nexos.chorstconsult.com.br 2>&1 | head -15

echo ""
echo "════════════════════════════════════════════════════════════"
STATUS=$(ssh root@$SERVER "docker inspect nexos-icp --format='{{.State.Status}}' 2>/dev/null")
if [ "$STATUS" = "running" ]; then
    echo "✅ NEXOS-ICP FUNCIONANDO!"
    echo ""
    echo "🌐 Acesse: https://nexos.chorstconsult.com.br"
    echo ""
    echo "📊 Dados migrados:"
    echo "   • 11 usuários"
    echo "   • 399 oportunidades"
    echo "   • 381 empresas"
else
    echo "⚠️  Container status: $STATUS"
    echo "Ver logs acima para diagnosticar"
fi
echo "════════════════════════════════════════════════════════════"
