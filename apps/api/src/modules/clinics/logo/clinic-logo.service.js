import { findLogoClinic, updateLogoClinic } from "./clinic-logo.repository.js";
import { logoRevision, sanitizeLogoPng } from "./clinic-logo.image.js";
import { readClinicLogo, saveClinicLogo } from "./clinic-logo.storage.js";
const missing = () => Object.assign(new Error("El logo de la clínica no está disponible"),{statusCode:404,code:"CLINIC_LOGO_NOT_FOUND"});
export async function getClinicLogo(id, requested) {
  const clinic=await findLogoClinic(id), revision=logoRevision(clinic?.logo_url);
  if(!revision || requested && requested!==revision)throw missing();
  try {return await readClinicLogo(id,revision);}catch(error){if(error.code==="ENOENT")throw missing();throw error;}
}
export async function setClinicLogo(id, buffer) {
  if(!await findLogoClinic(id))throw missing();
  const image=sanitizeLogoPng(buffer), revision=await saveClinicLogo(id,image);
  await updateLogoClinic(id,"clinicax-logo:v1:"+revision);
  return {logo_revision:revision};
}
export async function removeClinicLogo(id) {
  if(!await findLogoClinic(id))throw missing();
  // Los archivos anteriores se conservan; dejan de ser accesibles al retirar su referencia.
  await updateLogoClinic(id,null);return {logo_revision:null};
}
