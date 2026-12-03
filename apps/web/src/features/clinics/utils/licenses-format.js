const amountFormatter = new Intl.NumberFormat("es-GT", {
  style: "currency",
  currency: "GTQ",
});

const dateFormatter = new Intl.DateTimeFormat("es-GT", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function formatLicenseMoney(amount) {
  return amount === null ? "Sin cuota" : amountFormatter.format(amount);
}

export function formatLicenseDate(date) {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
