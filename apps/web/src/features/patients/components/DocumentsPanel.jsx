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
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  createDocument,
  deleteDocument,
  getDocumentFile,
  getDocuments,
  uploadDocumentFile,
} from "../api/documents.api.js";

import {
  getConsultations,
} from "../api/consultations.api.js";


const DOCUMENT_TYPES = [
  "RADIOGRAFIA",
  "LABORATORIO",
  "RECETA",
  "CONSENTIMIENTO",
  "DOCUMENTO_CLINICO",
  "OTRO",
];


const PREVIEW_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const DOCUMENT_FILE_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

const dialogPaperSx = {
  m: { xs: 1, sm: 2 },
  width: { xs: "calc(100% - 16px)", sm: "calc(100% - 32px)" },
  maxHeight: { xs: "calc(100dvh - 16px)", sm: "calc(100dvh - 32px)" },
  borderRadius: 1,
  bgcolor: "background.default",
  overflow: "hidden",
};


const emptyForm = {
  origen: "file",
  tipo: "RADIOGRAFIA",
  nombre_archivo: "",
  storage_url: "",
  mime_type: "",
  tamano_bytes: "",
  hash_sha256: "",
  observaciones: "",
  id_consulta: "",
};


function formatDate(value) {
  if (!value) {
    return "Sin fecha";
  }

  return new Intl.DateTimeFormat(
    "es-GT",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Guatemala",
    }
  ).format(new Date(value));
}


function formatBytes(value) {
  if (!value) {
    return null;
  }

  const bytes = Number(value);

  if (!Number.isFinite(bytes)) {
    return null;
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}


function documentTypeLabel(type) {
  return String(type || "")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (character) => character.toUpperCase());
}


