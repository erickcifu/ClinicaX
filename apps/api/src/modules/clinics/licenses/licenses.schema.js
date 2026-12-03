import { z } from "zod";

import { clinicIdSchema } from "../clinics.schema.js";

export const licenseParamsSchema = clinicIdSchema.extend({
  licenseId: clinicIdSchema.shape.id,
});

const day = z.iso.date().transform((value) => new Date(`${value}T00:00:00Z`));
const amount = z.string().trim().regex(
  /^\d{1,10}(\.\d{1,2})?$/,
  "Ingresa una cuota en quetzales con hasta dos decimales"
);

export const createLicenseSchema = z.strictObject({
  plan: z.string().trim().min(1).max(50),
  fecha_inicio: day,
  fecha_fin: day,
  cuota_gtq: amount,
}).refine(
  ({ fecha_inicio, fecha_fin }) => fecha_fin >= fecha_inicio,
  { path: ["fecha_fin"], message: "La fecha de fin debe ser igual o posterior al inicio" }
);

export const updateLicenseFeeSchema = z.strictObject({
  cuota_gtq: amount,
});

export const recordLicensePaymentSchema = z.strictObject({
  cuota_gtq: amount,
  referencia_pago: z.string().trim().min(1).max(150),
});
