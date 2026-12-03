import { clinicIdSchema } from "../clinics.schema.js";
import {
  createLicenseSchema,
  licenseParamsSchema,
  recordLicensePaymentSchema,
  updateLicenseFeeSchema,
} from "./licenses.schema.js";
import {
  changeLicenseFee,
  getClinicLicenses,
  getPlatformDashboard,
  recordLicensePayment,
  registerLicense,
} from "./licenses.service.js";

export async function platformDashboardController(req, res) {
  res.json({ success: true, data: await getPlatformDashboard() });
}

export async function listLicensesController(req, res) {
  const { id } = clinicIdSchema.parse(req.params);
  res.json({ success: true, data: await getClinicLicenses(id) });
}

export async function createLicenseController(req, res) {
  const { id } = clinicIdSchema.parse(req.params);
  const data = createLicenseSchema.parse(req.body);
  res.status(201).json({ success: true, data: await registerLicense(id, data) });
}

export async function updateLicenseFeeController(req, res) {
  const { id, licenseId } = licenseParamsSchema.parse(req.params);
  const { cuota_gtq } = updateLicenseFeeSchema.parse(req.body);
  res.json({ success: true, data: await changeLicenseFee(id, licenseId, cuota_gtq) });
}

export async function recordLicensePaymentController(req, res) {
  const { id, licenseId } = licenseParamsSchema.parse(req.params);
  const data = recordLicensePaymentSchema.parse(req.body);
  res.json({ success: true, data: await recordLicensePayment(id, licenseId, data) });
}
