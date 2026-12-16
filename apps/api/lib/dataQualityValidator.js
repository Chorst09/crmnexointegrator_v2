/**
 * Data Quality Validator - M05
 * 
 * Valida e sinaliza dados suspeitos sem deletar registros
 * - Datas < 2020 são marcadas como flags
 * - Oportunidades sem valor/prazo são sinalizadas
 * - Dashboard mostra alertas de dados incompletos
 */

/**
 * Verifica se uma data é suspeita (anterior a 2020)
 * @param {Date|string|null} date - Data para validar
 * @returns {boolean} true se a data é suspeita
 */
export function isSuspiciousDate(date) {
  if (!date) return false;
  
  const dateObj = date instanceof Date ? date : new Date(date);
  
  // Verificar se é uma data válida
  if (isNaN(dateObj.getTime())) return true;
  
  // Datas anteriores a 2020 são consideradas suspeitas para CRM
  const MIN_VALID_YEAR = 2020;
  return dateObj.getFullYear() < MIN_VALID_YEAR;
}

/**
 * Valida uma oportunidade e retorna flags de qualidade de dados
 * @param {Object} opportunity - Objeto da oportunidade
 * @returns {Object} Flags de qualidade: { hasIssues, issues: [] }
 */
export function validateOpportunityQuality(opportunity) {
  const issues = [];
  
  // Validar valor
  if (!opportunity.value || opportunity.value <= 0) {
    issues.push({
      field: 'value',
      severity: 'high',
      message: 'Oportunidade sem valor definido'
    });
  }
  
  // Validar data de fechamento
  if (!opportunity.expectedCloseDate) {
    issues.push({
      field: 'expectedCloseDate',
      severity: 'high',
      message: 'Oportunidade sem prazo de fechamento'
    });
  } else if (isSuspiciousDate(opportunity.expectedCloseDate)) {
    issues.push({
      field: 'expectedCloseDate',
      severity: 'medium',
      message: 'Data de fechamento suspeita (anterior a 2020)'
    });
  }
  
  // Validar data de criação
  if (opportunity.createdAt && isSuspiciousDate(opportunity.createdAt)) {
    issues.push({
      field: 'createdAt',
      severity: 'low',
      message: 'Data de criação suspeita (anterior a 2020)'
    });
  }
  
  // Validar estágio
  if (!opportunity.stage || opportunity.stage === '') {
    issues.push({
      field: 'stage',
      severity: 'medium',
      message: 'Oportunidade sem estágio definido'
    });
  }
  
  // Validar proprietário
  if (!opportunity.ownerId) {
    issues.push({
      field: 'ownerId',
      severity: 'high',
      message: 'Oportunidade sem proprietário atribuído'
    });
  }
  
  return {
    hasIssues: issues.length > 0,
    issueCount: issues.length,
    issues,
    qualityScore: Math.max(0, 100 - (issues.length * 15)) // Cada issue reduz 15 pontos
  };
}

/**
 * Valida uma empresa e retorna flags de qualidade de dados
 * @param {Object} company - Objeto da empresa
 * @returns {Object} Flags de qualidade: { hasIssues, issues: [] }
 */
export function validateCompanyQuality(company) {
  const issues = [];
  
  // Validar campos obrigatórios
  if (!company.name || company.name.trim() === '') {
    issues.push({
      field: 'name',
      severity: 'critical',
      message: 'Empresa sem nome'
    });
  }
  
  // Validar documento (CNPJ/CPF)
  if (!company.document || company.document.trim() === '') {
    issues.push({
      field: 'document',
      severity: 'high',
      message: 'Empresa sem documento (CNPJ/CPF)'
    });
  }
  
  // Validar data de entrada como lead
  if (company.leadEntryDate && isSuspiciousDate(company.leadEntryDate)) {
    issues.push({
      field: 'leadEntryDate',
      severity: 'low',
      message: 'Data de entrada como lead suspeita (anterior a 2020)'
    });
  }
  
  // Validar segmento
  if (!company.segment || company.segment.trim() === '') {
    issues.push({
      field: 'segment',
      severity: 'medium',
      message: 'Empresa sem segmento definido'
    });
  }
  
  // Validar contatos
  if (!company.contacts || company.contacts.length === 0) {
    issues.push({
      field: 'contacts',
      severity: 'high',
      message: 'Empresa sem contatos cadastrados'
    });
  }
  
  // Validar cidade/estado
  if (!company.city && !company.state) {
    issues.push({
      field: 'location',
      severity: 'medium',
      message: 'Empresa sem localização (cidade/estado)'
    });
  }
  
  return {
    hasIssues: issues.length > 0,
    issueCount: issues.length,
    issues,
    qualityScore: Math.max(0, 100 - (issues.length * 12)) // Cada issue reduz 12 pontos
  };
}

/**
 * Calcula estatísticas de qualidade de dados para um conjunto de registros
 * @param {Array} records - Array de registros para validar
 * @param {Function} validator - Função de validação (validateOpportunityQuality ou validateCompanyQuality)
 * @returns {Object} Estatísticas de qualidade
 */
