import { useOwnClinicLogo } from "../../clinics/hooks/useClinicLogo.js";
import { useRef, useState } from "react";
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { getConsultationPrescription } from "../api/prescriptions.api.js";
import { buildPrescriptionHtml } from "../utils/prescription-print.js";
import { paymentErrorMessage } from "../utils/payments-format.js";
import { printPaymentReceipt } from "../utils/payment-receipt.js";
import PrintFormatSelect from "./PrintFormatSelect.jsx";

export default function PrescriptionPrintDialog(props) {
  const { user } = useAuth();
  if (!user?.roles?.some((role) => ["ADMIN", "ODONTOLOGO", "ASISTENTE"].includes(role.codigo))) return null;
  return <PrescriptionContent key={`${user.id_clinica}:${user.id_usuario}:${props.patientId}:${props.consultationId}:${props.prescriptionId}`} {...props} user={user} />;
}
function PrescriptionContent({ open, patientId, consultationId, prescriptionId, onClose, user }) {
  const frame = useRef(null);
  const [loadedHtml, setLoadedHtml] = useState("");
  const [format, setFormat] = useState("A4");
  const [printError, setPrintError] = useState("");
  const query = useQuery({
    queryKey: ["prescription", user.id_clinica, user.id_usuario, patientId, consultationId, prescriptionId],
    queryFn: () => getConsultationPrescription(patientId, consultationId, prescriptionId),
    enabled: Boolean(open && patientId && consultationId && prescriptionId), refetchOnMount: "always", staleTime: 0,
  });
  const logo = useOwnClinicLogo(open);
  const html = query.data && !query.isError && !logo.isPending ? buildPrescriptionHtml(query.data, format, logo.data) : "";
  const ready = Boolean(html && html === loadedHtml && !query.isFetching && !query.isError && !logo.isFetching);
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="prescription-print-title">
    <DialogTitle id="prescription-print-title">Receta {query.data?.folio ?? ""}</DialogTitle>
    <DialogContent dividers><Stack spacing={2}>
      {query.isLoading && <CircularProgress />}
      {query.isFetching && !query.isLoading && <Typography role="status">Actualizando receta...</Typography>}
      {query.isError && <Alert severity="error" action={<Button onClick={() => query.refetch()}>Reintentar</Button>}>{paymentErrorMessage(query.error)}</Alert>}
      {logo.isPending && <Typography role="status">Cargando logo...</Typography>}
      {logo.isError && <Alert severity="warning" action={<Button onClick={() => logo.refetch()}>Reintentar logo</Button>}>No se pudo cargar el logo; puedes imprimir el documento sin él.</Alert>}
      {printError && <Alert severity="error">{printError}</Alert>}
      {html && <>
        <PrintFormatSelect value={format} onChange={(next) => { setLoadedHtml(""); setFormat(next); }} />
        <iframe key={`${query.data.consultado_en}:${format}`} ref={frame} title="Vista previa de la receta" srcDoc={html} onLoad={() => setLoadedHtml(html)} style={{ border: 0, width: "100%", height: "min(65vh, 760px)", minHeight: 350, background: "#fff" }} />
      </>}
    </Stack></DialogContent>
    <DialogActions><Button onClick={onClose}>Cerrar</Button><Button variant="contained" disabled={!ready} onClick={() => {
      if (!ready) return;
      setPrintError("");
      try { printPaymentReceipt(frame.current); } catch { setPrintError("No fue posible abrir la impresión. Vuelve a cargar la receta."); }
    }}>Imprimir / Guardar PDF</Button></DialogActions>
  </Dialog>;
}
