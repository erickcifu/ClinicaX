import { prisma } from "../../../database/prisma.js";


const documentSelect = {
  id_documento: true,
  id_clinica: true,
  id_paciente: true,
  id_consulta: true,
  id_subido_por: true,
  tipo: true,
  nombre_archivo: true,
  storage_url: true,
  mime_type: true,
  tamano_bytes: true,
  hash_sha256: true,
  observaciones: true,
  fecha: true,

  consultas: {
    select: {
      id_consulta: true,
      fecha_hora_inicio: true,
      fecha_hora_fin: true,
      motivo_consulta: true,
      diagnostico: true,
      estado: true,
    },
  },

  usuarios: {
    select: {
      id_usuario: true,
      nombres: true,
      apellidos: true,
    },
  },
};


export async function findPatientForDocuments(
  idClinica,
  idPaciente
) {
  return prisma.pacientes.findFirst({
    where: {
      id_clinica: idClinica,
      id_paciente: idPaciente,
      fecha_eliminacion: null,
    },

    select: {
      id_paciente: true,
      codigo_expediente: true,
      nombres: true,
      apellidos: true,
    },
  });
}


export async function findConsultationForDocument(
  idClinica,
  idPaciente,
  idConsulta
) {
  if (!idConsulta) {
    return null;
  }

  return prisma.consultas.findFirst({
    where: {
      id_clinica: idClinica,
      id_paciente: idPaciente,
      id_consulta: idConsulta,
    },

    select: {
      id_consulta: true,
    },
  });
}


export async function findDocumentsByPatient(
  idClinica,
  idPaciente
) {
  return prisma.documentos.findMany({
    where: {
      id_clinica: idClinica,
      id_paciente: idPaciente,
    },

    orderBy: {
      fecha: "desc",
    },

    select: documentSelect,
  });
}


export async function findDocumentById(
  idClinica,
  idPaciente,
  idDocumento
) {
  return prisma.documentos.findFirst({
    where: {
      id_clinica: idClinica,
      id_paciente: idPaciente,
      id_documento: idDocumento,
    },

    select: documentSelect,
  });
}


export async function createDocument(data) {
  return prisma.documentos.create({
    data,
    select: documentSelect,
  });
}


export async function updateDocument(
  idClinica,
  idPaciente,
  idDocumento,
  data
) {
  const result =
    await prisma.documentos.updateMany({
      where: {
        id_clinica: idClinica,
        id_paciente: idPaciente,
        id_documento: idDocumento,
      },

      data,
    });

  if (result.count === 0) {
    return null;
  }

  return findDocumentById(
    idClinica,
    idPaciente,
    idDocumento
  );
}


export async function deleteDocument(
  idClinica,
  idPaciente,
  idDocumento
) {
  const result =
    await prisma.documentos.deleteMany({
      where: {
        id_clinica: idClinica,
        id_paciente: idPaciente,
        id_documento: idDocumento,
      },
    });

  return result.count === 1;
}
