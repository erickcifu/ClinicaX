import multer from "multer";
import path from "node:path";

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Map([
  ["application/pdf", [".pdf"]],
  ["image/jpeg", [".jpg", ".jpeg"]],
  ["image/png", [".png"]],
  ["image/webp", [".webp"]],
]);

const ALLOWED_FIELDS = new Set([
  "tipo",
  "id_consulta",
  "observaciones",
]);

function uploadError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function detectMimeType(buffer) {
  // Verificación básica de firmas; no sustituye un decodificador ni un antivirus.
  if (buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    return "application/pdf";
  }

  if (
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return "image/png";
  }

  if (
    buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).equals(Buffer.from("RIFF")) &&
    buffer.subarray(8, 12).equals(Buffer.from("WEBP"))
  ) {
    return "image/webp";
  }

  return null;
}

function filterDocument(req, file, callback) {
  const extensions = ALLOWED_EXTENSIONS.get(file.mimetype);
  const extension = path.posix.extname(
    file.originalname.replaceAll("\\", "/")
  ).toLowerCase();

  if (!extensions || !extensions.includes(extension)) {
    return callback(uploadError(
      415,
      "DOCUMENT_TYPE_NOT_ALLOWED",
      "Solo se permiten archivos PDF, JPEG, PNG o WebP con MIME y extensión compatibles."
    ));
  }

  callback(null, true);
}

const parseSingleDocument = multer({
  storage: multer.memoryStorage(),
  preservePath: false,
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
    files: 1,
    fields: 3,
    parts: 4,
    fieldNameSize: 50,
    fieldSize: 8 * 1024,
    headerPairs: 50,
    fieldNestingDepth: 0,
    fieldArrayIndexLimit: 0,
  },
  fileFilter: filterDocument,
}).single("file");

function normalizeUploadError(error) {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return uploadError(
        413,
        "DOCUMENT_TOO_LARGE",
        "El archivo no debe superar 10 MiB."
      );
    }

    if (error.code === "LIMIT_FIELD_VALUE") {
      return uploadError(
        413,
        "DOCUMENT_FIELD_TOO_LARGE",
        "Uno de los campos del formulario supera el tamaño permitido."
      );
    }

    if (
      error.code === "LIMIT_UNEXPECTED_FILE" ||
      error.code === "LIMIT_FILE_COUNT"
    ) {
      return uploadError(
        400,
        "DOCUMENT_FILE_FIELD_INVALID",
        "Debe enviar un solo archivo en el campo file."
      );
    }

    return uploadError(
      400,
      "DOCUMENT_MULTIPART_LIMIT",
      "El formulario excede los límites de campos o partes permitidos."
    );
  }

  if (error.statusCode && error.code) {
    return error;
  }

  return uploadError(
    400,
    "DOCUMENT_MULTIPART_INVALID",
    "El formulario multipart está incompleto o no es válido."
  );
}

// Montar solo en la futura ruta de subida, después de autenticar y autorizar.
export function receiveDocumentUpload(req, res, next) {
  if (!req.is("multipart/form-data")) {
    return next(uploadError(
      415,
      "DOCUMENT_MULTIPART_REQUIRED",
      "La subida requiere multipart/form-data."
    ));
  }

  parseSingleDocument(req, res, (error) => {
    if (error) {
      return next(normalizeUploadError(error));
    }

    for (const [field, value] of Object.entries(req.body ?? {})) {
      if (!ALLOWED_FIELDS.has(field) || typeof value !== "string") {
        return next(uploadError(
          400,
          "DOCUMENT_FIELDS_INVALID",
          "Solo se permiten tipo, id_consulta y observaciones, una vez cada uno."
        ));
      }
    }

    if (!req.file) {
      return next(uploadError(
        400,
        "DOCUMENT_FILE_REQUIRED",
        "Debe adjuntar un archivo en el campo file."
      ));
    }

    if (!Buffer.isBuffer(req.file.buffer) || req.file.buffer.length === 0) {
      return next(uploadError(
        400,
        "DOCUMENT_FILE_EMPTY",
        "El archivo no puede estar vacío."
      ));
    }

    const detectedMimeType = detectMimeType(req.file.buffer);

    if (!detectedMimeType || detectedMimeType !== req.file.mimetype) {
      return next(uploadError(
        415,
        "DOCUMENT_CONTENT_MISMATCH",
        "La firma del archivo no corresponde al tipo declarado."
      ));
    }

    // El servicio utilizará estos datos verificados al implementar la persistencia.
    req.file.mimetype = detectedMimeType;
    req.file.size = req.file.buffer.length;
    next();
  });
}
