import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { authorizeRoles } from "../../../middlewares/authorization.middleware.js";
import { getClinicLogo, removeClinicLogo, setClinicLogo } from "./clinic-logo.service.js";
import { LOGO_MAX_BYTES } from "./clinic-logo.image.js";

const upload=multer({ storage:multer.memoryStorage(),limits:{fileSize:LOGO_MAX_BYTES,files:1,fields:0,parts:2},fileFilter(req,file,done){
  done(file.mimetype==="image/png"?null:Object.assign(new Error("Selecciona una imagen PNG o JPG desde la configuración"),{statusCode:415,code:"INVALID_CLINIC_LOGO"}),file.mimetype==="image/png");
}}).single("logo");
const logoQuery=z.strictObject({revision:z.string().regex(/^[a-f0-9]{64}$/).optional()});
const idSchema=z.string().regex(/^[1-9]\d{0,18}$/).transform(BigInt).refine(value=>value<=9223372036854775807n);
function createRouter(platform){
  const router=Router({mergeParams:true});router.use(authorizeRoles(platform?"SUPERADMIN":"ADMIN"));
  // El logo se puede leer por el personal; la escritura queda limitada al administrador.
  const reader=Router({mergeParams:true});reader.use(authorizeRoles(...(platform?["SUPERADMIN"]:["ADMIN","RECEPCION","ODONTOLOGO","ASISTENTE"])));
  const id=(req)=>platform?idSchema.parse(req.params.id):BigInt(req.auth.clinicId);
  reader.get("/",async(req,res,next)=>{try{
    const {revision}=logoQuery.parse(req.query),bytes=await getClinicLogo(id(req),revision);
    res.set({"Content-Type":"image/png","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}).send(bytes);
  }catch(error){next(error);}});
  router.post("/",(req,res,next)=>{
    try{logoQuery.pick({}).parse(req.query);}catch(error){next(error);return;}
    upload(req,res,error=>{if(error){if(error.code?.startsWith("LIMIT_")){error.statusCode=error.code==="LIMIT_FILE_SIZE"?413:400;error.message=error.code==="LIMIT_FILE_SIZE"?"El logo supera el límite de 2 MB":"Envía un solo archivo de logo";}next(error);return;}
      (async()=>{if(!req.file)throw Object.assign(new Error("Selecciona un logo"),{statusCode:400,code:"LOGO_REQUIRED"});res.set("Cache-Control","no-store").json({success:true,data:await setClinicLogo(id(req),req.file.buffer)});})().catch(next);
    });
  });
  router.delete("/",async(req,res,next)=>{try{z.strictObject({}).parse(req.query);z.strictObject({}).parse(req.body??{});res.set("Cache-Control","no-store").json({success:true,data:await removeClinicLogo(id(req))});}catch(error){next(error);}});
  const combined=Router({mergeParams:true});combined.use(reader);combined.use(router);return combined;
}
export const ownClinicLogoRoutes=createRouter(false);
export const platformClinicLogoRoutes=createRouter(true);
