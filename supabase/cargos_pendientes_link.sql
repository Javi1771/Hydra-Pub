-- ============================================================
-- Migración: Vincular cargos_pendientes con detalle_recibo
-- Ejecutar en el editor SQL de Supabase UNA SOLA VEZ.
--
-- Requisito: la tabla cargos_pendientes ya existe (creada por Carlos).
-- Columnas confirmadas en cargos_pendientes:
--   id UUID PK, citizen_id UUID, monto NUMERIC, estado TEXT
-- ============================================================

-- Agregar cargo_pendiente_id en detalle_recibo para rastrear
-- exactamente qué multa fue incluida en cada línea del recibo.
ALTER TABLE detalle_recibo
  ADD COLUMN IF NOT EXISTS cargo_pendiente_id UUID
    REFERENCES cargos_pendientes(id) ON DELETE SET NULL;

COMMENT ON COLUMN detalle_recibo.cargo_pendiente_id IS
  'Referencia al cargo pendiente (multa por asamblea) que originó esta línea. '
  'Cuando el recibo se paga, se actualiza cargos_pendientes.estado = ''pagado''.';

CREATE INDEX IF NOT EXISTS idx_detalle_recibo_cargo_pendiente
  ON detalle_recibo (cargo_pendiente_id)
  WHERE cargo_pendiente_id IS NOT NULL;
