-- ============================================================
-- Módulo: Almacén / Inventario de Materiales
-- HYD-57 a HYD-66
-- Ejecutar en el editor SQL de Supabase
-- ============================================================

-- ── Tabla: materiales ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS materiales (
  id            UUID      DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo        TEXT      UNIQUE NOT NULL,
  nombre        TEXT      NOT NULL,
  descripcion   TEXT,
  categoria     TEXT      NOT NULL
    CHECK (categoria IN ('tuberia','conexiones','valvulas','herramientas','medidores','accesorios')),
  unidad_medida TEXT      NOT NULL
    CHECK (unidad_medida IN ('pieza','metro','kilogramo','litro','caja','paquete')),
  ubicacion     TEXT,
  proveedor     TEXT,
  existencias   INTEGER   NOT NULL DEFAULT 0  CHECK (existencias  >= 0),
  stock_minimo  INTEGER   NOT NULL DEFAULT 0  CHECK (stock_minimo >= 0),
  stock_maximo  INTEGER   NOT NULL DEFAULT 0  CHECK (stock_maximo >= 0),
  activo        BOOLEAN   NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_materiales_codigo     ON materiales(codigo);
CREATE INDEX IF NOT EXISTS idx_materiales_categoria  ON materiales(categoria);
CREATE INDEX IF NOT EXISTS idx_materiales_activo     ON materiales(activo);
CREATE INDEX IF NOT EXISTS idx_materiales_nombre     ON materiales(nombre);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION set_materiales_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER materiales_updated_at
  BEFORE UPDATE ON materiales
  FOR EACH ROW EXECUTE FUNCTION set_materiales_updated_at();

-- RLS
ALTER TABLE materiales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados gestionan materiales"
  ON materiales FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);


-- ── Tabla: salidas_material ────────────────────────────────────────────────────
-- HYD-62: Los campos de material se CONGELAN al momento de la salida,
-- igual que detalle_recibo congela el precio (HYD-19).

CREATE TABLE IF NOT EXISTS salidas_material (
  id                    UUID      DEFAULT gen_random_uuid() PRIMARY KEY,
  -- FK para trazabilidad (no usar para leer nombre/unidad en UI)
  material_id           UUID      NOT NULL REFERENCES materiales(id),
  -- Campos congelados al momento de la salida
  codigo_material       TEXT      NOT NULL,
  nombre_material       TEXT      NOT NULL,
  unidad_medida         TEXT      NOT NULL,
  categoria             TEXT      NOT NULL,
  -- Datos de la salida
  cantidad              INTEGER   NOT NULL CHECK (cantidad > 0),
  motivo                TEXT      NOT NULL
    CHECK (motivo IN ('reparacion_fuga','mantenimiento','instalacion_nueva','reemplazo_equipo','emergencia','obra_proyecto')),
  solicitante           TEXT      NOT NULL,
  orden_trabajo         TEXT      NOT NULL,
  observaciones         TEXT,
  -- Snapshot de existencias (congelado) para auditoría
  existencias_antes     INTEGER   NOT NULL,
  existencias_despues   INTEGER   NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_salidas_material_id  ON salidas_material(material_id);
CREATE INDEX IF NOT EXISTS idx_salidas_created_at   ON salidas_material(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_salidas_motivo        ON salidas_material(motivo);
CREATE INDEX IF NOT EXISTS idx_salidas_solicitante   ON salidas_material(solicitante);

-- RLS
ALTER TABLE salidas_material ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados gestionan salidas_material"
  ON salidas_material FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
