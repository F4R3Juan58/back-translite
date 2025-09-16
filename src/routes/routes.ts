import { Router } from "express";
import { z } from "zod";
import path from "node:path";
import fs from "node:fs";
import multer from "multer";

import { auth } from "../middleware/auth";
import { prisma } from "../db";

const router = Router();
router.use(auth);

// ---------- Helpers ----------
const toISO = (s?: string) => (s ? new Date(s) : undefined);

// Multer almacenamiento local (carpeta /uploads)
const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    const base = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${base}${ext}`);
  },
});
const upload = multer({ storage });

// ---------- Schemas ----------
const StopSchema = z.object({
  name: z.string(),
  address: z.string(),
  notes: z.string().optional(),
  eta: z.string().datetime().optional(), // ISO
});

const CreateRouteSchema = z.object({
  driver: z.string(),
  vehicle: z.string(),
  start: z.string().datetime(),
  stops: z.array(StopSchema),
});

const StatusSchema = z.object({
  status: z.enum(["pending", "completed"]),
});

const NotesSchema = z.object({
  notes: z.string().max(2000).optional().nullable(),
});

const StopUpdateSchema = z.object({
  delivered: z.boolean().optional(),
  deliveredAt: z.string().datetime().optional(),
});

// ---------- Listar rutas (con filtros opcionales para calendario) ----------
router.get("/", async (req, res) => {
  const companyId = req.user!.companyId;

  // Filtros opcionales: ?from=YYYY-MM-DD&to=YYYY-MM-DD&status=pending|completed
  const { from, to, status } = req.query as {
    from?: string; to?: string; status?: "pending" | "completed";
  };

  const where: any = { companyId };
  if (from || to) {
    where.start = {};
    if (from) where.start.gte = new Date(from);
    if (to) {
      const t = new Date(to);
      // incluir todo el día 'to'
      t.setHours(23, 59, 59, 999);
      where.start.lte = t;
    }
  }
  if (status) {
    where.status = status.toUpperCase(); // PENDING/COMPLETED
  }

  const routes = await prisma.route.findMany({
    where,
    include: { stops: true, files: true },
    orderBy: { start: "desc" },
  });

  res.json(routes);
});

// ---------- Crear ruta ----------
router.post("/", async (req, res) => {
  const companyId = req.user!.companyId;
  const parsed = CreateRouteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const { driver, vehicle, start, stops } = parsed.data;
  const code = `R-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const created = await prisma.route.create({
    data: {
      code,
      driver,
      vehicle,
      start: new Date(start),
      companyId,
      // status por defecto PENDING
      stops: {
        create: stops.map((s) => ({
          name: s.name,
          address: s.address,
          notes: s.notes ?? null,
          eta: s.eta ? new Date(s.eta) : null,
        })),
      },
    },
    include: { stops: true, files: true },
  });

  res.status(201).json(created);
});

// ---------- Detalle de ruta ----------
router.get("/:id", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const route = await prisma.route.findFirst({
    where: { id, companyId },
    include: { stops: true, files: true },
  });
  if (!route) return res.status(404).json({ error: "No encontrada" });
  res.json(route);
});

// ---------- Cambiar estado (pendiente/realizada) ----------
router.patch("/:id/status", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const parsed = StatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const newStatus = parsed.data.status.toUpperCase() as "PENDING" | "COMPLETED";

  const updated = await prisma.route.update({
    where: { id },
    data: {
      status: newStatus,
      completedAt: newStatus === "COMPLETED" ? new Date() : null,
    },
    include: { stops: true, files: true },
  });

  // (opcional) valida que pertenece a la empresa
  if (updated.companyId !== companyId) {
    // revert?
    return res.status(403).json({ error: "No permitido" });
  }

  res.json(updated);
});

