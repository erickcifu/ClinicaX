import { http } from "../../../services/http.js";

const dentistsUrl = "/api/v1/users/odontologos";

export async function getDentists({ signal }) {
  const response = await http.get(dentistsUrl, { signal });
  return response.data.data;
}

export async function createDentist(profile) {
  const response = await http.post(dentistsUrl, profile);
  return response.data.data;
}

export async function resendDentistInvitation(userId) {
  const response = await http.post(`${dentistsUrl}/${userId}/invitacion`);
  return response.data.data;
}

export async function editDentist(userId, profile) {
  const response = await http.patch(`${dentistsUrl}/${userId}`, profile);
  return response.data.data;
}

export async function sendDentistPasswordReset(userId) {
  const response = await http.post(`${dentistsUrl}/${userId}/restablecimiento`);
  return response.data.data;
}

export function clinicStaffApi(group) {
  if (group === "odontologos") {
    return {
      list: getDentists,
      invite: createDentist,
      resend: resendDentistInvitation,
      edit: editDentist,
      reset: sendDentistPasswordReset,
    };
  }

  const url = "/api/v1/users/equipo/" + group;
  return {
    list: async ({ signal }) => (await http.get(url, { signal })).data.data,
    invite: async (profile) => (await http.post(url, profile)).data.data,
    resend: async (id) => (await http.post(url + "/" + id + "/invitacion")).data.data,
    edit: async (id, profile) => (await http.patch(url + "/" + id, profile)).data.data,
    reset: async (id) => (await http.post(url + "/" + id + "/restablecimiento")).data.data,
  };
}
