-- ── Storage: bucket "contratos" ─────────────────────────────────────────────
-- Crear el bucket (público para poder mostrar URLs directamente)
INSERT INTO storage.buckets (id, name, public)
VALUES ('contratos', 'contratos', true)
ON CONFLICT (id) DO NOTHING;

-- Política: INSERT — usuarios autenticados pueden subir archivos
CREATE POLICY "Autenticados pueden subir a contratos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'contratos');

-- Política: SELECT — cualquiera puede leer (el bucket es público)
CREATE POLICY "Lectura pública de contratos"
ON storage.objects FOR SELECT
USING (bucket_id = 'contratos');

-- Política: UPDATE — usuarios autenticados pueden reemplazar archivos (upsert)
CREATE POLICY "Autenticados pueden actualizar contratos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'contratos');

-- Política: DELETE — usuarios autenticados pueden eliminar archivos
CREATE POLICY "Autenticados pueden eliminar de contratos"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'contratos');
