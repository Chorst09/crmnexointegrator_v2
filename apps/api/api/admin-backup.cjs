const express = require('express');
const fs = require('fs/promises');
const nodeFs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { Prisma } = require('@prisma/client');
const { prisma } = require('../lib/prisma.cjs');
const { requireRole } = require('../lib/auth.cjs');

const router = express.Router();

const uploadsRoot = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
const schemaPath = path.join(__dirname, '..', 'prisma', 'schema.prisma');
const migrationsPath = path.join(__dirname, '..', 'prisma', 'migrations');
const DEFAULT_UPLOAD_CONTENT_LIMIT = 100 * 1024 * 1024;

// Diretório de backups salvos em disco (lista/download/restauração via interface web).
// Em produção ICP, o volume nexos-icp-uploads está montado em /app/apps/api/uploads.
// Usamos uma subpasta 'backups' dentro dele para armazenar backups com persistência.
// Pode ser sobrescrito via NEXOS_BACKUP_DIR.
const backupDir = process.env.NEXOS_BACKUP_DIR || path.join(__dirname, '..', 'uploads', 'backups');
const restoreLogFile = process.env.NEXOS_RESTORE_LOG || path.join(backupDir, 'restore.log');
// Container Docker da aplicação e do banco (ambiente ICP). Usados para snapshot de
// segurança (pg_dump) e reinício do container após restauração. Quando o socket
// Docker não está disponível dentro do container, há fallback automático.
const appContainerName = process.env.NEXOS_CONTAINER_NAME || 'nexos-icp';
const dbContainerName = process.env.NEXOS_DB_CONTAINER || process.env.DB_HOST || 'postgresql_17';
const dbUser = process.env.DB_USER || process.env.POSTGRES_USER || 'nexos_icp';
const dbName = process.env.DB_NAME || process.env.POSTGRES_DB || 'nexos_icp';
const SAFE_BACKUP_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

const normalizeRole = (user = {}) => String(user.actualRole || user.role || '').trim().toUpperCase();
const canManageFullBackup = (user = {}) => {
  const role = normalizeRole(user);
  return role === 'MASTER' || role === 'ADMIN';
};
const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const escapeIdentifier = (value) => `"${String(value).replace(/"/g, '""')}"`;
const escapeLiteral = (value) => `'${String(value).replace(/'/g, "''")}'`;

const jsonReplacer = (_key, value) => {
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return value.toString('base64');
  return value;
};

const getUploadContentLimit = () => {
  const configured = Number(process.env.BACKUP_MAX_UPLOAD_BYTES || DEFAULT_UPLOAD_CONTENT_LIMIT);
  return Number.isFinite(configured) && configured >= 0 ? configured : DEFAULT_UPLOAD_CONTENT_LIMIT;
};

const getPrismaModels = () => {
  try {
    return (Prisma.dmmf?.datamodel?.models || []).map((model) => ({
      name: model.name,
      tableName: model.dbName || model.name,
      fields: model.fields.map((field) => ({
        name: field.name,
        kind: field.kind,
        type: field.type,
        isList: Boolean(field.isList),
        isRequired: Boolean(field.isRequired),
        isId: Boolean(field.isId),
        relationName: field.relationName || null
      }))
    }));
  } catch {
    return [];
  }
};

const listDatabaseTables = async () => {
  try {
    const tables = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name ASC
    `;

    const names = (Array.isArray(tables) ? tables : [])
      .map((row) => row.table_name || row.tableName)
      .filter(Boolean);

    if (names.length > 0) return names;
  } catch (err) {
    console.warn('[Backup] Falha ao listar tabelas via information_schema, fallback para modelos:', err.message);
  }

  // Fallback para modelos definidos no schema do Prisma
  const models = getPrismaModels();
  if (models.length > 0) {
    return models.map((m) => m.tableName);
  }

  return [
    'User', 'TenantCompany', 'Company', 'LicensePlan', 'CompanyLicense',
    'Contact', 'Product', 'Opportunity', 'OpportunityProduct', 'Activity',
    'Proposal', 'ProposalTemplate', 'ProposalItem', 'Commission', 'Region',
    'Contract', 'PreSalesRequest', 'KickoffMeeting', 'Project', 'AuditLog'
  ];
};

const readDatabaseTables = async () => {
  const tableNames = await listDatabaseTables();
  const tables = {};
  let totalRows = 0;

  for (const tableName of tableNames) {
    try {
      const rows = await prisma.$queryRawUnsafe(`SELECT * FROM ${escapeIdentifier(tableName)}`);
      const safeRows = Array.isArray(rows) ? rows : [];
      tables[tableName] = {
        count: safeRows.length,
        rows: safeRows
      };
      totalRows += safeRows.length;
    } catch (err) {
      console.warn(`[Backup Export] Aviso ao ler tabela ${tableName}:`, err.message);
      tables[tableName] = { count: 0, rows: [] };
    }
  }

  return { tableNames, tables, totalRows };
};

const summarizeDatabaseTables = async () => {
  const tableNames = await listDatabaseTables();
  const tables = [];
  let totalRows = 0;

  for (const tableName of tableNames) {
    try {
      const result = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::bigint AS count FROM ${escapeIdentifier(tableName)}`);
      const count = Number(result?.[0]?.count || 0);
      tables.push({ tableName, count });
      totalRows += count;
    } catch {
      tables.push({ tableName, count: 0 });
    }
  }

  return { tables, totalRows };
};

const fileSha256 = async (filePath) => {
  const hash = crypto.createHash('sha256');
  const data = await fs.readFile(filePath);
  hash.update(data);
  return { hash: hash.digest('hex'), data };
};

const walkUploads = async (dir, options, state) => {
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    const relativePath = path.relative(uploadsRoot, absolutePath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      await walkUploads(absolutePath, options, state);
      continue;
    }

    if (!entry.isFile()) continue;

    const stats = await fs.stat(absolutePath);
    state.totalFiles += 1;
    state.totalBytes += stats.size;

    const file = {
      path: relativePath,
      size: stats.size,
      mtime: stats.mtime.toISOString(),
      sha256: null,
      contentBase64: null
    };

    if (options.includeContents && state.includedBytes + stats.size <= options.contentLimit) {
      const { hash, data } = await fileSha256(absolutePath);
      file.sha256 = hash;
      file.contentBase64 = data.toString('base64');
      state.includedBytes += stats.size;
    } else {
      const { hash } = await fileSha256(absolutePath);
      file.sha256 = hash;
      if (options.includeContents) {
        state.omittedFiles += 1;
      }
    }

    state.files.push(file);
  }
};

