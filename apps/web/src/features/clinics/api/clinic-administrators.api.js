import { http } from "../../../services/http.js";

export async function getClinicAdministrators(clinicId, signal) {
  const response = await http.get(
    `/api/v1/clinics/${clinicId}/administradores`,
    { signal }
  );
  return response.data.data;
}

export async function inviteClinicAdministrator(clinicId, profile) {
  const response = await http.post(
    `/api/v1/clinics/${clinicId}/administradores`,
    profile
  );
  return response.data.data;
}

export async function resendClinicAdministratorInvitation(clinicId, userId) {
  const response = await http.post(
    `/api/v1/clinics/${clinicId}/administradores/${userId}/invitacion`
  );
  return response.data.data;
}

export async function editClinicAdministrator(clinicId, userId, profile) {
  const response = await http.patch(
    `/api/v1/clinics/${clinicId}/administradores/${userId}`,
    profile
  );
  return response.data.data;
}

export async function sendClinicAdministratorPasswordReset(clinicId, userId) {
  const response = await http.post(
    `/api/v1/clinics/${clinicId}/administradores/${userId}/restablecimiento`
  );
  return response.data.data;
}
