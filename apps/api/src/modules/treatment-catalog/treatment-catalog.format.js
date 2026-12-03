import { createHash } from "node:crypto";

export function catalogError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}
export function catalogRevision(row) {
  return createHash("sha256").update(JSON.stringify([
    row.id_tratamiento.toString(), row.codigo, row.nombre, row.descripcion,
    row.precio_base.toFixed(2), row.activo, row.fecha_actualizacion.toISOString(),
  ])).digest("hex");
}
export function formatCatalogTreatment(row) {
  return {
    id_tratamiento: row.id_tratamiento.toString(),
    codigo: row.codigo,
    nombre: row.nombre,
    descripcion: row.descripcion,
    precio_base: row.precio_base.toFixed(2),
    activo: row.activo,
    fecha_actualizacion: row.fecha_actualizacion.toISOString(),
    revision: catalogRevision(row),
  };
}
