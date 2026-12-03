import { useState } from "react";
import { Stack, Tab, Tabs } from "@mui/material";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "../../auth/context/useAuth.js";
import { clinicStaffApi } from "../api/dentists.api.js";
import StaffInvitationsPanel from "../components/StaffInvitationsPanel.jsx";

const groups = {
  odontologos: { title: "Odontólogos", create: "Nuevo odontólogo" },
  recepcion: { title: "Recepción", create: "Agregar a recepción" },
  asistentes: { title: "Asistentes", create: "Nuevo asistente" },
};

export default function DentistsPage() {
  const { user } = useAuth();
  const [group, setGroup] = useState("odontologos");
  const queryKey = ["clinic-staff", user.id_clinica, group];
  const api = clinicStaffApi(group);
  const staffQuery = useQuery({ queryKey, queryFn: api.list, refetchOnWindowFocus: true });

  return (
    <Stack spacing={2}>
      <Tabs value={group} onChange={(_, value) => setGroup(value)} variant="scrollable" aria-label="Equipo de la clínica">
        {Object.entries(groups).map(([key, { title }]) => <Tab key={key} value={key} label={title} />)}
      </Tabs>
      <StaffInvitationsPanel
        key={user.id_clinica + ":" + group}
        labels={{
          ...groups[group],
          loading: "Cargando perfiles",
          loadError: "No fue posible cargar los perfiles.",
          empty: "Aún no hay perfiles en esta sección.",
        }}
        queryKey={queryKey}
        staffQuery={staffQuery}
        staff={staffQuery.data}
        invite={api.invite}
        resend={api.resend}
        edit={api.edit}
        sendPasswordReset={api.reset}
        manageAccess
      />
    </Stack>
  );
}
