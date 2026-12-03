import { clinicLogoHtml } from "../../clinics/utils/clinic-logo-print.js";
import { formatPaymentMoney, PAYMENT_METHODS } from "./payments-format.js";

import { documentPageCss } from "./document-print.js";

export function escapeReceiptText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
function receiptDate(value, timeZone) {
  if (!value || Number.isNaN(Date.parse(value))) return "Sin fecha";
  try {
    return new Intl.DateTimeFormat("es-GT", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat("es-GT", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guatemala" }).format(new Date(value));
  }
}
export function buildPaymentReceiptHtml(receipt, format = "A4", logo = "") {
  const { clinica, paciente, pago, anulacion } = receipt;
  const text = escapeReceiptText;
  const cancelled = pago.estado === "ANULADO";
  const status = pago.estado === "APLICADO" ? "Aplicado" : cancelled ? "ANULADO" : pago.estado;
  const row = (label, value) => `<div class="row"><span>${text(label)}</span><strong>${text(value)}</strong></div>`;
  const optional = (label, value) => value ? row(label, value) : "";
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${text(receipt.folio)} - Comprobante de pago</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px; background: #edf1f5; color: #17212d; font: 14px/1.55 Arial, sans-serif; }
  .sheet { max-width: 760px; margin: 0 auto; padding: 34px; background: white; border: 1px solid #dce2e9; border-radius: 8px; }
  .header { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; }
  h1 { margin: 0 0 4px; font-size: 23px; line-height: 1.3; overflow-wrap: anywhere; }
  h2 { margin: 28px 0 3px; font-size: 21px; }
  .subtle { color: #546174; }
  .folio { text-align: right; font-weight: bold; white-space: nowrap; }
  .row { display: grid; grid-template-columns: 165px 1fr; gap: 16px; margin: 9px 0; }
  .row span { color: #546174; }
  .row strong, .contact { white-space: pre-wrap; overflow-wrap: anywhere; }
  .contact { margin-top: 3px; }
  .line { margin: 22px 0; border: 0; border-top: 1px solid #dce2e9; }
  .amount { padding: 20px; margin: 22px 0; border: 1px solid #aab8c8; border-radius: 6px; }
  .amount strong { display: block; font-size: 31px; margin-top: 4px; }
  .cancelled { margin: 20px 0; padding: 14px; border: 2px solid #a61e2b; color: #921827; font-weight: bold; }
  .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #dce2e9; font-size: 12px; color: #546174; }
  @media(max-width: 540px) { body { padding: 8px; } .sheet { padding: 20px; } .header { flex-direction: column; gap: 12px; } .folio { text-align: left; } .row { grid-template-columns: 1fr; gap: 0; } }
  @media print { body { padding: 0; background: white; color: black; } .sheet { max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; } .amount, .cancelled, .row { break-inside: avoid; } }
  ${documentPageCss(format)}
</style></head><body><main class="sheet">
  <div class="header"><div>${clinicLogoHtml(logo, clinica.nombre)}<h1>${text(clinica.nombre)}</h1>
    ${clinica.nit ? `<div class="contact">NIT: ${text(clinica.nit)}</div>` : ""}
    ${clinica.direccion ? `<div class="contact">${text(clinica.direccion)}</div>` : ""}
    ${clinica.telefono ? `<div class="contact">Teléfono: ${text(clinica.telefono)}</div>` : ""}
    ${clinica.correo ? `<div class="contact">${text(clinica.correo)}</div>` : ""}
  </div><div class="folio">${text(receipt.folio)}<br><span class="subtle">Pago #${text(pago.id_pago)}</span></div></div>
  <h2>Comprobante interno de pago</h2><div class="subtle">Estado: ${text(status)}</div>
  ${cancelled ? '<div class="cancelled">PAGO ANULADO</div>' : ""}
  <hr class="line">
  ${row("Paciente", `${paciente.nombres} ${paciente.apellidos}`)}
  ${row("Expediente", paciente.codigo_expediente)}
  ${row("Fecha del pago", receiptDate(pago.fecha, clinica.zona_horaria))}
  <div class="amount">${cancelled ? "Importe del registro anulado" : "Importe del pago"}<strong>${text(formatPaymentMoney(pago.monto, pago.moneda))}</strong></div>
  ${row("Método", PAYMENT_METHODS[pago.metodo_pago] ?? pago.metodo_pago)}
  ${optional("Referencia", pago.referencia)}
  ${optional("Consulta de referencia", pago.id_consulta ? `#${pago.id_consulta}` : "")}
  ${optional("Plan de referencia", pago.id_plan ? `#${pago.id_plan}` : "")}
  ${row("Registrado por", pago.registrado_por)}
  ${anulacion ? row("Fecha de anulación", receiptDate(anulacion.fecha, clinica.zona_horaria)) + row("Motivo de anulación", anulacion.motivo) : ""}
  <div class="footer">Comprobante interno de pago · ClinicAX<br>Estado consultado el ${text(receiptDate(receipt.consultado_en, clinica.zona_horaria))}.</div>
</main></body></html>`;
}

export function printPaymentReceipt(frame) {
  if (!frame?.contentWindow) throw new Error("El comprobante todavía no está disponible");
  if ([...frame.contentWindow.document.images].some((image) => !image.complete || !image.naturalWidth)) throw new Error("El logo todavía no terminó de cargar");
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
