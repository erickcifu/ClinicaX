import { Router } from "express";
import { authorizeRoles } from "../../../middlewares/authorization.middleware.js";
import { cancelPaymentController, createPaymentController, patientAccountController } from "./payments.controller.js";

import { paymentReceiptController } from "./payment-receipts.controller.js";

const router = Router();
router.get("/:id/payments", authorizeRoles("ADMIN", "RECEPCION"), patientAccountController);
router.post("/:id/payments", authorizeRoles("ADMIN", "RECEPCION"), createPaymentController);
router.post("/:id/payments/:paymentId/void", authorizeRoles("ADMIN"), cancelPaymentController);
router.get("/:id/payments/:paymentId/receipt", authorizeRoles("ADMIN", "RECEPCION"), paymentReceiptController);
export default router;
