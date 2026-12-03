import { http } from "../../../services/http.js";

const endpoint = "/api/v1/clinic-treatments";
export async function getTreatmentCatalog(params, signal) {
  const response = await http.get(endpoint, { params, signal });
  return response.data.data;
}
export async function createCatalogTreatment(data) {
  const response = await http.post(endpoint, data);
  return response.data.data;
}
export async function updateCatalogTreatment(id, data) {
  const response = await http.patch(`${endpoint}/${id}`, data);
  return response.data.data;
}
