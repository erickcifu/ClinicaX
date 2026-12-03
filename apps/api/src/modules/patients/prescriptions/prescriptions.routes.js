import { Router } from "express";
import { authorizeRoles } from "../../../middlewares/authorization.middleware.js";
import { issuePrescriptionController, listPrescriptionsController, prescriptionController } from "./prescriptions.controller.js";

const router = Router();
// El router padre autentica antes de montar estas rutas.
router.get("/:id/consultations/:consultationId/prescriptions", authorizeRoles("ADMIN", "ODONTOLOGO", "ASISTENTE"), listPrescriptionsController);
router.get("/:id/consultations/:consultationId/prescriptions/:prescriptionId", authorizeRoles("ADMIN", "ODONTOLOGO", "ASISTENTE"), prescriptionController);
router.post("/:id/consultations/:consultationId/prescriptions", authorizeRoles("ODONTOLOGO"), issuePrescriptionController);
export default router;
