-- ============================================================
-- DATOS DE TESTING — Recibos, Cooperaciones y Lecturas
-- Versión 2 — Ejecutar en el editor SQL de Supabase
-- ============================================================
--
-- Genera 10 escenarios de prueba usando los primeros 5 contratos
-- activos que encuentre en la BD:
--
--   Contrato 1 → 4 meses de agua sin pagar (Oct 25 – Ene 26)
--                con mora acumulándose mes a mes
--   Contrato 2 → Nov 2025 vencido + Dic 2025 pendiente + Feb 2026 pagado
--                (historial mixto)
--   Contrato 3 → Feb 2026 pendiente + cooperación pequeña parcial
--                (cooperación < $1,000 embebida en recibo agua)
--   Contrato 4 → Cooperación grande ($5,000) vencida sin un solo pago
--   Contrato 5 → Cooperación grande ($3,000) con 2 pagos parciales
--                ($1,000 efectivo Sep 25 + $500 transferencia Nov 25)
--   Contrato 4 → (Esc6)  Cooperación $2,400 vencida + multa FIJA
--                         $400/mes × 7 meses = $2,800 → total $5,200
--   Contrato 5 → (Esc7)  Cooperación $4,800 vencida + multa INCREMENTAL
--                         $200 base, 3 meses: $200+$400+$600=$1,200 → total $6,000
--   Contrato 1 → (Esc8)  Cooperación $2,000 vencida + multa ÚNICA
--                         $500 fijo una sola vez sin importar meses → total $2,500
--
-- Tipos de multa soportados (campo tipo_multa en conceptos_cargo):
--   unica       → precio fijo, se cobra una sola vez sin importar el tiempo
--   fija        → mismo monto cada mes  → total = base × meses_retraso
--   incremental → crece cada mes        → total = base × n×(n+1)/2
--
-- TODOS los registros tienen "[TEST]" en notas/observacion para limpiarlos fácil.
-- LIMPIEZA: volver a ejecutar este script (el bloque DO al inicio borra todo lo de [TEST]).
-- ============================================================


-- ============================================================
-- BLOQUE 0: LIMPIEZA GLOBAL
-- Elimina registros de [TEST] anteriores + registros con nombres
-- incorrectos que puedan haber quedado de ejecuciones manuales.
-- ============================================================

DO $$
BEGIN
  -- 1. Pagos de cooperación vinculados a recibos [TEST] o a conceptos con nombre incorrecto
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pagos_cooperacion') THEN
    DELETE FROM pagos_cooperacion
    WHERE recibo_id IN (
      SELECT id FROM recibos WHERE notas ILIKE '%[TEST]%'
    );
    -- Limpiar también pagos ligados a conceptos con nombres de prueba incorrectos
    DELETE FROM pagos_cooperacion
    WHERE cooperacion_socio_id IN (
      SELECT cs.id
      FROM cooperacion_socios cs
      JOIN conceptos_cargo cc ON cc.id = cs.concepto_id
      WHERE cc.descripcion ILIKE '%[TEST]%'
         OR cc.clave       ILIKE '%-TEST%'
         OR cc.descripcion ILIKE '%nueva PC%'
         OR cc.descripcion ILIKE '%PC para%'
         OR cc.descripcion ILIKE '%Team Trinium%'
    );
  END IF;

  -- 2. Registros de cooperacion_socios ligados a conceptos de prueba
  --    Incluye los nuevos conceptos COOP-FIJA-TEST, COOP-INCR-TEST, COOP-UNICA-TEST,
  --    MULTA-COOP-FIJA-TEST, MULTA-COOP-INCR-TEST, MULTA-COOP-UNIC-TEST
  DELETE FROM cooperacion_socios
  WHERE concepto_id IN (
    SELECT id FROM conceptos_cargo
    WHERE clave       ILIKE '%-TEST%'
       OR descripcion ILIKE '%[TEST]%'
       OR descripcion ILIKE '%nueva PC%'
       OR descripcion ILIKE '%PC para%'
       OR descripcion ILIKE '%Team Trinium%'
  );

  -- 3. Recibos [TEST] (CASCADE borra detalle_recibo asociado)
  DELETE FROM recibos
  WHERE notas ILIKE '%[TEST]%';

  -- 4. Recibos con detalles de nombres incorrectos (ej. "PC Team Trinium")
  DELETE FROM recibos
  WHERE id IN (
    SELECT DISTINCT recibo_id
    FROM detalle_recibo
    WHERE concepto_descripcion ILIKE '%nueva PC%'
       OR concepto_descripcion ILIKE '%PC para%'
       OR concepto_descripcion ILIKE '%Team Trinium%'
  );

  -- 5. Conceptos de prueba
  DELETE FROM conceptos_cargo
  WHERE clave       ILIKE '%-TEST%'
     OR descripcion ILIKE '%[TEST]%'
     OR descripcion ILIKE '%nueva PC%'
     OR descripcion ILIKE '%PC para%'
     OR descripcion ILIKE '%Team Trinium%';

  -- 6. Lecturas [TEST]
  DELETE FROM lecturas WHERE observacion ILIKE '%[TEST]%';

  RAISE NOTICE '🧹 Limpieza completa de datos de prueba finalizada';
