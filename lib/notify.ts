/**
 * notify — Capa sobre Sileo con defaults consistentes para Hydra.
 *
 * Uso básico:
 *   import { notify } from '@/lib/notify';
 *   notify.success('Socio creado', 'El registro fue guardado.');
 *
 * Presets CRUD:
 *   notify.created('Contrato');
 *   notify.updated('Tarifa');
 *   notify.deleted('Concepto');
 *
 * Promesas / server actions:
 *   await notify.async(miServerAction(payload), {
 *     loading: 'Guardando contrato…',
 *     success: 'Contrato guardado',
 *     error:   'No se pudo guardar el contrato',
 *   });
 */

import { sileo } from 'sileo';
import type { SileoOptions } from 'sileo';

type Opts = Omit<SileoOptions, 'title' | 'description'>;

/** Duración estándar (5 s) — éxitos, info, advertencias */
const BASE: Opts = {
  duration: 5000,
  autopilot: { expand: 100, collapse: 4500 },
};

/** Duración extendida (8 s) — errores que el usuario debe leer */
const BASE_LONG: Opts = {
  duration: 8000,
  autopilot: { expand: 100, collapse: 7000 },
};

export const notify = {
  // ─── Tipos básicos ───────────────────────────────────────────────────────────

  success(title: string, description?: string, opts?: Opts) {
    return sileo.success({ ...BASE, title, description, ...opts });
  },

  error(title: string, description?: string, opts?: Opts) {
    return sileo.error({ ...BASE_LONG, title, description, ...opts });
  },

  warning(title: string, description?: string, opts?: Opts) {
    return sileo.warning({ ...BASE, title, description, ...opts });
  },

  info(title: string, description?: string, opts?: Opts) {
    return sileo.info({ ...BASE, title, description, ...opts });
  },

  // ─── Presets CRUD ────────────────────────────────────────────────────────────

  /** Registro creado: notify.created('Socio') */
  created(entity: string) {
    return sileo.success({
      ...BASE,
      title: `${entity} creado`,
      description: 'El registro fue guardado exitosamente.',
    });
  },

  /** Registro actualizado: notify.updated('Contrato') */
  updated(entity: string) {
    return sileo.success({
      ...BASE,
      title: `${entity} actualizado`,
      description: 'Los cambios fueron guardados correctamente.',
    });
  },

  /**
   * Registro desactivado (soft-delete).
   * Usar siempre warning, nunca error — el dato sigue existiendo.
   *
   * notify.deleted('Concepto de cargo')
   */
  deleted(entity: string) {
    return sileo.warning({
      ...BASE,
      title: `${entity} eliminado`,
      description: 'El registro fue desactivado del sistema.',
    });
  },

  /** Error genérico de servidor sin exponer detalles al usuario */
  serverError() {
    return sileo.error({
      ...BASE_LONG,
      title: 'Error del servidor',
      description: 'Ocurrió un error inesperado. Por favor intenta más tarde.',
    });
  },

  // ─── Operaciones asíncronas ──────────────────────────────────────────────────

  /**
   * Envuelve una promesa con loading → success/error automático.
   * Ideal para server actions o llamadas fetch.
   *
   * @example
   * const result = await notify.async(
   *   crearContrato(payload),
   *   {
   *     loading: 'Guardando contrato…',
   *     success: 'Contrato guardado',
   *     error:   'No se pudo guardar el contrato',
   *   }
   * );
   */
  async<T>(
    promise: Promise<T> | (() => Promise<T>),
    opts: {
      loading?: string;
      success?: string;
      error?: string;
    },
  ) {
    return sileo.promise(promise, {
      loading: { title: opts.loading ?? 'Procesando…', duration: null },
      success: { ...BASE,      title: opts.success ?? 'Completado' },
      error:   { ...BASE_LONG, title: opts.error   ?? 'Error al procesar' },
    });
  },

  // ─── Control ─────────────────────────────────────────────────────────────────

  /** Cierra un toast específico por su ID devuelto por las funciones anteriores */
  dismiss: sileo.dismiss,

  /** Cierra todos los toasts (opcionalmente de una posición específica) */
  clear: sileo.clear,
};
