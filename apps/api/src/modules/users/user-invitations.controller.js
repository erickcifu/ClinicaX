import { z } from "zod";

import { clinicIdSchema } from "../clinics/clinics.schema.js";
import { getClinicById } from "../clinics/clinics.service.js";
import { createUserSchema, userIdSchema } from "./users.schema.js";
import {
  activateInvitedUser,
  editStaff,
  inviteStaff,
  listStaff,
  resendStaffInvitation,
  resetStaffPassword,
  sendStaffPasswordReset,
} from "./user-invitations.service.js";

const staffProfileSchema = createUserSchema.pick({
  nombres: true,
  apellidos: true,
  correo: true,
  telefono: true,
}).strict();

const editableProfileSchema = staffProfileSchema.partial({ correo: true });
const editableTeamProfileSchema = editableProfileSchema.extend({
  acceso_habilitado: z.boolean().optional(),
});

const teamRoles = {
  odontologos: "ODONTOLOGO",
  recepcion: "RECEPCION",
  asistentes: "ASISTENTE",
};

const teamGroupSchema = z.enum(["odontologos", "recepcion", "asistentes"]);

function teamRole(req) {
  return teamRoles[teamGroupSchema.parse(req.params.grupo ?? "odontologos")];
}

const clinicAdministratorParams = clinicIdSchema.extend({
  idUsuario: userIdSchema.shape.id,
});

const accountPasswordSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  contrasena: z.string().max(128).refine((value) => [...value].length >= 15, {
    message: "La contraseña debe tener al menos 15 caracteres",
  }),
});

export async function listDentistsController(req, res) {
  const data = await listStaff(BigInt(req.auth.clinicId), teamRole(req));
  res.json({ success: true, data });
}

export async function inviteDentistController(req, res) {
  const profile = staffProfileSchema.parse(req.body);
  const data = await inviteStaff(BigInt(req.auth.clinicId), teamRole(req), profile);
  res.set("Cache-Control", "no-store").status(201).json({ success: true, data });
}

export async function resendDentistInvitationController(req, res) {
  const { id } = userIdSchema.parse(req.params);
  const data = await resendStaffInvitation(BigInt(req.auth.clinicId), id, teamRole(req));
  res.set("Cache-Control", "no-store").json({ success: true, data });
}

export async function editDentistController(req, res) {
  const { id } = userIdSchema.parse(req.params);
  const profile = editableTeamProfileSchema.parse(req.body);
  const data = await editStaff(BigInt(req.auth.clinicId), id, teamRole(req), profile);
  res.json({ success: true, data });
}

export async function sendDentistPasswordResetController(req, res) {
  const { id } = userIdSchema.parse(req.params);
  const data = await sendStaffPasswordReset(BigInt(req.auth.clinicId), id, teamRole(req));
  res.set("Cache-Control", "no-store").json({ success: true, data });
}

export async function listClinicAdministratorsController(req, res) {
  const { id } = clinicIdSchema.parse(req.params);
  const { id_clinica, nombre, estado } = await getClinicById(id);
  const administradores = await listStaff(id, "ADMIN");

  res.json({
    success: true,
    data: { clinica: { id_clinica, nombre, estado }, administradores },
  });
}

export async function inviteClinicAdministratorController(req, res) {
  const { id } = clinicIdSchema.parse(req.params);
  const profile = staffProfileSchema.parse(req.body);
  const data = await inviteStaff(id, "ADMIN", profile);
  res.set("Cache-Control", "no-store").status(201).json({ success: true, data });
}

export async function resendClinicAdministratorInvitationController(req, res) {
  const { id, idUsuario } = clinicAdministratorParams.parse(req.params);
  const data = await resendStaffInvitation(id, idUsuario, "ADMIN");
  res.set("Cache-Control", "no-store").json({ success: true, data });
}

export async function editClinicAdministratorController(req, res) {
  const { id, idUsuario } = clinicAdministratorParams.parse(req.params);
  const profile = editableProfileSchema.parse(req.body);
  const data = await editStaff(id, idUsuario, "ADMIN", profile);
  res.json({ success: true, data });
}

export async function sendClinicAdministratorPasswordResetController(req, res) {
  const { id, idUsuario } = clinicAdministratorParams.parse(req.params);
  const data = await sendStaffPasswordReset(id, idUsuario, "ADMIN");
  res.set("Cache-Control", "no-store").json({ success: true, data });
}

export async function resetStaffPasswordController(req, res) {
  await resetStaffPassword(accountPasswordSchema.parse(req.body));
  res.set("Cache-Control", "no-store").json({ success: true });
}

export async function activateInvitedUserController(req, res) {
  await activateInvitedUser(accountPasswordSchema.parse(req.body));
  res.set("Cache-Control", "no-store").json({ success: true });
}
