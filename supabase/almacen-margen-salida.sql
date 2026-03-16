-- Migration: Margen en salidas de almacén
-- Agrega porcentaje_margen a salidas_material para registrar qué % se aplicó al costo de compra.
-- El precio_venta_aplicado = costo_promedio_ponderado * (1 + porcentaje_margen / 100)

ALTER TABLE salidas_material
  ADD COLUMN IF NOT EXISTS porcentaje_margen NUMERIC;
