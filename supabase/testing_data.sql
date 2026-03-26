-- ============================================================
-- DATOS DE TESTING — Recibos y Cooperaciones Históricas
-- Ejecutar en el editor SQL de Supabase
-- ============================================================
--
-- Genera 5 escenarios de prueba usando los primeros 5 contratos
-- activos que encuentre en la BD:
--
--   Contrato 1 → 4 meses de agua sin pagar (Oct 25 – Ene 26)
--                con mora acumulándose mes a mes
--   Contrato 2 → Nov 2025 vencido + Dic 2025 pendiente + Feb 2026 pagado
--                (contraste para ver historial mixto)
--   Contrato 3 → Feb 2026 pendiente + cooperación pequeña parcial
--                (cooperación < $1,000 embebida en recibo agua)
--   Contrato 4 → Cooperación grande ($5,000) vencida sin un solo pago
--   Contrato 5 → Cooperación grande ($3,000) con 2 pagos parciales
--                ($1,000 efectivo Sep 25 + $500 transferencia Nov 25)
--                Saldo pendiente: $1,500
--
-- Todos los registros tienen "[TEST]" en notas para poder limpiarlos fácil.
-- LIMPIEZA: ejecutar la sección al final del archivo.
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

  -- IDs cooperaciones extra (Esc6 y Esc7) — siempre TEST
  cid_coop_multa  UUID;   -- cooperacion vencida con multa fija por retraso
  cid_coop_incr   UUID;   -- cooperacion vencida con multa incremental (crece por mes)
  cid_multa_coop  UUID;   -- concepto multa para cooperaciones (reutilizado en ambos)
  p_coop_multa    NUMERIC(10,2) := 2400.00;
  p_coop_incr     NUMERIC(10,2) := 4800.00;
  p_multa_base    NUMERIC(10,2) := 240.00;   -- multa base 10% de cuota mensual

  -- Fechas de periodos de prueba
  per_ago DATE := '2025-08-01';
  per_sep DATE := '2025-09-01';
  per_oct DATE := '2025-10-01';
  per_nov DATE := '2025-11-01';
  per_dic DATE := '2025-12-01';
  per_ene DATE := '2026-01-01';
  per_feb DATE := '2026-02-01';
  per_jun DATE := '2025-06-01';

  -- Contadores para el reporte final
  n_recibos   INT := 0;
  n_detalles  INT := 0;
  n_coops     INT := 0;
  n_pagos     INT := 0;

