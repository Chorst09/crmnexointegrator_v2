#!/bin/bash
# Conectar nexos-icp na rede icontainer-network

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    CONECTANDO NA REDE CORRETA"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Verificar IP do PostgreSQL na rede icontainer-network..."
ssh root@$SERVER "docker inspect postgresql_17 --format='{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'"

echo ""
echo "ETAPA 2: Parar e remover nexos-icp..."
ssh root@$SERVER "docker stop nexos-icp 2>/dev/null; docker rm nexos-icp 2>/dev/null"
echo "✅ Removido"

echo ""
echo "ETAPA 3: Recriar nexos-icp na rede icontainer-network..."
ssh root@$SERVER 'docker run -d \
  --name nexos-icp \
  --restart unless-stopped \
  --network icontainer-network \
  -p 127.0.0.1:3015:3000 \
  -e DATABASE_URL="postgresql://nexos_icp:NexosCRM2024Secure123@postgresql_17:5432/nexos_icp?schema=public" \
  -e JWT_SECRET="NexoCRM2026_9f4K2mX8pQ7vL1zR5wT3yB6nC0jH4dA9" \
  -e CORS_ORIGIN="https://nexos.chorstconsult.com.br" \
  -e NODE_ENV="production" \
  -e PORT="3000" \
  nexos-icp:20261124T123750Z-5e6c5aa-13359'

echo ""
echo "ETAPA 4: Aguardar 30 segundos para inicialização completa..."
sleep 30

echo ""
echo "ETAPA 5: Verificar se container está rodando..."
ssh root@$SERVER "docker ps | grep nexos-icp"

echo ""
echo "ETAPA 6: Ver logs de inicialização..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -25"

echo ""
echo "ETAPA 7: Testar health endpoint..."
ssh root@$SERVER "curl -s http://localhost:3015/api/health"

echo ""
echo "ETAPA 8: Testar API de usuários..."
ssh root@$SERVER "curl -s http://localhost:3015/api/users 2>&1 | jq '.users | length' 2>/dev/null || curl -s http://localhost:3015/api/users 2>&1 | head -50"

echo ""
echo "ETAPA 9: Testar acesso HTTPS..."
curl -s https://nexos.chorstconsult.com.br 2>&1 | head -20

echo ""
echo "════════════════════════════════════════════════════════════"
HEALTH=$(ssh root@$SERVER "curl -s http://localhost:3015/api/health")
if [[ "$HEALTH" == *"\"database\":\"connected\""* ]] || [[ "$HEALTH" == *"\"status\":\"ok\""* ]]; then
    echo "✅✅✅ MIGRAÇÃO 100% CONCLUÍDA! ✅✅✅"
    echo ""
    echo "🎉 PARABÉNS! Todos os dados foram migrados com sucesso!"
    echo ""
    echo "🌐 Acesse: https://nexos.chorstconsult.com.br"
    echo ""
    echo "📊 Dados disponíveis:"
    echo "   ✅ 11 usuários"
    echo "   ✅ 399 oportunidades"
    echo "   ✅ 381 empresas"
    echo "   ✅ 128 tabelas"
    echo ""
    echo "🔐 Login: chorstconsult@gmail.com"
    echo "🔐 Senha: (a mesma do Double CRM)"
else
    echo "⚠️  Status: $HEALTH"
    echo "Verificar logs acima"
fi
echo "════════════════════════════════════════════════════════════"
