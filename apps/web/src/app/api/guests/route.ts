import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateAccessCode, generateGuestQRPayload } from "@/lib/qr";

// GET - list tamu (Business Support)
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const dateParam = searchParams.get("date");
  const all = searchParams.get("all");

  let where: Record<string, unknown>;
  if (all === "true") {
    where = {}; // semua tamu (untuk riwayat)
  } else if (fromParam && toParam) {
    // Rentang mingguan (Senin–Minggu)
    const from = new Date(fromParam); from.setHours(0, 0, 0, 0);
    const to = new Date(toParam); to.setHours(23, 59, 59, 999);
    where = { date: { gte: from, lte: to } };
  } else {
    // Backward-compat: single date
    const date = dateParam ? new Date(dateParam) : new Date();
    date.setHours(0, 0, 0, 0);
    where = { date };
  }

  const guests = await prisma.guestMeal.findMany({
    where,
    include: { mealSession: { select: { name: true } } },
    orderBy: all === "true" ? [{ date: "desc" }, { createdAt: "desc" }] : [{ date: "asc" }, { createdAt: "asc" }],
    ...(all === "true" ? { take: 500 } : {}),
  });
  return NextResponse.json(guests);
}

// POST - buat tamu baru (Business Support)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { name, company, purpose, phone, date, mealSessionId, notes, picName, picDepartment } = await req.json();
  if (!name || !date || !mealSessionId) {
    return NextResponse.json({ error: "name, date, mealSessionId wajib diisi" }, { status: 400 });
  }

  const guestDate = new Date(date);
  guestDate.setHours(0, 0, 0, 0);

  // Generate unique access code (retry jika collision)
  let accessCode = "";
  for (let i = 0; i < 5; i++) {
    const candidate = generateAccessCode();
    const exists = await prisma.guestMeal.findUnique({ where: { accessCode: candidate } });
    if (!exists) { accessCode = candidate; break; }
  }
  if (!accessCode) return NextResponse.json({ error: "Gagal generate kode unik, coba lagi" }, { status: 500 });

  const guest = await prisma.guestMeal.create({
    data: {
      name,
      company: company ?? null,
      purpose: purpose ?? null,
      phone: phone ?? null,
      notes: notes ?? null,
      picName: picName ?? null,
      picDepartment: picDepartment ?? null,
      accessCode,
      qrCode: null, // di-generate saat tamu buka portal /tamu
      date: guestDate,
      createdById: session.user.id,
      mealSession: { connect: { id: mealSessionId } },
    },
    include: { mealSession: { select: { name: true } } },
  });

  return NextResponse.json(guest);
}

// DELETE - hapus tamu (Business Support, hanya jika belum digunakan)
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await req.json();
  const guest = await prisma.guestMeal.findUnique({ where: { id } });
  if (!guest) return NextResponse.json({ error: "Tamu tidak ditemukan" }, { status: 404 });
  if (guest.isUsed) return NextResponse.json({ error: "Tidak bisa hapus tamu yang sudah scan" }, { status: 400 });

  await prisma.guestMeal.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
