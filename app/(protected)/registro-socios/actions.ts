"use server";

import { createClient } from "@/lib/supabase/server";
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

export async function obtenerSiguienteFolio(): Promise<string> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("citizens")
    .select("folio")
    .like("folio", "HY-%")
    .order("folio", { ascending: false })
    .limit(1);

  if (!data || data.length === 0) {
    return "HY-001";
  }

  const ultimoFolio = data[0].folio as string;
  const numero = parseInt(ultimoFolio.replace("HY-", ""), 10);
  const siguienteNumero = (numero + 1).toString().padStart(3, "0");
  return `HY-${siguienteNumero}`;
}

export interface RegistroResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  folio?: string;
}

export async function registrarSocio(
  formData: FormData
): Promise<RegistroResult> {
  const raw = {
    folio: formData.get("folio") as string,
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

  const { folio, nombre, apellidos, curp, fecha_nacimiento, domicilio, telefono, email, rfc, huella_hash, latitud, longitud } = parsed.data;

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

  const actaNacimiento = formData.get("acta_nacimiento") as File | null;
  const ine = formData.get("ine") as File | null;
  const documentoCurp = formData.get("documento_curp") as File | null;

  try {
    const [actaUrl, ineUrl, curpUrl] = await Promise.all([
      subirDocumento(supabase, actaNacimiento, folio, "acta_nacimiento"),
      subirDocumento(supabase, ine, folio, "ine"),
      subirDocumento(supabase, documentoCurp, folio, "documento_curp"),
    ]);

    const { data: citizen, error: citizenError } = await supabase
      .from("citizens")
      .insert({
        folio,
        nombre,
        apellidos,
        curp,
        fecha_nacimiento,
        domicilio,
        telefono,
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

    const [rolesResult, socioDataResult] = await Promise.all([
      supabase.from("citizen_roles").insert({
        citizen_id: citizenId,
        rol_id: 3,
        vigente: true,
      }),
      supabase.from("hydra_socio_data").insert({
        citizen_id: citizenId,
        rfc: rfc || null,
        acta_nacimiento_url: actaUrl,
        ine_url: ineUrl,
        documento_curp_url: curpUrl,
        huella_hash: huella_hash || null,
        latitud: typeof latitud === "number" ? latitud : null,
        longitud: typeof longitud === "number" ? longitud : null,
      }),
    ]);

    if (rolesResult.error) {
      return { success: false, error: `Error al asignar rol: ${rolesResult.error.message}` };
    }

    if (socioDataResult.error) {
      return { success: false, error: `Error al guardar datos de socio: ${socioDataResult.error.message}` };
    }

    return { success: true, folio };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error desconocido";
    return { success: false, error: message };
  }
}

// ── Stats y búsqueda ──

export interface EstadisticasSocios {
  total: number;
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

  const { count: total } = await supabase
    .from("citizens")
    .select("*", { count: "exact", head: true });

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const { count: esteMes } = await supabase
    .from("citizens")
    .select("*", { count: "exact", head: true })
    .gte("created_at", inicioMes.toISOString());

  return {
    total: total ?? 0,
    esteMes: esteMes ?? 0,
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
