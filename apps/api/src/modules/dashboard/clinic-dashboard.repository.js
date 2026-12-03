import { prisma } from "../../database/prisma.js";

export function dashboardTransaction(action) {
  return prisma.$transaction(action, { isolationLevel: "RepeatableRead", maxWait: 10000, timeout: 15000 });
}
export async function dashboardPeriod(tx, clinicId, now) {
  const instant = now.toISOString();
  const clinic = await tx.clinicas.findUnique({
    where: { id_clinica: clinicId }, select: { nombre: true, zona_horaria: true },
  });
  if (!clinic) throw Object.assign(new Error("La clínica solicitada no existe"), { statusCode: 404, code: "CLINIC_NOT_FOUND" });
  const [period] = await tx.$queryRaw`
    WITH zone AS (
      SELECT COALESCE((SELECT name FROM pg_timezone_names WHERE name = ${clinic.zona_horaria} LIMIT 1), 'America/Guatemala') AS tz
    )
    SELECT tz AS zona_horaria,
      round(extract(epoch FROM (date_trunc('day', ${instant}::timestamptz AT TIME ZONE tz) AT TIME ZONE tz)) * 1000)::bigint AS inicio_ms,
      round(extract(epoch FROM ((date_trunc('day', ${instant}::timestamptz AT TIME ZONE tz) + interval '1 day') AT TIME ZONE tz)) * 1000)::bigint AS fin_ms,
      round(extract(epoch FROM (date_trunc('month', ${instant}::timestamptz AT TIME ZONE tz) AT TIME ZONE tz)) * 1000)::bigint AS inicio_mes_ms,
      round(extract(epoch FROM ((${instant}::timestamptz AT TIME ZONE tz + interval '7 days') AT TIME ZONE tz)) * 1000)::bigint AS horizonte_ms
    FROM zone`;
  // Milisegundos UTC: el controlador de fechas no debe reinterpretar la zona de la conexión.
  return { zona_horaria: period.zona_horaria, inicio: new Date(Number(period.inicio_ms)),
    fin: new Date(Number(period.fin_ms)), inicio_mes: new Date(Number(period.inicio_mes_ms)),
    horizonte: new Date(Number(period.horizonte_ms)), nombre: clinic.nombre, actualizado_en: now };
}
export async function readOperationalDashboard(tx, clinicId, dentistId, period, filters) {
  const where = { id_clinica: clinicId, pacientes: { fecha_eliminacion: null }, ...(dentistId ? { id_odontologo: dentistId } : {}) };
  const groups = await tx.citas.groupBy({ by: ["estado"], where: { ...where, fecha_hora_inicio: { gte: period.inicio, lt: period.fin } }, _count: { _all: true } });
  const patientCount = await tx.pacientes.count({ where: { id_clinica: clinicId, fecha_eliminacion: null, ...(dentistId ? { OR: [
    { citas: { some: { id_clinica: clinicId, id_odontologo: dentistId } } }, { consultas: { some: { id_clinica: clinicId, id_odontologo: dentistId } } },
  ] } : {}) } });
  const [attended] = await tx.$queryRaw`
    SELECT count(DISTINCT c.id_paciente)::text AS total FROM consultas c
      JOIN pacientes p ON p.id_clinica = c.id_clinica AND p.id_paciente = c.id_paciente
    WHERE c.id_clinica = ${clinicId} AND (${dentistId}::bigint IS NULL OR c.id_odontologo = ${dentistId})
      AND c.estado = 'FINALIZADA' AND p.fecha_eliminacion IS NULL
      AND c.fecha_hora_inicio >= ${period.inicio.toISOString()}::timestamptz
      AND c.fecha_hora_inicio < ${period.fin.toISOString()}::timestamptz
      AND c.fecha_hora_inicio <= ${period.actualizado_en.toISOString()}::timestamptz`;
  const listWhere = { ...where,
    ...(filters.view === "today" ? { fecha_hora_inicio: { gte: period.inicio, lt: period.fin } }
      : { fecha_hora_fin: { gt: period.actualizado_en }, fecha_hora_inicio: { lt: period.horizonte } }),
    ...(filters.status === "ACTIVE" ? { estado: { in: ["PROGRAMADA", "CONFIRMADA", "EN_ESPERA", "EN_CONSULTA"] } }
      : filters.status === "ALL" ? {} : { estado: filters.status }),
  };
  const listTotal = await tx.citas.count({ where: listWhere });
  const listPage = Math.min(filters.page, Math.max(1, Math.ceil(listTotal / 8)));
  const upcoming = await tx.citas.findMany({ where: listWhere, orderBy: [{ fecha_hora_inicio: "asc" }, { id_cita: "asc" }], take: 8, skip: (listPage - 1) * 8,
    select: { id_cita: true, id_paciente: true, fecha_hora_inicio: true, fecha_hora_fin: true, estado: true,
      pacientes: { select: { nombres: true, apellidos: true, codigo_expediente: true, activo: true } },
      usuarios_citas_id_clinica_id_odontologoTousuarios: { select: { nombres: true, apellidos: true, estado: true, fecha_eliminacion: true, invitacion_hash: true } },
    },
  });
  return { groups, patientCount, upcoming, attended: Number(attended.total), listTotal, listPage };
}
export async function readCashDashboard(tx, clinicId, period) {
  const accountPayments = { id_clinica: clinicId, id_plan: null, moneda: "GTQ", estado: "APLICADO", pacientes: { fecha_eliminacion: null } };
  const dayPayments = { ...accountPayments, fecha: { gte: period.inicio, lte: period.actualizado_en } };
  const byMethod = await tx.pagos.groupBy({
    by: ["metodo_pago"], where: dayPayments, _sum: { monto: true }, _count: { _all: true }, orderBy: { metodo_pago: "asc" },
  });
  const month = await tx.pagos.aggregate({ where: { ...accountPayments, fecha: { gte: period.inicio_mes, lte: period.actualizado_en } }, _sum: { monto: true } });
  const recent = await tx.pagos.findMany({
    where: dayPayments, orderBy: [{ fecha: "desc" }, { id_pago: "desc" }], take: 8,
    select: { id_pago: true, id_paciente: true, monto: true, metodo_pago: true, fecha: true, pacientes: { select: { nombres: true, apellidos: true } } },
  });
  // Cada paciente conserva su propio saldo: un crédito no compensa la deuda de otra persona.
  const [balances] = await tx.$queryRaw`
    WITH charges AS (
      SELECT c.id_paciente, sum(r.valor) AS total
      FROM consultas c JOIN registros_tratamiento r ON r.id_clinica = c.id_clinica AND r.id_consulta = c.id_consulta
      WHERE c.id_clinica = ${clinicId} AND c.estado <> 'CANCELADA' AND r.id_plan_detalle IS NULL
      GROUP BY c.id_paciente
    ), received AS (
      SELECT id_paciente, sum(monto) AS total FROM pagos
      WHERE id_clinica = ${clinicId} AND estado = 'APLICADO' AND moneda = 'GTQ' AND id_plan IS NULL
      GROUP BY id_paciente
    ), balances AS (
      SELECT p.id_paciente, p.nombres, p.apellidos, p.codigo_expediente, p.activo,
        greatest(coalesce(c.total, 0) - coalesce(r.total, 0), 0) AS pendiente
      FROM pacientes p LEFT JOIN charges c ON c.id_paciente = p.id_paciente LEFT JOIN received r ON r.id_paciente = p.id_paciente
      WHERE p.id_clinica = ${clinicId} AND p.fecha_eliminacion IS NULL
    )
    SELECT coalesce((SELECT sum(pendiente) FROM balances), 0)::text AS total,
      (SELECT count(*) FROM balances WHERE pendiente > 0)::text AS cantidad,
      coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (
        SELECT id_paciente::text, nombres, apellidos, codigo_expediente, activo, pendiente::text
        FROM balances WHERE pendiente > 0 ORDER BY balances.pendiente DESC, balances.id_paciente ASC LIMIT 8
      ) b), '[]'::jsonb) AS pacientes`;
  const configuration = await tx.configuracion_clinica.findUnique({ where: { id_clinica: clinicId }, select: { moneda: true } });
  return { byMethod, month, recent, balances, configuredCurrency: configuration?.moneda ?? "GTQ" };
}
