export const PRINT_FORMATS = Object.freeze({
  A4: "Hoja A4", LETTER: "Hoja Carta", TICKET80: "Ticket de 80 mm", TICKET58: "Ticket de 58 mm",
});
export function normalizePrintFormat(value) {
  return Object.hasOwn(PRINT_FORMATS, value) ? value : "A4";
}
export function documentPageCss(value) {
  const format = normalizePrintFormat(value);
  const width = format === "TICKET58" ? 48 : 72;
  const thermal = format.startsWith("TICKET");
  if (!thermal) return `
    @page { size: ${format === "LETTER" ? "Letter" : "A4"}; margin: 14mm; }
    @media print {
      body { margin: 0; padding: 0; background: white; color: black; }
      .sheet { max-width: none; width: auto; margin: 0; padding: 0; border: 0; border-radius: 0; }
    }`;
  // En rollo, el controlador de la impresora determina el ancho y el corte.
  // No usamos una altura fija para evitar desperdiciar papel en tickets cortos.
  return `
    @page { size: auto; margin: 2mm; }
    .sheet { width: ${width}mm; max-width: 100%; padding: 12px 8px; border-radius: 0; font-size: ${width === 48 ? 11.5 : 12.5}px; line-height: 1.45; overflow-wrap: anywhere; }
    .header { display: block; }
    .folio { text-align: left; margin-top: 10px; white-space: normal; overflow-wrap: anywhere; }
    h1 { font-size: 17px; } h2 { font-size: 16px; margin-top: 18px; }
    .row { display: block; margin: 8px 0; } .row strong { display: block; }
    .amount { padding: 10px; margin: 14px 0; } .amount strong { font-size: 24px; overflow-wrap: anywhere; }
    .footer { font-size: 10px; margin-top: 18px; } .medicine { padding: 12px 0; }
    .signature { margin-top: 32px; }
    @media print {
      html, body { width: ${width}mm; margin: 0; padding: 0; background: white; color: black; }
      .sheet { width: ${width}mm; max-width: ${width}mm; margin: 0; padding: 0; border: 0; }
      .header { display: block; } .row { display: block; }
      .subtle, .row span, .footer { color: black; }
    }`;
}
export function printFormatHelp(value) {
  return normalizePrintFormat(value).startsWith("TICKET")
    ? "En la ventana de impresión selecciona la impresora de tickets, el rollo de 80 o 58 mm que corresponde y escala 100 %. Desactiva encabezados y pies del navegador."
    : "Selecciona el mismo tamaño de hoja en la impresora. Desactiva encabezados y pies del navegador; también puedes elegir Guardar como PDF.";
}
