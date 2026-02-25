-- supabase/almacen-precio-venta.sql
-- Ejecutar en el SQL Editor de Supabase
-- Agrega soporte para precio de venta en entradas y tipo de salida (venta / uso comunitario)

-- ── 1. Nuevas columnas en entradas_material ───────────────────────────────────

-- precio_venta: precio de venta acordado al registrar la entrada.
ALTER TABLE entradas_material
  ADD COLUMN IF NOT EXISTS precio_venta NUMERIC(12,2);

-- cantidad_restante: cuántas unidades de este lote quedan disponibles.
-- Se descuenta con FIFO cada vez que se registra una salida atribuida a este proveedor.
ALTER TABLE entradas_material
  ADD COLUMN IF NOT EXISTS cantidad_restante INTEGER NOT NULL DEFAULT 0;

-- Inicializar para registros existentes (antes de esta migración no se rastreaba por lote)
UPDATE entradas_material
  SET cantidad_restante = cantidad
  WHERE cantidad_restante = 0;

ALTER TABLE entradas_material
  ADD CONSTRAINT IF NOT EXISTS entradas_cantidad_restante_check
  CHECK (cantidad_restante >= 0);

COMMENT ON COLUMN entradas_material.precio_venta IS
  'Precio de venta unitario acordado al registrar la entrada (al costo o con margen del 10%). '
  'Se congela en la salida si el tipo es "venta".';

-- ── 2. Tipo de salida y trazabilidad en salidas_material ─────────────────────
-- tipo_salida: distingue entre venta cobrada y uso sin costo para la comunidad.
-- proveedor_origen: de cuál proveedor se atribuye la salida (trazabilidad).
-- precio_venta_aplicado: precio unitario congelado al momento de la venta.

ALTER TABLE salidas_material
  ADD COLUMN IF NOT EXISTS tipo_salida TEXT NOT NULL DEFAULT 'uso_comunitario'
    CHECK (tipo_salida IN ('venta', 'uso_comunitario')),
  ADD COLUMN IF NOT EXISTS proveedor_origen TEXT,
  ADD COLUMN IF NOT EXISTS precio_venta_aplicado NUMERIC(12,2),
  -- Desglose de cuántas unidades se tomaron de cada proveedor (puede ser mixto)
  ADD COLUMN IF NOT EXISTS detalle_por_proveedor JSONB;

COMMENT ON COLUMN salidas_material.tipo_salida IS
  '"venta" = se cobra al precio de venta registrado; '
  '"uso_comunitario" = sin cobro, para mantenimiento o mejora de la comunidad.';

COMMENT ON COLUMN salidas_material.proveedor_origen IS
  'Proveedor al que se atribuye la salida para trazabilidad de costos.';

COMMENT ON COLUMN salidas_material.precio_venta_aplicado IS
  'Precio de venta unitario congelado al momento de la salida (aplica solo para ventas).';

COMMENT ON COLUMN salidas_material.detalle_por_proveedor IS
  'Array JSON: [{proveedor, cantidad}]. Permite salidas mixtas de múltiples proveedores.';

-- ── 3. Ampliar CHECK constraint de motivo para incluir venta_directa ──────────
-- El constraint original en almacen.sql sólo listaba los 6 motivos operativos.
-- "venta_directa" se agrega como motivo para salidas de tipo venta.

ALTER TABLE salidas_material
  DROP CONSTRAINT IF EXISTS salidas_material_motivo_check;

ALTER TABLE salidas_material
  ADD CONSTRAINT salidas_material_motivo_check
  CHECK (motivo IN (
    'reparacion_fuga', 'mantenimiento', 'instalacion_nueva',
    'reemplazo_equipo', 'emergencia', 'obra_proyecto', 'venta_directa'
  ));
