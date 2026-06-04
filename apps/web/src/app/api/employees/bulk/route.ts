import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { randomUUID } from "crypto";

type RowInput = {
  employeeId?: string;
  name?: string;
  department?: string;
  employeeType?: string;
  entity?: string;
  pin?: string;
};

const VALID_DEPTS = ["HR", "Quality", "EHS", "Engineering", "Finance", "Production", "Factory Planning", "Plant"];
const VALID_ENTITIES = ["GMI", "GID", "GAP", "TG"];

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { rows } = (await req.json()) as { rows: RowInput[] };
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "Tidak ada data untuk diimpor" }, { status: 400 });
  }

  const created: { employeeId: string; name: string; pin: string }[] = [];
  const skipped: { row: number; employeeId: string; reason: string }[] = [];

  // NIK yang sudah ada di DB
  const existing = await prisma.employee.findMany({ select: { employeeId: true } });
  const existingSet = new Set(existing.map((e) => e.employeeId));
  const seenInFile = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 2; // baris Excel (header di baris 1)
    const nik = String(r.employeeId ?? "").trim().toUpperCase();
    const name = String(r.name ?? "").trim();
    const dept = String(r.department ?? "").trim();
    const typeRaw = String(r.employeeType ?? "KARYAWAN").trim().toUpperCase();
    const employeeType = typeRaw === "OUTSOURCING" ? "OUTSOURCING" : "KARYAWAN";
    const entityRaw = String(r.entity ?? "GMI").trim().toUpperCase();
    const entity = VALID_ENTITIES.includes(entityRaw) ? entityRaw : "GMI";

    if (!nik || !name || !dept) {
      skipped.push({ row: rowNum, employeeId: nik || "(kosong)", reason: "NIK/Nama/Departemen kosong" });
      continue;
    }
    if (!VALID_DEPTS.includes(dept)) {
      skipped.push({ row: rowNum, employeeId: nik, reason: `Departemen tidak valid: ${dept}` });
      continue;
    }
    if (existingSet.has(nik) || seenInFile.has(nik)) {
      skipped.push({ row: rowNum, employeeId: nik, reason: "NIK sudah terdaftar / duplikat" });
      continue;
    }

    let pin = String(r.pin ?? "").trim();
    if (pin && !/^\d{6}$/.test(pin)) {
      skipped.push({ row: rowNum, employeeId: nik, reason: "PIN harus 6 angka" });
      continue;
    }
    if (!pin) pin = "123456"; // default seragam agar tidak perlu informasikan satu per satu

    try {
      await prisma.employee.create({
        data: {
          employeeId: nik,
          name,
          department: dept,
          position: "-",
          employeeType,
          entity,
          pin,
          mustChangePin: true,
          qrCode: `QR-${nik}-${randomUUID().slice(0, 8).toUpperCase()}`,
        },
      });
      seenInFile.add(nik);
      created.push({ employeeId: nik, name, pin });
    } catch (err) {
      skipped.push({ row: rowNum, employeeId: nik, reason: err instanceof Error ? err.message : "Gagal simpan" });
    }
  }

  return NextResponse.json({
    success: true,
    createdCount: created.length,
    skippedCount: skipped.length,
    created,
    skipped,
  });
}
