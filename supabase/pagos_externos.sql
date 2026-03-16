-- ============================================================
-- Migración: Método de Pago, Comprobantes y API Keys
-- Ejecutar DESPUÉS de recibos_cooperaciones.sql
-- ============================================================

-- ─── 1. Método de pago en recibos ────────────────────────────────────────────

ALTER TABLE recibos
  ADD COLUMN IF NOT EXISTS metodo_pago TEXT;   -- efectivo | tarjeta | transferencia | externo

COMMENT ON COLUMN recibos.metodo_pago IS 'Forma de pago: efectivo, tarjeta, transferencia, externo (procesador externo como Stripe)';

-- ─── 2. Tabla comprobantes_pago ───────────────────────────────────────────────
-- Almacena las pruebas de pago que llegan desde el sistema externo.
-- Los integradores guardan aquí el payload del procesador de pagos (Stripe, etc.)
-- antes de que Hydra marque el recibo como pagado.

CREATE TABLE IF NOT EXISTS comprobantes_pago (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  recibo_id             UUID          REFERENCES recibos(id) ON DELETE SET NULL,
  cooperacion_socio_id  UUID          REFERENCES cooperacion_socios(id) ON DELETE SET NULL,
  monto                 NUMERIC(10,2) NOT NULL,
  metodo_pago           TEXT          NOT NULL,       -- tarjeta | transferencia | efectivo | externo
  referencia_externa    TEXT,                          -- ID del procesador (payment_intent, txn_id, etc.)
  datos_pago            JSONB,                         -- Payload completo del procesador
  estado                TEXT          NOT NULL DEFAULT 'pendiente',  -- pendiente | confirmado | rechazado
  procesado_en          TIMESTAMPTZ,
  notas                 TEXT,
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT check_referencia_recibo CHECK (recibo_id IS NOT NULL OR cooperacion_socio_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_comprobantes_recibo_id            ON comprobantes_pago (recibo_id);
CREATE INDEX IF NOT EXISTS idx_comprobantes_cooperacion_socio_id ON comprobantes_pago (cooperacion_socio_id);
CREATE INDEX IF NOT EXISTS idx_comprobantes_referencia_externa   ON comprobantes_pago (referencia_externa);
CREATE INDEX IF NOT EXISTS idx_comprobantes_estado               ON comprobantes_pago (estado);

CREATE TRIGGER trg_comprobantes_updated_at
  BEFORE UPDATE ON comprobantes_pago
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 3. Tabla api_keys ───────────────────────────────────────────────────────
-- Gestiona las claves de acceso para el sistema externo de notificaciones.
-- La clave en texto plano NUNCA se almacena; solo su hash SHA-256.
-- Al crear una clave: SELECT encode(digest('tu-clave-secreta', 'sha256'), 'hex');

CREATE TABLE IF NOT EXISTS api_keys (
  id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       TEXT          NOT NULL,           -- descripción del sistema que usa la clave
  key_hash     TEXT          NOT NULL UNIQUE,    -- SHA-256 de la API key
  permisos     TEXT[]        NOT NULL DEFAULT ARRAY['read'],  -- read | write
  activo       BOOLEAN       NOT NULL DEFAULT true,
  ultimo_uso   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ─── 4. RLS ──────────────────────────────────────────────────────────────────

ALTER TABLE comprobantes_pago ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys          ENABLE ROW LEVEL SECURITY;

CREATE POLICY comprobantes_authenticated ON comprobantes_pago
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- api_keys: solo service_role puede leer (las API routes usan service_role)
CREATE POLICY api_keys_service_role ON api_keys
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ─── 5. Insertar la primera API key ──────────────────────────────────────────
-- Key de ejemplo para el sistema externo: 'hydra-api-key-changeme-2026'
-- Reemplazar en producción con una clave segura y actualizar HYDRA_API_KEY en .env.local
-- Hash SHA-256 de 'hydra-api-key-changeme-2026':
INSERT INTO api_keys (nombre, key_hash, permisos)
VALUES (
  'Sistema Externo Notificaciones v1',
  encode(digest('hydra-api-key-changeme-2026', 'sha256'), 'hex'),
  ARRAY['read', 'write']
)
ON CONFLICT (key_hash) DO NOTHING;
