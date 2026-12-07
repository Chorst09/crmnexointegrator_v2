# 🔄 PROMPT: Implementação de Restauração de Backups com Interface Web

## 📋 Contexto

Você precisa implementar funcionalidade completa de **restauração de backups via interface web** para um sistema CRM que possui:
- Backups locais automáticos (dumps PostgreSQL)
- Backups no Google Drive (backups completos .tar.gz)
- Interface web em React/Next.js
- Backend Node.js/Express com autenticação

Atualmente o sistema **faz backups mas não tem interface de restauração**.

---

## 🎯 Objetivo

Criar **interface web completa** para restaurar backups de ambos os sistemas (local e Google Drive) com:
- Validação prévia de integridade
- Backup de segurança automático antes da restauração
- Logs em tempo real
- Proteções contra execuções simultâneas
- Confirmação dupla (dialog + header HTTP)

---

## 🛠️ Implementação

### PARTE 1: Backend - API de Backups Locais

Crie o arquivo `/backend/api/local-backup.cjs` com os seguintes endpoints:

**Endpoints necessários:**
1. **GET `/api/admin/local-backup/list`** - Lista todos os backups disponíveis
2. **GET `/api/admin/local-backup/download/:filename`** - Download de backup
3. **POST `/api/admin/local-backup/validate`** - Valida integridade (pg_restore --list)
4. **POST `/api/admin/local-backup/restore`** - Restaura backup no banco de produção
5. **GET `/api/admin/local-backup/restore-log`** - Retorna log da última restauração

**Requisitos de segurança:**
- Autenticação obrigatória (middleware `authenticateToken`)
- Apenas roles MASTER e ADMIN
- Header de confirmação obrigatório: `x-restore-confirmation: RESTAURAR_BANCO`
- Validação de filename (prevenir path traversal)
- Lock file para prevenir restaurações simultâneas

**Funcionalidades do endpoint `/restore`:**
1. Validar que o arquivo existe no diretório de backups
2. Criar backup de segurança automático antes da restauração
3. Parar conexões ativas do banco
4. Executar `pg_restore` com tratamento de erro
5. Reiniciar serviço PM2 após restauração
6. Registrar tudo em log detalhado
7. Em caso de erro, tentar rollback automático

**Variáveis de ambiente necessárias:**
```javascript
PGHOST=127.0.0.1
PGPORT=5433
PGUSER=nexoscrm (ou seu usuário)
PGPASSWORD=sua_senha
PGDATABASE=doublecrm (ou seu banco)
BACKUP_DIR=/BACKUP (diretório dos backups)
SAFETY_BACKUP_DIR=/BACKUP/safety (backups de segurança)
PM2_PROCESS_NAME=nexoscrm-api (nome do processo PM2)
```

**Estrutura de resposta do endpoint `/list`:**
```json
{
  "backups": [
    {
      "filename": "doublecrm-20261123-023000.dump",
      "size": 15728640,
      "sizeFormatted": "15.0 MB",
      "mtime": "2026-11-23T02:30:00.000Z"
    }
  ]
}
```

**Estrutura de resposta do endpoint `/validate`:**
```json
{
  "valid": true,
  "filename": "doublecrm-20261123-023000.dump",
  "objects": 1234,
  "databases": ["doublecrm"]
}
```

---

### PARTE 2: Backend - Atualização da API do Google Drive

Atualize o arquivo `/backend/api/drive-backup.cjs` adicionando:

**Novo endpoint:**
- **POST `/api/admin/drive-backup/restore`** - Restaura backup do Google Drive

**Requisitos:**
- Role: apenas MASTER
- Header de confirmação: `x-restore-confirmation: RESTAURAR_DOUBLECRM`
- Body: `{ "name": "doublecrm-full-20261123-110252.tar.gz" }`

**Fluxo de restauração:**
1. Verificar se arquivo está "preparado" (já baixado e validado)
2. Criar backup de segurança do banco atual
3. Chamar script bash de restauração: `/BACKUP/restore-doublecrm.sh <filename>`
4. Aguardar conclusão (pode demorar 2-3 minutos)
5. Retornar resultado com log

---

### PARTE 3: Script Bash de Restauração

Crie o arquivo `/BACKUP/restore-doublecrm.sh`:

**Funcionalidades:**
1. Receber nome do arquivo como parâmetro
2. Detectar tipo: dump PostgreSQL (.dump) ou tar.gz completo
3. Criar backup de segurança automático
4. Para dumps: executar `pg_restore`
5. Para tar.gz: extrair, restaurar banco, uploads, aplicação
6. Reiniciar serviços (PM2)
7. Validar restauração (testar conexão ao banco)
8. Em caso de erro, reverter para backup de segurança
9. Registrar tudo em `/BACKUP/restore.log`

