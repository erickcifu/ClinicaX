import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createClinicLicense,
  getClinicLicenses,
  recordClinicLicensePayment,
  updateClinicLicenseFee,
} from "../api/licenses.api.js";
import LicenseStatus from "./LicenseStatus.jsx";
import { formatLicenseDate, formatLicenseMoney } from "../utils/licenses-format.js";

const editorTitles = {
  new: "Nuevo periodo",
  fee: "Editar cuota",
  payment: "Registrar pago",
};

const paymentDate = new Intl.DateTimeFormat("es-GT", {
  dateStyle: "medium",
  timeZone: "America/Guatemala",
});

export default function ClinicLicensesDialog({ clinic, onClose }) {
  const queryClient = useQueryClient();
  const fullScreen = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  const clinicId = clinic.id_clinica;
  const queryKey = ["clinics", "licenses", clinicId];
  const [editor, setEditor] = useState(null);
  const [draft, setDraft] = useState({});
  const licenses = useQuery({
    queryKey,
    queryFn: ({ signal }) => getClinicLicenses(clinicId, signal),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (editor.type === "new") return createClinicLicense(clinicId, draft);

      const licenseId = editor.license.id_licencia;
      if (editor.type === "fee") {
        return updateClinicLicenseFee(clinicId, licenseId, {
          cuota_gtq: draft.cuota_gtq,
        });
      }

      return recordClinicLicensePayment(clinicId, licenseId, {
        cuota_gtq: editor.license.cuota_gtq,
        referencia_pago: draft.referencia_pago,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["clinics", "dashboard"] }),
      ]);
      setEditor(null);
    },
  });

  function openEditor(type, license) {
    save.reset();
    setEditor({ type, license });
    setDraft(type === "fee" ? { cuota_gtq: license.cuota_gtq ?? "" } : {});
  }

  function field(name) {
    return {
      value: draft[name] ?? "",
      onChange: (event) => {
        const { value } = event.target;
        setDraft((previous) => ({ ...previous, [name]: value }));
      },
      disabled: save.isPending,
      required: true,
      fullWidth: true,
    };
  }

  return (
    <Dialog
      open
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      aria-labelledby="clinic-licenses-title"
      onClose={save.isPending ? undefined : onClose}
    >
      <DialogTitle id="clinic-licenses-title">Licencias de {clinic.nombre}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {licenses.isLoading && <CircularProgress size={24} aria-label="Cargando licencias" />}
          {licenses.isError && <Alert severity="error">No fue posible cargar las licencias.</Alert>}

          {editor ? (
            <Box component="form" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
              <Stack spacing={2}>
                <Typography variant="h6">{editorTitles[editor.type]}</Typography>
                {save.isError && (
                  <Alert severity="error">
                    {save.error?.response?.data?.error?.message ?? "No fue posible guardar el cambio."}
                  </Alert>
                )}
                {editor.type === "new" && (
                  <>
                    <TextField label="Plan" {...field("plan")} slotProps={{ htmlInput: { maxLength: 50 } }} />
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <TextField
                        label="Fecha de inicio"
                        type="date"
                        {...field("fecha_inicio")}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                      <TextField
                        label="Fecha de vencimiento"
                        type="date"
                        {...field("fecha_fin")}
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: draft.fecha_inicio } }}
                      />
                    </Stack>
                  </>
                )}
                {editor.type === "payment" ? (
                  <>
                    <Typography color="text.secondary">
                      Importe a registrar {formatLicenseMoney(editor.license.cuota_gtq)}
                    </Typography>
                    <TextField label="Referencia del pago" {...field("referencia_pago")} slotProps={{ htmlInput: { maxLength: 150 } }} />
                  </>
                ) : (
                  <TextField
                    label="Cuota en quetzales"
                    {...field("cuota_gtq")}
                    slotProps={{ htmlInput: { inputMode: "decimal", maxLength: 13 } }}
                  />
                )}
                <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                  <Button disabled={save.isPending} onClick={() => setEditor(null)}>Cancelar</Button>
                  <Button variant="contained" type="submit" loading={save.isPending}>Guardar</Button>
                </Stack>
              </Stack>
            </Box>
          ) : (
            <>
              <Button variant="contained" onClick={() => openEditor("new")} sx={{ alignSelf: "flex-start" }}>
                Nuevo periodo
              </Button>
              {licenses.data?.length === 0 && <Alert severity="info">Esta clínica aún no tiene licencias.</Alert>}
              {licenses.data?.map((license) => (
                <Card variant="outlined" key={license.id_licencia}>
                  <CardContent>
                    <Stack spacing={1}>
                      <Typography fontWeight={600}>{license.plan} · {formatLicenseMoney(license.cuota_gtq)}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {formatLicenseDate(license.fecha_inicio)} al {formatLicenseDate(license.fecha_fin)}
                      </Typography>
                      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                        <LicenseStatus status={license.vigencia} />
                        <LicenseStatus status={license.estado_pago} />
                      </Stack>
                      {license.pagada_en && (
                        <Typography variant="body2">
                          Pago registrado el {paymentDate.format(new Date(license.pagada_en))} · {license.referencia_pago}
                        </Typography>
                      )}
                      {!license.pagada_en && (
                        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                          <Button size="small" onClick={() => openEditor("fee", license)}>Editar cuota</Button>
                          {license.estado_pago === "PENDIENTE" && (
                            <Button size="small" onClick={() => openEditor("payment", license)}>Registrar pago</Button>
                          )}
                        </Stack>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={save.isPending}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
