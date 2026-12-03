export async function findPaymentReceipt(tx, clinicId, patientId, paymentId) {
  const patient = await tx.pacientes.findFirst({
    where: { id_clinica: clinicId, id_paciente: patientId, fecha_eliminacion: null },
    select: { id_paciente: true, nombres: true, apellidos: true, codigo_expediente: true },
  });
  if (!patient) return null;
  const payment = await tx.pagos.findFirst({
    where: { id_clinica: clinicId, id_paciente: patientId, id_pago: paymentId },
    select: {
      id_pago: true, id_consulta: true, id_plan: true, monto: true, moneda: true,
      metodo_pago: true, referencia: true, estado: true, fecha: true,
      usuarios: { select: { nombres: true, apellidos: true } },
    },
  });
  if (!payment) return null;
  const clinic = await tx.clinicas.findUnique({
    where: { id_clinica: clinicId },
    select: { nombre: true, nit: true, direccion: true, telefono: true, correo: true, zona_horaria: true },
  });
  const cancellation = payment.estado === "ANULADO" ? await tx.auditoria.findFirst({
    where: { id_clinica: clinicId, entidad: "pagos", accion: "ANULAR_PAGO", id_entidad: paymentId.toString() },
    orderBy: [{ fecha: "desc" }, { id_auditoria: "desc" }], select: { fecha: true, detalles: true },
  }) : null;
  return { clinic, patient, payment, cancellation };
}
