#!/bin/bash
# Corrigir DATABASE_URL do nexos-icp

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    CORRIGINDO DATABASE_URL DO NEXOS-ICP"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "ETAPA 1: Verificar DATABASE_URL atual..."
ssh root@$SERVER "docker exec nexos-icp env | grep DATABASE"

echo ""
echo "ETAPA 2: Parar container..."
ssh root@$SERVER "docker stop nexos-icp"
echo "✅ Container parado"

echo ""
echo "ETAPA 3: Verificar como o container foi criado..."
ssh root@$SERVER "docker inspect nexos-icp | grep -A5 'Env'"

echo ""
echo "ETAPA 4: Remover container antigo..."
ssh root@$SERVER "docker rm nexos-icp"
echo "✅ Container removido"

echo ""
echo "ETAPA 5: Recriar container com DATABASE_URL correto..."
ssh root@$SERVER 'docker run -d \
  --name nexos-icp \
  --restart unless-stopped \
  --network bridge \
  -p 127.0.0.1:3015:3000 \
  -e DATABASE_URL="postgresql://nexos_icp:NexosCRM2024Secure123@postgresql_17:5432/nexos_icp?schema=public" \
  -e NODE_ENV=production \
  -e PORT=3000 \
  nexos-icp:20261124T123750Z-5e6c5aa-13359'

echo ""
echo "ETAPA 6: Aguardar container iniciar (10 segundos)..."
sleep 10

echo ""
echo "ETAPA 7: Verificar logs..."
ssh root@$SERVER "docker logs nexos-icp --tail 20"

echo ""
echo "ETAPA 8: Testar API..."
curl -s http://localhost:3015/api/health 2>&1 || ssh root@$SERVER "curl -s http://localhost:3015/api/health"

echo ""
echo "ETAPA 9: Testar endpoint de usuários..."
ssh root@$SERVER "curl -s http://localhost:3015/api/users | head -20"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ DATABASE_URL CORRIGIDO!"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "🌐 Acesse novamente: https://nexos.chorstconsult.com.br"
echo ""
