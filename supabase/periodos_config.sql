-- ── Configuración de fechas de pago por período ─────────────────────────────
-- Guarda las fechas de ventana de pago y cobros presenciales para cada mes.
-- Se usan al generar PDFs de recibos (masivo o individual) sin volver a pedir
-- los datos al usuario.

CREATE TABLE IF NOT EXISTS periodos_config (
  periodo             TEXT        PRIMARY KEY,          -- "2026-03-01"
  periodo_inicio_iso  TEXT        NOT NULL,             -- "2026-03-15"
  periodo_fin_iso     TEXT        NOT NULL,             -- "2026-03-31"
  fecha_pago_1_iso    TEXT        NOT NULL,             -- "2026-03-18"
  horarios_1          TEXT        NOT NULL,             -- "9:00-12:00 HRS"
  fecha_pago_2_iso    TEXT        NOT NULL,             -- "2026-03-25"
  horarios_2          TEXT        NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE periodos_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Autenticados pueden gestionar periodos_config"
  ON periodos_config FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- Trigger updated_at
CREATE TRIGGER set_updated_at_periodos_config
  BEFORE UPDATE ON periodos_config
  FOR EACH ROW EXECUTE FUNCTION moddatetime('updated_at');
