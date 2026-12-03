import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Skeleton,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Temporal } from "temporal-polyfill";

import { getAppointments } from "../features/appointments/api/appointments.api.js";
import { useAuth } from "../features/auth/context/useAuth.js";
import { getPatients } from "../features/patients/api/patients.api.js";

import PlatformDashboardPage from "../features/clinics/pages/PlatformDashboardPage.jsx";

const CLINIC_TIME_ZONE = "America/Guatemala";
const STAFF_ROLES = ["ADMIN", "RECEPCION", "ODONTOLOGO", "ASISTENTE"];
const WAITING_STATES = ["PROGRAMADA", "CONFIRMADA", "EN_ESPERA"];

const dateFormatter = new Intl.DateTimeFormat("es-GT", {
  dateStyle: "full",
  timeZone: CLINIC_TIME_ZONE,
});

function getTodayRange() {
  const today = Temporal.Now.zonedDateTimeISO(CLINIC_TIME_ZONE).startOfDay();
  const tomorrow = today.add({ days: 1 }).startOfDay();

  return {
    from: today.toInstant().toString(),
    to: tomorrow.toInstant().toString(),
  };
}

function countAppointments(appointments, { from, to }) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const counts = { total: 0, waiting: 0, completed: 0 };

  for (const appointment of appointments) {
    const appointmentStart = Date.parse(appointment.fecha_hora_inicio);

    // Agenda incluye citas que se cruzan con el rango. Aquí contamos las que empiezan hoy.
    if (!(appointmentStart >= start && appointmentStart < end)) {
      continue;
    }

    counts.total += 1;

    if (WAITING_STATES.includes(appointment.estado)) {
      counts.waiting += 1;
    }

    if (appointment.estado === "FINALIZADA") {
      counts.completed += 1;
    }
  }

  return counts;
}

export default function DashboardPage() {
  const { user, isPlatformUser } = useAuth();

  return isPlatformUser
    ? <PlatformDashboardPage user={user} />
    : <ClinicDashboard user={user} />;
}

function ClinicDashboard({ user }) {
  const canView = Boolean(user?.roles?.some((role) => STAFF_ROLES.includes(role.codigo)));
  const [range, setRange] = useState(getTodayRange);

  useEffect(() => {
    const delay = Math.max(0, Date.parse(range.to) - Date.now());
    const timer = window.setTimeout(() => setRange(getTodayRange()), delay);

    return () => window.clearTimeout(timer);
  }, [range]);

  const appointments = useQuery({
    queryKey: ["appointments", "dashboard", range.from, range.to],
    queryFn: () => getAppointments(range),
    select: (data) => countAppointments(data, range),
    enabled: canView,
  });

  const patients = useQuery({
    queryKey: ["patients"],
    queryFn: getPatients,
    select: (data) => data.length,
    enabled: canView,
  });

  const counts = appointments.isError ? undefined : appointments.data;
  const patientCount = patients.isError ? undefined : patients.data;
  const metrics = [
    { label: "Citas de hoy", value: counts?.total, loading: appointments.isLoading },
    { label: "Por atender hoy", value: counts?.waiting, loading: appointments.isLoading },
    { label: "Citas finalizadas", value: counts?.completed, loading: appointments.isLoading },
    { label: "Pacientes registrados", value: patientCount, loading: patients.isLoading },
  ];

  return (
    <Box>
      <Typography variant="h4" component="h1">
        {user?.nombres ? `Bienvenido, ${user.nombres}` : "Dashboard"}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {dateFormatter.format(new Date(range.from))}
      </Typography>

      {canView ? (
        <>
          {(appointments.isError || patients.isError) && (
            <Alert
              severity="error"
              sx={{ mb: 2 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => {
                    if (appointments.isError) void appointments.refetch();
                    if (patients.isError) void patients.refetch();
                  }}
                >
                  Reintentar
                </Button>
              }
            >
              No fue posible cargar todos los indicadores.
            </Alert>
          )}

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "repeat(2, minmax(0, 1fr))",
                lg: "repeat(4, minmax(0, 1fr))",
              },
              gap: 2,
            }}
          >
            {metrics.map(({ label, value, loading }) => (
              <Card key={label} variant="outlined">
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>
                    {label}
                  </Typography>
                  <Typography variant="h4" component="p" color="primary.main">
                    {loading ? <Skeleton width={48} /> : value ?? "—"}
                  </Typography>
                </CardContent>
              </Card>
            ))}
          </Box>
        </>
      ) : (
        <Alert severity="info">
          Los indicadores clínicos están disponibles para el personal autorizado.
        </Alert>
      )}
    </Box>
  );
}