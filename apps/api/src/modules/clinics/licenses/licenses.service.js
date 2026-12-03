import {
  findClinicLicenses,
  findClinicsWithLicenses,
  insertLicense,
  updateUnpaidLicense,
} from "./licenses.repository.js";
import { findClinicById } from "../clinics.repository.js";

const LIVE_STATES = ["ACTIVA", "VIGENTE", "PRUEBA"];
const EXPIRING_DAYS = 7;
const DAY_MS = 86_400_000;
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Guatemala",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dateKey(value) {
  return value.toISOString().slice(0, 10);
}

function localDateKey(value) {
  return dayFormatter.format(value);
}

function cents(amount) {
  return amount === null ? 0n : BigInt(amount.toFixed(2).replace(".", ""));
}

function amountString(value) {
  const digits = value.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

function billingError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

function describeLicense(license, today) {
  const { estado, fecha_inicio, fecha_fin, cuota_gtq, pagada_en } = license;
  const validState = LIVE_STATES.includes(estado);
  const daysLeft = Math.round((fecha_fin.getTime() - today.getTime()) / DAY_MS);
  let validity = "VIGENTE";

  if (!validState) validity = estado;
  else if (fecha_inicio > today) validity = "PROGRAMADA";
  else if (daysLeft < 0) validity = "VENCIDA";
  else if (daysLeft <= EXPIRING_DAYS) validity = "POR_VENCER";

  let payment = "PENDIENTE";
  if (cuota_gtq === null) payment = "SIN_CUOTA";
  else if (cents(cuota_gtq) === 0n) payment = "SIN_COBRO";
  else if (pagada_en) payment = "PAGADA";

  return {
    id_licencia: license.id_licencia.toString(),
    plan: license.plan,
    estado,
    vigencia: validity,
    fecha_inicio: dateKey(fecha_inicio),
    fecha_fin: dateKey(fecha_fin),
    dias_restantes: daysLeft,
    cuota_gtq: cuota_gtq?.toFixed(2) ?? null,
    estado_pago: payment,
    pagada_en,
    referencia_pago: license.referencia_pago,
  };
}

function currentDay(now = new Date()) {
  return new Date(`${localDateKey(now)}T00:00:00Z`);
}

export async function getPlatformDashboard(now = new Date()) {
  const today = currentDay(now);
  const month = dateKey(today).slice(0, 7);
  const clinics = await findClinicsWithLicenses();
  let activeClinics = 0;
  let expiringClinics = 0;
  let activeFees = 0n;
  let receivedThisMonth = 0n;
  let pendingFees = 0n;

  const rows = clinics.map((clinic) => {
    const live = clinic.licencias.filter(({ estado }) => LIVE_STATES.includes(estado));
    const current = live.find(({ fecha_inicio, fecha_fin }) =>
      fecha_inicio <= today && fecha_fin >= today
    );
    const next = live.findLast(({ fecha_inicio }) => fecha_inicio > today);
    const displayed = current ?? next ?? clinic.licencias[0];
    const license = displayed ? describeLicense(displayed, today) : null;
    const active = clinic.estado === "ACTIVA" && Boolean(current);

    if (active) {
      activeClinics += 1;
      activeFees += cents(current.cuota_gtq);
      if (license.vigencia === "POR_VENCER") expiringClinics += 1;
    }

    let outstanding = 0n;
    for (const item of clinic.licencias) {
      const fee = cents(item.cuota_gtq);
      if (item.pagada_en && localDateKey(item.pagada_en).startsWith(month)) {
        receivedThisMonth += fee;
      }
      if (!item.pagada_en && item.fecha_inicio <= today && LIVE_STATES.includes(item.estado)) {
        outstanding += fee;
      }
    }
    pendingFees += outstanding;

    return {
      id_clinica: clinic.id_clinica.toString(),
      nombre: clinic.nombre,
      estado: clinic.estado,
      licencia: license,
      pendiente_gtq: amountString(outstanding),
    };
  });

  return {
    fecha: dateKey(today),
    dias_aviso: EXPIRING_DAYS,
    resumen: {
      vigentes: activeClinics,
      por_vencer: expiringClinics,
      cuotas_vigentes_gtq: amountString(activeFees),
      cobrado_mes_gtq: amountString(receivedThisMonth),
      pendiente_gtq: amountString(pendingFees),
    },
    clinicas: rows,
  };
}

export async function getClinicLicenses(idClinica) {
  if (!await findClinicById(idClinica)) {
    throw billingError(404, "CLINIC_NOT_FOUND", "La clínica solicitada no existe");
  }

  const today = currentDay();
  const licenses = await findClinicLicenses(idClinica);
  return licenses.map((license) => describeLicense(license, today));
}

export async function registerLicense(idClinica, data) {
  let result;

  try {
    result = await insertLicense(
      idClinica,
      { ...data, estado: "ACTIVA" },
      LIVE_STATES
    );
  } catch (error) {
    if (error.code === "P2034") {
      throw billingError(409, "LICENSE_CONFLICT", "Hubo otro cambio simultáneo. Actualiza la lista e intenta de nuevo");
    }
    throw error;
  }

  if (result.status === "MISSING") {
    throw billingError(404, "CLINIC_NOT_FOUND", "La clínica solicitada no existe");
  }
  if (result.status === "OVERLAP") {
    throw billingError(409, "LICENSE_OVERLAP", "El periodo coincide con otra licencia de la clínica");
  }

  return describeLicense(result.license, currentDay());
}

export async function changeLicenseFee(idClinica, idLicencia, cuota_gtq) {
  const updated = await updateUnpaidLicense(idClinica, idLicencia, { cuota_gtq });

  if (!updated) {
    throw billingError(409, "LICENSE_FEE_UNAVAILABLE", "La cuota solo se puede editar en una licencia sin pago registrado");
  }

  return describeLicense(updated, currentDay());
}

export async function recordLicensePayment(idClinica, idLicencia, data) {
  if (Number(data.cuota_gtq) <= 0) {
    throw billingError(400, "LICENSE_PAYMENT_INVALID", "La cuota debe ser mayor que cero");
  }

  const updated = await updateUnpaidLicense(idClinica, idLicencia, {
    pagada_en: new Date(),
    referencia_pago: data.referencia_pago,
  }, { cuota_gtq: data.cuota_gtq });

  if (!updated) {
    throw billingError(409, "LICENSE_PAYMENT_CONFLICT", "La cuota cambió o el pago ya fue registrado. Actualiza la lista");
  }

  return describeLicense(updated, currentDay());
}
