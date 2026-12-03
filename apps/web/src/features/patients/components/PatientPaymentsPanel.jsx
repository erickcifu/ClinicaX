import { useRef, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, Divider, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { createPatientPayment, getPatientPayments, voidPatientPayment } from "../api/payments.api.js";
import {
  forgetPendingPayment, formatPaymentDate, formatPaymentMoney, isPositivePayment, newPaymentDraft,
  PAYMENT_METHODS, paymentErrorMessage, readPendingPayment,
} from "../utils/payments-format.js";

// ClinicAX: comprobantes de pago (recibos-v1).
import PaymentReceiptDialog from "./PaymentReceiptDialog.jsx";

export default function PatientPaymentsPanel({ patientId }) {
  const { user } = useAuth();
  const roles = user?.roles?.map((role) => role.codigo) ?? [];
  if (!roles.some((role) => ["ADMIN", "RECEPCION"].includes(role))) {
    return <Alert severity="info">No tienes acceso a los cobros del paciente.</Alert>;
  }
  return <PaymentAccount key={`${user.id_clinica}:${user.id_usuario}:${patientId}`} patientId={patientId} user={user} canVoid={roles.includes("ADMIN")} />;
}

function PaymentAccount({ patientId, user, canVoid }) {
  const cache = useQueryClient();
  const queryKey = ["patient-payments", user.id_clinica, user.id_usuario, patientId];
  const storageKey = `clinicax:pending-payment:${user.id_clinica}:${user.id_usuario}:${patientId}`;
  const [draft, setDraft] = useState(() => readPendingPayment(storageKey) ?? newPaymentDraft());
  const [submitted, setSubmitted] = useState(() => Boolean(readPendingPayment(storageKey)));
  const [createOpen, setCreateOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [receiptPaymentId, setReceiptPaymentId] = useState(null);
  const submitting = useRef(false);
  const account = useQuery({ queryKey, queryFn: () => getPatientPayments(patientId), enabled: Boolean(patientId), refetchOnMount: "always" });

  const register = useMutation({
    mutationFn: (payload) => createPatientPayment(patientId, payload),
    onSuccess: async (result) => {
      forgetPendingPayment(storageKey);
      setSubmitted(false);
      setDraft(newPaymentDraft());
      setCreateOpen(false);
      setFormError("");
      setMessage(result.repetido ? "El pago ya estaba registrado. Se actualizó el historial." : "Pago registrado correctamente.");
      await cache.invalidateQueries({ queryKey });
    },
    onError: async (error) => {
      if (error.response && error.response.status < 500) {
        forgetPendingPayment(storageKey);
        setSubmitted(false);
        setDraft((current) => ({ ...current, clave_idempotencia: crypto.randomUUID() }));
        setFormError(paymentErrorMessage(error));
      } else {
        setFormError("No se pudo confirmar el registro. Reintenta esta misma operación para evitar duplicar el pago.");
      }
      await cache.invalidateQueries({ queryKey });
    },
    onSettled: () => { submitting.current = false; },
  });
  const cancellation = useMutation({
    mutationFn: ({ id_pago, motivo }) => voidPatientPayment(patientId, id_pago, motivo),
    onSuccess: async () => {
      setVoidTarget(null); setReason(""); setMessage("Pago anulado. El registro permanece en el historial.");
      await cache.invalidateQueries({ queryKey });
    },
    onError: () => cache.invalidateQueries({ queryKey }),
  });

  function edit(field, value) {
    if (submitted || register.isPending) return;
    setFormError("");
    setDraft((current) => ({ ...current, [field]: value }));
  }
  function submitPayment(event) {
    event.preventDefault();
    if (submitting.current || register.isPending || cancellation.isPending) return;
    if (!submitted && (!account.data?.permite_registrar || account.isFetching || account.isError || !isPositivePayment(draft.monto))) return;
    if (draft.metodo_pago !== "EFECTIVO" && !draft.referencia.trim()) { setFormError("Ingresa la referencia del pago."); return; }
    const payload = { ...draft, monto: draft.monto.trim(), referencia: draft.referencia.trim(), observaciones: draft.observaciones.trim() };
    try { sessionStorage.setItem(storageKey, JSON.stringify(payload)); }
    catch { setFormError("No fue posible preparar el registro. Permite el almacenamiento de esta página y vuelve a intentarlo."); return; }
    submitting.current = true;
    setSubmitted(true); setFormError("");
    register.mutate(payload);
  }

  if (account.isLoading) return <Box sx={{ minHeight: 200, display: "grid", placeItems: "center" }}><CircularProgress /></Box>;
  if (account.isError || !account.data) return <Alert severity="error" action={<Button color="inherit" onClick={() => account.refetch()}>Reintentar</Button>}>No fue posible cargar los cobros del paciente.</Alert>;
  const { resumen, pagos, consultas, avisos, permite_registrar } = account.data;
  const hasBalance = Number(resumen.pendiente) > 0;
  const canSubmit = submitted || (permite_registrar && hasBalance && !account.isFetching && isPositivePayment(draft.monto));
  const busy = register.isPending || cancellation.isPending;

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>Pagos del paciente</Typography>
          <Typography variant="body2" color="text.secondary">Registra abonos y consulta el saldo general en quetzales.</Typography>
        </Box>
        <Button variant="contained" disabled={busy || (!submitted && (!permite_registrar || !hasBalance || account.isFetching))} onClick={() => { setCreateOpen(true); setMessage(""); }}>
          {submitted ? "Revisar pago pendiente" : "Registrar pago"}
        </Button>
      </Stack>
      {message && <Alert severity="success" onClose={() => setMessage("")}>{message}</Alert>}
      {account.isFetching && <Typography variant="body2" color="text.secondary" role="status">Actualizando saldo...</Typography>}
      {submitted && <Alert severity="warning">Hay un registro pendiente de confirmar. Usa Revisar pago pendiente y reintenta la misma operación.</Alert>}
      {avisos.map((warning) => <Alert key={warning} severity="warning">{warning}</Alert>)}
      {!permite_registrar && <Alert severity="info">El registro de nuevos pagos requiere un paciente activo y moneda GTQ.</Alert>}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" }, gap: 2 }}>
        {[["Tratamientos", resumen.tratamientos], ["Pagado", resumen.pagado], ["Pendiente", resumen.pendiente], ["Saldo a favor", resumen.saldo_a_favor]].map(([label, value]) => (
          <Card key={label} variant="outlined"><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h5" fontWeight={700}>{formatPaymentMoney(value)}</Typography></CardContent></Card>
        ))}
      </Box>
      <Typography variant="body2" color="text.secondary">
        El total usa los importes de tratamientos sin plan de consultas no canceladas y se actualiza si esos importes cambian. La consulta de referencia identifica el pago; el abono se aplica al saldo general del paciente.
      </Typography>
      {pagos.length === 0 && <Alert severity="info">Este paciente todavía no tiene pagos registrados.</Alert>}
      {pagos.map((payment) => (
        <Card key={payment.id_pago} variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent><Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
              <Typography variant="h6">Pago #{payment.id_pago} · {formatPaymentMoney(payment.monto, payment.moneda)}</Typography>
              <Chip size="small" label={payment.estado === "APLICADO" ? "Aplicado" : payment.estado === "ANULADO" ? "Anulado" : payment.estado} color={payment.estado === "APLICADO" ? "success" : "default"} />
            </Stack>
            <Typography variant="body2" color="text.secondary">{formatPaymentDate(payment.fecha)} · {PAYMENT_METHODS[payment.metodo_pago] ?? payment.metodo_pago}</Typography>
            <Divider />
            <Typography variant="body2">Registrado por: {payment.registrado_por}</Typography>
            {payment.id_consulta && <Typography variant="body2">Consulta de referencia: #{payment.id_consulta}</Typography>}
            {payment.referencia && <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>Referencia: {payment.referencia}</Typography>}
            {payment.observaciones && <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{payment.observaciones}</Typography>}
            {!payment.incluido_en_saldo && <Alert severity="info">Pago de plan u otra moneda. No se incluye en este saldo.</Alert>}
            {payment.anulacion && <Alert severity="info">Anulado el {formatPaymentDate(payment.anulacion.fecha)}. Motivo: {payment.anulacion.motivo}</Alert>}
            <Button sx={{ alignSelf: "flex-start" }} onClick={() => setReceiptPaymentId(payment.id_pago)}>Ver comprobante</Button>
            {canVoid && payment.incluido_en_saldo && payment.estado === "APLICADO" && <Button color="error" disabled={busy} sx={{ alignSelf: "flex-start" }} onClick={() => { cancellation.reset(); setReason(""); setVoidTarget(payment); }}>Anular pago</Button>}
          </Stack></CardContent>
        </Card>
      ))}

      <PaymentReceiptDialog open={Boolean(receiptPaymentId)} patientId={patientId} paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />

      <Dialog open={createOpen} fullWidth maxWidth="sm" onClose={register.isPending ? undefined : () => setCreateOpen(false)} aria-labelledby="patient-payment-title">
        <Box component="form" onSubmit={submitPayment}>
          <DialogTitle id="patient-payment-title">{submitted ? "Confirmar registro pendiente" : "Registrar pago"}</DialogTitle>
          <DialogContent dividers><Stack spacing={2}>
            <Typography>Saldo pendiente: {formatPaymentMoney(resumen.pendiente)}</Typography>
            {submitted && <Alert severity="info">Se conserva la misma operación para poder reintentar sin registrar otro pago.</Alert>}
            {formError && <Alert severity="error">{formError}</Alert>}
            <TextField label="Monto en quetzales" value={draft.monto} onChange={(event) => edit("monto", event.target.value)} required disabled={submitted || register.isPending} slotProps={{ htmlInput: { inputMode: "decimal", maxLength: 13 } }} helperText="Mayor que cero, con hasta dos decimales. Ejemplo: 150.50" />
            <TextField select label="Método de pago" value={draft.metodo_pago} onChange={(event) => edit("metodo_pago", event.target.value)} disabled={submitted || register.isPending}>{Object.entries(PAYMENT_METHODS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField>
            <TextField label="Referencia" value={draft.referencia} onChange={(event) => edit("referencia", event.target.value)} required={draft.metodo_pago !== "EFECTIVO"} disabled={submitted || register.isPending} slotProps={{ htmlInput: { maxLength: 150 } }} />
            <TextField select label="Consulta de referencia (opcional)" value={draft.id_consulta ?? ""} onChange={(event) => edit("id_consulta", event.target.value || null)} disabled={submitted || register.isPending}>
              <MenuItem value="">Sin consulta de referencia</MenuItem>
              {consultas.map((entry) => <MenuItem key={entry.id_consulta} value={entry.id_consulta}>Consulta #{entry.id_consulta} · {formatPaymentDate(entry.fecha)}</MenuItem>)}
              {submitted && draft.id_consulta && !consultas.some((entry) => entry.id_consulta === draft.id_consulta) && <MenuItem value={draft.id_consulta}>Consulta #{draft.id_consulta}</MenuItem>}
            </TextField>
            <TextField label="Observaciones" multiline minRows={2} value={draft.observaciones} onChange={(event) => edit("observaciones", event.target.value)} disabled={submitted || register.isPending} slotProps={{ htmlInput: { maxLength: 1000 } }} />
          </Stack></DialogContent>
          <DialogActions><Button onClick={() => setCreateOpen(false)} disabled={register.isPending}>Cerrar</Button><Button type="submit" variant="contained" disabled={!canSubmit || busy}>{register.isPending ? "Guardando..." : submitted ? "Reintentar registro" : "Guardar pago"}</Button></DialogActions>
        </Box>
      </Dialog>
      <Dialog open={canVoid && Boolean(voidTarget)} fullWidth maxWidth="sm" onClose={cancellation.isPending ? undefined : () => setVoidTarget(null)} aria-labelledby="void-payment-title">
        <Box component="form" onSubmit={(event) => { event.preventDefault(); if (canVoid && voidTarget && reason.trim().length >= 5 && !busy) cancellation.mutate({ id_pago: voidTarget.id_pago, motivo: reason.trim() }); }}>
          <DialogTitle id="void-payment-title">Anular pago #{voidTarget?.id_pago}</DialogTitle>
          <DialogContent dividers><Stack spacing={2}>
            <Alert severity="warning">El importe dejará de descontarse del saldo. El pago y el motivo permanecerán en el historial.</Alert>
            {cancellation.isError && <Alert severity="error">{paymentErrorMessage(cancellation.error)}</Alert>}
            <TextField autoFocus label="Motivo de anulación" value={reason} onChange={(event) => setReason(event.target.value)} required multiline minRows={2} disabled={cancellation.isPending} slotProps={{ htmlInput: { minLength: 5, maxLength: 500 } }} />
          </Stack></DialogContent>
          <DialogActions><Button disabled={cancellation.isPending} onClick={() => setVoidTarget(null)}>Volver</Button><Button type="submit" color="error" variant="contained" disabled={busy || reason.trim().length < 5}>Confirmar anulación</Button></DialogActions>
        </Box>
      </Dialog>
    </Stack>
  );
}
