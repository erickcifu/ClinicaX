import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";

import {
  findClinicStaff,
  findValidInvitation,
  findValidPasswordReset,
  replacePasswordReset,
  replaceUserInvitation,
  updateClinicStaff,
  useInvitation,
  usePasswordReset,
} from "./user-invitations.repository.js";
import { registerUser } from "./users.service.js";

const activation = {
  path: "/activar-cuenta",
  subject: "Activa tu cuenta de ClinicAX",
  instruction: "Abre este enlace para definir tu contraseña de ClinicAX:",
  duration: "24 horas",
  ttl: 24 * 60 * 60 * 1000,
};

const recovery = {
  path: "/restablecer-contrasena",
  subject: "Restablece tu contraseña de ClinicAX",
  instruction: "Abre este enlace para elegir una nueva contraseña de ClinicAX:",
  duration: "30 minutos",
  ttl: 30 * 60 * 1000,
};

function accountError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function createToken(ttl) {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token), expiresAt: new Date(Date.now() + ttl) };
}

function readEnv(key) {
  return process.env[key]?.trim() || "";
}

function getDeliveryConfiguration(link) {
  const origin = readEnv("INVITATION_WEB_URL");
  const apiKey = readEnv("RESEND_API_KEY");
  const from = readEnv("INVITATION_FROM");

  if (readEnv("INVITATION_DELIVERY").toLowerCase() !== "resend" || !apiKey || !from) {
    throw accountError(503, "INVITATION_DELIVERY_MISSING", "Configura el envío de correo de ClinicAX en apps/api/.env.");
  }

  let url;
  try {
    url = new URL(link.path, origin);
  } catch {
    throw accountError(503, "INVITATION_URL_MISSING", "Configura la URL del frontend en INVITATION_WEB_URL.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    readEnv("NODE_ENV").toLowerCase() !== "production";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw accountError(503, "INVITATION_URL_INVALID", "La URL pública de ClinicAX debe usar HTTPS.");
  }
  if (url.username || url.password) {
    throw accountError(503, "INVITATION_URL_INVALID", "Usa la dirección pública del frontend sin credenciales.");
  }
  return { ...link, url, apiKey, from };
}

async function deliverAccountLink(config, email, token) {
  config.url.hash = new URLSearchParams({ token }).toString();
  const url = config.url.toString();

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `clinicax-invitation-${hashToken(token)}`,
      },
      body: JSON.stringify({
        from: config.from,
        to: [email],
        subject: config.subject,
        text: `${config.instruction}\n\n${url}\n\nVence en ${config.duration} y se puede usar una vez.`,
      }),
      signal: AbortSignal.timeout(7000),
    });

    await response.body?.cancel();
    return { entrega: response.ok ? "ENVIADA" : "ERROR" };
  } catch {
    return { entrega: "ERROR" };
  }
}

function formatStaff({ id_usuario, ...profile }) {
  return { ...profile, id_usuario: id_usuario.toString() };
}

export async function listStaff(idClinica, roleCode) {
  const staff = await findClinicStaff(idClinica, roleCode);
  return staff.map(formatStaff);
}

export async function editStaff(idClinica, idUsuario, roleCode, profile) {
  try {
    const { user, duplicate, lockedEmail, invalidStatus } = await updateClinicStaff(idClinica, idUsuario, roleCode, profile);
    if (lockedEmail) {
      throw accountError(409, "ACCOUNT_EMAIL_LOCKED", "El correo de una cuenta activada se usa para recuperar su acceso.");
    }
    if (invalidStatus) {
      throw accountError(409, "INVALID_STAFF_STATUS", "El estado actual de la cuenta requiere revisión.");
    }
    if (duplicate) {
      throw accountError(409, "USER_EMAIL_EXISTS", "El correo ya está registrado en esta clínica");
    }
    if (!user) {
      throw accountError(404, "USER_NOT_FOUND", "No se encontró la cuenta en esta clínica");
    }

    return formatStaff(user);
  } catch (error) {
    if (error.code === "P2034") {
      throw accountError(409, "PROFILE_CONFLICT", "La cuenta cambió mientras la editabas. Recarga la lista e intenta de nuevo");
    }
    throw error;
  }
}

export async function inviteStaff(idClinica, roleCode, profile) {
  const config = getDeliveryConfiguration(activation);
  const { token, hash, expiresAt } = createToken(activation.ttl);
  const user = await registerUser(
    { ...profile, roles: [roleCode] },
    idClinica,
    { invitacion_hash: hash, invitacion_expira_en: expiresAt }
  );

  return { usuario: user, ...await deliverAccountLink(config, user.correo, token) };
}

export async function resendStaffInvitation(idClinica, idUsuario, roleCode) {
  const config = getDeliveryConfiguration(activation);
  const { token, hash, expiresAt } = createToken(activation.ttl);
  const user = await replaceUserInvitation(idClinica, idUsuario, roleCode, {
    invitacion_hash: hash,
    invitacion_expira_en: expiresAt,
  });

  if (!user) {
    throw accountError(404, "INVITATION_NOT_FOUND", "No existe una invitación pendiente para esta cuenta en la clínica");
  }

  return deliverAccountLink(config, user.correo, token);
}

export async function sendStaffPasswordReset(idClinica, idUsuario, roleCode) {
  const config = getDeliveryConfiguration(recovery);
  const { token, hash, expiresAt } = createToken(recovery.ttl);
  const user = await replacePasswordReset(idClinica, idUsuario, roleCode, {
    restablecimiento_hash: hash,
    restablecimiento_expira_en: expiresAt,
  });

  if (!user) {
    throw accountError(404, "RECOVERY_USER_NOT_FOUND", "No se encontró una cuenta habilitada para restablecer la contraseña en esta clínica");
  }

  return deliverAccountLink(config, user.correo, token);
}

async function savePassword({ token, contrasena }, findLink, useLink, invalid) {
  const hash = hashToken(token);
  const user = await findLink(hash, new Date());

  if (!user) throw invalid();

  const passwordHash = await argon2.hash(contrasena, { type: argon2.argon2id });
  const used = await useLink(user, hash, passwordHash, new Date());

  if (!used) throw invalid();
}

export async function activateInvitedUser(data) {
  await savePassword(data, findValidInvitation, useInvitation, () => accountError(
    400,
    "INVITATION_INVALID",
    "La invitación venció o ya fue utilizada. Pide un enlace nuevo al administrador de tu clínica."
  ));
}

export async function resetStaffPassword(data) {
  await savePassword(data, findValidPasswordReset, usePasswordReset, () => accountError(
    400,
    "PASSWORD_RESET_INVALID",
    "El enlace de restablecimiento venció o ya fue utilizado. Pide un enlace nuevo a tu administrador."
  ));
}
