import { Router } from "express";

import { authenticateToken } from "../../middlewares/auth.middleware.js";
import { authorizeRoles } from "../../middlewares/authorization.middleware.js";

import {
  getMyClinicProfileController,
  getMyClinicSettingsController,
  updateMyClinicProfileController,
  updateMyClinicSettingsController,
} from "./settings/my-clinic-settings.controller.js";

import { ownClinicLogoRoutes } from "./logo/clinic-logo.routes.js";

const router = Router();

router.use(authenticateToken);
router.use("/logo", ownClinicLogoRoutes);

router.get("/profile", getMyClinicProfileController);

router.patch(
  "/profile",
  authorizeRoles("ADMIN"),
  updateMyClinicProfileController
);

router.get(
  "/settings",
  authorizeRoles("ADMIN"),
  getMyClinicSettingsController
);

router.patch(
  "/settings",
  authorizeRoles("ADMIN"),
  updateMyClinicSettingsController
);

export default router;