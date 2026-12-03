import { amount, cents } from "./payments.money.js";
import {
  cancelPaymentRecord, findPayment, findPaymentByKey, inPaymentTransaction,
  insertPayment, lockPatient, readAccount, writePaymentAudit,
} from "./payments.repository.js";

function paymentError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}
const notFound = () => paymentError(404, "PATIENT_NOT_FOUND", "El paciente solicitado no existe");

function isAccountPayment(payment) {
  return payment.id_plan === null && payment.moneda === "GTQ";
}

export function formatPayment(payment, cancellation = null) {
  return {
    id_pago: payment.id_pago.toString(), id_consulta: payment.id_consulta?.toString() ?? null,
    id_plan: payment.id_plan?.toString() ?? null, monto: amount(cents(payment.monto)),
    moneda: payment.moneda, metodo_pago: payment.metodo_pago, referencia: payment.referencia,
    estado: payment.estado, fecha: payment.fecha, observaciones: payment.observaciones,
    registrado_por: payment.usuarios ? `${payment.usuarios.nombres} ${payment.usuarios.apellidos}` : "Sin registro",
    incluido_en_saldo: isAccountPayment(payment),
    anulacion: cancellation ? { motivo: cancellation.detalles?.motivo ?? "Sin motivo registrado", fecha: cancellation.fecha } : null,
  };
}

export function summarizeAccount(account) {
  const consultations = account.consultations.map((entry) => ({
    id_consulta: entry.id_consulta.toString(), fecha: entry.fecha_hora_inicio, estado: entry.estado,
    total: amount(entry.registros_tratamiento.filter((record) => record.id_plan_detalle == null)
      .reduce((sum, record) => sum + cents(record.valor), 0n)),
  }));
  const total = consultations.reduce((sum, entry) => sum + cents(entry.total), 0n);
  const received = account.payments.filter((entry) => isAccountPayment(entry) && entry.estado === "APLICADO")
    .reduce((sum, entry) => sum + cents(entry.monto), 0n);
  const balance = total - received;
  const warnings = [];
  if (account.currency !== "GTQ") warnings.push("Este registro de cobros está disponible para clínicas con moneda GTQ.");
  if (account.payments.some((entry) => !isAccountPayment(entry)) ||
      account.consultations.some((entry) => entry.registros_tratamiento.some((record) => record.id_plan_detalle !== null))) {
    warnings.push("Los tratamientos y pagos ligados a planes, y los pagos de otra moneda, no se suman a este saldo. Los pagos se conservan en el historial.");
  }
  const cancellationById = new Map();
  for (const entry of account.cancellations) if (!cancellationById.has(entry.id_entidad)) cancellationById.set(entry.id_entidad, entry);
  return {
    moneda: "GTQ", permite_registrar: account.currency === "GTQ" && account.patient.activo,
    resumen: { tratamientos: amount(total), pagado: amount(received), pendiente: amount(balance > 0n ? balance : 0n), saldo_a_favor: amount(balance < 0n ? -balance : 0n) },
    consultas: consultations,
    pagos: account.payments.map((entry) => formatPayment(entry, cancellationById.get(entry.id_pago.toString()))),
    avisos: warnings,
  };
}

export async function getPatientAccount(clinicId, patientId) {
  return inPaymentTransaction(async (tx) => {
    const account = await readAccount(tx, clinicId, patientId);
    if (!account) throw notFound();
    return summarizeAccount(account);
  }, { isolationLevel: "RepeatableRead" });
}

function matchesRequest(previous, patientId, userId, data) {
  return previous.id_paciente === patientId && previous.id_registrado_por === userId &&
    previous.id_consulta === data.id_consulta && cents(previous.monto) === cents(data.monto) &&
    previous.metodo_pago === data.metodo_pago && (previous.referencia ?? "") === data.referencia &&
    (previous.observaciones ?? "") === data.observaciones;
}

