import { pipeline } from "node:stream/promises";

import {
  getPatientDocumentById,
  getPatientDocumentFile,
  getPatientDocuments,
  modifyPatientDocument,
  registerPatientDocument,
  removePatientDocument,
  uploadPatientDocument,
} from "./documents.service.js";

import {
  patientIdSchema,
} from "../patients.schema.js";

import {
  createDocumentSchema,
  documentParamsSchema,
  updateDocumentSchema,
  uploadDocumentSchema,
} from "./documents.schema.js";


export async function listDocumentsController(
  req,
  res,
  next
) {
  try {
    const { id } =
      patientIdSchema.parse(
        req.params
      );

    const idClinica =
      BigInt(req.auth.clinicId);

    const result =
      await getPatientDocuments(
        idClinica,
        id
      );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}


export async function getDocumentController(
  req,
  res,
  next
) {
  try {
    const {
      id,
      documentId,
    } = documentParamsSchema.parse(
      req.params
    );

    const idClinica =
      BigInt(req.auth.clinicId);

    const document =
      await getPatientDocumentById(
        idClinica,
        id,
        documentId
      );

    return res.status(200).json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
}


export async function downloadDocumentController(req, res, next) {
  let file;

  try {
    const { id, documentId } = documentParamsSchema.parse(req.params);

    file = await getPatientDocumentFile(
      BigInt(req.auth.clinicId),
      id,
      documentId
    );

    res.attachment(file.fileName);
    res.set({
      "Content-Type": file.mimeType,
      "Content-Length": String(file.sizeBytes),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });

    await pipeline(file.stream, res);
  } catch (error) {
    file?.stream.destroy();

    if (res.headersSent || res.destroyed) {
      return;
    }

    res.removeHeader("Content-Disposition");
    res.removeHeader("Content-Length");
    res.removeHeader("Content-Type");
    next(error);
  }
}


export async function createDocumentController(
  req,
  res,
  next
) {
  try {
    const {
      id,
    } = patientIdSchema.parse(
      req.params
    );

    const data =
      createDocumentSchema.parse(
        req.body
      );

    const idClinica =
      BigInt(req.auth.clinicId);

    const idUsuario =
      BigInt(req.auth.userId);

    const document =
      await registerPatientDocument(
        idClinica,
        id,
        idUsuario,
        data
      );

    res.location(
      `/api/v1/patients/${id}/documents/${document.id_documento}`
    );

    return res.status(201).json({
      success: true,
      message:
        "Documento registrado correctamente",
      data: document,
    });
  } catch (error) {
    next(error);
  }
}


export async function uploadDocumentController(
  req,
  res,
  next
) {
  try {
    const { id } = patientIdSchema.parse(req.params);
    const data = uploadDocumentSchema.parse(req.body);

    const document = await uploadPatientDocument(
      BigInt(req.auth.clinicId),
      id,
      BigInt(req.auth.userId),
      data,
      req.file
    );

    res.location(
      `/api/v1/patients/${id}/documents/${document.id_documento}`
    );

    return res.status(201).json({
      success: true,
      message: "Archivo y documento registrados correctamente",
      data: document,
    });
  } catch (error) {
    next(error);
  }
}


export async function updateDocumentController(
  req,
  res,
  next
) {
  try {
    const {
      id,
      documentId,
    } = documentParamsSchema.parse(
      req.params
    );

    const data =
      updateDocumentSchema.parse(
        req.body
      );

    const idClinica =
      BigInt(req.auth.clinicId);

    const document =
      await modifyPatientDocument(
        idClinica,
        id,
        documentId,
        data
      );

    return res.status(200).json({
      success: true,
      message:
        "Documento actualizado correctamente",
      data: document,
    });
  } catch (error) {
    next(error);
  }
}


export async function deleteDocumentController(
  req,
  res,
  next
) {
  try {
    const {
      id,
      documentId,
    } = documentParamsSchema.parse(
      req.params
    );

    const idClinica =
      BigInt(req.auth.clinicId);

    await removePatientDocument(
      idClinica,
      id,
      documentId
    );

    return res.status(204).send();
  } catch (error) {
    next(error);
  }
}