const collectUploads = async ({ includeContents }) => {
  const state = {
    root: 'uploads',
    absoluteRoot: uploadsRoot,
    totalFiles: 0,
    totalBytes: 0,
    includedBytes: 0,
    omittedFiles: 0,
    files: []
  };

  await walkUploads(
    uploadsRoot,
    {
      includeContents,
      contentLimit: getUploadContentLimit()
    },
    state
  );

  return {
    root: state.root,
    totalFiles: state.totalFiles,
    totalBytes: state.totalBytes,
    includedBytes: state.includedBytes,
    omittedFiles: state.omittedFiles,
    files: state.files,
    warning: state.omittedFiles
      ? `${state.omittedFiles} arquivo(s) ficaram somente no manifesto por limite de tamanho. Ajuste BACKUP_MAX_UPLOAD_BYTES para incluir tudo.`
      : null
  };
};

const readSystemMetadata = async () => {
  const [schema, migrations] = await Promise.all([
    fs.readFile(schemaPath, 'utf8').catch(() => null),
    fs.readdir(migrationsPath, { withFileTypes: true })
      .then((entries) =>
        entries
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort()
      )
      .catch(() => [])
  ]);

  return {
    prismaSchema: schema,
    prismaMigrations: migrations,
    prismaModels: getPrismaModels()
  };
};

const normalizeBackupTables = (backup) => {
  const rawTables = backup?.database?.tables;
  if (rawTables && typeof rawTables === 'object' && !Array.isArray(rawTables)) {
    return Object.entries(rawTables).map(([tableName, payload]) => {
      const rows = Array.isArray(payload?.rows) ? payload.rows : (Array.isArray(payload) ? payload : []);
      return { tableName, rows };
    });
  }

  // Suporte a formato modular ({ modules: { users, companies, products, ... } })
  if (backup?.modules && typeof backup.modules === 'object') {
    const moduleToTable = {
      users: 'User',
      companies: 'Company',
      products: 'Product',
      opportunities: 'Opportunity',
      activities: 'Activity',
      regions: 'Region',
      priceTables: 'PriceTable',
      crossSell: 'CrossSellRule',
      upSell: 'UpSellRule',
      approvals: 'Approval'
    };

    const tables = [];
    for (const [modKey, tableName] of Object.entries(moduleToTable)) {
      const raw = backup.modules[modKey];
      let rows = [];
      if (Array.isArray(raw)) rows = raw;
      else if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.data)) rows = raw.data;
        else if (Array.isArray(raw.items)) rows = raw.items;
      }
      if (rows.length > 0) {
        tables.push({ tableName, rows });
      }
    }

    if (tables.length > 0) {
      return tables;
    }
  }

  throw new Error('Arquivo de backup inválido: tabelas do banco ou módulos não encontrados no formato esperado.');
};

const readForeignKeyDependencies = async () => {
  try {
    const rows = await prisma.$queryRaw`
      SELECT
        tc.table_name AS table_name,
        ccu.table_name AS foreign_table_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
    `;

    return (Array.isArray(rows) ? rows : [])
      .map((row) => ({
        tableName: row.table_name || row.tableName,
        dependsOn: row.foreign_table_name || row.foreignTableName
      }))
      .filter((row) => row.tableName && row.dependsOn && row.tableName !== row.dependsOn);
  } catch (err) {
    console.warn('[Backup Restore] Aviso ao ler dependências FK:', err.message);
    return [];
  }
};

const orderTablesForInsert = async (tableNames) => {
  const tableSet = new Set(tableNames);
  const dependencies = await readForeignKeyDependencies();
  const dependencyMap = new Map(tableNames.map((tableName) => [tableName, new Set()]));

  for (const dependency of dependencies) {
    if (!tableSet.has(dependency.tableName) || !tableSet.has(dependency.dependsOn)) continue;
    dependencyMap.get(dependency.tableName)?.add(dependency.dependsOn);
  }

  const ordered = [];
  const temporary = new Set();
  const permanent = new Set();

  const visit = (tableName) => {
    if (permanent.has(tableName)) return;
    if (temporary.has(tableName)) return;

    temporary.add(tableName);
    for (const dependency of dependencyMap.get(tableName) || []) {
      visit(dependency);
    }
    temporary.delete(tableName);
    permanent.add(tableName);
    ordered.push(tableName);
  };

  tableNames.forEach(visit);
  return ordered;
};

const readColumnTypes = async (tableNames) => {
  if (!Array.isArray(tableNames) || tableNames.length === 0) return new Map();

  const tableListSql = tableNames.map(escapeLiteral).join(', ');
  const result = new Map();

  try {
    const rows = await prisma.$queryRawUnsafe(`
      SELECT
        table_name AS "tableName",
        column_name AS "columnName",
        data_type AS "dataType",
        udt_schema AS "udtSchema",
        udt_name AS "udtName"
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (${tableListSql})
    `);

    for (const row of (Array.isArray(rows) ? rows : [])) {
      if (!row.tableName || !row.columnName) continue;
      if (!result.has(row.tableName)) result.set(row.tableName, new Map());
      result.get(row.tableName).set(row.columnName, {
        dataType: String(row.dataType || '').toLowerCase(),
        udtSchema: row.udtSchema || null,
        udtName: row.udtName || null
      });
    }
  } catch (err) {
    console.warn('[Backup Restore] Aviso ao obter tipos das colunas:', err.message);
  }

  return result;
};

