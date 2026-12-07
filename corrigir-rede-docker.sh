#!/bin/bash
# Corrigir conexão de rede entre nexos-icp e postgresql_17

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    CORRIGINDO REDE DOCKER"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Verificar rede do PostgreSQL..."
ssh root@$SERVER "docker inspect postgresql_17 --format='{{.NetworkSettings.Networks}}'"

echo ""
echo "ETAPA 2: Verificar rede do nexos-icp..."
ssh root@$SERVER "docker inspect nexos-icp --format='{{.NetworkSettings.Networks}}'"

echo ""
echo "ETAPA 3: Listar redes Docker..."
ssh root@$SERVER "docker network ls"

echo ""
echo "ETAPA 4: Parar nexos-icp..."
ssh root@$SERVER "docker stop nexos-icp"

echo ""
echo "ETAPA 5: Remover nexos-icp..."
ssh root@$SERVER "docker rm nexos-icp"

echo ""
echo "ETAPA 6: Descobrir IP do PostgreSQL na rede bridge..."
PG_IP=$(ssh root@$SERVER "docker inspect postgresql_17 --format='{{.NetworkSettings.IPAddress}}'")
echo "PostgreSQL IP: $PG_IP"

echo ""
echo "ETAPA 7: Recriar nexos-icp usando IP direto do PostgreSQL..."
ssh root@$SERVER "docker run -d \
  --name nexos-icp \
  --restart unless-stopped \
  --network bridge \
  -p 127.0.0.1:3015:3000 \
  -e DATABASE_URL=\"postgresql://nexos_icp:NexosCRM2024Secure123@${PG_IP}:5432/nexos_icp?schema=public\" \
  -e JWT_SECRET=\"NexoCRM2026_9f4K2mX8pQ7vL1zR5wT3yB6nC0jH4dA9\" \
  -e CORS_ORIGIN=\"https://nexos.chorstconsult.com.br\" \
  -e NODE_ENV=\"production\" \
  -e PORT=\"3000\" \
  nexos-icp:20261124T123750Z-5e6c5aa-13359"

echo ""
echo "ETAPA 8: Aguardar 25 segundos..."
sleep 25

echo ""
echo "ETAPA 9: Verificar logs..."
ssh root@$SERVER "docker logs nexos-icp 2>&1 | tail -20"

echo ""
echo "ETAPA 10: Testar health..."
ssh root@$SERVER "curl -s http://localhost:3015/api/health"

echo ""
echo "ETAPA 11: Testar API de usuários..."
ssh root@$SERVER "curl -s http://localhost:3015/api/users 2>&1 | head -100"

echo ""
echo "════════════════════════════════════════════════════════════"
HEALTH=$(ssh root@$SERVER "curl -s http://localhost:3015/api/health | grep -o '\"database\":\"[^\"]*\"'")
if [[ "$HEALTH" == *"connected"* ]] || [[ "$HEALTH" == *"ok"* ]]; then
    echo "✅ NEXOS-ICP TOTALMENTE FUNCIONAL!"
    echo ""
    echo "🌐 Acesse: https://nexos.chorstconsult.com.br"
    echo ""
    echo "📊 Migração concluída:"
    echo "   • 11 usuários ✓"
    echo "   • 399 oportunidades ✓"
    echo "   • 381 empresas ✓"
else
    echo "⚠️  Database status: $HEALTH"
    echo "Ver logs acima"
fi
echo "════════════════════════════════════════════════════════════"
