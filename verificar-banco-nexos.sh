#!/bin/bash
# Verificar banco de dados Nexos

SERVER="209.50.241.25"

echo "=================================="
echo "VERIFICANDO BANCO NEXOS"
echo "=================================="
echo ""

echo "1. Listando bancos de dados..."
ssh root@$SERVER 'sudo -u postgres psql -l'

echo ""
echo "2. Verificando banco nexoscrm..."
ssh root@$SERVER 'sudo -u postgres psql -d nexoscrm -c "\dt" | wc -l'

echo ""
echo "3. Contando usuários..."
ssh root@$SERVER 'sudo -u postgres psql -d nexoscrm -c "SELECT COUNT(*) as total_usuarios FROM \"User\";"'

echo ""
echo "4. Contando oportunidades..."
ssh root@$SERVER 'sudo -u postgres psql -d nexoscrm -c "SELECT COUNT(*) as total_oportunidades FROM \"Opportunity\";"'

echo ""
echo "5. Verificando diretório de backups..."
ssh root@$SERVER 'ls -lth /BACKUP/ 2>/dev/null | head -5 || echo "Diretório /BACKUP não existe"'

echo ""
echo "6. Criando diretório de backups se não existir..."
ssh root@$SERVER 'mkdir -p /BACKUP/safety && echo "✅ Diretório criado/verificado"'

echo ""
echo "7. CRIANDO BACKUP DE SEGURANÇA DO NEXOS..."
ssh root@$SERVER 'sudo -u postgres pg_dump -Fc nexoscrm > /BACKUP/safety/nexoscrm-pre-migration-$(date +%Y%m%d-%H%M%S).dump && ls -lh /BACKUP/safety/*.dump | tail -1'

echo ""
echo "=================================="
echo "✅ Backup de segurança criado!"
echo "=================================="
