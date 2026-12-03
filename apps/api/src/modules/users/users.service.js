import argon2 from "argon2";

import {
  createUserWithRoles,
  findActiveRolesByCodes,
  findClinicForUser,
  findUserByEmail,
  findUsersByClinic,
  findUserById,
} from "./users.repository.js";

import {
  PLATFORM_ROLE_CODES,
} from "../roles/roles.constants.js";

function formatUser(user) {
  return {
    id_usuario:
      user.id_usuario.toString(),

    id_clinica:
      user.id_clinica.toString(),

    nombres: user.nombres,
    apellidos: user.apellidos,
    correo: user.correo,
    telefono: user.telefono,
    estado: user.estado,
    ultimo_acceso: user.ultimo_acceso,
    fecha_creacion: user.fecha_creacion,
    fecha_actualizacion:
      user.fecha_actualizacion,

    roles: user.usuario_roles.map(
      (userRole) => ({
        id_rol: userRole.roles.id_rol,
        codigo: userRole.roles.codigo,
        nombre: userRole.roles.nombre,
      })
    ),
  };
}

export async function registerUser(
  data,
  idClinica,
  invitation
) {
  const invitationRoles = ["ADMIN", "ODONTOLOGO", "RECEPCION", "ASISTENTE"];
  if (!invitation && data.roles.some((role) => invitationRoles.includes(role))) {
    const error = new Error("Usa el alta por invitación para activar esta cuenta");
    error.statusCode = 400;
    error.code = data.roles.includes("ODONTOLOGO") ? "DENTIST_INVITATION_REQUIRED" : "STAFF_INVITATION_REQUIRED";
    throw error;
  }

  const forbiddenRoles =
    data.roles.filter((role) =>
      PLATFORM_ROLE_CODES.includes(
        role
      )
    );

  if (forbiddenRoles.length > 0) {
    const error = new Error(
      "Los roles de plataforma no pueden asignarse desde una clínica"
    );

    error.statusCode = 403;
    error.code =
      "ROLE_NOT_ASSIGNABLE";

    throw error;
  }

  const clinic =
    await findClinicForUser(
      idClinica
    );

  if (!clinic) {
    const error = new Error(
      "La clínica solicitada no existe"
    );

    error.statusCode = 404;
    error.code = "CLINIC_NOT_FOUND";

    throw error;
  }

  if (clinic.estado !== "ACTIVA") {
    const error = new Error(
      "No se pueden registrar usuarios en una clínica que no está activa"
    );

    error.statusCode = 409;
    error.code = "CLINIC_NOT_ACTIVE";

    throw error;
  }

  const existingUser =
    await findUserByEmail(
      idClinica,
      data.correo
    );

  if (existingUser) {
    const error = new Error(
      "Ya existe un usuario con este correo en la clínica"
    );

    error.statusCode = 409;
    error.code = "USER_EMAIL_EXISTS";

    throw error;
  }

  const roles =
    await findActiveRolesByCodes(
      data.roles
    );

  const foundRoleCodes =
    new Set(
      roles.map(
        (role) => role.codigo
      )
    );

  const missingRoles =
    data.roles.filter(
      (code) =>
        !foundRoleCodes.has(code)
    );

  if (missingRoles.length > 0) {
    const error = new Error(
      `Los siguientes roles no existen o están inactivos: ${missingRoles.join(", ")}`
    );

    error.statusCode = 400;
    error.code = "INVALID_ROLES";

    throw error;
  }

  const passwordHash = invitation
    ? null
    : await argon2.hash(data.contrasena, { type: argon2.argon2id });

  try {
    const user = await createUserWithRoles({
      idClinica,
      nombres: data.nombres,
      apellidos: data.apellidos,
      correo: data.correo,
      telefono: data.telefono,
      passwordHash,
      invitation,
      roleIds: roles.map((role) => role.id_rol),
    });

    if (!user) {
      const error = new Error("Ya existe un usuario con este correo en la clínica");
      error.statusCode = 409;
      error.code = "USER_EMAIL_EXISTS";
      throw error;
    }

    return formatUser(user);
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") {
      const conflict = new Error("El correo ya está registrado o hubo un alta simultánea. Actualiza la lista");
      conflict.statusCode = 409;
      conflict.code = "USER_REGISTRATION_CONFLICT";
      throw conflict;
    }
    throw error;
  }
}
export async function getUsersByClinic(idClinica) {
  const clinic =
    await findClinicForUser(idClinica);

  if (!clinic) {
    const error = new Error(
      "La clínica solicitada no existe"
    );

    error.statusCode = 404;
    error.code = "CLINIC_NOT_FOUND";

    throw error;
  }

  const users =
    await findUsersByClinic(idClinica);

  return users.map(formatUser);
}

export async function getUserById(
  idClinica,
  idUsuario
) {
  const user =
    await findUserById(
      idClinica,
      idUsuario
    );

  if (!user) {
    const error = new Error(
      "El usuario solicitado no existe"
    );

    error.statusCode = 404;
    error.code = "USER_NOT_FOUND";

    throw error;
  }

  return formatUser(user);
}
