import { prisma } from "../../database/prisma.js";
import { catalogError, catalogRevision } from "./treatment-catalog.format.js";

const select = {
  id_tratamiento: true, codigo: true, nombre: true, descripcion: true,
  precio_base: true, activo: true, fecha_actualizacion: true,
};
async function assertAvailableCode(tx, clinicId, code, exceptId) {
  if (!code) return;
  const duplicate = await tx.tratamientos.findFirst({
    where: {
      id_clinica: clinicId,
      codigo: { equals: code, mode: "insensitive" },
      ...(exceptId ? { id_tratamiento: { not: exceptId } } : {}),
    },
    select: { id_tratamiento: true },
  });
  if (duplicate) throw catalogError(409, "TREATMENT_CODE_EXISTS", "Ese código ya está registrado en tu clínica. Revisa también los tratamientos inactivos.");
}
export async function findCatalogTreatments(clinicId, { q, estado, page, limit }) {
  const where = {
    id_clinica: clinicId,
    ...(estado === "TODOS" ? {} : { activo: estado === "ACTIVO" }),
    ...(q ? { OR: ["nombre", "codigo", "descripcion"].map((field) => ({
      [field]: { contains: q, mode: "insensitive" },
    })) } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.tratamientos.findMany({
      where, select, orderBy: [{ nombre: "asc" }, { id_tratamiento: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
    prisma.tratamientos.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total };
}
export async function insertCatalogTreatment(clinicId, data) {
  return prisma.$transaction(async (tx) => {
    await assertAvailableCode(tx, clinicId, data.codigo);
    return tx.tratamientos.create({ data: { ...data, id_clinica: clinicId }, select });
  });
}
export async function editCatalogTreatment(clinicId, id, data, expectedRevision) {
  return prisma.$transaction(async (tx) => {
    // El bloqueo y la revisión evitan que dos editores sobrescriban cambios ajenos.
    await tx.$queryRaw`SELECT id_tratamiento FROM tratamientos
      WHERE id_clinica = ${clinicId} AND id_tratamiento = ${id} FOR UPDATE`;
    const current = await tx.tratamientos.findFirst({
      where: { id_clinica: clinicId, id_tratamiento: id }, select,
    });
    if (!current) throw catalogError(404, "TREATMENT_NOT_FOUND", "El tratamiento solicitado no existe en tu clínica");
    if (catalogRevision(current) !== expectedRevision) {
      throw catalogError(409, "TREATMENT_CHANGED", "Otra persona modificó este tratamiento. Cierra esta ventana y vuelve a abrir Editar para cargar los datos actuales.");
    }
    if (Object.hasOwn(data, "codigo")) await assertAvailableCode(tx, clinicId, data.codigo, id);
    const result = await tx.tratamientos.updateMany({
      where: { id_clinica: clinicId, id_tratamiento: id },
      data: { ...data, fecha_actualizacion: new Date() },
    });
    if (result.count !== 1) throw catalogError(404, "TREATMENT_NOT_FOUND", "El tratamiento solicitado no existe en tu clínica");
    return tx.tratamientos.findFirst({ where: { id_clinica: clinicId, id_tratamiento: id }, select });
  });
}
