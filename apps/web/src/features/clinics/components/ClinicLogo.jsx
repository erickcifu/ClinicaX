import { Box } from "@mui/material";
import { useOwnClinicLogo } from "../hooks/useClinicLogo.js";
export default function AppClinicLogo(){
  const logo=useOwnClinicLogo();
  if(!logo.data)return null;
  return <Box component="img" src={logo.data} alt="Logo de la clínica" sx={{maxWidth:90,height:38,objectFit:"contain",mr:2,bgcolor:"#fff",borderRadius:1,p:.5}} />;
}
