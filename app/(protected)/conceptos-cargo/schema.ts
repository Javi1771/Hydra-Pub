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
    .number({ invalid_type_error: "El precio debe ser un número." })
    .min(0, "El precio no puede ser negativo.")
    .max(999999.99, "El precio es demasiado alto."),
});

export type ConceptoCargoInput = z.infer<typeof conceptoCargoSchema>;