BEGIN
  -- ─── 0. LIMPIEZA DE EJECUCIONES ANTERIORES ────────────────────────────────
  -- Orden importante: primero pagos_cooperacion (evita FK violation al borrar coops)
  -- luego cooperacion_socios (CASCADE borra pagos_cooperacion sobrantes)
  -- luego recibos (CASCADE borra detalle_recibo)
  -- finalmente conceptos creados por este script

  IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pagos_cooperacion') THEN
    DELETE FROM pagos_cooperacion
      WHERE recibo_id IN (SELECT id FROM recibos WHERE notas ILIKE '%[TEST]%');
  END IF;

  DELETE FROM cooperacion_socios
    WHERE concepto_id IN (SELECT id FROM conceptos_cargo WHERE clave ILIKE '%-TEST%');

  DELETE FROM recibos
    WHERE notas ILIKE '%[TEST]%';

  DELETE FROM conceptos_cargo
    WHERE clave ILIKE '%-TEST%';

  RAISE NOTICE '🧹 Limpieza de datos [TEST] anteriores completada';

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

  RAISE NOTICE '📋 Contratos seleccionados:';
  RAISE NOTICE '   c1 = %', c1;
  RAISE NOTICE '   c2 = %', c2;
  RAISE NOTICE '   c3 = %', c3;
  RAISE NOTICE '   c4 = %', c4;
  RAISE NOTICE '   c5 = %', c5;

  -- ─── 2. OBTENER CONCEPTOS (usa los reales si existen, crea los de TEST si no) ──

  -- CONSUMO DE AGUA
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

  -- MORA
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

  -- CUOTA / SERVICIO FIJO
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

  -- COOPERACIÓN PEQUEÑA (< $1,000) — se incluirá como línea en recibos agua
  SELECT id, precio::NUMERIC INTO cid_coop_peq, p_coop_peq
  FROM conceptos_cargo
  WHERE tipo = 'cooperacion' AND precio::NUMERIC < 1000 AND activo = true
  ORDER BY created_at LIMIT 1;
  IF cid_coop_peq IS NULL THEN
    INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
    VALUES ('COOP-PEQ-TEST', 'Cooperación Mejoras Red Hidráulica [TEST]', 'cooperacion', 600.00, true, 12, '2025-01-01')
    RETURNING id INTO cid_coop_peq;
    p_coop_peq := 600.00;
  END IF;

  -- COOPERACIÓN GRANDE 1 — siempre TEST (no reutiliza conceptos reales para no contaminar prod)
  -- El cleanup al inicio ya borró la versión anterior de este concepto.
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

  -- COOPERACIÓN CON MULTA FIJA (Esc6) — siempre TEST
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-MULTA-TEST', 'Cooperación Ampliación Tubería [TEST]', 'cooperacion', 2400.00, true, 6, '2025-03-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_multa;
  p_coop_multa := 2400.00;

  -- COOPERACIÓN CON MULTA INCREMENTAL (Esc7) — siempre TEST
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro)
  VALUES ('COOP-INCR-TEST', 'Cooperación Planta Tratamiento [TEST]', 'cooperacion', 4800.00, true, 8, '2025-05-01')
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio,
        activo = true, duracion_meses = EXCLUDED.duracion_meses,
        fecha_inicio_cobro = EXCLUDED.fecha_inicio_cobro
  RETURNING id INTO cid_coop_incr;
  p_coop_incr := 4800.00;

  -- MULTA POR ATRASO EN COOPERACIÓN (concepto compartido Esc6 y Esc7)
  INSERT INTO conceptos_cargo (clave, descripcion, tipo, precio, activo)
  VALUES ('MULTA-COOP-TEST', 'Multa por atraso en cooperación [TEST]', 'multa', 240.00, true)
  ON CONFLICT (clave) DO UPDATE
    SET descripcion = EXCLUDED.descripcion, precio = EXCLUDED.precio, activo = true
  RETURNING id INTO cid_multa_coop;
  p_multa_base := 240.00;

  -- Calcular cuotas mensuales
  cuota_peq  := ROUND(p_coop_peq  / 12.0, 2);
  cuota_grd2 := ROUND(p_coop_grd2 /  6.0, 2);

  RAISE NOTICE '';
  RAISE NOTICE '💡 Precios usados: consumo=$% | mora=$% | cuota=$% | coop_peq=$% | coop_grd1=$% | coop_grd2=$%',
    p_consumo, p_mora, p_cuota, p_coop_peq, p_coop_grd1, p_coop_grd2;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 1 — Contrato 1
  -- 4 meses de agua sin pagar: Oct, Nov, Dic 2025 y Ene 2026
  -- → Oct: primer atraso (sin mora aún)
  -- → Nov, Dic, Ene: mora cargada por el mes anterior impago
  -- ════════════════════════════════════════════════════════════════════════════

  -- Oct 2025 — pendiente (primer mes sin pagar, sin mora todavía)
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_oct, 'agua', per_oct + 5, per_oct + 25,
          p_consumo * 8 + p_cuota, 'pendiente', '[TEST] Esc1 — Oct 2025 sin pagar')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',  'consumo', p_consumo, 8, p_consumo * 8),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',   'cuota',   p_cuota,   1, p_cuota);
    n_detalles := n_detalles + 2;
  END IF;

  -- Nov 2025 — vencido + mora (Oct sin pagar → mora en Nov)
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_nov, 'agua', per_nov + 5, per_nov + 25,
          p_consumo * 10 + p_cuota + p_mora, 'vencido', '[TEST] Esc1 — Nov 2025 vencido')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',     'consumo', p_consumo, 10, p_consumo * 10),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',      'cuota',   p_cuota,    1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Oct 2025)',      'multa',   p_mora,     1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  -- Dic 2025 — vencido + mora acumulada (Nov también sin pagar)
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_dic, 'agua', per_dic + 5, per_dic + 25,
          p_consumo * 11 + p_cuota + p_mora, 'vencido', '[TEST] Esc1 — Dic 2025 vencido')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',     'consumo', p_consumo, 11, p_consumo * 11),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',      'cuota',   p_cuota,    1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Nov 2025)',      'multa',   p_mora,     1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  -- Ene 2026 — pendiente reciente + mora (Dic sin pagar)
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c1, per_ene, 'agua', per_ene + 5, per_ene + 25,
          p_consumo * 9 + p_cuota + p_mora, 'pendiente', '[TEST] Esc1 — Ene 2026 pendiente con mora')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_consumo, 'CONS',  'Consumo de metros cúbicos',     'consumo', p_consumo, 9, p_consumo * 9),
      (rid, cid_cuota,   'CUOTA', 'Cuota fija mantenimiento',      'cuota',   p_cuota,   1, p_cuota),
      (rid, cid_mora,    'MORA',  'Cargo por mora (Dic 2025)',      'multa',   p_mora,    1, p_mora);
    n_detalles := n_detalles + 3;
  END IF;

  RAISE NOTICE '✅ Esc1 listo — Contrato %: 4 recibos agua atrasados Oct 25–Ene 26', c1;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 2 — Contrato 2
  -- Nov 2025: vencido | Dic 2025: pendiente + mora | Feb 2026: PAGADO (contraste)
  -- Ideal para probar que /caja solo muestra pagados y /recibos muestra todo.
  -- ════════════════════════════════════════════════════════════════════════════

  -- Nov 2025 — vencido (consumo alto)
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

  -- Dic 2025 — pendiente + mora por Nov sin pagar
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c2, per_dic, 'agua', per_dic + 5, per_dic + 25,
          p_consumo * 12 + p_cuota + p_mora, 'pendiente', '[TEST] Esc2 — Dic 2025 pendiente con mora')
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

  -- Feb 2026 — PAGADO en efectivo (contraste: este sí aparece en corte de caja)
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
  -- Recibo agua Feb 2026 pendiente que incluye cuota de cooperación pequeña.
  -- cooperacion_socios: 5 meses facturados, solo 3 pagados → estado "parcial"
  -- (simula que los recibos de Oct, Nov, Dic se pagaron pero los de Ene y Feb no)
  -- ════════════════════════════════════════════════════════════════════════════

  -- Recibo agua Feb 2026 con línea de cooperación pequeña embebida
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
      (rid, cid_consumo,  'CONS',     'Consumo de metros cúbicos',                   'consumo',    p_consumo, 7, p_consumo * 7),
      (rid, cid_cuota,    'CUOTA',    'Cuota fija mantenimiento',                    'cuota',      p_cuota,   1, p_cuota),
      (rid, cid_coop_peq, 'COOP-PEQ', 'Cooperación Mejoras Red Hidráulica (cuota)', 'cooperacion', cuota_peq, 1, cuota_peq);
    n_detalles := n_detalles + 3;
  END IF;

  -- cooperacion_socios: 5 meses facturados ($25/mes × 5 = $125 en ejemplo),
  -- solo 3 pagados → estado parcial; quedan 2 meses adeudados
  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_peq, c3, p_coop_peq, cuota_peq * 5, cuota_peq * 3, cuota_peq, '2025-01-01', '2025-12-31', 'parcial')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  RAISE NOTICE '✅ Esc3 listo — Contrato %: Feb 2026 pendiente + coop pequeña parcial ($% de $% pagado)',
    c3, cuota_peq * 3, p_coop_peq;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 4 — Contrato 4
  -- Cooperación grande $5,000 asignada en Jun 2025 (vencida), sin un solo pago.
  -- monto_facturado=0: simula que no se han generado recibos aun pero ya venció.
  -- + recibo cooperacion pendiente que el sistema habría generado al asignarla.
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_grd1, c4, p_coop_grd1, 0, 0, ROUND(p_coop_grd1 / 10.0, 2), '2025-06-01', '2026-03-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  -- Recibo pendiente que se genera al asignar la cooperación
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c4, per_jun, 'cooperacion', per_jun + 5, per_jun + 30, p_coop_grd1, 'pendiente',
          '[TEST] Esc4 — Coop grande $5000 vencida, sin pagos')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid, cid_coop_grd1, 'COOP-GRD1', 'Cooperación Red de Drenaje', 'cooperacion', p_coop_grd1, 1, p_coop_grd1);
    n_detalles := n_detalles + 1;
  END IF;

  RAISE NOTICE '✅ Esc4 listo — Contrato %: Coop grande $% vencida, sin ningún pago', c4, p_coop_grd1;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 5 — Contrato 5
  -- Cooperación grande $3,000 con 2 pagos parciales realizados:
  --   Pago 1: $1,000 efectivo (Sep 2025) → recibo pagado + entrada en pagos_cooperacion
  --   Pago 2: $500 transferencia (Nov 2025) → recibo pagado + entrada en pagos_cooperacion
  --   Saldo: $1,500 pendiente → recibo pendiente con el saldo restante
  -- ════════════════════════════════════════════════════════════════════════════

  -- Registrar cooperación con $1,500 ya pagados ($1,000 + $500)
  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado, cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_grd2, c5, p_coop_grd2, 1500.00, 1500.00, cuota_grd2, '2025-09-01', '2026-02-28', 'parcial')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING
  RETURNING id INTO cs5_id;

  -- Si hubo ON CONFLICT, obtener el existente
  IF cs5_id IS NULL THEN
    SELECT id INTO cs5_id
    FROM cooperacion_socios
    WHERE concepto_id = cid_coop_grd2 AND contrato_id = c5;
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
    VALUES (rid, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — abono 1', 'cooperacion', 1000.00, 1, 1000.00);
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
    VALUES (rid2, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — abono 2', 'cooperacion', 500.00, 1, 500.00);
    n_detalles := n_detalles + 1;
    IF cs5_id IS NOT NULL AND EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pagos_cooperacion') THEN
      INSERT INTO pagos_cooperacion (cooperacion_socio_id, recibo_id, monto, metodo_pago, notas)
      VALUES (cs5_id, rid2, 500.00, 'transferencia', '[TEST] Segundo abono Nov 2025');
      n_pagos := n_pagos + 1;
    END IF;
  END IF;

  -- Saldo pendiente: $1,500 restantes de $3,000
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento, total, estado, notas)
  VALUES (c5, per_ene, 'cooperacion', per_ene + 5, per_feb + 28,
          1500.00, 'pendiente',
          '[TEST] Esc5 — Coop saldo pendiente ($1,500 restantes de $3,000)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion, tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES (rid, cid_coop_grd2, 'COOP-GRD2', 'Cooperación Tanque Elevado — saldo pendiente', 'cooperacion', 1500.00, 1, 1500.00);
    n_detalles := n_detalles + 1;
  END IF;

  RAISE NOTICE '✅ Esc5 listo — Contrato %: Coop $% con $1,500 pagado, $1,500 pendiente (parcial)', c5, p_coop_grd2;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 6 — Contrato 4 (reutilizado, concepto diferente)
  -- Cooperación $2,400 vencida desde Ago 2025 + multa FIJA por retraso
  -- El socio nunca pagó → saldo completo + una multa de $240 por incumplimiento
  -- Recibo pendiente = $2,400 (coop) + $240 (multa) = $2,640
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado,
    cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_multa, c4, p_coop_multa, 0, 0,
    ROUND(p_coop_multa / 6.0, 2), '2025-03-01', '2025-08-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  -- Recibo pendiente con coop + multa fija
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento,
    total, estado, notas)
  VALUES (c4, per_ago, 'cooperacion', per_ago + 5, per_ago + 30,
    p_coop_multa + p_multa_base, 'pendiente',
    '[TEST] Esc6 — Coop vencida $2,400 + multa retraso $240')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion,
      tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      (rid, cid_coop_multa, 'COOP-MULTA', 'Cooperación Ampliación Tubería (saldo total)',
       'cooperacion', p_coop_multa, 1, p_coop_multa),
      (rid, cid_multa_coop, 'MULTA-COOP', 'Multa por incumplimiento en cooperación',
       'multa', p_multa_base, 1, p_multa_base);
    n_detalles := n_detalles + 2;
  END IF;

  RAISE NOTICE '✅ Esc6 listo — Contrato %: Coop $% vencida + multa fija $% → total $%',
    c4, p_coop_multa, p_multa_base, p_coop_multa + p_multa_base;

  -- ════════════════════════════════════════════════════════════════════════════
  -- ESCENARIO 7 — Contrato 5 (reutilizado, concepto diferente)
  -- Cooperación $4,800 vencida + multa INCREMENTAL (crece $240 cada mes sin pagar)
  -- 3 meses de retraso → multa mes 1: $240, mes 2: $480, mes 3: $720
  -- Recibo pendiente = $4,800 (coop) + $1,440 (multas acumuladas) = $6,240
  -- Simula que el admin fue cargando la multa mes a mes pero el socio nunca pagó
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO cooperacion_socios (concepto_id, contrato_id, monto_total, monto_facturado, monto_pagado,
    cuota_mensual, fecha_inicio, fecha_fin, estado)
  VALUES (cid_coop_incr, c5, p_coop_incr, 0, 0,
    ROUND(p_coop_incr / 8.0, 2), '2025-05-01', '2025-12-31', 'vencido')
  ON CONFLICT (concepto_id, contrato_id) DO NOTHING;
  n_coops := n_coops + 1;

  -- Recibo pendiente con coop + 3 multas incrementales
  INSERT INTO recibos (contrato_id, periodo, tipo, fecha_emision, fecha_vencimiento,
    total, estado, notas)
  VALUES (c5, per_ago, 'cooperacion', per_ago + 5, per_dic + 31,
    p_coop_incr + (p_multa_base * 1) + (p_multa_base * 2) + (p_multa_base * 3),
    'pendiente',
    '[TEST] Esc7 — Coop vencida $4,800 + multas incrementales (3 meses)')
  ON CONFLICT DO NOTHING
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    n_recibos := n_recibos + 1;
    INSERT INTO detalle_recibo (recibo_id, concepto_id, concepto_clave, concepto_descripcion,
      tipo_concepto, precio_unitario_aplicado, cantidad, subtotal)
    VALUES
      -- Saldo de la cooperación
      (rid, cid_coop_incr, 'COOP-INCR', 'Cooperación Planta Tratamiento (saldo total)',
       'cooperacion', p_coop_incr, 1, p_coop_incr),
      -- Multa mes 1: 1× base = $240
      (rid, cid_multa_coop, 'MULTA-COOP', 'Multa por atraso — 1er mes (Oct 2025)',
       'multa', p_multa_base * 1, 1, p_multa_base * 1),
      -- Multa mes 2: 2× base = $480
      (rid, cid_multa_coop, 'MULTA-COOP', 'Multa por atraso — 2do mes (Nov 2025)',
       'multa', p_multa_base * 2, 1, p_multa_base * 2),
      -- Multa mes 3: 3× base = $720
      (rid, cid_multa_coop, 'MULTA-COOP', 'Multa por atraso — 3er mes (Dic 2025)',
       'multa', p_multa_base * 3, 1, p_multa_base * 3);
    n_detalles := n_detalles + 4;
  END IF;

  RAISE NOTICE '✅ Esc7 listo — Contrato %: Coop $% vencida + multas incrementales $240/$480/$720 → total $%',
    c5, p_coop_incr, p_coop_incr + (p_multa_base * 6);

  -- ─── REPORTE FINAL ────────────────────────────────────────────────────────
  RAISE NOTICE '';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE '✅  DATOS DE TESTING CREADOS EXITOSAMENTE';
  RAISE NOTICE '   Recibos insertados:          %', n_recibos;
  RAISE NOTICE '   Líneas detalle insertadas:   %', n_detalles;
  RAISE NOTICE '   Cooperaciones insertadas:    %', n_coops;
  RAISE NOTICE '   Pagos cooperación insertados: %', n_pagos;
  RAISE NOTICE '──────────────────────────────────────────────────────────────';
  RAISE NOTICE '  c1 (%) → 4 recibos agua atrasados Oct 25–Ene 26', c1;
  RAISE NOTICE '  c2 (%) → Nov vencido + Dic pendiente + Feb pagado', c2;
  RAISE NOTICE '  c3 (%) → Feb 26 pendiente + coop pequeña parcial', c3;
  RAISE NOTICE '  c4 (%) → Coop GRD1 $% vencida (0 pagos)', c4, p_coop_grd1;
  RAISE NOTICE '  c4 (%) → Esc6: Coop $2400 vencida + multa fija $240', c4;
  RAISE NOTICE '  c5 (%) → Coop GRD2 $% con $1,500 pagado (parcial)', c5, p_coop_grd2;
  RAISE NOTICE '  c5 (%) → Esc7: Coop $4800 vencida + multas incrementales $1,440', c5;
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE 'Para limpiar todos estos datos vuelve a ejecutar este script';
  RAISE NOTICE '(el bloque de limpieza al inicio borra todo lo de [TEST])';

END $$;


-- ============================================================
-- BLOQUE 2: LECTURAS HISTÓRICAS
-- Crea lecturas de medidor para los contratos 1, 2 y 3 con
-- consumos que coinciden con los recibos del Bloque 1.
-- También vincula lectura_id en esos recibos.
-- Requiere que el Bloque 1 ya haya corrido.
-- ============================================================

DO $$
DECLARE
  -- Contratos (mismos del Bloque 1, en mismo orden)
  c1 UUID; c2 UUID; c3 UUID;

  -- Medidores (uno por contrato)
  m1 UUID; m2 UUID; m3 UUID;

  -- Lectura IDs temporales
  lid UUID;

  -- Fechas periodos
  per_oct DATE := '2025-10-01';
  per_nov DATE := '2025-11-01';
  per_dic DATE := '2025-12-01';
  per_ene DATE := '2026-01-01';
  per_feb DATE := '2026-02-01';

  -- Contadores
  n_lecturas INT := 0;

BEGIN
  -- ─── 0. Limpiar lecturas de testing anteriores ────────────────────────────
  DELETE FROM lecturas WHERE observacion ILIKE '%[TEST]%';
  RAISE NOTICE '🧹 Lecturas [TEST] anteriores eliminadas';

  -- ─── 1. Obtener contratos ─────────────────────────────────────────────────
  SELECT id INTO c1 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 0;
  SELECT id INTO c2 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 1;
  SELECT id INTO c3 FROM contratos WHERE estado = 'activo' ORDER BY created_at LIMIT 1 OFFSET 2;

  IF c1 IS NULL OR c2 IS NULL OR c3 IS NULL THEN
    RAISE EXCEPTION '❌ Se necesitan al menos 3 contratos activos.';
  END IF;

  -- ─── 2. Obtener o crear medidores para cada contrato ──────────────────────

  -- Contrato 1
  SELECT id INTO m1 FROM medidores WHERE contrato_id = c1 AND activo = true LIMIT 1;
  IF m1 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c1, 'MED-TEST-001', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m1;
    IF m1 IS NULL THEN
      SELECT id INTO m1 FROM medidores WHERE numero_serie = 'MED-TEST-001';
    END IF;
    RAISE NOTICE '  → Medidor TEST creado para contrato 1: %', m1;
  END IF;

  -- Contrato 2
  SELECT id INTO m2 FROM medidores WHERE contrato_id = c2 AND activo = true LIMIT 1;
  IF m2 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c2, 'MED-TEST-002', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m2;
    IF m2 IS NULL THEN
      SELECT id INTO m2 FROM medidores WHERE numero_serie = 'MED-TEST-002';
    END IF;
    RAISE NOTICE '  → Medidor TEST creado para contrato 2: %', m2;
  END IF;

  -- Contrato 3
  SELECT id INTO m3 FROM medidores WHERE contrato_id = c3 AND activo = true LIMIT 1;
  IF m3 IS NULL THEN
    INSERT INTO medidores (contrato_id, numero_serie, lectura_inicial, ultima_lectura, activo)
    VALUES (c3, 'MED-TEST-003', 0, 0, true)
    ON CONFLICT (numero_serie) DO UPDATE SET contrato_id = EXCLUDED.contrato_id
    RETURNING id INTO m3;
    IF m3 IS NULL THEN
      SELECT id INTO m3 FROM medidores WHERE numero_serie = 'MED-TEST-003';
    END IF;
    RAISE NOTICE '  → Medidor TEST creado para contrato 3: %', m3;
  END IF;

  IF m1 IS NULL OR m2 IS NULL OR m3 IS NULL THEN
    RAISE EXCEPTION '❌ No se pudieron obtener/crear medidores para los contratos 1/2/3.';
  END IF;

  RAISE NOTICE '📡 Medidores: m1=% m2=% m3=%', m1, m2, m3;

  -- ════════════════════════════════════════════════════════════════════════════
  -- LECTURAS CONTRATO 1
  -- Oct 2025: consumo 8 m³    (lectura 100→108)
  -- Nov 2025: consumo 10 m³   (lectura 108→118)
  -- Dic 2025: consumo 11 m³   (lectura 118→129)
  -- Ene 2026: consumo 9 m³    (lectura 129→138)
  -- SIN lectura en Feb ni Mar 2026 → aparece como "sin lectura este mes"
  -- ════════════════════════════════════════════════════════════════════════════

  -- Oct 2025
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 100.00, 108.00, 8.00, '2025-10-10 09:15:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Oct 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_oct AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  -- Nov 2025
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 108.00, 118.00, 10.00, '2025-11-12 10:00:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Nov 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_nov AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  -- Dic 2025
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 118.00, 129.00, 11.00, '2025-12-09 08:45:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Dic 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_dic AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  -- Ene 2026
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m1, 129.00, 138.00, 9.00, '2026-01-14 09:30:00', 'sincronizado', 'manual', '[TEST] Esc1 Contrato1 Ene 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c1 AND periodo = per_ene AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 1: 4 lecturas Oct 25–Ene 26 (138 m³ acumulado). Sin lectura Mar 2026.';

  -- ════════════════════════════════════════════════════════════════════════════
  -- LECTURAS CONTRATO 2
  -- Nov 2025: consumo 13 m³   (lectura 250→263)  → recibo vencido
  -- Dic 2025: consumo 12 m³   (lectura 263→275)  → recibo pendiente
  -- Feb 2026: consumo 9 m³    (lectura 275→284)  → recibo PAGADO
  -- SIN lectura en Ene ni Mar 2026
  -- ════════════════════════════════════════════════════════════════════════════

  -- Nov 2025
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 250.00, 263.00, 13.00, '2025-11-11 09:00:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Nov 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_nov AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  -- Dic 2025
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 263.00, 275.00, 12.00, '2025-12-10 10:15:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Dic 2025')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_dic AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  -- Feb 2026 (el que está pagado)
  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m2, 275.00, 284.00, 9.00, '2026-02-11 08:30:00', 'sincronizado', 'manual', '[TEST] Esc2 Contrato2 Feb 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c2 AND periodo = per_feb AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 2: 3 lecturas (Nov 25, Dic 25, Feb 26). ultima_lectura=284 m³.';

  -- ════════════════════════════════════════════════════════════════════════════
  -- LECTURAS CONTRATO 3
  -- Feb 2026: consumo 7 m³    (lectura 175→182)  → recibo pendiente con coop pequeña
  -- SIN lecturas anteriores registradas (como si fuera un socio nuevo o con gaps)
  -- ════════════════════════════════════════════════════════════════════════════

  INSERT INTO lecturas (medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora, estado, metodo_captura, observacion)
  VALUES (m3, 175.00, 182.00, 7.00, '2026-02-13 11:00:00', 'sincronizado', 'manual', '[TEST] Esc3 Contrato3 Feb 2026')
  RETURNING id INTO lid;
  n_lecturas := n_lecturas + 1;
  UPDATE recibos SET lectura_id = lid
  WHERE contrato_id = c3 AND periodo = per_feb AND tipo = 'agua' AND notas ILIKE '%[TEST]%' AND lectura_id IS NULL;

  RAISE NOTICE '✅ Contrato 3: 1 lectura (Feb 26, 7 m³). Sin lectura Mar 2026.';

  -- ─── REPORTE ──────────────────────────────────────────────────────────────
  RAISE NOTICE '';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE '✅  LECTURAS HISTÓRICAS CREADAS: % en total', n_lecturas;
  RAISE NOTICE '   El trigger sync_ultima_lectura actualizó ultima_lectura';
  RAISE NOTICE '   en cada medidor automáticamente.';
  RAISE NOTICE '';
  RAISE NOTICE '   📺 DÓNDE VER EN PANTALLA:';
  RAISE NOTICE '   /lecturas          → tabla con las % lecturas históricas', n_lecturas;
  RAISE NOTICE '   /lecturas          → stats: consumo total, lecturas del mes';
  RAISE NOTICE '   /cooperaciones-mayores → 2 cooperaciones grandes + saldos';
  RAISE NOTICE '   /caja              → solo el recibo Feb-2026 pagado (c2)';
  RAISE NOTICE '   /recibos           → todos los recibos, filtrar por pendiente';
  RAISE NOTICE '══════════════════════════════════════════════════════════════';
  RAISE NOTICE 'NOTA: m1, m2, m3 ya NO tienen lectura de Mar 2026 → aparecen';
  RAISE NOTICE '  como «pendientes de lectura» en el capturador de medidores.';

