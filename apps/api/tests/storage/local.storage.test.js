import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { LocalStorageProvider } from "../../src/shared/storage/providers/local.storage.js";

async function createFixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "clinicax-storage-"));
  const provider = new LocalStorageProvider();

  // Aislar todas las operaciones: nunca usar uploads ni el .env del proyecto.
  provider.rootPath = path.join(base, "uploads");

  t.after(() => fs.rm(base, { recursive: true, force: true }));

  return { base, provider };
}

function saveFile(provider, overrides = {}) {
  return provider.save({
    clinicId: "1",
    patientId: "2",
    originalName: "radiografia.PDF",
    buffer: Buffer.from("archivo de prueba"),
    ...overrides,
  });
}

async function assertExistsWithContent(filePath, expected) {
  assert.equal(await fs.readFile(filePath, "utf8"), expected);
}

async function createLinkOrSkip(t, target, linkPath, isDirectory) {
  try {
    await fs.symlink(
      target,
      linkPath,
      isDirectory
        ? (process.platform === "win32" ? "junction" : "dir")
        : "file"
    );
    return true;
  } catch (error) {
    if (["EPERM", "EACCES", "ENOSYS", "ENOTSUP"].includes(error.code)) {
      t.skip(`El sistema no permite crear el enlace de prueba: ${error.code}`);
      return false;
    }
    throw error;
  }
}

test("guarda y elimina solo el archivo solicitado, conservando el contrato", async (t) => {
  const { provider } = await createFixture(t);
  const first = await saveFile(provider);
  const second = await saveFile(provider);

  assert.equal(first.provider, "local");
  assert.equal(first.originalName, "radiografia.PDF");
  assert.equal(first.sizeBytes, Buffer.byteLength("archivo de prueba"));
  assert.match(first.storedFileName, /^[a-f0-9-]{36}\.pdf$/);
  assert.equal(first.relativePath, `clinics/1/patients/2/${first.storedFileName}`);
  assert.equal(first.absolutePath, path.join(provider.rootPath, first.relativePath));
  assert.notEqual(first.storedFileName, second.storedFileName);
  await assertExistsWithContent(first.absolutePath, "archivo de prueba");

  await provider.delete({ clinicId: "1", patientId: "2", relativePath: first.relativePath });
  await assert.rejects(fs.stat(first.absolutePath), { code: "ENOENT" });
  await assertExistsWithContent(second.absolutePath, "archivo de prueba");

  // Repetir el borrado no debe fallar ni afectar al segundo documento.
  await provider.delete({ clinicId: "1", patientId: "2", relativePath: first.relativePath });
  await assertExistsWithContent(second.absolutePath, "archivo de prueba");
});

test("acepta IDs BigInt y conserva claves compatibles con separadores Windows", async (t) => {
  const { provider } = await createFixture(t);
  const file = await saveFile(provider, { clinicId: 1n, patientId: 2n });

  await provider.delete({
    clinicId: 1n,
    patientId: 2n,
    relativePath: file.relativePath.replaceAll("/", "\\"),
  });

  await assert.rejects(fs.stat(file.absolutePath), { code: "ENOENT" });
});

test("el borrado de una clave válida inexistente no crea directorios", async (t) => {
  const { provider } = await createFixture(t);

  await provider.delete({
    clinicId: "1", patientId: "2", relativePath: "clinics/1/patients/2/missing.pdf",
  });

  await assert.rejects(fs.stat(provider.rootPath), { code: "ENOENT" });
});

test("rechaza archivos sin Buffer o sin nombre antes de guardar", async (t) => {
  const { provider } = await createFixture(t);
  await assert.rejects(saveFile(provider, { buffer: "no es Buffer" }));
  await assert.rejects(saveFile(provider, { originalName: " " }));
  await assert.rejects(fs.stat(provider.rootPath), { code: "ENOENT" });
});

test("rechaza IDs que no son enteros positivos sin acceder al almacenamiento", async (t) => {
  const { provider } = await createFixture(t);
  for (const value of ["0", "-1", "1e2", ".", "..", "../3", "1/2", "1\\2", "C:temp", "1\0", "", null]) {
    await assert.rejects(saveFile(provider, { clinicId: value }));
    await assert.rejects(saveFile(provider, { patientId: value }));
  }
  await assert.rejects(fs.stat(provider.rootPath), { code: "ENOENT" });
});

test("rechaza una clave de otra clínica y conserva el archivo", async (t) => {
  const { provider } = await createFixture(t);
  const victim = await saveFile(provider, { clinicId: "9", patientId: "8" });

  await assert.rejects(provider.delete({
    clinicId: "1", patientId: "2", relativePath: victim.relativePath,
  }));
  await assertExistsWithContent(victim.absolutePath, "archivo de prueba");
});

