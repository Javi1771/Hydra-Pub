-- ─── Tabla: cortes_caja ────────────────────────────────────────────────────────
-- Registra el cierre de caja mensual. Solo guarda los valores ingresados
-- manualmente por el admin (efectivo físico + saldo bancario + notas).
-- Los totales de recibos se calculan en vivo desde la tabla `recibos`.
-- Un único corte por periodo (UNIQUE en periodo).

CREATE TABLE IF NOT EXISTS cortes_caja (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  periodo       DATE NOT NULL,
  fecha_corte   TIMESTAMPTZ DEFAULT NOW(),
  efectivo_caja NUMERIC(10,2),    -- efectivo físico contado por el admin
  saldo_banco   NUMERIC(10,2),    -- saldo cuenta bancaria reportado por el admin
  notas         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT cortes_caja_periodo_unique UNIQUE (periodo)
);

-- ─── RLS ──────────────────────────────────────────────────────────────────────

ALTER TABLE cortes_caja ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth" ON cortes_caja
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ─── Trigger updated_at ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_cortes_caja_updated_at
  BEFORE UPDATE ON cortes_caja
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
