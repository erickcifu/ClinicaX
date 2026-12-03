import { useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import PersonAddOutlinedIcon from "@mui/icons-material/PersonAddOutlined";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const profileFields = [
  { name: "nombres", label: "Nombres", required: true, maxLength: 100 },
  { name: "apellidos", label: "Apellidos", required: true, maxLength: 100 },
  { name: "correo", label: "Correo electrónico", type: "email", required: true, maxLength: 150 },
  { name: "telefono", label: "Teléfono", type: "tel", maxLength: 20 },
];

const invitationMessages = {
  ENVIADA: ["success", "Invitación enviada al correo registrado."],
  ERROR: ["warning", "La invitación quedó pendiente. Usa Reenviar invitación para intentar la entrega otra vez."],
};

const resetMessages = {
  ENVIADA: ["success", "Se envió al correo registrado el enlace para restablecer la contraseña."],
  ERROR: ["warning", "El correo no se pudo enviar. Usa Restablecer contraseña para generar y enviar otro enlace."],
};

const operationErrors = {
  invite: "No fue posible generar la invitación.",
  resend: "No fue posible reenviar la invitación.",
  edit: "No fue posible guardar el perfil.",
  reset: "No fue posible generar el enlace de restablecimiento.",
};

function getNotice(action, result) {
  if (action === "edit") return { severity: "success", message: "Perfil actualizado." };

  const messages = action === "reset" ? resetMessages : invitationMessages;
  const [severity, message] = messages[result.entrega] ?? messages.ERROR;
  return { severity, message };
}

export default function StaffInvitationsPanel({
  labels,
  queryKey,
  staffQuery,
  staff,
  invite,
  resend,
  edit,
  sendPasswordReset,
  canInvite = true,
  manageAccess = false,
}) {
  const queryClient = useQueryClient();
  const formTitle = useId();
  const [profileForm, setProfileForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const member = profileForm?.member;
  const editableEmail = !member || Boolean(member.invitacion_expira_en);
  const canToggle = manageAccess && ["ACTIVO", "INACTIVO"].includes(member?.estado);

  const operation = useMutation({
    mutationFn: ({ action, profile, userId }) => {
      switch (action) {
        case "invite": return invite(profile);
        case "edit": return edit(userId, profile);
        case "resend": return resend(userId);
        case "reset": return sendPasswordReset(userId);
      }
    },
    onSuccess: async (result, { action }) => {
      setProfileForm(null);
      setNotice(getNotice(action, result));
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  function openProfile(member = null) {
    operation.reset();
    setNotice(null);
    setProfileForm({ member });
  }

  function closeProfile() {
    operation.reset();
    setProfileForm(null);
  }

  function submitProfile(event) {
    event.preventDefault();
    const profile = Object.fromEntries(new FormData(event.currentTarget));
    profile.telefono = profile.telefono?.trim() || null;
    if (!editableEmail) delete profile.correo;
    const enabled = profile.acceso_habilitado === "on";
    delete profile.acceso_habilitado;
    if (canToggle && enabled !== (member.estado === "ACTIVO")) profile.acceso_habilitado = enabled;
    operation.mutate({
      action: member ? "edit" : "invite",
      userId: member?.id_usuario,
      profile,
    });
  }

  function requestLink(action, userId) {
    setNotice(null);
    operation.mutate({ action, userId });
  }

  const operationError = operation.error?.response?.data?.error?.details?.[0]?.message ??
    operation.error?.response?.data?.error?.message ??
    operationErrors[operation.variables?.action];

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">{labels.title}</Typography>
          {labels.description && <Typography color="text.secondary">{labels.description}</Typography>}
        </Box>
        <Button
          variant="contained"
          startIcon={<PersonAddOutlinedIcon />}
          disabled={!canInvite || operation.isPending}
          onClick={() => openProfile()}
          sx={{ alignSelf: { sm: "center" } }}
        >
          {labels.create}
        </Button>
      </Stack>

      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}
      {operation.isError && !profileForm && <Alert severity="error">{operationError}</Alert>}
      {staffQuery.isLoading && <CircularProgress aria-label={labels.loading} />}
      {staffQuery.isError && (
        <Alert severity="error" action={<Button color="inherit" onClick={() => staffQuery.refetch()}>Reintentar</Button>}>
          {labels.loadError}
        </Alert>
      )}
      {staff?.length === 0 && <Alert severity="info">{labels.empty}</Alert>}
      {staff?.map((user) => {
        const pending = user.estado === "ACTIVO" && Boolean(user.invitacion_expira_en);
        const expired = pending && Date.parse(user.invitacion_expira_en) <= Date.now();

        return (
          <Card key={user.id_usuario} variant="outlined">
            <CardContent>
              <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, justifyContent: "space-between", alignItems: { sm: "center" } }}>
                <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  <Typography fontWeight={600}>{user.nombres} {user.apellidos}</Typography>
                  <Typography color="text.secondary">{user.correo || "Sin correo"}{user.telefono ? ` · ${user.telefono}` : ""}</Typography>
                </Box>
                <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                  <Chip
                    variant="outlined"
                    size="small"
                    color={pending ? "warning" : user.estado === "ACTIVO" ? "success" : "default"}
                    label={pending ? expired ? "Invitación vencida" : "Pendiente de activar" : user.estado}
                  />
                  <Button size="small" disabled={operation.isPending} onClick={() => openProfile(user)}>
                    Editar
                  </Button>
                  {user.estado === "ACTIVO" && user.correo && (
                    <Button
                      size="small"
                      disabled={!canInvite || operation.isPending}
                      onClick={() => requestLink(pending ? "resend" : "reset", user.id_usuario)}
                    >
                      {pending ? "Reenviar invitación" : "Restablecer contraseña"}
                    </Button>
                  )}
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        );
      })}

      <Dialog
        open={Boolean(profileForm)}
        fullWidth
        maxWidth="xs"
        aria-labelledby={formTitle}
        onClose={operation.isPending ? undefined : closeProfile}
      >
        <Box key={member?.id_usuario ?? "new"} component="form" onSubmit={submitProfile}>
          <DialogTitle id={formTitle}>{member ? "Editar perfil" : labels.create}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              {!member && (
                <Typography variant="body2" color="text.secondary">
                  La persona invitada define su contraseña al activar su cuenta.
                </Typography>
              )}
              {operation.isError && <Alert severity="error">{operationError}</Alert>}
              {profileFields.map(({ name, label, maxLength, ...props }) => (
                <TextField
                  key={name}
                  name={name}
                  label={label}
                  defaultValue={member?.[name] ?? ""}
                  fullWidth
                  autoFocus={name === "nombres"}
                  disabled={operation.isPending}
                  {...props}
                  required={props.required && (name !== "correo" || editableEmail)}
                  helperText={name === "correo" && !editableEmail ? "Correo registrado para la recuperación" : undefined}
                  slotProps={{ htmlInput: { maxLength, readOnly: name === "correo" && !editableEmail } }}
                />
              ))}
              {canToggle && (
                <Box>
                  <FormControlLabel
                    label="Acceso habilitado"
                    control={<Switch name="acceso_habilitado" defaultChecked={member.estado === "ACTIVO"} disabled={operation.isPending} />}
                  />
                  <Typography variant="body2" color="text.secondary">
                    Al deshabilitar el acceso se cierran las sesiones y se conserva el historial.
                  </Typography>
                </Box>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={closeProfile} disabled={operation.isPending}>Cancelar</Button>
            <Button type="submit" variant="contained" loading={operation.isPending}>
              {member ? "Guardar cambios" : "Crear e invitar"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Stack>
  );
}
