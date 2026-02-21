-- ============================================================
-- HYD-32 | HU-04: Capturas de Lecturas de Medidor
-- Ejecutar en el editor SQL de Supabase
--
-- IDEMPOTENTE: se puede ejecutar varias veces sin error.
-- ============================================================

-- Función de updated_at (idempotente)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ─── 1. Extender la tabla existente `medidores` ───────────────────────────────

ALTER TABLE medidores
  ADD COLUMN IF NOT EXISTS updated_at           TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS ultima_lectura        NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ultima_lectura_fecha  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS activo                BOOLEAN NOT NULL DEFAULT TRUE;

-- Inicializar ultima_lectura desde lectura_inicial para medidores ya registrados
UPDATE medidores
SET ultima_lectura = CAST(lectura_inicial AS NUMERIC)
WHERE CAST(ultima_lectura AS NUMERIC) = 0
  AND lectura_inicial IS NOT NULL
  AND CAST(lectura_inicial AS NUMERIC) > 0;

-- Trigger updated_at en medidores
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'update_medidores_updated_at'
  ) THEN
    CREATE TRIGGER update_medidores_updated_at
      BEFORE UPDATE ON medidores
      FOR EACH ROW
      EXECUTE PROCEDURE update_updated_at_column();
  END IF;
END $$;

-- RLS medidores
ALTER TABLE medidores ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'medidores' AND policyname = 'Authenticated users can view medidores') THEN
    CREATE POLICY "Authenticated users can view medidores" ON medidores FOR SELECT TO authenticated USING (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'medidores' AND policyname = 'Authenticated users can insert medidores') THEN
    CREATE POLICY "Authenticated users can insert medidores" ON medidores FOR INSERT TO authenticated WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'medidores' AND policyname = 'Authenticated users can update medidores') THEN
    CREATE POLICY "Authenticated users can update medidores" ON medidores FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ─── 2. Tabla de lecturas ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS lecturas (
  id               UUID           DEFAULT gen_random_uuid() PRIMARY KEY,
  medidor_id       UUID           NOT NULL REFERENCES medidores(id),
  lectura_anterior NUMERIC(12, 2) NOT NULL,
  lectura_actual   NUMERIC(12, 2) NOT NULL,
  consumo          NUMERIC(12, 2) NOT NULL,
  fecha_hora       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  estado           TEXT           NOT NULL DEFAULT 'sincronizado'
                     CHECK (estado IN ('pendiente', 'sincronizado', 'error')),
  foto_url         TEXT,
  observacion      TEXT,
  operador_id      UUID           REFERENCES auth.users(id),
  metodo_captura   TEXT           NOT NULL DEFAULT 'manual'
                     CHECK (metodo_captura IN ('manual', 'geolocalizacion')),
  error_mensaje    TEXT,
  created_at       TIMESTAMPTZ    DEFAULT NOW() NOT NULL
);

-- Índice para consultas eficientes: lecturas de un medidor por fecha
CREATE INDEX IF NOT EXISTS idx_lecturas_medidor_fecha ON lecturas(medidor_id, fecha_hora DESC);

ALTER TABLE lecturas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lecturas' AND policyname = 'Authenticated users can view lecturas') THEN
    CREATE POLICY "Authenticated users can view lecturas" ON lecturas FOR SELECT TO authenticated USING (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lecturas' AND policyname = 'Authenticated users can insert lecturas') THEN
    CREATE POLICY "Authenticated users can insert lecturas" ON lecturas FOR INSERT TO authenticated WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lecturas' AND policyname = 'Authenticated users can update lecturas') THEN
    CREATE POLICY "Authenticated users can update lecturas" ON lecturas FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ─── 3. Trigger: actualizar ultima_lectura en medidores tras cada INSERT ───────

CREATE OR REPLACE FUNCTION sync_ultima_lectura()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE medidores
  SET
    ultima_lectura       = NEW.lectura_actual,
    ultima_lectura_fecha = NEW.fecha_hora,
    updated_at           = NOW()
  WHERE id = NEW.medidor_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_sync_ultima_lectura') THEN
    CREATE TRIGGER trigger_sync_ultima_lectura
      AFTER INSERT ON lecturas
      FOR EACH ROW
      EXECUTE PROCEDURE sync_ultima_lectura();
  END IF;
END $$;

-- ─── 4. Storage bucket para fotos ────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public)
VALUES ('lecturas-fotos', 'lecturas-fotos', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Authenticated can upload lecturas fotos') THEN
    CREATE POLICY "Authenticated can upload lecturas fotos"
      ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'lecturas-fotos');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Public can view lecturas fotos') THEN
    CREATE POLICY "Public can view lecturas fotos"
      ON storage.objects FOR SELECT USING (bucket_id = 'lecturas-fotos');
  END IF;
END $$;
