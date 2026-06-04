import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateGuestQRPayload, formatQRDate } from "@/lib/qr";

// POST - tamu masukkan access code → dapat QR
export async function POST(req: NextRequest) {
  const { accessCode } = await req.json();
  if (!accessCode) return NextResponse.json({ valid: false, message: "Kode wajib diisi" }, { status: 400 });

  const code = String(accessCode).trim().toUpperCase();

  const guest = await prisma.guestMeal.findUnique({
    where: { accessCode: code },
    include: { mealSession: { select: { name: true, startTime: true, endTime: true } } },
  });

  if (!guest) {
    return NextResponse.json({ valid: false, message: "Kode tidak ditemukan atau sudah tidak berlaku" });
  }

  // Cek apakah kode berlaku hari ini
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const guestDate = new Date(guest.date);
  guestDate.setHours(0, 0, 0, 0);

  if (guestDate.getTime() !== today.getTime()) {
    const dateStr = guestDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    return NextResponse.json({ valid: false, message: `Kode ini berlaku untuk tanggal ${dateStr}, bukan hari ini` });
  }

  if (guest.isUsed) {
    const usedTime = guest.usedAt
      ? new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(guest.usedAt)
      : "-";
    return NextResponse.json({ valid: false, message: `Kode ini sudah digunakan pukul ${usedTime}` });
  }

  // QR meng-encode tanggal kunjungan → hanya valid di-scan pada tanggal tersebut
  const qrPayload = generateGuestQRPayload(guest.id, guestDate);

  // Update qrCode + qrGeneratedAt di database
  await prisma.guestMeal.update({
    where: { id: guest.id },
    data: { qrCode: qrPayload, qrGeneratedAt: new Date() },
  });

  return NextResponse.json({
    valid: true,
    guest: {
      id: guest.id,
      name: guest.name,
      company: guest.company,
      purpose: guest.purpose,
      mealSession: guest.mealSession.name,
      mealTime: `${guest.mealSession.startTime} – ${guest.mealSession.endTime}`,
    },
    qrPayload,
  });
}
