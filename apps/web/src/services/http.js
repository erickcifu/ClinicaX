import axios from "axios";
import { resolveApiBaseUrl } from "./api-connection.js";

import {
  getAccessToken,
  removeAccessToken,
} from "../features/auth/storage/auth.storage.js";

export const AUTH_UNAUTHORIZED_EVENT =
  "clinicax:unauthorized";

export const http = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env),

  headers: {
    "Content-Type": "application/json",
  },

  timeout: 10000,
});

http.interceptors.request.use(
  (config) => {
    const publicRequest = isPublicAuthRequest(config);
    const token = publicRequest ? null : getAccessToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (publicRequest) {
      delete config.headers.Authorization;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = getAccessToken();
    if (
      error.response?.status === 401 &&
      !isPublicAuthRequest(error.config) &&
      token &&
      error.config?.headers?.Authorization === `Bearer ${token}`
    ) {
      removeAccessToken();

      window.dispatchEvent(
        new Event(AUTH_UNAUTHORIZED_EVENT)
      );
    }

    return Promise.reject(error);
  }
);

function isPublicAuthRequest(config) {
  return /\/api\/v1\/(?:health(?:\/|$)|auth\/(?:login|activar-cuenta|restablecer-contrasena)(?:[/?#]|$))/.test(config?.url || "");
}
