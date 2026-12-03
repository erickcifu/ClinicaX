import { http } from "../../../services/http.js";


export async function getDocuments(patientId) {
  const response = await http.get(
    `/api/v1/patients/${patientId}/documents`
  );

  return response.data.data;
}


export async function getDocument(
  patientId,
  documentId
) {
  const response = await http.get(
    `/api/v1/patients/${patientId}/documents/${documentId}`
  );

  return response.data.data;
}


export async function getDocumentFile(patientId, documentId) {
  try {
    const response = await http.get(
      `/api/v1/patients/${patientId}/documents/${documentId}/download`,
      { responseType: "blob" }
    );

    return response.data;
  } catch (error) {
    // Con responseType blob, Axios también recibe los errores JSON como Blob.
    const body = error.response?.data;
    if (body instanceof Blob) {
      error.response.data = await body.text().then(JSON.parse).catch(() => null);
    }

    throw error;
  }
}


export async function createDocument(
  patientId,
  data
) {
  const response = await http.post(
    `/api/v1/patients/${patientId}/documents`,
    data
  );

  return response.data.data;
}


export async function uploadDocumentFile(patientId, file, data) {
  const form = new FormData();
  form.append("file", file);
  form.append("tipo", data.tipo);

  if (data.id_consulta) {
    form.append("id_consulta", data.id_consulta);
  }

  if (data.observaciones) {
    form.append("observaciones", data.observaciones);
  }

  const response = await http.postForm(
    `/api/v1/patients/${patientId}/documents/upload`,
    form
  );

  return response.data.data;
}


export async function updateDocument(
  patientId,
  documentId,
  data
) {
  const response = await http.patch(
    `/api/v1/patients/${patientId}/documents/${documentId}`,
    data
  );

  return response.data.data;
}


export async function deleteDocument(
  patientId,
  documentId
) {
  await http.delete(
    `/api/v1/patients/${patientId}/documents/${documentId}`
  );
}
