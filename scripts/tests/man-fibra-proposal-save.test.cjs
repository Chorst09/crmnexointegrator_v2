const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

for (const file of [
  'apps/web/src/precificacao/components/calculators/InternetManCalculator.tsx',
  'apps/web/src/components/Simuladores/calculators/InternetManCalculator.tsx',
]) {
  const source = fs.readFileSync(file, 'utf8');
  const saves = source.slice(source.indexOf('    const saveProposal ='), source.indexOf('    const clearForm ='))
    .replace("await import('@/lib/proposal-id-generator')", '({ generateNewVersion: testVersionGenerator })');
  const listing = source.slice(source.indexOf('    const fetchProposals ='), source.indexOf('    }, [user]);', source.indexOf('    const fetchProposals =')) + '    }, [user]);'.length);
  function harness({ fail = false } = {}) {
    const requests = [];
    const alerts = [];
    const stored = new Map();
    const context = {
      console: { log() {}, error() {} }, React: { useCallback: fn => fn },
      user: { id: 'fabio-id', email: 'fabio.oliveira@doubletelecom.com.br', role: 'seller' },
      clientData: { name: 'Contato', companyName: 'Cliente' }, accountManagerData: { name: 'Fabio Oliveira' },
      addedProducts: [{ id: 'link', monthly: 500, setup: 100, details: { speed: 100 } }],
      proposals: [], currentProposal: null, contractTerm: 36, selectedStatus: 'Rascunho', selectedForecastTemperature: '50',
      applySalespersonDiscount: false, appliedDirectorDiscountPercentage: 0, isExistingClient: false, previousMonthlyFee: 0, proposalChanges: [],
      buildProductsForSave: products => products, applyDiscounts: amount => amount, getProposalVersion: () => 1,
      generateNextProposalId: () => 'Prop_Rede_Man/Filbra_001_v1',
      testVersionGenerator: () => 'Prop_Rede_Man/Filbra_001_v2',
      getCRMAuthHeaders: () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer crm-jwt' }),
      alert: message => alerts.push(message),
      setCurrentProposal: value => { context.currentProposal = value; },
      setViewMode: value => { context.viewMode = value; },
      setIsLoading() {},
      setProposals: value => { context.proposals = typeof value === 'function' ? value(context.proposals) : value; },
      fetch: async (url, options) => {
        requests.push({ url, ...options });
        // Reproduce the API's JWT check and metadata normalization.
        if (options.headers.Authorization !== 'Bearer crm-jwt' || fail) return { ok: false, statusText: 'Unauthorized' };
        if (options.method === 'GET') return { ok: true, json: async () => ({ success: true, data: { proposals: [...stored.values()] } }) };
        const body = JSON.parse(options.body);
        const id = options.method === 'PUT' ? url.split('/').at(-1) : `saved-${stored.size + 1}`;
        const saved = {
          id, baseId: body.base_id || body.baseId || '', version: body.version || 1,
          type: body.type || 'STANDARD', createdBy: body.createdBy || context.user.email,
          metadata: body.metadata || body,
        };
        stored.set(id, saved);
        return { ok: true, json: async () => ({ success: true, data: saved }) };
      },
    };
    vm.createContext(context);
    vm.runInContext(transformSync(`${listing}\n${saves}\nthis.save = saveProposal; this.handleSave = handleSave; this.list = fetchProposals;`, { loader: 'ts' }).code, context);
    return { context, requests, alerts, stored };
  }

  test(`${file}: Fabio cria e reencontra a proposta usando o JWT`, async () => {
    const { context, requests, alerts } = harness();
    await context.save();
    assert.equal(context.currentProposal.id, 'saved-1');
    assert.equal(context.currentProposal.createdBy, context.user.email);
    assert.equal(context.proposals.length, 1);
    assert.equal(context.proposals[0].id, 'saved-1');
    assert.equal(context.viewMode, 'search');
    assert.ok(alerts[0].includes('saved-1'));
    assert.deepEqual(requests.map(r => r.method), ['POST', 'GET']);
  });

  test(`${file}: editar preserva número, tipo, versão e dados para reabertura`, async () => {
    const { context, requests, stored } = harness();
    await context.save();
    context.addedProducts[0].monthly = 650;
    await context.handleSave();
    const saved = stored.get('saved-1');
    assert.equal(stored.size, 1);
    assert.equal(saved.baseId, 'Prop_Rede_Man/Filbra_001_v1');
    assert.equal(saved.type, 'REDE_MAN_MPLS_FIBRA');
    assert.equal(saved.version, 1);
    assert.equal(saved.metadata.products[0].monthly, 650);
    assert.equal(saved.metadata.clientData.companyName, 'Cliente');
    assert.equal(saved.metadata.accountManager.name, 'Fabio Oliveira');
    assert.equal(saved.metadata.contractPeriod, 36);
    await context.list();
    assert.equal(context.proposals.length, 1);
    assert.equal(requests.at(-2).method, 'PUT');
  });

  test(`${file}: nova versão autentica e mantém a proposta anterior`, async () => {
    const { context, requests, stored } = harness();
    await context.save();
    await context.handleSave(undefined, true);
    assert.equal(stored.size, 2);
    assert.equal(context.currentProposal.version, 2);
    assert.equal(context.currentProposal.baseId, 'Prop_Rede_Man/Filbra_001_v2');
    assert.equal(requests.at(-2).headers.Authorization, 'Bearer crm-jwt');
    assert.equal(context.proposals.length, 2);
  });

  test(`${file}: falha no salvamento mantém o formulário sem sucesso falso`, async () => {
    const { context, alerts, stored } = harness({ fail: true });
    await context.save();
    assert.equal(stored.size, 0);
    assert.equal(context.currentProposal, null);
    assert.equal(context.viewMode, undefined);
    assert.equal(context.addedProducts.length, 1);
    assert.ok(alerts.every(message => !message.includes('sucesso')));
  });
}
