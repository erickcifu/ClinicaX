import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { getTreatmentCatalog } from "../api/treatment-catalog.api.js";
import { catalogErrorMessage, formatCatalogPrice } from "../utils/treatment-catalog-form.js";
import CatalogTreatmentDialog from "../components/CatalogTreatmentDialog.jsx";

export default function TreatmentCatalogPage() {
  const { user, isPlatformUser } = useAuth();
  const allowed = !isPlatformUser && user?.roles?.some((role) => role.codigo === "ADMIN");
  return allowed ? <TreatmentCatalogContent user={user} /> : (
    <Alert severity="info">El catálogo se administra desde la cuenta administradora de cada clínica.</Alert>
  );
}

export function TreatmentCatalogContent({ user }) {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ q: "", estado: "ACTIVO", page: 1, limit: 20 });
  const [editing, setEditing] = useState(undefined);
  const [notice, setNotice] = useState("");
  const searching = search.trim() !== filters.q;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const q = search.trim();
      setFilters((current) => current.q === q ? current : { ...current, q, page: 1 });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);
  const catalog = useQuery({
    queryKey: ["treatment-catalog", user?.id_usuario, user?.id_clinica, filters],
    queryFn: ({ signal }) => getTreatmentCatalog(filters, signal),
  });
  const data = catalog.data;
  useEffect(() => {
    if (data && filters.page > data.total_pages) {
      setFilters((current) => ({ ...current, page: data.total_pages }));
    }
  }, [data, filters.page]);
  async function saved(treatment) {
    const created = editing === null;
    setEditing(undefined);
    setNotice(!treatment.activo
      ? "Tratamiento guardado como inactivo. Puedes encontrarlo con el filtro Inactivos."
      : created ? "Tratamiento creado. Ya está disponible para seleccionarlo en consultas." : "Tratamiento actualizado.");
    await Promise.all([
      client.invalidateQueries({ queryKey: ["treatment-catalog"] }),
      client.invalidateQueries({ queryKey: ["treatments-catalog"] }),
    ]);
  }
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}   sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">Catálogo de tratamientos</Typography>
          <Typography color="text.secondary">Procedimientos y precios de tu clínica en quetzales.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing(null)}>Nuevo tratamiento</Button>
      </Stack>
      {notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField label="Buscar por nombre, código o descripción" value={search} fullWidth size="small"
              slotProps={{ htmlInput: { maxLength: 150 } }} onChange={(event) => setSearch(event.target.value)} />
            <TextField select label="Estado" value={filters.estado} size="small" sx={{ minWidth: 160 }}
              onChange={(event) => setFilters((current) => ({ ...current, estado: event.target.value, page: 1 }))}>
              <MenuItem value="ACTIVO">Activos</MenuItem>
              <MenuItem value="INACTIVO">Inactivos</MenuItem>
              <MenuItem value="TODOS">Todos</MenuItem>
            </TextField>
            <Button onClick={() => { setSearch(""); setFilters({ q: "", estado: "ACTIVO", page: 1, limit: 20 }); }}>Limpiar</Button>
            <Button disabled={catalog.isFetching || searching} onClick={() => void catalog.refetch()}>Actualizar</Button>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            El precio base se propone al registrar un procedimiento. Los importes guardados en consultas anteriores se conservan.
          </Typography>
          {catalog.isError && !searching ? (
            <Alert severity="error" action={<Button color="inherit" onClick={() => void catalog.refetch()}>Reintentar</Button>}>
              {catalogErrorMessage(catalog.error)}
            </Alert>
          ) : searching || catalog.isPending ? (
            <Stack direction="row"  spacing={1} role="status" sx={{ alignItems: "center",  py: 4 }}>
              <CircularProgress size={22} /><Typography>Buscando tratamientos…</Typography>
            </Stack>
          ) : (
            <>
              {catalog.isFetching && <Typography variant="body2" role="status">Actualizando tratamientos…</Typography>}
              <TableContainer>
                <Table aria-label="Catálogo de tratamientos">
                  <TableHead><TableRow>
                    <TableCell>Código</TableCell><TableCell>Tratamiento</TableCell><TableCell align="right">Precio base</TableCell><TableCell>Estado</TableCell><TableCell align="right">Acciones</TableCell>
                  </TableRow></TableHead>
                  <TableBody>
                    {(data?.items ?? []).map((item) => (
                      <TableRow key={item.id_tratamiento}>
                        <TableCell>{item.codigo || "—"}</TableCell>
                        <TableCell sx={{ minWidth: 220, maxWidth: 600, overflowWrap: "anywhere" }}>
                          <Typography  sx={{ fontWeight: 600 }}>{item.nombre}</Typography>
                          {item.descripcion && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>{item.descripcion}</Typography>}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>{formatCatalogPrice(item.precio_base)}</TableCell>
                        <TableCell><Chip size="small" variant="outlined" color={item.activo ? "success" : "default"} label={item.activo ? "Activo" : "Inactivo"} /></TableCell>
                        <TableCell align="right"><Button onClick={() => setEditing(item)} aria-label={`Editar ${item.nombre}`}>Editar</Button></TableCell>
                      </TableRow>
                    ))}
                    {!data?.items?.length && <TableRow><TableCell colSpan={5} sx={{ py: 4 }}>
                      No se encontraron tratamientos con estos filtros.
                    </TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}   sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
                <Typography variant="body2">{data?.total ?? 0} tratamiento(s) · Página {data?.page ?? 1} de {data?.total_pages ?? 1}</Typography>
                <Stack direction="row" spacing={1}>
                  <Button disabled={filters.page <= 1 || catalog.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Anterior</Button>
                  <Button disabled={filters.page >= (data?.total_pages ?? 1) || catalog.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Siguiente</Button>
                </Stack>
              </Stack>
            </>
          )}
        </Stack>
      </Paper>
      {editing !== undefined && <CatalogTreatmentDialog key={editing?.id_tratamiento ?? "nuevo"} treatment={editing} onClose={() => setEditing(undefined)} onSaved={saved} />}
    </Stack>
  );
}
