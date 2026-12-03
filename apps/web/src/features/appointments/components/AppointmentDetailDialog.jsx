import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import {
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  getAppointmentDentists,
  updateAppointment,
} from "../api/appointments.api.js";

import {
  STATUS_CONFIG,
} from "./ClinicCalendar.jsx";

import {
  useAuth,
} from "../../auth/context/useAuth.js";


/*
 * ============================================================
 * TRANSICIONES GENERALES
 * ============================================================
 *
 * Estas son las transiciones válidas del flujo de Agenda.
 *
 * IMPORTANTE:
 * No significa que todos los roles puedan ejecutar todas.
 *
 * Más abajo se define qué puede hacer cada rol.
 */

const STATE_TRANSITIONS = {
  PROGRAMADA: [
    "CONFIRMADA",
    "EN_ESPERA",
    "CANCELADA",
    "NO_ASISTIO",
  ],

  CONFIRMADA: [
    "EN_ESPERA",
    "EN_CONSULTA",
    "CANCELADA",
    "NO_ASISTIO",
  ],

  EN_ESPERA: [
    "EN_CONSULTA",
    "CANCELADA",
    "NO_ASISTIO",
  ],

  EN_CONSULTA: [
    "FINALIZADA",
  ],

  FINALIZADA: [],

  CANCELADA: [],

  NO_ASISTIO: [],
};


/*
 * ============================================================
 * PERMISOS DE ESTADO SEGÚN ROL
 * ============================================================
 *
 * El backend actual aplica estas reglas:
 *
 * - ADMIN / SUPERADMIN / RECEPCION: pueden administrar el
 *   estado de cualquier cita de su clínica.
 * - ODONTOLOGO / ASISTENTE: solo pueden cambiar el estado
 *   de sus propias citas y únicamente envían el campo estado.
 * - PACIENTE: no puede cambiar estados.
 *
 * Las transiciones válidas siguen siendo las definidas en
 * STATE_TRANSITIONS. El frontend solo filtra las que el usuario
 * realmente puede solicitar; el backend sigue siendo la autoridad.
 */
const STATE_MANAGEMENT_ROLES = [
  "ADMIN",
  "SUPERADMIN",
  "RECEPCION",
];


/*
 * ============================================================
 * FECHA
 * ============================================================
 */

function formatDateTime(value) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat(
    "es-GT",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "America/Guatemala",
    }
  ).format(
    new Date(value)
  );
}

