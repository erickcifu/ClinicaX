import { prisma } from "../../../database/prisma.js";

const paymentFields = {
  id_pago: true, id_clinica: true, id_paciente: true, id_consulta: true, id_plan: true,
  id_registrado_por: true, monto: true, moneda: true, metodo_pago: true, referencia: true,
  estado: true, fecha: true, observaciones: true, clave_idempotencia: true,
  usuarios: { select: { nombres: true, apellidos: true } },
};

export function inPaymentTransaction(action, options = {}) {
  return prisma.$transaction(action, { maxWait: 10000, timeout: 15000, ...options });
}

export async function lockPatient(tx, clinicId, patientId) {
  const rows = await tx.$queryRaw`
    SELECT id_paciente FROM pacientes
    WHERE id_clinica = ${clinicId} AND id_paciente = ${patientId}
      AND fecha_eliminacion IS NULL
    FOR UPDATE`;
  return rows.length > 0;
}

export async function readAccount(tx, clinicId, patientId) {
  const patient = await tx.pacientes.findFirst({
    where: { id_clinica: clinicId, id_paciente: patientId, fecha_eliminacion: null },
    select: { id_paciente: true, activo: true },
  });
  if (!patient) return null;
  const settings = await tx.configuracion_clinica.findUnique({ where: { id_clinica: clinicId }, select: { moneda: true } });
  const consultations = await tx.consultas.findMany({
    where: { id_clinica: clinicId, id_paciente: patientId, estado: { not: "CANCELADA" } },
    orderBy: [{ fecha_hora_inicio: "desc" }, { id_consulta: "desc" }],
    select: {
      id_consulta: true, fecha_hora_inicio: true, estado: true,
      registros_tratamiento: { where: { id_clinica: clinicId }, select: { valor: true, id_plan_detalle: true } },
    },
  });
  const payments = await tx.pagos.findMany({
    where: { id_clinica: clinicId, id_paciente: patientId },
    orderBy: [{ fecha: "desc" }, { id_pago: "desc" }], select: paymentFields,
  });
  const cancelled = payments.filter((entry) => entry.estado === "ANULADO").map((entry) => entry.id_pago.toString());
  const cancellations = cancelled.length ? await tx.auditoria.findMany({
    where: { id_clinica: clinicId, entidad: "pagos", accion: "ANULAR_PAGO", id_entidad: { in: cancelled } },
    orderBy: { fecha: "desc" }, select: { id_entidad: true, fecha: true, detalles: true },
  }) : [];
  return { patient, currency: settings?.moneda ?? "GTQ", consultations, payments, cancellations };
}

export function findPaymentByKey(tx, clinicId, key) {
  return tx.pagos.findFirst({ where: { id_clinica: clinicId, clave_idempotencia: key }, select: paymentFields });
}

export function findPayment(tx, clinicId, patientId, paymentId) {
  return tx.pagos.findFirst({ where: { id_clinica: clinicId, id_paciente: patientId, id_pago: paymentId }, select: paymentFields });
}

export function insertPayment(tx, data) {
  return tx.pagos.create({ data, select: paymentFields });
}

export function cancelPaymentRecord(tx, clinicId, patientId, paymentId) {
  return tx.pagos.updateMany({
    where: { id_clinica: clinicId, id_paciente: patientId, id_pago: paymentId, estado: "APLICADO" },
    data: { estado: "ANULADO" },
  });
}

export function writePaymentAudit(tx, clinicId, userId, action, payment, details) {
  return tx.auditoria.create({ data: {
    id_clinica: clinicId, id_usuario: userId, accion: action, entidad: "pagos",
    id_entidad: payment.id_pago.toString(), detalles: details,
  } });
}
