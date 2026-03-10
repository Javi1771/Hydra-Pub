'use server';

import { createClient } from '@/lib/supabase/server';
import { nuevaAsambleaSchema } from './schema';
import { enviarCredencialAsamblea } from '@/lib/email';
import QRCode from 'qrcode';

// ─── Tipos de respuesta ────────────────────────────────────────────────────────

export interface ActionResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export interface CrearAsambleaResult extends ActionResult {
  id?: string;
  totalSocios?: number;
}

export interface EnviarNotificacionesResult extends ActionResult {
  enviados?: number;
  sinEmail?: number;
  errores?: number;
}

export interface CerrarAsambleaResult extends ActionResult {
  multasGeneradas?: number;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function obtenerEstadisticasAsambleas() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('asambleas')
    .select('estado');

  if (error || !data) return { total: 0, programadas: 0, en_curso: 0, cerradas: 0 };

  return {
    total:      data.length,
    programadas: data.filter(a => a.estado === 'programada').length,
    en_curso:    data.filter(a => a.estado === 'en_curso').length,
    cerradas:    data.filter(a => a.estado === 'cerrada').length,
  };
}

export async function obtenerAsambleas() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('asambleas')
    .select('*')
    .order('fecha_hora', { ascending: false });

  if (error || !data) return [];

  // Enriquecer con conteo de asistencia
  const enriched = await Promise.all(
    data.map(async (asamblea) => {
      const { count: presentes } = await supabase
        .from('asistencia_asamblea')
        .select('*', { count: 'exact', head: true })
        .eq('asamblea_id', asamblea.id)
        .eq('estado', 'presente');

      const { count: total } = await supabase
        .from('asistencia_asamblea')
        .select('*', { count: 'exact', head: true })
        .eq('asamblea_id', asamblea.id);

      return { ...asamblea, presentes: presentes ?? 0, total: total ?? 0 };
    })
  );

  return enriched;
}

export async function obtenerDetalleAsamblea(id: string) {
  const supabase = await createClient();

  const { data: asamblea, error } = await supabase
    .from('asambleas')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !asamblea) return null;

  const { data: asistenciaRaw } = await supabase
    .from('asistencia_asamblea')
    .select('*')
    .eq('asamblea_id', id)
    .order('hora_registro', { ascending: false, nullsFirst: false });

  const asistencia = asistenciaRaw ?? [];

  // Enriquecer con datos del socio desde citizens
  const enriched = await Promise.all(
    asistencia.map(async (a) => {
      const { data: citizen } = await supabase
        .from('citizens')
        .select('nombre, apellidos, folio, email')
        .eq('id', a.citizen_id)
        .single();
      return { ...a, citizen: citizen ?? undefined };
    })
  );

  const presentes = enriched.filter(a => a.estado === 'presente').length;
  const ausentes  = enriched.filter(a => a.estado === 'ausente').length;

  return {
    asamblea,
    asistencia: enriched,
    presentes,
    ausentes,
    total: enriched.length,
  };
}

// ─── Mutaciones ───────────────────────────────────────────────────────────────

export async function crearAsamblea(formData: FormData): Promise<CrearAsambleaResult> {
  const raw = {
    titulo:      formData.get('titulo'),
    descripcion: formData.get('descripcion') || undefined,
    fecha_hora:  formData.get('fecha_hora'),
    lugar:       formData.get('lugar'),
  };

  const parsed = nuevaAsambleaSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: 'Datos inválidos',
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createClient();

  // Crear asamblea
  const { data: asamblea, error } = await supabase
    .from('asambleas')
    .insert({
      titulo:      parsed.data.titulo,
      descripcion: parsed.data.descripcion ?? null,
      fecha_hora:  new Date(parsed.data.fecha_hora).toISOString(),
      lugar:       parsed.data.lugar,
    })
    .select('id')
    .single();

  if (error || !asamblea) {
    return { success: false, error: error?.message ?? 'Error al crear la asamblea' };
  }

  // Cargar socios activos y pre-registrarlos como 'ausente'
  const { data: socios } = await supabase
    .from('citizens')
    .select('id');

  if (socios && socios.length > 0) {
    const registros = socios.map(s => ({
      asamblea_id: asamblea.id,
      citizen_id:  s.id,
      estado:      'ausente',
    }));

    // Insertar en lotes de 100 para no exceder límites
    for (let i = 0; i < registros.length; i += 100) {
      await supabase
        .from('asistencia_asamblea')
        .insert(registros.slice(i, i + 100));
    }
  }

  return { success: true, id: asamblea.id, totalSocios: socios?.length ?? 0 };
}