export async function registerPatientPayment(clinicId, patientId, userId, data) {
  try {
    return await inPaymentTransaction(async (tx) => {
      if (!await lockPatient(tx, clinicId, patientId)) throw notFound();
      const previous = await findPaymentByKey(tx, clinicId, data.clave_idempotencia);
      if (previous) {
        if (!matchesRequest(previous, patientId, userId, data)) {
          throw paymentError(409, "PAYMENT_KEY_CONFLICT", "La solicitud ya corresponde a otro pago. Actualiza el historial antes de continuar.");
        }
        return { pago: formatPayment(previous), repetido: true };
      }
      const account = await readAccount(tx, clinicId, patientId);
      if (!account) throw notFound();
      if (!account.patient.activo) throw paymentError(409, "PATIENT_INACTIVE", "El paciente está inactivo");
      if (account.currency !== "GTQ") throw paymentError(409, "PAYMENT_CURRENCY_UNSUPPORTED", "Configura GTQ como moneda de la clínica para registrar estos cobros");
      if (data.id_consulta !== null && !account.consultations.some((entry) => entry.id_consulta === data.id_consulta)) {
        throw paymentError(404, "PAYMENT_CONSULTATION_NOT_FOUND", "La consulta de referencia no pertenece a este paciente o está cancelada");
      }
      const summary = summarizeAccount(account);
      if (cents(data.monto) > cents(summary.resumen.pendiente)) {
        throw paymentError(409, "PAYMENT_EXCEEDS_BALANCE", "El monto supera el saldo pendiente. Actualiza el historial y verifica el importe.");
      }
      const payment = await insertPayment(tx, {
        id_clinica: clinicId, id_paciente: patientId, id_registrado_por: userId,
        id_consulta: data.id_consulta, monto: amount(cents(data.monto)), moneda: "GTQ",
        metodo_pago: data.metodo_pago, referencia: data.referencia || null,
        observaciones: data.observaciones || null, clave_idempotencia: data.clave_idempotencia,
      });
      await writePaymentAudit(tx, clinicId, userId, "REGISTRAR_PAGO", payment, {
        monto: amount(cents(payment.monto)), moneda: "GTQ", id_paciente: patientId.toString(),
        id_consulta: data.id_consulta?.toString() ?? null, clave_idempotencia: data.clave_idempotencia,
      });
      return { pago: formatPayment(payment), repetido: false };
    });
  } catch (error) {
    if (error.code === "P2002") throw paymentError(409, "PAYMENT_KEY_CONFLICT", "La solicitud ya corresponde a otro pago. Actualiza el historial.");
    throw error;
  }
}

export async function voidPatientPayment(clinicId, patientId, userId, paymentId, reason) {
  return inPaymentTransaction(async (tx) => {
    if (!await lockPatient(tx, clinicId, patientId)) throw notFound();
    const payment = await findPayment(tx, clinicId, patientId, paymentId);
    if (!payment) throw paymentError(404, "PAYMENT_NOT_FOUND", "El pago solicitado no existe");
    if (!isAccountPayment(payment)) throw paymentError(409, "PAYMENT_OUTSIDE_ACCOUNT", "Este pago corresponde a un plan o a otra moneda");
    if (payment.estado !== "APLICADO") throw paymentError(409, "PAYMENT_ALREADY_VOIDED", "El pago ya no está aplicado. Actualiza el historial.");
    const result = await cancelPaymentRecord(tx, clinicId, patientId, paymentId);
    if (result.count !== 1) throw paymentError(409, "PAYMENT_ALREADY_VOIDED", "El pago ya no está aplicado");
    await writePaymentAudit(tx, clinicId, userId, "ANULAR_PAGO", payment, {
      motivo: reason, monto: amount(cents(payment.monto)), moneda: payment.moneda,
      id_paciente: patientId.toString(),
    });
    return formatPayment({ ...payment, estado: "ANULADO" });
  });
}
