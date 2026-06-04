import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAfterMidnightPortion } from "@/lib/utils";

// POST - PIC ambil kolektif di POS / Warehouse
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { location, picName, picDepartment, qty, mealSessionId } = await req.json();
  const loc = ["POS", "WAREHOUSE"].includes(location) ? location : null;
  const jumlah = Number(qty) || 0;

  if (!loc) return NextResponse.json({ success: false, message: "Lokasi harus POS atau Warehouse" }, { status: 400 });
  if (!mealSessionId) return NextResponse.json({ success: false, message: "Pilih shift/sesi makan dulu" }, { status: 400 });
  if (!picName || !String(picName).trim()) return NextResponse.json({ success: false, message: "Nama PIC wajib diisi" }, { status: 400 });
  if (jumlah <= 0) return NextResponse.json({ success: false, message: "Jumlah porsi harus lebih dari 0" }, { status: 400 });

  // Sesi makan dipilih PIC (bukan auto-detect)
  const sesi = await prisma.mealSession.findUnique({ where: { id: mealSessionId } });
  if (!sesi) return NextResponse.json({ success: false, message: "Sesi makan tidak ditemukan" }, { status: 400 });

  const now = new Date();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const nowHHMM = now.toTimeString().slice(0, 5);

  // Tanggal operasional: jika sesi overnight & sekarang sudah lewat tengah malam → kemarin
  const operationalDate = new Date(today);
  if (isAfterMidnightPortion(nowHHMM, sesi.startTime, sesi.endTime)) {
    operationalDate.setDate(operationalDate.getDate() - 1);
  }

  const locLabel = loc === "POS" ? "Pos Security" : "Warehouse";

  await prisma.bulkPickup.create({
    data: {
      date: operationalDate,
      mealSessionId: sesi.id,
      location: loc,
      picName: String(picName).trim(),
      picDepartment: picDepartment ? String(picDepartment).trim() : null,
      qty: jumlah,
      scannedById: session.user.id,
      claimedAt: now,
    },
  });

  return NextResponse.json({
    success: true,
    message: `${jumlah} porsi diambil oleh ${picName} di ${locLabel} (${sesi.name})`,
    location: loc,
    qty: jumlah,
  });
}
