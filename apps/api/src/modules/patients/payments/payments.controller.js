import { cancelPaymentSchema, cancellationParams, createPaymentSchema, paymentParams } from "./payments.schema.js";
import { getPatientAccount, registerPatientPayment, voidPatientPayment } from "./payments.service.js";

export async function patientAccountController(req, res, next) {
  try {
    const { id } = paymentParams.parse(req.params);
    const data = await getPatientAccount(BigInt(req.auth.clinicId), id);
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export async function createPaymentController(req, res, next) {
  try {
    const { id } = paymentParams.parse(req.params);
    const payload = createPaymentSchema.parse(req.body);
    const data = await registerPatientPayment(BigInt(req.auth.clinicId), id, BigInt(req.auth.userId), payload);
    res.status(data.repetido ? 200 : 201).json({ success: true, data });
  } catch (error) { next(error); }
}

export async function cancelPaymentController(req, res, next) {
  try {
    const { id, paymentId } = cancellationParams.parse(req.params);
    const { motivo } = cancelPaymentSchema.parse(req.body);
    const data = await voidPatientPayment(BigInt(req.auth.clinicId), id, BigInt(req.auth.userId), paymentId, motivo);
    res.json({ success: true, data });
  } catch (error) { next(error); }
}
