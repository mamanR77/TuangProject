import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// POST - assign karyawan ke shift untuk tanggal tertentu
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { employeeIds, shiftId, date } = await req.json();
  if (!employeeIds?.length || !shiftId || !date) {
    return NextResponse.json({ error: "employeeIds, shiftId, date wajib diisi" }, { status: 400 });
  }

  const assignDate = new Date(date);
  assignDate.setHours(0, 0, 0, 0);

  let created = 0;
  let updated = 0;

  for (const employeeId of employeeIds as string[]) {
    const existing = await prisma.shiftAssignment.findUnique({
      where: { employeeId_date: { employeeId, date: assignDate } },
    });

    if (existing) {
      await prisma.shiftAssignment.update({
        where: { employeeId_date: { employeeId, date: assignDate } },
        data: { shiftId },
      });
      updated++;
    } else {
      await prisma.shiftAssignment.create({
        data: { employeeId, shiftId, date: assignDate },
      });
      created++;
    }
  }

  return NextResponse.json({ success: true, created, updated });
}

// DELETE - hapus assignment karyawan dari tanggal tertentu
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session || !["SUPER_ADMIN", "BS_ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { employeeId, date } = await req.json();
  const assignDate = new Date(date);
  assignDate.setHours(0, 0, 0, 0);

  await prisma.shiftAssignment.deleteMany({
    where: { employeeId, date: assignDate },
  });

  return NextResponse.json({ success: true });
}

// GET - lihat assignment per tanggal
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const date = dateParam ? new Date(dateParam) : new Date();
  date.setHours(0, 0, 0, 0);

  const assignments = await prisma.shiftAssignment.findMany({
    where: { date },
    include: {
      employee: { select: { id: true, employeeId: true, name: true, department: true, employeeType: true } },
      shift: true,
    },
    orderBy: { shift: { startTime: "asc" } },
  });

  return NextResponse.json(assignments);
}
