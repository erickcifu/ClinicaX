import { useAuth } from "../features/auth/context/useAuth.js";
import PlatformDashboardPage from "../features/clinics/pages/PlatformDashboardPage.jsx";
import ClinicDashboardPage from "../features/dashboard/pages/ClinicDashboardPage.jsx";

export default function DashboardPage() {
  const { user, isPlatformUser } = useAuth();
  return isPlatformUser
    ? <PlatformDashboardPage user={user} />
    : <ClinicDashboardPage user={user} />;
}
