export const DASHBOARD_STATES = {
  PROGRAMADA: "Programada", CONFIRMADA: "Confirmada", EN_ESPERA: "En espera", EN_CONSULTA: "En consulta",
  FINALIZADA: "Finalizada", CANCELADA: "Cancelada", NO_ASISTIO: "No asistió",
};
export const DASHBOARD_METHODS = { EFECTIVO: "Efectivo", TARJETA: "Tarjeta", TRANSFERENCIA: "Transferencia", DEPOSITO: "Depósito" };
export function dashboardAmount(value) {
  if (typeof value !== "string" || !/^\d+\.\d{2}$/.test(value)) return "—";
  const [whole, fraction] = value.split(".");
  return `Q ${new Intl.NumberFormat("es-GT").format(BigInt(whole))}.${fraction}`;
}
export function dashboardDate(value, zone = "America/Guatemala", dayOnly = false) {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  const options = dayOnly ? { dateStyle: "full" } : { dateStyle: "short", timeStyle: "short" };
  try { return new Intl.DateTimeFormat("es-GT", { ...options, timeZone: zone }).format(new Date(value)); }
  catch { return new Intl.DateTimeFormat("es-GT", { ...options, timeZone: "America/Guatemala" }).format(new Date(value)); }
}
