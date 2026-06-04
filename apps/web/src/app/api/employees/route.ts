import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") ?? "";
  const department = searchParams.get("department") ?? "";
  const type = searchParams.get("type") ?? "";
  const entity = searchParams.get("entity") ?? "";
  const active = searchParams.get("active");

  try {
    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { employeeId: { contains: search } },
        { department: { contains: search } },
      ];
    }
    if (department) where.department = department;
    if (type) where.employeeType = type;
    if (entity) where.entity = entity;
    if (active !== null && active !== "") where.isActive = active === "true";

    const employees = await prisma.employee.findMany({
      where,
      orderBy: [{ department: "asc" }, { name: "asc" }],
    });

    // PIN disertakan untuk admin — disimpan plain text
    return NextResponse.json(employees);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Query error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { employeeId, name, department, position, employeeType, entity, initialPin } = await req.json();

  if (!employeeId || !name || !department) {
    return NextResponse.json({ error: "employeeId, name, department wajib diisi" }, { status: 400 });
  }

  const VALID_ENTITIES = ["GMI", "GID", "GAP", "TG"];
  const entityVal = VALID_ENTITIES.includes(String(entity).toUpperCase()) ? String(entity).toUpperCase() : "GMI";

  const existing = await prisma.employee.findUnique({ where: { employeeId: employeeId.toUpperCase() } });
  if (existing) return NextResponse.json({ error: `NIK ${employeeId} sudah terdaftar` }, { status: 400 });

  // PIN disimpan plain text agar admin bisa melihatnya kapanpun
  // initialPin bisa berupa string kosong dari form — kosong = default 123456
  const trimmedPin = typeof initialPin === "string" ? initialPin.trim() : "";
  if (trimmedPin && !/^\d{6}$/.test(trimmedPin)) {
    return NextResponse.json({ error: "PIN harus 6 angka" }, { status: 400 });
  }
  const pin = trimmedPin || "123456";

  try {
    const employee = await prisma.employee.create({
      data: {
        employeeId: employeeId.toUpperCase(),
        name,
        department,
        position: position ?? "-",
        employeeType: employeeType ?? "KARYAWAN",
        entity: entityVal,
        pin,
        mustChangePin: true,
        qrCode: `QR-${employeeId.toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      },
    });
    return NextResponse.json(employee);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan karyawan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
