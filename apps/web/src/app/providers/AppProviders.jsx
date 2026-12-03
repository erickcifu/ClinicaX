import { useMemo } from "react";
import { CssBaseline, ThemeProvider } from "@mui/material";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";

import {
  createClinicTheme,
  getClinicAppearance,
} from "../../theme/createClinicTheme.js";
import { defaultBranding } from "../../theme/branding.js";
import { AuthProvider } from "../../features/auth/context/AuthContext.jsx";
import { useAuth } from "../../features/auth/context/useAuth.js";
import { getMyClinicProfile } from "../../features/clinics/api/clinics.api.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ClinicThemeProvider({ children }) {
  const { user, isPlatformUser } = useAuth();
  const clinicId = user?.id_clinica ?? user?.clinica?.id_clinica;
  const { data: profile } = useQuery({
    queryKey: ["clinics", "profile", clinicId],
    queryFn: ({ signal }) => getMyClinicProfile(signal),
    enabled: Boolean(clinicId) && !isPlatformUser,
    refetchOnWindowFocus: true,
  });

  const clinicName = isPlatformUser
    ? defaultBranding.appName
    : profile?.nombre ?? user?.clinica?.nombre ?? defaultBranding.clinicName;
  const { primary, secondary, mode } = getClinicAppearance(isPlatformUser ? undefined : profile?.branding);

  const theme = useMemo(() => createClinicTheme({
      ...defaultBranding,
      clinicName,
      colors: { primary, secondary },
      mode,
    }),
    [clinicName, primary, secondary, mode]
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      {children}
    </ThemeProvider>
  );
}

export default function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ClinicThemeProvider>{children}</ClinicThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}