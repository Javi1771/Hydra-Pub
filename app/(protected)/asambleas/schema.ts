import { z } from 'zod';

export const nuevaAsambleaSchema = z.object({
  titulo: z.string().min(5, 'El título debe tener al menos 5 caracteres'),
  descripcion: z.string().optional(),
  fecha_hora: z.string().min(1, 'La fecha y hora son requeridas'),
  lugar: z.string().min(3, 'El lugar debe tener al menos 3 caracteres'),
});

export type NuevaAsambleaInput = z.infer<typeof nuevaAsambleaSchema>;
