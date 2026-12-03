import { Router } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware.js";
import { authorizeRoles } from "../../middlewares/authorization.middleware.js";
import { catalogError } from "./treatment-catalog.format.js";
import { listCatalogTreatmentsController, createCatalogTreatmentController, updateCatalogTreatmentController } from "./treatment-catalog.controller.js";

const router = Router();
router.use(authenticateToken, authorizeRoles("ADMIN"));
router.use((req, res, next) => {
  if (req.auth.roles.some((role) => role.codigo === "SUPERADMIN")) {
    return next(catalogError(403, "CLINIC_ACCOUNT_REQUIRED", "Ingresa con una cuenta administradora de la clínica para gestionar sus tratamientos"));
  }
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/", listCatalogTreatmentsController);
router.post("/", createCatalogTreatmentController);
router.patch("/:id", updateCatalogTreatmentController);
export default router;
