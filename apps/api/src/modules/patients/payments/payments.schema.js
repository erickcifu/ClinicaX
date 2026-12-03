import { z } from "zod";
import { cents } from "./payments.money.js";

const id = z.string().regex(/^[1-9]\d{0,18}$/, "El identificador no es válido")
  .refine((value) => /^\d+$/.test(value) && BigInt(value) <= 9223372036854775807n, "El identificador está fuera de rango")
  .transform(BigInt);
export const paymentParams = z.object({ id });
export const cancellationParams = z.object({ id, paymentId: id });
export const createPaymentSchema = z.strictObject({
  monto: z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Ingresa un monto con hasta dos decimales")
    .refine((value) => /^\d{1,10}(\.\d{1,2})?$/.test(value) && cents(value) > 0n, "El monto debe ser mayor que cero"),
  metodo_pago: z.enum(["EFECTIVO", "TARJETA", "TRANSFERENCIA", "DEPOSITO"]),
  referencia: z.string().trim().max(150).default(""),
  observaciones: z.string().trim().max(1000).default(""),
  id_consulta: id.nullable().default(null),
  clave_idempotencia: z.uuid(),
}).refine((data) => data.metodo_pago === "EFECTIVO" || data.referencia.length > 0, {
  path: ["referencia"], message: "Ingresa la referencia del pago",
});
export const cancelPaymentSchema = z.strictObject({
  motivo: z.string().trim().min(5, "Explica el motivo de la anulación").max(500),
});
