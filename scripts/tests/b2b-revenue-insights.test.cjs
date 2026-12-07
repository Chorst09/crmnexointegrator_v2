const test = require('node:test');
const assert = require('node:assert/strict');
const now = new Date('2026-10-14T15:00:00Z');
const row = overrides => ({ id: 'x', title: 'Contrato', company: { name: 'Cliente' }, owner: { name: 'Ana' }, stage: 'WON', revenueType: 'MENSAL', monthlyRecurringValue: 100, contractPeriodMonths: 12, setupValue: 50, actualCloseDate: '2026-09-10', ...overrides });
for (const root of ['apps/api', 'backend']) {
  const analytics = import(`../../${root}/lib/b2bDashboardAnalytics.js`);
  test(`${root}: details, monthly totals, products and monthly setup reconcile`, async () => {
    const { buildB2BDashboardAnalytics: build } = await analytics;
    const result = build([row({ actualCloseDate: '2026-10-10' }), row({ id: 'p', revenueType: 'PONTUAL', totalProductsValue: 200, setupValue: 30, actualCloseDate: '2026-10-01' })], { now, period: 'month' });
    const i = result.revenueInsights;
    assert.deepEqual(i.breakdown, { products: 200, setup: 80 });
    for (const metric of Object.keys(i.details).filter(key => Object.hasOwn(result.revenue, key))) assert.equal(i.details[metric].reduce((a, r) => a + r.amount, 0), result.revenue[metric]);
    assert.equal(i.monthly.reduce((a, r) => a + r.total, 0), result.revenue.periodRecurring + result.revenue.periodOneTime);
    assert.equal(i.details.periodRecurring[0].client, 'Cliente');
    assert.equal(i.monthly[0].potential, 0);
  });
  test(`${root}: previous period is inclusive, zero base is null and all disables comparison`, async () => {
    const { buildB2BDashboardAnalytics: build } = await analytics;
    const i = build([row({ actualCloseDate: '2026-10-10' })], { now, period: 'month' }).revenueInsights;
    assert.equal(i.comparison.start, '2026-09-17'); assert.equal(i.comparison.end, '2026-09-30');
    assert.equal(i.comparison.days, 14); assert.equal(i.comparison.metrics.activeMrr.percent, null);
    assert.equal(i.comparison.metrics.total.delta, 150);
    assert.equal(build([], { now, period: 'all' }).revenueInsights.comparison.available, false);
    const comparison = build([row()], { now, period: 'month' }).revenueInsights.comparison;
    assert.equal(comparison.metrics.activeMrr.previous, 100); assert.equal(comparison.metrics.activeMrr.delta, 0);
  });
  test(`${root}: future complete months, probability, exclusions and term end`, async () => {
    const { buildB2BDashboardAnalytics: build } = await analytics;
    const i = build([
      row({ actualCloseDate: '2026-10-31', contractPeriodMonths: 2 }),
      row({ id: 'open', stage: 'LEAD', expectedCloseDate: '2026-10-20', probability: 50, contractPeriodMonths: 2 }),
      row({ id: 'product', stage: 'LEAD', revenueType: 'PONTUAL', totalProductsValue: 200, setupValue: 20, expectedCloseDate: '2026-11-01', probability: 120 }),
      row({ stage: 'LEAD', expectedCloseDate: null }), row({ stage: 'LEAD', expectedCloseDate: '2026-10-14' }),
      row({ stage: 'LOST', expectedCloseDate: '2026-11-01', probability: 100 }), row({ actualCloseDate: null })
    ], { now }).revenueInsights;
    assert.equal(i.projection.length, 12); assert.equal(i.projectionPeriod.start, '2026-11-01'); assert.equal(i.projectionPeriod.end, '2027-10-31');
    assert.equal(i.projection[0].recurring, 100); assert.equal(i.projection[1].recurring, 0);
    assert.equal(i.projection[0].potential, 270); assert.equal(i.projection[1].potential, 0);
    assert.equal(i.projection[0].total, 100); assert.equal(i.projection[0].setup, 0);
    assert.deepEqual(i.exclusions, { undatedWins: 1, unscheduledOpen: 2 });
  });
  test(`${root}: end-of-month installments and cumulative expirations`, async () => {
    const { buildB2BDashboardAnalytics: build } = await analytics;
    const feb = build([row({ actualCloseDate: '2026-01-31', contractPeriodMonths: 2 })], { now: new Date('2026-02-28T15:00:00Z'), period: 'month' });
    assert.equal(feb.revenueInsights.monthly[0].recurring, 100);
    const result = build([row({ actualCloseDate: '2025-11-03' })], { now });
    assert.deepEqual(result.revenueInsights.expirations.bands.map(b => b.count), [1, 1, 1]);
    assert.equal(result.revenueInsights.expirations.rows[0].days, 20);
    const expired = build([row({ actualCloseDate: '2025-11-03' })], { now: new Date('2026-11-03T15:00:00Z') });
    assert.equal(expired.revenue.activeMrr, 0); assert.equal(expired.revenueInsights.expirations.rows.length, 0);
  });
}
