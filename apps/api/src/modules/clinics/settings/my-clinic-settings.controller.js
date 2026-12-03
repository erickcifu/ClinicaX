import {
  getClinicProfile,
  getClinicSettings,
  modifyClinicSettings,
} from "./clinic-settings.service.js";

import { updateClinicSettingsSchema } from "./clinic-settings.schema.js";
import { createClinicSchema } from "../clinics.schema.js";
import { modifyClinic } from "../clinics.service.js";

const updateMyClinicProfileSchema = createClinicSchema
  .pick({ nombre: true, nit: true, direccion: true, telefono: true, correo: true })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Indica los datos que deseas actualizar",
  });

export async function getMyClinicProfileController(req, res, next) {
  try {
    const profile = await getClinicProfile(BigInt(req.auth.clinicId));

    return res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyClinicProfileController(req, res, next) {
  try {
    const data = updateMyClinicProfileSchema.parse(req.body);
    const clinic = await modifyClinic(BigInt(req.auth.clinicId), data);

    return res.status(200).json({
      success: true,
      message: "Datos de la clínica actualizados correctamente",
      data: {
        id_clinica: clinic.id_clinica,
        nombre: clinic.nombre,
        nit: clinic.nit,
        direccion: clinic.direccion,
        telefono: clinic.telefono,
        correo: clinic.correo,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyClinicSettingsController(req, res, next) {
  try {
    const idClinica = BigInt(req.auth.clinicId);
    const settings = await getClinicSettings(idClinica);

    return res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyClinicSettingsController(req, res, next) {
  try {
    const idClinica = BigInt(req.auth.clinicId);
    const data = updateClinicSettingsSchema.parse(req.body);
    const settings = await modifyClinicSettings(idClinica, data);

    return res.status(200).json({
      success: true,
      message: "Configuración actualizada correctamente",
      data: settings,
    });
  } catch (error) {
    next(error);
  }
}