export function calculateQualityStats(records, validator) {
  const stats = {
    total: records.length,
    withIssues: 0,
    withoutIssues: 0,
    totalIssues: 0,
    issuesBySeverity: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0
    },
    issuesByField: {},
    averageQualityScore: 0
  };
  
  let totalQualityScore = 0;
  
  records.forEach(record => {
    const validation = validator(record);
    
    if (validation.hasIssues) {
      stats.withIssues++;
      stats.totalIssues += validation.issueCount;
      
      validation.issues.forEach(issue => {
        // Contar por severidade
        stats.issuesBySeverity[issue.severity]++;
        
        // Contar por campo
        if (!stats.issuesByField[issue.field]) {
          stats.issuesByField[issue.field] = {
            count: 0,
            message: issue.message
          };
        }
        stats.issuesByField[issue.field].count++;
      });
    } else {
      stats.withoutIssues++;
    }
    
    totalQualityScore += validation.qualityScore;
  });
  
  stats.averageQualityScore = records.length > 0 
    ? Math.round(totalQualityScore / records.length)
    : 100;
  
  return stats;
}

/**
 * Filtra registros que devem ser removidos do pipeline ativo
 * (oportunidades sem valor ou prazo)
 * @param {Array} opportunities - Array de oportunidades
 * @returns {Object} { active: [], flagged: [] }
 */
export function filterPipelineOpportunities(opportunities) {
  const active = [];
  const flagged = [];
  
  opportunities.forEach(opp => {
    const hasValue = opp.value && opp.value > 0;
    const hasDeadline = opp.expectedCloseDate && !isSuspiciousDate(opp.expectedCloseDate);
    
    // Oportunidades sem valor OU sem prazo são removidas do pipeline ativo
    if (!hasValue || !hasDeadline) {
      flagged.push({
        ...opp,
        flagReason: !hasValue && !hasDeadline 
          ? 'Sem valor e sem prazo'
          : !hasValue 
            ? 'Sem valor definido'
            : 'Sem prazo válido'
      });
    } else {
      active.push(opp);
    }
  });
  
  return { active, flagged };
}

/**
 * Gera relatório de qualidade de dados para dashboard
 * @param {Object} prisma - Cliente Prisma
 * @param {string|null} tenantCompanyId - ID do tenant (null para MASTER)
 * @returns {Promise<Object>} Relatório de qualidade
 */
export async function generateDataQualityReport(prisma, tenantCompanyId = null) {
  const where = tenantCompanyId ? { tenantCompanyId } : {};
  
  // Buscar empresas
  const companies = await prisma.company.findMany({
    where,
    include: {
      contacts: true
    }
  });
  
  // Buscar oportunidades
  const opportunities = await prisma.opportunity.findMany({
    where: {
      company: tenantCompanyId ? { tenantCompanyId } : undefined
    }
  });
  
  // Calcular estatísticas
  const companyStats = calculateQualityStats(companies, validateCompanyQuality);
  const opportunityStats = calculateQualityStats(opportunities, validateOpportunityQuality);
  const pipelineFilter = filterPipelineOpportunities(opportunities);
  
  return {
    summary: {
      overallQualityScore: Math.round((companyStats.averageQualityScore + opportunityStats.averageQualityScore) / 2),
      companiesWithIssues: companyStats.withIssues,
      opportunitiesWithIssues: opportunityStats.withIssues,
      totalIssues: companyStats.totalIssues + opportunityStats.totalIssues,
      flaggedFromPipeline: pipelineFilter.flagged.length
    },
    companies: companyStats,
    opportunities: opportunityStats,
    pipeline: {
      active: pipelineFilter.active.length,
      flagged: pipelineFilter.flagged.length,
      flaggedList: pipelineFilter.flagged.map(opp => ({
        id: opp.id,
        title: opp.title,
        reason: opp.flagReason,
        value: opp.value,
        expectedCloseDate: opp.expectedCloseDate
      }))
    },
    recommendations: generateRecommendations(companyStats, opportunityStats, pipelineFilter)
  };
}

/**
 * Gera recomendações baseadas nos problemas encontrados
 */
function generateRecommendations(companyStats, opportunityStats, pipelineFilter) {
  const recommendations = [];
  
  // Recomendações para empresas
  if (companyStats.issuesByField.document?.count > 0) {
    recommendations.push({
      priority: 'high',
      category: 'companies',
      message: `${companyStats.issuesByField.document.count} empresas sem CNPJ/CPF cadastrado`,
      action: 'Solicitar documentação aos responsáveis'
    });
  }
  
  if (companyStats.issuesByField.contacts?.count > 0) {
    recommendations.push({
      priority: 'high',
      category: 'companies',
      message: `${companyStats.issuesByField.contacts.count} empresas sem contatos`,
      action: 'Adicionar pelo menos um contato por empresa'
    });
  }
  
  // Recomendações para oportunidades
  if (opportunityStats.issuesByField.value?.count > 0) {
    recommendations.push({
      priority: 'high',
      category: 'opportunities',
      message: `${opportunityStats.issuesByField.value.count} oportunidades sem valor`,
      action: 'Definir valor estimado baseado no histórico'
    });
  }
  
  if (opportunityStats.issuesByField.expectedCloseDate?.count > 0) {
    recommendations.push({
      priority: 'high',
      category: 'opportunities',
      message: `${opportunityStats.issuesByField.expectedCloseDate.count} oportunidades sem prazo`,
      action: 'Definir data esperada de fechamento'
    });
  }
  
  // Recomendação sobre pipeline
  if (pipelineFilter.flagged.length > 0) {
    recommendations.push({
      priority: 'critical',
      category: 'pipeline',
      message: `${pipelineFilter.flagged.length} oportunidades removidas do pipeline ativo`,
      action: 'Revisar e completar informações das oportunidades flagadas'
    });
  }
  
  return recommendations;
}
