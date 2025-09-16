import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const company = await prisma.company.upsert({
    where: { name: "Demo Logistics" },
    update: {},
    create: { name: "Demo Logistics" },
  });

  const adminPass = await bcrypt.hash("admin123", 10);
  await prisma.employee.upsert({
    where: { email: "admin@demo.com" },
    update: {},
    create: {
      name: "Admin",
      surname: "Demo",
      license: "B",
      email: "admin@demo.com",
      password: adminPass,
      role: "admin",
      companyId: company.id,
    },
  });

  const driverPass = await bcrypt.hash("driver123", 10);
  await prisma.employee.upsert({
    where: { email: "driver@demo.com" },
    update: {},
    create: {
      name: "Carlos",
      surname: "M.",
      license: "B",
      email: "driver@demo.com",
      password: driverPass,
      role: "driver",
      companyId: company.id,
    },
  });

  await prisma.vehicle.upsert({
    where: { plate: "4587KZT" },
    update: {},
    create: {
      model: "Furgoneta 3",
      plate: "4587KZT",
      companyId: company.id,
    },
  });

  console.log("Seed OK");
}

main().finally(() => prisma.$disconnect());