export async function iniciarAsamblea(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('asambleas')
    .update({ estado: 'en_curso' })
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function registrarAsistencia(
  asambleaId: string,
  citizenId: string
): Promise<ActionResult & { socio?: { nombre: string; apellidos: string; folio: string } }> {
  const supabase = await createClient();

  // Verificar que el socio pertenece a esta asamblea
  const { data: registro } = await supabase
    .from('asistencia_asamblea')
    .select('id, estado')
    .eq('asamblea_id', asambleaId)
    .eq('citizen_id', citizenId)
    .single();

  if (!registro) {
    return { success: false, error: 'Socio no registrado en esta asamblea' };
  }

  if (registro.estado === 'presente') {
    // Obtener datos del socio para mostrar en UI
    const { data: citizen } = await supabase
      .from('citizens')
      .select('nombre, apellidos, folio')
      .eq('id', citizenId)
      .single();

    return {
      success: true,
      error: 'ya_registrado',
      socio: citizen ?? undefined,
    };
  }

  const { error } = await supabase
    .from('asistencia_asamblea')
    .update({ estado: 'presente', hora_registro: new Date().toISOString() })
    .eq('asamblea_id', asambleaId)
    .eq('citizen_id', citizenId);

  if (error) return { success: false, error: error.message };

  const { data: citizen } = await supabase
    .from('citizens')
    .select('nombre, apellidos, folio')
    .eq('id', citizenId)
    .single();

  return { success: true, socio: citizen ?? undefined };
}

export async function enviarNotificaciones(
  asambleaId: string
): Promise<EnviarNotificacionesResult> {
  const supabase = await createClient();

  const { data: asamblea } = await supabase
    .from('asambleas')
    .select('*')
    .eq('id', asambleaId)
    .single();

  if (!asamblea) return { success: false, error: 'Asamblea no encontrada' };

  const fechaHora = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'America/Mazatlan',
  }).format(new Date(asamblea.fecha_hora));

  const { data: asistencia } = await supabase
    .from('asistencia_asamblea')
    .select('citizen_id')
    .eq('asamblea_id', asambleaId);

  if (!asistencia || asistencia.length === 0) {
    return { success: false, error: 'No hay socios registrados en esta asamblea' };
  }

  let enviados = 0;
  let sinEmail = 0;
  let errores  = 0;

  console.log(`[email] Procesando ${asistencia.length} registros de asistencia para asamblea ${asambleaId}`);

  for (const registro of asistencia) {
    const { data: citizen } = await supabase
      .from('citizens')
      .select('nombre, apellidos, folio, email')
      .eq('id', registro.citizen_id)
      .single();

    if (!citizen?.email) {
      console.log(`[email] Sin email: citizen_id=${registro.citizen_id}`);
      sinEmail++;
      continue;
    }

    // Saltar emails claramente falsos (dominios de prueba) o cuentas genéricas fake
    const emailLower = citizen.email.toLowerCase();
    const esFake =
      emailLower.endsWith('@example.com') ||
      emailLower.endsWith('@ejemplo.com') ||
      emailLower.endsWith('@test.com') ||
      emailLower === 'tu@ejemplo.com' ||
      // Gmail genéricos claramente de prueba
      emailLower === 'abs@gmail.com' ||
      emailLower === 'fresita@gmail.com' ||
      emailLower === 'rober@gmail.com' ||
      emailLower === 'mario@gmail.com' ||
      emailLower === 'rulo@gmail.com';

    if (esFake) {
      console.log(`[email] Saltando email de prueba: ${citizen.email}`);
      sinEmail++;
      continue;
    }

    console.log(`[email] Intentando enviar a ${citizen.email} (${citizen.folio})`);

    // Generar QR con el citizen_id
    const qrDataUrl = await QRCode.toDataURL(registro.citizen_id, {
      width: 300,
      margin: 2,
      color: { dark: '#0A4F6F', light: '#FFFFFF' },
    });

    const result = await enviarCredencialAsamblea({
      to:            citizen.email,
      nombreSocio:   `${citizen.nombre} ${citizen.apellidos}`,
      tituloAsamblea: asamblea.titulo,
      fechaHora,
      lugar:         asamblea.lugar,
      qrDataUrl,
      folio:         citizen.folio,
    });

    if (result.success) {
      console.log(`[email] ✓ Enviado a ${citizen.email}`);
      enviados++;
    } else {
      console.error(`[email] ✗ Error enviando a ${citizen.email}:`, result.error);
      errores++;
    }
  }

  console.log(`[email] Resumen: enviados=${enviados}, sinEmail=${sinEmail}, errores=${errores}`);

  // Marcar como notificados si al menos uno se envió
  if (enviados > 0) {
    await supabase
      .from('asambleas')
      .update({ notificados: true })
      .eq('id', asambleaId);
  }

  return { success: true, enviados, sinEmail, errores };
}

