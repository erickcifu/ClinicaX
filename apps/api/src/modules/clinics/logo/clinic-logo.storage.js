import path from "node:path";
import { mkdir, lstat, open, rename, unlink } from "node:fs/promises";
import { constants } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

async function location(clinicId, revision, create) {
  if ((process.env.STORAGE_PROVIDER || "local") !== "local") throw Object.assign(new Error("La carga de logos requiere almacenamiento local configurado"), { statusCode: 503, code: "LOGO_STORAGE_UNAVAILABLE" });
  const id=String(clinicId);
  if (!/^[1-9]\d*$/.test(id) || !/^[a-f0-9]{64}$/.test(revision)) throw new Error("Identificador de logo inválido");
  const root=path.resolve(process.env.STORAGE_LOCAL_PATH || "uploads");
  if(create) await mkdir(root,{recursive:true});
  let current=root;
  for(const part of [null,"clinics",id,"branding"]){
    if(part)current=path.join(current,part);
    if(create&&part)await mkdir(current).catch(error=>{if(error.code!=="EEXIST")throw error;});
    const stat=await lstat(current);
    if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error("El almacenamiento del logo debe usar carpetas reales");
  }
  return path.join(current,revision+".png");
}
export async function saveClinicLogo(clinicId, buffer) {
  const revision=createHash("sha256").update(buffer).digest("hex"),target=await location(clinicId,revision,true);
  try { const old=await readClinicLogo(clinicId,revision);if(!old.equals(buffer))throw new Error("El archivo del logo no coincide con su huella");return revision; }
  catch(error){if(error.code!=="ENOENT")throw error;}
  const temporary=target+"."+randomUUID()+".tmp";
  let handle;
  try { handle=await open(temporary,"wx");await handle.writeFile(buffer);await handle.close();handle=null;await rename(temporary,target); }
  finally { await handle?.close();await unlink(temporary).catch(error=>{if(error.code!=="ENOENT")throw error;}); }
  return revision;
}
export async function readClinicLogo(clinicId, revision) {
  const target=await location(clinicId,revision,false),stat=await lstat(target);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>2*1024*1024)throw new Error("Archivo de logo inválido");
  const handle=await open(target,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  try { const bytes=await handle.readFile();if(createHash("sha256").update(bytes).digest("hex")!==revision)throw new Error("El logo almacenado está dañado");return bytes; }
  finally {await handle.close();}
}
