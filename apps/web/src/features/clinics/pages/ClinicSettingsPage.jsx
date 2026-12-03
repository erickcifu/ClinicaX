import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import SaveIcon from "@mui/icons-material/Save";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PaletteIcon from "@mui/icons-material/Palette";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  getClinicSettings,
  getMyClinicSettings,
  updateClinic,
  updateClinicSettings,
  updateMyClinicProfile,
  updateMyClinicSettings,
} from "../api/clinics.api.js";
import { clinicSettingsSchema } from "../schemas/clinic-settings.schema.js";
import { useAuth } from "../../auth/context/useAuth.js";
import { defaultBranding } from "../../../theme/branding.js";
import {
  createClinicTheme,
  getClinicAppearance,
} from "../../../theme/createClinicTheme.js";

import ClinicIdentityPanel from "../components/ClinicIdentityPanel.jsx";

function getAgendaValues(settings) {
  return {
    duracion_cita_minutos: settings.duracion_cita_minutos ?? 30,
    horas_recordatorio: settings.horas_recordatorio ?? 24,
    permite_portal_paciente: settings.permite_portal_paciente ?? true,
    moneda: settings.moneda?.trim() || "GTQ",
  };
}

function MutationMessage({ mutation, success, error }) {
  if (mutation.isSuccess) {
    return <Alert severity="success">{success}</Alert>;
  }

  if (mutation.isError) {
    return (
      <Alert severity="error">
        {mutation.error?.response?.data?.error?.message ?? error}
      </Alert>
    );
  }

  return null;
}

export default function ClinicSettingsPage({ isOwnClinic = false }) {
  const { id } = useParams();
  const { user } = useAuth();
  const clinicId = isOwnClinic ? user?.id_clinica ?? user?.clinica?.id_clinica : id;

  const { data, isPending, isError, error } = useQuery({
    queryKey: ["clinics", "settings", clinicId],
    queryFn: () => isOwnClinic ? getMyClinicSettings() : getClinicSettings(clinicId),
    enabled: Boolean(clinicId),
  });

  if (isPending) {
    return (
      <Box sx={{ minHeight: 300, display: "grid", placeItems: "center" }}>
        <CircularProgress aria-label="Cargando configuración" />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert severity="error">
        {error?.response?.data?.error?.message ??
          "No fue posible cargar la configuración de la clínica."}
      </Alert>
    );
  }

  return (
    <ClinicSettingsForm
      key={clinicId}
      clinic={data.clinic}
      settings={data.settings}
      isOwnClinic={isOwnClinic}
    />
  );
}

