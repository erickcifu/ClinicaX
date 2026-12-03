import { MenuItem, TextField } from "@mui/material";
import { PRINT_FORMATS, printFormatHelp } from "../utils/document-print.js";

export default function PrintFormatSelect({ value, onChange }) {
  return <TextField select fullWidth label="Formato de impresión" value={value} onChange={(event) => onChange(event.target.value)} helperText={printFormatHelp(value)}>
    {Object.entries(PRINT_FORMATS).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
  </TextField>;
}
