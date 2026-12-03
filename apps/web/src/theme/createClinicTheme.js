import { alpha, createTheme } from "@mui/material/styles";
import { defaultBranding } from "./branding.js";

function normalizeHexColor(value, fallback) {
  if (typeof value !== "string") return fallback;

  const color = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(color)) return color;

  if (/^#[0-9a-f]{3}$/.test(color)) {
    return `#${color.slice(1).replace(/./g, (digit) => digit.repeat(2))}`;
  }

  return fallback;
}

export function getClinicAppearance(value) {
  return {
    primary: normalizeHexColor(value?.primary, defaultBranding.colors.primary),
    secondary: normalizeHexColor(
      value?.secondary,
      defaultBranding.colors.secondary
    ),
    mode: value?.mode === "dark" ? "dark" : "light",
  };
}

export function createClinicTheme(branding) {
  const mode = branding.mode === "dark" ? "dark" : "light";

  return createTheme({
    clinicName: branding.clinicName,

    palette: {
      mode,
      primary: { main: branding.colors.primary },
      secondary: { main: branding.colors.secondary },
      ...(mode === "light" && {
        background: {
          default: "#f5f7fa",
          paper: "#ffffff",
        },
      }),
    },

    shape: {
      borderRadius: branding.borderRadius,
    },

    typography: {
      fontFamily: ["Inter", "Roboto", "Arial", "sans-serif"].join(","),
      h4: { fontWeight: 700 },
      h5: { fontWeight: 700 },
      h6: { fontWeight: 600 },
    },

    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          ".fc": {
            "--fc-monarch-background": theme.palette.background.paper,
            "--fc-monarch-foreground": theme.palette.text.primary,
            "--fc-monarch-popover": theme.palette.background.paper,
            "--fc-monarch-popover-foreground": theme.palette.text.primary,
            "--fc-monarch-muted-foreground": theme.palette.text.secondary,
            "--fc-monarch-border": theme.palette.divider,
            "--fc-monarch-strong-border": theme.palette.divider,
            "--fc-monarch-primary": theme.palette.primary.main,
            "--fc-monarch-primary-foreground": theme.palette.primary.contrastText,
            "--fc-monarch-primary-over": theme.palette.primary.dark,
            "--fc-monarch-primary-down": theme.palette.primary.dark,
          },
          ".fc.fc .fc-col-header-cell": {
            backgroundColor: theme.palette.background.default,
          },
          ".fc.fc .fc-day-today": {
            backgroundColor: `${alpha(theme.palette.primary.main, 0.1)} !important`,
          },
        }),
      },

      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
          },
        },
      },

      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.05)",
          },
        },
      },
    },
  });
}