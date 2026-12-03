import { Router } from "express";

import {
  listClinicsController,
  getClinicController,
  createClinicController,
  updateClinicController,
  updateClinicStatusController,
} from "./clinics.controller.js";

import {
  getClinicSettingsController,
  updateClinicSettingsController,
} from "./settings/clinic-settings.controller.js";

import {
  authenticateToken,
} from "../../middlewares/auth.middleware.js";

import {
  authorizeRoles,
} from "../../middlewares/authorization.middleware.js";

import {
  createLicenseController,
  listLicensesController,
  platformDashboardController,
  recordLicensePaymentController,
  updateLicenseFeeController,
} from "./licenses/licenses.controller.js";

import {
  editClinicAdministratorController,
  inviteClinicAdministratorController,
  listClinicAdministratorsController,
  resendClinicAdministratorInvitationController,
  sendClinicAdministratorPasswordResetController,
} from "../users/user-invitations.controller.js";

import { platformClinicLogoRoutes } from "./logo/clinic-logo.routes.js";

const router = Router();

router.use(
  authenticateToken,
  authorizeRoles("SUPERADMIN")
);

router.use("/:id/logo", platformClinicLogoRoutes);

router.get("/", listClinicsController);

router.post("/", createClinicController);

router.get("/dashboard", platformDashboardController);

router.get("/:id/administradores", listClinicAdministratorsController);
router.post("/:id/administradores", inviteClinicAdministratorController);
router.patch("/:id/administradores/:idUsuario", editClinicAdministratorController);
router.post(
  "/:id/administradores/:idUsuario/restablecimiento",
  sendClinicAdministratorPasswordResetController
);
router.post("/:id/administradores/:idUsuario/invitacion", resendClinicAdministratorInvitationController);

router.get("/:id/licencias", listLicensesController);
router.post("/:id/licencias", createLicenseController);
router.patch("/:id/licencias/:licenseId/cuota", updateLicenseFeeController);
router.patch("/:id/licencias/:licenseId/pago", recordLicensePaymentController);

router.patch(
  "/:id/status",
  updateClinicStatusController
);

router.get(
  "/:id/settings",
  getClinicSettingsController
);

router.patch(
  "/:id/settings",
  updateClinicSettingsController
);

router.get(
  "/:id",
  getClinicController
);

router.patch(
  "/:id",
  updateClinicController
);

export default router;
