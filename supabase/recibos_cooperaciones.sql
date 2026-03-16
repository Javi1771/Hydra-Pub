-- ============================================================
-- Migración: Recibos y Cooperaciones
-- Ejecutar en el editor SQL de Supabase
-- ============================================================

-- ─── 1. Extender conceptos_cargo con campos de cooperación ───────────────────

ALTER TABLE conceptos_cargo
  ADD COLUMN IF NOT EXISTS duracion_meses     INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_inicio_cobro DATE;

COMMENT ON COLUMN conceptos_cargo.duracion_meses     IS 'Solo para tipo=cooperacion. Número de meses del plan de cobro.';
COMMENT ON COLUMN conceptos_cargo.fecha_inicio_cobro IS 'Solo para tipo=cooperacion. Primer mes en que se incluye en recibos.';

-- ─── 2. Tabla recibos ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS recibos (
  id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id       UUID          NOT NULL,
  lectura_id        UUID,
  periodo           DATE          NOT NULL,           -- primer día del mes de cobro
  tipo              TEXT          NOT NULL DEFAULT 'agua',  -- 'agua' | 'cooperacion'
  fecha_emision     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  fecha_vencimiento DATE,
  total             NUMERIC(10,2) NOT NULL DEFAULT 0,
  estado            TEXT          NOT NULL DEFAULT 'pendiente',  -- pendiente/pagado/vencido/cancelado
  pagado_en         TIMESTAMPTZ,
  notas             TEXT,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recibos_contrato_id ON recibos (contrato_id);
CREATE INDEX IF NOT EXISTS idx_recibos_periodo     ON recibos (periodo);
CREATE INDEX IF NOT EXISTS idx_recibos_estado      ON recibos (estado);
-- Idempotency: only one water receipt per contrato per periodo
CREATE UNIQUE INDEX IF NOT EXISTS uq_recibos_agua_contrato_periodo
  ON recibos (contrato_id, periodo)
  WHERE tipo = 'agua';

-- ─── 3. Tabla detalle_recibo ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS detalle_recibo (
  id                        UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  recibo_id                 UUID          NOT NULL REFERENCES recibos(id) ON DELETE CASCADE,
  concepto_id               UUID,                        -- FK para trazabilidad (nullable)
  concepto_clave            TEXT          NOT NULL,      -- CONGELADO
  concepto_descripcion      TEXT          NOT NULL,      -- CONGELADO
  tipo_concepto             TEXT          NOT NULL,      -- CONGELADO
  precio_unitario_aplicado  NUMERIC(10,2) NOT NULL,      -- CONGELADO
  cantidad                  NUMERIC(10,4) NOT NULL DEFAULT 1,
  subtotal                  NUMERIC(10,2) NOT NULL,
  created_at                TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detalle_recibo_recibo_id ON detalle_recibo (recibo_id);

-- ─── 4. Tabla cooperacion_socios ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS cooperacion_socios (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  concepto_id      UUID          NOT NULL REFERENCES conceptos_cargo(id),
  contrato_id      UUID          NOT NULL,
  monto_total      NUMERIC(10,2) NOT NULL,   -- precio al momento de la asignación (CONGELADO)
  monto_facturado  NUMERIC(10,2) NOT NULL DEFAULT 0,
  monto_pagado     NUMERIC(10,2) NOT NULL DEFAULT 0,
  cuota_mensual    NUMERIC(10,2) NOT NULL,   -- monto_total / duracion_meses
  fecha_inicio     DATE          NOT NULL,
  fecha_fin        DATE          NOT NULL,
  estado           TEXT          NOT NULL DEFAULT 'pendiente',  -- pendiente/parcial/completado/vencido
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE (concepto_id, contrato_id)
);

CREATE INDEX IF NOT EXISTS idx_coop_socios_concepto_id  ON cooperacion_socios (concepto_id);
CREATE INDEX IF NOT EXISTS idx_coop_socios_contrato_id  ON cooperacion_socios (contrato_id);
CREATE INDEX IF NOT EXISTS idx_coop_socios_estado       ON cooperacion_socios (estado);

-- ─── 5. Triggers updated_at ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_recibos_updated_at
  BEFORE UPDATE ON recibos
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_cooperacion_socios_updated_at
  BEFORE UPDATE ON cooperacion_socios
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 6. Row Level Security ────────────────────────────────────────────────────

ALTER TABLE recibos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE detalle_recibo    ENABLE ROW LEVEL SECURITY;
ALTER TABLE cooperacion_socios ENABLE ROW LEVEL SECURITY;

-- Políticas: solo usuarios autenticados pueden operar
CREATE POLICY recibos_authenticated ON recibos
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY detalle_recibo_authenticated ON detalle_recibo
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY cooperacion_socios_authenticated ON cooperacion_socios
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
