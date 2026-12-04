import { http } from "../../../services/http.js";

export async function loginRequest(credentials) {
  const response = await http.post(
    "/api/v1/auth/login",
    credentials
  );

  return response.data.data;
}

export async function activateDentistAccount(data) {
  await http.post("/api/v1/auth/activar-cuenta", data);
}

export async function completePasswordReset(data) {
  await http.post("/api/v1/auth/restablecer-contrasena", data);
}

export async function getCurrentUser() {
  const response = await http.get("/api/v1/auth/me");

  return response.data.data;
}
