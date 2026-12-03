export function cents(value) {
  const text = typeof value === "string" ? value : value.toFixed(2);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Importe monetario inválido");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function amount(value) {
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value).toString().padStart(3, "0");
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
