-- ─── Bucket: comprobantes ─────────────────────────────────────────────────────
-- Almacena comprobantes de transferencia adjuntados al cobrar recibos de agua
-- o al registrar pagos de cooperaciones mayores.
-- Público = true para que la URL del comprobante sea accesible sin token.
-- ──────────────────────────────────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'comprobantes',
  'comprobantes',
  true,
  5242880,   -- 5 MB máximo por archivo
  ARRAY['image/jpeg','image/png','image/webp','application/pdf']
)
ON CONFLICT (id) DO UPDATE
  SET public            = true,
      file_size_limit   = 5242880,
      allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','application/pdf'];

-- Política: usuarios autenticados pueden subir y leer
CREATE POLICY "auth users upload comprobantes"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'comprobantes');

CREATE POLICY "auth users read comprobantes"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'comprobantes');

-- Acceso público de lectura (para ver la URL del comprobante desde el ticket)
CREATE POLICY "public read comprobantes"
  ON storage.objects FOR SELECT
  TO anon
  USING (bucket_id = 'comprobantes');
