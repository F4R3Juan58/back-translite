// src/routes/vehicles.ts
import { Router } from "express";
import { prisma } from "../db";
import { auth } from "../middleware/auth";
import { z } from "zod";

const router = Router();
router.use(auth);

const CreateVehicleSchema = z.object({
  model: z.string().min(1, "Modelo requerido"),
  plate: z.string().min(3, "Matrícula inválida"),
});

// GET /vehicles -> lista de vehículos de la empresa del token
router.get("/", async (req, res) => {
  const companyId = req.user!.companyId;

  const vehicles = await prisma.vehicle.findMany({
    where: { companyId },
    orderBy: { id: "desc" },
  });

  res.json(vehicles);
});

// POST /vehicles -> crear vehículo para la empresa del token
router.post("/", async (req, res) => {
  const companyId = req.user!.companyId;
  const parsed = CreateVehicleSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json(parsed.error.format());
  }

  const data = parsed.data;

  try {
    // matrícula única global (cámbialo a única por empresa si lo prefieres)
    const exists = await prisma.vehicle.findUnique({ where: { plate: data.plate } });
    if (exists) {
      return res.status(409).json({ error: "La matrícula ya existe" });
    }

    const created = await prisma.vehicle.create({
      data: {
        model: data.model,
        plate: data.plate,
        companyId,
      },
    });

    res.status(201).json(created);
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error creando vehículo" });
  }
});

/** PATCH /vehicles/:id -> actualizar modelo/matrícula (misma empresa y sin duplicar plate) */
router.patch("/:id", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  // Validación parcial (ambos opcionales)
  const PartialVehicleSchema = CreateVehicleSchema.partial();
  const parsed = PartialVehicleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error.format());

  try {
    // Verifica que el vehículo pertenezca a la empresa del token
    const vehicle = await prisma.vehicle.findFirst({ where: { id, companyId } });
    if (!vehicle) return res.status(404).json({ error: "Vehículo no encontrado" });

    // Si cambian la matrícula, controla duplicados (excluyendo el propio id)
    if (parsed.data.plate) {
      const dup = await prisma.vehicle.findFirst({
        where: { plate: parsed.data.plate, NOT: { id } },
      });
      if (dup) return res.status(409).json({ error: "La matrícula ya existe" });
    }

    const updated = await prisma.vehicle.update({
      where: { id },
      data: {
        model: parsed.data.model ?? undefined,
        plate: parsed.data.plate ?? undefined,
      },
    });

    res.json(updated);
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error actualizando vehículo" });
  }
});

/** (Opcional) DELETE /vehicles/:id -> eliminar vehículo de la empresa */
router.delete("/:id", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  try {
    const vehicle = await prisma.vehicle.findFirst({ where: { id, companyId } });
    if (!vehicle) return res.status(404).json({ error: "Vehículo no encontrado" });

    await prisma.vehicle.delete({ where: { id } });
    res.json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error eliminando vehículo" });
  }
});

export default router;
