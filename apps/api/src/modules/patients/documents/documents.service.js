import crypto from "node:crypto";
import path from "node:path";

import { storageService } from "../../../shared/storage/storage.service.js";
import { createDocumentSchema } from "./documents.schema.js";

import {
  createDocument,
  deleteDocument,
  findConsultationForDocument,
  findDocumentById,
  findDocumentsByPatient,
  findPatientForDocuments,
  updateDocument,
} from "./documents.repository.js";


function createNotFoundError(message, code) {
  const error = new Error(message);
  error.statusCode = 404;
  error.code = code;
  return error;
}


function formatDocument(document) {
  return {
    ...document,

    id_documento:
      document.id_documento.toString(),

    id_clinica:
      document.id_clinica.toString(),

    id_paciente:
      document.id_paciente.toString(),

    id_consulta:
      document.id_consulta
        ? document.id_consulta.toString()
        : null,

    id_subido_por:
      document.id_subido_por
        ? document.id_subido_por.toString()
        : null,

    tamano_bytes:
      document.tamano_bytes !== null &&
      document.tamano_bytes !== undefined
        ? document.tamano_bytes.toString()
        : null,

    consultas:
      document.consultas
        ? {
            ...document.consultas,

            id_consulta:
              document.consultas.id_consulta.toString(),
          }
        : null,

    usuarios:
      document.usuarios
        ? {
            ...document.usuarios,

            id_usuario:
              document.usuarios.id_usuario.toString(),
          }
        : null,
  };
}


async function ensurePatient(
  idClinica,
  idPaciente
) {
  const patient =
    await findPatientForDocuments(
      idClinica,
      idPaciente
    );

  if (!patient) {
    throw createNotFoundError(
      "El paciente solicitado no existe",
      "PATIENT_NOT_FOUND"
    );
  }

  return patient;
}


async function ensureConsultation(
  idClinica,
  idPaciente,
  idConsulta
) {
  if (!idConsulta) {
    return;
  }

  const consultation =
    await findConsultationForDocument(
      idClinica,
      idPaciente,
      idConsulta
    );

  if (!consultation) {
    const error = new Error(
      "La consulta indicada no pertenece al paciente"
    );

    error.statusCode = 400;
    error.code =
      "DOCUMENT_CONSULTATION_INVALID";

    throw error;
  }
}


export async function getPatientDocuments(
  idClinica,
  idPaciente
) {
  await ensurePatient(
    idClinica,
    idPaciente
  );

  const documents =
    await findDocumentsByPatient(
      idClinica,
      idPaciente
    );

  return {
    documents:
      documents.map(formatDocument),
  };
}


export async function getPatientDocumentById(
  idClinica,
  idPaciente,
  idDocumento
) {
  await ensurePatient(
    idClinica,
    idPaciente
  );

  const document =
    await findDocumentById(
      idClinica,
      idPaciente,
      idDocumento
    );

  if (!document) {
    throw createNotFoundError(
      "El documento solicitado no existe",
      "DOCUMENT_NOT_FOUND"
    );
  }

  return formatDocument(document);
}


export async function getPatientDocumentFile(
  idClinica,
  idPaciente,
  idDocumento
) {
  const document = await getPatientDocumentById(
    idClinica,
    idPaciente,
    idDocumento
  );

  if (isExternalUrlDocument(document)) {
    throw createNotFoundError(
      "Este documento se abre mediante su enlace.",
      "DOCUMENT_FILE_EXTERNAL"
    );
  }

  let file;

  try {
    file = await storageService.openRead({
      clinicId: idClinica,
      patientId: idPaciente,
      relativePath: document.storage_url,
    });
  } catch (error) {
    const failure = new Error("No se pudo leer el archivo guardado.");
    failure.statusCode = 500;
    failure.code = "DOCUMENT_FILE_READ_FAILED";
    failure.failureCodes = safeFailureCodes(error);
    throw failure;
  }

  if (!file) {
    throw createNotFoundError(
      "No se encontró el archivo guardado.",
      "DOCUMENT_FILE_NOT_FOUND"
    );
  }

  return {
    ...file,
    fileName: document.nombre_archivo,
    mimeType: document.mime_type || "application/octet-stream",
  };
}


