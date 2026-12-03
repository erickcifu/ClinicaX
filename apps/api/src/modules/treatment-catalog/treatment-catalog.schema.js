import { z } from "zod";

const money = z.string().trim()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Indica un precio positivo o cero con un máximo de dos decimales")
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return `${BigInt(whole)}.${fraction.padEnd(2, "0")}`;
  });
const optionalText = (max) => z.string().trim().max(max).transform((value) => value || null).nullable();
const fields = z.strictObject({
  nombre: z.string().trim().min(2, "El nombre debe tener al menos dos caracteres").max(150),
  codigo: optionalText(40).transform((value) => value?.toUpperCase() ?? null),
  descripcion: optionalText(3000),
  precio_base: money,
  activo: z.boolean(),
});
export const createCatalogTreatmentSchema = fields.extend({
  codigo: fields.shape.codigo.default(null),
  descripcion: fields.shape.descripcion.default(null),
  precio_base: money.default("0.00"),
  activo: z.boolean().default(true),
});
export const updateCatalogTreatmentSchema = fields.partial().extend({
  revision: z.string().regex(/^[a-f0-9]{64}$/, "Vuelve a abrir el tratamiento antes de editarlo"),
}).refine((value) => Object.keys(value).some((key) => key !== "revision"), {
  message: "Indica al menos un dato para actualizar",
});
export const catalogTreatmentParamsSchema = z.object({
  id: z.string().regex(/^[1-9]\d{0,18}$/, "El identificador debe ser un entero positivo")
    .pipe(z.string()
      .refine((value) => BigInt(value) <= 9223372036854775807n, "El identificador está fuera de rango")
      .transform((value) => BigInt(value))),
});
export const catalogTreatmentQuerySchema = z.strictObject({
  q: z.string().trim().max(150).default(""),
  estado: z.enum(["ACTIVO", "INACTIVO", "TODOS"]).default("ACTIVO"),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
