'use strict';

async function generateTechnicalAnalysis({ apiKey, prompt, models, searchWeb, fetchImpl = fetch, attemptMs = 45000, budgetMs = 180000, onProgress = () => {} }) {
  const deadline = Date.now() + budgetMs;
  let lastStatus = 503;
  // A busca externa pode falhar separadamente da análise dos documentos.
  const attempts = models.map(model => ({ model, withSearch: searchWeb }));
  if (searchWeb) attempts.push({ model: models[0], withSearch: false });
  for (const { model, withSearch } of attempts) {
    const remaining = deadline - Date.now();
    if (remaining < 1000) break;
    onProgress(withSearch ? 'Analisando requisitos e pesquisando modelos nas fontes externas...' : 'Comparando os requisitos dos documentos...');
    try {
      const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(Math.min(attemptMs, remaining)),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.15, maxOutputTokens: 8192,
            ...(model.startsWith('gemini-2.5-flash') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            ...(withSearch ? {} : { responseMimeType: 'application/json' })
          },
          ...(withSearch ? { tools: [{ google_search: {} }] } : {})
        })
      });
      lastStatus = response.status;
      if (!response.ok) {
        await response.body?.cancel();
        if ([401, 403].includes(response.status)) throw new Error('A chave de IA não autorizou a análise. Verifique a configuração da integração.');
        continue;
      }
      const data = await response.json();
      const candidate = data?.candidates?.[0];
      const raw = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('') || '';
      const first = raw.indexOf('{'), last = raw.lastIndexOf('}');
      if (first < 0 || last <= first || candidate.finishReason === 'MAX_TOKENS') continue;
      let analysis;
      try { analysis = JSON.parse(raw.slice(first, last + 1)); } catch { continue; }
      if (!analysis?.resumo_tr || !analysis?.aderencia_geral || !Array.isArray(analysis.matriz_comparativa)) continue;
      const sources = (candidate.groundingMetadata?.groundingChunks || []).flatMap(chunk => chunk.web?.uri ? [{ title: chunk.web.title || chunk.web.uri, url: chunk.web.uri }] : []);
      return { analysis, sources, withSearch };
    } catch (error) {
      if (!['AbortError', 'TimeoutError', 'TypeError', 'SyntaxError'].includes(error.name) && !error.cause) throw error;
      // Timeout de um provedor/modelo não encerra a tarefa inteira.
    }
  }
  throw new Error(lastStatus === 429
    ? 'A IA atingiu o limite de uso. Aguarde alguns minutos e tente novamente.'
    : 'A IA não concluiu a análise dentro do prazo. Os arquivos foram lidos, mas a comparação técnica não foi concluída. Tente novamente.');
}
module.exports = { generateTechnicalAnalysis };
