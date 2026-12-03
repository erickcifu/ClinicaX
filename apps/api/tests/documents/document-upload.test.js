import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import express from "express";

import { authorizeRoles } from "../../src/middlewares/authorization.middleware.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import {
  MAX_DOCUMENT_SIZE_BYTES,
  receiveDocumentUpload,
} from "../../src/modules/patients/documents/documents.upload.middleware.js";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC",
  "base64"
);
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==",
  "base64"
);
const WEBP = Buffer.from(
  "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vz0AAA=",
  "base64"
);

function createPdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>",
  ];
  let content = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(content);
  content += "xref\n0 4\n0000000000 65535 f \n";
  content += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  content += `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(content);
}

const PDF = createPdf();
let server;
let baseUrl;

before(async () => {
  const app = express();

  // Identidad simulada solo en esta aplicación de pruebas. No valida JWT.
  app.use((req, res, next) => {
    const role = req.get("x-test-role");
    if (role) {
      req.auth = { clinicId: "1", userId: "2", roles: [{ codigo: role }] };
    }
    next();
  });

  app.post(
    "/upload-test",
    authorizeRoles("ADMIN", "ODONTOLOGO"),
    receiveDocumentUpload,
    (req, res) => res.status(200).json({
      success: true,
      data: {
        name: req.file.originalname,
        mime: req.file.mimetype,
        size: req.file.size,
        fields: req.body,
      },
    })
  );

  // Verificar que el receptor no se comporte como middleware global.
  app.post("/json-test", express.json(), (req, res) => {
    res.json({ success: true, data: req.body });
  });
  app.use(errorMiddleware);

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

function formWithFile({
  buffer = PDF,
  mime = "application/pdf",
  name = "documento.pdf",
  field = "file",
} = {}) {
  const form = new FormData();
  form.append("tipo", "RADIOGRAFIA");
  form.append(field, new Blob([buffer], { type: mime }), name);
  return form;
}

function send(body, { role = "ADMIN", headers = {}, route = "/upload-test" } = {}) {
  return fetch(`${baseUrl}${route}`, {
    method: "POST",
    body,
    headers: { ...(role ? { "x-test-role": role } : {}), ...headers },
    signal: AbortSignal.timeout(10000),
  });
}

async function expectError(response, status, code) {
  assert.equal(response.status, status);
  const result = await response.json();
  assert.equal(result.success, false);
  assert.equal(result.error.code, code);
  assert.equal(typeof result.error.message, "string");
  assert.equal(result.data, undefined);
}

for (const [mime, name, buffer] of [
  ["application/pdf", "documento.pdf", PDF],
  ["image/jpeg", "radiografia.JPEG", JPEG],
  ["image/png", "radiografia.png", PNG],
  ["image/webp", "radiografia.webp", WEBP],
]) {
  test(`recibe ${mime} con extensión y firma compatibles`, async () => {
    const response = await send(formWithFile({ buffer, mime, name }));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.success, true);
    assert.equal(result.data.mime, mime);
    assert.equal(result.data.size, buffer.length);
    assert.equal(result.data.name, name);
  });
}

test("recibe los tres campos planos permitidos y permite el rol ODONTOLOGO", async () => {
  const form = formWithFile();
  form.append("id_consulta", "10");
  form.append("observaciones", "Archivo ficticio de prueba");
  const response = await send(form, { role: "ODONTOLOGO" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.data.fields, {
    tipo: "RADIOGRAFIA", id_consulta: "10", observaciones: "Archivo ficticio de prueba",
  });
});

test("rechaza una petición sin identidad antes de procesar multipart", async () => {
  await expectError(await send("malformed", {
    role: null, headers: { "Content-Type": "multipart/form-data" },
  }), 401, "AUTH_REQUIRED");
});

test("rechaza RECEPCION antes de procesar multipart", async () => {
  await expectError(await send("malformed", {
    role: "RECEPCION", headers: { "Content-Type": "multipart/form-data" },
  }), 403, "FORBIDDEN_ROLE");
});

test("rechaza JSON en la futura subida sin interceptar otras rutas JSON", async () => {
  const options = { headers: { "Content-Type": "application/json" } };
  await expectError(await send('{"tipo":"PDF"}', options), 415, "DOCUMENT_MULTIPART_REQUIRED");
  const response = await send('{"tipo":"PDF"}', { ...options, route: "/json-test" });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { tipo: "PDF" });
});

test("rechaza MIME no permitido aunque el nombre termine en pdf", async () => {
  await expectError(await send(formWithFile({ mime: "application/octet-stream" })), 415, "DOCUMENT_TYPE_NOT_ALLOWED");
});

test("rechaza una extensión ejecutable aunque se declare un MIME permitido", async () => {
  await expectError(await send(formWithFile({ name: "documento.exe" })), 415, "DOCUMENT_TYPE_NOT_ALLOWED");
});

test("rechaza texto renombrado como PDF", async () => {
  await expectError(await send(formWithFile({ buffer: Buffer.from("<html>texto</html>") })), 415, "DOCUMENT_CONTENT_MISMATCH");
});

test("rechaza PNG declarado como PDF", async () => {
  await expectError(await send(formWithFile({ buffer: PNG })), 415, "DOCUMENT_CONTENT_MISMATCH");
});

test("rechaza archivos vacíos", async () => {
  await expectError(await send(formWithFile({ buffer: Buffer.alloc(0) })), 400, "DOCUMENT_FILE_EMPTY");
});

test("rechaza formularios sin archivo", async () => {
  const form = new FormData();
  form.append("tipo", "RADIOGRAFIA");
  await expectError(await send(form), 400, "DOCUMENT_FILE_REQUIRED");
});

test("rechaza un campo de archivo distinto de file", async () => {
  await expectError(await send(formWithFile({ field: "document" })), 400, "DOCUMENT_FILE_FIELD_INVALID");
});

test("rechaza más de un archivo", async () => {
  const form = formWithFile();
  form.append("file", new Blob([PDF], { type: "application/pdf" }), "otro.pdf");
  await expectError(await send(form), 400, "DOCUMENT_FILE_FIELD_INVALID");
});

test("acepta exactamente 10 MiB de contenido", async () => {
  const buffer = Buffer.alloc(MAX_DOCUMENT_SIZE_BYTES, 0x20);
  PDF.copy(buffer);
  const response = await send(formWithFile({ buffer }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.size, MAX_DOCUMENT_SIZE_BYTES);
});

test("rechaza contenido que supera 10 MiB", async () => {
  const buffer = Buffer.alloc(MAX_DOCUMENT_SIZE_BYTES + 1, 0x20);
  PDF.copy(buffer);
  await expectError(await send(formWithFile({ buffer })), 413, "DOCUMENT_TOO_LARGE");
});

test("rechaza identificadores de clínica enviados como campos", async () => {
  const form = formWithFile();
  form.append("id_clinica", "9");
  await expectError(await send(form), 400, "DOCUMENT_FIELDS_INVALID");
});

test("rechaza campos duplicados", async () => {
  const form = formWithFile();
  form.append("tipo", "OTRO");
  await expectError(await send(form), 400, "DOCUMENT_FIELDS_INVALID");
});

test("rechaza más de tres campos de texto", async () => {
  const form = formWithFile();
  form.append("id_consulta", "10");
  form.append("observaciones", "test");
  form.append("extra", "test");
  await expectError(await send(form), 400, "DOCUMENT_MULTIPART_LIMIT");
});

test("rechaza valores de campo mayores de 8 KiB", async () => {
  const form = formWithFile();
  form.append("observaciones", "x".repeat(8 * 1024 + 1));
  await expectError(await send(form), 413, "DOCUMENT_FIELD_TOO_LARGE");
});

test("rechaza estructuras de campos anidadas", async () => {
  const form = formWithFile();
  form.append("id_consulta[0]", "10");
  await expectError(await send(form), 400, "DOCUMENT_MULTIPART_LIMIT");
});

test("devuelve 400 por multipart sin boundary", async () => {
  await expectError(await send("malformed", {
    headers: { "Content-Type": "multipart/form-data" },
  }), 400, "DOCUMENT_MULTIPART_INVALID");
});

test("devuelve 400 por un multipart interrumpido", async () => {
  const body = '--clinicax-test\r\nContent-Disposition: form-data; name="file"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4\n';
  await expectError(await send(body, {
    headers: { "Content-Type": "multipart/form-data; boundary=clinicax-test" },
  }), 400, "DOCUMENT_MULTIPART_INVALID");
});
