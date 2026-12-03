import { useOwnClinicLogo } from "../../clinics/hooks/useClinicLogo.js";
import { useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { getPatientPaymentReceipt } from "../api/payments.api.js";
import { paymentErrorMessage } from "../utils/payments-format.js";
import { buildPaymentReceiptHtml, printPaymentReceipt } from "../utils/payment-receipt.js";

import PrintFormatSelect from "./PrintFormatSelect.jsx";

export default function PaymentReceiptDialog(props) {
  const { user } = useAuth();
  if (!user?.roles?.some((role) => ["ADMIN", "RECEPCION"].includes(role.codigo))) return null;
  return <ReceiptContent key={`${user.id_clinica}:${user.id_usuario}:${props.patientId}:${props.paymentId}`} {...props} user={user} />;
}
function ReceiptContent({ open, patientId, paymentId, onClose, user }) {
  const frame = useRef(null);
  const [loadedHtml, setLoadedHtml] = useState("");
  const [printError, setPrintError] = useState("");
  const [format, setFormat] = useState("A4");
  const receipt = useQuery({
    queryKey: ["payment-receipt", user.id_clinica, user.id_usuario, patientId, paymentId],
    queryFn: () => getPatientPaymentReceipt(patientId, paymentId),
    enabled: Boolean(open && patientId && paymentId),
    refetchOnMount: "always", staleTime: 0,
  });
  const logo = useOwnClinicLogo(open);
  const html = receipt.data && !receipt.isError && !logo.isPending ? buildPaymentReceiptHtml(receipt.data, format, logo.data) : "";
  const ready = Boolean(html && loadedHtml === html && !receipt.isFetching && !receipt.isError && !logo.isFetching);

  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="payment-receipt-title">
    <DialogTitle id="payment-receipt-title">Comprobante de pago {receipt.data?.folio ?? ""}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        {receipt.isLoading && <Box sx={{ display: "grid", placeItems: "center", minHeight: 180 }}><CircularProgress /></Box>}
        {receipt.isFetching && !receipt.isLoading && <Typography role="status" variant="body2">Actualizando comprobante...</Typography>}
        {receipt.isError && <Alert severity="error" action={<Button color="inherit" onClick={() => receipt.refetch()}>Reintentar</Button>}>{paymentErrorMessage(receipt.error)}</Alert>}
        {logo.isPending && <Typography role="status">Cargando logo...</Typography>}
        {logo.isError && <Alert severity="warning" action={<Button onClick={() => logo.refetch()}>Reintentar logo</Button>}>No se pudo cargar el logo; puedes imprimir el documento sin él.</Alert>}
        {printError && <Alert severity="error">{printError}</Alert>}
        {html && <PrintFormatSelect value={format} onChange={(next) => { setLoadedHtml(""); setFormat(next); }} />}
        {html && <iframe key={`${receipt.data.consultado_en}:${format}`} ref={frame} title="Vista previa del comprobante de pago" srcDoc={html} onLoad={() => setLoadedHtml(html)} style={{ border: 0, width: "100%", height: "min(65vh, 760px)", minHeight: 350, background: "#fff" }} />}
        {html && <Typography variant="body2" color="text.secondary">En la ventana de impresión puedes elegir Guardar como PDF. El comprobante muestra el importe de este pago.</Typography>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cerrar</Button>
      <Button variant="contained" disabled={!ready} onClick={() => {
        if (!ready) return;
        setPrintError("");
        try { printPaymentReceipt(frame.current); } catch { setPrintError("No fue posible abrir la impresión. Vuelve a cargar el comprobante e inténtalo de nuevo."); }
      }}>Imprimir / Guardar PDF</Button>
    </DialogActions>
  </Dialog>;
}
