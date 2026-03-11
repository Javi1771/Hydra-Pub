// types/asambleas.ts
// Tipos del dominio de Gobernanza Comunitaria (Épica 5)

export type EstadoAsamblea = 'programada' | 'en_curso' | 'cerrada' | 'cancelada';
export type EstadoAsistencia = 'presente' | 'ausente' | 'justificado';
export type EstadoCargo = 'pendiente' | 'aplicado' | 'cancelado';

export interface Asamblea {
  id: string;
  titulo: string;
  descripcion: string | null;
  fecha_hora: string;
  lugar: string;
  monto_multa: number;
  estado: EstadoAsamblea;
  notificados: boolean;
  creado_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface AsistenciaAsamblea {
  id: string;
  asamblea_id: string;
  citizen_id: string;
  estado: EstadoAsistencia;
  hora_registro: string | null;
  registrado_por: string | null;
  created_at: string;
  citizen?: {
    nombre: string;
    apellidos: string;
    folio: string;
    email: string | null;
  };
}

export interface CargoPendiente {
  id: string;
  citizen_id: string;
  concepto_id: string | null;
  concepto_clave: string;
  concepto_descripcion: string;
  monto: number;
  motivo: string;
  asamblea_id: string | null;
  estado: EstadoCargo;
  created_at: string;
  updated_at: string;
}

export interface StatsAsamblea {
  total: number;
  programadas: number;
  en_curso: number;
  cerradas: number;
}

export interface DetalleAsamblea {
  asamblea: Asamblea;
  asistencia: AsistenciaAsamblea[];
  presentes: number;
  ausentes: number;
  total: number;
}

// Labels para mostrar en UI
export const ESTADO_ASAMBLEA_LABELS: Record<EstadoAsamblea, string> = {
  programada: 'Programada',
  en_curso: 'En Curso',
  cerrada: 'Cerrada',
  cancelada: 'Cancelada',
};

export const ESTADO_ASAMBLEA_COLORS: Record<EstadoAsamblea, string> = {
  programada: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  en_curso:   'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  cerrada:    'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  cancelada:  'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
};

export const ESTADO_ASISTENCIA_LABELS: Record<EstadoAsistencia, string> = {
  presente:    'Presente',
  ausente:     'Ausente',
  justificado: 'Justificado',
};
