import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";

import { getConsultations } from "../api/consultations.api.js";
import OdontogramPanel from "./odontogram/OdontogramPanel.jsx";
import TreatmentRecordsPanel from "./TreatmentRecordsPanel.jsx";

const consultationDate = new Intl.DateTimeFormat("es-GT", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Guatemala",
});

export default function ConsultationRecordsPanel({
  patientId,
  section,
  canEdit,
  onOpenConsultations,
}) {
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["consultations", patientId],
    queryFn: () => getConsultations(patientId),
    enabled: Boolean(patientId),
  });

  if (isLoading) {
    return (
      <Box sx={{ display: "grid", placeItems: "center", py: 4 }}>
        <CircularProgress aria-label="Cargando consultas" />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => void refetch()}>
            Reintentar
          </Button>
        }
      >
        {error?.response?.data?.error?.message || "No fue posible cargar las consultas."}
      </Alert>
    );
  }

  const consultations = data?.consultations ?? [];

  if (consultations.length === 0) {
    return (
      <Stack spacing={1.5}>
        <Alert severity="info">El paciente aún no tiene consultas registradas.</Alert>
        <Button onClick={onOpenConsultations} sx={{ alignSelf: "flex-start" }}>
          Ir a Consultas
        </Button>
      </Stack>
    );
  }

  const consultation =
    consultations.find((item) => item.id_consulta === selectedId) ??
    consultations.find((item) => item.estado === "ABIERTA") ??
    consultations[0];

  const isOpen = consultation.estado === "ABIERTA";
  const canModify = Boolean(canEdit && isOpen);
  const panelKey = `${consultation.id_consulta}:${canModify}`;

  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "flex-start", sm: "center" } }}
      >
        <TextField
          select
          fullWidth
          size="small"
          label="Consulta"
          value={consultation.id_consulta}
          onChange={(event) => setSelectedId(event.target.value)}
          sx={{ maxWidth: { sm: 380 } }}
        >
          {consultations.map((item) => (
            <MenuItem key={item.id_consulta} value={item.id_consulta}>
              Consulta #{item.id_consulta} · {consultationDate.format(new Date(item.fecha_hora_inicio))}
              {item.estado === "ABIERTA" ? " · Abierta" : " · Finalizada"}
            </MenuItem>
          ))}
        </TextField>

        <Chip
          size="small"
          label={canModify ? "Consulta abierta" : "Solo lectura"}
          color={canModify ? "primary" : "default"}
          variant="outlined"
        />
      </Stack>

      {section === "odontogram" ? (
        <OdontogramPanel
          key={panelKey}
          patientId={patientId}
          consultationId={consultation.id_consulta}
          canEdit={canModify}
        />
      ) : (
        <TreatmentRecordsPanel
          key={panelKey}
          patientId={patientId}
          consultationId={consultation.id_consulta}
          canEdit={canModify}
        />
      )}
    </Stack>
  );
}   