// ---------- Actualizar notas internas de la ruta ----------
router.patch("/:id/notes", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const parsed = NotesSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const updated = await prisma.route.update({
    where: { id },
    data: { notes: parsed.data.notes ?? null },
    include: { stops: true, files: true },
  });

  if (updated.companyId !== companyId) {
    return res.status(403).json({ error: "No permitido" });
  }

  res.json(updated);
});

// ---------- Actualizar una parada (entregada / timestamp) ----------
router.patch("/:id/stops/:stopId", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  const stopId = Number(req.params.stopId);
  if (Number.isNaN(id) || Number.isNaN(stopId)) {
    return res.status(400).json({ error: "id inválido" });
  }

  const parsed = StopUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  // Comprobar que la parada pertenece a una ruta de la empresa
  const stop = await prisma.stop.findUnique({ where: { id: stopId }, include: { route: true } });
  if (!stop || stop.route.companyId !== companyId || stop.routeId !== id) {
    return res.status(404).json({ error: "Parada no encontrada" });
  }

  const updated = await prisma.stop.update({
    where: { id: stopId },
    data: {
      delivered: parsed.data.delivered ?? stop.delivered,
      deliveredAt: parsed.data.deliveredAt ? new Date(parsed.data.deliveredAt) : stop.deliveredAt,
    },
  });

  res.json(updated);
});

// ---------- Ficheros: listar ----------
router.get("/:id/files", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const route = await prisma.route.findFirst({ where: { id, companyId } });
  if (!route) return res.status(404).json({ error: "No encontrada" });

  const files = await prisma.routeFile.findMany({
    where: { routeId: id },
    orderBy: { uploadedAt: "desc" },
  });

  res.json(files);
});

// ---------- Ficheros: subir (tipo: invoice|receipt|other) ----------
const FileTypeSchema = z.object({
  type: z.enum(["invoice", "receipt", "other"]).default("receipt"),
});

router.post("/:id/files", upload.array("files", 10), async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const typeParsed = FileTypeSchema.safeParse(req.query);
  if (!typeParsed.success) return res.status(400).json(typeParsed.error);
  const type = typeParsed.data.type.toUpperCase() as "INVOICE" | "RECEIPT" | "OTHER";

  const route = await prisma.route.findFirst({ where: { id, companyId } });
  if (!route) return res.status(404).json({ error: "No encontrada" });

  const files = (req.files as Express.Multer.File[]) || [];
  if (!files.length) return res.status(400).json({ error: "No se adjuntaron ficheros" });

  const created = await prisma.routeFile.createManyAndReturn?.({
    data: files.map((f) => ({
      routeId: id,
      type,
      originalName: f.originalname,
      mimeType: f.mimetype,
      size: f.size,
      url: `/uploads/${path.basename(f.path)}`, // servido por estático
    })),
  });

  // Si tu Prisma no tiene createManyAndReturn, usar Promise.all con create
  const createdFallback = !created
    ? await Promise.all(
        files.map((f) =>
          prisma.routeFile.create({
            data: {
              routeId: id,
              type,
              originalName: f.originalname,
              mimeType: f.mimetype,
              size: f.size,
              url: `/uploads/${path.basename(f.path)}`,
            },
          })
        )
      )
    : created;

  res.status(201).json(created ?? createdFallback);
});

// ---------- Ficheros: eliminar ----------
router.delete("/:id/files/:fileId", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  const fileId = Number(req.params.fileId);
  if (Number.isNaN(id) || Number.isNaN(fileId)) {
    return res.status(400).json({ error: "id inválido" });
  }

  const file = await prisma.routeFile.findUnique({ where: { id: fileId }, include: { route: true } });
  if (!file || file.routeId !== id || file.route.companyId !== companyId) {
    return res.status(404).json({ error: "Fichero no encontrado" });
  }

  // intentar borrar del disco
  try {
    const full = path.join(UPLOAD_DIR, path.basename(file.url));
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {}

  await prisma.routeFile.delete({ where: { id: fileId } });
  res.json({ ok: true });
});

export default router;
