import { Alert, Button, Stack } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import StaffInvitationsPanel from "../../users/components/StaffInvitationsPanel.jsx";
import {
  editClinicAdministrator,
  getClinicAdministrators,
  inviteClinicAdministrator,
  resendClinicAdministratorInvitation,
  sendClinicAdministratorPasswordReset,
} from "../api/clinic-administrators.api.js";

const labels = {
  title: "Administradores",
  create: "Nuevo administrador",
  loading: "Cargando administradores",
  loadError: "No fue posible cargar los administradores de la clínica.",
  empty: "Esta clínica todavía no tiene administradores registrados.",
};

export default function ClinicAdministratorsPage() {
  const { id: clinicId } = useParams();
  const queryKey = ["clinics", "administradores", clinicId];
  const staffQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getClinicAdministrators(clinicId, signal),
    refetchOnWindowFocus: true,
  });

  const clinic = staffQuery.data?.clinica;

  return (
    <Stack spacing={2}>
      <Button
        component={Link}
        to="/clinics"
        startIcon={<ArrowBackIcon />}
        sx={{ alignSelf: "flex-start" }}
      >
        Volver a clínicas
      </Button>
      {clinic && clinic.estado !== "ACTIVA" && (
        <Alert severity="info">Activa la clínica para enviar invitaciones y enlaces de restablecimiento.</Alert>
      )}
      <StaffInvitationsPanel
        key={clinicId}
        labels={{ ...labels, description: clinic?.nombre }}
        queryKey={queryKey}
        staffQuery={staffQuery}
        staff={staffQuery.data?.administradores}
        invite={(profile) => inviteClinicAdministrator(clinicId, profile)}
        resend={(userId) => resendClinicAdministratorInvitation(clinicId, userId)}
        edit={(userId, profile) => editClinicAdministrator(clinicId, userId, profile)}
        sendPasswordReset={(userId) => sendClinicAdministratorPasswordReset(clinicId, userId)}
        canInvite={clinic?.estado === "ACTIVA"}
      />
    </Stack>
  );
}
