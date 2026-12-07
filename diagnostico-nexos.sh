#!/bin/bash
# Diagnóstico do servidor Nexos

SERVER="209.50.241.25"

echo "=================================="
echo "DIAGNÓSTICO SERVIDOR NEXOS"
echo "=================================="
echo ""

echo "1. Teste de ping (rede básica)..."
ping -c 3 $SERVER

echo ""
echo "2. Teste de porta SSH (22)..."
nc -zv -w 5 $SERVER 22 2>&1

echo ""
echo "3. Tentativa de conexão SSH com verbose..."
timeout 10 ssh -v root@$SERVER 'echo OK' 2>&1 | tail -20

echo ""
echo "=================================="
echo "Possíveis causas do problema:"
echo "=================================="
echo ""
echo "1. 🔴 Firewall bloqueando após múltiplas tentativas"
echo "2. 🔴 fail2ban bloqueou seu IP"
echo "3. 🔴 sshd_config com MaxStartups muito baixo"
echo "4. 🔴 Servidor sobrecarregado (CPU/RAM)"
echo "5. 🔴 Ataque DDoS em andamento"
echo ""
echo "=================================="
echo "SOLUÇÕES:"
echo "=================================="
echo ""
echo "Opção 1: Reiniciar servidor via painel de controle"
echo "Opção 2: Acessar via console VNC/KVM do provedor"
echo "Opção 3: Aguardar 15-30 minutos (fail2ban pode desbloquear)"
echo "Opção 4: Verificar com provedor VPS se há problemas"
echo ""
