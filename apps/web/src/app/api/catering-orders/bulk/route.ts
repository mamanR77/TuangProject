import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RowInput = {
  date: string;
  mealSessionId: string;
  qtyKantin?: number;
  qtyPos?: number;
  qtyWarehouse?: number;
  snackQty?: number;
};

// Bulk create/update pesanan (untuk pemesanan mingguan)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { rows } = (await req.json()) as { rows: RowInput[] };
  if (!Array.isArray(rows)) {
    return NextResponse.json({ error: "Format tidak valid" }, { status: 400 });
  }

  let saved = 0;
  for (const r of rows) {
    const qtyKantin = Number(r.qtyKantin) || 0;
    const qtyPos = Number(r.qtyPos) || 0;
    const qtyWarehouse = Number(r.qtyWarehouse) || 0;
    const snackQty = Number(r.snackQty) || 0;
    const orderedQty = qtyKantin + qtyPos + qtyWarehouse;
    if (!r.date || !r.mealSessionId || (orderedQty <= 0 && snackQty <= 0)) continue; // lewati baris kosong

    const orderDate = new Date(r.date);
    orderDate.setHours(0, 0, 0, 0);

    // Jangan timpa order yang sudah diverifikasi checker (DRAFT & SENT masih boleh diedit)
    const existing = await prisma.cateringOrder.findUnique({
      where: { date_mealSessionId: { date: orderDate, mealSessionId: r.mealSessionId } },
    });
    if (existing && existing.status === "VERIFIED") continue;

    await prisma.cateringOrder.upsert({
      where: { date_mealSessionId: { date: orderDate, mealSessionId: r.mealSessionId } },
      update: { orderedQty, qtyKantin, qtyPos, qtyWarehouse, snackQty, updatedAt: new Date() },
      create: {
        date: orderDate,
        mealSessionId: r.mealSessionId,
        orderedQty, qtyKantin, qtyPos, qtyWarehouse, snackQty,
        status: "DRAFT",
        createdById: session.user.id,
      },
    });
    saved++;
  }

  return NextResponse.json({ success: true, saved });
}
