import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateGuestQRPayload } from "@/lib/qr";

// GET — Business Support generate/lihat QR payload tamu (untuk dikirim ke tamu)
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/guests/[id]/qr">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const guest = await prisma.guestMeal.findUnique({
    where: { id },
    include: { mealSession: { select: { name: true, startTime: true, endTime: true } } },
  });
  if (!guest) return NextResponse.json({ error: "Tamu tidak ditemukan" }, { status: 404 });

  // QR meng-encode tanggal kunjungan → hanya valid di-scan pada tanggal tersebut
  const visitDate = new Date(guest.date);
  visitDate.setHours(0, 0, 0, 0);
  const qrPayload = generateGuestQRPayload(guest.id, visitDate);

  // Tandai QR sudah di-generate (agar status di daftar update)
  await prisma.guestMeal.update({
    where: { id },
    data: { qrCode: qrPayload, qrGeneratedAt: new Date() },
  });

  return NextResponse.json({
    qrPayload,
    guest: {
      name: guest.name,
      company: guest.company,
      accessCode: guest.accessCode,
      mealSession: guest.mealSession.name,
    },
  });
}
