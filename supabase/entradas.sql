-- ──────────────────────────────────────────────────────────────────────────────
-- Tabla: entradas_material
-- Historial de abastecimiento (ingresos al inventario).
-- Los campos de material se CONGELAN al momento del registro (patrón HYD-62).
-- Ejecutar en el editor SQL de Supabase.
-- ──────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS entradas_material (
  id                  UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  material_id         UUID          NOT NULL REFERENCES materiales(id),

  -- Campos congelados al momento del registro (HYD-62)
  codigo_material     TEXT          NOT NULL,
  nombre_material     TEXT          NOT NULL,
  unidad_medida       TEXT          NOT NULL,
  categoria           TEXT          NOT NULL,

  -- Datos del movimiento
  cantidad            INTEGER       NOT NULL CHECK (cantidad > 0),
  proveedor           TEXT,
  costo_unitario      NUMERIC(12,2),
  costo_total         NUMERIC(14,2),
  observaciones       TEXT,

  -- Auditoría de stock (congelado al momento del registro)
  existencias_antes   INTEGER       NOT NULL,
  existencias_despues INTEGER       NOT NULL,

  created_at          TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ── RLS ───────────────────────────────────────────────────────────────────────

ALTER TABLE entradas_material ENABLE ROW LEVEL SECURITY;

CREATE POLICY "autenticados_leer_entradas"
  ON entradas_material FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "autenticados_insertar_entradas"
  ON entradas_material FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- ── Índices ───────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS entradas_material_material_id_idx
  ON entradas_material (material_id);

CREATE INDEX IF NOT EXISTS entradas_material_created_at_idx
  ON entradas_material (created_at DESC);