**Exemplo de uso:**
```bash
bash /BACKUP/restore-doublecrm.sh doublecrm-20261123-023000.dump
bash /BACKUP/restore-doublecrm.sh doublecrm-full-20261123-110252.tar.gz
```

---

### PARTE 4: Frontend - Componente LocalBackup.jsx

Crie o arquivo `/apps/web/src/components/LocalBackup.jsx`:

**Estado necessário:**
```javascript
const [backups, setBackups] = useState([]);
const [busy, setBusy] = useState(false);
const [message, setMessage] = useState('');
const [restoreLog, setRestoreLog] = useState('');
const [selectedBackup, setSelectedBackup] = useState(null);
```

**Funções principais:**
1. **refresh()** - Carrega lista de backups via GET `/list`
2. **validateBackup(filename)** - Valida backup via POST `/validate`
3. **restoreBackup(filename)** - Restaura via POST `/restore` com confirmação
4. **downloadBackup(filename)** - Download via GET `/download/:filename`
5. **loadRestoreLog()** - Carrega log via GET `/restore-log`

**UI/UX:**
- Tabela com colunas: Arquivo, Data/Hora, Tamanho, Ações
- Botão "Validar" (cyan) - sempre disponível
- Botão "Restaurar" (amber) - só ativo após validação
- Botão "Download" (blue) - sempre disponível
- Dialog de confirmação com aviso de substituição do banco
- Exibição de log em tempo real (pre element com scroll)
- Card de aviso com instruções importantes

**Dialog de confirmação:**
```javascript
if (!confirm(
  `⚠️ ATENÇÃO: Esta operação irá SUBSTITUIR o banco de produção pelo backup ${filename}.\n\n` +
  `Um backup de segurança será criado automaticamente antes da restauração.\n\n` +
  `Deseja continuar?`
)) return;
```

**Requisição de restauração:**
```javascript
fetch(buildApiUrl('/admin/local-backup/restore'), {
  method: 'POST',
  headers: {
    ...getAuthHeaders(),
    'x-restore-confirmation': 'RESTAURAR_BANCO'
  },
  body: JSON.stringify({ filename })
})
```

---

### PARTE 5: Frontend - Atualização DriveBackup.jsx

Atualize o componente existente adicionando:

**Nova função no action():**
```javascript
const action = async (type, name, requiresConfirmation = false) => {
  if (requiresConfirmation && type === 'restore') {
    if (!confirm(
      `⚠️ ATENÇÃO: Esta operação irá SUBSTITUIR o banco de produção pelo backup ${name}.\n\n` +
      `Um backup de segurança será criado automaticamente antes da restauração.\n` +
      `A API ficará indisponível durante a operação (2-3 minutos).\n\n` +
      `Deseja continuar?`
    )) return;
  }

  setBusy(true);
  try {
    const headers = getAuthHeaders();
    if (type === 'restore') {
      headers['x-restore-confirmation'] = 'RESTAURAR_DOUBLECRM';
    }
    const response = await fetch(buildApiUrl(`/admin/drive-backup/${type}`), {
      method: 'POST', headers, body: JSON.stringify({ name })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Falha na operação');
    setMessage(data.message);
    await refresh();
  } catch (error) { setMessage(error.message); }
  finally { setBusy(false); }
};
```

**Adicionar botão "Restaurar" na tabela:**
```jsx
<button
  type="button"
  disabled={disabled || status?.prepared !== file.name}
  onClick={() => action('restore', file.name, true)}
  className="bg-amber-50 dark:bg-amber-800 p-2 rounded disabled:opacity-40 hover:bg-amber-100 dark:hover:bg-amber-700"
>
  🔄 Restaurar
</button>
```

**Atualizar descrição:**
```jsx
<p className="text-sm">
  "Preparar restauração" baixa a cópia do Drive e confere o checksum.
  "Testar" restaura o banco em uma base temporária, sem alterar a produção.
  "Restaurar" substitui o banco de produção (cria backup de segurança automático). 
  Prepare a cópia antes de usar.
</p>
```

---

### PARTE 6: Frontend - Adicionar Aba na Página de Administração

No arquivo `/apps/web/src/pages/Administracao.jsx`:

**1. Importar o novo componente:**
```javascript
import LocalBackup from '../components/LocalBackup';
```

**2. Adicionar botão da nova aba:**
```jsx
<button 
  type="button" 
  onClick={() => setActiveBackupSubTab('local')} 
  className={`px-4 py-2 rounded-xl text-sm font-semibold ${
    activeBackupSubTab === 'local' 
      ? "bg-cyan-600/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/40" 
      : "text-[rgb(var(--crm-muted-rgb)_/_1)] hover:text-[rgb(var(--crm-ink-rgb)_/_1)]"
  }`}
>
  💾 Backups Locais (PostgreSQL)
</button>
```