test("rechaza una clave de otro paciente de la misma clínica", async (t) => {
  const { provider } = await createFixture(t);
  const victim = await saveFile(provider, { patientId: "3" });

  await assert.rejects(provider.delete({
    clinicId: "1", patientId: "2", relativePath: victim.relativePath,
  }));
  await assertExistsWithContent(victim.absolutePath, "archivo de prueba");
});

test("bloquea el escape a otra clínica con ../ y con separadores alternativos", async (t) => {
  const { provider } = await createFixture(t);
  await saveFile(provider);
  const victim = await saveFile(provider, { clinicId: "9", patientId: "8" });
  const attack = `clinics/1/patients/2/../../../9/patients/8/${victim.storedFileName}`;

  for (const key of [attack, attack.replaceAll("/", "\\")]) {
    await assert.rejects(provider.delete({ clinicId: "1", patientId: "2", relativePath: key }));
    await assertExistsWithContent(victim.absolutePath, "archivo de prueba");
  }
});

test("bloquea el escape a otro paciente con ../", async (t) => {
  const { provider } = await createFixture(t);
  await saveFile(provider);
  const victim = await saveFile(provider, { patientId: "3" });

  await assert.rejects(provider.delete({
    clinicId: "1", patientId: "2",
    relativePath: `clinics/1/patients/2/../3/${victim.storedFileName}`,
  }));
  await assertExistsWithContent(victim.absolutePath, "archivo de prueba");
});

test("rechaza claves absolutas, ambiguas, directorios y nombres de streams", async (t) => {
  const { provider } = await createFixture(t);
  const victim = await saveFile(provider);
  const key = victim.relativePath;
  const invalidKeys = [
    "", null, victim.absolutePath, `/${key}`, `C:/${key}`, `//servidor/${key}`,
    `./${key}`, key.replace("/patients/", "//patients/"),
    `clinics/1/patients/2/./${victim.storedFileName}`,
    `clinics/1/patients/2/temp/../${victim.storedFileName}`,
    "clinics/1/patients/2/", "clinics/1/patients/2/.", "clinics/1/patients/2/..",
    `${key}:stream`, `${key}\0`, `${key}/`,
  ];

  for (const relativePath of invalidKeys) {
    await assert.rejects(provider.delete({ clinicId: "1", patientId: "2", relativePath }));
    await assertExistsWithContent(victim.absolutePath, "archivo de prueba");
  }
});

for (const [depth, label] of [
  [0, "raíz"], [1, "clinics"], [2, "clínica"], [3, "patients"], [4, "paciente"],
]) {
  test(`rechaza enlaces simbólicos/junctions en ${label} al guardar y borrar`, async (t) => {
    const { base, provider } = await createFixture(t);
    const segments = ["clinics", "1", "patients", "2"];
    const linkPath = path.join(provider.rootPath, ...segments.slice(0, depth));
    const outside = path.join(base, "outside");
    const targetDirectory = path.join(outside, ...segments.slice(depth));
    const victimPath = path.join(targetDirectory, "protected.pdf");

    await fs.mkdir(targetDirectory, { recursive: true });
    await fs.writeFile(victimPath, "archivo protegido");
    await fs.mkdir(path.dirname(linkPath), { recursive: true });
    if (!(await createLinkOrSkip(t, outside, linkPath, true))) return;

    await assert.rejects(saveFile(provider));
    await assert.rejects(provider.delete({
      clinicId: "1", patientId: "2", relativePath: "clinics/1/patients/2/protected.pdf",
    }));

    await assertExistsWithContent(victimPath, "archivo protegido");
    assert.deepEqual(await fs.readdir(targetDirectory), ["protected.pdf"]);
  });
}

test("rechaza un archivo que es un enlace simbólico y conserva su destino", async (t) => {
  const { base, provider } = await createFixture(t);
  const file = await saveFile(provider);
  const victimPath = path.join(base, "outside.pdf");
  const linkPath = path.join(path.dirname(file.absolutePath), "link.pdf");
  await fs.writeFile(victimPath, "archivo protegido");
  if (!(await createLinkOrSkip(t, victimPath, linkPath, false))) return;

  await assert.rejects(provider.delete({
    clinicId: "1", patientId: "2", relativePath: "clinics/1/patients/2/link.pdf",
  }));
  await assertExistsWithContent(victimPath, "archivo protegido");
  assert.equal((await fs.lstat(linkPath)).isSymbolicLink(), true);
});

test("rechaza un directorio usado como archivo sin borrar su contenido", async (t) => {
  const { provider } = await createFixture(t);
  const file = await saveFile(provider);
  const invalidDirectory = path.join(path.dirname(file.absolutePath), "directory.pdf");
  const nestedFile = path.join(invalidDirectory, "protected.txt");
  await fs.mkdir(invalidDirectory);
  await fs.writeFile(nestedFile, "archivo protegido");

  await assert.rejects(provider.delete({
    clinicId: "1", patientId: "2", relativePath: "clinics/1/patients/2/directory.pdf",
  }));
  await assertExistsWithContent(nestedFile, "archivo protegido");
});