END $$;


-- ============================================================
-- BLOQUE 1: RECIBOS Y COOPERACIONES
-- ============================================================

DO $$
DECLARE
  -- Contratos (primeros 5 activos, ordenados por created_at)
  c1 UUID; c2 UUID; c3 UUID; c4 UUID; c5 UUID;

  -- IDs de conceptos_cargo (reales o creados por este script)
  cid_consumo   UUID;
  cid_mora      UUID;
  cid_cuota     UUID;
  cid_coop_peq  UUID;   -- cooperacion < $1,000 (va embebida en recibos agua)
  cid_coop_grd1 UUID;   -- cooperacion >= $1,000 sin pagos
  cid_coop_grd2 UUID;   -- cooperacion >= $1,000 con pagos parciales

  -- Precios congelados
  p_consumo   NUMERIC(10,2);
  p_mora      NUMERIC(10,2);
  p_cuota     NUMERIC(10,2);
  p_coop_peq  NUMERIC(10,2) := 600.00;
  p_coop_grd1 NUMERIC(10,2) := 5000.00;
  p_coop_grd2 NUMERIC(10,2) := 3000.00;

  -- Cuotas mensuales
  cuota_peq  NUMERIC(10,2);
  cuota_grd2 NUMERIC(10,2);

  -- IDs temporales de recibos generados
  rid  UUID;
  rid2 UUID;

  -- ID de cooperacion_socios del Esc5
  cs5_id UUID;

  -- IDs cooperaciones Esc6 (fija), Esc7 (incremental), Esc8 (única)
  cid_coop_fija   UUID;   -- cooperación de Esc6
  cid_coop_incr   UUID;   -- cooperación de Esc7
  cid_coop_unica  UUID;   -- cooperación de Esc8
  cid_multa_fija  UUID;   -- concepto multa FIJA para Esc6
  cid_multa_incr  UUID;   -- concepto multa INCREMENTAL para Esc7
  cid_multa_unica UUID;   -- concepto multa ÚNICA para Esc8

  p_coop_fija    NUMERIC(10,2) := 2400.00;
  p_coop_incr    NUMERIC(10,2) := 4800.00;
  p_coop_unica   NUMERIC(10,2) := 2000.00;

  -- Bases de multa por tipo
  -- Esc6 (fija):        $400/mes × 7 meses = $2,800 → total $5,200
  -- Esc7 (incremental): base $200, 3 meses → $200+$400+$600 = $1,200 → total $6,000
  -- Esc8 (única):       $500 siempre, sin importar meses → total $2,500
  p_multa_fija   NUMERIC(10,2) := 400.00;
  p_multa_incr   NUMERIC(10,2) := 200.00;
  p_multa_unica  NUMERIC(10,2) := 500.00;

  -- Meses de retraso calculados para cada escenario (hard-coded para test reproducible)
  meses_fija        INT := 7;   -- Esc6: vencida ago 2025, hoy ≈ mar 2026 = 7 meses
  meses_incr        INT := 3;   -- Esc7: vencida dic 2025, hoy ≈ mar 2026 = 3 meses
  -- Esc8 (única): el monto es siempre $500 sin importar meses

  -- Montos de multa calculados
  -- fija:        base × meses = 400 × 7 = 2800
  -- incremental: base × n×(n+1)/2 = 200 × 3×4/2 = 200 × 6 = 1200
  -- única:       siempre base = 500
  monto_multa_fija  NUMERIC(10,2);
  monto_multa_incr  NUMERIC(10,2);
  monto_multa_unica NUMERIC(10,2) := 500.00;

  -- Periodos de prueba
  per_ago DATE := '2025-08-01';
  per_sep DATE := '2025-09-01';
  per_oct DATE := '2025-10-01';
  per_nov DATE := '2025-11-01';
  per_dic DATE := '2025-12-01';
  per_ene DATE := '2026-01-01';
  per_feb DATE := '2026-02-01';
  per_jun DATE := '2025-06-01';

  -- Contadores
  n_recibos   INT := 0;
  n_detalles  INT := 0;
  n_coops     INT := 0;
  n_pagos     INT := 0;