**3. Adicionar renderização condicional:**
```jsx
{activeBackupSubTab === 'local' && <LocalBackup />}
```

**Ordem das abas:**
1. 🛡️ Rotina Automatizada (Diário às 02h30)
2. ☁️ Google Drive · Diário às 18h
3. 💾 Backups Locais (PostgreSQL) ← NOVO
4. 💾 Exportação / Restauração Manual (.json)

---

### PARTE 7: Registrar Rotas no Backend

No arquivo `/backend/server.js`, adicione após as rotas existentes:

```javascript
app.use("/api/admin/drive-backup", authenticateToken, require("./api/drive-backup.cjs"));
app.use("/api/admin/local-backup", authenticateToken, require("./api/local-backup.cjs"));
```

---

### PARTE 8: Build e Deploy

**1. Build do frontend:**
```bash
cd apps/web
npm run build
```

**2. Deploy frontend:**
```bash
scp -r apps/web/dist/* root@SEU_SERVIDOR:/var/www/seu-app/frontend/current/
```

**3. Deploy backend APIs:**
```bash
scp backend/api/local-backup.cjs root@SEU_SERVIDOR:/var/www/seu-app/backend/api/
scp backend/api/drive-backup.cjs root@SEU_SERVIDOR:/var/www/seu-app/backend/api/
```

**4. Deploy script de restauração:**
```bash
scp restore-doublecrm.sh root@SEU_SERVIDOR:/BACKUP/
ssh root@SEU_SERVIDOR 'chmod +x /BACKUP/restore-doublecrm.sh'
```

**5. Atualizar server.js e reiniciar:**
```bash
# Editar server.js (adicionar rotas)
ssh root@SEU_SERVIDOR 'pm2 restart seu-app-api'
```

---

## 🔐 Checklist de Segurança

Certifique-se de implementar:

- [ ] Autenticação obrigatória em todas as rotas
- [ ] Validação de roles (MASTER/ADMIN apenas)
- [ ] Header de confirmação obrigatório para restauração
- [ ] Sanitização de filename (prevenir path traversal)
- [ ] Lock file para prevenir execuções simultâneas
- [ ] Backup de segurança automático antes de restaurar
- [ ] Rollback automático em caso de erro
- [ ] Logs detalhados de todas operações
- [ ] Timeout adequado para operações longas
- [ ] Tratamento de erros em todos os endpoints

---

## 🧪 Testes

Após implementação, teste:

1. **Lista de backups**
   - GET `/api/admin/local-backup/list` retorna array
   - Backups ordenados por data (mais recente primeiro)

2. **Validação**
   - POST `/api/admin/local-backup/validate` aceita backup válido
   - Rejeita arquivo inexistente ou corrompido

3. **Download**
   - GET `/api/admin/local-backup/download/:filename` retorna arquivo
   - Content-Type correto (application/octet-stream)

4. **Restauração local**
   - POST sem header de confirmação → 403 Forbidden
   - POST com header mas sem validação prévia → 400 Bad Request
   - POST completo → 200 OK com backup de segurança criado

5. **Restauração Google Drive**
   - POST sem "prepare" prévio → erro
   - POST após prepare → sucesso

6. **UI/UX**
   - Botões desabilitados corretamente
   - Mensagens de erro exibidas
   - Log de restauração atualiza em tempo real
   - Confirmação funciona antes de restaurar

---

## 📦 Estrutura de Arquivos Final

```
/var/www/seu-app/
├── backend/
│   ├── api/
│   │   ├── local-backup.cjs       ← NOVO
│   │   └── drive-backup.cjs       ← ATUALIZADO
│   └── server.js                  ← ATUALIZADO (rotas)
├── frontend/
│   └── current/
│       └── (build do React)
└── /BACKUP/
    ├── restore-doublecrm.sh       ← NOVO
    ├── doublecrm-*.dump           (backups locais)
    ├── doublecrm-full-*.tar.gz    (backups Drive)
    ├── restore.log                (log de restaurações)
    └── safety/                    (backups de segurança)

apps/web/src/
├── components/
│   ├── LocalBackup.jsx            ← NOVO
│   └── DriveBackup.jsx            ← ATUALIZADO
└── pages/
    └── Administracao.jsx          ← ATUALIZADO (nova aba)
```

---

## 🎨 Customizações por Sistema

Adapte os seguintes valores para seu sistema:

| Variável | Exemplo Double CRM | Seu Sistema |
|----------|-------------------|-------------|
| **Banco de dados** | `doublecrm` | `seu_banco` |
| **Porta PostgreSQL** | `5433` | `5432` |
| **Usuário do banco** | `nexoscrm` | `seu_usuario` |
| **Diretório backups** | `/BACKUP` | `/opt/backups` |
| **Processo PM2** | `nexoscrm-api` | `seu-app-api` |
| **Prefixo arquivos** | `doublecrm-` | `seu-app-` |
| **Header confirmação local** | `RESTAURAR_BANCO` | `RESTAURAR_SEU_APP` |
| **Header confirmação Drive** | `RESTAURAR_DOUBLECRM` | `RESTAURAR_SEU_APP_COMPLETO` |

