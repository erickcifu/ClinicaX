import { createCatalogTreatmentSchema, updateCatalogTreatmentSchema, catalogTreatmentQuerySchema, catalogTreatmentParamsSchema } from "./treatment-catalog.schema.js";
import { listCatalogTreatments, createCatalogTreatment, updateCatalogTreatment } from "./treatment-catalog.service.js";

export async function listCatalogTreatmentsController(req, res) {
  const data = await listCatalogTreatments(BigInt(req.auth.clinicId), catalogTreatmentQuerySchema.parse(req.query));
  res.json({ success: true, data });
}
export async function createCatalogTreatmentController(req, res) {
  const data = await createCatalogTreatment(BigInt(req.auth.clinicId), createCatalogTreatmentSchema.parse(req.body));
  res.status(201).json({ success: true, data });
}
export async function updateCatalogTreatmentController(req, res) {
  const { id } = catalogTreatmentParamsSchema.parse(req.params);
  const data = await updateCatalogTreatment(BigInt(req.auth.clinicId), id, updateCatalogTreatmentSchema.parse(req.body));
  res.json({ success: true, data });
}
