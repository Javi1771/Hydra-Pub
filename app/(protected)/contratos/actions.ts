"use server";

import { createClient } from "@/lib/supabase/server";
import { registroContratoSchema } from "./schema";

export interface ContratoResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  numero_contrato?: string;
}

export interface SocioBusqueda {
  id: string;
  folio: string;
  nombre: string;
  apellidos: string;
  curp: string;
  telefono: string;
}

export interface EstadisticasContratos {
  total: number;
  activos: number;
  esteMes: number;
}

export interface ContratoListItem {
  id: string;
  numero_contrato: string;
  direccion_suministro: string;
  estado: string;
  contrato_pdf_url: string | null;
  created_at: string;
  citizen: {
    nombre: string;
    apellidos: string;
    folio: string;
  } | null;
}

function calcularInicialesContrato(nombre: string, apellidos: string): string {
  return `${nombre} ${apellidos}`
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .filter(Boolean)
    .join("");
}

export async function obtenerSiguienteContratoParaSocio(
  nombre: string,
  apellidos: string
): Promise<string> {
  const supabase = await createClient();
  const iniciales = calcularInicialesContrato(nombre, apellidos) || "X";

  // Buscar el consecutivo máximo en TODOS los contratos CTR-* (ambos formatos)
  const { data } = await supabase
    .from("contratos")
    .select("numero_contrato")
    .like("numero_contrato", "CTR-%");

  let maximo = 0;
  for (const row of data ?? []) {
    const match = (row.numero_contrato as string).match(/CTR-(?:[A-Z]+-)?(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maximo) maximo = n;
    }
  }

  return `CTR-${iniciales}-${String(maximo + 1).padStart(6, "0")}`;
}

export async function buscarSocios(query: string): Promise<SocioBusqueda[]> {
  if (!query || query.trim().length < 2) return [];

  const supabase = await createClient();
  const q = query.trim();

  const { data, error } = await supabase
    .from("citizens")
    .select("id, folio, nombre, apellidos, curp, telefono")
    .or(
      `nombre.ilike.%${q}%,apellidos.ilike.%${q}%,curp.ilike.%${q}%,folio.ilike.%${q}%`
    )
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) return [];
  return data ?? [];
}

export async function obtenerEstadisticasContratos(): Promise<EstadisticasContratos> {
  const supabase = await createClient();

  const { count: total } = await supabase
    .from("contratos")
    .select("*", { count: "exact", head: true });

  const { count: activos } = await supabase
    .from("contratos")
    .select("*", { count: "exact", head: true })
    .eq("estado", "activo");

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const { count: esteMes } = await supabase
    .from("contratos")
    .select("*", { count: "exact", head: true })
    .gte("created_at", inicioMes.toISOString());

  return {
    total: total ?? 0,
    activos: activos ?? 0,
    esteMes: esteMes ?? 0,
  };
}

export interface ContratosPaginados {
  contratos: ContratoListItem[];
  total: number;
  totalPaginas: number;
}

