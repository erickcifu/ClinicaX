export function resolveApiBaseUrl(env) {
  // En desarrollo el navegador usa el mismo origen, también desde el túnel.
  // En producción se conserva la dirección explícita del despliegue.
  return env.DEV ? "/" : env.VITE_API_URL?.trim() || "/";
}

function canceled() {
  return Object.assign(new Error("Solicitud cancelada"), { code: "ERR_CANCELED" });
}

function pause(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(canceled());
    const abort = () => {
      clearTimeout(timer);
      reject(canceled());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export async function waitForApi(client, { signal, timeoutMs = 8000, intervalMs = 400 } = {}) {
  const deadline = Date.now() + timeoutMs;
  // Se comprueba únicamente la conexión mediante GET. No se reenvían credenciales.
  while (Date.now() < deadline) {
    if (signal?.aborted) throw canceled();
    try {
      await client.get("/api/v1/health", {
        signal,
        timeout: Math.max(1, Math.min(1200, deadline - Date.now())),
        validateStatus: (status) => status < 500,
      });
      return;
    } catch (error) {
      if (signal?.aborted || error.code === "ERR_CANCELED") throw error;
      if (error.response && error.response.status < 500) throw error;
    }
    const remaining = deadline - Date.now();
    if (remaining > 0) await pause(Math.min(intervalMs, remaining), signal);
  }
  throw Object.assign(new Error("La API de la clínica no está disponible"), { code: "API_UNAVAILABLE" });
}

export function connectionErrorMessage(error) {
  if (error?.code === "API_UNAVAILABLE" || error?.response?.data?.error?.code === "API_UNAVAILABLE") {
    return "No pudimos conectar con la clínica. Comprueba que la API esté ejecutándose e inténtalo de nuevo.";
  }
  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return "El servidor tardó demasiado en responder. Inténtalo de nuevo.";
  }
  if (!error?.response && ["ERR_NETWORK", "ECONNREFUSED", "ENOTFOUND"].includes(error?.code)) {
    return "No pudimos conectar con la clínica. Revisa la conexión y que la API esté ejecutándose.";
  }
  return error?.response?.data?.error?.message || error?.message || "No fue posible iniciar sesión";
}
