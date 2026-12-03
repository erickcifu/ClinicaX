import { Router } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware.js";
import { authorizeRoles } from "../../middlewares/authorization.middleware.js";
import { clinicCashController, clinicOverviewController } from "./clinic-dashboard.controller.js";

const router = Router();
router.use(authenticateToken);
router.get("/", authorizeRoles("ADMIN", "RECEPCION", "ODONTOLOGO", "ASISTENTE"), clinicOverviewController);
router.get("/cash-summary", authorizeRoles("ADMIN", "RECEPCION"), clinicCashController);
export default router;