const buildRestorePlaceholder = (index, columnType) => {
  const placeholder = `$${index}`;
  if (!columnType) return placeholder;

  const dataType = String(columnType.dataType || '').toLowerCase();
  const udtName = columnType.udtName;

  switch (dataType) {
    case 'timestamp without time zone':
      return `${placeholder}::timestamp`;
    case 'timestamp with time zone':
      return `${placeholder}::timestamptz`;
    case 'date':
      return `${placeholder}::date`;
    case 'time without time zone':
      return `${placeholder}::time`;
    case 'time with time zone':
      return `${placeholder}::timetz`;
    case 'json':
      return `${placeholder}::json`;
    case 'jsonb':
      return `${placeholder}::jsonb`;
    case 'uuid':
      return `${placeholder}::uuid`;
    case 'bytea':
      return `${placeholder}::bytea`;
    case 'bigint':
      return `${placeholder}::bigint`;
    case 'integer':
      return `${placeholder}::integer`;
    case 'smallint':
      return `${placeholder}::smallint`;
    case 'double precision':
      return `${placeholder}::double precision`;
    case 'real':
      return `${placeholder}::real`;
    case 'numeric':
      return `${placeholder}::numeric`;
    case 'boolean':
      return `${placeholder}::boolean`;
    case 'array': {
      const rawElem = udtName && udtName.startsWith('_') ? udtName.slice(1) : 'text';
      const cleanElem = rawElem.replace(/[^a-zA-Z0-9_]/g, '');
      return `${placeholder}::${cleanElem}[]`;
    }
    case 'user-defined': {
      if (udtName) {
        const cleanUdt = udtName.replace(/[^a-zA-Z0-9_]/g, '');
        return `${placeholder}::${cleanUdt}`;
      }
      return placeholder;
    }
    default:
      return placeholder;
  }
};

const normalizeRestoreValue = (value, columnType) => {
  if (value === undefined || value === null) return null;

  const dataType = String(columnType?.dataType || '').toLowerCase();

  // Se string vazia em coluna que não é texto, converter para null para evitar erro de sintaxe SQL
  if (typeof value === 'string' && value.trim() === '') {
    const isTextual = dataType === 'text' || dataType === 'character varying' || dataType === 'character';
    if (!isTextual) {
      return null;
    }
  }

  // Converter Buffer serializado
  if (value && typeof value === 'object' && value.type === 'Buffer' && Array.isArray(value.data)) {
    return Buffer.from(value.data);
  }

  // Bytea
  if (dataType === 'bytea' && typeof value === 'string') {
    return Buffer.from(value, 'base64');
  }

  // JSON e JSONB: garantir formato JSON válido sem dupla serialização
  if (dataType === 'json' || dataType === 'jsonb') {
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    if (typeof value === 'string') {
      try {
        JSON.parse(value);
        return value;
      } catch {
        return JSON.stringify(value);
      }
    }
    return JSON.stringify(value);
  }

  // Booleans
  if (dataType === 'boolean') {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 1 || value === '1') return true;
    if (value === 'false' || value === 0 || value === '0') return false;
    return Boolean(value);
  }

  // Numéricos
  if (['integer', 'bigint', 'smallint', 'numeric', 'double precision', 'real'].includes(dataType)) {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsedNum = Number(value);
      return Number.isFinite(parsedNum) ? parsedNum : null;
    }
    return null;
  }

  // Arrays (ex.: String[])
  if (dataType === 'array') {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  }

  return value;
};

