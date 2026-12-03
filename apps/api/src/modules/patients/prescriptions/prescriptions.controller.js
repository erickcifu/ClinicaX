import { createPrescriptionSchema, prescriptionDetailParams, prescriptionParams } from "./prescriptions.schema.js";
import { getConsultationPrescription, getConsultationPrescriptions, issueConsultationPrescription } from "./prescriptions.service.js";

export async function listPrescriptionsController(req, res, next) {
  try {
    const { id, consultationId } = prescriptionParams.parse(req.params);
    const data = await getConsultationPrescriptions(BigInt(req.auth.clinicId), id, consultationId);
    res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { next(error); }
}
export async function prescriptionController(req, res, next) {
  try {
    const { id, consultationId, prescriptionId } = prescriptionDetailParams.parse(req.params);
    const data = await getConsultationPrescription(BigInt(req.auth.clinicId), id, consultationId, prescriptionId);
    res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { next(error); }
}
export async function issuePrescriptionController(req, res, next) {
  try {
    const { id, consultationId } = prescriptionParams.parse(req.params);
    const payload = createPrescriptionSchema.parse(req.body);
    const data = await issueConsultationPrescription(BigInt(req.auth.clinicId), id, consultationId, BigInt(req.auth.userId), payload);
    res.set("Cache-Control", "no-store").status(data.repetido ? 200 : 201).json({ success: true, data });
  } catch (error) { next(error); }
}
