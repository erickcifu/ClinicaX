import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Divider, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateClinic, updateMyClinicProfile } from "../api/clinics.api.js";
import { deleteClinicLogo, uploadClinicLogo } from "../api/clinic-logo.api.js";
import { useClinicLogo } from "../hooks/useClinicLogo.js";
import { prepareClinicLogo } from "../utils/clinic-logo.image.js";

const fields={nit:"NIT",direccion:"Dirección",telefono:"Teléfono",correo:"Correo de contacto"};
const limits={nit:30,direccion:500,telefono:30,correo:150};
const errorText=(error)=>error?.response?.data?.error?.details?.[0]?.message??error?.response?.data?.error?.message??error?.message??"No fue posible guardar los cambios.";
export default function ClinicIdentityPanel({clinic,isOwnClinic}){
  const cache=useQueryClient(),id=clinic.id_clinica;
  const [draft,setDraft]=useState(null),[prepared,setPrepared]=useState(null),[preparing,setPreparing]=useState(false),[imageError,setImageError]=useState("");
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[]);
  const values=draft??Object.fromEntries(Object.keys(fields).map(key=>[key,clinic[key]??""]));
  const logo=useClinicLogo(id,clinic.logo_revision,isOwnClinic);
  async function refresh(){await Promise.all([cache.invalidateQueries({queryKey:["clinics","settings",id]}),cache.invalidateQueries({queryKey:["clinics","profile",id]}),cache.invalidateQueries({queryKey:["clinic-logo",id]})]);}
  const contact=useMutation({mutationFn:data=>isOwnClinic?updateMyClinicProfile(data):updateClinic(id,data),onSuccess:async()=>{await refresh();setDraft(null);}});
  const logoChange=useMutation({mutationFn:file=>file?uploadClinicLogo(id,file,isOwnClinic):deleteClinicLogo(id,isOwnClinic),onSuccess:async()=>{await refresh();setPrepared(null);setImageError("");}});
  async function select(file){const token=++generation.current;setPrepared(null);setImageError("");if(!file){setPreparing(false);return;}setPreparing(true);
    try{const result=await prepareClinicLogo(file);if(token===generation.current)setPrepared(result);}catch(error){if(token===generation.current)setImageError(errorText(error));}finally{if(token===generation.current)setPreparing(false);}}
  const changed=Object.keys(fields).some(key=>values[key].trim()!==(clinic[key]??""));
  return <Stack spacing={3}>
    <Divider />
    <Box component="form" onSubmit={event=>{event.preventDefault();if(changed&&!contact.isPending)contact.mutate(Object.fromEntries(Object.keys(fields).map(key=>[key,values[key].trim()||null])));}}>
      <Stack spacing={2}>
        <Typography variant="h6">Datos de contacto e impresión</Typography>
        <Typography variant="body2" color="text.secondary">Estos datos aparecerán en los comprobantes y las recetas que imprimas.</Typography>
        {contact.isError&&<Alert severity="error">{errorText(contact.error)}</Alert>}
        {contact.isSuccess&&<Alert severity="success">Datos de contacto actualizados.</Alert>}
        {Object.entries(fields).map(([key,label])=><TextField key={key} label={label} type={key==="correo"?"email":"text"} multiline={key==="direccion"} minRows={key==="direccion"?2:undefined} fullWidth value={values[key]} disabled={contact.isPending} onChange={event=>{contact.reset();setDraft({...values,[key]:event.target.value});}} slotProps={{htmlInput:{maxLength:limits[key]}}} />)}
        <Button variant="contained" type="submit" disabled={!changed||contact.isPending} sx={{alignSelf:"flex-start"}}>{contact.isPending?"Guardando...":"Guardar datos de contacto"}</Button>
      </Stack>
    </Box>
    <Divider />
    <Typography variant="h6">Logo de la clínica</Typography>
    <Typography variant="body2" color="text.secondary">Selecciona un PNG o JPG de hasta 5 MB. Verás una vista previa antes de guardarlo.</Typography>
    {(prepared?.preview||logo.data)&&<Box component="img" src={prepared?.preview??logo.data} alt="Vista previa del logo de la clínica" sx={{maxWidth:280,maxHeight:150,objectFit:"contain",alignSelf:"flex-start",bgcolor:"#fff",p:1,border:1,borderColor:"divider",borderRadius:1}} />}
    {!prepared&&!clinic.logo_revision&&<Typography color="text.secondary">La clínica todavía no tiene un logo cargado.</Typography>}
    {logo.isError&&clinic.logo_revision&&<Alert severity="warning" action={<Button color="inherit" onClick={()=>logo.refetch()}>Reintentar</Button>}>No se pudo cargar el logo guardado.</Alert>}
    {(preparing||logoChange.isPending)&&<Typography role="status">{preparing?"Preparando imagen...":"Guardando logo..."}</Typography>}
    {imageError&&<Alert severity="error">{imageError}</Alert>}
    {logoChange.isError&&<Alert severity="error">{errorText(logoChange.error)}</Alert>}
    {logoChange.isSuccess&&<Alert severity="success">Logo actualizado.</Alert>}
    <Stack direction="row" spacing={1} useFlexGap sx={{flexWrap:"wrap"}}>
      <Button component="label" variant="outlined" disabled={logoChange.isPending}>Elegir logo<input hidden type="file" accept="image/png,image/jpeg" onChange={event=>{const file=event.target.files?.[0];event.target.value="";logoChange.reset();void select(file);}} /></Button>
      <Button variant="contained" disabled={!prepared||preparing||logoChange.isPending} onClick={()=>logoChange.mutate(prepared.file)}>Guardar logo</Button>
      {prepared&&<Button disabled={logoChange.isPending} onClick={()=>{generation.current++;setPrepared(null);setPreparing(false);}}>Descartar selección</Button>}
      {clinic.logo_revision&&<Button color="error" disabled={logoChange.isPending||preparing} onClick={()=>logoChange.mutate(null)}>Quitar logo</Button>}
    </Stack>
  </Stack>;
}
