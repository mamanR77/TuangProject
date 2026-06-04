import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const PRICE_KEY = "cateringPricePerPortion";

// GET - ambil harga catering per porsi (Rp)
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const row = await prisma.appSetting.findUnique({ where: { key: PRICE_KEY } });
  const pricePerPortion = row ? Number(row.value) || 0 : 0;
  return NextResponse.json({ pricePerPortion, updatedAt: row?.updatedAt ?? null });
}

// PUT - set harga catering per porsi (Business Support / Super Admin)
export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const price = Math.max(0, Math.round(Number(body.pricePerPortion) || 0));

  const row = await prisma.appSetting.upsert({
    where: { key: PRICE_KEY },
    update: { value: String(price) },
    create: { key: PRICE_KEY, value: String(price) },
  });

  return NextResponse.json({ pricePerPortion: Number(row.value), updatedAt: row.updatedAt });
}
