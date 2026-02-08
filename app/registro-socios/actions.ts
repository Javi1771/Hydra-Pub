"use server";

import { createClient } from "@/lib/supabase/server";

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

interface RegistroResult {
  success: boolean;
  error?: string;
  folio?: string;
}

export async function registrarSocio(
  formData: FormData
): Promise<RegistroResult> {
  const supabase = await createClient();

  const folio = formData.get("folio") as string;
  const nombre = formData.get("nombre") as string;
  const apellidos = formData.get("apellidos") as string;
  const curp = formData.get("curp") as string;
  const fechaNacimiento = formData.get("fecha_nacimiento") as string;
  const domicilio = formData.get("domicilio") as string;
  const telefono = formData.get("telefono") as string;
  const email = (formData.get("email") as string) || null;
  const rfc = (formData.get("rfc") as string) || null;
  const huellaHash = (formData.get("huella_hash") as string) || null;

  const actaNacimiento = formData.get("acta_nacimiento") as File | null;
  const ine = formData.get("ine") as File | null;
  const documentoCurp = formData.get("documento_curp") as File | null;

  if (!folio || !nombre || !apellidos || !curp || !fechaNacimiento || !domicilio || !telefono) {
    return { success: false, error: "Faltan campos obligatorios." };
  }

  try {
    // Upload documents in parallel
    const [actaUrl, ineUrl, curpUrl] = await Promise.all([
      subirDocumento(supabase, actaNacimiento, folio, "acta_nacimiento"),
      subirDocumento(supabase, ine, folio, "ine"),
      subirDocumento(supabase, documentoCurp, folio, "documento_curp"),
    ]);

    // Insert into citizens
    const { data: citizen, error: citizenError } = await supabase
      .from("citizens")
      .insert({
        folio,
        nombre,
        apellidos,
        curp,
        fecha_nacimiento: fechaNacimiento,
        domicilio,
        telefono,
        email,
        fuente: "HYDRA",
        photo_url: "",
      })
      .select("id")
      .single();

    if (citizenError) {
      return { success: false, error: `Error al registrar ciudadano: ${citizenError.message}` };
    }

    const citizenId = citizen.id;

    // Insert into citizen_roles and hydra_socio_data in parallel
    const [rolesResult, socioDataResult] = await Promise.all([
      supabase.from("citizen_roles").insert({
        citizen_id: citizenId,
        rol_id: 3,
        vigente: true,
      }),
      supabase.from("hydra_socio_data").insert({
        citizen_id: citizenId,
        rfc,
        acta_nacimiento_url: actaUrl,
        ine_url: ineUrl,
        documento_curp_url: curpUrl,
        huella_hash: huellaHash,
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
