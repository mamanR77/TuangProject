import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateQRPayload } from "@/lib/qr";

// GET — QR payload hari ini untuk karyawan (preview admin)
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/employees/[id]/qr">
) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    select: { employeeId: true },
  });
  if (!employee) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });

  const qrPayload = generateQRPayload(employee.employeeId);
  return NextResponse.json({ qrPayload });
}