export async function cerrarAsamblea(id: string): Promise<CerrarAsambleaResult> {
  const supabase = await createClient();

  const { data: asamblea } = await supabase
    .from('asambleas')
    .select('id')
    .eq('id', id)
    .single();

  if (!asamblea) return { success: false, error: 'Asamblea no encontrada' };

  // Leer precio desde conceptos_cargo (fuente única de verdad — Opción A)
  const { data: conceptoMulta } = await supabase
    .from('conceptos_cargo')
    .select('id, clave, descripcion, precio')
    .eq('clave', 'MULTA-ASAMBLEA')
    .eq('activo', true)
    .single();

  // Obtener ausentes
  const { data: ausentes } = await supabase
    .from('asistencia_asamblea')
    .select('citizen_id')
    .eq('asamblea_id', id)
    .eq('estado', 'ausente');

  let multasGeneradas = 0;

  const montoMulta = Number(conceptoMulta?.precio ?? 0);

  if (ausentes && ausentes.length > 0 && montoMulta > 0) {
    const cargos = ausentes.map(a => ({
      citizen_id:           a.citizen_id,
      concepto_id:          conceptoMulta?.id ?? null,
      concepto_clave:       conceptoMulta?.clave ?? 'MULTA-ASAMBLEA',
      concepto_descripcion: conceptoMulta?.descripcion ?? 'Multa por Inasistencia a Asamblea',
      monto:                montoMulta,  // precio congelado desde conceptos_cargo (HYD-19)
      motivo:               `Inasistencia a asamblea`,
      asamblea_id:          id,
      estado:               'pendiente',
    }));

    const { error: cargoError } = await supabase
      .from('cargos_pendientes')
      .insert(cargos);

    if (!cargoError) multasGeneradas = cargos.length;
  }

  // Cerrar asamblea
  const { error } = await supabase
    .from('asambleas')
    .update({ estado: 'cerrada' })
    .eq('id', id);

  if (error) return { success: false, error: error.message };

  return { success: true, multasGeneradas };
}

export async function editarAsamblea(id: string, formData: FormData): Promise<ActionResult> {
  const raw = {
    titulo:      formData.get('titulo'),
    descripcion: formData.get('descripcion') || undefined,
    fecha_hora:  formData.get('fecha_hora'),
    lugar:       formData.get('lugar'),
  };

  const parsed = nuevaAsambleaSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: 'Datos inválidos',
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createClient();

  // Solo se puede editar si está programada
  const { data: asamblea } = await supabase
    .from('asambleas')
    .select('estado')
    .eq('id', id)
    .single();

  if (!asamblea) return { success: false, error: 'Asamblea no encontrada' };
  if (asamblea.estado !== 'programada') {
    return { success: false, error: 'Solo se pueden editar asambleas con estado "Programada"' };
  }

  const { error } = await supabase
    .from('asambleas')
    .update({
      titulo:      parsed.data.titulo,
      descripcion: parsed.data.descripcion ?? null,
      fecha_hora:  new Date(parsed.data.fecha_hora).toISOString(),
      lugar:       parsed.data.lugar,
    })
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function eliminarAsamblea(id: string): Promise<ActionResult> {
  const supabase = await createClient();

  // Solo se puede eliminar si está programada
  const { data: asamblea } = await supabase
    .from('asambleas')
    .select('estado')
    .eq('id', id)
    .single();

  if (!asamblea) return { success: false, error: 'Asamblea no encontrada' };
  if (asamblea.estado !== 'programada') {
    return { success: false, error: 'Solo se pueden eliminar asambleas con estado "Programada"' };
  }

  // asistencia_asamblea se borra en cascada (ON DELETE CASCADE)
  const { error } = await supabase
    .from('asambleas')
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function buscarSocioPorTexto(query: string) {
  if (!query || query.trim().length < 2) return [];

  const supabase = await createClient();
  const q = `%${query.trim()}%`;

  const { data, error } = await supabase
    .from('citizens')
    .select('id, folio, nombre, apellidos, email')
    .or(`nombre.ilike.${q},apellidos.ilike.${q},folio.ilike.${q}`)
    .limit(10);

  if (error || !data) return [];
  return data;
}
