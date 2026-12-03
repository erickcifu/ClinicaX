import { z } from "zod";
import { getClinicCashSummary, getClinicOverview } from "./clinic-dashboard.service.js";

const noFilters = z.strictObject({});
const overviewFilters = z.strictObject({ view: z.enum(["upcoming", "today"]).default("upcoming"),
  status: z.enum(["ACTIVE", "ALL", "PROGRAMADA", "CONFIRMADA", "EN_ESPERA", "EN_CONSULTA", "FINALIZADA", "CANCELADA", "NO_ASISTIO"]).default("ACTIVE"),
  page: z.coerce.number().int().min(1).max(100000).default(1) });
export async function clinicOverviewController(req, res, next) {
  try {
    const filters = overviewFilters.parse(req.query);
    const data = await getClinicOverview(BigInt(req.auth.clinicId), BigInt(req.auth.userId), req.auth.roles, new Date(), filters);
    res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { next(error); }
}
export async function clinicCashController(req, res, next) {
  try {
    noFilters.parse(req.query);
    const data = await getClinicCashSummary(BigInt(req.auth.clinicId));
    res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { next(error); }
}
