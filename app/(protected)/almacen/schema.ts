import { z } from "zod";
import { CATEGORIAS_MATERIAL, UNIDADES_MEDIDA, MOTIVOS_SALIDA, TIPOS_SALIDA_MOVIMIENTO } from "@/types/almacen";

export const materialSchema = z
  .object({
    codigo: z
      .string()
      .min(1, "El código es requerido")
      .max(50, "Máximo 50 caracteres")
      .trim(),
    nombre: z
      .string()
      .min(1, "El nombre es requerido")
      .max(200, "Máximo 200 caracteres")
      .trim(),
    descripcion: z.string().max(500, "Máximo 500 caracteres").optional().nullable(),
    categoria: z.enum(CATEGORIAS_MATERIAL, {
      errorMap: () => ({ message: "Selecciona una categoría válida" }),
    }),
    unidad_medida: z.enum(UNIDADES_MEDIDA, {
      errorMap: () => ({ message: "Selecciona una unidad de medida" }),
    }),
    ubicacion: z.string().max(100, "Máximo 100 caracteres").optional().nullable(),
    proveedor: z.string().max(200, "Máximo 200 caracteres").optional().nullable(),
    existencias: z
      .number({ invalid_type_error: "Ingresa un número válido" })
      .int("Debe ser un número entero")
      .min(0, "No puede ser negativo"),
    stock_minimo: z
      .number({ invalid_type_error: "Ingresa un número válido" })
      .int("Debe ser un número entero")
      .min(0, "No puede ser negativo"),
    stock_maximo: z
      .number({ invalid_type_error: "Ingresa un número válido" })
      .int("Debe ser un número entero")
      .min(0, "No puede ser negativo"),
    costo_unitario: z
      .number({ invalid_type_error: "Ingresa un número válido" })
      .min(0, "No puede ser negativo")
      .optional()
      .nullable(),
    precio_venta: z
      .number({ invalid_type_error: "Ingresa un número válido" })
      .min(0, "No puede ser negativo")
      .optional()
      .nullable(),
  })
  .refine((d) => d.stock_maximo >= d.stock_minimo, {
    message: "El stock máximo debe ser ≥ al mínimo",
    path: ["stock_maximo"],
  });

export const entradaSchema = z.object({
  material_id: z.string().uuid("ID de material inválido"),
  cantidad: z
    .number({ invalid_type_error: "Ingresa un número válido" })
    .int("Debe ser un número entero")
    .min(1, "Debes ingresar al menos 1 unidad"),
  proveedor: z
    .string()
    .max(200, "Máximo 200 caracteres")
    .optional(),
  costo_unitario: z
    .number({ invalid_type_error: "Ingresa un número válido" })
    .min(0, "No puede ser negativo")
    .optional()
    .nullable(),
  precio_venta: z
    .number({ invalid_type_error: "Ingresa un número válido" })
    .min(0, "No puede ser negativo")
    .optional()
    .nullable(),
  observaciones: z.string().max(500, "Máximo 500 caracteres").optional(),
});

export const salidaSchema = z.object({
  material_id: z.string().uuid("ID de material inválido"),
  cantidad: z
    .number({ invalid_type_error: "Ingresa un número válido" })
    .int("Debe ser un número entero")
    .min(1, "Debes retirar al menos 1 unidad"),
  motivo: z.enum(MOTIVOS_SALIDA, {
    errorMap: () => ({ message: "Selecciona un motivo" }),
  }),
  solicitante: z
    .string()
    .min(1, "El nombre del solicitante es requerido")
    .max(200, "Máximo 200 caracteres")
    .trim(),
  orden_trabajo: z
    .string()
    .min(1, "La orden de trabajo / folio es requerido")
    .max(100, "Máximo 100 caracteres")
    .trim(),
  observaciones: z.string().max(500, "Máximo 500 caracteres").optional(),
  tipo_salida: z.enum(TIPOS_SALIDA_MOVIMIENTO, {
    errorMap: () => ({ message: "Selecciona un tipo de salida" }),
  }),
  proveedor_origen: z.string().max(200, "Máximo 200 caracteres").optional().nullable(),
  precio_venta_aplicado: z
    .number({ invalid_type_error: "Precio inválido" })
    .min(0, "No puede ser negativo")
    .optional()
    .nullable(),
  detalle_por_proveedor: z
    .array(
      z.object({
        proveedor: z.string(),
        cantidad: z.number().int().min(1),
      })
    )
    .optional(),
});
