import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// POST (input) hanya security & admin; GET (lihat) juga boleh CHECKER (butuh data utk verifikasi)
const ALLOWED_WRITE = ["SECURITY", "SUPER_ADMIN", "BS_ADMIN"];
const ALLOWED_READ = ["SECURITY", "SUPER_ADMIN", "BS_ADMIN", "CHECKER"];

// GET - daftar kedatangan catering untuk satu tanggal
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session || !ALLOWED_READ.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const dateParam = searchParams.get("date");

  let where: Record<string, unknown>;
  if (fromParam && toParam) {
    const from = new Date(fromParam); from.setHours(0, 0, 0, 0);
    const to = new Date(toParam); to.setHours(23, 59, 59, 999);
    where = { date: { gte: from, lte: to } };
  } else {
    const date = dateParam ? new Date(dateParam) : new Date();
    date.setHours(0, 0, 0, 0);
    where = { date };
  }

  const checks = await prisma.gateCheck.findMany({
    where,
    include: { mealSession: { select: { name: true, startTime: true, endTime: true } } },
    orderBy: { arrivedAt: "desc" },
  });

  return NextResponse.json(checks);
}

// POST - catat kedatangan catering di gerbang (Security)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !ALLOWED_WRITE.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const mealQty = Number(body.mealQty) || 0;
  const snackQty = Number(body.snackQty) || 0;
  const totalQty = mealQty + snackQty;
  const mealSessionId = body.mealSessionId ? String(body.mealSessionId) : null;
  if (!mealSessionId) {
    return NextResponse.json({ success: false, message: "Pilih shift/sesi makan dulu" }, { status: 400 });
  }
  if (totalQty <= 0) {
    return NextResponse.json({ success: false, message: "Jumlah porsi makan/snack yang dibawa harus diisi" }, { status: 400 });
  }

  // Tanggal kedatangan = tanggal yang dikirim atau hari ini
  const date = body.date ? new Date(body.date) : new Date();
  date.setHours(0, 0, 0, 0);

  // Snapshot jumlah dipesan Business Support utk sesi ini (server-side, jangan percaya client).
  const order = await prisma.cateringOrder.findUnique({
    where: { date_mealSessionId: { date, mealSessionId } },
  });
  const orderedMeal = order ? order.orderedQty : null;
  const orderedSnack = order ? (order.snackQty || 0) : null;
  const orderedQty = order ? order.orderedQty + (order.snackQty || 0) : null;

  const check = await prisma.gateCheck.create({
    data: {
      date,
      arrivedAt: new Date(),
      mealSessionId,
      totalQty,
      mealQty,
      snackQty,
      orderedQty,
      orderedMeal,
      orderedSnack,
      driverName: body.driverName ? String(body.driverName).trim() : null,
      vehicleInfo: body.vehicleInfo ? String(body.vehicleInfo).trim() : null,
      notes: body.notes ? String(body.notes).trim() : null,
      recordedById: session.user.id,
    },
    include: { mealSession: { select: { name: true, startTime: true, endTime: true } } },
  });

  return NextResponse.json({ success: true, check });
}
