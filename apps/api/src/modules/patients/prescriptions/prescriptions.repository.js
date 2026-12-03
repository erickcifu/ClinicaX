import { prisma } from "../../../database/prisma.js";

export function prescriptionTransaction(action, options = {}) {
  return prisma.$transaction(action, { maxWait: 10000, timeout: 15000, ...options });
}
export async function prescriptionContext(tx, clinicId, patientId, consultationId, lock = false) {
  if (lock) await tx.$queryRaw`SELECT id_consulta FROM consultas
    WHERE id_clinica = ${clinicId} AND id_paciente = ${patientId} AND id_consulta = ${consultationId} FOR UPDATE`;
  return tx.consultas.findFirst({
    where: { id_clinica: clinicId, id_paciente: patientId, id_consulta: consultationId, pacientes: { fecha_eliminacion: null } },
    select: { id_consulta: true, id_odontologo: true, estado: true,
      pacientes: { select: { id_paciente: true, activo: true } } },
  });
}
export const prescriptionInclude = {
  receta_detalle: { orderBy: { id_receta_detalle: "asc" } },
  usuarios: { select: { id_usuario: true, nombres: true, apellidos: true } },
  pacientes: { select: { id_paciente: true, nombres: true, apellidos: true, codigo_expediente: true } },
};
export function findPrescriptionKey(tx, clinicId, key) {
  return tx.recetas.findFirst({ where: { id_clinica: clinicId, clave_idempotencia: key }, include: prescriptionInclude });
}
export function findPrescription(tx, clinicId, patientId, consultationId, prescriptionId) {
  return tx.recetas.findFirst({
    where: { id_clinica: clinicId, id_paciente: patientId, id_consulta: consultationId, id_receta: prescriptionId },
    include: prescriptionInclude,
  });
}
export function listPrescriptions(tx, clinicId, patientId, consultationId) {
  return tx.recetas.findMany({
    where: { id_clinica: clinicId, id_paciente: patientId, id_consulta: consultationId },
    select: { id_receta: true, fecha: true, usuarios: prescriptionInclude.usuarios, _count: { select: { receta_detalle: true } } },
    orderBy: [{ fecha: "desc" }, { id_receta: "desc" }],
  });
}
export function prescriptionClinic(tx, clinicId) {
  return tx.clinicas.findUnique({ where: { id_clinica: clinicId }, select: {
    nombre: true, direccion: true, telefono: true, correo: true, zona_horaria: true,
  } });
}
export function insertPrescription(tx, data) {
  return tx.recetas.create({ data, include: prescriptionInclude });
}
export function prescriptionAudit(tx, clinicId, userId, prescription) {
  return tx.auditoria.create({ data: {
    id_clinica: clinicId, id_usuario: userId, accion: "EMITIR_RECETA", entidad: "recetas",
    id_entidad: prescription.id_receta.toString(),
    detalles: { id_consulta: prescription.id_consulta.toString(), medicamentos: prescription.receta_detalle.length },
  } });
}
