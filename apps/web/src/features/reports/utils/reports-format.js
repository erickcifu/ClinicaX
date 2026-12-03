import { Temporal } from "temporal-polyfill";

export const REPORT_GROUPS = { day: "Día", week: "Semana", month: "Mes", year: "Año" };
const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const reportInteger = (value) => /^\d+$/.test(String(value ?? "")) ? BigInt(value) : 0n;
export function reportCents(value) {
  if (typeof value !== "string" || !/^\d+\.\d{2}$/.test(value)) return 0n;
  const [whole, decimals] = value.split("."); return BigInt(whole) * 100n + BigInt(decimals);
}
export function reportCount(value) { return new Intl.NumberFormat("es-GT").format(reportInteger(value)); }
export function reportMoney(value) {
  if (typeof value !== "string" || !/^\d+\.\d{2}$/.test(value)) return "—";
  const [whole, decimals] = value.split("."); return `Q ${reportCount(whole)}.${decimals}`;
}
export function reportCentsLabel(value) {
  const digits = reportInteger(value).toString().padStart(3, "0"); return reportMoney(digits.slice(0, -2) + "." + digits.slice(-2));
}
export function reportDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? value.split("-").reverse().join("/") : "—"; }
export function reportInstant(value, timeZone = "America/Guatemala") {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  try { return new Intl.DateTimeFormat("es-GT", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(value)); }
  catch { return reportInstant(value, "America/Guatemala"); }
}
export function bucketLabel(date, group) {
  const [year, month, day] = date.split("-");
  if (group === "year") return year;
  if (group === "month") return `${months[Number(month) - 1]} ${year}`;
  return `${group === "week" ? "Sem. " : ""}${day}/${month}`;
}
export function reportPreset(key, today) {
  const date = Temporal.PlainDate.from(today);
  if (key === "today") return { from: today, to: today, groupBy: "day" };
  if (key === "week") return { from: date.subtract({ days: 6 }).toString(), to: today, groupBy: "day" };
  if (key === "year") return { from: date.with({ month: 1, day: 1 }).toString(), to: today, groupBy: "month" };
  if (key === "years") return { from: date.with({ month: 1, day: 1 }).subtract({ years: 4 }).toString(), to: today, groupBy: "year" };
  return { from: date.with({ day: 1 }).toString(), to: today, groupBy: "day" };
}
