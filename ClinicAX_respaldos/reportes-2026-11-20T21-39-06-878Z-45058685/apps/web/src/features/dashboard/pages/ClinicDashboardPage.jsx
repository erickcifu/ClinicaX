import { useState } from "react";
import { Alert, Box, Button, Card, CardContent, Chip, Divider, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getClinicCashSummary, getClinicOverview } from "../api/dashboard.api.js";
import { dashboardAmount, dashboardDate, DASHBOARD_METHODS, DASHBOARD_STATES } from "../utils/dashboard-format.js";
import PaymentReceiptDialog from "../../patients/components/PaymentReceiptDialog.jsx";

const STAFF = ["ADMIN", "RECEPCION", "ODONTOLOGO", "ASISTENTE"];
const queryOptions = { staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 60000 };
const columns = { display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }, gap: 2 };

function Metric({ label, value, loading, detail }) {
  return <Card variant="outlined"><CardContent>
    <Typography color="text.secondary" gutterBottom>{label}</Typography>
    <Typography variant="h4" component="p" color="primary.main" sx={{ overflowWrap: "anywhere" }}>{loading ? <Skeleton width={100} /> : value ?? "—"}</Typography>
    {detail && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{detail}</Typography>}
  </CardContent></Card>;
}

export default function ClinicDashboardPage({ user }) {
  const codes = user?.roles?.map((role) => role.codigo) ?? [];
  if (!codes.some((code) => STAFF.includes(code))) return <Alert severity="info">El panel de la clínica está disponible para el personal autorizado.</Alert>;
  const scope = ["clinic-dashboard", user.id_clinica ?? user.clinica?.id_clinica, user.id_usuario, [...codes].sort().join(",")];
  return <DashboardContent key={scope.join(":")} user={user} codes={codes} scope={scope} />;
}
function DashboardContent({ user, codes, scope }) {
  const cache = useQueryClient();
  const overview = useQuery({ ...queryOptions, queryKey: [...scope, "overview"], queryFn: ({ signal }) => getClinicOverview(signal) });
  const data = overview.isError ? null : overview.data;
  const summary = data?.resumen;
  const personal = data?.alcance === "PERSONAL";
  return <Stack spacing={3}>
    <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" } }}>
      <Box>
        <Typography variant="h4" component="h1">{user.nombres ? `Bienvenido, ${user.nombres}` : "Dashboard"}</Typography>
        <Typography color="text.secondary">{data?.nombre_clinica ?? "Panel de la clínica"}{data ? ` · ${dashboardDate(data.actualizado_en, data.zona_horaria, true)}` : ""}</Typography>
      </Box>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }} useFlexGap>
        <Button component={Link} to="/patients" variant="outlined">Pacientes</Button>
        <Button component={Link} to="/appointments" variant="contained">Ver agenda</Button>
        <Button disabled={overview.isFetching} onClick={() => cache.invalidateQueries({ queryKey: scope })}>Actualizar</Button>
      </Stack>
    </Stack>
    {overview.isError && <Alert severity="error" action={<Button color="inherit" onClick={() => overview.refetch()}>Reintentar</Button>}>No fue posible cargar las citas y los pacientes.</Alert>}
    {overview.isFetching && !overview.isLoading && <Typography variant="body2" role="status" color="text.secondary">Actualizando citas...</Typography>}
    {personal && <Typography color="text.secondary">Resumen de tus citas y de los pacientes con citas o consultas contigo.</Typography>}
    <Box sx={columns}>
      <Metric label={personal ? "Mis citas de hoy" : "Citas de hoy"} value={summary?.citas_hoy} loading={overview.isLoading} />
      <Metric label="Por atender hoy" value={summary?.por_atender} loading={overview.isLoading} />
      <Metric label="Citas finalizadas" value={summary?.finalizadas} loading={overview.isLoading} />
      <Metric label={personal ? "Pacientes con citas o consultas" : "Pacientes registrados"} value={summary?.pacientes} loading={overview.isLoading} />
    </Box>
    {summary && <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }} useFlexGap>
      <Chip label={`En consulta: ${summary.en_consulta}`} color={summary.en_consulta ? "primary" : "default"} variant="outlined" />
      <Chip label={`Canceladas hoy: ${summary.canceladas}`} variant="outlined" />
      <Chip label={`No asistieron hoy: ${summary.no_asistio}`} variant="outlined" />
    </Stack>}
    <Card variant="outlined"><CardContent>
      <Typography variant="h6" component="h2">{personal ? "Mis próximas citas" : "Próximas citas"}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Hasta ocho citas vigentes de los próximos siete días, incluidas las que están en curso.</Typography>
      {overview.isLoading && <Skeleton height={120} />}
      {data && data.proximas_citas.length === 0 && <Typography color="text.secondary">No hay citas próximas en este período.</Typography>}
      {data?.proximas_citas.some((item) => item.requiere_reasignacion) && <Alert severity="warning" sx={{ mb: 2 }}>Hay citas con un odontólogo sin acceso habilitado. Revisa su asignación en la agenda.</Alert>}
      {data && data.proximas_citas.length > 0 && <TableContainer><Table aria-label="Próximas citas" sx={{ minWidth: 650 }}>
        <TableHead><TableRow><TableCell>Fecha y hora</TableCell><TableCell>Paciente</TableCell><TableCell>Odontólogo</TableCell><TableCell>Estado</TableCell><TableCell align="right">Expediente</TableCell></TableRow></TableHead>
        <TableBody>{data.proximas_citas.map((item) => <TableRow key={item.id_cita} hover>
          <TableCell>{dashboardDate(item.inicio, data.zona_horaria)}</TableCell>
          <TableCell><Typography variant="body2">{item.paciente}</Typography><Typography variant="caption" color="text.secondary">{item.codigo_expediente}</Typography>{!item.paciente_activo && <Chip size="small" label="Paciente inactivo" sx={{ ml: 1 }} />}</TableCell>
          <TableCell>{item.odontologo}{item.requiere_reasignacion && <Chip size="small" color="warning" label="Revisar odontólogo" sx={{ ml: 1 }} />}</TableCell>
          <TableCell><Chip size="small" variant="outlined" label={DASHBOARD_STATES[item.estado] ?? item.estado} /></TableCell>
          <TableCell align="right"><Button component={Link} to={`/patients/${item.id_paciente}`}>Ver paciente</Button></TableCell>
        </TableRow>)}</TableBody>
      </Table></TableContainer>}
      {data && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>Actualizado: {dashboardDate(data.actualizado_en, data.zona_horaria)} · {data.zona_horaria}</Typography>}
    </CardContent></Card>
    {codes.some((code) => ["ADMIN", "RECEPCION"].includes(code)) && <CashSummary key={scope.join(":")} scope={scope} />}
  </Stack>;
}
function CashSummary({ scope }) {
  const [receipt, setReceipt] = useState(null);
  const query = useQuery({ ...queryOptions, queryKey: [...scope, "cash"], queryFn: ({ signal }) => getClinicCashSummary(signal) });
  const data = query.isError ? null : query.data;
  const summary = data?.resumen;
  const paymentsCount = data?.por_metodo.reduce((sum, row) => sum + row.pagos, 0) ?? 0;
  return <Stack spacing={2}>
    <Divider />
    <Box><Typography variant="h5" component="h2">Cobros de la clínica</Typography><Typography variant="body2" color="text.secondary">Importes en quetzales. Los tratamientos por plan y los pagos en otras monedas no forman parte de este resumen.</Typography></Box>
    {query.isError && <Alert severity="error" action={<Button color="inherit" onClick={() => query.refetch()}>Reintentar</Button>}>No fue posible cargar los cobros y saldos pendientes.</Alert>}
    {query.isFetching && !query.isLoading && <Typography variant="body2" role="status" color="text.secondary">Actualizando cobros...</Typography>}
    {data && data.moneda_configurada !== "GTQ" && <Alert severity="info">La moneda configurada es {data.moneda_configurada}. Aquí se muestran únicamente los registros en quetzales.</Alert>}
    <Box sx={{ ...columns, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" } }}>
      <Metric label="Cobrado hoy" value={dashboardAmount(summary?.cobrado_hoy)} loading={query.isLoading} detail="Abonos aplicados durante el día de la clínica" />
      <Metric label="Cobrado este mes" value={dashboardAmount(summary?.cobrado_mes)} loading={query.isLoading} detail="Abonos aplicados en el mes calendario" />
      <Metric label="Saldo pendiente de pacientes" value={dashboardAmount(summary?.pendiente)} loading={query.isLoading} detail={summary ? `${summary.pacientes_con_saldo} paciente(s) con saldo pendiente` : undefined} />
    </Box>
    {data && <>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }} useFlexGap>
        {data.por_metodo.map((item) => <Chip key={item.metodo} variant="outlined" label={`${DASHBOARD_METHODS[item.metodo] ?? item.metodo}: ${dashboardAmount(item.monto)} · ${item.pagos} abono(s)`} />)}
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", xl: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
        <Card variant="outlined"><CardContent>
          <Typography variant="h6" component="h3" gutterBottom>Pacientes con saldo pendiente</Typography>
          {data.pacientes_con_saldo.length === 0 ? <Typography color="text.secondary">No hay saldos pendientes.</Typography> : <Stack spacing={2} divider={<Divider />}>
            {data.pacientes_con_saldo.map((item) => <Stack key={item.id_paciente} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}>
              <Box><Typography sx={{ fontWeight: 700 }}>{item.nombres} {item.apellidos}</Typography><Typography variant="body2" color="text.secondary">{item.codigo_expediente}{!item.activo ? " · Inactivo" : ""}</Typography></Box>
              <Box sx={{ textAlign: { sm: "right" } }}><Typography color="primary.main" sx={{ fontWeight: 700 }}>{dashboardAmount(item.pendiente)}</Typography><Button component={Link} to={`/patients/${item.id_paciente}`}>Ver paciente</Button></Box>
            </Stack>)}
          </Stack>}
          {summary && summary.pacientes_con_saldo > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>Mostrando {data.pacientes_con_saldo.length} de {summary.pacientes_con_saldo}, de mayor a menor saldo.</Typography>}
        </CardContent></Card>
        <Card variant="outlined"><CardContent>
          <Typography variant="h6" component="h3" gutterBottom>Últimos pagos de hoy</Typography>
          {data.ultimos_pagos.length === 0 ? <Typography color="text.secondary">Todavía no hay abonos aplicados hoy.</Typography> : <Stack spacing={2} divider={<Divider />}>
            {data.ultimos_pagos.map((item) => <Stack key={item.id_pago} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}>
              <Box><Typography sx={{ fontWeight: 700 }}>{item.paciente}</Typography><Typography variant="body2" color="text.secondary">{DASHBOARD_METHODS[item.metodo] ?? item.metodo} · {dashboardDate(item.fecha, data.zona_horaria)}</Typography></Box>
              <Box sx={{ textAlign: { sm: "right" } }}><Typography color="primary.main" sx={{ fontWeight: 700 }}>{dashboardAmount(item.monto)}</Typography><Button onClick={() => setReceipt(item)}>Comprobante</Button></Box>
            </Stack>)}
          </Stack>}
          {paymentsCount > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>Mostrando {data.ultimos_pagos.length} de {paymentsCount} abonos de hoy.</Typography>}
        </CardContent></Card>
      </Box>
      <Typography variant="caption" color="text.secondary">Cobros actualizados: {dashboardDate(data.actualizado_en, data.zona_horaria)} · {data.zona_horaria}</Typography>
    </>}
    {receipt && <PaymentReceiptDialog open patientId={receipt.id_paciente} paymentId={receipt.id_pago} onClose={() => setReceipt(null)} />}
  </Stack>;
}