export async function registerPatientDocument(
  idClinica,
  idPaciente,
  idUsuario,
  data
) {
  await ensurePatient(
    idClinica,
    idPaciente
  );

  await ensureConsultation(
    idClinica,
    idPaciente,
    data.id_consulta
  );

  const document = await createPatientDocumentRecord(
    idClinica,
    idPaciente,
    idUsuario,
    data
  );

  return formatDocument(document);
}


async function createPatientDocumentRecord(
  idClinica,
  idPaciente,
  idUsuario,
  data
) {
  return createDocument({
      id_clinica: idClinica,
      id_paciente: idPaciente,
      id_consulta:
        data.id_consulta || null,
      id_subido_por: idUsuario || null,
      tipo: data.tipo,
      nombre_archivo:
        data.nombre_archivo,
      storage_url: data.storage_url,
      mime_type:
        data.mime_type || null,
      tamano_bytes:
        data.tamano_bytes || null,
      hash_sha256:
        data.hash_sha256 || null,
      observaciones:
        data.observaciones || null,
    });
}


function safeFailureCodes(error) {
  if (error instanceof AggregateError) {
    return error.errors.flatMap(safeFailureCodes);
  }

  return [typeof error.code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code)
    ? error.code
    : "UNCLASSIFIED"];
}


function uploadRecoveryError(code, cause, savedFile, idClinica, idPaciente) {
  const error = new Error(
    "No se pudo completar la operación. Se requiere revisar su estado antes de reintentar."
  );
  error.statusCode = 500;
  error.code = code;
  // No adjuntar el error original: su mensaje puede contener datos del INSERT.
  error.failureCodes = safeFailureCodes(cause);
  // Datos internos para reconciliación; no incluir nombres, contenido ni tokens.
  error.recovery = {
    clinicId: idClinica.toString(),
    patientId: idPaciente.toString(),
    storageKey: savedFile.relativePath,
  };
  return error;
}


export async function uploadPatientDocument(
  idClinica,
  idPaciente,
  idUsuario,
  data,
  file
) {
  await ensurePatient(idClinica, idPaciente);
  await ensureConsultation(idClinica, idPaciente, data.id_consulta);

  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) {
    const error = new Error("Debe adjuntar un archivo válido.");
    error.statusCode = 400;
    error.code = "DOCUMENT_FILE_REQUIRED";
    throw error;
  }

  const originalName = createDocumentSchema.shape.nombre_archivo.parse(
    path.posix.basename(String(file.originalname ?? "").replaceAll("\\", "/"))
  );
  const hash = crypto.createHash("sha256").update(file.buffer).digest("hex");

  const savedFile = await storageService.save({
    buffer: file.buffer,
    clinicId: idClinica,
    patientId: idPaciente,
    originalName,
  });

  let document;

  try {
    document = await createPatientDocumentRecord(
      idClinica,
      idPaciente,
      idUsuario,
      {
        ...data,
        nombre_archivo: originalName,
        storage_url: savedFile.relativePath,
        mime_type: file.mimetype,
        tamano_bytes: BigInt(file.buffer.length),
        hash_sha256: hash,
      }
    );
  } catch (error) {
    // Estos errores de Prisma indican que el INSERT fue rechazado.
    // Un corte de conexión puede dejar incierto si la fila se confirmó:
    // conservar el archivo en ese caso evita borrar bytes ya referenciados.
    const rejectedInsertCodes = new Set([
      "P2000", "P2002", "P2003", "P2004", "P2011",
    ]);

    if (!rejectedInsertCodes.has(error.code)) {
      throw uploadRecoveryError(
        "DOCUMENT_UPLOAD_UNCERTAIN",
        error,
        savedFile,
        idClinica,
        idPaciente
      );
    }

    try {
      await storageService.delete({
        clinicId: idClinica,
        patientId: idPaciente,
        relativePath: savedFile.relativePath,
      });
    } catch (cleanupError) {
      throw uploadRecoveryError(
        "DOCUMENT_UPLOAD_CLEANUP_FAILED",
        new AggregateError([error, cleanupError], "Falló la compensación de la subida."),
        savedFile,
        idClinica,
        idPaciente
      );
    }

    const failure = new Error(
      "No se pudo registrar el documento; el archivo de este intento fue retirado."
    );
    failure.statusCode = 500;
    failure.code = "DOCUMENT_UPLOAD_FAILED";
    failure.failureCodes = safeFailureCodes(error);
    throw failure;
  }

  // Formatear fuera del catch: un fallo de serialización no debe borrar
  // un archivo cuyo registro ya se confirmó.
  return formatDocument(document);
}


