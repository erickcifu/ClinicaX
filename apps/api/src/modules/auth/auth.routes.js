import { Router } from "express";

import {
  loginController,
  meController,
} from "./auth.controller.js";

import {
  authenticateToken,
} from "../../middlewares/auth.middleware.js";

import {
  activateInvitedUserController,
  resetStaffPasswordController,
} from "../users/user-invitations.controller.js";

const router = Router();

router.post("/activar-cuenta", activateInvitedUserController);
router.post("/restablecer-contrasena", resetStaffPasswordController);

router.post(
  "/login",
  loginController
);

router.get(
  "/me",
  authenticateToken,
  meController
);

export default router;