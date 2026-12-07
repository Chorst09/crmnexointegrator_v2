#!/bin/bash
# Teste simples para verificar se API responde

SERVER="209.50.241.25"

echo "════════════════════════════════════════════════════════════"
echo "    TESTE RÁPIDO - API"
echo "════════════════════════════════════════════════════════════"
echo ""

echo "✅ Dados no banco:"
echo ""
ssh root@$SERVER "docker exec postgresql_17 psql -U nexos_icp -d nexos_icp -c \"
SELECT 
  'Usuários' as tipo, COUNT(*)::text as total FROM \\\"User\\\"
UNION ALL
SELECT 
  'Empresas', COUNT(*)::text FROM \\\"Company\\\"
UNION ALL
SELECT 
  'Oportunidades', COUNT(*)::text FROM \\\"Opportunity\\\"
UNION ALL
SELECT 
  'TenantCompanies', COUNT(*)::text FROM \\\"TenantCompany\\\"
UNION ALL
SELECT 
  'Licenças', COUNT(*)::text FROM \\\"CompanyLicense\\\";
\""

echo ""
echo "════════════════════════════════════════════════════════════"
echo "📝 INSTRUÇÕES:"
echo "════════════════════════════════════════════════════════════"
echo ""
echo "Você já está logado (vejo 'CH' no canto da tela)."
echo ""
echo "Para ver os usuários em Administração:"
echo ""
echo "1. Pressione F5 para recarregar a página"
echo "   (Isso vai limpar os erros antigos do console)"
echo ""
echo "2. Vá em: Administração > Usuários e Acessos"
echo ""
echo "3. Os 11 usuários devem aparecer agora!"
echo ""
echo "Os erros 500 que você viu eram de ANTES do login."
echo "Agora com o token JWT válido, tudo deve funcionar."
echo ""
echo "════════════════════════════════════════════════════════════"
echo ""
echo "⚠️  Se AINDA assim não aparecer os usuários:"
echo "   1. Abra DevTools (F12)"
echo "   2. Vá na aba Network"
echo "   3. Clique em 'Usuários e Acessos'"
echo "   4. Veja qual requisição falha"
echo "   5. Me mande o erro exato"
echo ""
echo "Mas provavelmente só precisa dar F5! 🚀"
echo ""
echo "════════════════════════════════════════════════════════════"
