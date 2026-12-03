// ClinicAX: catálogo de tratamientos por clínica. Revisión 1. Node.js 24, sin dependencias nuevas.
// Guarda como ClinicAX_catalogo_tratamientos.mjs en la raíz del proyecto.
// node .\ClinicAX_catalogo_tratamientos.mjs --check
// node .\ClinicAX_catalogo_tratamientos.mjs --apply
import { readFile, writeFile, mkdir, lstat, realpath, unlink, open } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
const FILES = {
  "apps/api/src/modules/treatment-catalog/treatment-catalog.controller.js": {
    "before": null,
    "after": "import { createCatalogTreatmentSchema, updateCatalogTreatmentSchema, catalogTreatmentQuerySchema, catalogTreatmentParamsSchema } from \"./treatment-catalog.schema.js\";\nimport { listCatalogTreatments, createCatalogTreatment, updateCatalogTreatment } from \"./treatment-catalog.service.js\";\n\nexport async function listCatalogTreatmentsController(req, res) {\n  const data = await listCatalogTreatments(BigInt(req.auth.clinicId), catalogTreatmentQuerySchema.parse(req.query));\n  res.json({ success: true, data });\n}\nexport async function createCatalogTreatmentController(req, res) {\n  const data = await createCatalogTreatment(BigInt(req.auth.clinicId), createCatalogTreatmentSchema.parse(req.body));\n  res.status(201).json({ success: true, data });\n}\nexport async function updateCatalogTreatmentController(req, res) {\n  const { id } = catalogTreatmentParamsSchema.parse(req.params);\n  const data = await updateCatalogTreatment(BigInt(req.auth.clinicId), id, updateCatalogTreatmentSchema.parse(req.body));\n  res.json({ success: true, data });\n}\n"
  },
  "apps/api/src/modules/treatment-catalog/treatment-catalog.format.js": {
    "before": null,
    "after": "import { createHash } from \"node:crypto\";\n\nexport function catalogError(statusCode, code, message) {\n  return Object.assign(new Error(message), { statusCode, code });\n}\nexport function catalogRevision(row) {\n  return createHash(\"sha256\").update(JSON.stringify([\n    row.id_tratamiento.toString(), row.codigo, row.nombre, row.descripcion,\n    row.precio_base.toFixed(2), row.activo, row.fecha_actualizacion.toISOString(),\n  ])).digest(\"hex\");\n}\nexport function formatCatalogTreatment(row) {\n  return {\n    id_tratamiento: row.id_tratamiento.toString(),\n    codigo: row.codigo,\n    nombre: row.nombre,\n    descripcion: row.descripcion,\n    precio_base: row.precio_base.toFixed(2),\n    activo: row.activo,\n    fecha_actualizacion: row.fecha_actualizacion.toISOString(),\n    revision: catalogRevision(row),\n  };\n}\n"
  },
  "apps/api/src/modules/treatment-catalog/treatment-catalog.repository.js": {
    "before": null,
    "after": "import { prisma } from \"../../database/prisma.js\";\nimport { catalogError, catalogRevision } from \"./treatment-catalog.format.js\";\n\nconst select = {\n  id_tratamiento: true, codigo: true, nombre: true, descripcion: true,\n  precio_base: true, activo: true, fecha_actualizacion: true,\n};\nasync function assertAvailableCode(tx, clinicId, code, exceptId) {\n  if (!code) return;\n  const duplicate = await tx.tratamientos.findFirst({\n    where: {\n      id_clinica: clinicId,\n      codigo: { equals: code, mode: \"insensitive\" },\n      ...(exceptId ? { id_tratamiento: { not: exceptId } } : {}),\n    },\n    select: { id_tratamiento: true },\n  });\n  if (duplicate) throw catalogError(409, \"TREATMENT_CODE_EXISTS\", \"Ese código ya está registrado en tu clínica. Revisa también los tratamientos inactivos.\");\n}\nexport async function findCatalogTreatments(clinicId, { q, estado, page, limit }) {\n  const where = {\n    id_clinica: clinicId,\n    ...(estado === \"TODOS\" ? {} : { activo: estado === \"ACTIVO\" }),\n    ...(q ? { OR: [\"nombre\", \"codigo\", \"descripcion\"].map((field) => ({\n      [field]: { contains: q, mode: \"insensitive\" },\n    })) } : {}),\n  };\n  const [items, total] = await prisma.$transaction([\n    prisma.tratamientos.findMany({\n      where, select, orderBy: [{ nombre: \"asc\" }, { id_tratamiento: \"asc\" }],\n      skip: (page - 1) * limit, take: limit,\n    }),\n    prisma.tratamientos.count({ where }),\n  ], { isolationLevel: \"RepeatableRead\" });\n  return { items, total };\n}\nexport async function insertCatalogTreatment(clinicId, data) {\n  return prisma.$transaction(async (tx) => {\n    await assertAvailableCode(tx, clinicId, data.codigo);\n    return tx.tratamientos.create({ data: { ...data, id_clinica: clinicId }, select });\n  });\n}\nexport async function editCatalogTreatment(clinicId, id, data, expectedRevision) {\n  return prisma.$transaction(async (tx) => {\n    // El bloqueo y la revisión evitan que dos editores sobrescriban cambios ajenos.\n    await tx.$queryRaw`SELECT id_tratamiento FROM tratamientos\n      WHERE id_clinica = ${clinicId} AND id_tratamiento = ${id} FOR UPDATE`;\n    const current = await tx.tratamientos.findFirst({\n      where: { id_clinica: clinicId, id_tratamiento: id }, select,\n    });\n    if (!current) throw catalogError(404, \"TREATMENT_NOT_FOUND\", \"El tratamiento solicitado no existe en tu clínica\");\n    if (catalogRevision(current) !== expectedRevision) {\n      throw catalogError(409, \"TREATMENT_CHANGED\", \"Otra persona modificó este tratamiento. Cierra esta ventana y vuelve a abrir Editar para cargar los datos actuales.\");\n    }\n    if (Object.hasOwn(data, \"codigo\")) await assertAvailableCode(tx, clinicId, data.codigo, id);\n    const result = await tx.tratamientos.updateMany({\n      where: { id_clinica: clinicId, id_tratamiento: id },\n      data: { ...data, fecha_actualizacion: new Date() },\n    });\n    if (result.count !== 1) throw catalogError(404, \"TREATMENT_NOT_FOUND\", \"El tratamiento solicitado no existe en tu clínica\");\n    return tx.tratamientos.findFirst({ where: { id_clinica: clinicId, id_tratamiento: id }, select });\n  });\n}\n"
  },
  "apps/api/src/modules/treatment-catalog/treatment-catalog.routes.js": {
    "before": null,
    "after": "import { Router } from \"express\";\nimport { authenticateToken } from \"../../middlewares/auth.middleware.js\";\nimport { authorizeRoles } from \"../../middlewares/authorization.middleware.js\";\nimport { catalogError } from \"./treatment-catalog.format.js\";\nimport { listCatalogTreatmentsController, createCatalogTreatmentController, updateCatalogTreatmentController } from \"./treatment-catalog.controller.js\";\n\nconst router = Router();\nrouter.use(authenticateToken, authorizeRoles(\"ADMIN\"));\nrouter.use((req, res, next) => {\n  if (req.auth.roles.some((role) => role.codigo === \"SUPERADMIN\")) {\n    return next(catalogError(403, \"CLINIC_ACCOUNT_REQUIRED\", \"Ingresa con una cuenta administradora de la clínica para gestionar sus tratamientos\"));\n  }\n  res.set(\"Cache-Control\", \"no-store\");\n  next();\n});\nrouter.get(\"/\", listCatalogTreatmentsController);\nrouter.post(\"/\", createCatalogTreatmentController);\nrouter.patch(\"/:id\", updateCatalogTreatmentController);\nexport default router;\n"
  },
  "apps/api/src/modules/treatment-catalog/treatment-catalog.schema.js": {
    "before": null,
    "after": "import { z } from \"zod\";\n\nconst money = z.string().trim()\n  .regex(/^\\d{1,10}(?:\\.\\d{1,2})?$/, \"Indica un precio positivo o cero con un máximo de dos decimales\")\n  .transform((value) => {\n    const [whole, fraction = \"\"] = value.split(\".\");\n    return `${BigInt(whole)}.${fraction.padEnd(2, \"0\")}`;\n  });\nconst optionalText = (max) => z.string().trim().max(max).transform((value) => value || null).nullable();\nconst fields = z.strictObject({\n  nombre: z.string().trim().min(2, \"El nombre debe tener al menos dos caracteres\").max(150),\n  codigo: optionalText(40).transform((value) => value?.toUpperCase() ?? null),\n  descripcion: optionalText(3000),\n  precio_base: money,\n  activo: z.boolean(),\n});\nexport const createCatalogTreatmentSchema = fields.extend({\n  codigo: fields.shape.codigo.default(null),\n  descripcion: fields.shape.descripcion.default(null),\n  precio_base: money.default(\"0.00\"),\n  activo: z.boolean().default(true),\n});\nexport const updateCatalogTreatmentSchema = fields.partial().extend({\n  revision: z.string().regex(/^[a-f0-9]{64}$/, \"Vuelve a abrir el tratamiento antes de editarlo\"),\n}).refine((value) => Object.keys(value).some((key) => key !== \"revision\"), {\n  message: \"Indica al menos un dato para actualizar\",\n});\nexport const catalogTreatmentParamsSchema = z.object({\n  id: z.string().regex(/^[1-9]\\d{0,18}$/, \"El identificador debe ser un entero positivo\")\n    .pipe(z.string()\n      .refine((value) => BigInt(value) <= 9223372036854775807n, \"El identificador está fuera de rango\")\n      .transform((value) => BigInt(value))),\n});\nexport const catalogTreatmentQuerySchema = z.strictObject({\n  q: z.string().trim().max(150).default(\"\"),\n  estado: z.enum([\"ACTIVO\", \"INACTIVO\", \"TODOS\"]).default(\"ACTIVO\"),\n  page: z.coerce.number().int().min(1).max(1000000).default(1),\n  limit: z.coerce.number().int().min(1).max(100).default(20),\n});\n"
  },
  "apps/api/src/modules/treatment-catalog/treatment-catalog.service.js": {
    "before": null,
    "after": "import { findCatalogTreatments, insertCatalogTreatment, editCatalogTreatment } from \"./treatment-catalog.repository.js\";\nimport { catalogError, formatCatalogTreatment } from \"./treatment-catalog.format.js\";\n\nasync function write(action) {\n  try { return formatCatalogTreatment(await action()); }\n  catch (error) {\n    if (error.code === \"P2002\") throw catalogError(409, \"TREATMENT_CODE_EXISTS\", \"Ese código ya está registrado en tu clínica. Revisa también los tratamientos inactivos.\");\n    throw error;\n  }\n}\nexport async function listCatalogTreatments(clinicId, query) {\n  const { items, total } = await findCatalogTreatments(clinicId, query);\n  return {\n    items: items.map(formatCatalogTreatment), total,\n    page: query.page, limit: query.limit, total_pages: Math.max(1, Math.ceil(total / query.limit)),\n  };\n}\nexport async function createCatalogTreatment(clinicId, data) {\n  return write(() => insertCatalogTreatment(clinicId, data));\n}\nexport async function updateCatalogTreatment(clinicId, id, { revision, ...data }) {\n  return write(() => editCatalogTreatment(clinicId, id, data, revision));\n}\n"
  },
  "apps/web/src/features/treatment-catalog/api/treatment-catalog.api.js": {
    "before": null,
    "after": "import { http } from \"../../../services/http.js\";\n\nconst endpoint = \"/api/v1/clinic-treatments\";\nexport async function getTreatmentCatalog(params, signal) {\n  const response = await http.get(endpoint, { params, signal });\n  return response.data.data;\n}\nexport async function createCatalogTreatment(data) {\n  const response = await http.post(endpoint, data);\n  return response.data.data;\n}\nexport async function updateCatalogTreatment(id, data) {\n  const response = await http.patch(`${endpoint}/${id}`, data);\n  return response.data.data;\n}\n"
  },
  "apps/web/src/features/treatment-catalog/components/CatalogTreatmentDialog.jsx": {
    "before": null,
    "after": "import { useState } from \"react\";\nimport { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Switch, TextField, Typography } from \"@mui/material\";\nimport { useMutation } from \"@tanstack/react-query\";\nimport { createCatalogTreatment, updateCatalogTreatment } from \"../api/treatment-catalog.api.js\";\nimport { catalogErrorMessage, catalogTreatmentPayload } from \"../utils/treatment-catalog-form.js\";\n\nexport default function CatalogTreatmentDialog({ treatment, onClose, onSaved }) {\n  const [values, setValues] = useState(() => ({\n    nombre: treatment?.nombre ?? \"\", codigo: treatment?.codigo ?? \"\",\n    descripcion: treatment?.descripcion ?? \"\", precio_base: treatment?.precio_base ?? \"0.00\",\n    activo: treatment?.activo ?? true,\n  }));\n  const [errors, setErrors] = useState({});\n  const save = useMutation({\n    mutationFn: (data) => treatment\n      ? updateCatalogTreatment(treatment.id_tratamiento, data)\n      : createCatalogTreatment(data),\n    onSuccess: onSaved,\n  });\n  const field = (name) => ({\n    value: values[name], disabled: save.isPending,\n    error: Boolean(errors[name]), helperText: errors[name],\n    onChange: (event) => {\n      setValues((current) => ({ ...current, [name]: event.target.value }));\n      setErrors((current) => ({ ...current, [name]: undefined }));\n    },\n  });\n  function submit(event) {\n    event.preventDefault();\n    if (save.isPending) return;\n    const result = catalogTreatmentPayload(values, treatment?.revision);\n    setErrors(result.errors);\n    if (result.payload) save.mutate(result.payload);\n  }\n  return (\n    <Dialog open onClose={() => { if (!save.isPending) onClose(); }} fullWidth maxWidth=\"sm\" disableEscapeKeyDown={save.isPending}>\n      <DialogTitle>{treatment ? \"Editar tratamiento\" : \"Nuevo tratamiento\"}</DialogTitle>\n      <form onSubmit={submit} noValidate>\n        <DialogContent dividers>\n          <Stack spacing={2.5}>\n            {save.isError && <Alert severity=\"error\">{catalogErrorMessage(save.error)}</Alert>}\n            <TextField {...field(\"nombre\")} label=\"Nombre del tratamiento\" required autoFocus fullWidth slotProps={{ htmlInput: { maxLength: 150 } }} />\n            <TextField {...field(\"codigo\")} label=\"Código interno\" fullWidth slotProps={{ htmlInput: { maxLength: 40 } }} helperText={errors.codigo || \"Opcional. Debe ser único dentro de tu clínica.\"} />\n            <TextField {...field(\"precio_base\")} label=\"Precio base (Q)\" required fullWidth slotProps={{ htmlInput: { inputMode: \"decimal\", maxLength: 13 } }} helperText={errors.precio_base || \"Importe en quetzales. Puedes usar punto o coma decimal.\"} />\n            <TextField {...field(\"descripcion\")} label=\"Descripción\" fullWidth multiline minRows={3} slotProps={{ htmlInput: { maxLength: 3000 } }} />\n            <Stack spacing={0.5}>\n              <FormControlLabel label=\"Disponible para nuevas consultas\" control={\n                <Switch checked={values.activo} disabled={save.isPending} onChange={(event) => setValues((current) => ({ ...current, activo: event.target.checked }))} />\n              } />\n              <Typography variant=\"body2\" color=\"text.secondary\">\n                Al desactivarlo se conserva el historial. Los cambios de precio se usan al seleccionar el tratamiento en una nueva consulta.\n              </Typography>\n            </Stack>\n          </Stack>\n        </DialogContent>\n        <DialogActions sx={{ px: 3, py: 2 }}>\n          <Button onClick={onClose} disabled={save.isPending}>Cancelar</Button>\n          <Button type=\"submit\" variant=\"contained\" disabled={save.isPending}>\n            {save.isPending ? \"Guardando…\" : treatment ? \"Guardar cambios\" : \"Crear tratamiento\"}\n          </Button>\n        </DialogActions>\n      </form>\n    </Dialog>\n  );\n}\n"
  },
  "apps/web/src/features/treatment-catalog/pages/TreatmentCatalogPage.jsx": {
    "before": null,
    "after": "import { useEffect, useState } from \"react\";\nimport { Alert, Box, Button, Chip, CircularProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from \"@mui/material\";\nimport AddIcon from \"@mui/icons-material/Add\";\nimport { useQuery, useQueryClient } from \"@tanstack/react-query\";\nimport { useAuth } from \"../../auth/context/useAuth.js\";\nimport { getTreatmentCatalog } from \"../api/treatment-catalog.api.js\";\nimport { catalogErrorMessage, formatCatalogPrice } from \"../utils/treatment-catalog-form.js\";\nimport CatalogTreatmentDialog from \"../components/CatalogTreatmentDialog.jsx\";\n\nexport default function TreatmentCatalogPage() {\n  const { user, isPlatformUser } = useAuth();\n  const allowed = !isPlatformUser && user?.roles?.some((role) => role.codigo === \"ADMIN\");\n  return allowed ? <TreatmentCatalogContent user={user} /> : (\n    <Alert severity=\"info\">El catálogo se administra desde la cuenta administradora de cada clínica.</Alert>\n  );\n}\n\nexport function TreatmentCatalogContent({ user }) {\n  const client = useQueryClient();\n  const [search, setSearch] = useState(\"\");\n  const [filters, setFilters] = useState({ q: \"\", estado: \"ACTIVO\", page: 1, limit: 20 });\n  const [editing, setEditing] = useState(undefined);\n  const [notice, setNotice] = useState(\"\");\n  const searching = search.trim() !== filters.q;\n  useEffect(() => {\n    const timer = window.setTimeout(() => {\n      const q = search.trim();\n      setFilters((current) => current.q === q ? current : { ...current, q, page: 1 });\n    }, 350);\n    return () => window.clearTimeout(timer);\n  }, [search]);\n  const catalog = useQuery({\n    queryKey: [\"treatment-catalog\", user?.id_usuario, user?.id_clinica, filters],\n    queryFn: ({ signal }) => getTreatmentCatalog(filters, signal),\n  });\n  const data = catalog.data;\n  useEffect(() => {\n    if (data && filters.page > data.total_pages) {\n      setFilters((current) => ({ ...current, page: data.total_pages }));\n    }\n  }, [data, filters.page]);\n  async function saved(treatment) {\n    const created = editing === null;\n    setEditing(undefined);\n    setNotice(!treatment.activo\n      ? \"Tratamiento guardado como inactivo. Puedes encontrarlo con el filtro Inactivos.\"\n      : created ? \"Tratamiento creado. Ya está disponible para seleccionarlo en consultas.\" : \"Tratamiento actualizado.\");\n    await Promise.all([\n      client.invalidateQueries({ queryKey: [\"treatment-catalog\"] }),\n      client.invalidateQueries({ queryKey: [\"treatments-catalog\"] }),\n    ]);\n  }\n  return (\n    <Stack spacing={3}>\n      <Stack direction={{ xs: \"column\", sm: \"row\" }} spacing={2} alignItems={{ sm: \"center\" }} justifyContent=\"space-between\">\n        <Box>\n          <Typography variant=\"h4\" component=\"h1\">Catálogo de tratamientos</Typography>\n          <Typography color=\"text.secondary\">Procedimientos y precios de tu clínica en quetzales.</Typography>\n        </Box>\n        <Button variant=\"contained\" startIcon={<AddIcon />} onClick={() => setEditing(null)}>Nuevo tratamiento</Button>\n      </Stack>\n      {notice && <Alert severity=\"success\" onClose={() => setNotice(\"\")}>{notice}</Alert>}\n      <Paper variant=\"outlined\" sx={{ p: { xs: 2, md: 3 } }}>\n        <Stack spacing={2}>\n          <Stack direction={{ xs: \"column\", sm: \"row\" }} spacing={2}>\n            <TextField label=\"Buscar por nombre, código o descripción\" value={search} fullWidth size=\"small\"\n              slotProps={{ htmlInput: { maxLength: 150 } }} onChange={(event) => setSearch(event.target.value)} />\n            <TextField select label=\"Estado\" value={filters.estado} size=\"small\" sx={{ minWidth: 160 }}\n              onChange={(event) => setFilters((current) => ({ ...current, estado: event.target.value, page: 1 }))}>\n              <MenuItem value=\"ACTIVO\">Activos</MenuItem>\n              <MenuItem value=\"INACTIVO\">Inactivos</MenuItem>\n              <MenuItem value=\"TODOS\">Todos</MenuItem>\n            </TextField>\n            <Button onClick={() => { setSearch(\"\"); setFilters({ q: \"\", estado: \"ACTIVO\", page: 1, limit: 20 }); }}>Limpiar</Button>\n            <Button disabled={catalog.isFetching || searching} onClick={() => void catalog.refetch()}>Actualizar</Button>\n          </Stack>\n          <Typography variant=\"body2\" color=\"text.secondary\">\n            El precio base se propone al registrar un procedimiento. Los importes guardados en consultas anteriores se conservan.\n          </Typography>\n          {catalog.isError && !searching ? (\n            <Alert severity=\"error\" action={<Button color=\"inherit\" onClick={() => void catalog.refetch()}>Reintentar</Button>}>\n              {catalogErrorMessage(catalog.error)}\n            </Alert>\n          ) : searching || catalog.isPending ? (\n            <Stack direction=\"row\" alignItems=\"center\" spacing={1} role=\"status\" sx={{ py: 4 }}>\n              <CircularProgress size={22} /><Typography>Buscando tratamientos…</Typography>\n            </Stack>\n          ) : (\n            <>\n              {catalog.isFetching && <Typography variant=\"body2\" role=\"status\">Actualizando tratamientos…</Typography>}\n              <TableContainer>\n                <Table aria-label=\"Catálogo de tratamientos\">\n                  <TableHead><TableRow>\n                    <TableCell>Código</TableCell><TableCell>Tratamiento</TableCell><TableCell align=\"right\">Precio base</TableCell><TableCell>Estado</TableCell><TableCell align=\"right\">Acciones</TableCell>\n                  </TableRow></TableHead>\n                  <TableBody>\n                    {(data?.items ?? []).map((item) => (\n                      <TableRow key={item.id_tratamiento}>\n                        <TableCell>{item.codigo || \"—\"}</TableCell>\n                        <TableCell sx={{ minWidth: 220, maxWidth: 600, overflowWrap: \"anywhere\" }}>\n                          <Typography fontWeight={600}>{item.nombre}</Typography>\n                          {item.descripcion && <Typography variant=\"body2\" color=\"text.secondary\" sx={{ whiteSpace: \"pre-wrap\" }}>{item.descripcion}</Typography>}\n                        </TableCell>\n                        <TableCell align=\"right\" sx={{ whiteSpace: \"nowrap\" }}>{formatCatalogPrice(item.precio_base)}</TableCell>\n                        <TableCell><Chip size=\"small\" variant=\"outlined\" color={item.activo ? \"success\" : \"default\"} label={item.activo ? \"Activo\" : \"Inactivo\"} /></TableCell>\n                        <TableCell align=\"right\"><Button onClick={() => setEditing(item)} aria-label={`Editar ${item.nombre}`}>Editar</Button></TableCell>\n                      </TableRow>\n                    ))}\n                    {!data?.items?.length && <TableRow><TableCell colSpan={5} sx={{ py: 4 }}>\n                      No se encontraron tratamientos con estos filtros.\n                    </TableCell></TableRow>}\n                  </TableBody>\n                </Table>\n              </TableContainer>\n              <Stack direction={{ xs: \"column\", sm: \"row\" }} spacing={1} alignItems={{ sm: \"center\" }} justifyContent=\"space-between\">\n                <Typography variant=\"body2\">{data?.total ?? 0} tratamiento(s) · Página {data?.page ?? 1} de {data?.total_pages ?? 1}</Typography>\n                <Stack direction=\"row\" spacing={1}>\n                  <Button disabled={filters.page <= 1 || catalog.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Anterior</Button>\n                  <Button disabled={filters.page >= (data?.total_pages ?? 1) || catalog.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Siguiente</Button>\n                </Stack>\n              </Stack>\n            </>\n          )}\n        </Stack>\n      </Paper>\n      {editing !== undefined && <CatalogTreatmentDialog key={editing?.id_tratamiento ?? \"nuevo\"} treatment={editing} onClose={() => setEditing(undefined)} onSaved={saved} />}\n    </Stack>\n  );\n}\n"
  },
  "apps/web/src/features/treatment-catalog/utils/treatment-catalog-form.js": {
    "before": null,
    "after": "const formatter = new Intl.NumberFormat(\"es-GT\", { style: \"currency\", currency: \"GTQ\" });\nexport const formatCatalogPrice = (value) => formatter.format(Number(value ?? 0));\nexport function catalogErrorMessage(error) {\n  const detail = error?.response?.data?.error;\n  if (detail?.details?.length) return detail.details.map((item) => item.message).join(\". \");\n  return detail?.message || \"No fue posible guardar los cambios. Inténtalo nuevamente.\";\n}\nexport function catalogTreatmentPayload(values, revision) {\n  const errors = {};\n  const nombre = values.nombre.trim();\n  const codigo = values.codigo.trim().toUpperCase();\n  const descripcion = values.descripcion.trim();\n  const price = values.precio_base.trim().replace(\",\", \".\");\n  if (nombre.length < 2 || nombre.length > 150) errors.nombre = \"Escribe un nombre de 2 a 150 caracteres\";\n  if (codigo.length > 40) errors.codigo = \"El código admite hasta 40 caracteres\";\n  if (descripcion.length > 3000) errors.descripcion = \"La descripción admite hasta 3000 caracteres\";\n  if (!/^\\d{1,10}(?:\\.\\d{1,2})?$/.test(price)) errors.precio_base = \"Indica un precio positivo o cero con hasta dos decimales\";\n  if (typeof values.activo !== \"boolean\") errors.activo = \"Selecciona el estado del tratamiento\";\n  if (Object.keys(errors).length) return { errors, payload: null };\n  const [whole, fraction = \"\"] = price.split(\".\");\n  return {\n    errors,\n    payload: {\n      nombre, codigo: codigo || null, descripcion: descripcion || null,\n      precio_base: `${BigInt(whole)}.${fraction.padEnd(2, \"0\")}`,\n      activo: values.activo,\n      ...(revision ? { revision } : {}),\n    },\n  };\n}\n"
  }
};
const root = process.cwd();
const args = process.argv.slice(2);
const comparable = (value) => value.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
const formatted = (content, original) => (original.startsWith("\uFEFF") ? "\uFEFF" : "") + content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\n/g, original.includes("\r\n") ? "\r\n" : "\n");
const exists = async (file) => { try { return await lstat(file); } catch (error) { if (error.code === "ENOENT") return null; throw error; } };
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const conflict = (file) => new Error(`El archivo ${file} tiene cambios distintos de esta versión. Comparte ese archivo para adaptar la actualización. No se escribió ningún archivo.`);
const plan = [];
async function safeTarget(relative) {
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) throw new Error("Ruta fuera del proyecto");
  let current = root;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    const stat = await exists(current);
    if (stat?.isSymbolicLink()) throw new Error(`La ruta ${relative} usa un enlace simbólico; no se aplicó la actualización.`);
    if (current !== target && stat && !stat.isDirectory()) throw conflict(relative);
    if (current === target && stat && !stat.isFile()) throw conflict(relative);
  }
  return target;
}
async function read(relative, required = true) {
  const target = await safeTarget(relative);
  try { return await readFile(target); } catch (error) { if (error.code !== "ENOENT") throw error; if (required) throw new Error(`Falta ${relative}. Abre PowerShell en la raíz de clinicaX. Este actualizador requiere la sección de impresión y recetas ya instalada.`); return null; }
}
async function schedule(relative, after, before) {
  const target = await safeTarget(relative);
  const next = Buffer.from(after);
  if (before?.equals(next)) return;
  plan.push({ relative, target, before, after: next });
}
function once(content, pattern, replacement, file) {
  const matches = [...content.matchAll(new RegExp(pattern.source, pattern.flags.replace("g", "") + "g"))];
  if (matches.length !== 1) throw conflict(file);
  return content.replace(pattern, replacement);
}
async function integrate(relative, transform) {
  const before = await read(relative);
  await schedule(relative, transform(before.toString("utf8")), before);
}

