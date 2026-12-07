// Calendar arithmetic stays in UTC; range.end is São Paulo's current business day.
const DAY = 86400000;
const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
const key = date => date.toISOString().slice(0, 10);
const monthStart = (date, offset = 0) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
export const installmentDate = (date, offset) => {
  const start = monthStart(date, offset);
  const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), Math.min(date.getUTCDate(), last)));
};
const sum = rows => round(rows.reduce((total, row) => total + row.amount, 0));
const inside = (date, range) => date && date >= range.start && date <= range.end;
const detail = (row, amount, start = row.__closed) => ({
  id: row.id, number: row.number, title: row.title || '', client: row.company?.name || 'Não informado',
  owner: row.owner?.name || 'Não informado', monthly: round(row.__monthlyValue), months: row.__months,
  start: start ? key(start) : null, end: start && row.__monthly ? key(installmentDate(start, row.__months)) : null,
  expected: row.__expected ? key(row.__expected) : null, amount: round(amount)
});
function summarize(rows, range) {
  const details = { activeMrr: [], periodRecurring: [], periodOneTime: [], recurringPipelineMonthly: [], recurringPipelineTotal: [], oneTimePipeline: [], periodProducts: [], periodSetup: [] };
  for (const row of rows) {
    if (!['WON', 'LOST'].includes(row.stage)) {
      const start = row.__expected;
      if (row.__monthly) {
        details.recurringPipelineMonthly.push(detail(row, row.__monthlyValue, start));
        details.recurringPipelineTotal.push(detail(row, row.__monthlyValue * row.__months, start));
      } else details.oneTimePipeline.push(detail(row, row.__value, start));
    }
    if (row.stage !== 'WON' || !row.__closed || row.__closed > range.end) continue;
    if (row.__monthly) {
      if (range.end < installmentDate(row.__closed, row.__months)) details.activeMrr.push(detail(row, row.__monthlyValue));
      let amount = 0;
      for (let i = 0; i < row.__months; i++) {
        const due = installmentDate(row.__closed, i);
        if (due > range.end) break;
        if (inside(due, range)) amount += row.__monthlyValue;
      }
      if (amount) details.periodRecurring.push(detail(row, amount));
    }
    if (inside(row.__closed, range)) {
      const products = row.__monthly ? 0 : row.__value - row.__setup;
      if (products) details.periodProducts.push(detail(row, products));
      if (row.__setup) details.periodSetup.push(detail(row, row.__setup));
      if (products + row.__setup) details.periodOneTime.push(detail(row, products + row.__setup));
    }
  }
  return { details, values: Object.fromEntries(Object.entries(details).map(([name, entries]) => [name, sum(entries)])) };
}
function monthlyRows(rows, range, future = false) {
  const buckets = new Map();
  for (let cursor = monthStart(range.start); cursor <= range.end; cursor = monthStart(cursor, 1)) {
    const month = key(cursor).slice(0, 7);
    buckets.set(month, { month, label: new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(cursor), recurring: 0, products: 0, setup: 0, potential: 0, total: 0 });
  }
  const add = (date, field, amount) => {
    if (inside(date, range)) buckets.get(key(date).slice(0, 7))[field] += amount;
  };
  for (const row of rows) {
    const open = !['WON', 'LOST'].includes(row.stage);
    const potential = future && open && row.__expected && row.__expected > range.today;
    if (row.stage !== 'WON' && !potential) continue;
    const start = potential ? row.__expected : row.__closed;
    if (!start) continue;
    const weight = potential ? row.__probability / 100 : 1;
    if (row.__monthly) {
      for (let i = 0; i < row.__months; i++) {
        const due = installmentDate(start, i);
        if (due > range.end) break;
        add(due, potential ? 'potential' : 'recurring', row.__monthlyValue * weight);
      }
    }
    if (!future || potential) {
      if (!row.__monthly) add(start, potential ? 'potential' : 'products', (row.__value - row.__setup) * weight);
      add(start, potential ? 'potential' : 'setup', row.__setup * weight);
    }
  }
  return [...buckets.values()].map(row => ({ ...row, recurring: round(row.recurring), products: round(row.products), setup: round(row.setup), potential: round(row.potential), total: round(row.recurring + row.products + row.setup) }));
}
export function buildB2BRevenueInsights(rows, range, period) {
  const current = summarize(rows, range);
  const days = Math.round((range.end - range.start) / DAY) + 1;
  const previousRange = { start: new Date(range.start.getTime() - days * DAY), end: new Date(range.start.getTime() - DAY) };
  const previous = summarize(rows, previousRange).values;
  const metrics = {};
  for (const name of ['activeMrr', 'periodRecurring', 'periodOneTime', 'total']) {
    const value = name === 'total' ? current.values.periodRecurring + current.values.periodOneTime : current.values[name];
    const base = name === 'total' ? previous.periodRecurring + previous.periodOneTime : previous[name];
    metrics[name] = { current: round(value), previous: round(base), delta: round(value - base), percent: base ? round((value - base) / base * 100) : null };
  }
  const projectionRange = { start: monthStart(range.end, 1), end: new Date(monthStart(range.end, 13).getTime() - DAY), today: range.end };
  const expirations = rows.filter(row => row.stage === 'WON' && row.__monthly && row.__closed && row.__closed <= range.end)
    .map(row => ({ ...detail(row, row.__monthlyValue), days: Math.round((installmentDate(row.__closed, row.__months) - range.end) / DAY) }))
    .filter(row => row.days > 0 && row.days <= 90).sort((a, b) => a.days - b.days);
  return {
    comparison: { available: period !== 'all', start: key(previousRange.start), end: key(previousRange.end), days, metrics },
    breakdown: { products: current.values.periodProducts, setup: current.values.periodSetup }, details: current.details,
    monthly: monthlyRows(rows, range), projection: monthlyRows(rows, projectionRange, true),
    projectionPeriod: { start: key(projectionRange.start), end: key(projectionRange.end) },
    expirations: { rows: expirations, bands: [30, 60, 90].map(days => { const items = expirations.filter(row => row.days <= days); return { days, count: items.length, monthlyRevenue: sum(items) }; }) },
    exclusions: { undatedWins: rows.filter(row => row.stage === 'WON' && !row.__closed).length, unscheduledOpen: rows.filter(row => !['WON', 'LOST'].includes(row.stage) && (!row.__expected || row.__expected <= range.end)).length }
  };
}
