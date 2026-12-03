import { clinicalSummary, dentistRanking, incomeSeries, patientVisits, reportPeriod, reportTransaction, treatmentRanking } from "./reports.repository.js";

function cents(value) {
  const text = String(value);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Importe inválido en el reporte");
  const [whole, decimals = ""] = text.split("."); return BigInt(whole) * 100n + BigInt(decimals.padEnd(2, "0"));
}
function amount(value) { const digits = value.toString().padStart(3, "0"); return digits.slice(0, -2) + "." + digits.slice(-2); }
function metadata(period) {
  return { nombre_clinica: period.nombre_clinica, moneda: "GTQ", moneda_configurada: period.moneda_configurada, actualizado_en: period.actualizado_en,
    periodo: { desde: period.desde, hasta: period.hasta, hoy: period.hoy, zona_horaria: period.zona_horaria, agrupacion: period.agrupacion } };
}
export async function getClinicReports(clinicId, filters, now = new Date()) {
  return reportTransaction(async (tx) => {
    const period = await reportPeriod(tx, clinicId, filters, now);
    const series = await incomeSeries(tx, clinicId, period), clinical = await clinicalSummary(tx, clinicId, period);
    const dentists = await dentistRanking(tx, clinicId, period), treatments = await treatmentRanking(tx, clinicId, period);
    return { ...metadata(period), resumen: { cobrado: amount(series.reduce((sum, item) => sum + cents(item.monto), 0n)),
      abonos: series.reduce((sum, item) => sum + BigInt(item.pagos), 0n).toString(), consultas: clinical.consultas, pacientes: clinical.pacientes,
      tratamientos: treatments[0]?.registros_total ?? "0" },
      ingresos: series.map((item) => ({ ...item, monto: amount(cents(item.monto)) })),
      odontologos: dentists.map(({ total_odontologos, ...item }) => item), total_odontologos: dentists[0]?.total_odontologos ?? "0",
      tratamientos: treatments.map(({ registros_total, total_tratamientos, ...item }) => item), total_tratamientos: treatments[0]?.total_tratamientos ?? "0" };
  });
}
export async function getPatientVisitReport(clinicId, filters, now = new Date()) {
  return reportTransaction(async (tx) => {
    const period = await reportPeriod(tx, clinicId, filters, now), result = await patientVisits(tx, clinicId, period, filters);
    return { ...metadata(period), total: result.total, pagina: filters.page, por_pagina: filters.pageSize,
      pacientes: result.pacientes.map(({ ultima_visita_ms, ...row }) => ({ ...row,
        ultima_visita: ultima_visita_ms === null ? null : new Date(Number(ultima_visita_ms)).toISOString() })) };
  });
}
