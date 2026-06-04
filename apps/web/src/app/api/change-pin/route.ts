import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateQRPayload } from "@/lib/qr";

export async function POST(req: NextRequest) {
  const { nik, currentPin, newPin } = await req.json();

  if (!nik || !currentPin || !newPin) {
    return NextResponse.json({ success: false, message: "NIK, PIN lama, dan PIN baru wajib diisi" }, { status: 400 });
  }

  if (!/^\d{6}$/.test(String(newPin))) {
    return NextResponse.json({ success: false, message: "PIN baru harus 6 angka" }, { status: 400 });
  }

  if (String(currentPin) === String(newPin)) {
    return NextResponse.json({ success: false, message: "PIN baru tidak boleh sama dengan PIN lama" }, { status: 400 });
  }

  const nikUpper = String(nik).trim().toUpperCase();

  const employee = await prisma.employee.findUnique({
    where: { employeeId: nikUpper },
    select: { id: true, isActive: true, pin: true },
  });

  if (!employee || !employee.isActive || !employee.pin) {
    return NextResponse.json({ success: false, message: "NIK atau PIN lama tidak valid" }, { status: 200 });
  }

  // Bandingkan PIN plain text
  if (employee.pin !== String(currentPin)) {
    return NextResponse.json({ success: false, message: "PIN lama tidak sesuai" }, { status: 200 });
  }

  await prisma.employee.update({
    where: { id: employee.id },
    data: { pin: String(newPin), mustChangePin: false },
  });

  // Generate QR payload server-side setelah PIN diubah
  const qrPayload = generateQRPayload(nikUpper);

  return NextResponse.json({ success: true, message: "PIN berhasil diubah", qrPayload });
}