---

## 📊 Endpoints API - Resumo

| Método | Endpoint | Role | Descrição |
|--------|----------|------|-----------|
| GET | `/api/admin/local-backup/list` | ADMIN | Lista backups locais |
| GET | `/api/admin/local-backup/download/:filename` | ADMIN | Download backup |
| POST | `/api/admin/local-backup/validate` | ADMIN | Valida integridade |
| POST | `/api/admin/local-backup/restore` | MASTER/ADMIN | Restaura banco |
| GET | `/api/admin/local-backup/restore-log` | ADMIN | Log restauração |
| POST | `/api/admin/drive-backup/restore` | MASTER | Restaura do Drive |

---

## 💡 Dicas de Implementação

1. **Comece pelo backend** - APIs primeiro, depois frontend
2. **Teste cada endpoint** isoladamente com curl/Postman
3. **Use variáveis de ambiente** - Nunca hardcode credenciais
4. **Implemente logs detalhados** - Facilita debug
5. **Teste rollback** - Simule erros para validar reversão
6. **Documente** - Inclua comentários no código
7. **Validação rigorosa** - Cheque tudo antes de executar pg_restore
8. **Timeout adequado** - Restauração pode demorar minutos
9. **Feedback ao usuário** - Sempre informe o que está acontecendo
10. **Backup antes de tudo** - SEMPRE crie segurança antes de restaurar

---

## 🚨 Avisos Importantes

1. **Testabilidade**: Implemente primeiro em ambiente de DESENVOLVIMENTO
2. **Downtime**: Restauração causa indisponibilidade (1-3 minutos)
3. **Permissões**: Usuário do Node.js precisa acesso ao diretório de backups
4. **PostgreSQL**: pg_restore precisa estar no PATH do sistema
5. **Lock files**: Certifique-se de limpar em caso de crash
6. **Logs**: Rotacione logs para evitar crescimento indefinido
7. **Espaço em disco**: Backups de segurança dobram uso temporário
8. **Conexões ativas**: Feche todas antes de restaurar
9. **PM2**: Certifique-se que reinicia corretamente após restauração
10. **Validação prévia**: SEMPRE valide antes de restaurar em produção

---

## 📚 Referências Técnicas

**PostgreSQL:**
- `pg_restore --list` - Valida backup sem restaurar
- `pg_restore -d dbname -c` - Restaura com drop de objetos existentes
- `pg_dump -Fc` - Formato custom (usado nos backups)

**Node.js:**
- `child_process.spawn()` - Executar comandos shell
- `fs.createReadStream()` - Stream de arquivo para download
- `fs.promises.access()` - Verificar se arquivo existe

**React:**
- `useState` - Gerenciar estado local
- `useCallback` - Memoizar funções
- `useEffect` - Atualização automática

**Segurança:**
- `path.basename()` - Prevenir path traversal
- `crypto.randomBytes()` - Gerar nomes únicos para lock files
- `authenticateToken` - Middleware de autenticação
- Role-based access control (RBAC)

---

## ✅ Critérios de Sucesso

A implementação está completa quando:

- [ ] Interface web lista todos os backups disponíveis
- [ ] Validação funciona e exibe número de objetos
- [ ] Restauração cria backup de segurança automático
- [ ] Confirmação dupla (dialog + header) está ativa
- [ ] Logs são exibidos em tempo real na interface
- [ ] Rollback automático funciona em caso de erro
- [ ] Download de backups funciona
- [ ] Aba "Backups Locais" aparece no menu
- [ ] Botão "Restaurar" aparece no Google Drive
- [ ] Apenas MASTER/ADMIN têm acesso
- [ ] PM2 reinicia após restauração
- [ ] Sem execuções simultâneas (lock file)
- [ ] Documentação criada

---

## 🎯 Resultado Final

Após implementação, o usuário poderá:

1. **Ver** todos os backups disponíveis (locais e Google Drive)
2. **Validar** integridade antes de restaurar
3. **Restaurar** com um clique na interface web
4. **Baixar** backups para armazenamento local
5. **Monitorar** restauração via logs em tempo real
6. **Reverter** automaticamente em caso de erro

Tudo isso **sem precisar acessar terminal SSH** ou executar comandos manualmente.

---

**Data de criação:** 23/11/2026  
**Versão:** 1.0  
**Autor:** Kiro AI Assistant  
**Sistema base:** Double CRM (200.142.149.2)
