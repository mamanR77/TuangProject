import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const shifts = await prisma.shift.findMany({
    include: { mealSessions: { include: { mealSession: true } } },
    orderBy: { startTime: "asc" },
  });
  return NextResponse.json(shifts);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { name, shiftType, startTime, endTime, mealSessionIds } = await req.json();
  if (!name || !shiftType || !startTime || !endTime) {
    return NextResponse.json({ error: "name, shiftType, startTime, endTime wajib diisi" }, { status: 400 });
  }

  const shift = await prisma.shift.create({
    data: {
      name, shiftType, startTime, endTime,
      ...(mealSessionIds?.length && {
        mealSessions: { create: (mealSessionIds as string[]).map((id: string) => ({ mealSessionId: id })) },
      }),
    },
    include: { mealSessions: { include: { mealSession: true } } },
  });

  return NextResponse.json(shift);
}
