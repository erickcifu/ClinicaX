import { useRef, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { getConsultationPrescriptions, issueConsultationPrescription } from "../api/prescriptions.api.js";
import { paymentErrorMessage } from "../utils/payments-format.js";
import { prescriptionDate } from "../utils/prescription-print.js";
import { emptyPrescriptionMedicine, newPrescriptionDraft, prescriptionPayload, validatePrescriptionDraft } from "../utils/prescription-form.js";
import PrescriptionPrintDialog from "./PrescriptionPrintDialog.jsx";

export default function ConsultationPrescriptionsPanel(props) {
  const { user } = useAuth();
  if (!user?.roles?.some((role) => ["ADMIN", "ODONTOLOGO", "ASISTENTE"].includes(role.codigo))) return null;
  return <PrescriptionsContent key={`${user.id_clinica}:${user.id_usuario}:${props.patientId}:${props.consultationId}`} {...props} user={user} />;
}
function PrescriptionsContent({ patientId, consultationId, user }) {
  const client = useQueryClient();
  const queryKey = ["prescriptions", user.id_clinica, user.id_usuario, patientId, consultationId];
  const query = useQuery({ queryKey, queryFn: () => getConsultationPrescriptions(patientId, consultationId), enabled: Boolean(patientId && consultationId), staleTime: 0 });
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [uncertain, setUncertain] = useState(false);
  const attempt = useRef(null);
  const submitting = useRef(false);
  const canIssue = !query.isError && !query.isFetching && query.data?.consulta.estado === "ABIERTA" && query.data?.paciente_activo &&
    String(query.data.consulta.id_odontologo) === String(user.id_usuario) && user.roles.some((role) => role.codigo === "ODONTOLOGO");
  const mutation = useMutation({
    mutationFn: (payload) => issueConsultationPrescription(patientId, consultationId, payload),
    onSuccess: (result) => {
      submitting.current = false; attempt.current = null; setUncertain(false); setDraft(null); setError("");
      setNotice("Receta guardada correctamente."); setSelected(result.id_receta);
      void client.invalidateQueries({ queryKey });
    },
    onError: (failure) => {
      submitting.current = false;
      const status = failure?.response?.status;
      if (status && status >= 400 && status < 500 && status !== 408) {
        attempt.current = null; setUncertain(false);
      } else setUncertain(true);
      setError(paymentErrorMessage(failure));
    },
  });
  const locked = mutation.isPending || uncertain;
  function change(index, name, value) {
    setDraft((current) => ({ ...current, medicamentos: current.medicamentos.map((item, i) => i === index ? { ...item, [name]: value } : item) }));
  }
  function closeForm() {
    if (mutation.isPending) return;
    if (draft && !window.confirm(uncertain
      ? "El guardado no se pudo confirmar. Si cierras, revisa el listado antes de emitir otra receta para evitar duplicados. ¿Cerrar?"
      : "¿Cerrar y descartar este borrador de receta?")) return;
    setDraft(null); setError(""); setUncertain(false); attempt.current = null;
    void client.invalidateQueries({ queryKey });
  }
  function save(event) {
    event.preventDefault();
    if (submitting.current || mutation.isPending || (!canIssue && !uncertain)) return;
    const validation = validatePrescriptionDraft(draft);
    if (validation) { setError(validation); return; }
    const payload = attempt.current ?? prescriptionPayload(draft);
    attempt.current = payload; submitting.current = true; setError(""); mutation.mutate(payload);
  }
  return <Box sx={{ mt: 3 }}>
    <Divider sx={{ mb: 3 }} />
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }}>
        <Box><Typography variant="h6">Recetas de la consulta</Typography><Typography variant="body2" color="text.secondary">Medicamentos e indicaciones emitidos por el odontólogo responsable.</Typography></Box>
        {canIssue && <Button variant="outlined" onClick={() => {
          setError(""); setNotice(""); setUncertain(false); attempt.current = null;
          try { setDraft(newPrescriptionDraft()); } catch { setNotice("No se pudo preparar la receta. Recarga la página y vuelve a intentarlo."); }
        }}>Nueva receta</Button>}
      </Stack>
      {query.isLoading && <Typography role="status">Cargando recetas...</Typography>}
      {query.isError && <Alert severity="error" action={<Button onClick={() => query.refetch()}>Reintentar</Button>}>{paymentErrorMessage(query.error)}</Alert>}
      {notice && <Alert severity="info" onClose={() => setNotice("")}>{notice}</Alert>}
      {!query.isLoading && !query.isError && query.data?.recetas.length === 0 && <Typography color="text.secondary">No se han emitido recetas en esta consulta.</Typography>}
      {!query.isError && query.data?.recetas.map((item) => <Box key={item.id_receta} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }}>
          <Box><Typography fontWeight={700}>{item.folio}</Typography><Typography variant="body2">{prescriptionDate(item.fecha, query.data.zona_horaria)} · {item.odontologo.nombres} {item.odontologo.apellidos}</Typography>
            <Typography variant="body2" color="text.secondary">{item.cantidad_medicamentos} medicamento(s)</Typography></Box>
          <Button onClick={() => setSelected(item.id_receta)}>Ver / Imprimir receta</Button>
        </Stack>
      </Box>)}
    </Stack>
    <Dialog open={Boolean(draft)} onClose={closeForm} fullWidth maxWidth="md" aria-labelledby="create-prescription-title">
      <Box component="form" onSubmit={save}>
        <DialogTitle id="create-prescription-title">Nueva receta</DialogTitle>
        <DialogContent dividers><Stack spacing={3}>
          <Typography variant="body2">Revisa los medicamentos e indicaciones antes de guardar. La receta emitida se conserva en el historial de esta consulta.</Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {uncertain && <Alert severity="warning">El guardado no se pudo confirmar. Reintenta con el mismo contenido; la solicitud conserva su identificador para evitar duplicados.</Alert>}
          {draft?.medicamentos.map((item, index) => <Box key={index} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
            <Stack spacing={2}>
              <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography fontWeight={700}>Medicamento {index + 1}</Typography>
                <Button color="error" disabled={locked || draft.medicamentos.length === 1} onClick={() => setDraft((current) => ({ ...current, medicamentos: current.medicamentos.filter((_, i) => i !== index) }))}>Quitar</Button></Stack>
              <TextField label="Medicamento" required fullWidth value={item.medicamento} disabled={locked} onChange={(event) => change(index, "medicamento", event.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} />
              <TextField label="Presentación / concentración" fullWidth value={item.presentacion} disabled={locked} onChange={(event) => change(index, "presentacion", event.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Dosis" required fullWidth value={item.dosis} disabled={locked} onChange={(event) => change(index, "dosis", event.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
                <TextField label="Frecuencia" fullWidth value={item.frecuencia} disabled={locked} onChange={(event) => change(index, "frecuencia", event.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Duración en días" type="number" fullWidth value={item.duracion_dias} disabled={locked} onChange={(event) => change(index, "duracion_dias", event.target.value)} slotProps={{ htmlInput: { min: 1, max: 32767, step: 1 } }} />
                <TextField label="Vía de administración" fullWidth value={item.via_administracion} disabled={locked} onChange={(event) => change(index, "via_administracion", event.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
              </Stack>
              <TextField label="Indicaciones del medicamento" multiline minRows={2} fullWidth value={item.indicaciones} disabled={locked} onChange={(event) => change(index, "indicaciones", event.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
            </Stack>
          </Box>)}
          <Button disabled={locked || (draft?.medicamentos.length ?? 0) >= 20} onClick={() => setDraft((current) => ({ ...current, medicamentos: [...current.medicamentos, emptyPrescriptionMedicine()] }))}>Agregar medicamento</Button>
          <TextField label="Indicaciones generales" multiline minRows={3} fullWidth value={draft?.indicaciones_generales ?? ""} disabled={locked} onChange={(event) => setDraft((current) => ({ ...current, indicaciones_generales: event.target.value }))} slotProps={{ htmlInput: { maxLength: 4000 } }} />
        </Stack></DialogContent>
        <DialogActions><Button disabled={mutation.isPending} onClick={closeForm}>Cancelar</Button><Button type="submit" variant="contained" disabled={mutation.isPending || (!canIssue && !uncertain)}>{mutation.isPending ? "Guardando..." : uncertain ? "Reintentar guardado" : "Guardar receta"}</Button></DialogActions>
      </Box>
    </Dialog>
    {selected && <PrescriptionPrintDialog open patientId={patientId} consultationId={consultationId} prescriptionId={selected} onClose={() => setSelected(null)} />}
  </Box>;
}
