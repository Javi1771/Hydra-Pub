import { z } from "zod";

const CURP_REGEX = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;
const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const PHONE_REGEX = /^\d{10}$/;

export const registroSocioSchema = z.object({
  folio: z.string().min(1, "El folio es obligatorio."),
  nombre: z
    .string()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100, "El nombre no puede exceder 100 caracteres."),
  apellidos: z
    .string()
    .min(2, "Los apellidos deben tener al menos 2 caracteres.")
    .max(150, "Los apellidos no pueden exceder 150 caracteres."),
  curp: z
    .string()
    .length(18, "El CURP debe tener exactamente 18 caracteres.")
    .regex(CURP_REGEX, "El formato del CURP no es válido."),
  fecha_nacimiento: z
    .string()
    .min(1, "La fecha de nacimiento es obligatoria.")
    .refine(
      (val) => {
        const date = new Date(val);
        return !isNaN(date.getTime()) && date < new Date();
      },
      { message: "La fecha de nacimiento debe ser anterior a hoy." }
    ),
  domicilio: z
    .string()
    .min(5, "El domicilio debe tener al menos 5 caracteres.")
    .max(300, "El domicilio no puede exceder 300 caracteres."),
  telefono: z
    .string()
    .regex(PHONE_REGEX, "El teléfono debe tener exactamente 10 dígitos."),
  email: z
    .string()
    .email("El formato del email no es válido.")
    .or(z.literal(""))
    .optional(),
  rfc: z
    .string()
    .regex(RFC_REGEX, "El formato del RFC no es válido.")
    .or(z.literal(""))
    .optional(),
  huella_hash: z.string().optional(),
  latitud: z.coerce.number().min(-90).max(90).optional().or(z.literal("")),
  longitud: z.coerce.number().min(-180).max(180).optional().or(z.literal("")),
});

export type RegistroSocioInput = z.infer<typeof registroSocioSchema>;
