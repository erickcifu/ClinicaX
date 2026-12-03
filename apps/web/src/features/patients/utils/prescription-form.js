export function emptyPrescriptionMedicine() {
  return { medicamento: "", presentacion: "", dosis: "", frecuencia: "", duracion_dias: "", via_administracion: "", indicaciones: "" };
}
export function newPrescriptionDraft() {
  return { clave_idempotencia: crypto.randomUUID(), medicamentos: [emptyPrescriptionMedicine()], indicaciones_generales: "" };
}
export function prescriptionPayload(draft) {
  return {
    clave_idempotencia: draft.clave_idempotencia, indicaciones_generales: draft.indicaciones_generales.trim(),
    medicamentos: draft.medicamentos.map((item) => ({ ...Object.fromEntries(Object.entries(item).map(([key, value]) =>
      [key, key === "duracion_dias" ? (value === "" ? null : Number(value)) : value.trim()])) })),
  };
}
export function validatePrescriptionDraft(draft) {
  if (!draft?.medicamentos?.length || draft.medicamentos.length > 20) return "Agrega entre uno y veinte medicamentos.";
  for (const [index, item] of draft.medicamentos.entries()) {
    if (!item.medicamento.trim() || !item.dosis.trim()) return `Completa el medicamento y la dosis de la fila ${index + 1}.`;
    if (item.duracion_dias !== "" && (!/^\d+$/.test(item.duracion_dias) || Number(item.duracion_dias) < 1 || Number(item.duracion_dias) > 32767))
      return `Revisa la duración del medicamento ${index + 1}: debe ser un número entero de días mayor que cero.`;
  }
  return "";
}
