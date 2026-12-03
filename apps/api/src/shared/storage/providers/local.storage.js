import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_STORAGE_ROOT = "uploads";

function sanitizeSegment(value, fieldName) {
  const normalized = String(value ?? "").trim();

  if (!normalized) {
    throw new Error(`${fieldName} es obligatorio.`);
  }

  // Aceptar solo identificadores decimales positivos para los segmentos.
  if (!/^[1-9]\d*$/.test(normalized)) {
    throw new Error(`${fieldName} contiene un valor no válido.`);
  }

  return normalized;
}

function buildSafeFileName(originalName) {
  const extension = path.extname(originalName).toLowerCase();

  const safeExtension =
    /^[.a-z0-9-]{1,20}$/.test(extension)
      ? extension
      : "";

  return `${crypto.randomUUID()}${safeExtension}`;
}

async function isSafeDirectory(directoryPath) {
  try {
    const stats = await fs.lstat(directoryPath);

    // Incluye junctions de Windows. No seguir enlaces entre pacientes.
    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      throw new Error(
        "El directorio de almacenamiento no es válido."
      );
    }

    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

async function resolvePatientDirectory(
  rootPath,
  segments,
  { create = false } = {}
) {
  if (!(await isSafeDirectory(rootPath))) {
    return null;
  }

  let directoryPath = rootPath;

  for (const segment of segments) {
    directoryPath = path.join(directoryPath, segment);

    if (create) {
      try {
        await fs.mkdir(directoryPath, { mode: 0o700 });
      } catch (error) {
        if (error.code !== "EEXIST") {
          throw error;
        }
      }
    }

    if (!(await isSafeDirectory(directoryPath))) {
      return null;
    }
  }

  return directoryPath;
}

export class LocalStorageProvider {
  constructor() {
    this.rootPath = path.resolve(
      process.env.STORAGE_LOCAL_PATH || DEFAULT_STORAGE_ROOT
    );
  }

  async ensureRootDirectory() {
    await fs.mkdir(this.rootPath, {
      recursive: true,
      mode: 0o700,
    });

    if (!(await isSafeDirectory(this.rootPath))) {
      throw new Error(
        "El directorio de almacenamiento no está disponible."
      );
    }
  }

  async save({
    buffer,
    clinicId,
    patientId,
    originalName,
  }) {
    if (!Buffer.isBuffer(buffer)) {
      throw new Error("El archivo debe recibirse como Buffer.");
    }

    const safeClinicId = sanitizeSegment(
      clinicId,
      "clinicId"
    );

    const safePatientId = sanitizeSegment(
      patientId,
      "patientId"
    );

    const safeOriginalName = String(
      originalName ?? ""
    ).trim();

    if (!safeOriginalName) {
      throw new Error(
        "El nombre original del archivo es obligatorio."
      );
    }

    await this.ensureRootDirectory();

    const directorySegments = [
      "clinics",
      safeClinicId,
      "patients",
      safePatientId,
    ];

    const absoluteDirectory = await resolvePatientDirectory(
      this.rootPath,
      directorySegments,
      { create: true }
    );

    if (!absoluteDirectory) {
      throw new Error(
        "El directorio del paciente no está disponible."
      );
    }

    const storedFileName =
      buildSafeFileName(safeOriginalName);

    const absoluteFilePath = path.join(
      absoluteDirectory,
      storedFileName
    );

    // Reclamar el nombre antes del try: si open falla (p. ej. EEXIST),
    // no se debe borrar un archivo que no creó esta operación.
    const handle = await fs.open(absoluteFilePath, "wx", 0o600);

    try {
      await fs.writeFile(handle, buffer);
      await handle.close();
    } catch (error) {
      const cleanupErrors = [];

      try {
        await handle.close();
      } catch (closeError) {
        cleanupErrors.push(closeError);
      }

      try {
        await fs.unlink(absoluteFilePath);
      } catch (removeError) {
        if (removeError.code !== "ENOENT") {
          cleanupErrors.push(removeError);
        }
      }

      if (cleanupErrors.length) {
        const failure = new AggregateError(
          [error, ...cleanupErrors],
          "Falló la limpieza de una escritura de archivo incompleta."
        );
        failure.code = "STORAGE_WRITE_CLEANUP_FAILED";
        failure.recovery = {
          clinicId: safeClinicId,
          patientId: safePatientId,
          storageKey: path.posix.join(...directorySegments, storedFileName),
        };
        throw failure;
      }

      throw error;
    }

    return {
      provider: "local",
      storedFileName,
      originalName: safeOriginalName,
      relativePath: path
        .posix.join(...directorySegments, storedFileName),
      absolutePath: absoluteFilePath,
      sizeBytes: buffer.length,
    };
  }

  async #resolveFilePath({
    clinicId,
    patientId,
    relativePath,
  }) {
    const safeClinicId = sanitizeSegment(
      clinicId,
      "clinicId"
    );

    const safePatientId = sanitizeSegment(
      patientId,
      "patientId"
    );

    const normalizedRelativePath = String(
      relativePath ?? ""
    ).replaceAll("\\", "/");

    const directorySegments = [
      "clinics",
      safeClinicId,
      "patients",
      safePatientId,
    ];

    const segments = normalizedRelativePath.split("/");
    const fileName = segments[4];

    if (
      segments.length !== 5 ||
      !directorySegments.every(
        (segment, index) => segments[index] === segment
      ) ||
      !fileName ||
      fileName === "." ||
      fileName === ".." ||
      fileName.includes(":") ||
      fileName.includes("\0")
    ) {
      throw new Error(
        "La ruta del archivo no pertenece al paciente indicado."
      );
    }

    const absolutePath = path.resolve(
      this.rootPath,
      normalizedRelativePath
    );

    const expectedDirectory = path.join(
      this.rootPath,
      ...directorySegments
    );

    const relativeToPatient = path.relative(
      expectedDirectory,
      absolutePath
    );

    if (
      !relativeToPatient ||
      relativeToPatient === ".." ||
      relativeToPatient.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativeToPatient)
    ) {
      throw new Error(
        "La ruta del archivo no es válida."
      );
    }

    // Comprobar todos los directorios antes de acceder al archivo.
    const patientDirectory = await resolvePatientDirectory(
      this.rootPath,
      directorySegments
    );

    if (!patientDirectory) {
      return null;
    }

    try {
      const stats = await fs.lstat(absolutePath);

      if (stats.isSymbolicLink() || !stats.isFile()) {
        throw new Error(
          "La ruta no corresponde a un archivo local válido."
        );
      }

      return absolutePath;
    } catch (error) {
      if (error.code === "ENOENT") {
        return null;
      }

      throw error;
    }
  }

  async openRead(params) {
    const absolutePath = await this.#resolveFilePath(params);

    if (!absolutePath) {
      return null;
    }

    // O_NOFOLLOW protege la apertura del último segmento cuando está disponible.
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);
    let handle;

    try {
      handle = await fs.open(absolutePath, flags);
      const stats = await handle.stat();

      if (!stats.isFile()) {
        throw new Error("La ruta no corresponde a un archivo local válido.");
      }

      return {
        stream: handle.createReadStream({ autoClose: true }),
        sizeBytes: stats.size,
      };
    } catch (error) {
      if (handle) {
        await handle.close();
      }

      if (error.code === "ENOENT") {
        return null;
      }

      throw error;
    }
  }

  async delete(params) {
    const absolutePath = await this.#resolveFilePath(params);

    if (!absolutePath) {
      return;
    }

    try {
      await fs.unlink(absolutePath);
    } catch (error) {
      // Conservar el borrado idempotente de archivos ya inexistentes.
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }
}
