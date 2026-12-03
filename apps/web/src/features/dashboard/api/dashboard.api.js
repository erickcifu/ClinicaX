import { http } from "../../../services/http.js";

export async function getClinicOverview(signal, filters = {}) {
  return (await http.get("/api/v1/dashboard/clinic", { signal, params: filters })).data.data;
}
export async function getClinicCashSummary(signal) {
  return (await http.get("/api/v1/dashboard/clinic/cash-summary", { signal })).data.data;
}
