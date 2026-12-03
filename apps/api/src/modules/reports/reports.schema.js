import { z } from "zod";

const date = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Usa una fecha válida")
  .refine((value) => Number.isFinite(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value, "La fecha no existe");
const dates = { from: date.optional(), to: date.optional() };
const completeRange = (value) => Boolean(value.from) === Boolean(value.to);
export const reportQuery = z.strictObject({ ...dates, groupBy: z.enum(["day", "week", "month", "year"]).default("day") })
  .refine(completeRange, { message: "Indica las dos fechas del período", path: ["to"] });
export const patientReportQuery = z.strictObject({ ...dates, search: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(20) })
  .refine(completeRange, { message: "Indica las dos fechas del período", path: ["to"] });
