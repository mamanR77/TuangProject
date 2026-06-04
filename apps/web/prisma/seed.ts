import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import "dotenv/config";

// Prisma 7 factory pattern: pass config object to adapter constructor
const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Super Admin
  const adminPass = await bcrypt.hash("admin123", 10);
  const scannerPass = await bcrypt.hash("scanner123", 10);

  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      password: adminPass,
      role: "SUPER_ADMIN",
      name: "Administrator",
    },
  });

  await prisma.user.upsert({
    where: { username: "bs" },
    update: {},
    create: {
      username: "bs",
      password: adminPass,
      role: "BS_ADMIN",
      name: "Business Support Admin",
    },
  });

  await prisma.user.upsert({
    where: { username: "scanner" },
    update: {},
    create: {
      username: "scanner",
      password: scannerPass,
      role: "SCANNER",
      name: "Petugas Scanner",
    },
  });

  const vendorPass = await bcrypt.hash("vendor123", 10);
  const checkerPass = await bcrypt.hash("checker123", 10);

  await prisma.user.upsert({
    where: { username: "vendor" },
    update: {},
    create: {
      username: "vendor",
      password: vendorPass,
      role: "VENDOR",
      name: "Vendor Catering",
    },
  });

  await prisma.user.upsert({
    where: { username: "checker" },
    update: {},
    create: {
      username: "checker",
      password: checkerPass,
      role: "CHECKER",
      name: "Checker HRGA",
    },
  });

  const securityPass = await bcrypt.hash("security123", 10);
  await prisma.user.upsert({
    where: { username: "security" },
    update: {},
    create: {
      username: "security",
      password: securityPass,
      role: "SECURITY",
      name: "Pos Security",
    },
  });

  // Shifts
  const shiftPagi = await prisma.shift.upsert({
    where: { id: "shift-pagi" },
    update: {},
    create: {
      id: "shift-pagi",
      name: "Shift Pagi",
      shiftType: "PAGI",
      startTime: "06:00",
      endTime: "14:00",
    },
  });

  const shiftSiang = await prisma.shift.upsert({
    where: { id: "shift-siang" },
    update: {},
    create: {
      id: "shift-siang",
      name: "Shift Siang",
      shiftType: "SIANG",
      startTime: "14:00",
      endTime: "22:00",
    },
  });

  const shiftMalam = await prisma.shift.upsert({
    where: { id: "shift-malam" },
    update: {},
    create: {
      id: "shift-malam",
      name: "Shift Malam",
      shiftType: "MALAM",
      startTime: "22:00",
      endTime: "06:00",
    },
  });

  // Meal Sessions
  const mealPagi = await prisma.mealSession.upsert({
    where: { id: "meal-pagi" },
    update: {},
    create: {
      id: "meal-pagi",
      name: "Makan Pagi",
      startTime: "06:00",
      endTime: "07:00",
    },
  });

  const mealSiang = await prisma.mealSession.upsert({
    where: { id: "meal-siang" },
    update: {},
    create: {
      id: "meal-siang",
      name: "Makan Siang",
      startTime: "11:30",
      endTime: "13:00",
    },
  });

  const mealMalam = await prisma.mealSession.upsert({
    where: { id: "meal-malam" },
    update: {},
    create: {
      id: "meal-malam",
      name: "Makan Malam",
      startTime: "18:00",
      endTime: "19:00",
    },
  });

  // Link shifts to meal sessions
  const shiftMealLinks = [
    { shiftId: shiftPagi.id, mealSessionId: mealPagi.id },
    { shiftId: shiftPagi.id, mealSessionId: mealSiang.id },
    { shiftId: shiftSiang.id, mealSessionId: mealSiang.id },
    { shiftId: shiftSiang.id, mealSessionId: mealMalam.id },
    { shiftId: shiftMalam.id, mealSessionId: mealMalam.id },
  ];
  for (const link of shiftMealLinks) {
    await prisma.shiftMealSession.upsert({
      where: { shiftId_mealSessionId: { shiftId: link.shiftId, mealSessionId: link.mealSessionId } },
      update: {},
      create: link,
    });
  }

  // PIN disimpan plain text — admin bisa lihat kapanpun
  const defaultPin = "123456";

  const sampleEmployees = [
    { employeeId: "EMP001", name: "Budi Santoso", department: "Production", position: "Operator" },
    { employeeId: "EMP002", name: "Siti Rahayu", department: "Quality", position: "Inspector" },
    { employeeId: "EMP003", name: "Ahmad Fauzi", department: "Engineering", position: "Teknisi" },
    { employeeId: "EMP004", name: "Dewi Lestari", department: "HR", position: "Staff" },
    { employeeId: "EMP005", name: "Hendra Wijaya", department: "Finance", position: "Staff" },
  ];

  for (const emp of sampleEmployees) {
    await prisma.employee.upsert({
      where: { employeeId: emp.employeeId },
      update: { pin: defaultPin, department: emp.department, mustChangePin: false },
      create: {
        ...emp,
        pin: defaultPin,
        mustChangePin: false,
        qrCode: `QR-${emp.employeeId}-${randomUUID().slice(0, 8).toUpperCase()}`,
      },
    });
  }

  console.log("Seed selesai.");
  console.log("Login: admin/admin123, bs/admin123, scanner/scanner123, vendor/vendor123, checker/checker123, security/security123");
  console.log("PIN karyawan sample (EMP001-EMP005): 123456 — wajib diganti sebelum produksi");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
