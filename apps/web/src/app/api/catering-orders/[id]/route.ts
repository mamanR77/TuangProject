import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/catering-orders/[id]">
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await req.json();
  const { action, confirmedQty, deliveredQty, vendorNotes, checkerNotes, orderedQty, hrganotes,
          lainnyaLabel, recvDetail, qtyKantin, qtyPos, qtyWarehouse, snackQty, recvSnack } = body;
  const role = session.user.role;

  const existing = await prisma.cateringOrder.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  let update: Record<string, unknown> = { updatedAt: new Date() };

  switch (action) {
    case "SEND":
      if (!["SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      update = { ...update, status: "SENT" };
      if (orderedQty != null) update.orderedQty = orderedQty;
      if (hrganotes != null) update.hrganotes = hrganotes;
      break;

    case "UNFINALIZE":
      if (!["SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (existing.status !== "SENT") return NextResponse.json({ error: "Hanya pesanan yang difinalisasi (belum diverifikasi) yang bisa dibatalkan" }, { status: 400 });
      update = { ...update, status: "DRAFT" };
      break;

    case "EDIT_ORDER": {
      if (!["SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (hrganotes != null) update.hrganotes = hrganotes;
      if (snackQty != null) update.snackQty = Number(snackQty) || 0;
      // Jika lokasi dikirim, orderedQty = jumlah lokasi
      if (qtyKantin != null || qtyPos != null || qtyWarehouse != null) {
        const k = Number(qtyKantin) || 0, p = Number(qtyPos) || 0, w = Number(qtyWarehouse) || 0;
        update.qtyKantin = k; update.qtyPos = p; update.qtyWarehouse = w;
        update.orderedQty = k + p + w;
      } else if (orderedQty != null) {
        update.orderedQty = orderedQty;
      }
      // Setiap edit angka → otomatis butuh verifikasi ulang
      update.status = "SENT";
      // Jika sebelumnya sudah diverifikasi: kembalikan ke antrian cek, TAPI
      // pertahankan input pengecekan sebelumnya sebagai history (form checker prefill, tidak blank)
      if (existing.status === "VERIFIED") {
        update.verifiedById = null;
        update.verifiedAt = null;
      }
      break;
    }

    case "CONFIRM":
      if (!["VENDOR", "SUPER_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (!["SENT"].includes(existing.status)) return NextResponse.json({ error: "Order belum dikirim ke vendor" }, { status: 400 });
      update = {
        ...update,
        status: "CONFIRMED",
        confirmedQty: confirmedQty ?? existing.orderedQty,
        vendorNotes: vendorNotes ?? existing.vendorNotes,
        confirmedById: session.user.id,
        confirmedAt: new Date(),
      };
      break;

    case "DELIVER":
      if (!["VENDOR", "SUPER_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (!["CONFIRMED"].includes(existing.status)) return NextResponse.json({ error: "Harus konfirmasi penerimaan dulu" }, { status: 400 });
      update = {
        ...update,
        status: "DELIVERED",
        deliveredQty: deliveredQty ?? existing.confirmedQty,
        vendorNotes: vendorNotes ?? existing.vendorNotes,
        deliveredById: session.user.id,
        deliveredAt: new Date(),
      };
      break;

    case "VERIFY": {
      if (!["CHECKER", "SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      // Checker verifikasi setelah pesanan difinalisasi (SENT) / alur lama vendor (CONFIRMED/DELIVERED).
      // VERIFIED juga diizinkan → untuk edit/koreksi hasil verifikasi yang salah input.
      if (!["SENT", "CONFIRMED", "DELIVERED", "VERIFIED"].includes(existing.status)) {
        return NextResponse.json({ error: "Pesanan belum difinalisasi" }, { status: 400 });
      }
      // Matriks DITERIMA: recvDetail = { kantin:{ayam,ikan,daging,telur,lainnya}, pos:{...}, warehouse:{...} }
      const MENUS = ["ayam", "ikan", "daging", "telur", "lainnya"] as const;
      const LOCS = ["kantin", "pos", "warehouse"] as const;
      const detail = (recvDetail ?? {}) as Record<string, Record<string, unknown>>;
      const num = (locKey: string, m: string) => Number(detail?.[locKey]?.[m]) || 0;

      const locSubtotal: Record<string, number> = { kantin: 0, pos: 0, warehouse: 0 };
      const menuTotal: Record<string, number> = { ayam: 0, ikan: 0, daging: 0, telur: 0, lainnya: 0 };
      for (const l of LOCS) for (const m of MENUS) {
        const v = num(l, m);
        locSubtotal[l] += v;
        menuTotal[m] += v;
      }
      const totalDatang = locSubtotal.kantin + locSubtotal.pos + locSubtotal.warehouse;

      update = {
        ...update,
        status: "VERIFIED",
        recvKantin: locSubtotal.kantin, recvPos: locSubtotal.pos, recvWarehouse: locSubtotal.warehouse,
        recvSnack: recvSnack != null ? Number(recvSnack) || 0 : existing.recvSnack,
        deliveredQty: totalDatang,
        // grand total per menu (across lokasi)
        qtyAyam: menuTotal.ayam, qtyIkan: menuTotal.ikan, qtyDaging: menuTotal.daging, qtyTelur: menuTotal.telur, qtyLainnya: menuTotal.lainnya,
        lainnyaLabel: lainnyaLabel ?? null,
        recvDetailJson: JSON.stringify(detail),
        checkerNotes: checkerNotes ?? existing.checkerNotes,
        verifiedById: session.user.id,
        verifiedAt: new Date(),
      };
      break;
    }

    default:
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const updated = await prisma.cateringOrder.update({
    where: { id },
    data: update,
    include: { mealSession: true },
  });

  return NextResponse.json(updated);
}
