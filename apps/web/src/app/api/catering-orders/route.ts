import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET - list orders (Business Support, Vendor, Checker)
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  const orders = await prisma.cateringOrder.findMany({
    where,
    include: { mealSession: true },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json(orders);
}

// POST - create order (Business Support Admin only)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { date, mealSessionId, hrganotes } = body;
  const qtyKantin = Number(body.qtyKantin) || 0;
  const qtyPos = Number(body.qtyPos) || 0;
  const qtyWarehouse = Number(body.qtyWarehouse) || 0;
  const snackQty = Number(body.snackQty) || 0;
  // orderedQty = total semua lokasi (fallback ke body.orderedQty bila lokasi tidak dikirim)
  const orderedQty = (qtyKantin + qtyPos + qtyWarehouse) || Number(body.orderedQty) || 0;

  if (!date || !mealSessionId || (orderedQty <= 0 && snackQty <= 0)) {
    return NextResponse.json({ error: "date, mealSessionId, dan jumlah porsi/snack wajib diisi" }, { status: 400 });
  }

  const orderDate = new Date(date);
  orderDate.setHours(0, 0, 0, 0);

  const order = await prisma.cateringOrder.upsert({
    where: { date_mealSessionId: { date: orderDate, mealSessionId } },
    update: { orderedQty, qtyKantin, qtyPos, qtyWarehouse, snackQty, hrganotes, updatedAt: new Date() },
    create: {
      date: orderDate,
      mealSessionId,
      orderedQty,
      qtyKantin, qtyPos, qtyWarehouse, snackQty,
      hrganotes,
      status: "DRAFT",
      createdById: session.user.id,
    },
    include: { mealSession: true },
  });

  return NextResponse.json(order);
}