const insertRows = async (_tx, tableName, rows, columnTypes = new Map()) => {
  // IMPORTANTE: não usa o tx passado — usa prisma direto para evitar que
  // um erro numa linha aborte toda a transação (erro 25P02)
  let inserted = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;

    const rawColumns = Object.keys(row);
    const columns = columnTypes.size > 0 ? rawColumns.filter((column) => columnTypes.has(column)) : rawColumns;
    if (columns.length === 0) continue;

    const placeholders = columns
      .map((column, index) => buildRestorePlaceholder(index + 1, columnTypes.get(column)))
      .join(', ');
    const columnSql = columns.map(escapeIdentifier).join(', ');
    const values = columns.map((column) => normalizeRestoreValue(row[column], columnTypes.get(column)));

    try {
      await prisma.$executeRawUnsafe(
        `INSERT INTO ${escapeIdentifier(tableName)} (${columnSql}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
        ...values
      );
      inserted += 1;
    } catch (insertErr) {
      console.warn(`[Backup Restore] Linha ignorada na tabela ${tableName}:`, insertErr.message);
      // Força reset da conexão para limpar estado aborted
      try { await prisma.$queryRawUnsafe('SELECT 1'); } catch (_) {
        await prisma.$disconnect().catch(() => {});
        await prisma.$connect().catch(() => {});
      }
    }
  }

  return inserted;
};

const restoreDatabase = async (backupTables) => {
  const currentTablesList = await listDatabaseTables();
  const currentTableMap = new Map();
  for (const t of currentTablesList) {
    currentTableMap.set(String(t).toLowerCase(), t);
  }

  const tableByName = new Map();
  const validTableNames = [];
  const skippedTables = [];

  for (const table of backupTables) {
    const matched = currentTableMap.get(String(table.tableName).toLowerCase());
    if (matched) {
      validTableNames.push(matched);
      tableByName.set(matched, table);
    } else {
      skippedTables.push(table.tableName);
    }
  }

  if (skippedTables.length > 0) {
    console.warn(`[Backup Restore] Tabelas do backup não presentes no banco e ignoradas: ${skippedTables.join(', ')}`);
  }

  if (validTableNames.length === 0) {
    throw new Error('Nenhuma tabela do arquivo de backup corresponde às tabelas existentes no banco de dados.');
  }

  const orderedTableNames = await orderTablesForInsert(validTableNames);
  const columnTypesByTable = await readColumnTypes(validTableNames);

  // Restaura usando TRUNCATE CASCADE para limpar e INSERT sem conflito.
  // nexos_icp tem SUPERUSER então TRUNCATE CASCADE funciona.
  let restoredRows = 0;
  const tables = [];

  // Limpa todas as tabelas de uma vez com CASCADE (resolve FKs automaticamente)
  try {
    const truncateList = orderedTableNames.map(escapeIdentifier).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${truncateList} CASCADE`);
    console.log(`[Backup Restore] TRUNCATE CASCADE OK para ${orderedTableNames.length} tabelas`);
  } catch (truncErr) {
    console.warn('[Backup Restore] TRUNCATE falhou, tentando DELETE por tabela:', truncErr.message);
    for (const tableName of [...orderedTableNames].reverse()) {
      await prisma.$executeRawUnsafe(`DELETE FROM ${escapeIdentifier(tableName)}`).catch(() => {});
    }
  }

  // Insere os dados na ordem correta de dependência FK
  for (const tableName of orderedTableNames) {
    const rows = tableByName.get(tableName)?.rows || [];
    if (rows.length === 0) { tables.push({ tableName, restoredRows: 0 }); continue; }
    const colTypes = columnTypesByTable.get(tableName) || new Map();
    let inserted = 0;
    let failed = 0;
    console.log(`[Backup Restore] Restaurando ${tableName} (${rows.length} linhas)...`);
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const rawCols = Object.keys(row);
      const cols = colTypes.size > 0 ? rawCols.filter(c => colTypes.has(c)) : rawCols;
      if (cols.length === 0) continue;
      const colSql = cols.map(escapeIdentifier).join(', ');
      const placeholders = cols.map((c, i) => buildRestorePlaceholder(i + 1, colTypes.get(c))).join(', ');
      const values = cols.map(c => normalizeRestoreValue(row[c], colTypes.get(c)));
      try {
        await prisma.$executeRawUnsafe(
          `INSERT INTO ${escapeIdentifier(tableName)} (${colSql}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
          ...values
        );
        inserted++;
      } catch (rowErr) {
        failed++;
        if (failed <= 3) console.warn(`[Backup Restore] ${tableName} linha ignorada:`, rowErr.message.slice(0, 120));
      }
    }
    restoredRows += inserted;
    tables.push({ tableName, restoredRows: inserted });
    console.log(`[Backup Restore] ${tableName}: ${inserted}/${rows.length} ok, ${failed} falhas`);
  }

  return { tableCount: orderedTableNames.length, totalRows: restoredRows, tables };
};

const readRestoreSessionAnchor = async (requestUser = {}) => {
  const userId = requestUser.id || requestUser.userId;
  if (!userId) return null;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        role: true,
        regionId: true,
        quota: true,
        commissionSalePercentage: true,
        commissionProject12: true,
        commissionProject24: true,
        commissionProject36: true,
        commissionProject48: true,
        commissionProject60: true,
        tenantCompanyId: true,
        accessB2B: true,
        accessB2G: true,
        accessPreSales: true,
        accessManagement: true,
        accessAutomation: true,
        permissionOverrides: true,
        isCompanyOwner: true,
        createdAt: true,
        tenantCompany: {
          select: {
            id: true,
            name: true,
            legalName: true,
            cnpj: true,
            email: true,
            phone: true,
            status: true,
            notes: true,
            accessB2B: true,
            accessB2G: true,
            accessPreSales: true,
            accessManagement: true,
            accessAutomation: true,
            createdAt: true,
            updatedAt: true
          }
        }
      }
    });

    return user ? { user, tenantCompany: user.tenantCompany || null } : null;
  } catch (err) {
    console.warn('[Backup Restore] Aviso ao ler dados da sessão atual:', err.message);
    return null;
  }
};

const ensureRestoreSessionAnchor = async (anchor) => {
  if (!anchor?.user?.email) return { preserved: false, reason: 'empty_anchor' };

  try {
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: normalizeEmail(anchor.user.email), mode: 'insensitive' } },
      select: { id: true, role: true }
    });

    if (existingUser) {
      const currentRole = normalizeRole(anchor.user);
      if ((currentRole === 'MASTER' || currentRole === 'ADMIN') && existingUser.role !== currentRole) {
        await prisma.user.update({
          where: { id: existingUser.id },
          data: { role: currentRole }
        }).catch(() => {});
      }
      return { preserved: true, reason: 'user_exists_in_backup', user: existingUser };
    }

    let tenantCompanyId = null;
    const preservedTenant = anchor.tenantCompany;

    if (anchor.user.tenantCompanyId && preservedTenant?.id) {
      const existingTenantById = await prisma.tenantCompany.findUnique({
        where: { id: preservedTenant.id },
        select: { id: true }
      }).catch(() => null);

      if (existingTenantById) {
        tenantCompanyId = existingTenantById.id;
      } else {
        let cnpj = preservedTenant.cnpj || null;
        if (cnpj) {
          const existingTenantByCnpj = await prisma.tenantCompany.findUnique({
            where: { cnpj },
            select: { id: true }
          }).catch(() => null);
          if (existingTenantByCnpj) cnpj = null;
        }

        const createdTenant = await prisma.tenantCompany.create({
          data: {
            id: preservedTenant.id,
            name: preservedTenant.name,
            legalName: preservedTenant.legalName || null,
            cnpj,
            email: preservedTenant.email || null,
            phone: preservedTenant.phone || null,
            status: preservedTenant.status || 'ACTIVE',
            notes: preservedTenant.notes || null,
            accessB2B: Boolean(preservedTenant.accessB2B),
            accessB2G: Boolean(preservedTenant.accessB2G),
            accessPreSales: Boolean(preservedTenant.accessPreSales),
            accessManagement: Boolean(preservedTenant.accessManagement),
            accessAutomation: Boolean(preservedTenant.accessAutomation),
            createdAt: preservedTenant.createdAt ? new Date(preservedTenant.createdAt) : undefined,
            updatedAt: preservedTenant.updatedAt ? new Date(preservedTenant.updatedAt) : undefined
          },
          select: { id: true }
        }).catch((err) => {
          console.warn('[Backup Restore] Aviso ao recriar TenantCompany:', err.message);
          return null;
        });

        if (createdTenant) tenantCompanyId = createdTenant.id;
      }
    }

    let regionId = null;
    if (anchor.user.regionId) {
      const existingRegion = await prisma.region.findUnique({
        where: { id: anchor.user.regionId },
        select: { id: true }
      }).catch(() => null);
      if (existingRegion) regionId = existingRegion.id;
    }

    const role = normalizeRole(anchor.user);
    const preservedUser = await prisma.user.create({
      data: {
        name: anchor.user.name,
        email: normalizeEmail(anchor.user.email),
        password: anchor.user.password,
        role: role || 'MASTER',
        regionId,
        quota: anchor.user.quota,
        commissionSalePercentage: anchor.user.commissionSalePercentage,
        commissionProject12: anchor.user.commissionProject12,
        commissionProject24: anchor.user.commissionProject24,
        commissionProject36: anchor.user.commissionProject36,
        commissionProject48: anchor.user.commissionProject48,
        commissionProject60: anchor.user.commissionProject60,
        tenantCompanyId,
        accessB2B: Boolean(anchor.user.accessB2B),
        accessB2G: Boolean(anchor.user.accessB2G),
        accessPreSales: Boolean(anchor.user.accessPreSales),
        accessManagement: Boolean(anchor.user.accessManagement),
        accessAutomation: Boolean(anchor.user.accessAutomation),
        permissionOverrides: anchor.user.permissionOverrides || {},
        isCompanyOwner: Boolean(anchor.user.isCompanyOwner),
        createdAt: anchor.user.createdAt ? new Date(anchor.user.createdAt) : undefined
      },
      select: { id: true, email: true, role: true, tenantCompanyId: true }
    });

    return {
      preserved: true,
      user: {
        id: preservedUser.id,
        email: preservedUser.email,
        role: preservedUser.role,
        tenantCompanyId: preservedUser.tenantCompanyId
      }
    };
  } catch (err) {
    console.warn('[Backup Restore] Aviso ao recriar usuário de ancoragem da sessão:', err.message);
    return { preserved: false, reason: err.message };
  }
};

const resolveSafeUploadPath = (relativePath) => {
  const cleanRelativePath = String(relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const absolutePath = path.resolve(uploadsRoot, cleanRelativePath);
  const root = path.resolve(uploadsRoot);

  if (absolutePath !== root && !absolutePath.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Caminho de upload inválido no backup: ${relativePath}`);
  }

  return absolutePath;
};

const restoreUploads = async (uploads) => {
  const files = Array.isArray(uploads?.files) ? uploads.files : [];
  let restoredFiles = 0;
  let skippedFiles = 0;
  let restoredBytes = 0;

  for (const file of files) {
    if (!file?.contentBase64) {
      skippedFiles += 1;
      continue;
    }

    try {
      const targetPath = resolveSafeUploadPath(file.path);
      const data = Buffer.from(String(file.contentBase64), 'base64');

      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, data);

      restoredFiles += 1;
      restoredBytes += data.length;
    } catch (err) {
      console.warn(`[Backup Restore] Aviso ao restaurar arquivo de upload ${file?.path}:`, err.message);
      skippedFiles += 1;
    }
  }

  return { restoredFiles, skippedFiles, restoredBytes };
};

