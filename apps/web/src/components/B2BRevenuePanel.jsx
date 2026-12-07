import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download } from 'lucide-react';
import B2BRevenueCards from './B2BRevenueCards';
import DashboardAdvancedChart from './DashboardAdvancedChart';

const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
const date = value => value ? value.slice(0, 10).split('-').reverse().join('/') : '—';
const EMPTY_INSIGHTS = {};
const fields = ['recurring', 'products', 'setup', 'total', 'potential'];
const headings = ['Recorrente', 'Produtos', 'Setup', 'Total ganho', 'Potencial ponderado'];
function exportCsv(rows, horizon) {
  const content = [['Mês', ...headings], ...rows.map(row => [row.month, ...fields.map(field => Number(row[field] || 0).toFixed(2).replace('.', ','))])];
  const csv = '\uFEFF' + content.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a'); link.href = url; link.download = `receitas-b2b-${horizon}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function RevenueDetails({ detail, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const keydown = event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const items = dialog.current.querySelectorAll('button, [href], [tabindex="0"]');
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown, true);
    return () => { document.removeEventListener('keydown', keydown, true); document.body.style.overflow = oldOverflow; previous?.focus(); };
  }, [onClose]);
  return createPortal(<div className="b2b-revenue__overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="b2b-revenue__dialog" role="dialog" aria-modal="true" aria-labelledby="revenue-detail-title" tabIndex={-1} ref={dialog}>
      <header><h3 id="revenue-detail-title">{detail.title}</h3><button type="button" onClick={onClose} aria-label="Fechar detalhamento"><X size={20} /></button></header>
      <div className="b2b-revenue__scroll" tabIndex={0} aria-label="Registros do indicador"><table><thead><tr>{['Cliente', 'Oportunidade', 'Responsável', 'Mensalidade', 'Vigência / previsão', 'Contribuição'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{detail.rows.map((row, index) => <tr key={`${row.id}-${index}`}><td>{row.client}</td><td>{row.number ? `#${row.number} · ` : ''}{row.title || 'Sem título'}</td><td>{row.owner}</td><td>{money(row.monthly)}</td><td>{date(row.start)}{row.end && ` a ${date(row.end)} (fim exclusivo)`}{row.expected && <small>Previsão: {date(row.expected)}</small>}{row.days != null && <small>Vence em {row.days} dias</small>}</td><td>{money(row.amount)}</td></tr>)}</tbody>
        <tfoot><tr><th colSpan={5}>Total</th><td>{money(detail.rows.reduce((total, row) => total + row.amount, 0))}</td></tr></tfoot></table>
        {!detail.rows.length && <p>Nenhuma oportunidade contribui para este indicador.</p>}
      </div>
    </div>
  </div>, document.body);
}
export default function B2BRevenuePanel({ revenue = {}, insights = EMPTY_INSIGHTS, historyLabel }) {
  const [horizon, setHorizon] = useState('history');
  const [view, setView] = useState('chart');
  const [detail, setDetail] = useState(null);
  // A filter refresh invalidates any detail opened from the previous response.
  useEffect(() => setDetail(null), [insights]);
  const rows = (horizon === 'history' ? insights.monthly : insights.projection) || [];
  const totals = Object.fromEntries(fields.map(field => [field, rows.reduce((total, row) => total + (row[field] || 0), 0)]));
  const openDetail = (title, entries) => setDetail({ title, rows: entries });
  const comparison = insights.comparison;
  return <div className="b2b-revenue b2b-revenue-panel">
    <B2BRevenueCards revenue={revenue} insights={insights} historyLabel={historyLabel} onDetail={openDetail} />
    <p className="b2b-revenue__note">{comparison?.available ? `Comparação com ${date(comparison.start)} a ${date(comparison.end)} (${comparison.days} dias). MRR compara as posições no fim dos intervalos.` : 'Comparação indisponível para todo o histórico.'}</p>
    <div className="b2b-revenue__breakdown">{[['Produtos', 'products', 'periodProducts'], ['Implantação / setup', 'setup', 'periodSetup']].map(([label, field, metric]) => <button type="button" key={field} onClick={() => openDetail(label, insights.details?.[metric] || [])}>{label}<strong>{money(insights.breakdown?.[field])}</strong></button>)}</div>
    <section className="b2b-revenue__renewals" aria-label="Vigências a vencer"><h3>Renovações · faixas cumulativas</h3><p>Contratos vigentes com término nos próximos dias. Não somar as faixas.</p><div>{(insights.expirations?.bands || []).map(band => <button type="button" key={band.days} onClick={() => openDetail(`Vencimentos em até ${band.days} dias`, (insights.expirations?.rows || []).filter(row => row.days <= band.days))}><span>Até {band.days} dias · {band.count} contrato(s)</span><strong>{money(band.monthlyRevenue)} de MRR</strong></button>)}</div></section>
    <div className="b2b-revenue__controls"><div role="group" aria-label="Horizonte">{[['history', 'Histórico'], ['projection', 'Próximos 12 meses']].map(([value, label]) => <button type="button" key={value} aria-pressed={horizon === value} onClick={() => setHorizon(value)}>{label}</button>)}</div><div role="group" aria-label="Visualização">{[['chart', 'Gráfico'], ['table', 'Tabela']].map(([value, label]) => <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}<button type="button" onClick={() => exportCsv(rows, horizon)}><Download size={14} /> Exportar CSV</button></div></div>
    <p className="b2b-revenue__note">{horizon === 'projection' ? `${date(insights.projectionPeriod?.start)} a ${date(insights.projectionPeriod?.end)} · Sem renovação automática. ${insights.exclusions?.unscheduledOpen || 0} oportunidades sem previsão futura excluídas.` : `Vendas ganhas · ${historyLabel}`}</p>
    {view === 'table' ? <div className="b2b-revenue__scroll" tabIndex={0} aria-label="Receitas mensais"><table><caption>Receitas mensais · {horizon === 'history' ? historyLabel : 'próximos 12 meses'}</caption><thead><tr><th>Mês</th>{headings.map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.month}><th scope="row">{row.label}</th>{fields.map(field => <td key={field}>{money(row[field])}</td>)}</tr>)}</tbody><tfoot><tr><th>Total</th>{fields.map(field => <td key={field}>{money(totals[field])}</td>)}</tr></tfoot></table></div> : <DashboardAdvancedChart title={horizon === 'history' ? 'Evolução das Receitas' : 'Projeção das Receitas'} type="bar" height={280}
      data={{ labels: rows.map(row => row.label), datasets: [
        ...[['recurring', 'Recorrente', '#18c8df'], ['products', 'Produtos', '#f97316'], ['setup', 'Setup', '#eab308']].map(([field, label, color]) => ({ label, data: rows.map(row => row[field]), backgroundColor: color, stack: 'won' })),
        ...(horizon === 'projection' ? [{ label: 'Potencial ponderado', data: rows.map(row => row.potential), backgroundColor: '#8b5cf6', stack: 'potential' }] : [])
      ] }} customOptions={{ scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { callback: value => money(value) } } }, plugins: { tooltip: { callbacks: { label: context => `${context.dataset.label}: ${money(context.parsed.y)}` } } } }} isEmpty={!rows.some(row => row.total || row.potential)} emptyMessage="Nenhuma receita projetada neste horizonte." />}
    <p className="b2b-revenue__note">Total ganho exclui o potencial ponderado. Projeções comerciais; não representam pagamentos recebidos. Vigências derivam do cadastro atual das oportunidades.</p>
    {detail && <RevenueDetails detail={detail} onClose={() => setDetail(null)} />}
  </div>;
}
