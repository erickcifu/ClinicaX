import {
  findPrescription, findPrescriptionKey, insertPrescription, listPrescriptions,
  prescriptionAudit, prescriptionClinic, prescriptionContext, prescriptionTransaction,
} from "./prescriptions.repository.js";

const failure = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const notFound = () => failure(404, "PRESCRIPTION_NOT_FOUND", "La receta o la consulta solicitada no existe");
const folio = (clinicId, id) => `RX-${clinicId}-${id.toString().padStart(6, "0")}`;
const medicineFields = ["medicamento", "presentacion", "dosis", "frecuencia", "duracion_dias", "via_administracion", "indicaciones"];
const doctor = (row) => ({ id_usuario: row.id_usuario.toString(), nombres: row.nombres, apellidos: row.apellidos });
function matches(existing, patientId, consultationId, userId, payload) {
  return existing.id_paciente === patientId && existing.id_consulta === consultationId && existing.id_odontologo === userId &&
    (existing.indicaciones_generales ?? "") === payload.indicaciones_generales &&
    existing.receta_detalle.length === payload.medicamentos.length &&
    existing.receta_detalle.every((item, index) => medicineFields.every((key) =>
      (item[key] ?? (key === "duracion_dias" ? null : "")) === payload.medicamentos[index][key]));
}
export async function getConsultationPrescriptions(clinicId, patientId, consultationId) {
  return prescriptionTransaction(async (tx) => {
    const context = await prescriptionContext(tx, clinicId, patientId, consultationId);
    if (!context) throw notFound();
    const rows = await listPrescriptions(tx, clinicId, patientId, consultationId);
    return {
      consulta: { id_consulta: consultationId.toString(), id_odontologo: context.id_odontologo.toString(), estado: context.estado },
      paciente_activo: context.pacientes.activo,
      zona_horaria: (await prescriptionClinic(tx, clinicId)).zona_horaria,
      recetas: rows.map((row) => ({ id_receta: row.id_receta.toString(), folio: folio(clinicId, row.id_receta),
        fecha: row.fecha, odontologo: doctor(row.usuarios), cantidad_medicamentos: row._count.receta_detalle })),
    };
  }, { isolationLevel: "RepeatableRead" });
}
export async function getConsultationPrescription(clinicId, patientId, consultationId, prescriptionId) {
  return prescriptionTransaction(async (tx) => {
    if (!await prescriptionContext(tx, clinicId, patientId, consultationId)) throw notFound();
    const row = await findPrescription(tx, clinicId, patientId, consultationId, prescriptionId);
    if (!row) throw notFound();
    return {
      id_receta: row.id_receta.toString(), folio: folio(clinicId, row.id_receta), fecha: row.fecha,
      id_consulta: row.id_consulta.toString(), consultado_en: new Date().toISOString(),
      clinica: await prescriptionClinic(tx, clinicId),
      paciente: { ...row.pacientes, id_paciente: row.pacientes.id_paciente.toString() },
      odontologo: doctor(row.usuarios), indicaciones_generales: row.indicaciones_generales,
      medicamentos: row.receta_detalle.map((item) => Object.fromEntries(medicineFields.map((key) => [key, item[key]]))),
    };
  }, { isolationLevel: "RepeatableRead" });
}
export async function issueConsultationPrescription(clinicId, patientId, consultationId, userId, payload) {
  const issue = async () => prescriptionTransaction(async (tx) => {
    const context = await prescriptionContext(tx, clinicId, patientId, consultationId, true);
    if (!context) throw notFound();
    const existing = await findPrescriptionKey(tx, clinicId, payload.clave_idempotencia);
    if (existing) {
      if (!matches(existing, patientId, consultationId, userId, payload))
        throw failure(409, "PRESCRIPTION_KEY_CONFLICT", "Esta solicitud ya se utilizó para otra receta. Recarga el listado antes de continuar.");
      return { id_receta: existing.id_receta.toString(), repetido: true };
    }
    if (context.id_odontologo !== userId) throw failure(403, "PRESCRIPTION_DOCTOR_REQUIRED", "Solo el odontólogo responsable de la consulta puede emitir la receta");
    if (context.estado !== "ABIERTA") throw failure(409, "CONSULTATION_ALREADY_CLOSED", "La consulta debe estar abierta para emitir una receta");
    if (!context.pacientes.activo) throw failure(409, "PATIENT_INACTIVE", "El paciente está inactivo");
    const row = await insertPrescription(tx, {
      id_clinica: clinicId, id_paciente: patientId, id_consulta: consultationId, id_odontologo: userId,
      indicaciones_generales: payload.indicaciones_generales || null, clave_idempotencia: payload.clave_idempotencia,
      receta_detalle: { create: payload.medicamentos.map((item) => Object.fromEntries(
        medicineFields.map((key) => [key, item[key] === "" ? null : item[key]]))) },
    });
    await prescriptionAudit(tx, clinicId, userId, row);
    return { id_receta: row.id_receta.toString(), repetido: false };
  });
  // Una clave repetida en otra consulta también debe devolver un conflicto controlado.
  try { return await issue(); } catch (error) {
    if (error.code === "P2002") return issue();
    throw error;
  }
}
