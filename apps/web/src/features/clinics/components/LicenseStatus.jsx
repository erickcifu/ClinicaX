import { Chip } from "@mui/material";

const labels = {
  VIGENTE: ["Vigente", "success"],
  POR_VENCER: ["Por vencer", "warning"],
  VENCIDA: ["Vencida", "error"],
  PROGRAMADA: ["Programada", "info"],
  SIN_LICENCIA: ["Sin licencia", "default"],
  SUSPENDIDA: ["Suspendida", "warning"],
  INACTIVA: ["Inactiva", "default"],
  PAGADA: ["Pagada", "success"],
  PENDIENTE: ["Pendiente", "warning"],
  SIN_COBRO: ["Sin cobro", "default"],
  SIN_CUOTA: ["Sin cuota", "default"],
};

export default function LicenseStatus({ status }) {
  const [label, color] = labels[status] ?? [status, "default"];

  return <Chip size="small" color={color} label={label} variant="outlined" />;
}
