import { Router } from "express";

import {
  createDocumentController,
  deleteDocumentController,
  downloadDocumentController,
  getDocumentController,
  listDocumentsController,
  updateDocumentController,
  uploadDocumentController,
} from "./documents.controller.js";

import { receiveDocumentUpload } from "./documents.upload.middleware.js";

import {
  authorizeRoles,
} from "../../../middlewares/authorization.middleware.js";


const router = Router();


router.get(
  "/:id/documents",
  authorizeRoles(
    "ADMIN",
    "ODONTOLOGO",
    "ASISTENTE"
  ),
  listDocumentsController
);


router.post(
  "/:id/documents",
  authorizeRoles(
    "ADMIN",
    "ODONTOLOGO"
  ),
  createDocumentController
);


router.post(
  "/:id/documents/upload",
  authorizeRoles("ADMIN", "ODONTOLOGO"),
  receiveDocumentUpload,
  uploadDocumentController
);


router.get(
  "/:id/documents/:documentId",
  authorizeRoles(
    "ADMIN",
    "ODONTOLOGO",
    "ASISTENTE"
  ),
  getDocumentController
);


router.get(
  "/:id/documents/:documentId/download",
  authorizeRoles("ADMIN", "ODONTOLOGO", "ASISTENTE"),
  downloadDocumentController
);


router.patch(
  "/:id/documents/:documentId",
  authorizeRoles(
    "ADMIN",
    "ODONTOLOGO"
  ),
  updateDocumentController
);


router.delete(
  "/:id/documents/:documentId",
  authorizeRoles(
    "ADMIN",
    "ODONTOLOGO"
  ),
  deleteDocumentController
);


export default router;