async function prepare() {
  const problems = [];
  const prerequisite = await read("apps/api/prisma/schema.prisma");
  if (!/model\s+tratamientos\s*\{/.test(prerequisite.toString())) throw new Error("No se encontró el catálogo de tratamientos en el esquema actual. No se escribió ningún archivo.");
  await read("apps/api/src/modules/patients/consultations/treatments/treatments.repository.js");
  for (const [relative, entry] of Object.entries(FILES)) {
    try {
      const before = await read(relative, false);
      if (before && comparable(before.toString()) === comparable(entry.after)) continue;
      if (before) throw conflict(relative);
      await schedule(relative, entry.after, null);
    } catch (error) { problems.push(error.message); }
  }
  const transforms = {
    "apps/api/src/app.js": (source, file) => {
      const imported = 'import clinicTreatmentCatalogRoutes from "./modules/treatment-catalog/treatment-catalog.routes.js";';
      const route = 'app.use("/api/v1/clinic-treatments", clinicTreatmentCatalogRoutes);';
      const hasImport = /import\s+clinicTreatmentCatalogRoutes\s+from\s+["']\.\/modules\/treatment-catalog\/treatment-catalog\.routes\.js["']\s*;/.test(source);
      const hasRoute = /app\s*\.\s*use\s*\(\s*["']\/api\/v1\/clinic-treatments["']\s*,\s*clinicTreatmentCatalogRoutes\s*\)\s*;/.test(source);
      if (hasImport && hasRoute) return source;
      if (source.includes("clinicTreatmentCatalogRoutes") || source.includes("/api/v1/clinic-treatments")) throw conflict(file);
      let next = once(source, /const\s+app\s*=\s*express\s*\(\s*\)\s*;/, imported + "\n\n$&", file);
      return once(next, /app\s*\.\s*use\s*\(\s*notFoundMiddleware\s*\)\s*;/, route + "\n\n$&", file);
    },
    "apps/web/src/app/router/AppRouter.jsx": (source, file) => {
      const imported = 'import TreatmentCatalogPage from "../../features/treatment-catalog/pages/TreatmentCatalogPage.jsx";';
      const hasImport = /import\s+TreatmentCatalogPage\s+from\s+["']\.\.\/\.\.\/features\/treatment-catalog\/pages\/TreatmentCatalogPage\.jsx["']\s*;/.test(source);
      const hasRoute = /path\s*:\s*["']treatment-catalog["']/.test(source) && /<TreatmentCatalogPage\s*\/>/.test(source);
      if (hasImport && hasRoute) return source;
      if (source.includes("TreatmentCatalogPage") || source.includes('"treatment-catalog"') || source.includes("'treatment-catalog'")) throw conflict(file);
      let next = once(source, /const\s+router\s*=\s*createBrowserRouter\s*\(\s*\[/, imported + "\n\n$&", file);
      return once(next, /children\s*:\s*\[/, '$&\n      { path: "treatment-catalog", element: <RoleRoute allowedRoles={["ADMIN"]}><TreatmentCatalogPage /></RoleRoute> },', file);
    },
    "apps/web/src/components/layout/AppShell.jsx": (source, file) => {
      const imported = 'import TreatmentCatalogMenuIcon from "@mui/icons-material/MedicalServicesOutlined";';
      const hasImport = /import\s+TreatmentCatalogMenuIcon\s+from\s+["']@mui\/icons-material\/MedicalServicesOutlined["']\s*;/.test(source);
      const hasItem = /path\s*:\s*["']\/treatment-catalog["']/.test(source) && /<TreatmentCatalogMenuIcon\s*\/>/.test(source);
      if (hasImport && hasItem) return source;
      if (source.includes("TreatmentCatalogMenuIcon") || source.includes("/treatment-catalog")) throw conflict(file);
      let next = once(source, /const\s+drawerWidth\s*=\s*250\s*;/, imported + "\n\n$&", file);
      return once(next, /const\s+menuItems\s*=\s*\[([\s\S]*?)\n([ \t]*)\];/, (match, body, indent) => {
        const trimmed = body.trimEnd();
        const comma = trimmed && !trimmed.endsWith(",") ? "," : "";
        return 'const menuItems = [' + trimmed + comma + '\n  { text: "Tratamientos", icon: <TreatmentCatalogMenuIcon />, path: "/treatment-catalog", clinicOnly: true, allowedRoles: ["ADMIN"] },\n' + indent + '];';
      }, file);
    },
  };
  for (const [relative, transform] of Object.entries(transforms)) {
    try {
      await integrate(relative, (raw) => formatted(transform(raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"), relative), raw));
    } catch (error) { problems.push(error.message); }
  }
  if (problems.length) throw new Error("Revisión detenida:\n" + problems.join("\n") + "\nNo se escribió ningún archivo.");
}
async function apply() {
  // Vuelve a comprobar todos los archivos antes de escribir y nunca sobrescribe una creación inesperada.
  for (const item of plan) {
    const current = await read(item.relative, false);
    if ((item.before === null) !== (current === null) || item.before && !item.before.equals(current)) throw new Error(`Cambió ${item.relative} durante la revisión. Ejecuta --check de nuevo.`);
  }
  const backup = path.join(root, "ClinicAX_respaldos", "catalogo-tratamientos-" + new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID().slice(0, 8));
  const backupParent = await exists(path.dirname(backup));
  if (backupParent && (!backupParent.isDirectory() || backupParent.isSymbolicLink())) throw new Error("ClinicAX_respaldos debe ser una carpeta real del proyecto");
  await mkdir(backup, { recursive: true });
  const manifest = plan.map((item) => ({ archivo: item.relative, existia: Boolean(item.before), sha256_antes: item.before ? digest(item.before) : null, sha256_despues: digest(item.after) }));
  for (const item of plan) if (item.before) { const target = path.join(backup, item.relative); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, item.before, { flag: "wx" }); }
  await writeFile(path.join(backup, "manifest.json"), JSON.stringify(manifest, null, 2), { flag: "wx" });
  const written = [];
  try {
    for (const item of plan) {
      await mkdir(path.dirname(item.target), { recursive: true });
      // Registrar antes de una sustitución permite restaurar también una escritura incompleta.
      if (item.before) { written.push(item); await writeFile(item.target, item.after); }
      else { const handle = await open(item.target, "wx"); written.push(item); try { await handle.writeFile(item.after); } finally { await handle.close(); } }
    }
  } catch (error) {
    const failed = [];
    for (const item of written.reverse()) try { if (item.before) await writeFile(item.target, item.before); else await unlink(item.target); } catch { failed.push(item.relative); }
    throw new Error(`No se completó la actualización: ${error.message}. ${failed.length ? "Revisa la restauración de: " + failed.join(", ") : "Se restauraron los archivos modificados."} Respaldo: ${backup}`);
  }
  console.log("Actualización aplicada. Respaldo: " + backup);
  console.log("Reinicia la API y la web. Ingresa como administrador de clínica y abre Tratamientos. No se requieren cambios de base de datos.");
}
try {
  if (args.length !== 1 || !["--check", "--apply"].includes(args[0])) throw new Error("Uso: node .\\ClinicAX_catalogo_tratamientos.mjs --check (revisar) o --apply (aplicar)");
  if (path.relative(root, await realpath(root)) !== "") throw new Error("Abre una ruta real del proyecto, sin enlaces simbólicos");
  console.log("ClinicAX catálogo de tratamientos · revisión 1");
  await prepare();
  if (!plan.length) console.log("La actualización ya está aplicada.");
  else {
    for (const item of plan) console.log(`${item.before ? "Modificar" : "Crear"} ${item.relative}`);
    if (args[0] === "--apply") await apply();
    else console.log("Revisión correcta. Ejecuta --apply para escribir los archivos. No se modificó ningún archivo.");
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }