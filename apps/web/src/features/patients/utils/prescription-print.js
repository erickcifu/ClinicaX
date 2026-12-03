import { clinicLogoHtml } from "../../clinics/utils/clinic-logo-print.js";
import { documentPageCss } from "./document-print.js";
import { escapeReceiptText } from "./payment-receipt.js";

export function prescriptionDate(value, timeZone = "America/Guatemala") {
  if (!value || Number.isNaN(Date.parse(value))) return "Sin fecha";
  try { return new Intl.DateTimeFormat("es-GT", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(value)); }
  catch { return prescriptionDate(value, "America/Guatemala"); }
}
export function buildPrescriptionHtml(prescription, format = "A4", logo = "") {
  const text = escapeReceiptText;
  const { clinica, paciente, odontologo, medicamentos } = prescription;
  const row = (label, value) => `<div class="row"><span>${text(label)}</span><strong>${text(value)}</strong></div>`;
  const optional = (label, value) => value !== null && value !== undefined && value !== "" ? row(label, value) : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${text(prescription.folio)} - Receta</title><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 18px; background: #edf1f5; color: #17212d; font: 14px/1.55 Arial, sans-serif; }
    .sheet { max-width: 760px; margin: auto; padding: 34px; background: white; border: 1px solid #dce2e9; border-radius: 8px; }
    .header { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
    h1 { margin: 0 0 6px; font-size: 23px; line-height: 1.3; overflow-wrap: anywhere; }
    h2 { margin: 26px 0 12px; font-size: 22px; } h3 { margin: 0 0 8px; font-size: 16px; }
    .folio { font-weight: bold; text-align: right; white-space: nowrap; }
    .contact, .row strong, .instructions { white-space: pre-wrap; overflow-wrap: anywhere; }
    .medicine { overflow-wrap: anywhere; }
    .subtle, .row span { color: #546174; }
    .row { display: grid; grid-template-columns: 150px 1fr; gap: 12px; margin: 6px 0; }
    .medicine { padding: 18px 0; border-top: 1px solid #dce2e9; }
    .medicine .row { margin: 4px 0; }
    .instructions { border-top: 1px solid #dce2e9; padding-top: 16px; }
    .signature { margin-top: 60px; padding-top: 12px; border-top: 1px solid #546174; break-inside: avoid; }
    .footer { margin-top: 26px; font-size: 12px; color: #546174; border-top: 1px solid #dce2e9; padding-top: 12px; }
    @media(max-width: 540px) { body { padding: 8px; } .sheet { padding: 18px; } .header { flex-direction: column; gap: 10px; } .folio { text-align: left; } .row { display: block; } .row strong { display: block; } }
    @media print { h3 { break-after: avoid; } .row { break-inside: avoid; } .medicine { break-inside: auto; } }
    ${documentPageCss(format)}
  </style></head><body><main class="sheet">
    <div class="header"><div>${clinicLogoHtml(logo, clinica.nombre)}<h1>${text(clinica.nombre)}</h1>
      ${clinica.direccion ? `<div class="contact">${text(clinica.direccion)}</div>` : ""}
      ${clinica.telefono ? `<div class="contact">Teléfono: ${text(clinica.telefono)}</div>` : ""}
      ${clinica.correo ? `<div class="contact">${text(clinica.correo)}</div>` : ""}
    </div><div class="folio">${text(prescription.folio)}<br><span class="subtle">Consulta #${text(prescription.id_consulta)}</span></div></div>
    <h2>Receta odontológica</h2>
    ${row("Paciente", `${paciente.nombres} ${paciente.apellidos}`)}
    ${row("Expediente", paciente.codigo_expediente)}
    ${row("Fecha de emisión", prescriptionDate(prescription.fecha, clinica.zona_horaria))}
    ${row("Odontólogo", `${odontologo.nombres} ${odontologo.apellidos}`)}
    <h2>Rp.</h2>
    ${medicamentos.map((item, index) => `<section class="medicine"><h3>${index + 1}. ${text(item.medicamento)}</h3>
      ${optional("Presentación", item.presentacion)}${row("Dosis", item.dosis)}
      ${optional("Frecuencia", item.frecuencia)}${optional("Duración", item.duracion_dias ? `${item.duracion_dias} días` : "")}
      ${optional("Vía", item.via_administracion)}${optional("Indicaciones", item.indicaciones)}
    </section>`).join("")}
    ${prescription.indicaciones_generales ? `<div class="instructions"><h3>Indicaciones generales</h3>${text(prescription.indicaciones_generales)}</div>` : ""}
    <div class="signature"><strong>${text(`${odontologo.nombres} ${odontologo.apellidos}`)}</strong><br>Firma y sello del odontólogo</div>
    <div class="footer">Receta ${text(prescription.folio)} · ClinicAX</div>
  </main></body></html>`;
}