BEGIN
  -- ─── 1. SELECCIONAR CONTRATOS ─────────────────────────────────────────────
  SELECT id INTO c1 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 0;
  SELECT id INTO c2 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 1;
  SELECT id INTO c3 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 2;
  SELECT id INTO c4 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 3;
  SELECT id INTO c5 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 4;

  IF c1 IS NULL OR c2 IS NULL OR c3 IS NULL OR c4 IS NULL OR c5 IS NULL THEN
    RAISE EXCEPTION '❌ Se necesitan al menos 5 contratos activos. Encontrados: %',
      (SELECT COUNT(*) FROM contratos WHERE estado = 'activo');
  END IF;

  RAISE NOTICE '📋 Contratos: c1=% | c2=% | c3=% | c4=% | c5=%', c1, c2, c3, c4, c5;

  -- ─── 2. OBTENER O CREAR CONCEPTOS ─────────────────────────────────────────

  -- CONSUMO DE AGUA (reutiliza real si existe)
  SELECT id, precio::NUMERIC INTO cid_consumo, p_consumo
  FROM conceptos_cargo
  WHERE tipo = 'consumo' AND activo = true
  ORDER BY created_at LIMIT 1;
  IF cid_consumo IS NULL THEN
    INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
    VALUES ('CONS-TEST', 'Consumo metros cúbicos [TEST]', 'consumo', 85.00, true)
    RETURNING id INTO cid_consumo;
    p_consumo := 85.00;
  END IF;

  -- MORA (reutiliza real si existe)
  SELECT id, precio::NUMERIC INTO cid_mora, p_mora
  FROM conceptos_cargo
  WHERE descripcion ILIKE '%mora%' AND activo = true
  ORDER BY created_at LIMIT 1;
  IF cid_mora IS NULL THEN
    INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
    VALUES ('MORA-TEST', 'Cargo por mora [TEST]', 'multa', 50.00, true)
    RETURNING id INTO cid_mora;
    p_mora := 50.00;
  END IF;

  -- CUOTA / SERVICIO FIJO (reutiliza real si existe)
  SELECT id, precio::NUMERIC INTO cid_cuota, p_cuota
  FROM conceptos_cargo
  WHERE tipo IN ('cuota', 'servicio') AND activo = true
  ORDER BY created_at LIMIT 1;
  IF cid_cuota IS NULL THEN
    INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
    VALUES ('CUOTA-TEST', 'Cuota fija mantenimiento [TEST]', 'cuota', 30.00, true)
    RETURNING id INTO cid_cuota;
    p_cuota := 30.00;
  END IF;

  -- COOPERACIÓN PEQUEÑA (< $1,000) — siempre TEST
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-PEQ-TEST', 'Cooperación Mejoras Red Hidráulica [TEST]', 'cooperacion', 600.00, true, 12, '2025-01-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_peq;
  p_coop_peq := 600.00;

  -- COOPERACIÓN GRANDE 1 — siempre TEST
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-GRD1-TEST', 'Cooperación Red de Drenaje [TEST]', 'cooperacion', 5000.00, true, 10, '2025-06-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_grd1;
  p_coop_grd1 := 5000.00;

  -- COOPERACIÓN GRANDE 2 — siempre TEST
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-GRD2-TEST', 'Cooperación Tanque Elevado [TEST]', 'cooperacion', 3000.00, true, 6, '2025-09-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_grd2;
  p_coop_grd2 := 3000.00;

  -- ── COOPERACIONES Y MULTAS PARA ESC6, ESC7, ESC8 ─────────────────────────

  -- Esc6: cooperación con multa FIJA
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-FIJA-TEST', 'Cooperación Ampliación Tubería [TEST]', 'cooperacion', 2400.00, true, 6, '2025-03-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_fija;

  -- Multa FIJA: mismo monto cada mes de retraso ($400/mes)
  -- total_multa = precio_base × meses_retraso → $400 × 7 = $2,800
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, tipo_multa)
  VALUES ('MULTA-COOP-FIJA-TEST', 'Multa fija por retraso en cooperación [TEST]', 'multa', 400.00, true, 'fija')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, tipo_multa = EXCLUDED.tipo_multa
  RETURNING id INTO cid_multa_fija;

  -- Esc7: cooperación con multa INCREMENTAL
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-INCR-TEST', 'Cooperación Planta Tratamiento [TEST]', 'cooperacion', 4800.00, true, 8, '2025-05-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_incr;

  -- Multa INCREMENTAL: mes1=1×base, mes2=2×base, mesN=N×base
  -- total_multa = base × n×(n+1)/2 → $200 × 3×4/2 = $200×6 = $1,200
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, tipo_multa)
  VALUES ('MULTA-COOP-INCR-TEST', 'Multa incremental por retraso en cooperación [TEST]', 'multa', 200.00, true, 'incremental')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, tipo_multa = EXCLUDED.tipo_multa
  RETURNING id INTO cid_multa_incr;

  -- Esc8: cooperación con multa ÚNICA
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-UNICA-TEST', 'Cooperación Pavimentación Calles [TEST]', 'cooperacion', 2000.00, true, 5, '2025-04-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_unica;

  -- Multa ÚNICA: se cobra UNA sola vez sin importar cuántos meses hayan pasado
  -- total_multa = precio_base (siempre) → $500
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, tipo_multa)
  VALUES ('MULTA-COOP-UNIC-TEST', 'Multa única por incumplimiento en cooperación [TEST]', 'multa', 500.00, true, 'unica')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, tipo_multa = EXCLUDED.tipo_multa
  RETURNING id INTO cid_multa_unica;

  -- Cuotas mensuales calculadas
  cuota_peq  := ROUND(p_coop_peq  / 12.0, 2);
  cuota_grd2 := ROUND(p_coop_grd2 /  6.0, 2);

  -- Montos de multa calculados según tipo
  -- fija:        base × meses
  monto_multa_fija := p_multa_fija * meses_fija;
  -- incremental: base × n×(n+1)/2
  monto_multa_incr := p_multa_incr * (meses_incr * (meses_incr + 1) / 2);

  RAISE NOTICE '💡 Precios: consumo=$% | mora=$% | cuota=$% | coop_peq=$% | coop_grd1=$% | coop_grd2=$%',
    p_consumo, p_mora, p_cuota, p_coop_peq, p_coop_grd1, p_coop_grd2;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 1 — Contrato 1
  -- 4 meses de agua sin pagar: Oct, Nov, Dic 2025 y Ene 2026
  -- Oct: primer atraso (sin mora aún)
  -- Nov, Dic, Ene: mora cargada por el mes anterior impago
  -- ════════════════════════════════════════════════════════════════════════════

  -- Oct 2025 — pendiente, sin mora
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_oct, 'agua', per_oct + 5, per_oct + 25,
          p_consumo * 8 + p_cuota, 'pendiente', '[TEST] Esc1 — Oct 2025 sin pagar')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos', 'consumo', p_consumo, 8, p_consumo * 8),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',  'cuota',   p_cuota,   1, p_cuota);
    n_detalles := n_detalles + 2;
  END IF;

  -- Nov 2025 — vencido + mora (Oct sin pagar)
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_nov, 'agua', per_nov + 5, per_nov + 25,
          p_consumo * 10 + p_cuota + p_mora, 'vencido', '[TEST] Esc1 — Nov 2025 vencido')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',  'consumo', p_consumo, 10, p_consumo * 10),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',   'cuota',   p_cuota,    1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Oct 2025)',   'multa',   p_mora,     1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  -- Dic 2025 — vencido + mora acumulada
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_dic, 'agua', per_dic + 5, per_dic + 25,
          p_consumo * 11 + p_cuota + p_mora, 'vencido', '[TEST] Esc1 — Dic 2025 vencido')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',  'consumo', p_consumo, 11, p_consumo * 11),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',   'cuota',   p_cuota,    1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Nov 2025)',   'multa',   p_mora,     1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  -- Ene 2026 — pendiente + mora
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_ene, 'agua', per_ene + 5, per_ene + 25,
          p_consumo * 9 + p_cuota + p_mora, 'pendiente', '[TEST] Esc1 — Ene 2026 pendiente')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',  'consumo', p_consumo, 9, p_consumo * 9),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',   'cuota',   p_cuota,   1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Dic 2025)',   'multa',   p_mora,    1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  RAISE NOTICE '✅ Esc1 listo — Contrato %: 4 recibos agua Oct 25–Ene 26 (2 vencidos, 2 pendientes)', c1;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 2 — Contrato 2
  -- Nov 2025 vencido + Dic 2025 pendiente + Feb 2026 pagado
  -- ════════════════════════════════════════════════════════════════════════════

  -- Nov 2025 — vencido
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c2, per_nov, 'agua', per_nov + 5, per_nov + 25,
          p_consumo * 13 + p_cuota, 'vencido', '[TEST] Esc2 — Nov 2025 vencido')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos', 'consumo', p_consumo, 13, p_consumo * 13),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',  'cuota',   p_cuota,    1, p_cuota);
    n_detalles := n_detalles + 2;
  END IF;

  -- Dic 2025 — pendiente
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c2, per_dic, 'agua', per_dic + 5, per_dic + 25,
          p_consumo * 12 + p_cuota + p_mora, 'pendiente', '[TEST] Esc2 — Dic 2025 pendiente')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',  'consumo', p_consumo, 12, p_consumo * 12),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',   'cuota',   p_cuota,    1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Nov 2025)',   'multa',   p_mora,     1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  -- Feb 2026 — pagado
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, metodo_pago, pagado_en, notas)
  VALUES (c2, per_feb, 'agua', per_feb + 5, per_feb + 25,
          p_consumo * 9 + p_cuota, 'pagado', 'efectivo', '2026-02-18 10:30:00',
          '[TEST] Esc2 — Feb 2026 pagado')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos', 'consumo', p_consumo, 9, p_consumo * 9),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',  'cuota',   p_cuota,   1, p_cuota);
    n_detalles := n_detalles + 2;
  END IF;

  RAISE NOTICE '✅ Esc2 listo — Contrato %: Nov vencido + Dic pendiente + Feb pagado', c2;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 3 — Contrato 3
  -- Feb 2026 pendiente con línea de cooperación pequeña embebida.
  -- cooperacion_socios: 5 meses facturados, 3 pagados → estado "parcial"
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c3, per_feb, 'agua', per_feb + 5, per_feb + 25,
          p_consumo * 7 + p_cuota + cuota_peq, 'pendiente',
          '[TEST] Esc3 — Feb 2026 pendiente (incluye coop pequeña)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo,  'CONS',     'Consumo de metros cúbicos',                    'consumo',     p_consumo, 7, p_consumo * 7),
      (rid, cid_cuota,    'CUOTA',    'Cuota fija mantenimiento',                     'cuota',       p_cuota,   1, p_cuota),
      (rid, cid_coop_peq, 'COOP-PEQ', 'Cooperación Mejoras Red Hidráulica (cuota)',  'cooperacion', cuota_peq, 1, cuota_peq);
    n_detalles := n_detalles + 3;
  END IF;

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_peq, c3, p_coop_peq, cuota_peq * 5, cuota_peq * 3, cuota_peq, '2025-01-01', '2025-12-31', 'parcial')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  RAISE NOTICE '✅ Esc3 listo — Contrato %: Feb 2026 pendiente + coop pequeña parcial ($% de $% pagado)',
    c3, cuota_peq * 3, p_coop_peq;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 4 — Contrato 4
  -- Cooperación grande $5,000 vencida sin ningún pago.
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_grd1, c4, p_coop_grd1, 0, 0, ROUND(p_coop_grd1 / 10.0, 2), '2025-06-01', '2026-03-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c4, per_jun, 'cooperacion', per_jun + 5, per_jun + 30, p_coop_grd1, 'pendiente',
          '[TEST] Esc4 — Coop grande $5000 vencida, sin pagos')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid, cid_coop_grd1, 'COOP-GRD1', 'Cooperación Red de Drenaje [TEST]', 'cooperacion', p_coop_grd1, 1, p_coop_grd1);
    n_detalles := n_detalles + 1;
  END IF;

  RAISE NOTICE '✅ Esc4 listo — Contrato %: Coop grande $% vencida, sin ningún pago', c4, p_coop_grd1;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 5 — Contrato 5
  -- Cooperación grande $3,000 con 2 pagos parciales:
  --   Pago 1: $1,000 efectivo (Sep 2025)
  --   Pago 2: $500 transferencia (Nov 2025)
  --   Saldo pendiente: $1,500
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_grd2, c5, p_coop_grd2, 1500.00, 1500.00, cuota_grd2, '2025-09-01', '2026-02-28', 'parcial')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING
  RETURNING id INTO cs5_id;

  IF cs5_id IS NULL THEN
    SELECT id INTO cs5_id FROM cooperacion_socios WHERE concepto_id = cid_coop_grd2 AND contrato_id = c5;
  END IF;
  n_coops := n_coops + 1;

  -- Pago 1: Sep 2025 — $1,000 efectivo
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, metodo_pago, pagado_en, notas)
  VALUES (c5, per_sep, 'cooperacion', per_sep + 10, per_sep + 30,
          1000.00, 'pagado', 'efectivo', '2025-09-15 09:00:00',
          '[TEST] Esc5 — Coop pago 1 ($1,000 efectivo Sep 2025)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — abono 1 [TEST]', 'cooperacion', 1000.00, 1, 1000.00);
    n_detalles := n_detalles + 1;
    IF cs5_id IS NOT NULL AND EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pagos_cooperacion') THEN
      INSERT INTO pagos_cooperacion (cooperacion_socio_id, recibo_id, monto, metodo_pago, notas)
      VALUES (cs5_id, rid, 1000.00, 'efectivo', '[TEST] Primer abono Sep 2025');
      n_pagos := n_pagos + 1;
    END IF;
  END IF;

  -- Pago 2: Nov 2025 — $500 transferencia
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, metodo_pago, pagado_en, notas)
  VALUES (c5, per_nov, 'cooperacion', per_nov + 10, per_nov + 30,
          500.00, 'pagado', 'transferencia', '2025-11-20 11:30:00',
          '[TEST] Esc5 — Coop pago 2 ($500 transferencia Nov 2025)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid2;
  IF rid2 IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid2, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — abono 2 [TEST]', 'cooperacion', 500.00, 1, 500.00);
    n_detalles := n_detalles + 1;
    IF cs5_id IS NOT NULL AND EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pagos_cooperacion') THEN
      INSERT INTO pagos_cooperacion (cooperacion_socio_id, recibo_id, monto, metodo_pago, notas)
      VALUES (cs5_id, rid2, 500.00, 'transferencia', '[TEST] Segundo abono Nov 2025');
      n_pagos := n_pagos + 1;
    END IF;
  END IF;

  -- Saldo pendiente: $1,500 restantes
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c5, per_ene, 'cooperacion', per_ene + 5, per_feb + 28,
          1500.00, 'pendiente',
          '[TEST] Esc5 — Coop saldo pendiente ($1,500 restantes de $3,000)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — saldo pendiente [TEST]', 'cooperacion', 1500.00, 1, 1500.00);
    n_detalles := n_detalles + 1;
  END IF;

  RAISE NOTICE '✅ Esc5 listo — Contrato %: Coop $% con $1,500 pagado, $1,500 pendiente (parcial)', c5, p_coop_grd2;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 6 — Contrato 4 (concepto diferente)
  -- Multa tipo: FIJA — mismo monto cada mes de retraso
  -- total_multa = base × meses = $400 × 7 = $2,800
  -- Recibo pendiente = $2,400 + $2,800 = $5,200
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado,
    cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_fija, c4, p_coop_fija, 0, 0,
    ROUND(p_coop_fija / 6.0, 2), '2025-03-01', '2025-08-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c4, per_ago, 'cooperacion', per_ago + 5, per_ago + 30,
    p_coop_fija + monto_multa_fija, 'pendiente',
    '[TEST] Esc6 — Coop $2,400 + multa FIJA $400/mes × 7 meses = $2,800')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion,
      tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_coop_fija,  'COOP-FIJA',       'Cooperación Ampliación Tubería — saldo total [TEST]',
       'cooperacion', p_coop_fija, 1, p_coop_fija),
      -- cantidad=meses_fija para agrupar todos los meses en una línea
      (rid, cid_multa_fija, 'MULTA-COOP-FIJA', 'Multa por atraso (fija $400/mes × 7 meses) [TEST]',
       'multa', p_multa_fija, meses_fija, monto_multa_fija);
    n_detalles := n_detalles + 2;
  END IF;

  RAISE NOTICE '✅ Esc6 (multa FIJA) — Contrato %: Coop $% + $%/mes × % meses = $% multa → total $%',
    c4, p_coop_fija, p_multa_fija, meses_fija, monto_multa_fija, p_coop_fija + monto_multa_fija;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 7 — Contrato 5 (concepto diferente)
  -- Multa tipo: INCREMENTAL — cada mes el cargo crece
  -- total_multa = base × n×(n+1)/2 = $200 × 3×4/2 = $1,200
  -- Recibo pendiente = $4,800 + $1,200 = $6,000
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado,
    cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_incr, c5, p_coop_incr, 0, 0,
    ROUND(p_coop_incr / 8.0, 2), '2025-05-01', '2025-12-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento,
    total, estado, notas)
  VALUES (c5, per_ago, 'cooperacion', per_ago + 5, per_dic + 31,
    p_coop_incr + monto_multa_incr,
    'pendiente',
    '[TEST] Esc7 — Coop $4,800 + multa INCREMENTAL base $200, 3 meses → $1,200')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion,
      tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_coop_incr,  'COOP-INCR',       'Cooperación Planta Tratamiento — saldo total [TEST]',
       'cooperacion', p_coop_incr, 1, p_coop_incr),
      -- Desglose mes a mes para visualizar la progresión incremental
      (rid, cid_multa_incr, 'MULTA-COOP-INCR', 'Multa incremental — mes 1 (1×$200) [TEST]',
       'multa', p_multa_incr * 1, 1, p_multa_incr * 1),
      (rid, cid_multa_incr, 'MULTA-COOP-INCR', 'Multa incremental — mes 2 (2×$200) [TEST]',
       'multa', p_multa_incr * 2, 1, p_multa_incr * 2),
      (rid, cid_multa_incr, 'MULTA-COOP-INCR', 'Multa incremental — mes 3 (3×$200) [TEST]',
       'multa', p_multa_incr * 3, 1, p_multa_incr * 3);
    n_detalles := n_detalles + 4;
  END IF;

  RAISE NOTICE '✅ Esc7 (multa INCREMENTAL) — Contrato %: Coop $% + $%/$%/$% = $% multa → total $%',
    c5, p_coop_incr,
    p_multa_incr*1, p_multa_incr*2, p_multa_incr*3,
    monto_multa_incr, p_coop_incr + monto_multa_incr;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 8 — Contrato 1 (reutilizado, cooperación diferente)
  -- Multa tipo: ÚNICA — se cobra UNA SOLA VEZ sin importar cuántos meses hayan pasado
  -- total_multa = precio_base (siempre) = $500 → igual si son 1 mes o 20 meses
  -- Recibo pendiente = $2,000 + $500 = $2,500
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado,
    cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_unica, c1, p_coop_unica, 0, 0,
    ROUND(p_coop_unica / 5.0, 2), '2025-04-01', '2025-08-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento,
    total, estado, notas)
  VALUES (c1, per_ago, 'cooperacion', per_ago + 5, per_ago + 30,
    p_coop_unica + monto_multa_unica, 'pendiente',
    '[TEST] Esc8 — Coop $2,000 + multa ÚNICA $500 (siempre $500 sin importar meses)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion,
      tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_coop_unica,  'COOP-UNICA',       'Cooperación Pavimentación Calles — saldo total [TEST]',
       'cooperacion', p_coop_unica, 1, p_coop_unica),
      -- tipo_multa='unica': siempre $500, no importa el tiempo
      (rid, cid_multa_unica, 'MULTA-COOP-UNICA', 'Multa única por incumplimiento en cooperación [TEST]',
       'multa', monto_multa_unica, 1, monto_multa_unica);
    n_detalles := n_detalles + 2;
  END IF;

  RAISE NOTICE '✅ Esc8 (multa ÚNICA) — Contrato %: Coop $% + multa única $% → total $% (siempre igual)',
    c1, p_coop_unica, monto_multa_unica, p_coop_unica + monto_multa_unica;

  -- ─── REPORTE FINAL ────────────────────────────────────────────────────────
  RAISE NOTICE '';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE '✅  DATOS DE TESTING CREADOS EXITOSAMENTE';
  RAISE NOTICE '   Recibos:          %', n_recibos;
  RAISE NOTICE '   Líneas detalle:   %', n_detalles;
  RAISE NOTICE '   Cooperaciones:    %', n_coops;
  RAISE NOTICE '   Pagos coop:       %', n_pagos;
  RAISE NOTICE '──────────────────────────────────────────────────────────────';
  RAISE NOTICE '  c1 (%) → 4 recibos agua atrasados Oct 25–Ene 26', c1;
  RAISE NOTICE '  c2 (%) → Nov vencido + Dic pendiente + Feb pagado', c2;
  RAISE NOTICE '  c3 (%) → Feb 26 pendiente + coop pequeña parcial', c3;
  RAISE NOTICE '  c4 (%) → Esc4: Coop GRD1 $% vencida (0 pagos)', c4, p_coop_grd1;
  RAISE NOTICE '  c4 (%) → Esc6: [MULTA FIJA]        Coop $% + $%/mes × % = $% multa → total $%',
    c4, p_coop_fija, p_multa_fija, meses_fija, monto_multa_fija, p_coop_fija+monto_multa_fija;
  RAISE NOTICE '  c5 (%) → Esc5: Coop GRD2 $% con $1,500 pagado (parcial)', c5, p_coop_grd2;
  RAISE NOTICE '  c5 (%) → Esc7: [MULTA INCREMENTAL] Coop $% base $% × 3 meses → $% multa → total $%',
    c5, p_coop_incr, p_multa_incr, monto_multa_incr, p_coop_incr+monto_multa_incr;
  RAISE NOTICE '  c1 (%) → Esc8: [MULTA ÚNICA]       Coop $% + $% fija → total $% (sin importar meses)',
    c1, p_coop_unica, monto_multa_unica, p_coop_unica+monto_multa_unica;
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE 'Para limpiar: volver a ejecutar este script (limpieza al inicio)';

