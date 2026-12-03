import { http } from "../../../services/http.js";

const path = (patientId, consultationId) => `/api/v1/patients/${patientId}/consultations/${consultationId}/prescriptions`;
export async function getConsultationPrescriptions(patientId, consultationId) {
  return (await http.get(path(patientId, consultationId))).data.data;
}
export async function getConsultationPrescription(patientId, consultationId, prescriptionId) {
  return (await http.get(`${path(patientId, consultationId)}/${prescriptionId}`)).data.data;
}
export async function issueConsultationPrescription(patientId, consultationId, payload) {
  return (await http.post(path(patientId, consultationId), payload)).data.data;
}
