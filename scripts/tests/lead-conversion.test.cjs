const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { listLeadAccountManagers } = require('../../backend/lib/lead-account-managers.cjs');

for (const manual of [true, false]) for (const role of ['SELLER', 'USER', 'USER_B2B', 'ADMIN']) {
  test(`conversion ${manual ? 'manual' : 'automatic'} accepts eligible ${role} selected in the account-manager list`, async () => {
    let created = false;
    const prisma = {
      company: { findUnique: async () => ({ id: 'lead', name: 'Lead', clientType: 'B2B', tenantCompanyId: 'tenant', contacts: [] }), update: async () => ({}) },
      user: { findMany: async ({ where }) => {
        assert.equal(where.tenantCompanyId, 'tenant');
        assert.equal(where.accessB2B, true);
        assert.ok(where.role.in.includes(role));
        return [{ id: 'manager', name: 'Manager', opportunities: [] }];
      } },
      opportunity: { findFirst: async () => null, create: async ({ data }) => { created = true; assert.equal(data.ownerId, 'manager'); return { id: 'opp', ...data }; } },
      activity: { create: async () => ({}) },
      $transaction: async (fn) => fn(prisma),
    };
    const source = fs.readFileSync(require.resolve('../../backend/lib/leadDistribution.js'), 'utf8')
      .replace(/^import .*;\n/gm, '').replace(/export /g, '');
    const context = vm.createContext({ prisma, listLeadAccountManagers, console, Date });
    vm.runInContext(source, context);
    const result = await context.createOpportunityForLead('lead', undefined, manual ? 'manager' : null, 'Project', 'NEW_CLIENT', { id: 'admin', role: 'ADMIN', tenantCompanyId: 'tenant' });
    assert.equal(result.convertedToOpportunity, true);
    assert.equal(created, true);
  });
}
