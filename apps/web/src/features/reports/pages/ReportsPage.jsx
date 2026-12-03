import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Card, CardContent, Chip, MenuItem, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/context/useAuth.js";
import { getClinicReports, getPatientVisitReport } from "../api/reports.api.js";
import { RevenueBarChart, RankingBars } from "../components/ReportsCharts.jsx";
import { bucketLabel, REPORT_GROUPS, reportCents, reportCentsLabel, reportCount, reportDate, reportInstant, reportMoney, reportPreset } from "../utils/reports-format.js";

const options = { staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true };
const errorMessage = (error) => error?.response?.data?.error?.details?.[0]?.message ?? error?.response?.data?.error?.message ?? "No fue posible cargar el reporte.";
function ReportCard({ title, children, subtitle }) {
  return <Card variant="outlined"><CardContent><Typography variant="h6" component="h2" gutterBottom>{title}</Typography>{subtitle && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{subtitle}</Typography>}{children}</CardContent></Card>;
}
export default function ReportsPage() {
  const { user } = useAuth();
  if (!user?.roles?.some((role) => role.codigo === "ADMIN")) return <Alert severity="info">Los reportes de la clínica están disponibles para su administrador.</Alert>;
  const scope = ["clinic-reports", user.id_clinica ?? user.clinica?.id_clinica, user.id_usuario];
  return <ReportsContent key={scope.join(":")} scope={scope} />;
}
function ReportsContent({ scope }) {
  const cache = useQueryClient(), seeded = useRef(false);
  const [applied, setApplied] = useState({});
  const [draft, setDraft] = useState({ from: "", to: "", groupBy: "day" });
  const [formError, setFormError] = useState("");
  const query = useQuery({ ...options, queryKey: [...scope, "summary", applied], queryFn: ({ signal }) => getClinicReports(applied, signal) });
  const data = query.isError ? null : query.data;
  useEffect(() => {
    if (!seeded.current && query.data) { seeded.current = true; setDraft({ from: query.data.periodo.desde, to: query.data.periodo.hasta, groupBy: query.data.periodo.agrupacion }); }
  }, [query.data]);
  function submit(event) {
    event.preventDefault();
    if (!draft.from || !draft.to || draft.from > draft.to) { setFormError("Revisa las fechas inicial y final."); return; }
    setFormError(""); setApplied({ ...draft });
  }
  function preset(key) {
    if (!query.data?.periodo.hoy) return;
    const next = reportPreset(key, query.data.periodo.hoy); setDraft(next); setApplied(next); setFormError("");
  }
  return <Stack spacing={3}>
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
      <Box><Typography variant="h4" component="h1">Reportes y estadísticas</Typography><Typography color="text.secondary">Ingresos cobrados y actividad de la clínica.</Typography></Box>
      <Button disabled={query.isFetching} onClick={() => cache.invalidateQueries({ queryKey: scope })}>Actualizar reportes</Button>
    </Stack>
    <ReportCard title="Período del reporte" subtitle="Consulta hasta cinco años. Para agrupación diaria, el máximo es de 366 días.">
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mb: 2 }}>
        {[["today", "Hoy"], ["week", "Últimos 7 días"], ["month", "Este mes"], ["year", "Este año"], ["years", "Últimos 5 años"]].map(([key, label]) => <Button key={key} size="small" disabled={!query.data || query.isFetching} onClick={() => preset(key)}>{label}</Button>)}
      </Stack>
      <Box component="form" onSubmit={submit}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { md: "flex-start" } }}>
          <TextField type="date" label="Desde" required value={draft.from} onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: query.data?.periodo.hoy } }} />
          <TextField type="date" label="Hasta" required value={draft.to} onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: draft.from, max: query.data?.periodo.hoy } }} />
          <TextField select label="Agrupar ingresos por" value={draft.groupBy} onChange={(event) => setDraft((current) => ({ ...current, groupBy: event.target.value }))} sx={{ minWidth: 200 }}>{Object.entries(REPORT_GROUPS).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}</TextField>
          <Button type="submit" variant="contained" disabled={query.isFetching || !draft.from || !draft.to}>Ver reporte</Button>
        </Stack>
      </Box>
      {formError && <Alert severity="error" sx={{ mt: 2 }}>{formError}</Alert>}
    </ReportCard>
    {query.isLoading && <Skeleton height={180} />}
    {query.isFetching && !query.isLoading && <Typography variant="body2" role="status">Actualizando reporte...</Typography>}
    {query.isError && <Alert severity="error" action={<Button color="inherit" onClick={() => query.refetch()}>Reintentar</Button>}>{errorMessage(query.error)}</Alert>}
    {data && <>
      <Box><Typography sx={{ fontWeight: 700 }}>{data.nombre_clinica} · {reportDate(data.periodo.desde)} al {reportDate(data.periodo.hasta)}</Typography><Typography variant="caption" color="text.secondary">Hora de {data.periodo.zona_horaria} · Actualizado: {reportInstant(data.actualizado_en, data.periodo.zona_horaria)}</Typography></Box>
      {data.moneda_configurada !== "GTQ" && <Alert severity="info">La moneda configurada es {data.moneda_configurada}; los importes de este reporte corresponden únicamente a quetzales.</Alert>}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }, gap: 2 }}>
        {[["Ingresos cobrados", reportMoney(data.resumen.cobrado), `${reportCount(data.resumen.abonos)} abonos aplicados`], ["Consultas finalizadas", reportCount(data.resumen.consultas)], ["Pacientes únicos", reportCount(data.resumen.pacientes)], ["Tratamientos registrados", reportCount(data.resumen.tratamientos)]].map(([label, value, detail]) => <Card key={label} variant="outlined"><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h4" component="p" sx={{ color: "primary.main", mt: 1, overflowWrap: "anywhere" }}>{value}</Typography>{detail && <Typography variant="body2" color="text.secondary">{detail}</Typography>}</CardContent></Card>)}
      </Box>
      <ReportCard title={`Ingresos por ${REPORT_GROUPS[data.periodo.agrupacion].toLowerCase()}`} subtitle="Abonos aplicados en GTQ, sin pagos ligados a planes. Los filtros pueden dejar incompleta la primera o la última semana, mes o año.">
        <RevenueBarChart formatValue={reportCentsLabel} entries={data.ingresos.map((item) => ({ key: item.periodo, label: bucketLabel(item.periodo, data.periodo.agrupacion), fullLabel: data.periodo.agrupacion === "week" ? `Semana del ${reportDate(item.periodo)}` : data.periodo.agrupacion === "year" ? item.periodo.slice(0, 4) : data.periodo.agrupacion === "month" ? bucketLabel(item.periodo, "month") : reportDate(item.periodo), units: reportCents(item.monto).toString() }))} />
      </ReportCard>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", xl: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
        <ReportCard title="Odontólogos con más pacientes" subtitle="Pacientes distintos en consultas finalizadas. Un paciente puede haber sido atendido por varios odontólogos.">
          <RankingBars unit="pacientes" entries={data.odontologos.map((row) => ({ key: row.id_odontologo, label: `${row.nombres} ${row.apellidos}`, value: row.pacientes }))} />
          {data.odontologos.length > 0 && <TableContainer><Table size="small" aria-label="Actividad por odontólogo"><TableHead><TableRow><TableCell>Odontólogo</TableCell><TableCell align="right">Pacientes</TableCell><TableCell align="right">Consultas</TableCell></TableRow></TableHead><TableBody>{data.odontologos.map((row) => <TableRow key={row.id_odontologo}><TableCell>{row.nombres} {row.apellidos}{row.estado !== "ACTIVO" && <Chip size="small" label="Inactivo" sx={{ ml: 1 }} />}</TableCell><TableCell align="right">{reportCount(row.pacientes)}</TableCell><TableCell align="right">{reportCount(row.consultas)}</TableCell></TableRow>)}</TableBody></Table></TableContainer>}
          <Typography variant="caption" color="text.secondary">Se muestran hasta diez de {reportCount(data.total_odontologos)} odontólogos con actividad en el período.</Typography>
        </ReportCard>
        <ReportCard title="Tratamientos más utilizados" subtitle="Registros realizados en consultas finalizadas, incluidos los vinculados a planes. Un tratamiento puede registrarse varias veces en una consulta.">
          <RankingBars unit="registros" entries={data.tratamientos.map((row) => ({ key: row.id_tratamiento, label: row.nombre, value: row.registros }))} />
          {data.tratamientos.length > 0 && <TableContainer><Table size="small" aria-label="Uso de tratamientos"><TableHead><TableRow><TableCell>Tratamiento</TableCell><TableCell align="right">Registros</TableCell><TableCell align="right">Pacientes</TableCell></TableRow></TableHead><TableBody>{data.tratamientos.map((row) => <TableRow key={row.id_tratamiento}><TableCell>{row.nombre}{!row.activo && <Chip size="small" label="Inactivo" sx={{ ml: 1 }} />}</TableCell><TableCell align="right">{reportCount(row.registros)}</TableCell><TableCell align="right">{reportCount(row.pacientes)}</TableCell></TableRow>)}</TableBody></Table></TableContainer>}
          <Typography variant="caption" color="text.secondary">Se muestran hasta diez de {reportCount(data.total_tratamientos)} tratamientos utilizados en el período.</Typography>
        </ReportCard>
      </Box>
      <PatientVisits key={`${scope.join(":")}:${data.periodo.desde}:${data.periodo.hasta}`} scope={scope} period={data.periodo} />
    </>}
  </Stack>;
}
function PatientVisits({ scope, period }) {
  const [draftSearch, setDraftSearch] = useState("");
  const [filters, setFilters] = useState({ search: "", page: 1 });
  const params = { from: period.desde, to: period.hasta, ...filters, pageSize: 20 };
  const query = useQuery({ ...options, queryKey: [...scope, "patient-visits", params], queryFn: ({ signal }) => getPatientVisitReport(params, signal) });
  const data = query.isError ? null : query.data;
  return <ReportCard title="Visitas por paciente" subtitle="Una consulta finalizada cuenta como una visita. El histórico reúne todas sus consultas finalizadas hasta hoy.">
    <Box component="form" onSubmit={(event) => { event.preventDefault(); setFilters({ search: draftSearch.trim(), page: 1 }); }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}><TextField fullWidth size="small" label="Buscar por nombre o expediente" value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} /><Button type="submit" variant="outlined" disabled={query.isFetching}>Buscar</Button><Button disabled={query.isFetching} onClick={() => { setDraftSearch(""); setFilters({ search: "", page: 1 }); }}>Limpiar</Button></Stack>
    </Box>
    {query.isLoading && <Skeleton height={140} />}
    {query.isError && <Alert severity="error" action={<Button color="inherit" onClick={() => query.refetch()}>Reintentar</Button>}>{errorMessage(query.error)}</Alert>}
    {query.isFetching && !query.isLoading && <Typography variant="body2" role="status">Actualizando visitas...</Typography>}
    {data && data.pacientes.length === 0 && <Typography color="text.secondary">No hay pacientes que coincidan con la búsqueda.</Typography>}
    {data && data.pacientes.length > 0 && <TableContainer><Table aria-label="Visitas por paciente" sx={{ minWidth: 680 }}><TableHead><TableRow><TableCell>Paciente</TableCell><TableCell>Expediente</TableCell><TableCell align="right">En el período</TableCell><TableCell align="right">Histórico</TableCell><TableCell>Última consulta</TableCell><TableCell /></TableRow></TableHead><TableBody>
      {data.pacientes.map((row) => <TableRow key={row.id_paciente} hover><TableCell>{row.nombres} {row.apellidos}{!row.activo && <Chip size="small" label="Inactivo" sx={{ ml: 1 }} />}</TableCell><TableCell>{row.codigo_expediente}</TableCell><TableCell align="right">{reportCount(row.consultas_periodo)}</TableCell><TableCell align="right">{reportCount(row.consultas_historico)}</TableCell><TableCell>{reportInstant(row.ultima_visita, period.zona_horaria)}</TableCell><TableCell><Button component={Link} to={`/patients/${row.id_paciente}`}>Ver paciente</Button></TableCell></TableRow>)}
    </TableBody></Table></TableContainer>}
    {data && <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2, justifyContent: "space-between", alignItems: { sm: "center" } }}><Typography variant="body2" color="text.secondary">{reportCount(data.total)} pacientes · Página {data.pagina}</Typography><Stack direction="row" spacing={1}><Button disabled={query.isFetching || data.pagina <= 1} onClick={() => setFilters((current) => ({ ...current, page: data.pagina - 1 }))}>Anterior</Button><Button disabled={query.isFetching || BigInt(data.pagina * data.por_pagina) >= BigInt(data.total)} onClick={() => setFilters((current) => ({ ...current, page: data.pagina + 1 }))}>Siguiente</Button></Stack></Stack>}
  </ReportCard>;
}
