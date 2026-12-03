import { Router } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware.js";
import { authorizeRoles } from "../../middlewares/authorization.middleware.js";
import { clinicReportController, patientVisitReportController } from "./reports.controller.js";

const router = Router();
router.use(authenticateToken, authorizeRoles("ADMIN"));
router.get("/summary", clinicReportController);
router.get("/patients", patientVisitReportController);
export default router;
