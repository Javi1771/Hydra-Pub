-- ─────────────────────────────────────────────────────────────────────────────
-- supabase/mark_vencidos.sql
--
-- Funciones para marcar automáticamente recibos y cooperaciones como vencidos.
-- Ejecutar manualmente en el editor SQL de Supabase para crear las funciones.
-- También se llaman programáticamente desde recibos/actions.ts al generar recibos.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Recibos ──────────────────────────────────────────────────────────────────

/**
 * Marca como 'vencido' todos los recibos 'pendiente' cuya fecha_vencimiento
 * ya pasó. Retorna el número de filas actualizadas.
 */
CREATE OR REPLACE FUNCTION mark_recibos_vencidos()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE recibos
  SET    estado     = 'vencido',
         updated_at = NOW()
  WHERE  estado           = 'pendiente'
    AND  fecha_vencimiento IS NOT NULL
    AND  fecha_vencimiento < CURRENT_DATE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- ── Cooperaciones ─────────────────────────────────────────────────────────────

/**
 * Marca como 'vencido' las cooperaciones pendientes o parciales cuya
 * fecha_fin ya pasó. No toca las 'completado' ni 'vencido'.
 */
CREATE OR REPLACE FUNCTION mark_cooperaciones_vencidas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE cooperacion_socios
  SET    estado     = 'vencido',
         updated_at = NOW()
  WHERE  estado  IN ('pendiente', 'parcial')
    AND  fecha_fin < CURRENT_DATE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- ── Grant de ejecución para el rol autenticado ────────────────────────────────

GRANT EXECUTE ON FUNCTION mark_recibos_vencidos()       TO authenticated;
GRANT EXECUTE ON FUNCTION mark_cooperaciones_vencidas() TO authenticated;
