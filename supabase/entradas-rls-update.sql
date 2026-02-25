-- ──────────────────────────────────────────────────────────────────────────────
-- Fix: agregar policy UPDATE en entradas_material para que el FIFO pueda
-- decrementar cantidad_restante al registrar salidas.
-- Sin esta policy, RLS bloquea silenciosamente todas las actualizaciones.
-- Ejecutar en el editor SQL de Supabase.
-- ──────────────────────────────────────────────────────────────────────────────

CREATE POLICY "autenticados_actualizar_entradas"
  ON entradas_material FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);
