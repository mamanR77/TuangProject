import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateQRPayload } from "@/lib/qr";

const attempts: Map<string, { count: number; resetAt: number }> = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;

function checkRateLimit(nik: string): boolean {
  const now = Date.now();
  const entry = attempts.get(nik);
  if (!entry || entry.resetAt < now) {
    attempts.set(nik, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_ATTEMPTS) return false;
  entry.count++;
  return true;
}

function resetRateLimit(nik: string) { attempts.delete(nik); }

export async function POST(req: NextRequest) {
  const { nik, pin } = await req.json();

  if (!nik || !pin) {
    return NextResponse.json({ valid: false, message: "NIK dan PIN wajib diisi" }, { status: 400 });
  }

  const nikUpper = String(nik).trim().toUpperCase();
  const pinStr = String(pin).trim();

  if (!/^\d{6}$/.test(pinStr)) {
    return NextResponse.json({ valid: false, message: "PIN harus 6 angka" }, { status: 400 });
  }

  if (!checkRateLimit(nikUpper)) {
    return NextResponse.json({
      valid: false,
      message: "Terlalu banyak percobaan salah. Coba lagi 10 menit lagi.",
      rateLimited: true,
    }, { status: 429 });
  }

  const employee = await prisma.employee.findUnique({
    where: { employeeId: nikUpper },
    select: { id: true, name: true, department: true, isActive: true, pin: true, mustChangePin: true, employeeType: true },
  });

  if (!employee || !employee.isActive || !employee.pin) {
    return NextResponse.json({ valid: false, message: "NIK atau PIN salah" }, { status: 200 });
  }

  // PIN disimpan plain text — bandingkan langsung
  if (employee.pin !== pinStr) {
    return NextResponse.json({ valid: false, message: "NIK atau PIN salah" }, { status: 200 });
  }

  resetRateLimit(nikUpper);

  // QR payload di-generate server-side agar HMAC pakai secret yang benar
  const qrPayload = employee.mustChangePin ? null : generateQRPayload(nikUpper);

  return NextResponse.json({
    valid: true,
    mustChangePin: employee.mustChangePin,
    qrPayload,
    employee: {
      nik: nikUpper,
      name: employee.name,
      department: employee.department,
      type: employee.employeeType,
    },
  }, { status: 200 });
}
