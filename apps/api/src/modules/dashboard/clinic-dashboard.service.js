import { amount, cents } from "../patients/payments/payments.money.js";
import { dashboardPeriod, dashboardTransaction, readCashDashboard, readOperationalDashboard } from "./clinic-dashboard.repository.js";

const periodData = (period) => ({ nombre_clinica: period.nombre, zona_horaria: period.zona_horaria,
  actualizado_en: period.actualizado_en.toISOString(), inicio_dia: period.inicio.toISOString(), fin_dia: period.fin.toISOString() });
export async function getClinicOverview(clinicId, userId, roles, now = new Date(), filters = { view: "upcoming", status: "ACTIVE", page: 1 }) {
  const codes = roles.map((role) => role.codigo);
  const ownAgenda = codes.includes("ODONTOLOGO") && !codes.some((code) => ["ADMIN", "RECEPCION"].includes(code));
  return dashboardTransaction(async (tx) => {
    const period = await dashboardPeriod(tx, clinicId, now);
    const { groups, patientCount, upcoming, attended, listTotal, listPage } = await readOperationalDashboard(tx, clinicId, ownAgenda ? userId : null, period, filters);
    const count = (states) => groups.filter((row) => states.includes(row.estado)).reduce((sum, row) => sum + row._count._all, 0);
    return {
      ...periodData(period), listado: { periodo: filters.view, estado: filters.status, pagina: listPage, por_pagina: 8, total: listTotal }, alcance: ownAgenda ? "PERSONAL" : "CLINICA",
      resumen: { citas_hoy: groups.reduce((sum, row) => sum + row._count._all, 0),
        por_atender: count(["PROGRAMADA", "CONFIRMADA", "EN_ESPERA"]), finalizadas: count(["FINALIZADA"]),
        pacientes_atendidos: attended, en_consulta: count(["EN_CONSULTA"]), canceladas: count(["CANCELADA"]), no_asistio: count(["NO_ASISTIO"]), pacientes: patientCount },
      proximas_citas: upcoming.map((row) => {
        const dentist = row.usuarios_citas_id_clinica_id_odontologoTousuarios;
        return { id_cita: row.id_cita.toString(), id_paciente: row.id_paciente.toString(), inicio: row.fecha_hora_inicio,
          fin: row.fecha_hora_fin, estado: row.estado, paciente: `${row.pacientes.nombres} ${row.pacientes.apellidos}`,
          codigo_expediente: row.pacientes.codigo_expediente, odontologo: `${dentist.nombres} ${dentist.apellidos}`,
          requiere_reasignacion: dentist.estado !== "ACTIVO" || dentist.fecha_eliminacion !== null || dentist.invitacion_hash !== null,
          paciente_activo: row.pacientes.activo };
      }),
    };
  });
}
export async function getClinicCashSummary(clinicId, now = new Date()) {
  return dashboardTransaction(async (tx) => {
    const period = await dashboardPeriod(tx, clinicId, now);
    const { byMethod, month, recent, balances, configuredCurrency } = await readCashDashboard(tx, clinicId, period);
    return {
      ...periodData(period), moneda: "GTQ", moneda_configurada: configuredCurrency,
      resumen: { cobrado_hoy: amount(byMethod.reduce((sum, row) => sum + cents(row._sum.monto ?? "0"), 0n)),
        cobrado_mes: amount(cents(month._sum.monto ?? "0")), pendiente: amount(cents(balances.total)), pacientes_con_saldo: Number(balances.cantidad) },
      por_metodo: byMethod.map((row) => ({ metodo: row.metodo_pago, monto: amount(cents(row._sum.monto ?? "0")), pagos: row._count._all })),
      pacientes_con_saldo: balances.pacientes.map((row) => ({ ...row, pendiente: amount(cents(row.pendiente)) })),
      ultimos_pagos: recent.map((row) => ({ id_pago: row.id_pago.toString(), id_paciente: row.id_paciente.toString(),
        paciente: `${row.pacientes.nombres} ${row.pacientes.apellidos}`, monto: amount(cents(row.monto)), metodo: row.metodo_pago, fecha: row.fecha })),
    };
  });
}
