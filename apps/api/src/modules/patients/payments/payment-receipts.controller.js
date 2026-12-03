import { cancellationParams as receiptParams } from "./payments.schema.js";
import { getPatientPaymentReceipt } from "./payment-receipts.service.js";

export async function paymentReceiptController(req, res, next) {
  try {
    const { id, paymentId } = receiptParams.parse(req.params);
    const data = await getPatientPaymentReceipt(BigInt(req.auth.clinicId), id, paymentId);
    res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { next(error); }
}
