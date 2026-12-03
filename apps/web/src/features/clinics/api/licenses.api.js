import { http } from "../../../services/http.js";

const clinicsUrl = "/api/v1/clinics";

export async function getPlatformDashboard({ signal }) {
  const response = await http.get(`${clinicsUrl}/dashboard`, { signal });
  return response.data.data;
}

export async function getClinicLicenses(clinicId, signal) {
  const response = await http.get(`${clinicsUrl}/${clinicId}/licencias`, { signal });
  return response.data.data;
}

export async function createClinicLicense(clinicId, data) {
  const response = await http.post(`${clinicsUrl}/${clinicId}/licencias`, data);
  return response.data.data;
}

export async function updateClinicLicenseFee(clinicId, licenseId, data) {
  const response = await http.patch(
    `${clinicsUrl}/${clinicId}/licencias/${licenseId}/cuota`,
    data
  );
  return response.data.data;
}

export async function recordClinicLicensePayment(clinicId, licenseId, data) {
  const response = await http.patch(
    `${clinicsUrl}/${clinicId}/licencias/${licenseId}/pago`,
    data
  );
  return response.data.data;
}