router.use(requireRole(['ADMIN', 'MASTER']));
router.use((req, res, next) => {
  if (canManageFullBackup(req.user)) return next();
  return res.status(403).json({
    error: 'Backup completo restrito a usuários Admin ou Master.'
  });
});

// ===== Helpers para restauração via arquivos em disco =====

const formatBytes = (bytes) => {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(2)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const classifyBackupFile = (name) => {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.dump') || lower.endsWith('.backup') || lower.endsWith('.bin')) return 'dump';
  if (lower.endsWith('.sql') || lower.endsWith('.sql.gz')) return 'sql';
  return 'other';
};

// Normaliza e valida o nome do arquivo contra path traversal. Retorna apenas o basename.
const safeBackupFilename = (filename) => {
  const name = String(filename || '').trim();
  if (!name || name === '.' || name === '..') {
    throw new Error('Nome de arquivo inválido.');
  }
  if (name.includes('/') || name.includes('\\') || name.includes('\0') || name.startsWith('.')) {
    throw new Error('Nome de arquivo inválido.');
  }
  if (!SAFE_BACKUP_FILENAME_RE.test(name)) {
    throw new Error('Nome de arquivo inválido.');
  }
  const resolved = path.resolve(backupDir, name);
  const root = path.resolve(backupDir);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error('Nome de arquivo inválido.');
  }
  return name;
};

const ensureBackupDir = async () => {
  await fs.mkdir(backupDir, { recursive: true });
};

const listBackupFiles = async () => {
  await ensureBackupDir();
  let entries = [];
  try {
    entries = await fs.readdir(backupDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const type = classifyBackupFile(entry.name);
    if (type === 'other') continue;
    try {
      const stat = await fs.stat(path.join(backupDir, entry.name));
      files.push({
        name: entry.name,
        type,
        sizeBytes: stat.size,
        sizeFormatted: formatBytes(stat.size),
        createdAt: (stat.birthtime || stat.mtime).toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        restorable: type === 'json'
      });
    } catch (error) {
      console.warn(`[Backup Restore] Aviso ao stat do arquivo ${entry.name}:`, error.message);
    }
  }

  files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
  return files;
};

// Verifica se o binário `docker` está disponível e consegue falar com o daemon
// (ex.: socket Docker montado no container). Em ICP o socket normalmente não é
// exposto ao container da aplicação, então retorna false e usamos os fallbacks.
const isDockerCallable = () => new Promise((resolve) => {
  execFile('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 4000 }, (err) => {
    resolve(!err);
  });
});

// Snapshot de segurança antes de restaurar. Tenta pg_dump via docker exec; se o
// Docker não estiver disponível, gera um snapshot JSON pelo Prisma (mesmo formato
// restaurável pelo endpoint /restore). O arquivo gerado aparece em /list.
const createSafetyBackup = async () => {
  await ensureBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  if (await isDockerCallable()) {
    const dumpName = `pre-restore-safety-${stamp}.sql`;
    const dumpPath = path.join(backupDir, dumpName);
    try {
      await new Promise((resolve, reject) => {
        const out = nodeFs.createWriteStream(dumpPath);
        const child = execFile(
          'docker',
          ['exec', dbContainerName, 'pg_dump', '-U', dbUser, dbName],
          { timeout: 300000, maxBuffer: 1024 * 1024 * 1024 },
          (err) => (err ? reject(err) : resolve())
        );
        child.stdout.pipe(out);
        child.on('error', reject);
        out.on('error', reject);
        out.on('finish', () => resolve());
      });
      return { ok: true, method: 'pg_dump', name: dumpName };
    } catch (err) {
      console.warn('[Backup Restore] pg_dump via docker falhou, usando snapshot JSON:', err.message);
      await fs.unlink(dumpPath).catch(() => {});
    }
  }

  const jsonName = `pre-restore-safety-${stamp}.json`;
  const jsonPath = path.join(backupDir, jsonName);
  const [database, uploads, system] = await Promise.all([
    readDatabaseTables(),
    collectUploads({ includeContents: true }),
    readSystemMetadata()
  ]);
  const safetyBackup = {
    format: 'nexoscrm-full-system-backup',
    version: 1,
    generatedAt: new Date().toISOString(),
    generatedBy: { reason: 'safety-snapshot-before-restore' },
    database: {
      provider: 'postgresql',
      schema: 'public',
      tableCount: database.tableNames.length,
      totalRows: database.totalRows,
      tables: database.tables
    },
    uploads,
    system,
    notes: ['Snapshot de segurança gerado automaticamente antes da restauração via interface web.']
  };
  await fs.writeFile(jsonPath, JSON.stringify(safetyBackup, jsonReplacer, 2), 'utf8');
  return { ok: true, method: 'json-snapshot', name: jsonName };
};