function isExternalUrlDocument(document) {
  return /^https?:\/\//i.test(document.storage_url ?? "");
}


export async function modifyPatientDocument(
  idClinica,
  idPaciente,
  idDocumento,
  data
) {
  await ensurePatient(
    idClinica,
    idPaciente
  );

  const currentDocument =
    await findDocumentById(
      idClinica,
      idPaciente,
      idDocumento
    );

  if (!currentDocument) {
    throw createNotFoundError(
      "El documento solicitado no existe",
      "DOCUMENT_NOT_FOUND"
    );
  }

  const physicalFields = [
    "storage_url", "nombre_archivo", "mime_type", "tamano_bytes", "hash_sha256",
  ];

  if (
    !isExternalUrlDocument(currentDocument) &&
    physicalFields.some((field) => Object.prototype.hasOwnProperty.call(data, field))
  ) {
    const error = new Error(
      "Puede editar el tipo, la consulta y las observaciones; los datos del archivo no se pueden cambiar."
    );
    error.statusCode = 409;
    error.code = "DOCUMENT_FILE_METADATA_IMMUTABLE";
    throw error;
  }

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "id_consulta"
    )
  ) {
    await ensureConsultation(
      idClinica,
      idPaciente,
      data.id_consulta
    );
  }

  const updated =
    await updateDocument(
      idClinica,
      idPaciente,
      idDocumento,
      {
        ...data,
        id_consulta:
          Object.prototype.hasOwnProperty.call(
            data,
            "id_consulta"
          )
            ? data.id_consulta
            : undefined,
      }
    );

  if (!updated) {
    throw createNotFoundError(
      "El documento solicitado no existe",
      "DOCUMENT_NOT_FOUND"
    );
  }

  return formatDocument(updated);
}


export async function removePatientDocument(
  idClinica,
  idPaciente,
  idDocumento
) {
  await ensurePatient(
    idClinica,
    idPaciente
  );

  const document = await findDocumentById(idClinica, idPaciente, idDocumento);

  if (!document) {
    throw createNotFoundError(
      "El documento solicitado no existe",
      "DOCUMENT_NOT_FOUND"
    );
  }

  // Medida temporal hasta implementar el borrado coordinado de archivos.
  // El CRUD heredado de documentos por URL mantiene su comportamiento.
  if (!isExternalUrlDocument(document)) {
    const error = new Error(
      "La eliminación de archivos locales todavía no está habilitada."
    );
    error.statusCode = 409;
    error.code = "DOCUMENT_LOCAL_DELETE_PENDING";
    throw error;
  }

  const deleted =
    await deleteDocument(
      idClinica,
      idPaciente,
      idDocumento
    );

  if (!deleted) {
    throw createNotFoundError(
      "El documento solicitado no existe",
      "DOCUMENT_NOT_FOUND"
    );
  }
}
