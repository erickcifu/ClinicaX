import { http } from "../../../services/http.js";

export async function getPatientPayments(patientId) {
  return (await http.get(`/api/v1/patients/${patientId}/payments`)).data.data;
}
export async function createPatientPayment(patientId, data) {
  return (await http.post(`/api/v1/patients/${patientId}/payments`, data)).data.data;
}
export async function voidPatientPayment(patientId, paymentId, motivo) {
  return (await http.post(`/api/v1/patients/${patientId}/payments/${paymentId}/void`, { motivo })).data.data;
}
