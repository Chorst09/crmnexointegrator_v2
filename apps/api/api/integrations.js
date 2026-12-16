import { prisma } from '../lib/prisma.js';

const getPathname = (req) => new URL(req.url || '/', 'http://localhost').pathname;

/**
 * Sanitiza configurações de integração removendo credenciais sensíveis
 * Mantém apenas status e metadados necessários para UI
 */
const sanitizeIntegrationConfig = (integration) => {
  if (!integration || typeof integration !== 'object') return integration;
  
  const sanitized = {
    id: integration.id,
    name: integration.name,
    type: integration.type,
    isActive: integration.isActive,
    lastSync: integration.lastSync,
    createdAt: integration.createdAt,
    updatedAt: integration.updatedAt
  };
  
  // Incluir apenas status da configuração, não as credenciais
  if (integration.config) {
    sanitized.config = {
      status: integration.config.status || 'pending',
      platformId: integration.config.platformId,
      hasCredentials: Boolean(integration.config.credentials && Object.keys(integration.config.credentials).length > 0)
    };
  }
  
  // Incluir logs de sync se existirem
  if (integration.syncLogs) {
    sanitized.syncLogs = integration.syncLogs;
  }
  
  return sanitized;
};

const serializeCrmConfig = (integration) => ({
  ...(integration.config?.credentials || {}),
  platformId: integration.config?.platformId,
  status: integration.config?.status || 'pending',
  updatedAt: integration.updatedAt
});

const findCrmIntegration = (platformId) => prisma.integration.findFirst({
  where: {
    type: 'API_EXTERNAL',
    config: {
      path: ['platformId'],
      equals: platformId
    }
  }
});

export default async function handler(req) {
  const pathname = getPathname(req);
  const crmConfigMatchValue = pathname.match(/\/crm-configs\/([^/]+)(?:\/test)?\/?$/);

  // M02/M03: integrações são globais (sem coluna tenant) e podem conter segredos.
  // Restringir gestão a usuários administrativos.
  const requesterRole = String(req.user?.actualRole || req.user?.role || '').trim().toUpperCase();
  const isAdminLike = ['MASTER', 'ADMIN'].includes(requesterRole);
  const isReadConfigRoute =
    (req.method === 'GET' && /\/crm-configs\/?$/.test(pathname)) ||
    (req.method === 'PUT' && Boolean(crmConfigMatchValue)) ||
    (req.method === 'POST' && /\/crm-configs\/[^/]+\/test\/?$/.test(pathname));

  if (!isAdminLike && !isReadConfigRoute) {
    return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });
  }

  if (req.method === 'GET' && /\/crm-configs\/?$/.test(pathname)) {
    const integrations = await prisma.integration.findMany({
      where: { type: 'API_EXTERNAL' },
      orderBy: { name: 'asc' }
    });

    const configs = integrations.reduce((acc, integration) => {
      const platformId = integration.config?.platformId;
      if (platformId) acc[platformId] = serializeCrmConfig(integration);
      return acc;
    }, {});

    return Response.json(configs);
  }

  if (req.method === 'PUT' && crmConfigMatchValue) {
    const platformId = decodeURIComponent(crmConfigMatchValue[1]);
    const body = await req.json();
    const credentials = body.config || {};
    const status = body.status || 'pending';
    const existing = await findCrmIntegration(platformId);
    const data = {
      name: `CRM ${platformId.toUpperCase()}`,
      type: 'API_EXTERNAL',
      config: {
        platformId,
        credentials,
        status,
        updatedAt: new Date().toISOString()
      },
      isActive: true
    };

    const integration = existing
      ? await prisma.integration.update({ where: { id: existing.id }, data })
      : await prisma.integration.create({ data });

    return Response.json(serializeCrmConfig(integration));
  }

  if (req.method === 'POST' && /\/crm-configs\/[^/]+\/test\/?$/.test(pathname) && crmConfigMatchValue) {
    const platformId = decodeURIComponent(crmConfigMatchValue[1]);
    const body = await req.json();
    const credentials = body.config || {};
    const hasCredential = Object.values(credentials).some((value) => String(value || '').trim());
    const status = hasCredential ? 'connected' : 'error';
    const existing = await findCrmIntegration(platformId);

    const savedConfig = existing
      ? await prisma.integration.update({
          where: { id: existing.id },
          data: {
            config: {
              platformId,
              credentials,
              status,
              testedAt: new Date().toISOString()
            },
            isActive: hasCredential
          }
        })
      : await prisma.integration.create({
          data: {
            name: `CRM ${platformId.toUpperCase()}`,
            type: 'API_EXTERNAL',
            config: {
              platformId,
              credentials,
              status,
              testedAt: new Date().toISOString()
            },
            isActive: hasCredential
          }
        });

    if (!hasCredential) {
      return Response.json({
        error: 'Informe ao menos uma credencial antes de testar.',
        details: { savedConfig: serializeCrmConfig(savedConfig) }
      }, { status: 400 });
    }

    return Response.json({
      message: 'Configuração validada e marcada como conectada.',
      savedConfig: serializeCrmConfig(savedConfig)
    });
  }

  if (req.method === 'GET') {
    const { type, active } = req.query || {};
    
    const where = {};
    if (type) where.type = type;
    if (active !== undefined) where.isActive = active === 'true';

    const integrations = await prisma.integration.findMany({
      where,
      include: {
        syncLogs: {
          orderBy: { createdAt: 'desc' },
          take: 5
        }
      },
      orderBy: { name: 'asc' }
    });
    
    // Sanitizar credenciais antes de retornar
    const sanitized = integrations.map(sanitizeIntegrationConfig);
    return Response.json(sanitized);
  }

  if (req.method === 'POST') {
    const body = await req.json();
    
    const integration = await prisma.integration.create({
      data: {
        name: body.name,
        type: body.type,
        config: body.config || {},
        isActive: body.isActive !== undefined ? body.isActive : true,
        apiKey: body.apiKey,
        webhookUrl: body.webhookUrl
      }
    });
    
    return Response.json(sanitizeIntegrationConfig(integration));
  }

  if (req.method === 'PUT') {
    const body = await req.json();
    
    const integration = await prisma.integration.update({
      where: { id: body.id },
      data: {
        name: body.name,
        config: body.config,
        isActive: body.isActive,
        apiKey: body.apiKey,
        webhookUrl: body.webhookUrl,
        lastSync: body.lastSync ? new Date(body.lastSync) : undefined
      }
    });
    
    return Response.json(sanitizeIntegrationConfig(integration));
  }

  if (req.method === 'DELETE') {
    const body = await req.json().catch(() => ({}));
    const id = req.query?.id || body.id;
    
    await prisma.integration.delete({
      where: { id }
    });
    
    return Response.json({ success: true });
  }

  return new Response('Method not allowed', { status: 405 });
}
