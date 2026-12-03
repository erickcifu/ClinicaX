import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { registerHooks } from "node:module";
import { after, before, beforeEach, test } from "node:test";
import express from "express";

import { errorMiddleware } from "../../src/middlewares/error.middleware.js";

const PDF = Buffer.from(
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAxMCAxMF0gPj4KZW5kb2JqCnhyZWYKMCA0CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSA0IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgoxODQKJSVFT0YK",
  "base64"
);
const PDF_HASH = "ac8716544e5130b1a8c899edbea92697d9e76c59ce24001a9e6678d3e56db419";
const state = { records: [], failure: null, createCalls: 0, errors: [] };
const patients = [
  { id_clinica: 1n, id_paciente: 10n, fecha_eliminacion: null },
  { id_clinica: 1n, id_paciente: 11n, fecha_eliminacion: null },
  { id_clinica: 1n, id_paciente: 12n, fecha_eliminacion: new Date("2026-01-01Z") },
  { id_clinica: 9n, id_paciente: 90n, fecha_eliminacion: null },
];
const consultations = [
  { id_clinica: 1n, id_paciente: 10n, id_consulta: 100n },
  { id_clinica: 1n, id_paciente: 11n, id_consulta: 101n },
  { id_clinica: 9n, id_paciente: 90n, id_consulta: 900n },
];

function matches(row, where) {
  return Object.entries(where).every(([field, value]) => row[field] === value);
}

function selectDocument(row) {
  if (!row) return null;
  return {
    ...row,
    consultas: row.id_consulta ? { id_consulta: row.id_consulta, estado: "ABIERTA" } : null,
    usuarios: { id_usuario: row.id_subido_por, nombres: "Usuario", apellidos: "Ficticio" },
  };
}

// Sustituye exclusivamente el cliente de datos. Las rutas, controladores,
// servicios, repositorio, middleware y proveedor de archivos son los reales.
const prismaDouble = {
  pacientes: {
    findFirst: async ({ where }) => patients.find((row) => matches(row, where)) ?? null,
  },
  consultas: {
    findFirst: async ({ where }) => consultations.find((row) => matches(row, where)) ?? null,
  },
  documentos: {
    create: async ({ data }) => {
      state.createCalls += 1;
      const row = { ...data, id_documento: BigInt(1000 + state.records.length), fecha: new Date() };
      if (!state.failure || state.failure.committed) state.records.push(row);
      if (state.failure) {
        const error = new Error("Datos clinicos ficticios: no copiar este mensaje al log");
        error.code = state.failure.code;
        throw error;
      }
      return state.invalidResponse ? { ...row, id_documento: undefined } : selectDocument(row);
    },
    findFirst: async ({ where }) => selectDocument(state.records.find((row) => matches(row, where))),
    findMany: async ({ where }) => state.records.filter((row) => matches(row, where)).map(selectDocument),
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const row of state.records.filter((item) => matches(item, where))) {
        for (const [field, value] of Object.entries(data)) if (value !== undefined) row[field] = value;
        count += 1;
      }
      return { count };
    },
    deleteMany: async ({ where }) => {
      const previousCount = state.records.length;
      state.records = state.records.filter((row) => !matches(row, where));
      return { count: previousCount - state.records.length };
    },
  },
};

let base;
let storageRoot;
let server;
let baseUrl;
let storageService;
const previousEnv = {
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
  STORAGE_LOCAL_PATH: process.env.STORAGE_LOCAL_PATH,
};

before(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), "clinicax-persistence-"));
  storageRoot = path.join(base, "uploads");
  process.env.STORAGE_PROVIDER = "local";
  process.env.STORAGE_LOCAL_PATH = storageRoot;

  const symbolName = "clinicax.documents.persistence.prisma";
  globalThis[Symbol.for(symbolName)] = prismaDouble;
  const prismaUrl = new URL("../../src/database/prisma.js", import.meta.url).href;
  let intercepted = 0;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      if (url === prismaUrl) {
        intercepted += 1;
        return {
          format: "module",
          source: `export const prisma = globalThis[Symbol.for(${JSON.stringify(symbolName)})];`,
          shortCircuit: true,
        };
      }
      return nextLoad(url, context);
    },
  });

  let routes;
  try {
    routes = (await import("../../src/modules/patients/documents/documents.routes.js")).default;
    storageService = (await import("../../src/shared/storage/storage.service.js")).storageService;
  } finally {
    hook.deregister();
  }
  assert.equal(intercepted, 1, "El cliente real de PostgreSQL no debe cargarse en estas pruebas");

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    // Solo este montaje de pruebas simula identidad; no valida JWT.
    const role = req.get("x-test-role");
    const clinicId = req.get("x-test-clinic") ?? "1";
    if (role) req.auth = {
      clinicId, userId: clinicId === "9" ? "90" : "2", roles: [{ codigo: role }],
    };
    req.log = { error: ({ err }) => state.errors.push(err) };
    next();
  });
  app.use("/api/v1/patients", routes);
  app.use(errorMiddleware);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  state.records = [];
  state.failure = null;
  state.createCalls = 0;
  state.errors = [];
  state.invalidResponse = false;
  await fs.rm(storageRoot, { recursive: true, force: true });
});