export async function obtenerContratos(
  pagina   = 1,
  pageSize = 10,
  query    = "",
): Promise<ContratosPaginados> {
  const supabase = await createClient();
  const q = query.trim();

  // ── Si hay búsqueda por nombre de socio, resolverla primero ──
  let citizenIdsFromSearch: string[] | null = null;
  if (q) {
    const { data: matchedCitizens } = await supabase
      .from("citizens")
      .select("id")
      .or(`nombre.ilike.%${q}%,apellidos.ilike.%${q}%`)
      .limit(200);
    citizenIdsFromSearch = (matchedCitizens ?? []).map((c) => c.id);
  }

  // ── Query principal con paginación y conteo exacto ──
  let baseQuery = supabase
    .from("contratos")
    .select("id, numero_contrato, direccion_suministro, estado, contrato_pdf_url, created_at, citizen_id", { count: "exact" })
    .order("created_at", { ascending: false });

  if (q) {
    const orParts = [
      `numero_contrato.ilike.%${q}%`,
      `direccion_suministro.ilike.%${q}%`,
      `estado.ilike.%${q}%`,
    ];
    if (citizenIdsFromSearch && citizenIdsFromSearch.length > 0) {
      orParts.push(`citizen_id.in.(${citizenIdsFromSearch.join(",")})`);
    }
    baseQuery = baseQuery.or(orParts.join(","));
  }

  const from = (pagina - 1) * pageSize;
  const to   = from + pageSize - 1;

  const { data, error, count } = await baseQuery.range(from, to);

  if (error || !data) return { contratos: [], total: 0, totalPaginas: 0 };

  const total = count ?? 0;

  // ── Resolver nombres de socios para esta página ──
  const citizenIds = [...new Set(data.map((c) => c.citizen_id))];
  const { data: citizens } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos, folio")
    .in("id", citizenIds);

  const citizenMap = new Map(
    (citizens ?? []).map((c) => [c.id, { nombre: c.nombre, apellidos: c.apellidos, folio: c.folio }])
  );

  return {
    contratos: data.map((contrato) => ({
      id: contrato.id,
      numero_contrato: contrato.numero_contrato,
      direccion_suministro: contrato.direccion_suministro,
      estado: contrato.estado,
      contrato_pdf_url: contrato.contrato_pdf_url ?? null,
      created_at: contrato.created_at,
      citizen: citizenMap.get(contrato.citizen_id) ?? null,
    })),
    total,
    totalPaginas: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export interface MedidorInfo {
  numero_serie: string;
  lectura_inicial: string;
  foto_medidor_url: string | null;
}

export interface ContratoDetalle {
  id: string;
  numero_contrato: string;
  direccion_suministro: string;
  latitud: number | null;
  longitud: number | null;
  estado: string;
  firma_url: string | null;
  contrato_pdf_url: string | null;
  created_at: string;
  citizen: {
    id: string;
    folio: string;
    nombre: string;
    apellidos: string;
    curp: string;
    telefono: string;
  } | null;
  medidor: MedidorInfo | null;
}

export async function obtenerContratoDetalle(id: string): Promise<ContratoDetalle | null> {
  const supabase = await createClient();

  const { data: contrato, error } = await supabase
    .from("contratos")
    .select("id, numero_contrato, direccion_suministro, latitud, longitud, estado, firma_url, contrato_pdf_url, created_at, citizen_id")
    .eq("id", id)
    .single();

  if (error || !contrato) return null;

  const { data: citizen } = await supabase
    .from("citizens")
    .select("id, folio, nombre, apellidos, curp, telefono")
    .eq("id", contrato.citizen_id)
    .single();

  const { data: medidor } = await supabase
    .from("medidores")
    .select("numero_serie, lectura_inicial, foto_medidor_url")
    .eq("contrato_id", contrato.id)
    .single();

  return {
    id: contrato.id,
    numero_contrato: contrato.numero_contrato,
    direccion_suministro: contrato.direccion_suministro,
    latitud: contrato.latitud ?? null,
    longitud: contrato.longitud ?? null,
    estado: contrato.estado,
    firma_url: contrato.firma_url ?? null,
    contrato_pdf_url: contrato.contrato_pdf_url ?? null,
    created_at: contrato.created_at,
    citizen: citizen ?? null,
    medidor: medidor ?? null,
  };
}

export async function subirPdfFirmado(
  contratoId: string,
  formData: FormData
): Promise<{ success: boolean; error?: string; url?: string }> {
  const supabase = await createClient();

  const { data: contrato } = await supabase
    .from("contratos")
    .select("numero_contrato")
    .eq("id", contratoId)
    .single();

  if (!contrato) return { success: false, error: "Contrato no encontrado." };

  const pdfFile = formData.get("pdf_firmado") as File | null;
  if (!pdfFile || pdfFile.size === 0) {
    return { success: false, error: "No se seleccionó ningún archivo." };
  }
  if (pdfFile.type !== "application/pdf") {
    return { success: false, error: "El archivo debe ser un PDF." };
  }

  const path = `${contrato.numero_contrato}/contrato-firmado.pdf`;

  const { error: uploadError } = await supabase.storage
    .from("contratos")
    .upload(path, pdfFile, { upsert: true, contentType: "application/pdf" });

  if (uploadError) return { success: false, error: uploadError.message };

  const { data: urlData } = supabase.storage.from("contratos").getPublicUrl(path);

  const { error: updateError } = await supabase
    .from("contratos")
    .update({ contrato_pdf_url: urlData.publicUrl })
    .eq("id", contratoId);

  if (updateError) return { success: false, error: updateError.message };

  return { success: true, url: urlData.publicUrl };
}

export async function registrarContrato(
  formData: FormData
): Promise<ContratoResult> {
  const raw = {
    numero_contrato: formData.get("numero_contrato") as string,
    citizen_id: formData.get("citizen_id") as string,
    direccion_suministro: formData.get("direccion_suministro") as string,
    latitud: (formData.get("latitud") as string) || "",
    longitud: (formData.get("longitud") as string) || "",
    numero_serie: formData.get("numero_serie") as string,
    lectura_inicial: (formData.get("lectura_inicial") as string) || "0",
  };

  const parsed = registroContratoSchema.safeParse(raw);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string;
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return {
      success: false,
      error: "Por favor corrige los errores en el formulario.",
      fieldErrors,
    };
  }

  const {
    numero_contrato,
    citizen_id,
    direccion_suministro,
    latitud,
    longitud,
    numero_serie,
    lectura_inicial,
  } = parsed.data;

  const supabase = await createClient();

  // Guardar firma como base64 directamente en la BD
  const firmaBase64 = formData.get("firma_base64") as string | null;
  const firmaData = firmaBase64 && firmaBase64.length > 0 ? firmaBase64 : null;

  // Upload foto medidor if provided
  const fotoMedidor = formData.get("foto_medidor") as File | null;
  let fotoMedidorUrl: string | null = null;

  if (fotoMedidor && fotoMedidor.size > 0) {
    try {
      const extension = fotoMedidor.name.split(".").pop() || "jpg";
      const path = `${numero_contrato}/medidor.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("contratos")
        .upload(path, fotoMedidor, { upsert: true });

      if (!uploadError) {
        const { data: urlData } = supabase.storage
          .from("contratos")
          .getPublicUrl(path);
        fotoMedidorUrl = urlData.publicUrl;
      }
    } catch {
      // Continue without photo if upload fails
    }
  }

  try {
    // Insert contrato
    const { data: contrato, error: contratoError } = await supabase
      .from("contratos")
      .insert({
        numero_contrato,
        citizen_id,
        direccion_suministro,
        latitud: typeof latitud === "number" ? latitud : null,
        longitud: typeof longitud === "number" ? longitud : null,
        estado: "activo",
        firma_url: firmaData,
        contrato_pdf_url: null,
      })
      .select("id")
      .single();

    if (contratoError) {
      if (contratoError.message.includes("unique") || contratoError.message.includes("duplicate")) {
        return {
          success: false,
          error: "El número de contrato ya existe.",
          fieldErrors: { numero_contrato: ["Este número de contrato ya está registrado."] },
        };
      }
      return { success: false, error: `Error al registrar contrato: ${contratoError.message}` };
    }

    // Insert medidor — ultima_lectura se inicializa igual que lectura_inicial
    const { error: medidorError } = await supabase
      .from("medidores")
      .insert({
        contrato_id:    contrato.id,
        numero_serie,
        lectura_inicial,
        ultima_lectura: lectura_inicial,
        foto_medidor_url: fotoMedidorUrl,
      });

    if (medidorError) {
      if (medidorError.message.includes("unique") || medidorError.message.includes("duplicate")) {
        // Rollback contrato
        await supabase.from("contratos").delete().eq("id", contrato.id);
        return {
          success: false,
          error: "El número de serie del medidor ya existe.",
          fieldErrors: { numero_serie: ["Este número de serie ya está registrado."] },
        };
      }
      return { success: false, error: `Error al registrar medidor: ${medidorError.message}` };
    }

    // Asignar todas las cooperaciones activas al nuevo contrato
    await asignarCooperacionesANuevoContrato(supabase, contrato.id);

    return { success: true, numero_contrato };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error desconocido";
    return { success: false, error: message };
  }
}

// ─── Actualizar lectura inicial del medidor ────────────────────────────────────

export async function actualizarLecturaInicial(
  contratoId: string,
  nuevaLectura: string,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();

  const lectura = nuevaLectura.trim();
  if (!lectura || isNaN(Number(lectura)) || Number(lectura) < 0) {
    return { success: false, error: "La lectura debe ser un número válido mayor o igual a 0." };
  }

  const { error } = await supabase
    .from("medidores")
    .update({ lectura_inicial: lectura, ultima_lectura: lectura, updated_at: new Date().toISOString() })
    .eq("contrato_id", contratoId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Helper: asignar cooperaciones activas a un contrato recién creado ─────────

async function asignarCooperacionesANuevoContrato(
  supabase: Awaited<ReturnType<typeof createClient>>,
  contratoId: string
): Promise<void> {
  const { data: cooperaciones } = await supabase
    .from("conceptos_cargo")
    .select("id, clave, descripcion, precio, duracion_meses, fecha_inicio_cobro")
    .eq("tipo", "cooperacion")
    .eq("activo", true);

  if (!cooperaciones?.length) return;

  const hoy     = new Date().toISOString().slice(0, 10);
  const periodo = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  for (const cc of cooperaciones as {
    id: string; clave: string; descripcion: string;
    precio: string; duracion_meses: number | null; fecha_inicio_cobro: string | null;
  }[]) {
    const precio      = Number(cc.precio);
    const duracion    = cc.duracion_meses ?? 1;
    const cuota       = Math.round((precio / duracion) * 100) / 100;
    const fechaInicio = cc.fecha_inicio_cobro ?? hoy;
    const fechaFin    = new Date(fechaInicio);
    fechaFin.setMonth(fechaFin.getMonth() + duracion);
    const fechaFinStr = fechaFin.toISOString().slice(0, 10);

    // Omitir cooperaciones ya vencidas
    if (fechaFinStr < hoy) continue;

    const { error } = await supabase.from("cooperacion_socios").insert({
      concepto_id:   cc.id,
      contrato_id:   contratoId,
      monto_total:   precio,
      cuota_mensual: cuota,
      fecha_inicio:  fechaInicio,
      fecha_fin:     fechaFinStr,
      estado:        "pendiente",
    });

    // Si ya existe (u otro error), no crear el recibo pendiente
    if (error) continue;

    // Para cooperaciones grandes (>=1000): crear recibo pendiente independiente
    if (precio >= 1000) {
      const { data: recibo } = await supabase
        .from("recibos")
        .insert({
          contrato_id: contratoId,
          periodo,
          tipo:        "cooperacion",
          total:       precio,
          estado:      "pendiente",
        })
        .select("id")
        .single();

      if (recibo) {
        await supabase.from("detalle_recibo").insert({
          recibo_id:                recibo.id,
          concepto_id:              cc.id,
          concepto_clave:           cc.clave,
          concepto_descripcion:     cc.descripcion,
          tipo_concepto:            "cooperacion",
          precio_unitario_aplicado: precio,
          cantidad:                 1,
          subtotal:                 precio,
        });
      }
    }
  }
}
