import { prisma } from "../../../database/prisma.js";

export function findClinicLicenses(idClinica) {
  return prisma.licencias.findMany({
    where: { id_clinica: idClinica },
    orderBy: [{ fecha_inicio: "desc" }, { id_licencia: "desc" }],
  });
}

export function findClinicsWithLicenses() {
  return prisma.clinicas.findMany({
    orderBy: [{ nombre: "asc" }, { id_clinica: "asc" }],
    select: {
      id_clinica: true,
      nombre: true,
      estado: true,
      licencias: {
        orderBy: [{ fecha_inicio: "desc" }, { id_licencia: "desc" }],
      },
    },
  });
}

export function insertLicense(idClinica, data, states) {
  return prisma.$transaction(async (tx) => {
    const clinic = await tx.clinicas.findUnique({
      where: { id_clinica: idClinica },
      select: { id_clinica: true },
    });

    if (!clinic) return { status: "MISSING" };

    const overlap = await tx.licencias.findFirst({
      where: {
        id_clinica: idClinica,
        estado: { in: states },
        fecha_inicio: { lte: data.fecha_fin },
        fecha_fin: { gte: data.fecha_inicio },
      },
      select: { id_licencia: true },
    });

    if (overlap) return { status: "OVERLAP" };

    const license = await tx.licencias.create({
      data: { ...data, id_clinica: idClinica },
    });

    return { status: "CREATED", license };
  }, { isolationLevel: "Serializable" });
}

export async function updateUnpaidLicense(idClinica, idLicencia, changes, conditions = {}) {
  const [license] = await prisma.licencias.updateManyAndReturn({
    where: {
      id_licencia: idLicencia,
      id_clinica: idClinica,
      pagada_en: null,
      ...conditions,
    },
    data: { ...changes, fecha_actualizacion: new Date() },
  });

  return license ?? null;
}