after(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (base) await fs.rm(base, { recursive: true, force: true });
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  delete globalThis[Symbol.for("clinicax.documents.persistence.prisma")];
});

function send(route, { method = "GET", body, role = "ADMIN", clinic = "1", json = false } = {}) {
  return fetch(`${baseUrl}/api/v1/patients/${route}`, {
    method,
    body: json ? JSON.stringify(body) : body,
    headers: {
      ...(role ? { "x-test-role": role } : {}),
      "x-test-clinic": clinic,
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    signal: AbortSignal.timeout(10000),
  });
}

function upload({ patient = "10", consultation, tipo = "RADIOGRAFIA", name = "prueba.pdf", ...options } = {}) {
  const form = new FormData();
  if (tipo !== undefined) form.append("tipo", tipo);
  if (consultation !== undefined) form.append("id_consulta", consultation);
  form.append("file", new Blob([PDF], { type: "application/pdf" }), name);
  return send(`${patient}/documents/upload`, { method: "POST", body: form, ...options });
}

async function uploaded(options) {
  const response = await upload(options);
  assert.equal(response.status, 201);
  return (await response.json()).data;
}

async function expectError(response, status, code) {
  assert.equal(response.status, status);
  const result = await response.json();
  assert.equal(result.success, false);
  assert.equal(result.error.code, code);
  const escapedRoot = JSON.stringify(storageRoot).slice(1, -1);
  assert.equal(JSON.stringify(result).includes(escapedRoot), false);
  return result;
}

async function filesUnder(directory = storageRoot) {
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const files = [];
  for (const entry of entries) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(filePath));
    else files.push(filePath);
  }
  return files;
}

async function createLegacyDocument() {
  return send("10/documents", {
    method: "POST", json: true,
    body: { tipo: "RADIOGRAFIA", nombre_archivo: "externo.pdf", storage_url: "https://example.com/externo.pdf" },
  });
}

test("POST upload guarda bytes, clave privada, tamaño y SHA-256 del servidor", async () => {
  const response = await upload();
  assert.equal(response.status, 201);
  const doc = (await response.json()).data;
  assert.equal(response.headers.get("location"), `/api/v1/patients/10/documents/${doc.id_documento}`);
  assert.equal(doc.id_clinica, "1");
  assert.equal(doc.id_paciente, "10");
  assert.equal(doc.id_subido_por, "2");
  assert.equal(doc.tamano_bytes, String(PDF.length));
  assert.equal(doc.hash_sha256, PDF_HASH);
  assert.equal(doc.mime_type, "application/pdf");
  assert.equal(doc.nombre_archivo, "prueba.pdf");
  assert.match(doc.storage_url, /^clinics\/1\/patients\/10\/[a-f0-9-]+\.pdf$/);
  assert.equal(JSON.stringify(doc).includes(storageRoot), false);
  assert.equal(doc.absolutePath, undefined);
  assert.deepEqual(await fs.readFile(path.join(storageRoot, doc.storage_url)), PDF);
  assert.equal(state.records.length, 1);
});

test("asocia una consulta del paciente autenticado", async () => {
  assert.equal((await uploaded({ consultation: "100", role: "ODONTOLOGO" })).id_consulta, "100");
});

for (const patient of ["999", "90", "12"]) {
  test(`rechaza paciente inexistente, ajeno o eliminado (${patient}) antes de guardar`, async () => {
    await expectError(await upload({ patient }), 404, "PATIENT_NOT_FOUND");
    assert.equal(state.createCalls, 0);
    assert.deepEqual(await filesUnder(), []);
  });
}

