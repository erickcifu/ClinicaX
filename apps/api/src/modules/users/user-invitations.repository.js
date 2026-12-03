import { prisma } from "../../database/prisma.js";
import { PLATFORM_ROLE_CODES } from "../roles/roles.constants.js";
import { findUserByEmail } from "./users.repository.js";

function staffRoles(roleCodes, excludedRoles = PLATFORM_ROLE_CODES) {
  return {
    some: { roles: { codigo: { in: roleCodes }, activo: true } },
    none: { roles: { codigo: { in: excludedRoles } } },
  };
}

const activeClinicAccount = {
  estado: "ACTIVO",
  fecha_eliminacion: null,
  clinicas: { estado: "ACTIVA" },
};
const pendingAccount = { ...activeClinicAccount, contrasena_hash: null };
const recoverableAccount = {
  ...activeClinicAccount,
  contrasena_hash: { not: null },
  invitacion_hash: null,
};
const accountLinkRoles = staffRoles(["ODONTOLOGO", "RECEPCION", "ASISTENTE", "ADMIN"]);
const staffSelection = {
  id_usuario: true,
  nombres: true,
  apellidos: true,
  correo: true,
  telefono: true,
  estado: true,
  invitacion_expira_en: true,
};

function clinicStaffWhere(idClinica, roleCode) {
  const excludedRoles = roleCode !== "ADMIN"
    ? [...PLATFORM_ROLE_CODES, "ADMIN"]
    : PLATFORM_ROLE_CODES;

  return {
    id_clinica: idClinica,
    fecha_eliminacion: null,
    usuario_roles: staffRoles([roleCode], excludedRoles),
  };
}

export function findClinicStaff(idClinica, roleCode) {
  return prisma.usuarios.findMany({
    where: clinicStaffWhere(idClinica, roleCode),
    select: staffSelection,
    orderBy: [{ nombres: "asc" }, { apellidos: "asc" }, { id_usuario: "asc" }],
  });
}

export async function updateClinicStaff(idClinica, idUsuario, roleCode, profile) {
  const where = { ...clinicStaffWhere(idClinica, roleCode), id_usuario: idUsuario };

  return prisma.$transaction(async (tx) => {
    const current = await tx.usuarios.findFirst({
      where,
      select: { correo: true, invitacion_hash: true, contrasena_hash: true, estado: true },
    });
    if (!current) return { user: null };

    const now = new Date();
    const { acceso_habilitado, correo, ...fields } = profile;
    const data = { ...fields, telefono: fields.telefono || null, fecha_actualizacion: now };
    const emailChanged = correo !== undefined && correo !== current.correo?.trim().toLowerCase();

    if (emailChanged) {
      if (current.contrasena_hash || !current.invitacion_hash) return { lockedEmail: true };
      const duplicate = await findUserByEmail(idClinica, correo, tx);
      if (duplicate && duplicate.id_usuario !== idUsuario) return { duplicate: true };
      data.correo = correo;
    }

    const newStatus = acceso_habilitado === undefined ? current.estado : (
      acceso_habilitado ? "ACTIVO" : "INACTIVO"
    );
    const statusChanged = current.estado !== newStatus;
    if (statusChanged) {
      if (roleCode === "ADMIN" || !["ACTIVO", "INACTIVO"].includes(current.estado)) {
        return { invalidStatus: true };
      }
      data.estado = newStatus;
    }

    if (emailChanged || statusChanged) {
      data.restablecimiento_hash = null;
      data.restablecimiento_expira_en = null;
      data.version_sesion = { increment: 1 };
      if (current.invitacion_hash) data.invitacion_expira_en = now;
    }

    const [user] = await tx.usuarios.updateManyAndReturn({ where, data, select: staffSelection });
    return { user };
  }, { isolationLevel: "Serializable" });
}

export async function replaceUserInvitation(idClinica, idUsuario, roleCode, data) {
  const [user] = await prisma.usuarios.updateManyAndReturn({
    where: {
      ...pendingAccount,
      ...clinicStaffWhere(idClinica, roleCode),
      id_usuario: idUsuario,
      invitacion_hash: { not: null },
    },
    data,
    select: { id_usuario: true, correo: true },
  });

  return user ?? null;
}

export function findValidInvitation(hash, now) {
  return prisma.usuarios.findFirst({
    where: {
      ...pendingAccount,
      usuario_roles: accountLinkRoles,
      invitacion_hash: hash,
      invitacion_expira_en: { gt: now },
    },
    select: { id_usuario: true, id_clinica: true },
  });
}

export async function useInvitation(user, hash, passwordHash, now) {
  const { count } = await prisma.usuarios.updateMany({
    where: {
      ...pendingAccount,
      usuario_roles: accountLinkRoles,
      id_usuario: user.id_usuario,
      id_clinica: user.id_clinica,
      invitacion_hash: hash,
      invitacion_expira_en: { gt: now },
    },
    data: {
      contrasena_hash: passwordHash,
      invitacion_hash: null,
      invitacion_expira_en: null,
      fecha_actualizacion: now,
    },
  });

  return count === 1;
}

export async function replacePasswordReset(idClinica, idUsuario, roleCode, data) {
  const [user] = await prisma.usuarios.updateManyAndReturn({
    where: {
      ...recoverableAccount,
      ...clinicStaffWhere(idClinica, roleCode),
      id_usuario: idUsuario,
      correo: { not: null },
    },
    data,
    select: { correo: true },
  });

  return user ?? null;
}

function validPasswordReset(hash, now) {
  return {
    ...recoverableAccount,
    usuario_roles: accountLinkRoles,
    restablecimiento_hash: hash,
    restablecimiento_expira_en: { gt: now },
  };
}

export function findValidPasswordReset(hash, now) {
  return prisma.usuarios.findFirst({
    where: validPasswordReset(hash, now),
    select: { id_usuario: true, id_clinica: true },
  });
}

export async function usePasswordReset(user, hash, passwordHash, now) {
  const { count } = await prisma.usuarios.updateMany({
    where: {
      ...validPasswordReset(hash, now),
      id_usuario: user.id_usuario,
      id_clinica: user.id_clinica,
    },
    data: {
      contrasena_hash: passwordHash,
      restablecimiento_hash: null,
      restablecimiento_expira_en: null,
      version_sesion: { increment: 1 },
      fecha_actualizacion: now,
    },
  });

  return count === 1;
}
