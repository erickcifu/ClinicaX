import { useState } from "react";
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { activateDentistAccount, completePasswordReset, getCurrentUser } from "../api/auth.api.js";
import { getAccessToken } from "../storage/auth.storage.js";

export default function ActivateAccountPage({ resetPassword = false }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("token");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    if ([...password].length < 15) {
      setError("Usa al menos 15 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas deben coincidir.");
      return;
    }

    setError("");
    setSaving(true);

    try {
      const data = { token, contrasena: password };
      if (resetPassword) {
        await completePasswordReset(data);
        if (getAccessToken()) await getCurrentUser().catch(() => {});
        navigate("/login", { replace: true, state: { passwordReset: true } });
      } else {
        await activateDentistAccount(data);
        navigate("/login", { replace: true, state: { accountActivated: true } });
      }
    } catch (error) {
      setError(error.response?.data?.error?.message ?? (
        resetPassword ? "No fue posible restablecer la contraseña." : "No fue posible activar la cuenta."
      ));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100dvh", display: "grid", placeItems: "center", p: 2 }}>
      <Card sx={{ width: "100%", maxWidth: 440 }}>
        <CardContent sx={{ p: 3 }}>
          <Stack spacing={2}>
            <Typography variant="h5" component="h1">
              {resetPassword ? "Restablece tu contraseña de ClinicAX" : "Activa tu cuenta de ClinicAX"}
            </Typography>
            {token ? (
              <Stack component="form" spacing={2} onSubmit={handleSubmit}>
                <Typography color="text.secondary">Define la contraseña que usarás para iniciar sesión.</Typography>
                {error && <Alert severity="error">{error}</Alert>}
                <TextField
                  label="Nueva contraseña"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  helperText="Al menos 15 caracteres"
                  slotProps={{ htmlInput: { maxLength: 128 } }}
                  required
                  disabled={saving}
                />
                <TextField
                  label="Confirmar contraseña"
                  type="password"
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  slotProps={{ htmlInput: { maxLength: 128 } }}
                  required
                  disabled={saving}
                />
                <Button type="submit" variant="contained" loading={saving}>
                  {resetPassword ? "Guardar nueva contraseña" : "Activar cuenta"}
                </Button>
              </Stack>
            ) : (
              <Alert severity="info">
                {resetPassword
                  ? "Abre el enlace de restablecimiento que te envió tu administrador."
                  : "Abre el enlace de invitación que te envió tu clínica."}
              </Alert>
            )}
            <Button component={Link} to="/login" replace>Volver al inicio de sesión</Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
