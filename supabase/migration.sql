-- Migration: Registro de Socios
-- Agregar columna fuente a citizens
ALTER TABLE citizens ADD COLUMN IF NOT EXISTS fuente TEXT;

-- Crear tabla hydra_socio_data
CREATE TABLE IF NOT EXISTS hydra_socio_data (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  citizen_id UUID REFERENCES citizens(id) NOT NULL,
  rfc TEXT,
  acta_nacimiento_url TEXT,
  ine_url TEXT,
  documento_curp_url TEXT,
  huella_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Crear bucket de storage para documentos de socios
INSERT INTO storage.buckets (id, name, public)
VALUES ('documentos-socios', 'documentos-socios', false)
ON CONFLICT (id) DO NOTHING;

-- Politica para permitir uploads al bucket
CREATE POLICY "Allow uploads to documentos-socios"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'documentos-socios');

-- Politica para permitir lectura del bucket
CREATE POLICY "Allow read from documentos-socios"
ON storage.objects FOR SELECT
USING (bucket_id = 'documentos-socios');
