import { amount, cents } from "./payments.money.js";
import { inPaymentTransaction } from "./payments.repository.js";
import { findPaymentReceipt } from "./payment-receipts.repository.js";

export async function getPatientPaymentReceipt(clinicId, patientId, paymentId) {
  return inPaymentTransaction(async (tx) => {
    const record = await findPaymentReceipt(tx, clinicId, patientId, paymentId);
    if (!record) throw Object.assign(new Error("El comprobante solicitado no existe"), { statusCode: 404, code: "PAYMENT_RECEIPT_NOT_FOUND" });
    const { clinic, patient, payment, cancellation } = record;
    return {
      folio: `RC-${clinicId}-${paymentId.toString().padStart(6, "0")}`,
      consultado_en: new Date().toISOString(),
      clinica: clinic,
      paciente: {
        id_paciente: patient.id_paciente.toString(), nombres: patient.nombres,
        apellidos: patient.apellidos, codigo_expediente: patient.codigo_expediente,
      },
      pago: {
        id_pago: payment.id_pago.toString(), monto: amount(cents(payment.monto)), moneda: payment.moneda,
        metodo_pago: payment.metodo_pago, referencia: payment.referencia, estado: payment.estado,
        fecha: payment.fecha, id_consulta: payment.id_consulta?.toString() ?? null,
        id_plan: payment.id_plan?.toString() ?? null,
        registrado_por: payment.usuarios ? `${payment.usuarios.nombres} ${payment.usuarios.apellidos}` : "Sin registro",
      },
      anulacion: payment.estado === "ANULADO" ? {
        fecha: cancellation?.fecha ?? null,
        motivo: cancellation?.detalles?.motivo ?? "Sin motivo registrado",
      } : null,
    };
  }, { isolationLevel: "RepeatableRead" });
}
