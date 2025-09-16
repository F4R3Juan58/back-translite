// src/routes/employees.ts
import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../db";
import { auth } from "../middleware/auth";

const router = Router();
router.use(auth);

// Validación de entrada para crear empleado
const CreateEmployeeSchema = z.object({
  name: z.string().min(1, "Nombre requerido"),
  surname: z.string().min(1, "Apellidos requeridos"),
  license: z.string().min(1, "Carnets requeridos"), // ej: "B,C+E"
  notes: z.string().optional(),
  email: z.string().email(),
  password: z.string().min(6, "Mínimo 6 caracteres"),
  role: z.enum(["driver", "admin"]).default("driver"),
});

// Validación parcial para editar empleado
const UpdateEmployeeSchema = z.object({
  name: z.string().min(1).optional(),
  surname: z.string().min(1).optional(),
  license: z.string().optional(),
  notes: z.string().optional().nullable(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(), // si viene, se re-hashea
  role: z.enum(["driver", "admin"]).optional(),
});

// GET /employees -> lista empleados de la empresa del token
router.get("/", async (req, res) => {
  const companyId = req.user!.companyId;

  const employees = await prisma.employee.findMany({
    where: { companyId },
    select: {
      id: true,
      name: true,
      surname: true,
      license: true,
      notes: true,
      email: true,
      role: true,
      companyId: true,
    },
    orderBy: { id: "desc" },
  });

  res.json(employees);
});

// POST /employees -> crear empleado vinculado a la empresa del token
router.post("/", async (req, res) => {
  const companyId = req.user!.companyId;
  const parsed = CreateEmployeeSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json(parsed.error.format());
  }

  const data = parsed.data;

  try {
    // email único
    const exists = await prisma.employee.findUnique({ where: { email: data.email } });
    if (exists) {
      return res.status(409).json({ error: "El email ya está registrado" });
    }

    const hashed = await bcrypt.hash(data.password, 10);

    const created = await prisma.employee.create({
      data: {
        name: data.name,
        surname: data.surname,
        license: data.license,
        notes: data.notes ?? null,
        email: data.email,
        password: hashed,
        role: data.role,
        companyId,
      },
      select: {
        id: true,
        name: true,
        surname: true,
        license: true,
        notes: true,
        email: true,
        role: true,
        companyId: true,
      },
    });

    res.status(201).json(created);
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error creando empleado" });
  }
});

/** PATCH /employees/:id -> actualizar datos (misma empresa), hash si viene password */
router.patch("/:id", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  const parsed = UpdateEmployeeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error.format());

  try {
    // comprobar que pertenece a la empresa
    const employee = await prisma.employee.findFirst({ where: { id, companyId } });
    if (!employee) return res.status(404).json({ error: "Empleado no encontrado" });

    // si mandan email, verificar duplicidad (excluyendo el mismo id)
    if (parsed.data.email) {
      const dup = await prisma.employee.findFirst({
        where: { email: parsed.data.email, NOT: { id } },
      });
      if (dup) return res.status(409).json({ error: "El email ya está en uso" });
    }

    // si mandan password, hashearla
    let passwordUpdate: string | undefined = undefined;
    if (parsed.data.password) {
      passwordUpdate = await bcrypt.hash(parsed.data.password, 10);
    }

    const updated = await prisma.employee.update({
      where: { id },
      data: {
        name: parsed.data.name ?? undefined,
        surname: parsed.data.surname ?? undefined,
        license: parsed.data.license ?? undefined,
        notes: parsed.data.notes ?? undefined,
        email: parsed.data.email ?? undefined,
        password: passwordUpdate ?? undefined,
        role: parsed.data.role ?? undefined,
      },
      select: {
        id: true,
        name: true,
        surname: true,
        license: true,
        notes: true,
        email: true,
        role: true,
        companyId: true,
      },
    });

    res.json(updated);
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error actualizando empleado" });
  }
});

/** DELETE /employees/:id -> eliminar empleado de la empresa */
router.delete("/:id", async (req, res) => {
  const companyId = req.user!.companyId;
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "id inválido" });

  try {
    const employee = await prisma.employee.findFirst({ where: { id, companyId } });
    if (!employee) return res.status(404).json({ error: "Empleado no encontrado" });

    await prisma.employee.delete({ where: { id } });
    res.json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e.message ?? "Error eliminando empleado" });
  }
});

export default router;