END $$;


-- ============================================================
-- BLOQUE 2: LECTURAS HISTÓRICAS
-- Crea lecturas de medidor para contratos 1, 2 y 3 con
-- consumos que coinciden con los recibos del Bloque 1.
-- ============================================================

DO $$
DECLARE
  c1 UUID; c2 UUID; c3 UUID;
  m1 UUID; m2 UUID; m3 UUID;
  lid UUID;

  per_oct DATE := '2025-10-01';
  per_nov DATE := '2025-11-01';
  per_dic DATE := '2025-12-01';
  per_ene DATE := '2026-01-01';
  per_feb DATE := '2026-02-01';

  n_lecturas INT := 0;

BEGIN
  -- Obtener contratos
  SELECT id INTO c1 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 0;
  SELECT id INTO c2 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 1;
  SELECT id INTO c3 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 2;

  IF c1 IS NULL OR c2 IS NULL OR c3 IS NULL THEN
    RAISE EXCEPTION '❌ Se necesitan al menos 3 contratos activos.';
  END IF;

  -- Obtener o crear medidores
  SELECT id INTO m1 FROM medidores WHERE contrato_id = c1 AND activo = true LIMIT 1;
  IF m1 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c1, 'MED-TEST-001', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m1;
    IF m1 IS NULL THEN SELECT id INTO m1 FROM medidores WHERE numero_serie = 'MED-TEST-001'; END IF;
  END IF;

  SELECT id INTO m2 FROM medidores WHERE contrato_id = c2 AND activo = true LIMIT 1;
  IF m2 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c2, 'MED-TEST-002', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m2;
    IF m2 IS NULL THEN SELECT id INTO m2 FROM medidores WHERE numero_serie = 'MED-TEST-002'; END IF;
  END IF;

  SELECT id INTO m3 FROM medidores WHERE contrato_id = c3 AND activo = true LIMIT 1;
  IF m3 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c3, 'MED-TEST-003', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m3;
    IF m3 IS NULL THEN SELECT id INTO m3 FROM medidores WHERE numero_serie = 'MED-TEST-003'; END IF;
  END IF;

  IF m1 IS NULL OR m2 IS NULL OR m3 IS NULL THEN
    RAISE EXCEPTION '❌ No se pudieron obtener/crear medidores para los contratos 1/2/3.';
  END IF;

  RAISE NOTICE '📡 Medidores: m1=% m2=% m3=%', m1, m2, m3;

  -- ── LECTURAS CONTRATO 1 (Oct 25–Ene 26) ──────────────────────────────────
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 100.00, 108.00, 8.00, '2025-10-10 09:15:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Oct 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_oct AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 108.00, 118.00, 10.00, '2025-11-12 10:00:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Nov 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_nov AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 118.00, 129.00, 11.00, '2025-12-09 08:45:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Dic 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_dic AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 129.00, 138.00, 9.00, '2026-01-14 09:30:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Ene 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_ene AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 1: 4 lecturas Oct 25–Ene 26 (138 m³ acumulado)';

  -- ── LECTURAS CONTRATO 2 (Nov 25, Dic 25, Feb 26) ─────────────────────────
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 250.00, 263.00, 13.00, '2025-11-11 09:00:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Nov 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_nov AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 263.00, 275.00, 12.00, '2025-12-10 10:15:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Dic 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_dic AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 275.00, 284.00, 9.00, '2026-02-11 08:30:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Feb 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_feb AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 2: 3 lecturas (Nov 25, Dic 25, Feb 26)';

  -- ── LECTURAS CONTRATO 3 (solo Feb 26) ────────────────────────────────────
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m3, 175.00, 182.00, 7.00, '2026-02-13 11:00:00', 'sincronizado', 'manual', '[TEST] Esc3 Contrato3 Feb 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c3 AND periodo = per_feb AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 3: 1 lectura (Feb 26, 7 m³)';

  RAISE NOTICE '';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE '✅  LECTURAS CREADAS: % en total', n_lecturas;
  RAISE NOTICE '   /lecturas              → tabla con lecturas históricas';
  RAISE NOTICE '   /cooperaciones-mayores → cooperaciones grandes con saldos';
  RAISE NOTICE '   /caja                  → recibo Feb-2026 pagado (c2)';
  RAISE NOTICE '   /recibos               → todos los recibos, filtrar pendiente';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';

