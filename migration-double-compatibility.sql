-- ============================================================
-- Migration: Compatibilizar double.chorstconsult.com.br
-- Data: 2026-12-10
-- Objetivo: Sincronizar banco doublecrm com schema Prisma atual
-- ============================================================

-- 1. Criar enum ProposalType se não existe
DO $$ BEGIN
  CREATE TYPE "ProposalType" AS ENUM ('COMMERCIAL', 'TECHNICAL');
EXCEPTION 
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Adicionar/converter coluna type na ProposalTemplate
DO $$ 
BEGIN
  -- Se a coluna não existe, adiciona
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'ProposalTemplate' AND column_name = 'type'
  ) THEN
    ALTER TABLE "ProposalTemplate" 
      ADD COLUMN "type" "ProposalType" DEFAULT 'COMMERCIAL';
  ELSE
    -- Se existe como TEXT, converte para enum
    IF EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'ProposalTemplate' 
        AND column_name = 'type' 
        AND data_type = 'text'
    ) THEN
      -- Remove default temporariamente
      ALTER TABLE "ProposalTemplate" ALTER COLUMN "type" DROP DEFAULT;
      
      -- Atualiza valores inválidos
      UPDATE "ProposalTemplate" 
      SET "type" = 'COMMERCIAL' 
      WHERE "type" IS NULL OR "type" NOT IN ('COMMERCIAL', 'TECHNICAL');
      
      -- Converte tipo
      ALTER TABLE "ProposalTemplate" 
        ALTER COLUMN "type" TYPE "ProposalType" 
        USING "type"::"ProposalType";
      
      -- Restaura default
      ALTER TABLE "ProposalTemplate" 
        ALTER COLUMN "type" SET DEFAULT 'COMMERCIAL';
    END IF;
  END IF;
END $$;

-- 3. Adicionar coluna modalidade_nome em simulator_licitacao (se necessário)
ALTER TABLE simulator_licitacao 
  ADD COLUMN IF NOT EXISTS modalidade_nome TEXT;

-- 4. Verificar resultado
SELECT 
  'ProposalType enum criado' as status,
  (SELECT COUNT(*) FROM pg_type WHERE typname = 'ProposalType') as enum_exists;

SELECT 
  'Coluna type configurada' as status,
  column_name, 
  data_type,
  udt_name
FROM information_schema.columns 
WHERE table_name = 'ProposalTemplate' AND column_name = 'type';

-- ============================================================
-- FIM DA MIGRATION
-- ============================================================
