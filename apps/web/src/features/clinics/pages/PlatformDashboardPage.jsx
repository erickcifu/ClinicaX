import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { getPlatformDashboard } from "../api/licenses.api.js";
import ClinicLicensesDialog from "../components/ClinicLicensesDialog.jsx";
import LicenseStatus from "../components/LicenseStatus.jsx";
import { formatLicenseDate, formatLicenseMoney } from "../utils/licenses-format.js";

export default function PlatformDashboardPage({ user }) {
  const [selectedClinic, setSelectedClinic] = useState(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["clinics", "dashboard"],
    queryFn: getPlatformDashboard,
    refetchOnWindowFocus: true,
  });

  const summary = data?.resumen;

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">Bienvenido, {user.nombres}</Typography>
          <Typography color="text.secondary">Panel de plataforma · ClinicAX</Typography>
        </Box>
        <Button component={Link} to="/clinics" variant="outlined" sx={{ alignSelf: { sm: "center" } }}>
          Administrar clínicas
        </Button>
      </Stack>

      {isPending && <CircularProgress aria-label="Cargando panel de plataforma" />}
      {isError && (
        <Alert severity="error" action={<Button color="inherit" onClick={() => refetch()}>Reintentar</Button>}>
          No fue posible cargar las licencias y los cobros.
        </Alert>
      )}

      {summary && (
        <>
          <Box sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "repeat(2, minmax(0, 1fr))",
              lg: "repeat(5, minmax(0, 1fr))",
            },
            gap: 2,
          }}>
            {[
              ["Clínicas vigentes", summary.vigentes],
              [`Vencen en ${data.dias_aviso} días`, summary.por_vencer],
              ["Cuotas vigentes", formatLicenseMoney(summary.cuotas_vigentes_gtq)],
              ["Cobrado este mes", formatLicenseMoney(summary.cobrado_mes_gtq)],
              ["Por cobrar", formatLicenseMoney(summary.pendiente_gtq)],
            ].map(([label, value]) => (
              <Card key={label} variant="outlined">
                <CardContent>
                  <Typography variant="body2" color="text.secondary">{label}</Typography>
                  <Typography variant="h5" sx={{ mt: 1, overflowWrap: "anywhere" }}>{value}</Typography>
                </CardContent>
              </Card>
            ))}
          </Box>

          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" component="h2" gutterBottom>Licencias y cobros</Typography>
              {data.clinicas.length === 0 ? (
                <Alert severity="info">Aún no hay clínicas registradas.</Alert>
              ) : (
                <TableContainer>
                  <Table aria-label="Licencias y cobros por clínica" sx={{ minWidth: 700 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Clínica</TableCell>
                        <TableCell>Plan y cuota</TableCell>
                        <TableCell>Vigencia</TableCell>
                        <TableCell>Pago</TableCell>
                        <TableCell align="right">Por cobrar</TableCell>
                        <TableCell align="right">Gestionar</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.clinicas.map((clinic) => {
                        const license = clinic.licencia;
                        const status = clinic.estado === "ACTIVA"
                          ? license?.vigencia ?? "SIN_LICENCIA"
                          : clinic.estado;

                        return (
                          <TableRow key={clinic.id_clinica} hover>
                            <TableCell component="th" scope="row">{clinic.nombre}</TableCell>
                            <TableCell>
                              {license ? (
                                <>
                                  <Typography variant="body2">{license.plan}</Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {formatLicenseMoney(license.cuota_gtq)}
                                  </Typography>
                                </>
                              ) : "—"}
                            </TableCell>
                            <TableCell>
                              <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                                <LicenseStatus status={status} />
                                {license && (
                                  <Typography variant="caption" color="text.secondary">
                                    Hasta {formatLicenseDate(license.fecha_fin)}
                                  </Typography>
                                )}
                              </Stack>
                            </TableCell>
                            <TableCell>{license ? <LicenseStatus status={license.estado_pago} /> : "—"}</TableCell>
                            <TableCell align="right">{formatLicenseMoney(clinic.pendiente_gtq)}</TableCell>
                            <TableCell align="right">
                              <Button size="small" onClick={() => setSelectedClinic(clinic)}>Licencias</Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {selectedClinic && (
        <ClinicLicensesDialog
          key={selectedClinic.id_clinica}
          clinic={selectedClinic}
          onClose={() => setSelectedClinic(null)}
        />
      )}
    </Stack>
  );
}
