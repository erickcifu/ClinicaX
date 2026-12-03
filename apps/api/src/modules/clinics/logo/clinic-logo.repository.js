import { prisma } from "../../../database/prisma.js";
export const findLogoClinic = (id) => prisma.clinicas.findUnique({ where: { id_clinica:id }, select:{ id_clinica:true,logo_url:true } });
export const updateLogoClinic = (id, value) => prisma.clinicas.update({ where:{ id_clinica:id },data:{ logo_url:value } });
