"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// ── Tipos ────────────────────────────────────────────────────────────────────

export interface TomaImportar {
  medidor: string;
  direccion: string;
}

export interface CiudadanoImportar {
  nombre: string;
  apellidos: string;
  curp: string;
  fechaNacimiento: string;
  domicilio: string;
  telefono?: string;
  email: string;
  rfc: string;
  ocupacion: string;
  estadoCivil: string;
  rolId: 3 | 6;
  tomas: TomaImportar[];
}

export interface ResultadoItem {
  ciudadano: string;
  folio?: string;
  estado: "importado" | "omitido" | "error";
  razon?: string;
  tomas_ok?: number;
  tomas_skip?: number;
}

export interface ResultadoImportacion {
  success: boolean;
  total: number;
  importados: number;
  omitidos: number;
  errores: number;
  error?: string;
  detalles: ResultadoItem[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function calcularIniciales(nombre: string, apellidos: string): string {
  return `${nombre} ${apellidos}`
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function generarFolioExcel(nombre: string, apellidos: string, consecutivo: number): string {
  const iniciales = calcularIniciales(nombre, apellidos);
  return `CZD-${iniciales}-${String(consecutivo).padStart(6, "0")}`;
}

function nextContrato(current: string): string {
  const n = parseInt(current.replace("CTR-", ""), 10);
  return `CTR-${String(n + 1).padStart(4, "0")}`;
}

// ── Verificar preview (qué ya existe en BD) ──────────────────────────────────

export interface PreviewCiudadano extends CiudadanoImportar {
  yaExiste: boolean;
  citizenId?: string;
  folio?: string;
  medidoresExistentes: string[];
}

export async function previewImportacion(
  ciudadanos: CiudadanoImportar[]
): Promise<{ previews: PreviewCiudadano[]; error?: string }> {
  const supabase = await createClient();

  // Obtener CURPs y medidores ya existentes
  const curps = ciudadanos.filter((c) => c.curp).map((c) => c.curp.toUpperCase());
  const medidores = ciudadanos.flatMap((c) => c.tomas.map((t) => t.medidor));

  const [curpResult, medidorResult] = await Promise.all([
    curps.length > 0
      ? supabase.from("citizens").select("id, folio, curp").in("curp", curps)
      : Promise.resolve({ data: [] }),
    medidores.length > 0
      ? supabase.from("medidores").select("numero_serie").in("numero_serie", medidores)
      : Promise.resolve({ data: [] }),
  ]);

  const curpMap = new Map<string, { id: string; folio: string }>(
    (curpResult.data ?? []).map((c) => [c.curp, { id: c.id, folio: c.folio }])
  );
  const medidoresExistentes = new Set<string>(
    (medidorResult.data ?? []).map((m) => m.numero_serie)
  );

  const previews: PreviewCiudadano[] = ciudadanos.map((c) => {
    const existing = c.curp ? curpMap.get(c.curp.toUpperCase()) : undefined;
    return {
      ...c,
      yaExiste: !!existing,
      citizenId: existing?.id,
      folio: existing?.folio,
      medidoresExistentes: c.tomas
        .filter((t) => medidoresExistentes.has(t.medidor))
        .map((t) => t.medidor),
    };
  });

  return { previews };
}

// ── Acción principal de importación ──────────────────────────────────────────

export async function importarDesdeExcel(
  ciudadanos: CiudadanoImportar[]
): Promise<ResultadoImportacion> {
  if (!ciudadanos.length) {
    return { success: false, total: 0, importados: 0, omitidos: 0, errores: 0, error: "No hay datos para importar.", detalles: [] };
  }

  const supabase = await createClient();
  const adminClient = createAdminClient();
  const PASSWORD_TEMPORAL = "12345678";


  // 1. Obtener consecutivo máximo actual (todos los folios CZD-)
  const { data: folioData } = await supabase
    .from("citizens")
    .select("folio")
    .like("folio", "CZD-%");

  let consecutivoActual = (folioData ?? []).reduce((max, r) => {
    const parts = (r.folio as string).split("-");
    const n = parseInt(parts[parts.length - 1], 10);
    return isNaN(n) ? max : Math.max(max, n);
  }, 0);

  // 2. Obtener número de contrato máximo
  const { data: contratoData } = await supabase
    .from("contratos")
    .select("numero_contrato")
    .like("numero_contrato", "CTR-%");

  const nums = (contratoData ?? [])
    .map((r) => parseInt((r.numero_contrato as string).replace("CTR-", ""), 10))
    .filter((n) => !isNaN(n));
  let contratoActual = nums.length > 0 ? `CTR-${String(Math.max(...nums)).padStart(4, "0")}` : "CTR-0000";

  // 3. Verificar qué CURP/medidores ya existen
  const curps = ciudadanos.filter((c) => c.curp).map((c) => c.curp.toUpperCase());
  const todosLosMedidores = ciudadanos.flatMap((c) => c.tomas.map((t) => t.medidor));

  const [existentesCurp, existentesMedidor] = await Promise.all([
    curps.length > 0
      ? supabase.from("citizens").select("id, folio, curp").in("curp", curps)
      : Promise.resolve({ data: [] }),
    todosLosMedidores.length > 0
      ? supabase.from("medidores").select("numero_serie").in("numero_serie", todosLosMedidores)
      : Promise.resolve({ data: [] }),
  ]);

  const curpExistenteMap = new Map<string, string>(
    (existentesCurp.data ?? []).map((c) => [c.curp, c.id])
  );
  const medidoresExistentes = new Set<string>(
    (existentesMedidor.data ?? []).map((m) => m.numero_serie)
  );

  const detalles: ResultadoItem[] = [];
  let importados = 0;
  let omitidos = 0;
  let errores = 0;

  // 4. Procesar cada ciudadano
  for (const ciudadano of ciudadanos) {
    const nombreCompleto = `${ciudadano.nombre} ${ciudadano.apellidos}`.trim();
    let citizenId: string | null = null;
    let folioResultante: string | undefined;

    // Verificar si ya existe por CURP
    if (ciudadano.curp && curpExistenteMap.has(ciudadano.curp.toUpperCase())) {
      citizenId = curpExistenteMap.get(ciudadano.curp.toUpperCase())!;
      // Ciudadano ya existe → solo agregar tomas nuevas
    } else {
      // Crear ciudadano nuevo
      consecutivoActual++;
      const folioNuevo = generarFolioExcel(ciudadano.nombre, ciudadano.apellidos, consecutivoActual);
      folioResultante = folioNuevo;

      const { data: newCitizen, error: citizenError } = await supabase
        .from("citizens")
        .insert({
          folio: folioNuevo,
          nombre: ciudadano.nombre,
          apellidos: ciudadano.apellidos,
          curp: ciudadano.curp ? ciudadano.curp.toUpperCase() : null,
          fecha_nacimiento: ciudadano.fechaNacimiento || null,
          domicilio: ciudadano.domicilio || null,
          telefono: ciudadano.telefono?.trim() || null,
          email: ciudadano.email || null,
          fuente: "EXCEL",
          photo_url: "",
        })
        .select("id")
        .single();

      if (citizenError || !newCitizen) {
        detalles.push({ ciudadano: nombreCompleto, estado: "error", razon: citizenError?.message ?? "Error al crear ciudadano" });
        errores++;
        continue;
      }

      citizenId = newCitizen.id;

      // Crear usuario en auth.users con contraseña temporal
      const folioClean = folioNuevo.toLowerCase().replace(/[^a-z0-9]/g, "");
      const emailAcceso = ciudadano.email?.trim() || `${folioClean}@bunker.local`;
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email: emailAcceso,
        password: PASSWORD_TEMPORAL,
        email_confirm: true,
        user_metadata: { display_name: "-" },
      });

      let authUserId: string;

      if (authError) {
        // Si el email ya existe en auth (importación previa parcial),
        // reusar el auth user existente en lugar de abortar.
        const isDuplicateEmail =
          authError.message.toLowerCase().includes("already registered") ||
          authError.message.toLowerCase().includes("already been registered") ||
          authError.message.toLowerCase().includes("email address") ||
          authError.status === 422;

        if (isDuplicateEmail) {
          // Buscar el usuario existente por email
          const { data: existingUsers } = await adminClient.auth.admin.listUsers();
          const existing = existingUsers?.users?.find((u) => u.email === emailAcceso);
          if (existing) {
            authUserId = existing.id;
          } else {
            // No se pudo recuperar → revertir usando adminClient (bypasa RLS)
            await adminClient.from("citizens").delete().eq("id", citizenId);
            detalles.push({ ciudadano: nombreCompleto, estado: "error", razon: `Error auth (no recuperable): ${authError.message}` });
            errores++;
            continue;
          }
        } else {
          // Error diferente → revertir usando adminClient (bypasa RLS)
          await adminClient.from("citizens").delete().eq("id", citizenId);
          detalles.push({ ciudadano: nombreCompleto, estado: "error", razon: `Error auth: ${authError.message}` });
          errores++;
          continue;
        }
      } else {
        authUserId = authData!.user.id;
      }

      // citizen_roles, user_roles, profiles en paralelo
      await Promise.all([
        supabase.from("citizen_roles").insert({
          citizen_id: citizenId,
          rol_id: ciudadano.rolId,
          vigente: true,
        }),
        adminClient.from("user_roles").insert({
          user_id: authUserId,
          role: "ciudadano",
        }),
        adminClient.from("profiles").upsert({
          id: authUserId,
          citizen_id: citizenId,
          password_temp: true,
        }),
      ]);

      // hydra_socio_data (solo si tiene datos extendidos)
      if (ciudadano.curp || ciudadano.rfc || ciudadano.ocupacion || ciudadano.estadoCivil) {
        await supabase.from("hydra_socio_data").insert({
          citizen_id: citizenId,
          rfc: ciudadano.rfc || null,
          ocupacion: ciudadano.ocupacion || null,
          estado_civil: ciudadano.estadoCivil || null,
        });
      }
    }

    // 5. Crear tomas (contratos + medidores) para este ciudadano
    let tomasOk = 0;
    let tomasSkip = 0;

    for (const toma of ciudadano.tomas) {
      if (medidoresExistentes.has(toma.medidor)) {
        tomasSkip++;
        continue;
      }

      contratoActual = nextContrato(contratoActual);

      const { data: contrato, error: contratoError } = await supabase
        .from("contratos")
        .insert({
          numero_contrato: contratoActual,
          citizen_id: citizenId,
          direccion_suministro: toma.direccion || "Sin dirección",
          estado: "activo",
        })
        .select("id")
        .single();

      if (contratoError || !contrato) {
        tomasSkip++;
        continue;
      }

      await supabase.from("medidores").insert({
        contrato_id: contrato.id,
        numero_serie: toma.medidor,
        lectura_inicial: 0,
        ultima_lectura: 0,
        activo: true,
      });

      medidoresExistentes.add(toma.medidor);
      tomasOk++;
    }

    detalles.push({
      ciudadano: nombreCompleto,
      folio: folioResultante,
      estado: "importado",
      tomas_ok: tomasOk,
      tomas_skip: tomasSkip,
    });
    importados++;
  }

  return {
    success: true,
    total: ciudadanos.length,
    importados,
    omitidos,
    errores,
    detalles,
  };
}