const appendRestoreLog = (entry) => {
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry });
  return fs.appendFile(restoreLogFile, `${line}\n`, 'utf8').catch(() => {});
};

const readRestoreLog = async (limit = 200) => {
  try {
    const raw = await fs.readFile(restoreLogFile, 'utf8');
    const lines = raw.split('\n').filter((line) => line.trim());
    const selected = lines.slice(-Math.max(1, Number(limit) || 200));
    const entries = [];
    for (const line of selected) {
      try {
        entries.push(JSON.parse(line));
      } catch {
        // ignora linha corrompida
      }
    }
    return entries;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
};

// Reinicia o container da aplicação após restaurar. Em ICP (sem socket Docker),
// encerra o processo Node e o policy `--restart unless-stopped` sobe o container
// novamente com os dados restaurados. Em dev, não encerra (mantém o servidor).
const scheduleAppRestart = async () => {
  if (await isDockerCallable()) {
    try {
      await new Promise((resolve, reject) => {
        execFile('docker', ['restart', appContainerName], { timeout: 60000 }, (err) => (err ? reject(err) : resolve()));
      });
      await appendRestoreLog({ event: 'restart', method: 'docker-restart', status: 'requested' });
      return;
    } catch (err) {
      await appendRestoreLog({ event: 'restart', method: 'docker-restart', status: 'failed', error: err.message });
    }
  }

  if (process.env.NODE_ENV === 'production') {
    await appendRestoreLog({ event: 'restart', method: 'process-exit', status: 'scheduled' });
    setTimeout(() => process.exit(0), 1500);
  } else {
    await appendRestoreLog({ event: 'restart', method: 'none', status: 'skipped-dev' });
  }
};

// ===== Rotas =====

router.get('/summary', async (_req, res) => {
  try {
    const [database, uploads, system] = await Promise.all([
      summarizeDatabaseTables(),
      collectUploads({ includeContents: false }),
      readSystemMetadata()
    ]);

    res.json({
      generatedAt: new Date().toISOString(),
      database: {
        tableCount: database.tables.length,
        totalRows: database.totalRows,
        tables: database.tables
      },
      uploads: {
        totalFiles: uploads.totalFiles,
        totalBytes: uploads.totalBytes
      },
      system: {
        prismaModelCount: system.prismaModels.length,
        prismaMigrationCount: system.prismaMigrations.length
      }
    });
  } catch (error) {
    console.error('Erro ao gerar resumo do backup:', error);
    res.status(500).json({ error: error.message || 'Erro ao gerar resumo do backup completo' });
  }
});

router.use('/drive', require('./drive-backup.cjs'));

router.get('/routine-status', async (_req, res) => {
  try {
    const backupDir = process.env.NEXOS_BACKUP_DIR_ROUTINE || process.env.NEXOS_BACKUP_DIR || '/var/backups/crmnexointegrator_v2';
    const logFile = process.env.NEXOS_BACKUP_LOG || '/var/log/crmnexointegrator_v2-backup.log';
    let files = [];
    let logSnippet = '';

    try {
      const dirEntries = await fs.readdir(backupDir, { withFileTypes: true });
      for (const entry of dirEntries) {
        if (entry.isFile() && (entry.name.endsWith('.dump') || entry.name.endsWith('.sql.gz'))) {
          const filePath = path.join(backupDir, entry.name);
          const stat = await fs.stat(filePath);
          files.push({
            name: entry.name,
            sizeBytes: stat.size,
            sizeFormatted: (stat.size / (1024 * 1024)).toFixed(2) + ' MB',
            createdAt: stat.birthtime || stat.mtime,
            modifiedAt: stat.mtime
          });
        }
      }
      files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
    } catch (e) {
      // Directory may not exist in local dev
    }

    try {
      const logContent = await fs.readFile(logFile, 'utf-8');
      const lines = logContent.trim().split('\n');
      logSnippet = lines.slice(-15).join('\n');
    } catch (e) {
      logSnippet = 'Log ainda não gerado ou aguardando primeiro ciclo do cron.';
    }

    res.json({
      active: true,
      schedule: 'Diário às 02h30 (BRT -03)',
      cronExpression: '30 2 * * *',
      database: process.env.DB_NAME || process.env.POSTGRES_DB || 'nexos_icp',
      databasePort: parseInt(process.env.DB_PORT || '5432'),
      domain: process.env.PRODUCTION_DOMAIN || process.env.FRONTEND_URL || 'nexos.chorstconsult.com.br',
      retentionDays: 14,
      backupDir,
      logFile,
      backupScript: process.env.NEXOS_BACKUP_SCRIPT || '/BACKUP/backup-doublecrm.sh',
      restoreScript: process.env.NEXOS_RESTORE_SCRIPT || '/BACKUP/backup-doublecrm.sh',
      totalFiles: files.length,
      files,
      latestBackup: files[0] || null,
      lastLogSnippet: logSnippet
    });
  } catch (err) {
    console.error('Erro ao consultar status da rotina de backup:', err);
    res.status(500).json({ error: 'Erro ao consultar status da rotina de backup.' });
  }
});

// Restaura um arquivo .dump da rotina automática via pg_restore
router.post('/routine-restore', async (req, res) => {
  if (!canManageFullBackup(req.user)) {
    return res.status(403).json({ error: 'Apenas MASTER ou ADMIN podem restaurar backups.' });
  }
  const confirmation = String(req.headers['x-restore-confirmation'] || '').trim();
  if (confirmation !== 'RESTAURAR_DUMP') {
    return res.status(400).json({ error: 'Confirmação obrigatória. Envie o header x-restore-confirmation: RESTAURAR_DUMP.' });
  }
  const { filename } = req.body || {};
  if (!filename || typeof filename !== 'string') {
    return res.status(400).json({ error: 'Nome do arquivo não informado.' });
  }
  // Apenas arquivos .dump da pasta /BACKUP/
  const routineBackupDir = process.env.NEXOS_BACKUP_DIR_ROUTINE || process.env.NEXOS_BACKUP_DIR || '/BACKUP';
  const safeName = path.basename(filename);
  if (!/^[A-Za-z0-9._-]+\.dump$/.test(safeName)) {
    return res.status(400).json({ error: 'Nome de arquivo inválido. Apenas arquivos .dump são aceitos.' });
  }
  const filePath = path.join(routineBackupDir, safeName);
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    return res.status(404).json({ error: `Arquivo não encontrado: ${safeName}` });
  }

  try {
    req.setTimeout?.(0);
    res.setTimeout?.(0);

    // Cria snapshot de segurança antes de restaurar
    await appendRestoreLog({ event: 'routine_restore_start', filename: safeName, user: { id: req.user?.userId || req.user?.id, email: req.user?.email } });
    let safety = null;
    try {
      safety = await createSafetyBackup();
      await appendRestoreLog({ event: 'safety_backup', method: safety.method, name: safety.name });
    } catch (e) {
      await appendRestoreLog({ event: 'safety_backup_failed', error: e.message });
    }

    const dbContainer = process.env.NEXOS_DB_CONTAINER || 'postgresql_17';
    const dbUser = process.env.DB_USER || 'nexos_icp';
    const dbName = process.env.DB_NAME || 'nexos_icp';

    await new Promise((resolve, reject) => {
      const child = require('child_process').execFile(
        'docker',
        ['exec', '-i', dbContainer, 'pg_restore', '-U', dbUser, '-d', dbName, '--clean', '--if-exists', '--no-owner', '--no-privileges'],
        { timeout: 300000, maxBuffer: 1024 * 1024 * 512 },
        (err) => (err && err.code !== 0 ? reject(err) : resolve())
      );
      const fileStream = require('fs').createReadStream(filePath);
      fileStream.pipe(child.stdin);
      fileStream.on('error', reject);
      child.on('error', reject);
    });

    await appendRestoreLog({ event: 'routine_restore_success', filename: safeName });
    await scheduleAppRestart();

    res.json({ success: true, message: `Backup ${safeName} restaurado com sucesso. O sistema será reiniciado em instantes.`, filename: safeName, safetyBackup: safety?.name || null });
  } catch (err) {
    await appendRestoreLog({ event: 'routine_restore_error', filename: safeName, error: err.message });
    res.status(500).json({ error: `Erro ao restaurar ${safeName}: ${err.message}` });
  }
});

