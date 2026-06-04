import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { employeeId, newPin } = await req.json();

  if (!employeeId || !newPin) {
    return NextResponse.json({ error: "employeeId dan newPin wajib diisi" }, { status: 400 });
  }

  if (!/^\d{6}$/.test(String(newPin))) {
    return NextResponse.json({ error: "PIN harus 6 angka" }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({ where: { employeeId } });
  if (!employee) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });

  // Simpan plain text, mustChangePin = true agar karyawan wajib ganti
  await prisma.employee.update({
    where: { employeeId },
    data: { pin: String(newPin), mustChangePin: true },
  });

  return NextResponse.json({ success: true, message: `PIN karyawan ${employeeId} berhasil direset` });
}
