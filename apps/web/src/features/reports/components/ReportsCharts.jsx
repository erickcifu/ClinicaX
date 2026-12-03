import { useId, useState } from "react";
import { Alert, Box, ButtonBase, Stack, Typography } from "@mui/material";
import { reportCount, reportInteger } from "../utils/reports-format.js";

export function RevenueBarChart({ entries, formatValue }) {
  const [selected, setSelected] = useState(null);
  const title = useId();
  const maximum = entries.reduce((max, row) => { const value = reportInteger(row.units); return value > max ? value : max; }, 0n);
  const chosen = entries[selected] ?? entries.at(-1);
  if (maximum === 0n) return <Alert severity="info">No hay ingresos cobrados en este período.</Alert>;
  return <Box component="figure" aria-labelledby={title} sx={{ m: 0 }}>
    <Typography id={title} variant="body2" color="text.secondary" sx={{ mb: 1 }}>Selecciona una barra para ver su importe exacto. Desplaza el gráfico si hay muchos períodos.</Typography>
    <Typography role="status" sx={{ mb: 2, fontWeight: 700, minHeight: 24 }}>{chosen ? `${chosen.fullLabel}: ${formatValue(chosen.units)}` : ""}</Typography>
    <Box sx={{ display: "grid", gridTemplateColumns: "100px minmax(0, 1fr)", gap: 1 }}>
      <Box sx={{ height: 220, position: "relative", mt: 1 }} aria-hidden="true">
        {[0, 1, 2].map((tick) => <Typography key={tick} variant="caption" sx={{ position: "absolute", bottom: `${tick * 50}%`, right: 4, transform: "translateY(50%)", color: "text.secondary", overflowWrap: "anywhere" }}>{formatValue((maximum * BigInt(tick) / 2n).toString())}</Typography>)}
      </Box>
      <Box sx={{ overflowX: "auto", pb: 1, minWidth: 0 }}>
        <Box sx={{ minWidth: Math.max(380, entries.length * 44), pt: 1 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${entries.length}, minmax(0, 1fr))`, height: 220, borderBottom: 1, borderColor: "divider", backgroundImage: "linear-gradient(to top, transparent calc(50% - 1px), rgba(128,128,128,.18) 50%, transparent calc(50% + 1px))" }}>
            {entries.map((row, index) => {
              const height = Number(reportInteger(row.units) * 10000n / maximum) / 100;
              return <ButtonBase key={row.key} aria-label={`${row.fullLabel}: ${formatValue(row.units)}`} title={`${row.fullLabel}: ${formatValue(row.units)}`} aria-pressed={selected === index} onMouseEnter={() => setSelected(index)} onFocus={() => setSelected(index)} onClick={() => setSelected(index)} sx={{ height: "100%", display: "flex", alignItems: "flex-end", px: .5, "&:focus-visible": { outline: "2px solid", outlineColor: "text.primary" } }}>
                <Box sx={{ width: "78%", mx: "auto", height: `${height}%`, minHeight: reportInteger(row.units) > 0n ? 2 : 0, bgcolor: "primary.main", opacity: selected === null || selected === index ? 1 : .7, borderRadius: "4px 4px 0 0" }} />
              </ButtonBase>;
            })}
          </Box>
          <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${entries.length}, minmax(0, 1fr))`, pt: 1 }} aria-hidden="true">
            {entries.map((row) => <Typography key={row.key} variant="caption" sx={{ textAlign: "center", overflowWrap: "anywhere", px: .5 }}>{row.label}</Typography>)}
          </Box>
        </Box>
      </Box>
    </Box>
  </Box>;
}
export function RankingBars({ entries, unit }) {
  const maximum = entries.reduce((max, row) => { const value = reportInteger(row.value); return value > max ? value : max; }, 0n);
  if (!entries.length) return <Typography color="text.secondary">No hay actividad registrada en este período.</Typography>;
  return <Stack component="ol" spacing={2} sx={{ pl: 0, my: 2, listStyle: "none" }}>
    {entries.map((row) => <Box component="li" key={row.key}>
      <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "baseline", mb: .5 }}><Typography variant="body2" sx={{ overflowWrap: "anywhere", minWidth: 0 }}>{row.label}</Typography><Typography variant="body2" sx={{ whiteSpace: "nowrap", fontWeight: 700 }}>{reportCount(row.value)} {unit}</Typography></Stack>
      <Box sx={{ height: 10, bgcolor: "action.hover", borderRadius: 1 }} role="img" aria-label={`${row.label}: ${reportCount(row.value)} ${unit}`}><Box sx={{ height: "100%", width: `${maximum ? Number(reportInteger(row.value) * 10000n / maximum) / 100 : 0}%`, bgcolor: "primary.main", borderRadius: 1 }} /></Box>
    </Box>)}
  </Stack>;
}
