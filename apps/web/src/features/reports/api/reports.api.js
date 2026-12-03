import { http } from "../../../services/http.js";

export async function getClinicReports(filters, signal) {
  return (await http.get("/api/v1/reports/summary", { params: filters, signal })).data.data;
}
export async function getPatientVisitReport(filters, signal) {
  return (await http.get("/api/v1/reports/patients", { params: filters, signal })).data.data;
}
