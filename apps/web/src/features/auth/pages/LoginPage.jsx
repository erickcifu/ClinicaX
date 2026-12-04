import { useEffect, useRef, useState } from "react";

import LoginIcon from "@mui/icons-material/Login";

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import {
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { useAuth } from "../context/useAuth.js";
import { connectionErrorMessage } from "../../../services/api-connection.js";

function getDestination(location) {
  const previousLocation = location.state?.from;

  if (!previousLocation?.pathname) {
    return "/";
  }

  return `${previousLocation.pathname}${previousLocation.search ?? ""}${previousLocation.hash ?? ""}`;
}

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    isAuthenticated,
    isLoading: isRestoringSession,
    login,
  } = useAuth();

  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pendingRequest = useRef(null);

  useEffect(() => () => pendingRequest.current?.abort(), []);

  const destination = getDestination(location);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pendingRequest.current) return;

    const controller = new AbortController();
    pendingRequest.current = controller;

    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await login({
        correo,
        contrasena,
      }, { signal: controller.signal });

      if (!controller.signal.aborted) navigate(destination, { replace: true });
    } catch (error) {
      if (!controller.signal.aborted) setErrorMessage(connectionErrorMessage(error));
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
      if (!controller.signal.aborted) setIsSubmitting(false);
    }
  }

  if (isRestoringSession) {
    return (
      <Box
        role="status"
        aria-label="Restaurando sesión"
        sx={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={destination} replace />;
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        bgcolor: "background.default",
        p: 2,
      }}
    >
      <Card
        sx={{
          width: "100%",
          maxWidth: 440,
        }}
      >
        <CardContent
          sx={{
            p: {
              xs: 3,
              sm: 4,
            },
            "&:last-child": {
              pb: {
                xs: 3,
                sm: 4,
              },
            },
          }}
        >
          <Stack spacing={3}>
            <Box>
              <Typography variant="h4" sx={{
                fontWeight: 700
              }}>
                ClinicAX
              </Typography>

              <Typography color="text.secondary">
                Inicia sesión para continuar
              </Typography>
            </Box>

            {location.state?.accountActivated && (
              <Alert severity="success">
                Cuenta activada. Inicia sesión con la contraseña que acabas de definir.
              </Alert>
            )}

            {location.state?.passwordReset && (
              <Alert severity="success">
                Contraseña actualizada. Inicia sesión con tu nueva contraseña.
              </Alert>
            )}

            {errorMessage && (
              <Alert severity="error">
                {errorMessage}
              </Alert>
            )}

            <Box
              component="form"
              onSubmit={handleSubmit}
            >
              <Stack spacing={3}>
                <TextField
                  label="Correo electrónico"
                  type="email"
                  value={correo}
                  onChange={(event) =>
                    setCorreo(event.target.value)
                  }
                  autoComplete="email"
                  autoFocus
                  required
                  fullWidth
                />

                <TextField
                  label="Contraseña"
                  type="password"
                  value={contrasena}
                  onChange={(event) =>
                    setContrasena(event.target.value)
                  }
                  autoComplete="current-password"
                  required
                  fullWidth
                />

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={isSubmitting}
                  startIcon={
                    isSubmitting ? (
                      <CircularProgress
                        size={18}
                        color="inherit"
                      />
                    ) : (
                      <LoginIcon />
                    )
                  }
                >
                  {isSubmitting
                    ? "Ingresando..."
                    : "Iniciar sesión"}
                </Button>
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