function ClinicSettingsForm({ clinic, settings, isOwnClinic }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clinicId = clinic.id_clinica;
  const settingsKey = ["clinics", "settings", clinicId];
  const profileKey = ["clinics", "profile", clinicId];

  const [activeTab, setActiveTab] = useState(0);
  const [nameDraft, setNameDraft] = useState(null);
  const [appearanceDraft, setAppearanceDraft] = useState(null);

  const name = nameDraft ?? clinic.nombre;
  const trimmedName = name.trim();
  const branding =
    appearanceDraft ?? getClinicAppearance(settings.configuracion_extra?.branding);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(clinicSettingsSchema),
    defaultValues: getAgendaValues(settings),
  });

  useEffect(() => {
    reset(getAgendaValues(settings));
  }, [settings, reset]);

  function saveSettings(data) {
    return isOwnClinic
      ? updateMyClinicSettings(data)
      : updateClinicSettings(clinicId, data);
  }

  function refreshSettings() {
    return queryClient.invalidateQueries({ queryKey: settingsKey, exact: true });
  }

  function refreshProfile() {
    return queryClient.invalidateQueries({ queryKey: profileKey, exact: true });
  }

  const nameMutation = useMutation({
    mutationFn: (nombre) => isOwnClinic
      ? updateMyClinicProfile({ nombre })
      : updateClinic(clinicId, { nombre }),
    onSuccess: async () => {
      await Promise.all([
        refreshSettings(),
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: ["clinics"], exact: true }),
      ]);
      setNameDraft(null);
    },
  });

  const agendaMutation = useMutation({
    mutationFn: saveSettings,
    onSuccess: refreshSettings,
  });

  const appearanceMutation = useMutation({
    mutationFn: (appearance) => {
      const extra = settings.configuracion_extra;

      return saveSettings({
        configuracion_extra: {
          ...(extra && typeof extra === "object" && !Array.isArray(extra) ? extra : {}),
          branding: appearance,
        },
      });
    },
    onSuccess: async () => {
      await Promise.all([refreshSettings(), refreshProfile()]);
      setAppearanceDraft(null);
    },
  });

  const canSaveName =
    trimmedName.length >= 3 &&
    trimmedName.length <= 150 &&
    trimmedName !== clinic.nombre &&
    !nameMutation.isPending;

  function submitName(event) {
    event.preventDefault();
    if (canSaveName) nameMutation.mutate(trimmedName);
  }

  return (
    <Box>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate(isOwnClinic ? "/" : "/clinics")}
        sx={{ mb: 2 }}
      >
        {isOwnClinic ? "Volver al Dashboard" : "Volver a clínicas"}
      </Button>

      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{ mb: 3, justifyContent: "space-between", alignItems: { md: "center" } }}
      >
        <Box>
          <Typography variant="h4">Configuración</Typography>
          <Typography color="text.secondary">{clinic.nombre}</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          {clinic.zona_horaria}
        </Typography>
      </Stack>

      <Card>
        <Tabs
          value={activeTab}
          onChange={(_, value) => setActiveTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}
        >
          <Tab label="General" />
          <Tab label="Agenda" />
          <Tab label="Apariencia" />
        </Tabs>

        <CardContent>
          {activeTab === 0 && (
            <Stack spacing={3}>
            <Box component="form" onSubmit={submitName}>
              <Typography variant="h6" gutterBottom>
                Información general
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Información básica de la clínica.
              </Typography>

              <Stack spacing={2}>
                <MutationMessage
                  mutation={nameMutation}
                  success="Nombre actualizado correctamente."
                  error="No fue posible actualizar el nombre."
                />
                <TextField
                  label="Nombre"
                  value={name}
                  onChange={(event) => setNameDraft(event.target.value)}
                  fullWidth
                  required
                  disabled={nameMutation.isPending}
                  error={nameDraft !== null && trimmedName.length < 3}
                  helperText={nameDraft !== null && trimmedName.length < 3
                    ? "El nombre debe tener al menos 3 caracteres."
                    : undefined}
                  slotProps={{ htmlInput: { maxLength: 150 } }}
                />
                <TextField
                  label="Zona horaria"
                  value={clinic.zona_horaria ?? ""}
                  fullWidth
                  disabled
                />
                <TextField label="Estado" value={clinic.estado ?? ""} fullWidth disabled />
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveIcon />}
                  disabled={!canSaveName}
                  sx={{ alignSelf: "flex-start" }}
                >
                  {nameMutation.isPending ? "Guardando..." : "Guardar nombre"}
                </Button>
              </Stack>
            </Box>
            <ClinicIdentityPanel clinic={clinic} isOwnClinic={isOwnClinic} />
            </Stack>
          )}

          {activeTab === 1 && (
            <Box component="form" onSubmit={handleSubmit((data) => agendaMutation.mutate(data))}>
              <Typography variant="h6" gutterBottom>Agenda y operación</Typography>
              <Typography variant="body2" color="text.secondary">
                Configuración utilizada para citas, recordatorios y portal del paciente.
              </Typography>
              <Divider sx={{ my: 3 }} />

              <Stack spacing={3}>
                <MutationMessage
                  mutation={agendaMutation}
                  success="Configuración guardada correctamente."
                  error="No fue posible guardar la configuración."
                />
                <Controller
                  name="duracion_cita_minutos"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      name={field.name}
                      inputRef={field.ref}
                      value={Number.isNaN(field.value) ? "" : field.value}
                      onBlur={field.onBlur}
                      onChange={(event) => field.onChange(event.target.valueAsNumber)}
                      label="Duración predeterminada de cita"
                      type="number"
                      fullWidth
                      error={Boolean(errors.duracion_cita_minutos)}
                      helperText={errors.duracion_cita_minutos?.message ?? "Duración en minutos"}
                      slotProps={{ htmlInput: { min: 5, max: 240, step: 1 } }}
                    />
                  )}
                />
                <Controller
                  name="horas_recordatorio"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      name={field.name}
                      inputRef={field.ref}
                      value={Number.isNaN(field.value) ? "" : field.value}
                      onBlur={field.onBlur}
                      onChange={(event) => field.onChange(event.target.valueAsNumber)}
                      label="Recordatorio antes de la cita"
                      type="number"
                      fullWidth
                      error={Boolean(errors.horas_recordatorio)}
                      helperText={errors.horas_recordatorio?.message ?? "Cantidad de horas antes de la cita"}
                      slotProps={{ htmlInput: { min: 0, max: 720, step: 1 } }}
                    />
                  )}
                />
                <Controller
                  name="moneda"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      name={field.name}
                      inputRef={field.ref}
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={field.onChange}
                      select
                      label="Moneda"
                      fullWidth
                      error={Boolean(errors.moneda)}
                      helperText={errors.moneda?.message}
                    >
                      <MenuItem value="GTQ">GTQ - Quetzal</MenuItem>
                      <MenuItem value="USD">USD - Dólar</MenuItem>
                      <MenuItem value="EUR">EUR - Euro</MenuItem>
                      <MenuItem value="MXN">MXN - Peso mexicano</MenuItem>
                    </TextField>
                  )}
                />
                <Controller
                  name="permite_portal_paciente"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={
                        <Switch
                          checked={field.value}
                          onChange={(event) => field.onChange(event.target.checked)}
                        />
                      }
                      label="Permitir portal del paciente"
                    />
                  )}
                />
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveIcon />}
                  disabled={agendaMutation.isPending || !isDirty}
                  sx={{ alignSelf: "flex-start" }}
                >
                  {agendaMutation.isPending ? "Guardando..." : "Guardar configuración"}
                </Button>
              </Stack>
            </Box>
          )}

          {activeTab === 2 && (
            <Box>
              <Typography variant="h6" gutterBottom>Apariencia</Typography>
              <Typography variant="body2" color="text.secondary">
                Personaliza la apariencia de ClinicAX para esta clínica.
              </Typography>
              <Divider sx={{ my: 3 }} />

              <Box sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" },
                gap: 4,
              }}>
                <Stack spacing={3}>
                  <MutationMessage
                    mutation={appearanceMutation}
                    success="Apariencia guardada correctamente."
                    error="No fue posible guardar la apariencia."
                  />
                  <Box>
                    <Typography variant="subtitle2" gutterBottom>Color principal</Typography>
                    <TextField
                      type="color"
                      value={branding.primary}
                      onChange={(event) => setAppearanceDraft({ ...branding, primary: event.target.value })}
                      fullWidth
                      disabled={appearanceMutation.isPending}
                      slotProps={{ htmlInput: { "aria-label": "Color principal" } }}
                    />
                    <Typography variant="caption" color="text.secondary">{branding.primary}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" gutterBottom>Color secundario</Typography>
                    <TextField
                      type="color"
                      value={branding.secondary}
                      onChange={(event) => setAppearanceDraft({ ...branding, secondary: event.target.value })}
                      fullWidth
                      disabled={appearanceMutation.isPending}
                      slotProps={{ htmlInput: { "aria-label": "Color secundario" } }}
                    />
                    <Typography variant="caption" color="text.secondary">{branding.secondary}</Typography>
                  </Box>
                  <TextField
                    select
                    label="Modo visual"
                    value={branding.mode}
                    onChange={(event) => setAppearanceDraft({ ...branding, mode: event.target.value })}
                    fullWidth
                    disabled={appearanceMutation.isPending}
                  >
                    <MenuItem value="light">Claro</MenuItem>
                    <MenuItem value="dark">Oscuro</MenuItem>
                  </TextField>
                  <Button
                    variant="contained"
                    startIcon={<PaletteIcon />}
                    disabled={appearanceMutation.isPending}
                    onClick={() => appearanceMutation.mutate(branding)}
                  >
                    {appearanceMutation.isPending ? "Guardando..." : "Guardar apariencia"}
                  </Button>
                </Stack>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>Vista previa</Typography>
                  <ThemeProvider theme={createClinicTheme({
                    ...defaultBranding,
                    mode: branding.mode,
                    colors: { primary: branding.primary, secondary: branding.secondary },
                  })}>
                    <Card sx={{ overflow: "hidden", bgcolor: "background.paper", color: "text.primary" }}>
                      <Box sx={{ bgcolor: "primary.main", color: "primary.contrastText", p: 2 }}>
                        <Typography variant="h6">{clinic.nombre}</Typography>
                        <Typography variant="body2">ClinicAX</Typography>
                      </Box>
                      <CardContent>
                        <Typography variant="body2" sx={{ mb: 3 }}>
                          Ejemplo de cómo se aplicarán los colores.
                        </Typography>
                        <Stack direction="row" spacing={2}>
                          <Button variant="contained">Principal</Button>
                          <Button variant="contained" color="secondary">Secundario</Button>
                        </Stack>
                      </CardContent>
                    </Card>
                  </ThemeProvider>
                </Box>
              </Box>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
