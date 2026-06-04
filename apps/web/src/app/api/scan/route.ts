import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validateQRPayload } from "@/lib/qr";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { qrPayload, location, claimType: claimTypeRaw } = await req.json();
  const scanLocation = ["KANTIN", "POS", "WAREHOUSE"].includes(location) ? location : "KANTIN";
  const claimType = claimTypeRaw === "SNACK" ? "SNACK" : "MEAL";
  const jenisLabel = claimType === "SNACK" ? "Snack" : "Makan";

  // Hanya QR ber-HMAC yang diterima (input NIK manual dihapus — rawan fraud).
  let resolvedNik: string | null = null;
  {
    if (!qrPayload) return NextResponse.json({ error: "QR payload required" }, { status: 400 });

    const qrResult = validateQRPayload(qrPayload);
    if (!qrResult.valid) {
      return NextResponse.json({ success: false, status: "INVALID_QR", message: qrResult.reason });
    }

    // ── TAMU ──────────────────────────────────────────────────────────────
    if (qrResult.type === "GUEST") {
    const guest = await prisma.guestMeal.findUnique({
      where: { id: qrResult.guestId },
      include: { mealSession: true },
    });

    if (!guest) {
      return NextResponse.json({ success: false, status: "NOT_FOUND", message: "Data tamu tidak ditemukan" });
    }
    if (guest.isUsed) {
      const t = guest.usedAt
        ? new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(guest.usedAt)
        : "-";
      return NextResponse.json({
        success: false, status: "DOUBLE_CLAIM",
        message: `${guest.name} (Tamu) sudah ambil makan pukul ${t}`,
        person: { name: guest.name, type: "TAMU", company: guest.company },
      });
    }

    // Tamu bebas jam (konsisten dgn karyawan) — cukup valid hari ini & sekali pakai
    await prisma.guestMeal.update({
      where: { id: guest.id },
      data: { isUsed: true, usedAt: new Date() },
    });

    return NextResponse.json({
        success: true, status: "SUCCESS",
        message: `${guest.name} (Tamu) — catering berhasil dicatat`,
        person: { name: guest.name, type: "TAMU", company: guest.company, purpose: guest.purpose },
        claimedAt: new Date(),
      });
    }

    // Tipe EMPLOYEE — ambil NIK dari hasil validasi QR
    resolvedNik = qrResult.nik;
  }

  // ── KARYAWAN / OUTSOURCING ─────────────────────────────────────────────
  const nik = resolvedNik;
  if (!nik) {
    return NextResponse.json({ success: false, status: "INVALID_QR", message: "NIK tidak ditemukan" });
  }
  const employee = await prisma.employee.findUnique({
    where: { employeeId: nik },
    select: { id: true, employeeId: true, name: true, department: true, position: true, isActive: true, employeeType: true },
  });

  if (!employee || !employee.isActive) {
    return NextResponse.json({
      success: false, status: "NOT_FOUND",
      message: `NIK ${nik} tidak terdaftar atau tidak aktif`,
    });
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const now = new Date();

  // Auto-detect sesi makan: ambil sesi dengan jam MULAI terakhir yang sudah lewat (<= sekarang).
  // Pengambilan di luar jam makan ditarik ke sesi sebelumnya, sampai bertemu jam mulai sesi berikutnya.
  // Contoh (S1 10:00, S2 17:00, S3 23:00): scan 16:00 → S1; 22:00 → S2; 06:00/02:00 → S3 (kemarin).
  const nowHHMM = now.toTimeString().slice(0, 5);
  const sessions = await prisma.mealSession.findMany({ where: { isActive: true } });
  const sorted = [...sessions].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const alreadyStarted = sorted.filter((s) => s.startTime <= nowHHMM);

  let matchedSession: (typeof sorted)[number] | null = null;
  let wrapToYesterday = false;
  if (sorted.length > 0) {
    if (alreadyStarted.length > 0) {
      // sesi dengan startTime terbesar yang <= sekarang
      matchedSession = alreadyStarted[alreadyStarted.length - 1];
    } else {
      // sebelum jam mulai sesi paling awal → sesi terakhir hari sebelumnya (mis. shift malam)
      matchedSession = sorted[sorted.length - 1];
      wrapToYesterday = true;
    }
  }

  // Tanggal operasional: jika ditarik ke sesi kemarin (dini hari sebelum sesi pertama), pakai KEMARIN
  const operationalDate = new Date(today);
  if (wrapToYesterday) {
    operationalDate.setDate(operationalDate.getDate() - 1);
  }

  // Klaim karyawan pada tanggal operasional, per JENIS (makan/snack dihitung terpisah)
  const todayClaims = await prisma.mealClaim.findMany({
    where: { employeeId: employee.id, date: operationalDate, claimType },
    orderBy: { claimedAt: "desc" },
  });

  // Guard anti double-scan tak sengaja: tolak jika scan terakhir < 2 menit lalu
  const DEDUP_MS = 2 * 60 * 1000;
  if (todayClaims.length > 0) {
    const lastClaim = todayClaims[0];
    const diffMs = now.getTime() - new Date(lastClaim.claimedAt).getTime();
    if (diffMs < DEDUP_MS) {
      const t = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(lastClaim.claimedAt);
      return NextResponse.json({
        success: false, status: "TOO_SOON",
        message: `${employee.name} baru saja ambil ${jenisLabel.toLowerCase()} pukul ${t}. Tunggu beberapa menit jika memang ambil lagi.`,
        person: { name: employee.name, type: employee.employeeType, nik, department: employee.department },
      });
    }
  }

  const sequence = todayClaims.length + 1;

  const claim = await prisma.mealClaim.create({
    data: {
      employeeId: employee.id,
      mealSessionId: matchedSession?.id ?? null,
      date: operationalDate,
      claimedAt: now,
      scannedById: session.user.id,
      status: "SUCCESS",
      sequence,
      claimType,
      location: scanLocation,
    },
  });

  const sessionLabel = matchedSession ? matchedSession.name : "Catering";
  // Pengambilan ke-2+ tetap dicatat tapi ditandai sebagai peringatan untuk petugas
  const isRepeat = sequence > 1;

  return NextResponse.json({
    success: true,
    status: isRepeat ? "REPEAT" : "SUCCESS",
    message: isRepeat
      ? `${employee.name} — ${jenisLabel} ke-${sequence} hari ini (${sessionLabel})`
      : `${employee.name} — ${jenisLabel} (${sessionLabel}) berhasil dicatat`,
    sequence,
    person: { name: employee.name, type: employee.employeeType, nik, department: employee.department, position: employee.position },
    claimedAt: claim.claimedAt,
  });
}
