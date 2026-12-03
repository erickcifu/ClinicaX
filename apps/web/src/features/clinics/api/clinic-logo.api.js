import { http } from "../../../services/http.js";
const endpoint=(clinicId,own)=>own?"/api/v1/my-clinic/logo":`/api/v1/clinics/${clinicId}/logo`;
export async function getClinicLogoData(clinicId,revision,own,signal){
  const response=await http.get(endpoint(clinicId,own),{params:{revision},responseType:"blob",signal});
  const blob=response.data;
  if(blob.type!=="image/png"||blob.size>2*1024*1024)throw new Error("El logo recibido no es una imagen válida");
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(signal?.aborted)throw new DOMException("Solicitud cancelada","AbortError");
  const parts=[];for(let offset=0;offset<bytes.length;offset+=8192)parts.push(String.fromCharCode(...bytes.subarray(offset,offset+8192)));
  return "data:image/png;base64,"+btoa(parts.join(""));
}
export async function uploadClinicLogo(clinicId,file,own){
  const form=new FormData();form.append("logo",file);
  return(await http.post(endpoint(clinicId,own),form,{headers:{"Content-Type":undefined}})).data.data;
}
export async function deleteClinicLogo(clinicId,own){return(await http.delete(endpoint(clinicId,own))).data.data;}
