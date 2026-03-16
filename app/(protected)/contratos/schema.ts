import { z } from "zod";

export const registroContratoSchema = z.object({
  numero_contrato: z.string().min(1, "El número de contrato es obligatorio."),
  citizen_id: z.string().uuid("Debe seleccionar un socio válido."),
  direccion_suministro: z
    .string()
    .min(5, "La dirección debe tener al menos 5 caracteres.")
    .max(300, "La dirección no puede exceder 300 caracteres."),
  latitud: z.coerce.number().min(-90).max(90).optional().or(z.literal("")),
  longitud: z.coerce.number().min(-180).max(180).optional().or(z.literal("")),
  numero_serie: z
    .string()
    .min(1, "El número de serie del medidor es obligatorio.")
    .max(50, "El número de serie no puede exceder 50 caracteres."),
  lectura_inicial: z.coerce.number().min(0, "La lectura inicial no puede ser negativa.").default(0),
});

export type RegistroContratoInput = z.infer<typeof registroContratoSchema>;
