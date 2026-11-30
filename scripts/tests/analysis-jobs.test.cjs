const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setImmediate: tick } = require('node:timers/promises');
const { createAnalysisJobs } = require('../../apps/api/lib/analysis-jobs.cjs');

test('responds before work completes, then exposes results only to its owner', async () => {
  const jobs = createAnalysisJobs();
  let finish;
  const id = jobs.start('tenant-A/user-A', () => new Promise(resolve => { finish = resolve; }));
  assert.deepEqual(jobs.read(id, 'tenant-A/user-A'), { status: 'running' });
  assert.equal(jobs.read(id, 'tenant-B/user-A'), null);
  assert.equal(jobs.read(id, 'tenant-A/user-B'), null);
  await tick();
  finish({ ficha: { analysisStatus: 'extracted' } });
  await tick();
  assert.equal(jobs.read(id, 'tenant-A/user-A').ficha.analysisStatus, 'extracted');
  assert.equal(jobs.read(id, 'tenant-A/user-A').status, 'done');
});
test('reports extraction failures and bounds concurrent analyses', async () => {
  const jobs = createAnalysisJobs({ maxRunning: 1 });
  const id = jobs.start('A', async () => { throw new Error('Documento inválido'); });
  assert.throws(() => jobs.start('B', async () => ({})), /andamento/);
  await tick();
  assert.deepEqual(jobs.read(id, 'A'), { status: 'error', error: 'Documento inválido' });
});
test('expires temporary results', async () => {
  let time = 0;
  const jobs = createAnalysisJobs({ now: () => time, ttl: 10 });
  const id = jobs.start('A', async () => ({ ficha: {} }));
  await tick();
  time = 11;
  assert.equal(jobs.read(id, 'A'), null);
});
