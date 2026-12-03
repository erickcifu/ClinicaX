import { findCatalogTreatments, insertCatalogTreatment, editCatalogTreatment } from "./treatment-catalog.repository.js";
import { catalogError, formatCatalogTreatment } from "./treatment-catalog.format.js";

async function write(action) {
  try { return formatCatalogTreatment(await action()); }
  catch (error) {
    if (error.code === "P2002") throw catalogError(409, "TREATMENT_CODE_EXISTS", "Ese código ya está registrado en tu clínica. Revisa también los tratamientos inactivos.");
    throw error;
  }
}
export async function listCatalogTreatments(clinicId, query) {
  const { items, total } = await findCatalogTreatments(clinicId, query);
  return {
    items: items.map(formatCatalogTreatment), total,
    page: query.page, limit: query.limit, total_pages: Math.max(1, Math.ceil(total / query.limit)),
  };
}
export async function createCatalogTreatment(clinicId, data) {
  return write(() => insertCatalogTreatment(clinicId, data));
}
export async function updateCatalogTreatment(clinicId, id, { revision, ...data }) {
  return write(() => editCatalogTreatment(clinicId, id, data, revision));
}
