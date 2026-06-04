import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Business Support reset PIN karyawan — plain text, admin bisa lihat
export async function POST(
  _req: NextRequest,
  ctx: RouteContext<"/api/employees/[id]/pin">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });

  const newPin = Math.floor(100000 + Math.random() * 900000).toString();

  await prisma.employee.update({
    where: { id },
    data: { pin: newPin, mustChangePin: true },
  });

  return NextResponse.json({
    success: true,
    pin: newPin,
    message: "PIN berhasil direset.",
  });
}

// GET — admin lihat PIN saat ini
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/employees/[id]/pin">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    select: { pin: true, mustChangePin: true },
  });
  if (!employee) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });

  return NextResponse.json({ pin: employee.pin, mustChangePin: employee.mustChangePin });
}