function toLocalDateTimeInput(value) {
  if (!value) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guatemala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function toGuatemalaTimestamp(value) {
  return value ? Date.parse(`${value}:00-06:00`) : NaN;
}


/*
 * ============================================================
 * GOOGLE CALENDAR
 * ============================================================
 */

function toGoogleDate(value) {
  return new Date(value)
    .toISOString()
    .replace(
      /[-:]/g,
      ""
    )
    .replace(
      /.\d{3}Z$/,
      "Z"
    );
}


function createGoogleCalendarUrl(
  appointment
) {
  const patient =
    appointment.paciente;

  const patientName =
    patient
      ? `${patient.nombres} ${patient.apellidos}`
      : "Paciente";

  const title =
    `Cita odontológica - ${patientName}`;

  const details = [
    appointment.motivo ||
      "Cita odontológica",

    appointment.odontologo
      ? `Odontólogo: ${appointment.odontologo.nombres} ${appointment.odontologo.apellidos}`
      : null,

    appointment.notas
      ? `Notas: ${appointment.notas}`
      : null,

    "Agendada desde ClinicAX",
  ]
    .filter(Boolean)
    .join("\n");

  const params =
    new URLSearchParams({
      action: "TEMPLATE",

      text: title,

      dates:
        `${toGoogleDate(
          appointment.fecha_hora_inicio
        )}/${toGoogleDate(
          appointment.fecha_hora_fin
        )}`,

      details,
    });

  return (
    `https://calendar.google.com/calendar/render?${params.toString()}`
  );
}


/*
 * ============================================================
 * ROLES
 * ============================================================
 */

function getUserRoles(user) {
  if (!user) {
    return [];
  }

  if (Array.isArray(user.roles)) {
    return user.roles
      .map((role) => {
        if (typeof role === "string") {
          return role.trim().toUpperCase();
        }

        return String(
          role?.codigo ||
          role?.code ||
          role?.rol ||
          role?.name ||
          role?.nombre ||
          ""
        )
          .trim()
          .toUpperCase();
      })
      .filter(Boolean);
  }

  if (user.role) {
    return [
      String(user.role)
        .trim()
        .toUpperCase(),
    ];
  }

  return [];
}


export default function AppointmentDetailDialog({
  open,
  appointment,
  onClose,
  onAppointmentUpdated,
}) {
  const queryClient =
    useQueryClient();

  const {
    user,
  } =
    useAuth();

  const [
    selectedState,
    setSelectedState,
  ] =
    useState("");

  const [
    errorMessage,
    setErrorMessage,
  ] =
    useState("");

  const [selectedDentistId, setSelectedDentistId] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const dentistLabelId = useId();

  useEffect(() => {
    if (
      open &&
      appointment
    ) {
      setSelectedState(
        appointment.estado
      );

      setErrorMessage("");
      setSelectedDentistId(String(appointment.id_odontologo));
      setStart(toLocalDateTimeInput(appointment.fecha_hora_inicio));
      setEnd(toLocalDateTimeInput(appointment.fecha_hora_fin));
    }
  }, [
    open,
    appointment,
  ]);

  useEffect(() => {
    setSuccessMessage("");
  }, [open, appointment?.id_cita]);


  /*
   * ==========================================================
   * ROL DEL USUARIO
   * ==========================================================
   */

  const userRoles =
    useMemo(
      () =>
        getUserRoles(
          user
        ),
      [user]
    );

  const canReassign =
    userRoles.some((role) => ["ADMIN", "RECEPCION"].includes(role)) &&
    ["PROGRAMADA", "CONFIRMADA", "EN_ESPERA"].includes(appointment?.estado) &&
    !appointment?.consulta;

  const dentistsQuery = useQuery({
    queryKey: ["appointment-dentists", user?.id_clinica],
    queryFn: getAppointmentDentists,
    enabled: open && canReassign,
    refetchOnMount: "always",
  });

  const availableDentists = dentistsQuery.data ?? [];
  const selectedDentist = availableDentists.find(
    (dentist) => String(dentist.id_usuario) === selectedDentistId
  );


  /*
   * ==========================================================
   * ESTADOS DISPONIBLES SEGÚN ROL
   * ==========================================================
   */

  const availableStates =
    useMemo(
      () => {
        if (!appointment) {
          return [];
        }

        const currentState =
          appointment.estado;

        const hasStateManagementRole =
          userRoles.some((role) =>
            STATE_MANAGEMENT_ROLES.includes(role)
          );

        const isOwnAppointment =
          String(appointment.id_odontologo || "") ===
          String(user?.id_usuario || user?.id || "");

        /*
         * Los roles administrativos pueden administrar
         * cualquier cita de la clínica.
         */
        if (hasStateManagementRole) {
          return [
            currentState,
            ...(STATE_TRANSITIONS[currentState] || []),
          ];
        }

        /*
         * Los roles clínicos no administrativos solo pueden
         * operar sus propias citas.
         */
        const canOperateOwnAppointment =
          userRoles.includes("ODONTOLOGO") ||
          userRoles.includes("ASISTENTE");

        if (
          canOperateOwnAppointment &&
          isOwnAppointment
        ) {
          return [
            currentState,
            ...(STATE_TRANSITIONS[currentState] || []),
          ];
        }

        return [currentState];
      },
      [
        appointment,
        user,
        userRoles,
      ]
    );


  const currentStatus =
    STATUS_CONFIG[
      appointment?.estado
    ];


  /*
   * ==========================================================
   * MUTACIÓN
   * ==========================================================
   */

  const mutation =
    useMutation({
      mutationFn:
        async (changes) => {
          return updateAppointment(
            appointment.id_cita,
            changes
          );
        },

      onSuccess:
        async (
          updatedAppointment,
          changes
        ) => {
          await queryClient.invalidateQueries({
            queryKey: [
              "appointments",
            ],
          });

          setErrorMessage("");
          setSelectedState(updatedAppointment.estado);
          setSelectedDentistId(String(updatedAppointment.id_odontologo));
          setStart(toLocalDateTimeInput(updatedAppointment.fecha_hora_inicio));
          setEnd(toLocalDateTimeInput(updatedAppointment.fecha_hora_fin));
          setSuccessMessage(
            changes.id_odontologo ? "Odontólogo y horario guardados correctamente." : ""
          );

          onAppointmentUpdated?.(
            updatedAppointment
          );
        },

      onError:
        (error) => {
          setErrorMessage(
            error
              ?.response
              ?.data
              ?.error
              ?.message ||
              "No fue posible actualizar la cita"
          );
          setSuccessMessage("");

          setSelectedState(
            appointment.estado
          );
        },
    });

  const startTimestamp = toGuatemalaTimestamp(start);
  const endTimestamp = toGuatemalaTimestamp(end);
  const rangeIsValid =
    Number.isFinite(startTimestamp) &&
    Number.isFinite(endTimestamp) &&
    endTimestamp > startTimestamp;
  const scheduleChanged =
    start !== toLocalDateTimeInput(appointment?.fecha_hora_inicio) ||
    end !== toLocalDateTimeInput(appointment?.fecha_hora_fin);
  const dentistChanged = selectedDentistId !== String(appointment?.id_odontologo);
  const canSaveSchedule =
    canReassign &&
    selectedDentist &&
    rangeIsValid &&
    (scheduleChanged || dentistChanged) &&
    !mutation.isPending &&
    !dentistsQuery.isFetching &&
    !dentistsQuery.isError;

  function handleSaveSchedule(event) {
    event.preventDefault();
    if (!canSaveSchedule) return;

    const changes = { id_odontologo: selectedDentistId };
    if (scheduleChanged) {
      changes.fecha_hora_inicio = new Date(startTimestamp).toISOString();
      changes.fecha_hora_fin = new Date(endTimestamp).toISOString();
    }
    mutation.mutate(changes);
  }


  if (!appointment) {
    return null;
  }


  const canChangeState =
    availableStates.length >
    1;

  const stateChanged =
    selectedState !==
    appointment.estado;




  return (
    <Dialog
      open={open}
      onClose={
        mutation.isPending
          ? undefined
          : onClose
      }
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>

        <Stack
          direction={{
            xs: "column",
            sm: "row",
          }}
          justifyContent="space-between"
          alignItems={{
            xs: "flex-start",
            sm: "center",
          }}
          spacing={1}
        >

          <Typography
            variant="h6"
            fontWeight={800}
          >
            Detalle de cita
          </Typography>

          {currentStatus && (
            <Chip
              label={
                currentStatus.label
              }
              sx={{
                backgroundColor:
                  currentStatus.background,

                color:
                  currentStatus.text,

                fontWeight:
                  700,
              }}
            />
          )}

        </Stack>

      </DialogTitle>


      <DialogContent
        dividers
      >

        <Stack spacing={2.5}>

          {errorMessage && (
            <Alert severity="error">
              {errorMessage}
            </Alert>
          )}

          {successMessage && (
            <Alert severity="success">{successMessage}</Alert>
          )}


          <Box>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Paciente
            </Typography>

            <Typography
              variant="h6"
              fontWeight={700}
            >
              {
                appointment
                  .paciente
                  ?.nombres
              }{" "}
              {
                appointment
                  .paciente
                  ?.apellidos
              }
            </Typography>
          </Box>


          <Divider />


          <Box>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Inicio
            </Typography>

            <Typography>
              {formatDateTime(
                appointment
                  .fecha_hora_inicio
              )}
            </Typography>
          </Box>


          <Box>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Finalización
            </Typography>

            <Typography>
              {formatDateTime(
                appointment
                  .fecha_hora_fin
              )}
            </Typography>
          </Box>


          <Box>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Odontólogo
            </Typography>

            <Typography>
              {
                appointment
                  .odontologo
                  ?.nombres
              }{" "}
              {
                appointment
                  .odontologo
                  ?.apellidos
              }
            </Typography>
          </Box>


          {canReassign && (
            <Stack component="form" spacing={1.5} onSubmit={handleSaveSchedule}>
              {dentistsQuery.isError && (
                <Alert
                  severity="error"
                  action={
                    <Button color="inherit" onClick={() => dentistsQuery.refetch()}>
                      Reintentar
                    </Button>
                  }
                >
                  No fue posible cargar los odontólogos disponibles.
                </Alert>
              )}
              {dentistsQuery.isFetching && (
                <Typography variant="body2" color="text.secondary" role="status">
                  Cargando odontólogos...
                </Typography>
              )}
              {dentistsQuery.isSuccess && !dentistsQuery.isFetching && availableDentists.length === 0 && (
                <Alert severity="info">
                  No hay odontólogos activos para programar esta cita.
                </Alert>
              )}
              <FormControl size="small" fullWidth>
                <InputLabel id={dentistLabelId}>Odontólogo para la cita</InputLabel>
                <Select
                  labelId={dentistLabelId}
                  label="Odontólogo para la cita"
                  value={selectedDentist ? selectedDentistId : ""}
                  onChange={(event) => {
                    setSelectedDentistId(String(event.target.value));
                    setErrorMessage("");
                    setSuccessMessage("");
                  }}
                  disabled={
                    mutation.isPending ||
                    dentistsQuery.isFetching ||
                    dentistsQuery.isError ||
                    availableDentists.length === 0
                  }
                >
                  {availableDentists.map((dentist) => (
                    <MenuItem key={dentist.id_usuario} value={String(dentist.id_usuario)}>
                      {dentist.nombres} {dentist.apellidos}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="Fecha y hora de inicio"
                  type="datetime-local"
                  size="small"
                  value={start}
                  onChange={(event) => {
                    setStart(event.target.value);
                    setErrorMessage("");
                    setSuccessMessage("");
                  }}
                  required
                  fullWidth
                  disabled={mutation.isPending}
                  slotProps={{ inputLabel: { shrink: true } }}
                  helperText="Hora de Guatemala"
                />
                <TextField
                  label="Fecha y hora de finalización"
                  type="datetime-local"
                  size="small"
                  value={end}
                  onChange={(event) => {
                    setEnd(event.target.value);
                    setErrorMessage("");
                    setSuccessMessage("");
                  }}
                  required
                  fullWidth
                  disabled={mutation.isPending}
                  slotProps={{ inputLabel: { shrink: true } }}
                  error={Boolean(start && end && !rangeIsValid)}
                  helperText={
                    start && end && !rangeIsValid
                      ? "La finalización debe ser posterior al inicio."
                      : "Hora de Guatemala"
                  }
                />
              </Stack>
              <Button
                type="submit"
                variant="contained"
                disabled={!canSaveSchedule}
                sx={{ alignSelf: { xs: "stretch", sm: "flex-end" } }}
              >
                {mutation.isPending ? "Guardando..." : "Guardar odontólogo y horario"}
              </Button>
            </Stack>
          )}

          {appointment.motivo && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
              >
                Motivo
              </Typography>

              <Typography>
                {
                  appointment.motivo
                }
              </Typography>
            </Box>
          )}


          {appointment.notas && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
              >
                Notas
              </Typography>

              <Typography>
                {
                  appointment.notas
                }
              </Typography>
            </Box>
          )}


          <Divider />


          {/* =================================================
              CAMBIO DE ESTADO
              ================================================= */}

          <Box>

            <Typography
              fontWeight={700}
              sx={{
                mb: 1.5,
              }}
            >
              Estado de la cita
            </Typography>


            {!canChangeState && (
              <Alert severity="info">
                Esta cita no tiene acciones disponibles
                para tu rol en este momento.
              </Alert>
            )}


            {canChangeState && (
              <Stack
                direction={{
                  xs: "column",
                  sm: "row",
                }}
                spacing={1.5}
                alignItems={{
                  xs: "stretch",
                  sm: "center",
                }}
              >

                <FormControl
                  size="small"
                  fullWidth
                >

                  <InputLabel>
                    Estado
                  </InputLabel>

                  <Select
                    value={
                      selectedState
                    }
                    label="Estado"
                    onChange={(
                      event
                    ) =>
                      setSelectedState(
                        event.target.value
                      )
                    }
                    disabled={
                      mutation.isPending
                    }
                  >

                    {availableStates.map(
                      (state) => (
                        <MenuItem
                          key={state}
                          value={state}
                        >
                          {
                            STATUS_CONFIG[
                              state
                            ]?.label ||
                            state
                          }
                        </MenuItem>
                      )
                    )}

                  </Select>

                </FormControl>


                <Button
                  variant="contained"
                  disabled={
                    !stateChanged ||
                    mutation.isPending
                  }
                  onClick={() =>
                    mutation.mutate({ estado: selectedState })
                  }
                  sx={{
                    whiteSpace:
                      "nowrap",

                    textTransform:
                      "none",
                  }}
                >
                  {
                    mutation.isPending
                      ? "Guardando..."
                      : "Cambiar estado"
                  }
                </Button>

              </Stack>
            )}

          </Box>


          <Divider />


          {/* =================================================
              RECORDATORIOS AUTOMÁTICOS
              ================================================= */}

          <Box>

            <Typography
              fontWeight={700}
              sx={{
                mb: 1,
              }}
            >
              Recordatorios automáticos
            </Typography>

            <Alert
              severity="info"
              sx={{
                alignItems: "flex-start",
              }}
            >
              Los recordatorios de la cita serán enviados
              automáticamente por el sistema según la
              configuración de la clínica.
            </Alert>

          </Box>


          <Divider />


          <Button
            variant="outlined"
            startIcon={
              <CalendarMonthIcon />
            }
            onClick={() => {
              window.open(
                createGoogleCalendarUrl(
                  appointment
                ),
                "_blank",
                "noopener,noreferrer"
              );
            }}
            sx={{
              alignSelf:
                "flex-start",

              textTransform:
                "none",
            }}
          >
            Agregar a Google Calendar
          </Button>

        </Stack>

      </DialogContent>


      <DialogActions>

        <Button
          onClick={onClose}
          disabled={
            mutation.isPending
          }
        >
          Cerrar
        </Button>

      </DialogActions>

    </Dialog>
  );
}