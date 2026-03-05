-- ============================================================
-- ÉPICA 5: GOBERNANZA COMUNITARIA
-- Tablas: asambleas, asistencia_asamblea, cargos_pendientes
-- Ejecutar en: Supabase SQL Editor
-- ============================================================

-- 1. TABLA PRINCIPAL DE ASAMBLEAS
-- ============================================================
CREATE TABLE IF NOT EXISTS asambleas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo       TEXT NOT NULL,
  descripcion  TEXT,
  fecha_hora   TIMESTAMPTZ NOT NULL,
  lugar        TEXT NOT NULL,
  monto_multa  NUMERIC(10,2) NOT NULL DEFAULT 0,
  estado       TEXT NOT NULL DEFAULT 'programada'
               CHECK (estado IN ('programada', 'en_curso', 'cerrada', 'cancelada')),
  creado_por   UUID REFERENCES usuarios_hydra(id_usuario_hydra),
  notificados  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TABLA DE ASISTENCIA (un registro por socio por asamblea)
-- ============================================================
CREATE TABLE IF NOT EXISTS asistencia_asamblea (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asamblea_id    UUID NOT NULL REFERENCES asambleas(id) ON DELETE CASCADE,
  citizen_id     UUID NOT NULL,
  estado         TEXT NOT NULL DEFAULT 'ausente'
                 CHECK (estado IN ('presente', 'ausente', 'justificado')),
  hora_registro  TIMESTAMPTZ,
  registrado_por UUID REFERENCES usuarios_hydra(id_usuario_hydra),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(asamblea_id, citizen_id)
);

-- 3. TABLA DE CARGOS PENDIENTES (puente con Épica 4 - facturación)
-- ============================================================
-- Al cerrar una asamblea, los socios ausentes generan un cargo aquí.
-- El motor de facturación (HYD-40) los recoge al generar el recibo mensual.
-- Precio congelado (HYD-19): se copia clave, descripcion y monto al momento del cierre.
CREATE TABLE IF NOT EXISTS cargos_pendientes (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id            UUID NOT NULL,
  concepto_id           UUID REFERENCES conceptos_cargo(id),
  concepto_clave        TEXT NOT NULL,         -- CONGELADO al momento del cierre
  concepto_descripcion  TEXT NOT NULL,         -- CONGELADO al momento del cierre
  monto                 NUMERIC(10,2) NOT NULL, -- CONGELADO al momento del cierre
  motivo                TEXT NOT NULL,
  asamblea_id           UUID REFERENCES asambleas(id),
  estado                TEXT NOT NULL DEFAULT 'pendiente'
                        CHECK (estado IN ('pendiente', 'aplicado', 'cancelado')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ÍNDICES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_asistencia_asamblea_id ON asistencia_asamblea(asamblea_id);
CREATE INDEX IF NOT EXISTS idx_asistencia_citizen_id  ON asistencia_asamblea(citizen_id);
CREATE INDEX IF NOT EXISTS idx_cargos_citizen_id      ON cargos_pendientes(citizen_id);
CREATE INDEX IF NOT EXISTS idx_cargos_estado          ON cargos_pendientes(estado);
CREATE INDEX IF NOT EXISTS idx_asambleas_estado       ON asambleas(estado);

-- 5. ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE asambleas            ENABLE ROW LEVEL SECURITY;
ALTER TABLE asistencia_asamblea  ENABLE ROW LEVEL SECURITY;
ALTER TABLE cargos_pendientes    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated full access asambleas"
  ON asambleas FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "authenticated full access asistencia"
  ON asistencia_asamblea FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "authenticated full access cargos"
  ON cargos_pendientes FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- 6. TRIGGERS updated_at
-- ============================================================
-- Requiere extensión moddatetime (ya activa si usas Supabase estándar)
CREATE TRIGGER set_updated_at_asambleas
  BEFORE UPDATE ON asambleas
  FOR EACH ROW EXECUTE FUNCTION moddatetime(updated_at);

CREATE TRIGGER set_updated_at_cargos
  BEFORE UPDATE ON cargos_pendientes
  FOR EACH ROW EXECUTE FUNCTION moddatetime(updated_at);

-- ============================================================
-- NOTA: Antes de usar cerrarAsamblea(), asegúrate de tener
-- en conceptos_cargo un registro con clave = 'MULTA-ASAMBLEA'
-- Ejemplo:
-- INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
-- VALUES ('MULTA-ASAMBLEA', 'Multa por Inasistencia a Asamblea', 'multa', 0, true)
-- ON CONFLICT (clave) DO NOTHING;
-- ============================================================
