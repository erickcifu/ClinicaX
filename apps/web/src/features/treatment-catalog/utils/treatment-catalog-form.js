const formatter = new Intl.NumberFormat("es-GT", { style: "currency", currency: "GTQ" });
export const formatCatalogPrice = (value) => formatter.format(Number(value ?? 0));
export function catalogErrorMessage(error) {
  const detail = error?.response?.data?.error;
  if (detail?.details?.length) return detail.details.map((item) => item.message).join(". ");
  return detail?.message || "No fue posible guardar los cambios. Inténtalo nuevamente.";
}
export function catalogTreatmentPayload(values, revision) {
  const errors = {};
  const nombre = values.nombre.trim();
  const codigo = values.codigo.trim().toUpperCase();
  const descripcion = values.descripcion.trim();
  const price = values.precio_base.trim().replace(",", ".");
  if (nombre.length < 2 || nombre.length > 150) errors.nombre = "Escribe un nombre de 2 a 150 caracteres";
  if (codigo.length > 40) errors.codigo = "El código admite hasta 40 caracteres";
  if (descripcion.length > 3000) errors.descripcion = "La descripción admite hasta 3000 caracteres";
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(price)) errors.precio_base = "Indica un precio positivo o cero con hasta dos decimales";
  if (typeof values.activo !== "boolean") errors.activo = "Selecciona el estado del tratamiento";
  if (Object.keys(errors).length) return { errors, payload: null };
  const [whole, fraction = ""] = price.split(".");
  return {
    errors,
    payload: {
      nombre, codigo: codigo || null, descripcion: descripcion || null,
      precio_base: `${BigInt(whole)}.${fraction.padEnd(2, "0")}`,
      activo: values.activo,
      ...(revision ? { revision } : {}),
    },
  };
}
