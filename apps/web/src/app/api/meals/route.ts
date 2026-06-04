import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const sessions = await prisma.mealSession.findMany({
    where: { isActive: true },
    orderBy: { startTime: "asc" },
  });
  return NextResponse.json(sessions);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { name, startTime, endTime } = await req.json();
  if (!name || !startTime || !endTime) {
    return NextResponse.json({ error: "name, startTime, endTime wajib diisi" }, { status: 400 });
  }

  const mealSession = await prisma.mealSession.create({
    data: { name, startTime, endTime },
  });

  return NextResponse.json(mealSession);
}
