import { z } from "zod";
import { getClinicCashSummary, getClinicOverview } from "./clinic-dashboard.service.js";

const noFilters = z.strictObject({});
export async function clinicOverviewController(req, res, next) {
  try {
    noFilters.parse(req.query);
    const data = await getClinicOverview(BigInt(req.auth.clinicId), BigInt(req.auth.userId), req.auth.roles);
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
