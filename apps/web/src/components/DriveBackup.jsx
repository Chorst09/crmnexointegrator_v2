import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl, getAuthHeaders } from '../config/api';

export default function DriveBackup() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/backup/drive/status'), { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao consultar o Drive');
      setStatus(data);
    } catch (error) { setMessage(error.message); }
  }, []);
  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 30000);
    return () => clearInterval(interval);
  }, [refresh]);
  const action = async (type, name) => {
    setBusy(true);
    try {
      const response = await fetch(buildApiUrl(`/admin/backup/drive/${type}`), {
        method: 'POST', headers: getAuthHeaders(), body: JSON.stringify({ name })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha na operação');
      setMessage(data.message);
      await refresh();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const disabled = busy || status?.running || !status?.configured;
  return <div className="space-y-5">
    <div className="crm-card rounded-2xl p-6 border border-slate-700 bg-slate-900/90 space-y-4">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <h2 className="text-xl font-bold text-white">Google Drive · Backup completo independente</h2>
        <button type="button" onClick={refresh} className="px-4 py-2 rounded-lg bg-slate-700 text-white">Atualizar status</button>
      </div>
      <p className="text-slate-300">Banco doublecrm, uploads dos dois serviços, aplicação e configurações. A rotina local das 02h30 continua independente.</p>
      <div className="grid md:grid-cols-3 gap-4 text-sm text-slate-200">
        <div><strong>Conta</strong><p>{status?.account || 'chorstconsult@gmail.com'}</p></div>
        <div><strong>Agendamento</strong><p>Todo dia às 18h · Brasília</p><p>{status?.scheduled ? 'Agendamento instalado' : 'Agendamento não confirmado'}</p></div>
        <div><strong>Conexão</strong><p>{status?.connectionError || (status?.configured ? 'Conta configurada' : 'Aguardando autorização do Google')}</p></div>
      </div>
      <p className="text-sm text-slate-300">Pasta privada: DOUBLECRM_BACKUP. Cópias mantidas no Drive sem exclusão automática; cópia local protegida por 14 dias.</p>
      <p className="text-sm text-slate-300">Último envio: {status?.uploaded && status?.lastSuccessAt ? new Date(status.lastSuccessAt).toLocaleString('pt-BR') : 'Ainda não confirmado'} · {status?.running ? 'Operação em andamento' : 'Sem operação em andamento'}</p>
      <button type="button" disabled={disabled} onClick={() => action('run')} className="px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-40">Gerar e enviar backup agora</button>
      {(message || status?.error) && <p role="status" className="text-amber-300 whitespace-pre-wrap">{status?.error || message}</p>}
    </div>
    <div className="crm-card rounded-2xl p-6 border border-slate-700 bg-slate-900/90 space-y-4">
      <h3 className="text-lg font-bold text-white">Cópias disponíveis no Google Drive ({status?.files?.length || 0})</h3>
      <p className="text-sm text-slate-300">“Preparar restauração” baixa a cópia do Drive e confere o checksum. “Testar” restaura o banco em uma base temporária, sem alterar a produção. Prepare a cópia antes de testar.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm text-slate-200 text-left"><thead><tr><th className="p-2">Arquivo</th><th className="p-2">Tamanho</th><th className="p-2">Recuperação</th></tr></thead>
        <tbody>{(status?.files || []).map(file => <tr key={file.name} className="border-t border-slate-700"><td className="p-2 font-mono">{file.name}</td><td className="p-2">{(file.size / 1024 / 1024).toFixed(2)} MB</td><td className="p-2 flex gap-2"><button type="button" disabled={disabled} onClick={() => action('prepare', file.name)} className="bg-cyan-800 p-2 rounded disabled:opacity-40">Preparar restauração</button><button type="button" disabled={disabled || status?.prepared !== file.name} onClick={() => action('test', file.name)} className="bg-slate-700 p-2 rounded disabled:opacity-40">Testar</button></td></tr>)}</tbody>
      </table></div>
      {status?.prepared && <div className="space-y-2 text-sm text-slate-200"><p>Cópia preparada e verificada: {status.prepared}. Para restaurar, o administrador executa no servidor o comando abaixo. Ele cria um backup prévio e interrompe a API durante a recuperação.</p><pre className="overflow-x-auto bg-slate-950 p-3 rounded">python3 /var/www/nexoscrm/backend/scripts/drive-backup.py restore {status.prepared} RESTAURAR_DOUBLECRM</pre></div>}
      {status?.lastRestoreTestAt && <p className="text-sm text-emerald-300">Último teste de restauração: {new Date(status.lastRestoreTestAt).toLocaleString('pt-BR')} · {status.testedBackup}</p>}
      <p className="text-xs text-slate-400">Em outro servidor, instale PostgreSQL 15, Node.js, PM2 e rclone e configure o acesso ao Drive antes da recuperação. As dependências Node precisam ser reinstaladas. As configurações do Apache são incluídas para recuperação pelo administrador.</p>
    </div>
  </div>;
}
