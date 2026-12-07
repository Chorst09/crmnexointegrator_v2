const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateTechnicalAnalysis } = require('../../apps/api/lib/technical-ai.cjs');
const analysis = { resumo_tr: { titulo_objeto: 'Servidor' }, aderencia_geral: { percentual_atendimento: 0 }, matriz_comparativa: [] };
const success = () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(analysis) }] }, groundingMetadata: { groundingChunks: [{ web: { title: 'Fabricante', uri: 'https://example.org/spec' } }] } }] });
const options = { apiKey: 'test-only', prompt: 'TR público de teste', models: ['gemini-2.5-flash', 'fallback'], searchWeb: true };

test('a cancelled model request retries another model instead of aborting the TR job', async () => {
  let calls = 0;
  const result = await generateTechnicalAnalysis({ ...options, fetchImpl: async () => {
    if (++calls === 1) throw new DOMException('This operation was aborted', 'AbortError');
    return success();
  } });
  assert.equal(calls, 2);
  assert.deepEqual(result.analysis, analysis);
  assert.equal(result.withSearch, true);
  assert.equal(result.sources.length, 1);
});
test('external search failure may fall back to document analysis without claiming internet verification', async () => {
  const result = await generateTechnicalAnalysis({ ...options, models: ['gemini-2.5-flash'], fetchImpl: async (_url, init) => {
    return JSON.parse(init.body).tools ? new Response('', { status: 400 }) : success();
  } });
  assert.equal(result.withSearch, false);
});
test('all timeouts produce a meaningful failure and never a fake completed analysis', async () => {
  await assert.rejects(generateTechnicalAnalysis({ ...options, fetchImpl: async () => { throw new DOMException('Timeout', 'TimeoutError'); } }), /comparação técnica não foi concluída/);
});
test('an unauthorized key fails immediately without exposing the key or provider payload', async () => {
  let calls = 0;
  await assert.rejects(generateTechnicalAnalysis({ ...options, fetchImpl: async () => { calls++; return new Response('sensitive provider details', { status: 403 }); } }), /chave de IA/);
  assert.equal(calls, 1);
});
test('truncated JSON is retried rather than displayed as a completed report', async () => {
  let calls = 0;
  const result = await generateTechnicalAnalysis({ ...options, fetchImpl: async () => ++calls === 1
    ? Response.json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"resumo_tr":' }] } }] })
    : success() });
  assert.equal(calls, 2);
  assert.deepEqual(result.analysis, analysis);
});

test('search quota falls back promptly and never labels an unverified model as compliant', async () => {
  let calls = 0;
  const result = await generateTechnicalAnalysis({ ...options, fetchImpl: async (_url, init) => {
    calls++;
    if (JSON.parse(init.body).tools) return new Response('', { status: 429 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      ...analysis, modelos_recomendados: [{ modelo: 'Não verificado' }],
      matriz_comparativa: [{ requisito_tr: 'Memória ECC', status: 'ATENDE_100' }]
    }) }] } }] });
  } });
  assert.equal(calls, 2);
  assert.equal(result.searchFailureStatus, 429);
  assert.equal(result.withSearch, false);
  assert.deepEqual(result.analysis.modelos_recomendados, []);
  assert.equal(result.analysis.aderencia_geral.percentual_atendimento, 0);
  assert.equal(result.analysis.matriz_comparativa[0].status, 'NAO_INFORMADO');
  assert.equal(result.analysis.matriz_comparativa[0].requisito_tr, 'Memória ECC');
});

test('quota failure remains explicit even if a later endpoint returns 404', async () => {
  await assert.rejects(generateTechnicalAnalysis({ ...options, fetchImpl: async (_url, init) =>
    new Response('', { status: JSON.parse(init.body).tools ? 429 : 404 }) }), /limite de uso/);
});
