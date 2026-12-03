import { useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Switch, TextField, Typography } from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { createCatalogTreatment, updateCatalogTreatment } from "../api/treatment-catalog.api.js";
import { catalogErrorMessage, catalogTreatmentPayload } from "../utils/treatment-catalog-form.js";

export default function CatalogTreatmentDialog({ treatment, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({
    nombre: treatment?.nombre ?? "", codigo: treatment?.codigo ?? "",
    descripcion: treatment?.descripcion ?? "", precio_base: treatment?.precio_base ?? "0.00",
    activo: treatment?.activo ?? true,
  }));
  const [errors, setErrors] = useState({});
  const save = useMutation({
    mutationFn: (data) => treatment
      ? updateCatalogTreatment(treatment.id_tratamiento, data)
      : createCatalogTreatment(data),
    onSuccess: onSaved,
  });
  const field = (name) => ({
    value: values[name], disabled: save.isPending,
    error: Boolean(errors[name]), helperText: errors[name],
    onChange: (event) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });
  function submit(event) {
    event.preventDefault();
    if (save.isPending) return;
    const result = catalogTreatmentPayload(values, treatment?.revision);
    setErrors(result.errors);
    if (result.payload) save.mutate(result.payload);
  }
  return (
    <Dialog open onClose={() => { if (!save.isPending) onClose(); }} fullWidth maxWidth="sm" disableEscapeKeyDown={save.isPending}>
      <DialogTitle>{treatment ? "Editar tratamiento" : "Nuevo tratamiento"}</DialogTitle>
      <form onSubmit={submit} noValidate>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {save.isError && <Alert severity="error">{catalogErrorMessage(save.error)}</Alert>}
            <TextField {...field("nombre")} label="Nombre del tratamiento" required autoFocus fullWidth slotProps={{ htmlInput: { maxLength: 150 } }} />
            <TextField {...field("codigo")} label="Código interno" fullWidth slotProps={{ htmlInput: { maxLength: 40 } }} helperText={errors.codigo || "Opcional. Debe ser único dentro de tu clínica."} />
            <TextField {...field("precio_base")} label="Precio base (Q)" required fullWidth slotProps={{ htmlInput: { inputMode: "decimal", maxLength: 13 } }} helperText={errors.precio_base || "Importe en quetzales. Puedes usar punto o coma decimal."} />
            <TextField {...field("descripcion")} label="Descripción" fullWidth multiline minRows={3} slotProps={{ htmlInput: { maxLength: 3000 } }} />
            <Stack spacing={0.5}>
              <FormControlLabel label="Disponible para nuevas consultas" control={
                <Switch checked={values.activo} disabled={save.isPending} onChange={(event) => setValues((current) => ({ ...current, activo: event.target.checked }))} />
              } />
              <Typography variant="body2" color="text.secondary">
                Al desactivarlo se conserva el historial. Los cambios de precio se usan al seleccionar el tratamiento en una nueva consulta.
              </Typography>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} disabled={save.isPending}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={save.isPending}>
            {save.isPending ? "Guardando…" : treatment ? "Guardar cambios" : "Crear tratamiento"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
