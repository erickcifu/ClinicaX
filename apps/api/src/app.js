import express from "express";
import clinicReportsRoutes from "./modules/reports/reports.routes.js";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import clinicDashboardRoutes from "./modules/dashboard/clinic-dashboard.routes.js";
import clinicsRoutes from "./modules/clinics/clinics.routes.js";
import myClinicRoutes from "./modules/clinics/my-clinic.routes.js";
import healthRoutes from "./modules/health/health.routes.js";
import rolesRoutes from "./modules/roles/roles.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import patientsRoutes from "./modules/patients/patients.routes.js";
import appointmentsRoutes from "./modules/appointments/appointments.routes.js";
import remindersRoutes from "./modules/reminders/reminders.routes.js";
import whatsAppRoutes from "./modules/whatsapp/whatsapp.routes.js";

import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";

import clinicTreatmentCatalogRoutes from "./modules/treatment-catalog/treatment-catalog.routes.js";

const app = express();

app.disable("x-powered-by");

app.use(pinoHttp({
  redact: ["req.headers.authorization", "req.headers.cookie"],
}));

app.use(helmet());

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);

app.use(
  express.json({
    limit: "1mb",
  })
);

app.use(
  express.urlencoded({
    extended: false,
  })
);

// ===============================
// API Routes
// ===============================

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/clinics", clinicsRoutes);
app.use("/api/v1/my-clinic", myClinicRoutes);
app.use("/api/v1/roles", rolesRoutes);
app.use("/api/v1/users", usersRoutes);
app.use("/api/v1/auth",authRoutes);
app.use("/api/v1/patients", patientsRoutes);
app.use("/api/v1/appointments", appointmentsRoutes);
app.use("/api/v1/reminders", remindersRoutes);
app.use("/api/v1/whatsapp", whatsAppRoutes);
// ===============================
// Ruta no encontrada
// ===============================

app.use("/api/v1/dashboard/clinic", clinicDashboardRoutes);

app.use("/api/v1/reports", clinicReportsRoutes);

app.use("/api/v1/clinic-treatments", clinicTreatmentCatalogRoutes);

app.use(notFoundMiddleware);

// ===============================
// Manejo global de errores
// ===============================

app.use(errorMiddleware);

export default app;
