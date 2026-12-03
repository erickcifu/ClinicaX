import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";

import AppShell from "../../components/layout/AppShell.jsx";
import ProtectedRoute from "../../components/auth/ProtectedRoute.jsx";
import RoleRoute from "../../components/auth/RoleRoute.jsx";

import DashboardPage from "../../pages/DashboardPage.jsx";
import ClinicsPage from "../../features/clinics/pages/ClinicsPage.jsx";
import ClinicAdministratorsPage from "../../features/clinics/pages/ClinicAdministratorsPage.jsx";
import ClinicSettingsPage from "../../features/clinics/pages/ClinicSettingsPage.jsx";
import LoginPage from "../../features/auth/pages/LoginPage.jsx";
import PatientsPage from "../../features/patients/pages/PatientsPage.jsx";
import PatientDetailPage from "../../features/patients/pages/PatientDetailPage.jsx";
import AppointmentsPage from "../../features/appointments/pages/AppointmentsPage.jsx";
import ReportsPage from "../../features/reports/pages/ReportsPage.jsx";


import ActivateAccountPage from "../../features/auth/pages/ActivateAccountPage.jsx";
import DentistsPage from "../../features/users/pages/DentistsPage.jsx";
import { useAuth } from "../../features/auth/context/useAuth.js";

function ClinicSettingsEntry() {
  const { isPlatformUser } = useAuth();

  return isPlatformUser
    ? <Navigate to="/clinics" replace />
    : <RoleRoute allowedRoles={["ADMIN"]}><ClinicSettingsPage isOwnClinic /></RoleRoute>;
}

import TreatmentCatalogPage from "../../features/treatment-catalog/pages/TreatmentCatalogPage.jsx";

const router = createBrowserRouter([
  {
    path: "/activar-cuenta",
    element: <ActivateAccountPage />,
  },
  {
    path: "/restablecer-contrasena",
    element: <ActivateAccountPage resetPassword />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },

  {
    path: "/",

    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),

    children: [
      { path: "treatment-catalog", element: <RoleRoute allowedRoles={["ADMIN"]}><TreatmentCatalogPage /></RoleRoute> },
      { path: "reports", element: <RoleRoute allowedRoles={["ADMIN"]}><ReportsPage /></RoleRoute> },
      {
        index: true,
        element: <DashboardPage />,
      },

      {
        path: "clinics",

        element: (
          <RoleRoute
            allowedRoles={[
              "SUPERADMIN",
            ]}
          >
            <ClinicsPage />
          </RoleRoute>
        ),
      },

      {
        path: "clinics/:id/administradores",
        element: (
          <RoleRoute allowedRoles={["SUPERADMIN"]}>
            <ClinicAdministratorsPage />
          </RoleRoute>
        ),
      },

      /*
       * =================================================
       * PACIENTES
       * =================================================
       */
      {
        path: "patients",

        element: (
          <RoleRoute
            allowedRoles={[
              "ADMIN",
              "RECEPCION",
              "ODONTOLOGO",
              "ASISTENTE",
            ]}
          >
            <PatientsPage />
          </RoleRoute>
        ),
      },

      {
        path: "patients/:id",

        element: (
          <RoleRoute
            allowedRoles={[
              "ADMIN",
              "RECEPCION",
              "ODONTOLOGO",
              "ASISTENTE",
            ]}
          >
            <PatientDetailPage />
          </RoleRoute>
        ),
      },

      /*
       * =================================================
       * AGENDA
       * =================================================
       */
      {
        path: "appointments",

        element: (
          <RoleRoute
            allowedRoles={[
              "ADMIN",
              "RECEPCION",
              "ODONTOLOGO",
              "ASISTENTE",
            ]}
          >
            <AppointmentsPage />
          </RoleRoute>
        ),
      },

      /*
       * =================================================
       * CONFIGURACIÓN SUPERADMIN
       * =================================================
       */
      {
        path: "clinics/:id/settings",

        element: (
          <RoleRoute
            allowedRoles={[
              "SUPERADMIN",
            ]}
          >
            <ClinicSettingsPage />
          </RoleRoute>
        ),
      },

      /*
       * =================================================
       * CONFIGURACIÓN DE MI CLÍNICA
       * =================================================
       */
      {
        path: "settings",
        element: <ClinicSettingsEntry />,
      },
      {
        path: "odontologos",
        element: (
          <RoleRoute allowedRoles={["ADMIN"]}>
            <DentistsPage />
          </RoleRoute>
        ),
      },
    ],
  },
]);


export default function AppRouter() {
  return (
    <RouterProvider
      router={router}
    />
  );
}