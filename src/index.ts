// src/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";

import authRoutes from "./routes/auth";
import routesRoutes from "./routes/routes";
import employeeRoutes from "./routes/employees";
import vehicleRoutes from "./routes/vehicles";

const app = express();

// CORS + body parsers
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true }));

// Servir ficheros subidos por multer
// (asegúrate de que la carpeta 'uploads' existe en la raíz del proyecto)
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

// Healthcheck
app.get("/health", (_req, res) => res.json({ ok: true }));

// Rutas de la API
app.use("/auth", authRoutes);
app.use("/employees", employeeRoutes);
app.use("/routes", routesRoutes);
app.use("/vehicles", vehicleRoutes);

// 404 para rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Manejador de errores (simple)
app.use(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
);

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
