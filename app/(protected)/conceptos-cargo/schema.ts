import { z } from "zod";

// Re-exportar constantes de tipos para uso en formularios
export { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";

const CLAVE_REGEX = /^[A-Z0-9_-]{1,20}$/;

export const conceptoCargoSchema = z.object({
  clave: z
    .string()
    .min(1, "La clave es obligatoria.")
    .max(20, "La clave no puede exceder 20 caracteres.")
    .regex(CLAVE_REGEX, "La clave solo puede contener letras mayúsculas, números, guion y guion bajo."),
  descripcion: z
    .string()
    .min(3, "La descripción debe tener al menos 3 caracteres.")
    .max(255, "La descripción no puede exceder 255 caracteres."),
  tipo: z
    .string()
    .min(1, "El tipo es obligatorio.")
    .max(50, "El tipo no puede exceder 50 caracteres."),
  precio: z.coerce
    .number({ error: "El precio debe ser un número." })
    .min(0, "El precio no puede ser negativo.")
    .max(999999.99, "El precio es demasiado alto."),
  duracion_meses: z.coerce
    .number()
    .int("La duración debe ser un número entero.")
    .min(1, "La duración mínima es 1 mes.")
    .max(120, "La duración máxima es 120 meses.")
    .optional()
    .nullable(),
  fecha_inicio_cobro: z
    .string()
    .optional()
    .nullable(),
}).refine(
  (data) => {
    if (data.tipo === "cooperacion") {
      return data.duracion_meses != null && data.duracion_meses > 0;
    }
    return true;
  },
  { message: "La duración en meses es obligatoria para cooperaciones.", path: ["duracion_meses"] }
).refine(
  (data) => {
    if (data.tipo === "cooperacion") {
      return data.fecha_inicio_cobro != null && data.fecha_inicio_cobro.length > 0;
    }
    return true;
  },
  { message: "La fecha de inicio de cobro es obligatoria para cooperaciones.", path: ["fecha_inicio_cobro"] }
);

export type ConceptoCargoInput = z.infer<typeof conceptoCargoSchema>;
