export const PAYMENT_METHODS = {
  EFECTIVO: "Efectivo", TARJETA: "Tarjeta", TRANSFERENCIA: "Transferencia", DEPOSITO: "Depósito",
};
export function formatPaymentMoney(value, currency = "GTQ") {
  try {
    return new Intl.NumberFormat("es-GT", { style: "currency", currency, minimumFractionDigits: 2 }).format(Number(value));
  } catch { return `${currency} ${value}`; }
}
export function formatPaymentDate(value) {
  if (!value || Number.isNaN(Date.parse(value))) return "Sin fecha";
  return new Intl.DateTimeFormat("es-GT", {
    dateStyle: "short", timeStyle: "short", timeZone: "America/Guatemala",
  }).format(new Date(value));
}
export function paymentErrorMessage(error) {
  const detail = error?.response?.data?.error;
  return detail?.details?.[0]?.message || detail?.message || "No fue posible completar la operación.";
}
export function isPositivePayment(value) {
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) && Number(value) > 0;
}
export function newPaymentDraft() {
  return { monto: "", metodo_pago: "EFECTIVO", referencia: "", observaciones: "", id_consulta: null, clave_idempotencia: crypto.randomUUID() };
}
export function readPendingPayment(key) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key));
    const valid = draft && typeof draft.clave_idempotencia === "string" && isPositivePayment(draft.monto) &&
      Object.hasOwn(PAYMENT_METHODS, draft.metodo_pago) && typeof draft.referencia === "string" &&
      typeof draft.observaciones === "string" && (draft.id_consulta === null || typeof draft.id_consulta === "string");
    return valid ? {
      monto: draft.monto, metodo_pago: draft.metodo_pago, referencia: draft.referencia,
      observaciones: draft.observaciones, id_consulta: draft.id_consulta, clave_idempotencia: draft.clave_idempotencia,
    } : null;
  } catch { return null; }
}
export function forgetPendingPayment(key) {
  try { sessionStorage.removeItem(key); } catch { /* El servidor ya confirmó la operación. */ }
}
