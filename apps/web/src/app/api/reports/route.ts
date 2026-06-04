import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const from = fromParam ? new Date(fromParam) : new Date();
  from.setHours(0, 0, 0, 0);
  const to = toParam ? new Date(toParam) : new Date();
  to.setHours(23, 59, 59, 999);

  // Pengambilan karyawan/outsourcing
  const claims = await prisma.mealClaim.findMany({
    where: { date: { gte: from, lte: to } },
    include: {
      employee: { select: { employeeId: true, name: true, department: true, employeeType: true } },
      mealSession: { select: { name: true } },
    },
    orderBy: { claimedAt: "desc" },
  });

  // Pengambilan tamu
  const guests = await prisma.guestMeal.findMany({
    where: { date: { gte: from, lte: to }, isUsed: true },
    include: { mealSession: { select: { name: true } } },
    orderBy: { usedAt: "desc" },
  });

  // Pesanan catering (vs kedatangan hasil cek checker)
  const orders = await prisma.cateringOrder.findMany({
    where: { date: { gte: from, lte: to } },
    include: { mealSession: { select: { name: true } } },
    orderBy: { date: "desc" },
  });

  // Bentuk daftar pengambilan terpadu
  const pickups = [
    ...claims.map((c) => ({
      tanggal: c.date,
      jam: c.claimedAt,
      nik: c.employee.employeeId,
      nama: c.employee.name,
      tipe: c.employee.employeeType,
      departemen: c.employee.department,
      sesi: c.mealSession?.name ?? "-",
      pengambilanKe: c.sequence,
    })),
    ...guests.map((g) => ({
      tanggal: g.date,
      jam: g.usedAt ?? g.createdAt,
      nik: "-",
      nama: g.name,
      tipe: "TAMU",
      departemen: g.company ?? (g.picName ? `PIC: ${g.picName}` : "Tamu"),
      sesi: g.mealSession?.name ?? "-",
      pengambilanKe: 1,
    })),
  ].sort((a, b) => new Date(b.jam).getTime() - new Date(a.jam).getTime());

  return NextResponse.json({
    range: { from: from.toISOString(), to: to.toISOString() },
    pickups,
    orders: orders.map((o) => ({
      tanggal: o.date,
      sesi: o.mealSession.name,
      dipesan: o.orderedQty,
      dikonfirmasi: o.confirmedQty,
      diterima: o.deliveredQty,
      status: o.status,
      ayam: o.qtyAyam, ikan: o.qtyIkan, daging: o.qtyDaging, telur: o.qtyTelur, lainnya: o.qtyLainnya,
    })),
  });
}