for (const consultation of ["101", "900"]) {
  test(`rechaza consulta que no pertenece al paciente/clínica (${consultation})`, async () => {
    await expectError(await upload({ consultation }), 400, "DOCUMENT_CONSULTATION_INVALID");
    assert.equal(state.createCalls, 0);
    assert.deepEqual(await filesUnder(), []);
  });
}

test("aplica Zod a los campos clínicos antes de escribir", async () => {
  await expectError(await upload({ tipo: "" }), 400, "VALIDATION_ERROR");
  assert.equal(state.createCalls, 0);
  assert.deepEqual(await filesUnder(), []);
});

test("rechaza nombres demasiado largos antes de escribir", async () => {
  await expectError(await upload({ name: `${"a".repeat(256)}.pdf` }), 400, "VALIDATION_ERROR");
  assert.equal(state.createCalls, 0);
  assert.deepEqual(await filesUnder(), []);
});

test("mantiene POST JSON por URL sin crear archivos locales", async () => {
  const response = await createLegacyDocument();
  assert.equal(response.status, 201);
  assert.equal((await response.json()).data.storage_url, "https://example.com/externo.pdf");
  assert.deepEqual(await filesUnder(), []);
});

test("POST JSON no permite registrar rutas relativas proporcionadas por el cliente", async () => {
  await expectError(await send("10/documents", {
    method: "POST", json: true,
    body: { tipo: "PDF", nombre_archivo: "x.pdf", storage_url: "clinics/9/patients/90/x.pdf" },
  }), 400, "VALIDATION_ERROR");
  assert.equal(state.createCalls, 0);
});

test("la ruta real aplica permisos antes de Multer", async () => {
  for (const role of [null, "RECEPCION", "ASISTENTE"]) {
    await expectError(await upload({ role }), role ? 403 : 401, role ? "FORBIDDEN_ROLE" : "AUTH_REQUIRED");
  }
  assert.equal(state.createCalls, 0);
  assert.deepEqual(await filesUnder(), []);
});

test("GET de metadatos respeta paciente y clínica y permite ASISTENTE", async () => {
  const doc = await uploaded();
  const response = await send(`10/documents/${doc.id_documento}`, { role: "ASISTENTE" });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.hash_sha256, PDF_HASH);
  await expectError(await send(`11/documents/${doc.id_documento}`), 404, "DOCUMENT_NOT_FOUND");
  await expectError(await send(`90/documents/${doc.id_documento}`, { clinic: "9" }), 404, "DOCUMENT_NOT_FOUND");
  const foreignList = await send("90/documents", { clinic: "9" });
  assert.deepEqual((await foreignList.json()).data.documents, []);
});

test("GET download transmite los bytes privados con tipo y nombre de archivo", async () => {
  const doc = await uploaded();
  const response = await send(`10/documents/${doc.id_documento}/download`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("content-length"), String(PDF.length));
  assert.match(response.headers.get("content-disposition"), /^attachment;.*prueba\.pdf/);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), PDF);
});

test("GET download permite ODONTOLOGO y ASISTENTE de la clínica", async () => {
  const doc = await uploaded();
  for (const role of ["ODONTOLOGO", "ASISTENTE"]) {
    const response = await send(`10/documents/${doc.id_documento}/download`, { role });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), PDF);
  }
});

test("GET download rechaza peticiones sin identidad y con RECEPCION", async () => {
  const doc = await uploaded();
  const route = `10/documents/${doc.id_documento}/download`;
  await expectError(await send(route, { role: null }), 401, "AUTH_REQUIRED");
  await expectError(await send(route, { role: "RECEPCION" }), 403, "FORBIDDEN_ROLE");
});

test("GET download protege documento, paciente y clínica", async () => {
  const doc = await uploaded();
  await expectError(await send(`11/documents/${doc.id_documento}/download`), 404, "DOCUMENT_NOT_FOUND");
  await expectError(await send(`10/documents/${doc.id_documento}/download`, { clinic: "9" }), 404, "PATIENT_NOT_FOUND");
  await expectError(await send(`90/documents/${doc.id_documento}/download`, { clinic: "9" }), 404, "DOCUMENT_NOT_FOUND");
});

test("GET download informa un archivo ausente y conserva sus metadatos", async () => {
  const doc = await uploaded();
  await fs.unlink(path.join(storageRoot, doc.storage_url));
  await expectError(await send(`10/documents/${doc.id_documento}/download`), 404, "DOCUMENT_FILE_NOT_FOUND");
  const metadata = await send(`10/documents/${doc.id_documento}`);
  assert.equal(metadata.status, 200);
  assert.equal((await metadata.json()).data.hash_sha256, PDF_HASH);
});

