// src/routes/auth.ts
import { Router } from "express";
import { prisma } from "../db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

const router = Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post("/login", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error.format());

  const { email, password } = parsed.data;
  const employee = await prisma.employee.findUnique({ where: { email } });
  if (!employee) return res.status(401).json({ error: "Credenciales inválidas" });

  const ok = await bcrypt.compare(password, employee.password);
  if (!ok) return res.status(401).json({ error: "Credenciales inválidas" });

  const token = jwt.sign(
    {
      userId: employee.id,
      companyId: employee.companyId,
      role: employee.role,
      email: employee.email,
    },
    process.env.JWT_SECRET as string,
    { expiresIn: "7d" }
  );

  res.json({
    token,
    user: {
      id: employee.id,
      email: employee.email,
      name: employee.name,
      surname: employee.surname,
      role: employee.role,
      companyId: employee.companyId,
    },
  });
});

export default router;
