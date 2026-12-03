import { prisma } from "../../database/prisma.js";

export const reportTransaction = (action) => prisma.$transaction(action, { isolationLevel: "RepeatableRead", maxWait: 10000, timeout: 20000 });
const fail = (message) => Object.assign(new Error(message), { statusCode: 400, code: "INVALID_REPORT_RANGE" });
const steps = { day: "1 day", week: "1 week", month: "1 month", year: "1 year" };

export async function reportPeriod(tx, clinicId, filters, now) {
  const clinic = await tx.clinicas.findUnique({ where: { id_clinica: clinicId }, select: {
    nombre: true, zona_horaria: true, configuracion_clinica: { select: { moneda: true } },
  } });
  if (!clinic) throw Object.assign(new Error("La clínica no existe"), { statusCode: 404, code: "CLINIC_NOT_FOUND" });
  const instant = now.toISOString(), groupBy = filters.groupBy ?? "day";
  if (!Object.hasOwn(steps, groupBy)) throw fail("La agrupación no es válida");
  const [row] = await tx.$queryRaw`
    WITH zone AS (SELECT coalesce((SELECT name FROM pg_timezone_names WHERE name = ${clinic.zona_horaria} LIMIT 1), 'America/Guatemala') AS tz),
    bounds AS (SELECT tz, coalesce(${filters.from ?? null}::date, date_trunc('month', ${instant}::timestamptz AT TIME ZONE tz)::date) AS dfrom,
      coalesce(${filters.to ?? null}::date, (${instant}::timestamptz AT TIME ZONE tz)::date) AS dto,
      (${instant}::timestamptz AT TIME ZONE tz)::date AS today FROM zone)
    SELECT tz, to_char(dfrom, 'YYYY-MM-DD') AS desde, to_char(dto, 'YYYY-MM-DD') AS hasta, to_char(today, 'YYYY-MM-DD') AS hoy,
      (dto - dfrom + 1)::int AS dias, dto < dfrom + interval '5 years' AS dentro_limite,
      round(extract(epoch FROM (dfrom::timestamp AT TIME ZONE tz)) * 1000)::bigint AS inicio_ms,
      round(extract(epoch FROM ((dto + 1)::timestamp AT TIME ZONE tz)) * 1000)::bigint AS fin_ms
    FROM bounds`;
  if (row.desde > row.hasta) throw fail("La fecha inicial debe ser anterior o igual a la final");
  if (row.hasta > row.hoy) throw fail("El período no puede incluir fechas posteriores a hoy");
  if (!row.dentro_limite) throw fail("Consulta como máximo cinco años por reporte");
  if (groupBy === "day" && row.dias > 366 && filters.groupBy !== undefined) throw fail("Para más de 366 días, agrupa por semana, mes o año");
  return { desde: row.desde, hasta: row.hasta, hoy: row.hoy, zona_horaria: row.tz, agrupacion: groupBy, step: steps[groupBy],
    inicio_utc: new Date(Number(row.inicio_ms)).toISOString(), fin_utc: new Date(Number(row.fin_ms)).toISOString(),
    actualizado_en: instant, nombre_clinica: clinic.nombre, moneda_configurada: clinic.configuracion_clinica?.moneda ?? "GTQ" };
}
export async function incomeSeries(tx, clinicId, period) {
  return tx.$queryRaw`
    WITH buckets AS (SELECT generate_series(date_trunc(${period.agrupacion}, ${period.desde}::date::timestamp),
      date_trunc(${period.agrupacion}, ${period.hasta}::date::timestamp), ${period.step}::interval)::date AS bucket),
    received AS (
      SELECT date_trunc(${period.agrupacion}, p.fecha AT TIME ZONE ${period.zona_horaria})::date AS bucket, sum(p.monto) AS monto, count(*) AS pagos
      FROM pagos p JOIN pacientes patient ON patient.id_clinica = p.id_clinica AND patient.id_paciente = p.id_paciente
      WHERE p.id_clinica = ${clinicId} AND patient.fecha_eliminacion IS NULL AND p.estado = 'APLICADO' AND p.moneda = 'GTQ' AND p.id_plan IS NULL
        AND p.fecha >= ${period.inicio_utc}::timestamptz AND p.fecha < ${period.fin_utc}::timestamptz AND p.fecha <= ${period.actualizado_en}::timestamptz
      GROUP BY 1)
    SELECT to_char(b.bucket, 'YYYY-MM-DD') AS periodo, coalesce(r.monto, 0)::text AS monto, coalesce(r.pagos, 0)::text AS pagos
    FROM buckets b LEFT JOIN received r ON r.bucket = b.bucket ORDER BY b.bucket`;
}
export async function clinicalSummary(tx, clinicId, period) {
  const [row] = await tx.$queryRaw`
    SELECT count(*)::text AS consultas, count(DISTINCT c.id_paciente)::text AS pacientes
    FROM consultas c JOIN pacientes p ON p.id_clinica = c.id_clinica AND p.id_paciente = c.id_paciente
    WHERE c.id_clinica = ${clinicId} AND c.estado = 'FINALIZADA' AND p.fecha_eliminacion IS NULL
      AND c.fecha_hora_inicio >= ${period.inicio_utc}::timestamptz AND c.fecha_hora_inicio < ${period.fin_utc}::timestamptz
      AND c.fecha_hora_inicio <= ${period.actualizado_en}::timestamptz`;
  return row;
}
export async function dentistRanking(tx, clinicId, period) {
  return tx.$queryRaw`
    SELECT u.id_usuario::text AS id_odontologo, u.nombres, u.apellidos, u.estado,
      count(*)::text AS consultas, count(DISTINCT c.id_paciente)::text AS pacientes,
      count(*) OVER()::text AS total_odontologos
    FROM consultas c JOIN pacientes p ON p.id_clinica = c.id_clinica AND p.id_paciente = c.id_paciente
      JOIN usuarios u ON u.id_clinica = c.id_clinica AND u.id_usuario = c.id_odontologo
    WHERE c.id_clinica = ${clinicId} AND c.estado = 'FINALIZADA' AND p.fecha_eliminacion IS NULL
      AND c.fecha_hora_inicio >= ${period.inicio_utc}::timestamptz AND c.fecha_hora_inicio < ${period.fin_utc}::timestamptz
      AND c.fecha_hora_inicio <= ${period.actualizado_en}::timestamptz
    GROUP BY u.id_usuario, u.nombres, u.apellidos, u.estado
    ORDER BY count(DISTINCT c.id_paciente) DESC, count(*) DESC, u.id_usuario ASC LIMIT 10`;
}
export async function treatmentRanking(tx, clinicId, period) {
  return tx.$queryRaw`
    SELECT t.id_tratamiento::text AS id_tratamiento, t.nombre, t.activo,
      count(*)::text AS registros, count(DISTINCT c.id_paciente)::text AS pacientes, count(DISTINCT c.id_consulta)::text AS consultas,
      sum(count(*)) OVER()::text AS registros_total, count(*) OVER()::text AS total_tratamientos
    FROM registros_tratamiento r JOIN consultas c ON c.id_clinica = r.id_clinica AND c.id_consulta = r.id_consulta
      JOIN pacientes p ON p.id_clinica = c.id_clinica AND p.id_paciente = c.id_paciente
      JOIN tratamientos t ON t.id_clinica = r.id_clinica AND t.id_tratamiento = r.id_tratamiento
    WHERE c.id_clinica = ${clinicId} AND c.estado = 'FINALIZADA' AND p.fecha_eliminacion IS NULL
      AND c.fecha_hora_inicio >= ${period.inicio_utc}::timestamptz AND c.fecha_hora_inicio < ${period.fin_utc}::timestamptz
      AND c.fecha_hora_inicio <= ${period.actualizado_en}::timestamptz
    GROUP BY t.id_tratamiento, t.nombre, t.activo ORDER BY count(*) DESC, count(DISTINCT c.id_paciente) DESC, t.id_tratamiento ASC LIMIT 10`;
}
export async function patientVisits(tx, clinicId, period, filters) {
  const term = "%" + filters.search.replace(/[\\%_]/g, "\\$&") + "%";
  const [row] = await tx.$queryRaw`
    WITH visits AS (
      SELECT c.id_paciente, count(*) AS historico,
        count(*) FILTER (WHERE c.fecha_hora_inicio >= ${period.inicio_utc}::timestamptz AND c.fecha_hora_inicio < ${period.fin_utc}::timestamptz) AS periodo,
        max(c.fecha_hora_inicio) AS ultima
      FROM consultas c WHERE c.id_clinica = ${clinicId} AND c.estado = 'FINALIZADA' AND c.fecha_hora_inicio <= ${period.actualizado_en}::timestamptz
      GROUP BY c.id_paciente
    ), filtered AS (
      SELECT p.id_paciente, p.nombres, p.apellidos, p.codigo_expediente, p.activo,
        coalesce(v.periodo, 0) AS consultas_periodo, coalesce(v.historico, 0) AS consultas_historico, v.ultima
      FROM pacientes p LEFT JOIN visits v ON v.id_paciente = p.id_paciente
      WHERE p.id_clinica = ${clinicId} AND p.fecha_eliminacion IS NULL
        AND (${filters.search} = '' OR concat(p.nombres, ' ', p.apellidos, ' ', p.codigo_expediente) ILIKE ${term} ESCAPE '\\')
    )
    SELECT (SELECT count(*) FROM filtered)::text AS total,
      coalesce((SELECT jsonb_agg(to_jsonb(page)) FROM (
        SELECT f.id_paciente::text, f.nombres, f.apellidos, f.codigo_expediente, f.activo,
          f.consultas_periodo::text, f.consultas_historico::text,
          round(extract(epoch FROM f.ultima) * 1000)::bigint::text AS ultima_visita_ms
        FROM filtered f ORDER BY f.consultas_periodo DESC, f.apellidos, f.nombres, f.id_paciente
        LIMIT ${BigInt(filters.pageSize)} OFFSET ${BigInt((filters.page - 1) * filters.pageSize)}
      ) page), '[]'::jsonb) AS pacientes`;
  return row;
}
