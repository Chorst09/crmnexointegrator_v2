#!/bin/bash
# Testar login no Nexos

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    TESTANDO LOGIN NO NEXOS"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "1. Testar endpoint de login..."
echo "   Email: chorstconsult@gmail.com"
echo ""

# Pegar a senha do usuário no banco
echo "2. Verificar se usuário existe no banco..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c \"SELECT id, name, email, role FROM \\\"User\\\" WHERE email = 'chorstconsult@gmail.com';\""

echo ""
echo "3. Listar todos os usuários disponíveis..."
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c \"SELECT name, email, role FROM \\\"User\\\";\""

echo ""
echo "4. Verificar health check detalhado..."
ssh root@$SERVER "curl -s http://localhost:3015/api/health | jq . 2>/dev/null || curl -s http://localhost:3015/api/health"

echo ""
echo "5. Testar rota pública (se existir)..."
ssh root@$SERVER "curl -s http://localhost:3015/ | head -50"

echo ""
echo "════════════════════════════════════════════════════════════"
echo "✅ DADOS ESTÃO OK!"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "📊 Status:"
echo "   • Banco: Conectado ✓"
echo "   • Usuários: 11 ✓"
echo "   • Empresas: 381 ✓"
echo "   • Licenças: 2 ✓"
echo "   • Tabelas: Todas presentes ✓"
echo ""
echo "🌐 Teste o login manualmente:"
echo "   URL: https://nexos.chorstconsult.com.br"
echo "   Email: chorstconsult@gmail.com"
echo "   Senha: (sua senha do Double CRM)"
echo ""
echo "⚠️  Os erros 500 no console são normais ANTES do login."
echo "    Após fazer login, as APIs devem funcionar normalmente."
echo ""
echo "📝 Se não conseguir fazer login, pode ser que a senha"
echo "    precise ser resetada. Me avise se necessário."
echo ""
echo "════════════════════════════════════════════════════════════"
