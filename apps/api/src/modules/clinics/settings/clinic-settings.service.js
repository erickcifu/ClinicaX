import {
  findClinicSettingsByClinicId,
  upsertClinicSettings,
} from "./clinic-settings.repository.js";

import { logoRevision } from "../logo/clinic-logo.image.js";

function formatClinic(clinic) {
  return {
    ...clinic,
    logo_revision: logoRevision(clinic.logo_url),
    id_clinica: clinic.id_clinica.toString(),
  };
}

function formatSettings(settings) {
  return {
    ...settings,
    id_clinica: settings.id_clinica.toString(),
  };
}

async function loadClinicWithSettings(id) {
  const result = await findClinicSettingsByClinicId(id);

  if (!result.clinic) {
    const error = new Error("La clínica solicitada no existe");

    error.statusCode = 404;
    error.code = "CLINIC_NOT_FOUND";

    throw error;
  }

  return result;
}

function readHexColor(value) {
  if (typeof value !== "string") return null;

  const color = value.trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : null;
}

export async function getClinicProfile(id) {
  const { clinic, settings } = await loadClinicWithSettings(id);
  const branding = settings?.configuracion_extra?.branding;

  return {
    id_clinica: clinic.id_clinica.toString(),
    nombre: clinic.nombre,
    logo_revision: logoRevision(clinic.logo_url),
    branding: {
      primary: readHexColor(branding?.primary),
      secondary: readHexColor(branding?.secondary),
      mode: branding?.mode === "dark" ? "dark" : "light",
    },
  };
}

export async function getClinicSettings(id) {
  const { clinic, settings } = await loadClinicWithSettings(id);

  if (!settings) {
    const error = new Error("La clínica no tiene configuración registrada");

    error.statusCode = 404;
    error.code = "CLINIC_SETTINGS_NOT_FOUND";

    throw error;
  }

  return {
    clinic: formatClinic(clinic),
    settings: formatSettings(settings),
  };
}

export async function modifyClinicSettings(id, data) {
  await loadClinicWithSettings(id);

  const settings = await upsertClinicSettings(id, data);

  return formatSettings(settings);
}