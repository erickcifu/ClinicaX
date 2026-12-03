import { z } from "zod";

const id = z.string().regex(/^[1-9]\d{0,18}$/, "El identificador no es válido")
  .refine((value) => /^\d+$/.test(value) && BigInt(value) <= 9223372036854775807n, "El identificador está fuera de rango")
  .transform(BigInt);
const optionalText = (max) => z.string().trim().max(max).default("");
export const prescriptionParams = z.object({ id, consultationId: id });
export const prescriptionDetailParams = prescriptionParams.extend({ prescriptionId: id });
export const prescriptionMedicine = z.strictObject({
  medicamento: z.string().trim().min(1, "Ingresa el medicamento").max(200),
  presentacion: optionalText(150),
  dosis: z.string().trim().min(1, "Ingresa la dosis indicada por el odontólogo").max(150),
  frecuencia: optionalText(150),
  duracion_dias: z.number().int().min(1).max(32767).nullable().default(null),
  via_administracion: optionalText(100),
  indicaciones: optionalText(2000),
});
export const createPrescriptionSchema = z.strictObject({
  medicamentos: z.array(prescriptionMedicine).min(1, "Agrega al menos un medicamento").max(20),
  indicaciones_generales: optionalText(4000),
  clave_idempotencia: z.uuid(),
});