function DocumentDialogTitle({ id, title, onClose, disabled = false }) {
  return (
    <Box
      component="header"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        flexShrink: 0,
        py: 0.5,
        pl: { xs: 1.5, sm: 2 },
        pr: 0.5,
        bgcolor: "primary.main",
        color: "primary.contrastText",
      }}
    >
      <DialogTitle
        id={id}
        title={title}
        sx={{
          flex: 1,
          minWidth: 0,
          p: 0,
          fontSize: "1rem",
          fontWeight: 700,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </DialogTitle>
      <IconButton
        type="button"
        aria-label="Cerrar"
        color="inherit"
        disabled={disabled}
        onClick={onClose}
        sx={{ width: 44, height: 44, flexShrink: 0 }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}


function DocumentPreviewContent({ file, name }) {
  const previewRef = useRef(null);

  useEffect(() => {
    const element = previewRef.current;
    const url = URL.createObjectURL(file);
    element.src = url;

    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (file.type === "application/pdf") {
    return (
      <Box
        component="iframe"
        ref={previewRef}
        title={name}
        sx={{ flex: 1, width: "100%", minWidth: 0, height: "100%", border: 0 }}
      />
    );
  }

  return (
    <Box
      component="img"
      ref={previewRef}
      alt={name}
      sx={{ width: "100%", height: "100%", objectFit: "contain" }}
    />
  );
}


export default function DocumentsPanel({
  patientId,
  canEdit,
}) {
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    ...emptyForm,
  });

  const [formError, setFormError] =
    useState("");

  const [showForm, setShowForm] =
    useState(false);

  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const [openingDocumentId, setOpeningDocumentId] = useState(null);
  const [openDocumentError, setOpenDocumentError] = useState("");
  const [documentPreview, setDocumentPreview] = useState(null);

  const documentsQuery = useQuery({
    queryKey: [
      "documents",
      patientId,
    ],

    queryFn: () =>
      getDocuments(patientId),

    enabled: Boolean(patientId),
  });

  const consultationsQuery = useQuery({
    queryKey: [
      "consultations",
      patientId,
    ],

    queryFn: () =>
      getConsultations(patientId),

    enabled: Boolean(patientId),
  });

  const createMutation = useMutation({
    mutationFn: ({ file, ...payload }) =>
      file
        ? uploadDocumentFile(patientId, file, payload)
        : createDocument(patientId, payload),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [
          "documents",
          patientId,
        ],
      });

      setForm({
        ...emptyForm,
      });

      setSelectedFile(null);
      setFormError("");
      setShowForm(false);
    },

    onError: (error) => {
      setFormError(
        error?.response?.data?.error?.message ||
          "No fue posible registrar el documento"
      );
    },
  });

  const isSaving = createMutation.isPending;

  const deleteMutation = useMutation({
    mutationFn: (documentId) =>
      deleteDocument(
        patientId,
        documentId
      ),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [
          "documents",
          patientId,
        ],
      });
    },
  });


  function handleChange(event) {
    const {
      name,
      value,
    } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }


  function handleCloseForm() {
    if (isSaving) {
      return;
    }

    setShowForm(false);
    setSelectedFile(null);
    setFormError("");
  }


  function handleSubmit(event) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    setFormError("");

    const metadata = {
      tipo: form.tipo,
      observaciones: form.observaciones.trim() || null,
      id_consulta: form.id_consulta || null,
    };

    if (form.origen === "file") {
      const file = selectedFile;

      if (!(file instanceof File) || file.size === 0) {
        setFormError("Selecciona un archivo con contenido.");
        return;
      }

      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (!DOCUMENT_FILE_EXTENSIONS.includes(extension)) {
        setFormError("Selecciona un archivo PDF, JPEG, PNG o WebP.");
        return;
      }

      if (file.size > MAX_DOCUMENT_SIZE) {
        setFormError("El archivo supera el límite de 10 MiB.");
        return;
      }

      createMutation.mutate({ ...metadata, file });
      return;
    }

    if (!form.nombre_archivo.trim()) {
      setFormError(
        "El nombre del archivo es obligatorio."
      );
      return;
    }

    if (!form.storage_url.trim()) {
      setFormError(
        "La URL del documento es obligatoria."
      );
      return;
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(
        form.storage_url.trim()
      );
    } catch {
      setFormError(
        "La URL del documento no es válida."
      );
      return;
    }

    const payload = {
      ...metadata,
      nombre_archivo:
        form.nombre_archivo.trim(),
      storage_url:
        parsedUrl.toString(),
      mime_type:
        form.mime_type.trim() || null,
      tamano_bytes:
        form.tamano_bytes.trim() || null,
      hash_sha256:
        form.hash_sha256.trim() || null,
    };

    createMutation.mutate(payload);
  }


  async function handleOpenDocument(document) {
    setOpenDocumentError("");
    setOpeningDocumentId(document.id_documento);

    try {
      const file = await getDocumentFile(patientId, document.id_documento);

      if (!PREVIEW_MIME_TYPES.has(file.type)) {
        setOpenDocumentError("Este tipo de archivo no se puede mostrar.");
        return;
      }

      setDocumentPreview({ patientId, file, name: document.nombre_archivo });
    } catch (error) {
      setOpenDocumentError(
        error?.response?.data?.error?.message || "No fue posible abrir el documento."
      );
    } finally {
      setOpeningDocumentId(null);
    }
  }


  function handleDelete(documentId) {
    const confirmed = window.confirm(
      "¿Deseas eliminar este documento del expediente?"
    );

    if (!confirmed) {
      return;
    }

    deleteMutation.mutate(
      documentId
    );
  }


  if (documentsQuery.isLoading) {
    return (
      <Box
        sx={{
          minHeight: 300,
          display: "grid",
          placeItems: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }


  if (documentsQuery.isError) {
    return (
      <Alert severity="error">
        {documentsQuery.error
          ?.response
          ?.data
          ?.error
          ?.message ||
          "No fue posible cargar los documentos"}
      </Alert>
    );
  }


  const documents =
    documentsQuery.data?.documents || [];

  const consultations =
    consultationsQuery.data?.consultations || [];

  const activePreview = documentPreview?.patientId === patientId
    ? documentPreview
    : null;


  return (
    <Stack spacing={3}>
      <Stack
        direction={{
          xs: "column",
          sm: "row",
        }}
        spacing={2}
        sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}
      >
        <Box>
          <Typography
            variant="h6"
            fontWeight={700}
          >
            Documentos
          </Typography>

          <Typography
            variant="body2"
            color="text.secondary"
          >
            Archivos y documentos asociados al expediente del paciente.
          </Typography>
        </Box>

        {canEdit && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            disabled={isSaving || openingDocumentId !== null}
            onClick={() => {
              setShowForm(true);
              setFormError("");
            }}
            sx={{
              textTransform: "none",
              borderRadius: 2,
            }}
          >
            Agregar documento
          </Button>
        )}
      </Stack>


      {canEdit && (
        <Dialog
          open={showForm}
          onClose={handleCloseForm}
          aria-labelledby="document-form-title"
          fullWidth
          maxWidth="sm"
          slotProps={{ paper: { sx: dialogPaperSx } }}
        >
          <Box
            component="form"
            onSubmit={handleSubmit}
            aria-busy={isSaving}
            sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}
          >
            <DocumentDialogTitle
              id="document-form-title"
              title="Agregar documento"
              onClose={handleCloseForm}
              disabled={isSaving}
            />

            <DialogContent
              sx={{ px: { xs: 1.5, sm: 2 }, py: { xs: 1.5, sm: 2 }, minHeight: 0 }}
            >
              <Stack spacing={2}>
                {formError && (
                  <Alert severity="error">{formError}</Alert>
                )}

                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormControl fullWidth size="small" disabled={isSaving}>
                      <InputLabel id="document-source-label">Origen</InputLabel>
                      <Select
                        labelId="document-source-label"
                        name="origen"
                        value={form.origen}
                        label="Origen"
                        onChange={(event) => {
                          handleChange(event);
                          setSelectedFile(null);
                          setFormError("");
                        }}
                      >
                        <MenuItem value="file">Subir archivo</MenuItem>
                        <MenuItem value="url">Registrar enlace</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormControl fullWidth size="small" disabled={isSaving}>
                      <InputLabel id="document-type-label">
                        Tipo de documento
                      </InputLabel>
                      <Select
                        labelId="document-type-label"
                        name="tipo"
                        value={form.tipo}
                        label="Tipo de documento"
                        onChange={handleChange}
                      >
                        {DOCUMENT_TYPES.map((type) => (
                          <MenuItem key={type} value={type}>
                            {documentTypeLabel(type)}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>

                  {form.origen === "file" ? (
                    <Grid size={12}>
                      <Stack
                        direction={{ xs: "column", sm: "row" }}
                        spacing={1.5}
                        sx={(theme) => ({
                          alignItems: { xs: "stretch", sm: "center" },
                          p: 1.5,
                          borderRadius: 1,
                          bgcolor: alpha(theme.palette.primary.main, 0.06),
                          border: "1px solid",
                          borderColor: alpha(theme.palette.primary.main, 0.16),
                        })}
                      >
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography variant="body2" fontWeight={700}>
                            Archivo del documento
                          </Typography>
                          <Typography
                            id="document-file-hint"
                            variant="caption"
                            color="text.secondary"
                          >
                            PDF, JPEG, PNG o WebP · hasta 10 MiB
                          </Typography>
                          <Typography
                            component="div"
                            role="status"
                            variant="body2"
                            fontWeight={600}
                            sx={{ overflowWrap: "anywhere", mt: selectedFile ? 0.5 : 0 }}
                          >
                            {selectedFile && (
                              <>{selectedFile.name} · {formatBytes(selectedFile.size) || "0 B"}</>
                            )}
                          </Typography>
                        </Box>

                        <Button
                          type="button"
                          variant="outlined"
                          startIcon={<UploadFileOutlinedIcon />}
                          aria-describedby="document-file-hint"
                          disabled={isSaving}
                          onClick={() => fileInputRef.current?.click()}
                          sx={{ flexShrink: 0, minHeight: 44 }}
                        >
                          {selectedFile ? "Cambiar archivo" : "Elegir archivo"}
                        </Button>

                        <input
                          ref={fileInputRef}
                          type="file"
                          name="file"
                          hidden
                          accept={DOCUMENT_FILE_EXTENSIONS.join(",")}
                          disabled={isSaving}
                          onChange={(event) => {
                            setSelectedFile(event.target.files?.[0] ?? null);
                            setFormError("");
                          }}
                        />
                      </Stack>
                    </Grid>
                  ) : (
                    <>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          size="small"
                          required
                          disabled={isSaving}
                          name="nombre_archivo"
                          label="Nombre del archivo"
                          value={form.nombre_archivo}
                          onChange={handleChange}
                          placeholder="radiografia-molar-46.pdf"
                        />
                      </Grid>

                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          size="small"
                          required
                          disabled={isSaving}
                          type="url"
                          name="storage_url"
                          label="URL del documento"
                          value={form.storage_url}
                          onChange={handleChange}
                          placeholder="https://..."
                        />
                      </Grid>

                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          size="small"
                          disabled={isSaving}
                          name="mime_type"
                          label="Tipo MIME"
                          value={form.mime_type}
                          onChange={handleChange}
                          placeholder="application/pdf"
                        />
                      </Grid>

                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          size="small"
                          disabled={isSaving}
                          name="tamano_bytes"
                          label="Tamaño en bytes"
                          value={form.tamano_bytes}
                          onChange={handleChange}
                          slotProps={{ htmlInput: { inputMode: "numeric" } }}
                        />
                      </Grid>
                    </>
                  )}

                  <Grid size={12}>
                    <FormControl fullWidth size="small" disabled={isSaving}>
                      <InputLabel id="document-consultation-label">
                        Consulta relacionada
                      </InputLabel>
                      <Select
                        labelId="document-consultation-label"
                        name="id_consulta"
                        value={form.id_consulta}
                        label="Consulta relacionada"
                        onChange={handleChange}
                      >
                        <MenuItem value="">Sin asociar a una consulta</MenuItem>

                        {consultations.map((consultation) => (
                          <MenuItem key={consultation.id_consulta} value={consultation.id_consulta}>
                            Consulta #{consultation.id_consulta} — {formatDate(consultation.fecha_hora_inicio)}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size="small"
                      multiline
                      minRows={2}
                      disabled={isSaving}
                      name="observaciones"
                      label="Observaciones"
                      value={form.observaciones}
                      onChange={handleChange}
                    />
                  </Grid>
                </Grid>
              </Stack>
            </DialogContent>

            <DialogActions
              disableSpacing
              sx={{
                gap: 1,
                flexWrap: "wrap",
                px: { xs: 1.5, sm: 2 },
                py: 1,
                borderTop: 1,
                borderColor: "divider",
              }}
            >
              <Button
                type="button"
                disabled={isSaving}
                onClick={handleCloseForm}
                sx={{ flexGrow: { xs: 1, sm: 0 }, minHeight: 44 }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={isSaving}
                sx={{ flexGrow: { xs: 1, sm: 0 }, minHeight: 44 }}
              >
                {isSaving ? "Guardando..." : "Guardar documento"}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>
      )}


      {openDocumentError && (
        <Alert severity="error" onClose={() => setOpenDocumentError("")}>
          {openDocumentError}
        </Alert>
      )}

      {documents.length === 0 ? (
        <Alert severity="info">
          Este paciente todavía no tiene documentos registrados.
        </Alert>
      ) : (
        <Stack spacing={2}>
          {documents.map((document) => (
            <Card
              key={document.id_documento}
              variant="outlined"
              sx={{
                borderRadius: 3,
              }}
            >
              <CardContent>
                <Stack spacing={2}>
                  <Stack
                    direction={{
                      xs: "column",
                      sm: "row",
                    }}
                    spacing={2}
                    sx={{ justifyContent: "space-between" }}
                  >
                    <Stack
                      direction="row"
                      spacing={1.5}
                      sx={{ alignItems: "flex-start", minWidth: 0 }}
                    >
                      <DescriptionOutlinedIcon
                        color="primary"
                        sx={{ flexShrink: 0 }}
                      />

                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          fontWeight={700}
                          sx={{ overflowWrap: "anywhere" }}
                        >
                          {document.nombre_archivo}
                        </Typography>

                        <Typography
                          variant="body2"
                          color="text.secondary"
                        >
                          {documentTypeLabel(
                            document.tipo
                          )}
                          {document.mime_type
                            ? ` · ${document.mime_type}`
                            : ""}
                          {formatBytes(
                            document.tamano_bytes
                          )
                            ? ` · ${formatBytes(
                                document.tamano_bytes
                              )}`
                            : ""}
                        </Typography>
                      </Box>
                    </Stack>

                    <Chip
                      size="small"
                      label={
                        document.consultas
                          ? `Consulta #${document.consultas.id_consulta}`
                          : "Expediente"
                      }
                      variant="outlined"
                    />
                  </Stack>

                  <Divider />

                  <Typography
                    variant="body2"
                    color="text.secondary"
                  >
                    Registrado el {formatDate(document.fecha)}
                    {document.usuarios
                      ? ` · por ${document.usuarios.nombres} ${document.usuarios.apellidos}`
                      : ""}
                  </Typography>

                  {document.observaciones && (
                    <Typography
                      variant="body2"
                    >
                      {document.observaciones}
                    </Typography>
                  )}

                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ justifyContent: "flex-end" }}
                  >
                    <Button
                      {...(/^https?:\/\//i.test(document.storage_url ?? "")
                        ? {
                            component: "a",
                            href: document.storage_url,
                            target: "_blank",
                            rel: "noopener noreferrer",
                            startIcon: <OpenInNewIcon />,
                          }
                        : {
                            onClick: () => handleOpenDocument(document),
                            disabled: openingDocumentId !== null,
                            startIcon: <VisibilityOutlinedIcon />,
                          })}
                      size="small"
                      variant="outlined"
                      sx={{
                        textTransform: "none",
                      }}
                    >
                      {openingDocumentId === document.id_documento ? "Abriendo..." : "Abrir"}
                    </Button>

                    {canEdit && (
                      <Button
                        size="small"
                        color="error"
                        startIcon={
                          <DeleteOutlinedIcon />
                        }
                        onClick={() =>
                          handleDelete(
                            document.id_documento
                          )
                        }
                        disabled={
                          deleteMutation.isPending
                        }
                        sx={{
                          textTransform: "none",
                        }}
                      >
                        Eliminar
                      </Button>
                    )}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      <Dialog
        open={Boolean(activePreview)}
        onClose={() => setDocumentPreview(null)}
        aria-labelledby="document-preview-title"
        fullWidth
        maxWidth="lg"
        slotProps={{
          paper: {
            sx: {
              ...dialogPaperSx,
              height: { xs: "calc(100dvh - 16px)", sm: "84dvh" },
            },
          },
        }}
      >
        <DocumentDialogTitle
          id="document-preview-title"
          title={activePreview?.name}
          onClose={() => setDocumentPreview(null)}
        />
        <DialogContent sx={{ display: "flex", p: 0, minHeight: 0, overflow: "hidden" }}>
          {activePreview && (
            <DocumentPreviewContent file={activePreview.file} name={activePreview.name} />
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