test("GET download mantiene documentos por URL fuera de la lectura local", async () => {
  const doc = (await (await createLegacyDocument()).json()).data;
  await expectError(await send(`10/documents/${doc.id_documento}/download`), 404, "DOCUMENT_FILE_EXTERNAL");
  assert.equal(state.records[0].storage_url, "https://example.com/externo.pdf");
});

test("GET download rechaza una clave que intenta leer archivos de otra clínica", async () => {
  const doc = await uploaded();
  const other = await uploaded({ patient: "90", clinic: "9" });
  const ownRow = state.records.find((row) => row.id_documento.toString() === doc.id_documento);

  for (const key of [
    other.storage_url,
    `clinics/1/patients/10/../../../9/patients/90/${path.posix.basename(other.storage_url)}`,
  ]) {
    ownRow.storage_url = key;
    await expectError(await send(`10/documents/${doc.id_documento}/download`), 500, "DOCUMENT_FILE_READ_FAILED");
  }

  assert.deepEqual(await fs.readFile(path.join(storageRoot, other.storage_url)), PDF);
});

test("GET download rechaza un directorio del paciente convertido en enlace", async (t) => {
  const doc = await uploaded();
  const filePath = path.join(storageRoot, doc.storage_url);
  const patientDirectory = path.dirname(filePath);
  const outside = path.join(base, "linked-storage");
  await fs.rename(patientDirectory, outside);

  try {
    await fs.symlink(outside, patientDirectory, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP", "ENOSYS"].includes(error.code)) {
      t.skip(`El sistema no permite crear el enlace de prueba: ${error.code}`);
      return;
    }
    throw error;
  }

  await expectError(await send(`10/documents/${doc.id_documento}/download`), 500, "DOCUMENT_FILE_READ_FAILED");
  assert.deepEqual(await fs.readFile(path.join(outside, path.basename(filePath))), PDF);
});

test("PATCH permite tipo, observaciones y asociación válida del archivo local", async () => {
  const doc = await uploaded();
  const response = await send(`10/documents/${doc.id_documento}`, {
    method: "PATCH", json: true, body: { tipo: "ESTUDIO", observaciones: "Revisado", id_consulta: "100" },
  });
  assert.equal(response.status, 200);
  const result = (await response.json()).data;
  assert.equal(result.observaciones, "Revisado");
  assert.equal(result.id_consulta, "100");
  assert.equal(result.storage_url, doc.storage_url);
  assert.deepEqual(await fs.readFile(path.join(storageRoot, doc.storage_url)), PDF);
});

test("PATCH rechaza mover la consulta a otro paciente", async () => {
  const doc = await uploaded();
  await expectError(await send(`10/documents/${doc.id_documento}`, {
    method: "PATCH", json: true, body: { id_consulta: "101" },
  }), 400, "DOCUMENT_CONSULTATION_INVALID");
  assert.equal(state.records[0].id_consulta, null);
});

test("PATCH no permite desvincular o falsear los datos físicos del archivo local", async () => {
  const doc = await uploaded();
  for (const body of [
    { storage_url: "https://example.com/cambio.pdf" },
    { nombre_archivo: "otro.pdf" },
    { mime_type: "image/png" },
    { tamano_bytes: "10" },
    { hash_sha256: "a".repeat(64) },
  ]) {
    await expectError(await send(`10/documents/${doc.id_documento}`, {
      method: "PATCH", json: true, body,
    }), 409, "DOCUMENT_FILE_METADATA_IMMUTABLE");
  }
  assert.equal(state.records[0].storage_url, doc.storage_url);
  assert.equal(state.records[0].hash_sha256, PDF_HASH);
});

test("DELETE local permanece bloqueado y conserva fila y archivo", async () => {
  const doc = await uploaded();
  await expectError(await send(`10/documents/${doc.id_documento}`, { method: "DELETE" }), 409, "DOCUMENT_LOCAL_DELETE_PENDING");
  assert.equal(state.records.length, 1);
  assert.deepEqual(await fs.readFile(path.join(storageRoot, doc.storage_url)), PDF);
});

