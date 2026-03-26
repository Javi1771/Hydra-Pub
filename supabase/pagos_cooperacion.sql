-- ─── pagos_cooperacion ────────────────────────────────────────────────────────
-- Historial de pagos individuales para cooperaciones mayores (≥ $1,000).
-- Permite pagos parciales: cada fila es un pago real con su monto y comprobante.
-- Cada pago genera su propio recibo (tipo='cooperacion', estado='pagado')
-- que se usa como ticket de comprobante.
-- ──────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS pagos_cooperacion (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperacion_socio_id UUID        NOT NULL REFERENCES cooperacion_socios(id) ON DELETE CASCADE,
  recibo_id            UUID        REFERENCES recibos(id),
  monto                NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  metodo_pago          TEXT        NOT NULL DEFAULT 'efectivo',
  comprobante_url      TEXT,
  notas                TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pagos_cooperacion_socio_id
  ON pagos_cooperacion(cooperacion_socio_id);

CREATE INDEX IF NOT EXISTS idx_pagos_cooperacion_recibo_id
  ON pagos_cooperacion(recibo_id)
  WHERE recibo_id IS NOT NULL;

ALTER TABLE pagos_cooperacion ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth users can manage pagos_cooperacion"
  ON pagos_cooperacion
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
