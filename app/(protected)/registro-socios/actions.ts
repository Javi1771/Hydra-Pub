"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { registroSocioSchema } from "./schema";

export async function verificarCurp(
  curp: string
): Promise<{ existe: boolean; error?: string }> {
  if (!curp || curp.length !== 18) {
    return { existe: false, error: "El CURP debe tener 18 caracteres." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("citizens")
    .select("id")
    .eq("curp", curp.toUpperCase())
    .limit(1);

  if (error) {
    return { existe: false, error: `Error al verificar CURP: ${error.message}` };
  }

  return { existe: data !== null && data.length > 0 };
}

export async function verificarEmail(
  email: string
): Promise<{ existe: boolean; error?: string }> {
  if (!email || !email.includes("@")) {
    return { existe: false, error: "Email inválido." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("citizens")
    .select("id")
    .ilike("email", email.trim())
    .limit(1);

  if (error) {
    return { existe: false, error: `Error al verificar: ${error.message}` };
  }

  return { existe: data !== null && data.length > 0 };
}

export async function verificarRfc(
  rfc: string
): Promise<{ existe: boolean; error?: string }> {
  if (!rfc || rfc.length < 12 || rfc.length > 13) {
    return { existe: false, error: "El RFC debe tener 12 o 13 caracteres." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("hydra_socio_data")
    .select("id")
    .eq("rfc", rfc.toUpperCase())
    .limit(1);

  if (error) {
    return { existe: false, error: `Error al verificar RFC: ${error.message}` };
  }

  return { existe: data !== null && data.length > 0 };
}

// ── Generador de folio CZD-{iniciales}-{consecutivo} ─────────────────────────

function calcularIniciales(nombre: string, apellidos: string): string {
  return `${nombre} ${apellidos}`
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

async function generarFolio(
  supabase: Awaited<ReturnType<typeof createClient>>,
  nombre: string,
  apellidos: string
): Promise<string> {
  const iniciales = calcularIniciales(nombre, apellidos);

  const { data } = await supabase
    .from("citizens")
    .select("folio")
    .like("folio", "CZD-%");

  const maxNum = (data ?? []).reduce((max, r) => {
    const parts = (r.folio as string).split("-");
    const n = parseInt(parts[parts.length - 1], 10);
    return isNaN(n) ? max : Math.max(max, n);
  }, 0);

  return `CZD-${iniciales}-${String(maxNum + 1).padStart(6, "0")}`;
}

export interface CredencialesAcceso {
  nombre: string;
  apellidos: string;
  folio: string;
  emailAcceso: string;
  password: string;
}

export interface RegistroResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  folio?: string;
  credenciales?: CredencialesAcceso;
}

export async function registrarSocio(
  formData: FormData
): Promise<RegistroResult> {
  const raw = {
    nombre: formData.get("nombre") as string,
    apellidos: formData.get("apellidos") as string,
    curp: ((formData.get("curp") as string) || "").toUpperCase(),
    fecha_nacimiento: formData.get("fecha_nacimiento") as string,
    domicilio: formData.get("domicilio") as string,
    telefono: formData.get("telefono") as string,
    email: (formData.get("email") as string) || "",
    rfc: ((formData.get("rfc") as string) || "").toUpperCase(),
    huella_hash: (formData.get("huella_hash") as string) || "",
    latitud: (formData.get("latitud") as string) || "",
    longitud: (formData.get("longitud") as string) || "",
    ocupacion: (formData.get("ocupacion") as string) || "",
    estado_civil: (formData.get("estado_civil") as string) || "",
  };

  const parsed = registroSocioSchema.safeParse(raw);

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

  const { nombre, apellidos, curp, fecha_nacimiento, domicilio, telefono, email, rfc, huella_hash, latitud, longitud, ocupacion, estado_civil } = parsed.data;

  // Verify CURP is not duplicated server-side
  const curpCheck = await verificarCurp(curp);
  if (curpCheck.existe) {
    return {
      success: false,
      error: "El CURP ya se encuentra registrado en el sistema.",
      fieldErrors: { curp: ["Este CURP ya está registrado."] },
    };
  }

  // Verify RFC is not duplicated server-side (only if provided)
  if (rfc) {
    const rfcCheck = await verificarRfc(rfc);
    if (rfcCheck.existe) {
      return {
        success: false,
        error: "El RFC ya se encuentra registrado en el sistema.",
        fieldErrors: { rfc: ["Este RFC ya está registrado."] },
      };
    }
  }

  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Generar folio automáticamente con el nuevo formato CZD-{iniciales}-{consecutivo}
  const folio = await generarFolio(supabase, nombre, apellidos);

  // Email de acceso: real si lo proporcionó, sintético si no
  // Dominio sintético @bunker.local — consistente con el portal ciudadano login route
  const folioClean = folio.toLowerCase().replace(/[^a-z0-9]/g, "");
  const emailAcceso = email || `${folioClean}@bunker.local`;
  const PASSWORD_TEMPORAL = "12345678";

  const actaNacimiento = formData.get("acta_nacimiento") as File | null;
  const ine = formData.get("ine") as File | null;
  const documentoCurp = formData.get("documento_curp") as File | null;

  try {
    const [actaUrl, ineUrl, curpUrl] = await Promise.all([
      subirDocumento(supabase, actaNacimiento, folio, "acta_nacimiento"),
      subirDocumento(supabase, ine, folio, "ine"),
      subirDocumento(supabase, documentoCurp, folio, "documento_curp"),
    ]);

    // 1. Crear ciudadano
    const { data: citizen, error: citizenError } = await supabase
      .from("citizens")
      .insert({
        folio,
        nombre,
        apellidos,
        curp,
        fecha_nacimiento,
        domicilio,
        telefono: telefono || null,
        email: email || null,
        fuente: "HYDRA",
        photo_url: "",
      })
      .select("id")
      .single();

    if (citizenError) {
      return { success: false, error: `Error al registrar ciudadano: ${citizenError.message}` };
    }

    const citizenId = citizen.id;

    // 2. Crear usuario en auth.users con contraseña temporal
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email: emailAcceso,
      password: PASSWORD_TEMPORAL,
      email_confirm: true,
      user_metadata: { display_name: "-" },
    });

    if (authError) {
      // Revertir citizen si falla auth
      await supabase.from("citizens").delete().eq("id", citizenId);
      return { success: false, error: `Error al crear acceso: ${authError.message}` };
    }

    const authUserId = authData.user.id;

    // 3. Asignar rol ciudadano en citizen_roles
    const { error: rolesError } = await supabase.from("citizen_roles").insert({
      citizen_id: citizenId,
      rol_id: 3,
      vigente: true,
    });
    if (rolesError) {
      console.error("[registro] citizen_roles error:", rolesError.message);
      return { success: false, error: `Error al asignar rol: ${rolesError.message}` };
    }

    // 4. Guardar user_roles con el UID de auth.users (NO citizenId)
    const { error: userRolesError } = await adminClient.from("user_roles").insert({
      user_id: authUserId,
      role: "ciudadano",
    });
    if (userRolesError) {
      console.error("[registro] user_roles error:", userRolesError.message, "authUserId:", authUserId);
      return { success: false, error: `Error al registrar acceso: ${userRolesError.message}` };
    }

    // 5. Vincular auth_user_id en citizens + guardar datos socio (paralelo)
    const [updateResult, socioDataResult] = await Promise.all([
      supabase.from("citizens").update({ auth_user_id: authUserId }).eq("id", citizenId),
      supabase.from("hydra_socio_data").insert({
        citizen_id: citizenId,
        rfc: rfc || null,
        acta_nacimiento_url: actaUrl,
        ine_url: ineUrl,
        documento_curp_url: curpUrl,
        huella_hash: huella_hash || null,
        latitud: typeof latitud === "number" ? latitud : null,
        longitud: typeof longitud === "number" ? longitud : null,
        ocupacion: ocupacion || null,
        estado_civil: estado_civil || null,
      }),
    ]);

    if (updateResult.error) {
      console.error("[registro] citizens update auth_user_id error:", updateResult.error.message);
    }
    if (socioDataResult.error) {
      console.error("[registro] hydra_socio_data error:", socioDataResult.error.message);
      return { success: false, error: `Error al guardar datos de socio: ${socioDataResult.error.message}` };
    }

    // 6. Vincular citizen_id en profiles + marcar contraseña temporal
    // El trigger handle_new_user ya insertó el profile con solo `id`.
    // Hacemos un update explícito igual que Bunker para poner citizen_id.
    const { error: profilesError } = await adminClient.from("profiles").upsert({
      id: authUserId,
      citizen_id: citizenId,
      password_temp: true,
    });
    if (profilesError) {
      console.error("[registro] profiles upsert error:", profilesError.message);
    }

    return {
      success: true,
      folio,
      credenciales: {
        nombre,
        apellidos,
        folio,
        emailAcceso,
        password: PASSWORD_TEMPORAL,
      },
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error desconocido";
    return { success: false, error: message };
  }
}

// ── Stats y búsqueda ──

export interface EstadisticasSocios {
  totalHydra: number;
  totalExcel: number;
  esteMes: number;
}

export interface SocioBusqueda {
  id: string;
  folio: string;
  nombre: string;
  apellidos: string;
  curp: string;
  telefono: string;
}

export async function obtenerEstadisticasSocios(): Promise<EstadisticasSocios> {
  const supabase = await createClient();

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const [hydraResult, excelResult, esteMesResult] = await Promise.all([
    supabase.from("citizens").select("*", { count: "exact", head: true }).eq("fuente", "HYDRA"),
    supabase.from("citizens").select("*", { count: "exact", head: true }).eq("fuente", "EXCEL"),
    supabase.from("citizens").select("*", { count: "exact", head: true }).eq("fuente", "HYDRA").gte("created_at", inicioMes.toISOString()),
  ]);

  return {
    totalHydra: hydraResult.count ?? 0,
    totalExcel: excelResult.count ?? 0,
    esteMes:    esteMesResult.count ?? 0,
  };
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

// ── Listado paginado ────────────────────────────────────────────────────────

export type FiltroDocumentos = "todos" | "completos" | "incompletos";
export type FiltroTomas = "todos" | "sin_tomas" | "una" | "dos" | "tres_mas";

export interface SocioListItem {
  id: string;
  folio: string;
  nombre: string;
  apellidos: string;
  curp: string;
  telefono: string;
  email: string | null;
  created_at: string;
  documentos_completos: boolean;
  fuente: string;
  tomas_count: number;
}

export interface PaginacionSocios {
  pagina: number;
  totalPaginas: number;
  total: number;
}

const POR_PAGINA = 5;

export async function listarSocios(
  pagina: number = 1,
  query: string = "",
  filtro: FiltroDocumentos = "todos",
  filtroTomas: FiltroTomas = "todos"
): Promise<{ socios: SocioListItem[]; paginacion: PaginacionSocios }> {
  const supabase = await createClient();

  const { data: rawData } = await supabase
    .from("citizens")
    .select(`
      id, folio, nombre, apellidos, curp, telefono, email, created_at, fuente,
      hydra_socio_data (acta_nacimiento_url, ine_url, documento_curp_url),
      contratos (id)
    `)
    .in("fuente", ["HYDRA", "EXCEL"])
    .order("created_at", { ascending: false });

  const todos: SocioListItem[] = (rawData ?? []).map((c) => {
    const sdArr = c.hydra_socio_data as {
      acta_nacimiento_url: string | null;
      ine_url: string | null;
      documento_curp_url: string | null;
    }[] | null;
    const sd = Array.isArray(sdArr) ? sdArr[0] : sdArr;
    const contratosArr = c.contratos as { id: string }[] | null;
    return {
      id: c.id,
      folio: c.folio,
      nombre: c.nombre,
      apellidos: c.apellidos,
      curp: c.curp,
      telefono: c.telefono,
      email: c.email ?? null,
      created_at: c.created_at,
      documentos_completos: !!(sd?.acta_nacimiento_url && sd?.ine_url && sd?.documento_curp_url),
      fuente: c.fuente ?? "HYDRA",
      tomas_count: Array.isArray(contratosArr) ? contratosArr.length : 0,
    };
  });

  // Filter by search
  const q = query.trim().toLowerCase();
  let filtrados = q
    ? todos.filter(
        (s) =>
          s.nombre?.toLowerCase().includes(q) ||
          s.apellidos?.toLowerCase().includes(q) ||
          s.curp?.toLowerCase().includes(q) ||
          s.folio?.toLowerCase().includes(q)
      )
    : todos;

  // Filter by completeness
  if (filtro === "completos") filtrados = filtrados.filter((s) => s.documentos_completos);
  if (filtro === "incompletos") filtrados = filtrados.filter((s) => !s.documentos_completos);

  // Filter by tomas count
  if (filtroTomas === "sin_tomas") filtrados = filtrados.filter((s) => s.tomas_count === 0);
  else if (filtroTomas === "una") filtrados = filtrados.filter((s) => s.tomas_count === 1);
  else if (filtroTomas === "dos") filtrados = filtrados.filter((s) => s.tomas_count === 2);
  else if (filtroTomas === "tres_mas") filtrados = filtrados.filter((s) => s.tomas_count >= 3);

  const total = filtrados.length;
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const socios = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  return { socios, paginacion: { pagina, totalPaginas, total } };
}

// ── Detalle completo de un socio ────────────────────────────────────────────

export interface SocioDataDetalle {
  id: string;
  rfc: string | null;
  acta_nacimiento_url: string | null;
  ine_url: string | null;
  documento_curp_url: string | null;
  ocupacion: string | null;
  estado_civil: string | null;
  latitud: number | null;
  longitud: number | null;
}

export interface ContratoMedidorDetalle {
  id: string;
  numero_contrato: string;
  direccion_suministro: string;
  estado: string;
  medidor: {
    numero_serie: string;
    lectura_inicial: number | null;
    ultima_lectura: number | null;
  } | null;
}

export interface SocioDetalle {
  id: string;
  folio: string;
  nombre: string;
  apellidos: string;
  curp: string;
  fecha_nacimiento: string | null;
  domicilio: string;
  telefono: string;
  email: string | null;
  fuente: string;
  created_at: string;
  rol_id: number;
  socio_data: SocioDataDetalle | null;
  contratos: ContratoMedidorDetalle[];
}

export async function obtenerSocioDetalle(id: string): Promise<SocioDetalle | null> {
  const supabase = await createClient();

  const { data: citizen } = await supabase
    .from("citizens")
    .select("id, folio, nombre, apellidos, curp, fecha_nacimiento, domicilio, telefono, email, fuente, created_at")
    .eq("id", id)
    .single();

  if (!citizen) return null;

  const [sdResult, contratosResult, rolResult] = await Promise.all([
    supabase
      .from("hydra_socio_data")
      .select("id, rfc, acta_nacimiento_url, ine_url, documento_curp_url, ocupacion, estado_civil, latitud, longitud")
      .eq("citizen_id", id)
      .single(),
    supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, estado")
      .eq("citizen_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("citizen_roles")
      .select("rol_id")
      .eq("citizen_id", id)
      .eq("vigente", true)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const contratos = contratosResult.data ?? [];
  const contratoIds = contratos.map((c) => c.id);

  const medidoresMap: Map<string, { numero_serie: string; lectura_inicial: number | null; ultima_lectura: number | null }> = new Map();
  if (contratoIds.length > 0) {
    const { data: medidores } = await supabase
      .from("medidores")
      .select("contrato_id, numero_serie, lectura_inicial, ultima_lectura")
      .in("contrato_id", contratoIds);
    for (const m of medidores ?? []) {
      medidoresMap.set(m.contrato_id, {
        numero_serie: m.numero_serie,
        lectura_inicial: m.lectura_inicial ?? null,
        ultima_lectura: m.ultima_lectura ?? null,
      });
    }
  }

  return {
    id: citizen.id,
    folio: citizen.folio,
    nombre: citizen.nombre,
    apellidos: citizen.apellidos,
    curp: citizen.curp,
    fecha_nacimiento: citizen.fecha_nacimiento ?? null,
    domicilio: citizen.domicilio,
    telefono: citizen.telefono,
    email: citizen.email ?? null,
    fuente: citizen.fuente,
    created_at: citizen.created_at,
    rol_id: rolResult.data?.[0]?.rol_id ?? 6,
    socio_data: sdResult.data ?? null,
    contratos: contratos.map((c) => ({
      id: c.id,
      numero_contrato: c.numero_contrato,
      direccion_suministro: c.direccion_suministro,
      estado: c.estado,
      medidor: medidoresMap.get(c.id) ?? null,
    })),
  };
}

// ── Actualizar documento de un socio ────────────────────────────────────────

export async function actualizarDocumentoSocio(
  formData: FormData
): Promise<{ success: boolean; url?: string; error?: string }> {
  const socioDataId = formData.get("socio_data_id") as string;
  const tipo = formData.get("tipo") as "acta_nacimiento" | "ine" | "documento_curp";
  const folio = formData.get("folio") as string;
  const file = formData.get("archivo") as File | null;

  if (!socioDataId || !tipo || !folio) {
    return { success: false, error: "Datos incompletos." };
  }
  if (!file || file.size === 0) {
    return { success: false, error: "No se seleccionó ningún archivo." };
  }

  const supabase = await createClient();

  const extension = file.name.split(".").pop() || "pdf";
  const path = `${folio}/${tipo}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from("documentos-socios")
    .upload(path, file, { upsert: true });

  if (uploadError) {
    return { success: false, error: `Error al subir archivo: ${uploadError.message}` };
  }

  const { data: urlData } = supabase.storage.from("documentos-socios").getPublicUrl(path);
  const url = urlData.publicUrl;

  const updateField: Record<string, string> = {
    acta_nacimiento: "acta_nacimiento_url",
    ine: "ine_url",
    documento_curp: "documento_curp_url",
  };

  const { error: updateError } = await supabase
    .from("hydra_socio_data")
    .update({ [updateField[tipo]]: url })
    .eq("id", socioDataId);

  if (updateError) {
    return { success: false, error: `Error al actualizar registro: ${updateError.message}` };
  }

  return { success: true, url };
}

// ── Actualizar lectura inicial de un medidor ─────────────────────────────────

export async function actualizarLecturaInicialMedidor(
  contratoId: string,
  nuevaLectura: number
): Promise<{ success: boolean; error?: string }> {
  if (!contratoId || isNaN(nuevaLectura) || nuevaLectura < 0) {
    return { success: false, error: "Datos inválidos." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("medidores")
    .update({
      lectura_inicial:       nuevaLectura,
      ultima_lectura:        nuevaLectura,
      ultima_lectura_fecha:  new Date().toISOString(),
    })
    .eq("contrato_id", contratoId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ── Actualizar datos personales del ciudadano ─────────────────────────────────

export interface ActualizarDatosResult {
  success: boolean;
  error?: string;
  newSocioDataId?: string;
}

export async function actualizarDatosCiudadano(
  citizenId: string,
  socioDataId: string | null,
  data: {
    nombre: string;
    apellidos: string;
    curp: string;
    fecha_nacimiento: string;
    domicilio: string;
    telefono: string;
    email: string;
    rfc: string;
    ocupacion: string;
    estado_civil: string;
  }
): Promise<ActualizarDatosResult> {
  const supabase = await createClient();

  // Update citizens table
  const { error: citizenError } = await supabase
    .from("citizens")
    .update({
      nombre: data.nombre || undefined,
      apellidos: data.apellidos || undefined,
      curp: data.curp ? data.curp.toUpperCase() : undefined,
      fecha_nacimiento: data.fecha_nacimiento || undefined,
      domicilio: data.domicilio || undefined,
      telefono: data.telefono || undefined,
      email: data.email || null,
    })
    .eq("id", citizenId);

  if (citizenError) return { success: false, error: citizenError.message };

  // Update or create hydra_socio_data
  const extData = {
    rfc: data.rfc ? data.rfc.toUpperCase() : null,
    ocupacion: data.ocupacion || null,
    estado_civil: data.estado_civil || null,
  };

  if (socioDataId) {
    const { error } = await supabase
      .from("hydra_socio_data")
      .update(extData)
      .eq("id", socioDataId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } else {
    const { data: newSd, error } = await supabase
      .from("hydra_socio_data")
      .insert({ citizen_id: citizenId, ...extData })
      .select("id")
      .single();
    if (error) return { success: false, error: error.message };
    return { success: true, newSocioDataId: newSd?.id };
  }
}

// ── Verificar completud y actualizar rol ──────────────────────────────────────

export async function verificarYActualizarRol(
  citizenId: string
): Promise<{ rolActualizado: boolean; nuevoRol?: number; error?: string }> {
  const supabase = await createClient();

  const [ciudadanoResult, sdResult, rolResult] = await Promise.all([
    supabase.from("citizens").select("nombre, apellidos, curp, fecha_nacimiento, domicilio, telefono").eq("id", citizenId).single(),
    supabase.from("hydra_socio_data").select("acta_nacimiento_url, ine_url, documento_curp_url").eq("citizen_id", citizenId).single(),
    supabase.from("citizen_roles").select("rol_id").eq("citizen_id", citizenId).eq("vigente", true).order("created_at", { ascending: false }).limit(1),
  ]);

  const c = ciudadanoResult.data;
  const sd = sdResult.data;
  const rolActual = rolResult.data?.[0]?.rol_id ?? 6;

  const completo = !!(
    c?.nombre && c?.apellidos && c?.curp && c?.fecha_nacimiento &&
    c?.domicilio && c?.telefono &&
    sd?.acta_nacimiento_url && sd?.ine_url && sd?.documento_curp_url
  );

  if (completo && rolActual !== 3) {
    const { error } = await supabase
      .from("citizen_roles")
      .update({ rol_id: 3 })
      .eq("citizen_id", citizenId)
      .eq("vigente", true);
    if (error) return { rolActualizado: false, error: error.message };
    return { rolActualizado: true, nuevoRol: 3 };
  }

  return { rolActualizado: false };
}

// ── Upload helper (internal) ─────────────────────────────────────────────────

async function subirDocumento(
  supabase: Awaited<ReturnType<typeof createClient>>,
  file: File | null,
  folio: string,
  tipo: string
): Promise<string | null> {
  if (!file || file.size === 0) return null;

  const extension = file.name.split(".").pop() || "pdf";
  const path = `${folio}/${tipo}.${extension}`;

  const { error } = await supabase.storage
    .from("documentos-socios")
    .upload(path, file, { upsert: true });

  if (error) {
    throw new Error(`Error al subir ${tipo}: ${error.message}`);
  }

  const { data: urlData } = supabase.storage
    .from("documentos-socios")
    .getPublicUrl(path);

  return urlData.publicUrl;
}
