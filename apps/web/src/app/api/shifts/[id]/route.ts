import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/shifts/[id]">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const { name, shiftType, startTime, endTime, isActive, mealSessionIds } = await req.json();

  const shift = await prisma.shift.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(shiftType !== undefined && { shiftType }),
      ...(startTime !== undefined && { startTime }),
      ...(endTime !== undefined && { endTime }),
      ...(isActive !== undefined && { isActive }),
      ...(mealSessionIds !== undefined && {
        mealSessions: {
          deleteMany: {},
          create: (mealSessionIds as string[]).map((mid: string) => ({ mealSessionId: mid })),
        },
      }),
    },
    include: { mealSessions: { include: { mealSession: true } } },
  });

  return NextResponse.json(shift);
}
