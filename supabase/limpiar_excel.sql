-- ═══════════════════════════════════════════════════════════════
-- Limpiar registros importados desde Excel (fuente = 'EXCEL')
-- Ejecutar en el editor SQL de Supabase
-- Orden correcto para respetar FK: medidores → contratos →
--   hydra_socio_data → citizen_roles → citizens
-- ═══════════════════════════════════════════════════════════════

BEGIN;

-- 1. Borrar medidores de contratos pertenecientes a citizens EXCEL
DELETE FROM medidores
WHERE contrato_id IN (
  SELECT co.id FROM contratos co
  JOIN citizens ci ON co.citizen_id = ci.id
  WHERE ci.fuente = 'EXCEL'
);

-- 2. Borrar contratos
DELETE FROM contratos
WHERE citizen_id IN (SELECT id FROM citizens WHERE fuente = 'EXCEL');

-- 3. Borrar hydra_socio_data
DELETE FROM hydra_socio_data
WHERE citizen_id IN (SELECT id FROM citizens WHERE fuente = 'EXCEL');

-- 4. Borrar citizen_roles
DELETE FROM citizen_roles
WHERE citizen_id IN (SELECT id FROM citizens WHERE fuente = 'EXCEL');

-- 5. Borrar citizens EXCEL
DELETE FROM citizens WHERE fuente = 'EXCEL';

COMMIT;

-- Verificar
SELECT COUNT(*) AS excel_restantes FROM citizens WHERE fuente = 'EXCEL';
