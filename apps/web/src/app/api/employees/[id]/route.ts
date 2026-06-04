import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/employees/[id]">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const body = await req.json();
  const { name, department, position, employeeType, entity, isActive } = body;
  const VALID_ENTITIES = ["GMI", "GID", "GAP", "TG"];
  const entityVal = entity !== undefined
    ? (VALID_ENTITIES.includes(String(entity).toUpperCase()) ? String(entity).toUpperCase() : "GMI")
    : undefined;

  const employee = await prisma.employee.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(department !== undefined && { department }),
      ...(position !== undefined && { position }),
      ...(employeeType !== undefined && { employeeType }),
      ...(entityVal !== undefined && { entity: entityVal }),
      ...(isActive !== undefined && { isActive }),
      updatedAt: new Date(),
    },
  });

  return NextResponse.json(employee);
}

export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<"/api/employees/[id]">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  await prisma.employee.update({ where: { id }, data: { isActive: false } });
  return NextResponse.json({ success: true });
}