END $$;


-- ============================================================
-- CONSULTAS DE VERIFICACIÓN
-- Pegar en una nueva pestaña SQL para confirmar que todo quedó bien.
-- ============================================================

/*

-- Resumen de recibos de testing por estado y tipo
SELECT r.estado, r.tipo, COUNT(*) AS total, SUM(r.total::NUMERIC) AS monto_total
FROM recibos r
WHERE r.notas ILIKE '%[TEST]%'
GROUP BY r.estado, r.tipo
ORDER BY r.tipo, r.estado;

-- Todos los recibos con nombre del socio
SELECT
  r.periodo, r.tipo, r.estado, r.total, r.notas,
  ci.nombre || ' ' || ci.apellidos AS socio,
  co.numero_contrato
FROM recibos r
JOIN contratos co ON co.id = r.contrato_id
JOIN citizens ci ON ci.id = co.citizen_id
WHERE r.notas ILIKE '%[TEST]%'
ORDER BY co.numero_contrato, r.periodo;

-- Cooperaciones de testing con saldos
SELECT
  cs.estado, cs.monto_total, cs.monto_pagado,
  cs.monto_total - cs.monto_pagado AS saldo,
  cc.clave, cc.descripcion AS concepto,
  ci.nombre || ' ' || ci.apellidos AS socio,
  co.numero_contrato
FROM cooperacion_socios cs
JOIN conceptos_cargo cc ON cc.id = cs.concepto_id
JOIN contratos co ON co.id = cs.contrato_id
JOIN citizens ci ON ci.id = co.citizen_id
WHERE cc.clave ILIKE '%-TEST%'
ORDER BY cs.monto_total DESC;

-- Historial de pagos de cooperación Esc5
SELECT pc.monto, pc.metodo_pago, pc.created_at, pc.notas
FROM pagos_cooperacion pc
WHERE pc.notas ILIKE '%[TEST]%'
ORDER BY pc.created_at;

*/
