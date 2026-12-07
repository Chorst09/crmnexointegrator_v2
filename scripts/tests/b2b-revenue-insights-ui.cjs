'use strict';
// All API requests are intercepted; this check never reads or changes live CRM records.
// Usage: node scripts/tests/b2b-dashboard-ui.cjs http://127.0.0.1:5312
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const user = { id: 'qa-master', name: 'QA local', role: 'MASTER', accessB2B: true, email: 'qa@localhost.invalid' };
const owners = [{ id: 'qa-owner-1', name: 'Silvana QA' }, { id: 'qa-owner-2', name: 'Carlos QA' }, { id: 'qa-owner-3', name: 'Ana QA' }];
const now = new Date('2026-10-14T15:00:00Z');
const year = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(now));
const future = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
const rows = Array.from({ length: 362 }, (_, index) => ({
  id: `qa-opp-${index}`, title: `Oportunidade QA ${index + 1}`, stage: index < 14 ? 'LOST' : index < 26 ? 'NEGOTIATION' : 'LEAD',
  ownerId: owners[index % 3].id, owner: owners[index % 3], company: { id: `qa-company-${index}`, name: `Empresa QA ${index}` },
  value: (index + 1) * 100, probability: index < 14 ? 0 : index < 26 ? 70 : 15,
  leadEntryDate: `${year}-03-01`, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  expectedCloseDate: index >= 14 && index < 26 ? future : null,
  actualCloseDate: index < 14 ? `${year}-04-01` : null,
  projectTower: ['Conectividade', 'Servidores', 'Segurança'][index % 3], projectClientType: index % 10 ? 'NEW_CLIENT' : 'BASE_CLIENT',
  leadSourceDetail: ['SDR', 'Gerente de Contas', 'Pré-Vendas'][index % 3]
}));

(async () => {
  const { buildB2BDashboardAnalytics } = await import('../../apps/api/lib/b2bDashboardAnalytics.js');
  rows.push({ id: 'won-revenue', title: 'Contrato teste', company: { name: 'Cliente receita' }, owner: owners[0], stage: 'WON', revenueType: 'MENSAL', monthlyRecurringValue: 100, contractPeriodMonths: 12, setupValue: 50, actualCloseDate: '2026-10-10' });
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
    const errors = [], queries = [];
    let unavailable = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(user => {
      localStorage.setItem('token', 'ui-fixture-only');
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('crm-theme', 'dark');
    }, user);
    await page.route('**/api/**', async route => {
      assert.equal(route.request().method(), 'GET', 'Dashboard must not mutate records');
      const url = new URL(route.request().url());
      let data = [];
      if (url.pathname.endsWith('/auth/me')) data = { user };
      else if (url.pathname.endsWith('/users')) data = owners;
      else if (url.pathname.endsWith('/settings')) data = {};
      else if (url.pathname.endsWith('/dashboard')) {
        queries.push(Object.fromEntries(url.searchParams));
        if (unavailable) { await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); return; }
        const ownerId = url.searchParams.get('ownerId');
        const temperature = url.searchParams.get('temperature');
        const filtered = rows.filter(row => (!ownerId || row.ownerId === ownerId) && (!temperature || (temperature === '0' ? row.probability === 0 : row.probability > Number(temperature) - 25 && row.probability <= Number(temperature))));
        data = { ...buildB2BDashboardAnalytics(filtered, { now, period: url.searchParams.get('period') }), opportunities: filtered };
      }
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    });
    await page.goto((process.argv[2] || 'http://127.0.0.1:5312') + '/dashboard-b2b');
    const region = page.getByRole('region', { name: 'Receitas recorrentes e pontuais' });
    await region.getByRole('heading', { name: 'Receitas recorrentes e pontuais', exact: true }).waitFor();
    await region.scrollIntoViewIfNeeded();
    await region.locator('.b2b-revenue__value').first().click();
    await page.getByRole('dialog').waitFor();
    assert.ok(await page.getByRole('dialog').getByText('Cliente receita', { exact: true }).isVisible());
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await region.getByRole('button', { name: 'Implantação / setup' }).click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button', { name: 'Fechar detalhamento' }).click();
    await region.getByRole('button', { name: 'Próximos 12 meses', exact: true }).click();
    await region.getByRole('button', { name: 'Tabela', exact: true }).click();
    assert.equal(await region.locator('tbody tr').count(), 12);
    const downloadPromise = page.waitForEvent('download');
    await region.getByRole('button', { name: 'Exportar CSV' }).click();
    const download = await downloadPromise;
    const csv = fs.readFileSync(await download.path(), 'utf8');
    assert.ok(csv.startsWith('\uFEFF'));
    assert.equal(csv.split('\r\n').length, 13);
    assert.ok(csv.includes('"2026-11";"100,00"'));
    assert.ok(csv.includes('"Total ganho";"Potencial ponderado"'));
    await region.getByRole('button', { name: 'Histórico', exact: true }).click();
    assert.equal(await region.locator('tbody tr').count(), 10);
    await page.setViewportSize({ width: 390, height: 844 });
    await region.scrollIntoViewIfNeeded();
    const dimensions = await region.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }));
    assert.ok(dimensions.scroll <= dimensions.width + 1, JSON.stringify(dimensions));
    await page.screenshot({ path: '/tmp/b2b-revenue-mobile.png', fullPage: true });
    await page.setViewportSize({ width: 1600, height: 1100 });
    await region.getByRole('button', { name: 'Gráfico', exact: true }).click();
    await region.scrollIntoViewIfNeeded();
    await page.screenshot({ path: '/tmp/b2b-revenue-desktop.png' });
    assert.deepEqual(errors, []);
    console.log('Revenue UI passed: details, Escape/button close, 12 months, history, CSV contents and mobile overflow.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