test("PATCH y DELETE heredados de documentos URL mantienen su comportamiento", async () => {
  const doc = (await (await createLegacyDocument()).json()).data;
  const response = await send(`10/documents/${doc.id_documento}`, {
    method: "PATCH", json: true, body: { nombre_archivo: "nuevo.pdf", storage_url: "https://example.com/nuevo.pdf" },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.nombre_archivo, "nuevo.pdf");
  assert.equal((await send(`10/documents/${doc.id_documento}`, { method: "DELETE" })).status, 204);
  assert.equal(state.records.length, 0);
});

test("elimina el archivo si Prisma rechaza de forma definitiva el INSERT", async () => {
  state.failure = { code: "P2003", committed: false };
  await expectError(await upload(), 500, "DOCUMENT_UPLOAD_FAILED");
  assert.equal(state.createCalls, 1);
  assert.equal(state.records.length, 0);
  assert.deepEqual(await filesUnder(), []);
  assert.deepEqual(state.errors.at(-1).failureCodes, ["P2003"]);
  assert.equal(state.errors.at(-1).cause, undefined);
  assert.doesNotMatch(state.errors.at(-1).stack, /Datos clinicos ficticios/);
});

test("informa y registra una compensación fallida conservando la clave de recuperación", async (t) => {
  state.failure = { code: "P2003", committed: false };
  const original = storageService.delete;
  t.after(() => { storageService.delete = original; });
  storageService.delete = async () => { throw new Error("Borrado simulado no disponible"); };
  await expectError(await upload(), 500, "DOCUMENT_UPLOAD_CLEANUP_FAILED");
  assert.equal((await filesUnder()).length, 1);
  assert.equal(state.records.length, 0);
  assert.equal(state.errors.at(-1).recovery.clinicId, "1");
  assert.match(state.errors.at(-1).recovery.storageKey, /^clinics\/1\/patients\/10\//);
  assert.deepEqual(state.errors.at(-1).failureCodes, ["P2003", "UNCLASSIFIED"]);
  assert.equal(state.errors.at(-1).cause, undefined);
});

for (const committed of [false, true]) {
  test(`conserva el archivo ante un resultado de INSERT incierto (fila confirmada: ${committed})`, async () => {
    state.failure = { code: "ECONNRESET", committed };
    await expectError(await upload(), 500, "DOCUMENT_UPLOAD_UNCERTAIN");
    assert.equal(state.records.length, committed ? 1 : 0);
    assert.equal((await filesUnder()).length, 1);
    assert.match(state.errors.at(-1).recovery.storageKey, /^clinics\/1\/patients\/10\//);
  });
}

test("no intenta crear metadatos si el proveedor rechaza el guardado", async (t) => {
  const original = storageService.save;
  t.after(() => { storageService.save = original; });
  storageService.save = async () => { throw new Error("Guardado simulado no disponible"); };
  await expectError(await upload(), 500, "INTERNAL_SERVER_ERROR");
  assert.equal(state.createCalls, 0);
  assert.deepEqual(await filesUnder(), []);
});

test("limpia bytes parciales si falla la escritura antes del INSERT", async (t) => {
  const originalWriteFile = fs.writeFile;
  t.after(() => { fs.writeFile = originalWriteFile; });
  fs.writeFile = async (file, bytes, options) => {
    await originalWriteFile(file, bytes.subarray(0, 16), options);
    const error = new Error("Espacio insuficiente simulado");
    error.code = "ENOSPC";
    throw error;
  };

  await expectError(await upload(), 500, "ENOSPC");
  assert.equal(state.createCalls, 0);
  assert.deepEqual(await filesUnder(), []);
});

test("registra una escritura parcial cuya limpieza también falla", async (t) => {
  const originalWriteFile = fs.writeFile;
  const originalUnlink = fs.unlink;
  t.after(() => { fs.writeFile = originalWriteFile; fs.unlink = originalUnlink; });
  fs.writeFile = async (file, bytes, options) => {
    await originalWriteFile(file, bytes.subarray(0, 16), options);
    const error = new Error("Espacio insuficiente simulado");
    error.code = "ENOSPC";
    throw error;
  };
  fs.unlink = async () => { throw new Error("Borrado simulado no disponible"); };

  await expectError(await upload(), 500, "STORAGE_WRITE_CLEANUP_FAILED");
  assert.equal(state.createCalls, 0);
  assert.equal((await filesUnder()).length, 1);
  assert.match(state.errors.at(-1).recovery.storageKey, /^clinics\/1\/patients\/10\//);
});

test("un fallo al formatear la respuesta no borra un archivo ya registrado", async () => {
  state.invalidResponse = true;
  await expectError(await upload(), 500, "INTERNAL_SERVER_ERROR");
  assert.equal(state.records.length, 1);
  assert.equal((await filesUnder()).length, 1);
});
