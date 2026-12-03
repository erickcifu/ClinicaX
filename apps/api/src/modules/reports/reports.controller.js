import { patientReportQuery, reportQuery } from "./reports.schema.js";
import { getClinicReports, getPatientVisitReport } from "./reports.service.js";

export async function clinicReportController(req, res, next) {
  try { const filters = reportQuery.parse(req.query); const data = await getClinicReports(BigInt(req.auth.clinicId), filters);
    res.set("Cache-Control", "no-store").json({ success: true, data }); } catch (error) { next(error); }
}
export async function patientVisitReportController(req, res, next) {
  try { const filters = patientReportQuery.parse(req.query); const data = await getPatientVisitReport(BigInt(req.auth.clinicId), filters);
    res.set("Cache-Control", "no-store").json({ success: true, data }); } catch (error) { next(error); }
}
