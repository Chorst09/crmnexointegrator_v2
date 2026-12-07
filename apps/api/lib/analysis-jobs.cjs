'use strict';
const { randomUUID } = require('node:crypto');

// Estado temporário: os resultados salvos continuam no banco pelo fluxo existente.
function createAnalysisJobs({ now = Date.now, ttl = 30 * 60 * 1000, maxRunning = 4 } = {}) {
  const jobs = new Map();
  function cleanup() {
    for (const [id, job] of jobs) if (now() - job.createdAt > ttl) jobs.delete(id);
  }
  return {
    start(owner, work) {
      cleanup();
      const running = [...jobs.values()].filter(job => job.status === 'running');
      if (running.length >= maxRunning || running.some(job => job.owner === owner)) {
        throw new Error('Já existe uma análise em andamento. Aguarde a conclusão e tente novamente.');
      }
      const id = randomUUID();
      const job = { owner, status: 'running', createdAt: now() };
      jobs.set(id, job);
      setImmediate(async () => {
        try { job.result = await work(message => { job.message = String(message).slice(0, 240); }); job.status = 'done'; }
        catch (error) { job.error = error.message || 'Falha ao analisar os documentos.'; job.status = 'error'; }
      });
      return id;
    },
    read(id, owner) {
      cleanup();
      const job = jobs.get(id);
      if (!job || job.owner !== owner) return null;
      return { status: job.status, ...(job.message ? { message: job.message } : {}), ...(job.result || {}), ...(job.error ? { error: job.error } : {}) };
    }
  };
}
module.exports = { createAnalysisJobs };
