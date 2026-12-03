import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/context/useAuth.js";
import { getMyClinicProfile } from "../api/clinics.api.js";
import { getClinicLogoData } from "../api/clinic-logo.api.js";
export function useClinicLogo(clinicId,revision,own=true,enabled=true){
  const {user}=useAuth();
  return useQuery({queryKey:["clinic-logo",clinicId,user?.id_usuario,revision,own],
    queryFn:({signal})=>getClinicLogoData(clinicId,revision,own,signal),enabled:Boolean(enabled&&clinicId&&revision),retry:false,staleTime:0,gcTime:0,refetchOnMount:"always"});
}
export function useOwnClinicLogo(enabled=true){
  const {user,isPlatformUser}=useAuth(),clinicId=user?.id_clinica??user?.clinica?.id_clinica;
  const allowed=Boolean(enabled&&clinicId&&!isPlatformUser);
  const profile=useQuery({queryKey:["clinics","profile",clinicId],queryFn:({signal})=>getMyClinicProfile(signal),enabled:allowed,staleTime:0,refetchOnMount:"always"});
  const revision=!profile.isError?profile.data?.logo_revision:null;
  const logo=useClinicLogo(clinicId,revision,true,allowed);
  return {data:allowed&&!profile.isError&&!logo.isError?logo.data:undefined,
    isPending:allowed&&(profile.isPending||Boolean(revision)&&logo.isPending),
    isFetching:allowed&&(profile.isFetching||Boolean(revision)&&logo.isFetching),
    isError:allowed&&(profile.isError||Boolean(revision)&&logo.isError),
    refetch:()=>revision?logo.refetch():profile.refetch()};
}
