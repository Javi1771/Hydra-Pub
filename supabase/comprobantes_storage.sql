-- ============================================================
-- supabase/comprobantes_storage.sql
--
-- 1. Agrega columna comprobante_url a tablas de pagos
-- 2. Instrucciones para crear el bucket 'comprobantes' en Storage
-- ============================================================

-- ── 1. Columnas en tablas existentes ─────────────────────────────────────────

-- Recibos: guarda la URL del comprobante adjunto cuando el admin marca como pagado
ALTER TABLE recibos
  ADD COLUMN IF NOT EXISTS comprobante_url TEXT;

-- Comprobantes de pago (registro de pagos del otro sistema): URL del archivo adjunto
ALTER TABLE comprobantes_pago
  ADD COLUMN IF NOT EXISTS comprobante_url TEXT;

-- ── 2. Bucket 'comprobantes' ──────────────────────────────────────────────────
-- Ejecuta estos pasos en el Dashboard de Supabase > Storage:
--
--   1. Ir a Storage > New bucket
--   2. Nombre: comprobantes
--   3. Public bucket: ACTIVADO (para URLs públicas directas)
--   4. Guardar
--
-- O bien usando el SDK en la consola de Supabase SQL:
-- (Solo disponible si usas Supabase Management API, no SQL Editor)
--
-- Alternativa: crear el bucket manualmente y agregar las políticas de abajo.

-- ── 3. RLS Policies para el bucket 'comprobantes' ────────────────────────────
-- Estas se ejecutan en el SQL Editor de Supabase:

-- Permitir a usuarios autenticados subir archivos
CREATE POLICY "Authenticated users can upload comprobantes"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'comprobantes');

-- Permitir lectura pública (el bucket ya es público, pero esto lo confirma vía RLS)
CREATE POLICY "Public can read comprobantes"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'comprobantes');

-- Permitir a usuarios autenticados actualizar/reemplazar sus archivos
CREATE POLICY "Authenticated users can update comprobantes"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'comprobantes');