router.get('/export', async (req, res) => {
  try {
    req.setTimeout?.(0);
    res.setTimeout?.(0);

    const includeUploadContents = String(req.query.includeUploadContents || 'true') !== 'false';
    const generatedAt = new Date().toISOString();
    const [database, uploads, system] = await Promise.all([
      readDatabaseTables(),
      collectUploads({ includeContents: includeUploadContents }),
      readSystemMetadata()
    ]);

    const backup = {
      format: 'nexoscrm-full-system-backup',
      version: 1,
      generatedAt,
      generatedBy: {
        id: req.user?.id || req.user?.userId || null,
        name: req.user?.name || null,
        email: req.user?.email || null,
        role: req.user?.actualRole || req.user?.role || null
      },
      database: {
        provider: 'postgresql',
        schema: 'public',
        tableCount: database.tableNames.length,
        totalRows: database.totalRows,
        tables: database.tables
      },
      uploads,
      system,
      notes: [
        'Backup gerado pelo backend ativo do NexosCRM.',
        'Inclui todas as tabelas reais do schema public do PostgreSQL.',
        'Inclui manifesto dos uploads e conteúdo base64 quando dentro do limite BACKUP_MAX_UPLOAD_BYTES.'
      ]
    };

    const body = JSON.stringify(backup, jsonReplacer, 2);
    const filename = `nexoscrm-backup-completo-${generatedAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(body);
  } catch (error) {
    console.error('Erro ao exportar backup completo:', error);
    res.status(500).json({ error: error.message || 'Erro ao exportar backup completo do sistema' });
  }
});

router.get('/list', async (_req, res) => {
  try {
    const files = await listBackupFiles();
    res.json({ backupDir, totalFiles: files.length, files });
  } catch (error) {
    console.error('Erro ao listar backups:', error);
    res.status(500).json({ error: error.message || 'Erro ao listar backups disponíveis.' });
  }
});

router.get('/download/:filename', async (req, res) => {
  try {
    const filename = safeBackupFilename(req.params.filename);
    const filePath = path.join(backupDir, filename);
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return res.status(404).json({ error: 'Arquivo de backup não encontrado.' });
    }

    const type = classifyBackupFile(filename);
    const contentType = type === 'json'
      ? 'application/json; charset=utf-8'
      : type === 'sql'
        ? 'application/sql; charset=utf-8'
        : 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(stat.size));

    const stream = nodeFs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).json({ error: 'Erro ao ler arquivo de backup.' });
      else res.end();
    });
    stream.pipe(res);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Requisição de download inválida.' });
  }
});

router.post('/validate', async (req, res) => {
  try {
    const filename = safeBackupFilename(req.body?.filename);
    const filePath = path.join(backupDir, filename);
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return res.status(404).json({ valid: false, filename, error: 'Arquivo não encontrado no diretório de backups.' });
    }

    const type = classifyBackupFile(filename);
    const base = {
      filename,
      type,
      sizeBytes: stat.size,
      sizeFormatted: formatBytes(stat.size),
      modifiedAt: stat.mtime.toISOString()
    };

    if (type !== 'json') {
      return res.json({
        ...base,
        valid: stat.size > 0,
        restorable: false,
        note: 'Backups em formato dump/SQL não são restauráveis por esta interface. Use o procedimento de linha de comando na VPS.'
      });
    }

    const raw = await fs.readFile(filePath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return res.json({ ...base, valid: false, restorable: false, error: 'Arquivo JSON malformado.' });
    }

    const issues = [];
    const isFull = parsed?.format === 'nexoscrm-full-system-backup';
    const hasModules = Boolean(parsed?.modules);
    const hasTables = Boolean(parsed?.database?.tables);
    if (!isFull && !hasModules && !hasTables) {
      issues.push('Formato não reconhecido (esperado nexoscrm-full-system-backup, modules ou database.tables).');
    }

    let tableSummary = null;
    try {
      const tables = normalizeBackupTables(parsed);
      tableSummary = {
        tableCount: tables.length,
        totalRows: tables.reduce((acc, t) => acc + (Array.isArray(t.rows) ? t.rows.length : 0), 0),
        tables: tables.map((t) => ({ tableName: t.tableName, rowCount: Array.isArray(t.rows) ? t.rows.length : 0 }))
      };
    } catch (e) {
      issues.push(e.message);
    }

    const uploadsCount = Array.isArray(parsed?.uploads?.files) ? parsed.uploads.files.length : 0;
    const valid = issues.length === 0;

    return res.json({
      ...base,
      valid,
      restorable: valid,
      format: parsed?.format || null,
      generatedAt: parsed?.generatedAt || null,
      generatedBy: parsed?.generatedBy || null,
      tableSummary,
      uploadsCount,
      issues
    });
  } catch (error) {
    console.error('Erro ao validar backup:', error);
    res.status(400).json({ valid: false, error: error.message || 'Requisição de validação inválida.' });
  }
});

router.get('/restore-log', async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 200, 1000);
    const entries = await readRestoreLog(limit);
    res.json({ totalEntries: entries.length, entries });
  } catch (error) {
    console.error('Erro ao ler log de restauração:', error);
    res.status(500).json({ error: error.message || 'Erro ao ler log de restauração.' });
  }
});

router.post('/restore', async (req, res) => {
  try {
    req.setTimeout?.(0);
    res.setTimeout?.(0);

    const confirmation = String(req.headers['x-restore-confirmation'] || '').trim();
    const body = req.body;
    const isDiskMode = body && typeof body === 'object' && !Array.isArray(body)
      && typeof body.filename === 'string' && body.filename.trim() !== ''
      && !body.format && !body.modules && !body.database;

    let backup;
    let source;

    if (isDiskMode) {
      if (confirmation !== 'RESTAURAR_NEXOS') {
        return res.status(400).json({ error: 'Confirmação de restauração não informada. Envie o header x-restore-confirmation: RESTAURAR_NEXOS.' });
      }

      const filename = safeBackupFilename(body.filename);
      const filePath = path.join(backupDir, filename);
      const stat = await fs.stat(filePath).catch(() => null);
      if (!stat || !stat.isFile()) {
        return res.status(404).json({ error: 'Arquivo de backup não encontrado no diretório de backups.' });
      }
      if (classifyBackupFile(filename) !== 'json') {
        return res.status(400).json({ error: 'Apenas backups no formato JSON (nexoscrm-full-system-backup) podem ser restaurados por esta interface.' });
      }

      const raw = await fs.readFile(filePath, 'utf8');
      try {
        backup = JSON.parse(raw);
      } catch {
        return res.status(400).json({ error: 'Arquivo de backup inválido: JSON malformado.' });
      }
      source = `arquivo em disco: ${filename}`;
    } else {
      if (confirmation !== 'RESTAURAR_BACKUP_COMPLETO') {
        return res.status(400).json({ error: 'Confirmação de restauração completa não informada.' });
      }

      backup = body;
      if (!backup || typeof backup !== 'object') {
        return res.status(400).json({ error: 'Conteúdo de backup inválido ou não fornecido.' });
      }
      source = 'conteúdo enviado no corpo da requisição';
    }

    if (backup?.format !== 'nexoscrm-full-system-backup' && !backup?.modules && !backup?.database?.tables) {
      return res.status(400).json({
        error: 'Arquivo não é um backup reconhecido do NexosCRM (formato esperado: nexoscrm-full-system-backup ou backup com módulos).'
      });
    }

    let safety = null;
    if (isDiskMode) {
      await ensureBackupDir();
      await appendRestoreLog({
        event: 'restore_start',
        source,
        user: {
          id: req.user?.id || req.user?.userId || null,
          email: req.user?.email || null,
          role: req.user?.actualRole || req.user?.role || null
        }
      });

      try {
        safety = await createSafetyBackup();
        await appendRestoreLog({ event: 'safety_backup', method: safety.method, name: safety.name });
      } catch (safetyErr) {
        await appendRestoreLog({ event: 'safety_backup', status: 'failed', error: safetyErr.message });
      }
    }

    const restoreSessionAnchor = await readRestoreSessionAnchor(req.user);
    const backupTables = normalizeBackupTables(backup);
    const database = await restoreDatabase(backupTables);
    const sessionAccess = await ensureRestoreSessionAnchor(restoreSessionAnchor);
    const uploads = await restoreUploads(backup.uploads);

    if (isDiskMode) {
      await appendRestoreLog({
        event: 'restore_success',
        source,
        tableCount: database.tableCount,
        totalRows: database.totalRows,
        restoredFiles: uploads.restoredFiles
      });
      res.on('finish', () => { scheduleAppRestart(); });
    }

    res.json({
      message: 'Backup completo restaurado com sucesso',
      restoredAt: new Date().toISOString(),
      restoredBy: {
        id: req.user?.id || req.user?.userId || null,
        name: req.user?.name || null,
        email: req.user?.email || null,
        role: req.user?.actualRole || req.user?.role || null
      },
      source,
      safety,
      database,
      uploads,
      sessionAccess
    });
  } catch (error) {
    console.error('Erro ao restaurar backup completo:', error);
    await appendRestoreLog({ event: 'restore_error', error: error.message || String(error) });
    res.status(500).json({
      error: error.message || 'Erro ao restaurar backup completo do sistema',
      message: error.message
    });
  }
});

module.exports = router;
