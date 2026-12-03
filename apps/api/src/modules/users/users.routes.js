import { Router } from "express";

import {
  createUserController,
  getUserController,
  listUsersController,
} from "./users.controller.js";

import {
  authenticateToken,
} from "../../middlewares/auth.middleware.js";

import {
  authorizeRoles,
} from "../../middlewares/authorization.middleware.js";

import {
  editDentistController,
  inviteDentistController,
  listDentistsController,
  resendDentistInvitationController,
  sendDentistPasswordResetController,
} from "./user-invitations.controller.js";

const router = Router();

router.use(
  authenticateToken
);

router.get(
  "/",
  authorizeRoles("ADMIN"),
  listUsersController
);

router.post(
  "/",
  authorizeRoles("ADMIN"),
  createUserController
);

router.get(["/odontologos", "/equipo/:grupo"], authorizeRoles("ADMIN"), listDentistsController);
router.post(["/odontologos", "/equipo/:grupo"], authorizeRoles("ADMIN"), inviteDentistController);
router.patch(["/odontologos/:id", "/equipo/:grupo/:id"], authorizeRoles("ADMIN"), editDentistController);
router.post(
  ["/odontologos/:id/restablecimiento", "/equipo/:grupo/:id/restablecimiento"],
  authorizeRoles("ADMIN"),
  sendDentistPasswordResetController
);
router.post(
  ["/odontologos/:id/invitacion", "/equipo/:grupo/:id/invitacion"],
  authorizeRoles("ADMIN"),
  resendDentistInvitationController
);

router.get(
  "/:id",
  authorizeRoles("ADMIN"),
  getUserController
);

export default router;