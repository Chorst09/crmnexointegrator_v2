'use strict';

async function generateTechnicalAnalysis({ apiKey, prompt, models, searchWeb, hasDatasheet = false, fetchImpl = fetch, attemptMs = 45000, budgetMs = 180000, onProgress = () => {} }) {
  const deadline = Date.now() + budgetMs;
  const statuses = new Set();
  let hadTimeout = false;
  let searchFailureStatus = null;
  // A busca externa pode falhar separadamente da análise dos documentos.
  const attempts = models.map(model => ({ model, withSearch: searchWeb }));
  if (searchWeb) attempts.push({ model: models[0], withSearch: false });
  for (const { model, withSearch } of attempts) {
    if (withSearch && searchFailureStatus === 429) continue;
    const remaining = deadline - Date.now();
    if (remaining < 1000) break;
    onProgress(withSearch ? 'Analisando requisitos e pesquisando modelos nas fontes externas...' : 'Comparando os requisitos dos documentos...');
    try {
      const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(Math.min(attemptMs, remaining)),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt + (searchWeb && !withSearch ? '\nA BUSCA EXTERNA ESTÁ INDISPONÍVEL. Analise os requisitos do texto. Não afirme ter consultado a internet. Sem datasheet, não recomende modelos nem atribua conformidade; use NAO_INFORMADO na matriz.' : '') }] }],
          generationConfig: {
            temperature: 0.15, maxOutputTokens: 8192,
            ...(model.startsWith('gemini-2.5-flash') ? { thinkingConfig: { thinkingBudget: 0 } } : model.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
            ...(withSearch ? {} : { responseMimeType: 'application/json' })
          },
          ...(withSearch ? { tools: [{ google_search: {} }] } : {})
        })
      });
      statuses.add(response.status);
      if (!response.ok) {
        if (withSearch) searchFailureStatus = response.status;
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
      if (searchWeb && !withSearch && !hasDatasheet) {
        analysis.modelos_recomendados = [];
        analysis.aderencia_geral = {
          percentual_atendimento: 0,
          veredicto: 'TR ANALISADO — BUSCA DE MODELOS INDISPONÍVEL',
          justificativa_veredicto: 'Os requisitos foram extraídos do TR. A pesquisa externa não foi concluída; nenhum equipamento teve sua conformidade verificada.'
        };
        analysis.matriz_comparativa = analysis.matriz_comparativa.map(row => ({
          ...row, status: 'NAO_INFORMADO', especificacao_encontrada: 'Pendente de datasheet ou pesquisa externa.',
          observacao: 'Requisito extraído do TR; atendimento por equipamento ainda não verificado.'
        }));
      }
      return { analysis, sources, withSearch, searchFailureStatus };
    } catch (error) {
      if (!['AbortError', 'TimeoutError', 'TypeError', 'SyntaxError'].includes(error.name) && !error.cause) throw error;
      if (['AbortError', 'TimeoutError'].includes(error.name)) hadTimeout = true;
      // Timeout de um provedor/modelo não encerra a tarefa inteira.
    }
  }
  throw new Error(statuses.has(429) && !hadTimeout
    ? 'A IA atingiu o limite de uso. Aguarde alguns minutos e tente novamente.'
    : 'A IA não concluiu a análise dentro do prazo. Os arquivos foram lidos, mas a comparação técnica não foi concluída. Tente novamente.');
}
module.exports = { generateTechnicalAnalysis };