END $$;


-- ============================================================
-- CONSULTAS DE VERIFICACIÓN — pegar en una nueva pestaña SQL
-- para confirmar que todo quedó bien
-- ============================================================

/*

-- Ver resumen de recibos de testing por estado
SELECT
  r.estado,
  r.tipo,
  COUNT(*) AS total,
  SUM(r.total::NUMERIC) AS monto_total
FROM recibos r
WHERE r.notas ILIKE '%[TEST]%'
GROUP BY r.estado, r.tipo
ORDER BY r.tipo, r.estado;

-- Ver todos los recibos de testing con nombre del socio
SELECT
  r.periodo,
  r.tipo,
  r.estado,
  r.total,
  r.notas,
  ci.nombre || ' ' || ci.apellidos AS socio,
  co.numero_contrato
FROM recibos r
JOIN contratos co ON co.id = r.contrato_id
JOIN citizens ci ON ci.id = co.citizen_id
WHERE r.notas ILIKE '%[TEST]%'
ORDER BY co.numero_contrato, r.periodo;

-- Ver cooperaciones de testing con saldos
SELECT
  cs.estado,
  cs.monto_total,
  cs.monto_pagado,
  cs.monto_facturado,
  cs.monto_total - cs.monto_pagado AS saldo_pendiente,
  cc.descripcion AS concepto,
  ci.nombre || ' ' || ci.apellidos AS socio,
  co.numero_contrato
FROM cooperacion_socios cs
JOIN conceptos_cargo cc ON cc.id = cs.concepto_id
JOIN contratos co ON co.id = cs.contrato_id
JOIN citizens ci ON ci.id = co.citizen_id
WHERE cc.clave ILIKE '%-TEST%'
   OR cs.concepto_id IN (SELECT id FROM conceptos_cargo WHERE clave ILIKE '%-TEST%')
ORDER BY cs.monto_total DESC;

-- Ver historial de pagos de cooperación (Esc5)
SELECT
  pc.monto,
  pc.metodo_pago,
  pc.created_at,
  pc.notas
FROM pagos_cooperacion pc
WHERE pc.notas ILIKE '%[TEST]%'
ORDER BY pc.created_at;

-- Ver lecturas de testing con medidor y socio
SELECT
  l.fecha_hora,
  l.lectura_anterior,
  l.lectura_actual,
  l.consumo,
  l.estado,
  l.observacion,
  m.numero_serie,
  ci.nombre || ' ' || ci.apellidos AS socio
FROM lecturas l
JOIN medidores m ON m.id = l.medidor_id
LEFT JOIN contratos co ON co.id = m.contrato_id
LEFT JOIN citizens ci ON ci.id = co.citizen_id
WHERE l.observacion ILIKE '%[TEST]%'
ORDER BY l.fecha_hora;

*/
