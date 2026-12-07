#!/bin/bash
set -e

# ==========================================
# 🚀 Deploy Double CRM - Script Local
# ==========================================
# Uso: ./deploy-double.sh
# ==========================================

echo "🚀 Iniciando deploy do Double CRM..."
echo ""

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configurações
SERVER_HOST="200.142.149.2"
SERVER_USER="root"
SSH_KEY="$HOME/.ssh/id_double_crm"
PROJECT_DIR="/var/www/double-crm"
LOCAL_DIR="$(cd "$(dirname "$0")" && pwd)"

echo -e "${YELLOW}📋 Configurações:${NC}"
echo "   Servidor: $SERVER_USER@$SERVER_HOST"
echo "   Diretório: $PROJECT_DIR"
echo "   Chave SSH: $SSH_KEY"
echo ""

# 1. Verificar se há mudanças para commitar
echo -e "${YELLOW}1. Verificando mudanças locais...${NC}"
if [[ -n $(git status -s) ]]; then
    echo -e "${RED}⚠️  Há mudanças não commitadas!${NC}"
    echo ""
    git status -s
    echo ""
    read -p "Deseja commitar agora? (s/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Ss]$ ]]; then
        read -p "Mensagem do commit: " commit_msg
        git add .
        git commit -m "$commit_msg"
        echo -e "${GREEN}✅ Commit realizado!${NC}"
    else
        echo -e "${YELLOW}⏭️  Continuando sem commitar...${NC}"
    fi
fi

# 2. Push para o repositório
echo ""
echo -e "${YELLOW}2. Enviando código para o GitHub...${NC}"
git push origin main
echo -e "${GREEN}✅ Push concluído!${NC}"

# 3. Backup do banco no servidor
echo ""
echo -e "${YELLOW}3. Criando backup do banco...${NC}"
ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
cd /var/www/double-crm
mkdir -p backups
docker exec nexoscrm-postgres pg_dump -U nexoscrm -d doublecrm > backups/doublecrm-$(date +%Y%m%d-%H%M%S).sql
echo "✅ Backup criado em: backups/doublecrm-$(date +%Y%m%d-%H%M%S).sql"
# Manter apenas últimos 10 backups
cd backups && ls -t doublecrm-*.sql | tail -n +11 | xargs -r rm
echo "🧹 Backups antigos removidos (mantidos últimos 10)"
ENDSSH
echo -e "${GREEN}✅ Backup concluído!${NC}"

# 4. Pull no servidor
echo ""
echo -e "${YELLOW}4. Atualizando código no servidor...${NC}"
ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
cd /var/www/double-crm
git config --global --add safe.directory /var/www/double-crm
git fetch origin
git reset --hard origin/main
echo "✅ Código atualizado!"
ENDSSH
echo -e "${GREEN}✅ Código atualizado no servidor!${NC}"

# 5. Rebuild e restart dos containers
echo ""
echo -e "${YELLOW}5. Reconstruindo containers...${NC}"
ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
cd /var/www/double-crm

# Parar apenas backend e frontend (mantém postgres)
echo "🛑 Parando backend e frontend..."
docker-compose -f docker-compose.production.yml stop backend frontend 2>/dev/null || true
docker-compose -f docker-compose.production.yml rm -f backend frontend 2>/dev/null || true

# Build
echo "🏗️  Building..."
docker-compose -f docker-compose.production.yml build --no-cache

# Start
echo "🚀 Iniciando containers..."
docker-compose -f docker-compose.production.yml up -d

# Aguardar
echo "⏳ Aguardando containers iniciarem..."
sleep 15

# Verificar status
echo ""
echo "📊 Status dos containers:"
docker-compose -f docker-compose.production.yml ps
ENDSSH
echo -e "${GREEN}✅ Containers atualizados!${NC}"

# 6. Health check
echo ""
echo -e "${YELLOW}6. Verificando saúde da aplicação...${NC}"
ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
if curl -f http://localhost:3002/api/health > /dev/null 2>&1; then
    echo "✅ Backend respondendo na porta 3002!"
elif curl -f http://localhost:8080 > /dev/null 2>&1; then
    echo "✅ Frontend respondendo na porta 8080!"
else
    echo "⚠️  Verificando logs..."
    cd /var/www/double-crm
    docker-compose -f docker-compose.production.yml logs --tail=30
fi
ENDSSH

# 7. Limpeza
echo ""
echo -e "${YELLOW}7. Limpando imagens antigas...${NC}"
ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
docker image prune -f
echo "🧹 Imagens antigas removidas!"
ENDSSH
echo -e "${GREEN}✅ Limpeza concluída!${NC}"

# Resumo final
echo ""
echo -e "${GREEN}════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ Deploy concluído com sucesso!${NC}"
echo -e "${GREEN}════════════════════════════════════════${NC}"
echo ""
echo "🌐 URL: https://double.chorstconsult.com.br"
echo "📊 Logs: ssh -i $SSH_KEY $SERVER_USER@$SERVER_HOST 'cd $PROJECT_DIR && docker-compose -f docker-compose.production.yml logs -f'"
echo ""
