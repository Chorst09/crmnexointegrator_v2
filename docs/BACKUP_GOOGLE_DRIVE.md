# Backup independente no Google Drive

Conta autorizada: `chorstconsult@gmail.com`. Pasta privada: `DOUBLECRM_BACKUP`.
Agendamento no servidor: `/etc/cron.d/doublecrm-drive-backup`, diariamente às
18h, com o servidor em `America/Sao_Paulo`. A rotina local das 02h30 permanece
separada. Acesso ao painel do Drive restrito a MASTER.

Cada pacote contém o dump PostgreSQL de `doublecrm`, uploads de `backend` e
`apps/api`, código e configuração da aplicação, frontend compilado e configuração
do Apache. Dependências `node_modules`, repositório Git e arquivos antigos de
backup não são incluídos. O dump é consistente no banco; arquivos enviados são
copiados em seguida, sem congelar as alterações feitas pelos usuários.

O upload é verificado baixando a cópia e conferindo SHA-256. Checksums internos
também são conferidos antes de preparar/restaurar o pacote. Cópias locais ficam
em `/BACKUP/GOOGLE_DRIVE`, com pasta 0700 e arquivos 0600. As cópias remotas são
preservadas sem exclusão automática; acompanhar a quota do Drive. A pasta contém
dados sensíveis e configurações: não compartilhar publicamente.

## Recuperação rápida no mesmo servidor

No módulo Configurações > Backup > Google Drive, selecione **Preparar restauração**.
Isso baixa a cópia do Drive e confere seus checksums. **Testar** restaura o banco
em uma base temporária e a remove ao final; não altera a base de produção.

Como root, execute o comando apresentado pelo painel:

```sh
python3 /var/www/nexoscrm/backend/scripts/drive-backup.py restore doublecrm-full-AAAAMMDD-HHMMSS.tar.gz RESTAURAR_DOUBLECRM
```

A restauração cria um dump prévio pela rotina `/BACKUP/backup-doublecrm.sh`,
para a API, restaura o banco em transação única e recupera os arquivos. Mantém a
senha corrente do banco nas URLs de conexão e reinicia a aplicação. Configurações
do Apache são recuperadas no host; em caso de alteração, o administrador deve
validar `httpd -t` e copiar a configuração para o container antes de recarregá-lo.
Não execute a restauração simultaneamente com importações, migrações ou outras
operações administrativas. Confirme o healthcheck e login após a recuperação.

## Perda do servidor

Baixe do Drive o pacote escolhido, seu `.sha256` e `RESTORE-doublecrm.py`.
Confira o SHA-256. Instale Docker/PostgreSQL 15, Node.js, PM2 e rclone. Crie os
diretórios protegidos em `/BACKUP`, configure novamente o rclone e disponibilize
o container `nexoscrm-postgres`, usuário `nexoscrm` e banco `doublecrm`.
Recupere a aplicação do `files.tar.gz` do pacote e reinstale dependências com o
lockfile correspondente. Recrie a rotina local `/BACKUP/backup-doublecrm.sh`
antes da restauração e os processos PM2 `nexoscrm-api` e `nexoscrm-frontend`.
Os arquivos contêm as configurações, mas provisionamento de um servidor novo
exige essas etapas administrativas; não se trata de uma imagem completa do SO.

## Operação

```sh
python3 /var/www/nexoscrm/backend/scripts/drive-backup.py run
python3 /var/www/nexoscrm/backend/scripts/drive-backup.py status
tail -f /BACKUP/GOOGLE_DRIVE/operations.log
```

O token OAuth está em `/BACKUP/GOOGLE_DRIVE/rclone.conf`; não copiar para a
interface ou logs. O rclone usa inicialmente o cliente OAuth compartilhado.
A versão atual informa sua descontinuação durante 2026: configurar um cliente
OAuth próprio do Google Cloud e refazer a autorização para continuidade.
Documentação oficial: <https://rclone.org/drive/#making-your-own-client-id>.
