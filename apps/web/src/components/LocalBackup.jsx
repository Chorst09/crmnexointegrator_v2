import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl, getAuthHeaders } from '../config/api';

export default function LocalBackup() {
  const [backups, setBackups] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [restoreLog, setRestoreLog] = useState('');
  const [selectedBackup, setSelectedBackup] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/local-backup/list'), { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao listar backups locais');
      setBackups(data.backups || []);
      setMessage('');
    } catch (error) {
      setMessage(error.message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const validateBackup = async (filename) => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(buildApiUrl('/admin/local-backup/validate'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ filename })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao validar backup');
      setMessage(`✅ Backup válido: ${data.objects} objetos, ${data.databases.join(', ')}`);
      setSelectedBackup(filename);
    } catch (error) {
      setMessage(`❌ ${error.message}`);
      setSelectedBackup(null);
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async (filename) => {
    if (!confirm(
      `⚠️ ATENÇÃO: Esta operação irá SUBSTITUIR o banco de produção pelo backup ${filename}.\n\n` +
      `Um backup de segurança será criado automaticamente antes da restauração.\n\n` +
      `Deseja continuar?`
    )) return;

    setBusy(true);
    setMessage('⏳ Iniciando restauração... Isso pode levar alguns minutos.');
    setRestoreLog('');

    try {
      const response = await fetch(buildApiUrl('/admin/local-backup/restore'), {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'x-restore-confirmation': 'RESTAURAR_BANCO'
        },
        body: JSON.stringify({ filename })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao restaurar backup');
      setMessage(`✅ ${data.message}`);
      if (data.safetyBackup) {
        setMessage(prev => prev + `\n📦 Backup de segurança criado: ${data.safetyBackup}`);
      }
      await loadRestoreLog();
      await refresh();
    } catch (error) {
      setMessage(`❌ ${error.message}`);
      await loadRestoreLog();
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = (filename) => {
    const url = buildApiUrl(`/admin/local-backup/download/${filename}`);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadRestoreLog = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/local-backup/restore-log'), { headers: getAuthHeaders() });
      const data = await response.json();
      if (response.ok && data.log) {
        setRestoreLog(data.log);
      }
    } catch (error) {
      console.error('Erro ao carregar log:', error);
    }
  };

  return (
    <div className="space-y-5">
      <div className="crm-card rounded-2xl p-6 border border-[var(--crm-border)] bg-[rgb(var(--crm-surface-2-rgb)_/_0.9)] space-y-4">
        <div className="flex flex-wrap justify-between gap-3 items-center">
          <h2 className="text-xl font-bold text-[rgb(var(--crm-ink-rgb)_/_1)]">
            💾 Backups Locais (Dumps PostgreSQL)
          </h2>
          <button
            type="button"
            onClick={refresh}
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-[rgb(var(--crm-surface-rgb)_/_1)] text-[rgb(var(--crm-ink-rgb)_/_1)] disabled:opacity-40"
          >
            Atualizar lista
          </button>
        </div>

        <p className="text-[rgb(var(--crm-ink-rgb)_/_1)]">
          Backups criados pela rotina automatizada das 02h30. São mantidos os últimos 14 dias.
          A restauração substitui o banco de produção após criar um backup de segurança automático.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-[rgb(var(--crm-ink-rgb)_/_1)] text-left">
            <thead>
              <tr className="border-b border-[var(--crm-border)]">
                <th className="p-2">Arquivo</th>
                <th className="p-2">Data/Hora</th>
                <th className="p-2">Tamanho</th>
                <th className="p-2">Ações</th>
              </tr>
            </thead>
            <tbody>
              {backups.length === 0 && (
                <tr>
                  <td colSpan="4" className="p-4 text-center text-[rgb(var(--crm-muted-rgb)_/_1)]">
                    Nenhum backup local encontrado
                  </td>
                </tr>
              )}
              {backups.map((backup) => (
                <tr key={backup.filename} className="border-t border-[var(--crm-border)]">
                  <td className="p-2 font-mono text-xs">{backup.filename}</td>
                  <td className="p-2">{new Date(backup.mtime).toLocaleString('pt-BR')}</td>
                  <td className="p-2">{backup.sizeFormatted}</td>
                  <td className="p-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => validateBackup(backup.filename)}
                      className="bg-cyan-50 dark:bg-cyan-800 px-3 py-1 rounded text-xs disabled:opacity-40 hover:bg-cyan-100 dark:hover:bg-cyan-700"
                    >
                      Validar
                    </button>
                    <button
                      type="button"
                      disabled={busy || selectedBackup !== backup.filename}
                      onClick={() => restoreBackup(backup.filename)}
                      className="bg-amber-50 dark:bg-amber-800 px-3 py-1 rounded text-xs disabled:opacity-40 hover:bg-amber-100 dark:hover:bg-amber-700"
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBackup(backup.filename)}
                      className="bg-blue-50 dark:bg-blue-800 px-3 py-1 rounded text-xs hover:bg-blue-100 dark:hover:bg-blue-700"
                    >
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedBackup && (
          <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-500/30 rounded-lg p-3">
            <p className="text-sm text-emerald-700 dark:text-emerald-400">
              ✅ Backup <strong>{selectedBackup}</strong> validado e pronto para restauração.
            </p>
          </div>
        )}

        {message && (
          <div className={`p-3 rounded-lg whitespace-pre-wrap text-sm ${
            message.includes('✅') 
              ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-amber-50 dark:bg-amber-900/20 border border-amber-500/30 text-amber-700 dark:text-amber-400'
          }`}>
            {message}
          </div>
        )}

        {restoreLog && (
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-[rgb(var(--crm-ink-rgb)_/_1)]">Log da última restauração</h3>
              <button
                type="button"
                onClick={loadRestoreLog}
                className="text-xs text-[rgb(var(--crm-muted-rgb)_/_1)] hover:text-[rgb(var(--crm-ink-rgb)_/_1)]"
              >
                Atualizar
              </button>
            </div>
            <pre className="bg-[rgb(var(--crm-surface-2-rgb)_/_1)] border border-[var(--crm-border)] rounded-lg p-3 text-xs overflow-x-auto max-h-96 overflow-y-auto">
              {restoreLog}
            </pre>
          </div>
        )}
      </div>

      <div className="crm-card rounded-2xl p-6 border border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/10 space-y-3">
        <h3 className="font-bold text-amber-900 dark:text-amber-400 flex items-center gap-2">
          <span>⚠️</span>
          Instruções Importantes
        </h3>
        <ul className="text-sm text-amber-900 dark:text-amber-400 space-y-2 list-disc list-inside">
          <li>Sempre <strong>valide</strong> o backup antes de restaurar</li>
          <li>A restauração interrompe a API durante a operação (1-2 minutos)</li>
          <li>Um backup de segurança é criado automaticamente antes da restauração</li>
          <li>Em caso de erro, o sistema tenta reverter automaticamente para o backup de segurança</li>
          <li>Faça download dos backups importantes para armazenamento externo</li>
        </ul>
      </div>
    </div>
  );
}
