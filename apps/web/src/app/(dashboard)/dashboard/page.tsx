import { Fragment } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/utils";

async function getDashboardStats() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [totalEmployees, employeeClaimCount, guestUsedCount, todayRepeats, totalGuests] = await Promise.all([
    prisma.employee.count({ where: { isActive: true } }),
    prisma.mealClaim.count({
      where: { date: today },
    }),
    prisma.guestMeal.count({
      where: { date: today, isUsed: true },
    }),
    prisma.mealClaim.count({
      where: { date: today, sequence: { gt: 1 } },
    }),
    prisma.guestMeal.count({
      where: { date: today },
    }),
  ]);
  // Total pengambilan = klaim karyawan + tamu yang sudah scan
  const todayClaims = employeeClaimCount + guestUsedCount;

  // Klaim karyawan/outsourcing
  const employeeClaims = await prisma.mealClaim.findMany({
    where: { date: today },
    include: { employee: true, mealSession: true },
    orderBy: { claimedAt: "desc" },
  });

  // Pengambilan tamu (yang sudah scan hari ini)
  const guestClaims = await prisma.guestMeal.findMany({
    where: { date: today, isUsed: true },
    include: { mealSession: { select: { name: true } } },
    orderBy: { usedAt: "desc" },
  });

  // Pengambilan kolektif PIC di POS/Warehouse
  const bulkPickups = await prisma.bulkPickup.findMany({
    where: { date: today },
    include: { mealSession: { select: { name: true } } },
    orderBy: { claimedAt: "desc" },
  });

  // Gabung jadi satu feed aktivitas, urut by waktu terbaru
  type Activity = {
    id: string;
    name: string;
    type: string; // KARYAWAN | OUTSOURCING | TAMU
    detail: string;
    sessionName: string | null;
    at: Date;
    sequence: number;
    claimType: "MEAL" | "SNACK"; // jenis pengambilan
  };

  const activities: Activity[] = [
    ...employeeClaims.map((c) => ({
      id: c.id,
      name: c.employee.name,
      type: c.employee.employeeType,
      detail: `${c.employee.department} · NIK ${c.employee.employeeId}`,
      sessionName: c.mealSession?.name ?? null,
      at: c.claimedAt,
      sequence: c.sequence,
      claimType: (c.claimType === "SNACK" ? "SNACK" : "MEAL") as "MEAL" | "SNACK",
    })),
    ...guestClaims.map((g) => ({
      id: g.id,
      name: g.name,
      type: "TAMU",
      detail: g.company ?? (g.picName ? `PIC: ${g.picName}` : "Tamu"),
      sessionName: g.mealSession?.name ?? null,
      at: g.usedAt ?? g.createdAt,
      sequence: 1,
      claimType: "MEAL" as const,
    })),
    ...bulkPickups.map((b) => ({
      id: b.id,
      name: `${b.picName} (PIC)`,
      type: b.location === "WAREHOUSE" ? "WAREHOUSE" : "POS",
      detail: `Ambil kolektif ${b.qty} porsi · ${b.location === "WAREHOUSE" ? "Warehouse" : "Pos Security"}`,
      sessionName: b.mealSession?.name ?? null,
      at: b.claimedAt,
      sequence: 1,
      claimType: "MEAL" as const,
    })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  // ── Rekap Porsi per Sesi Hari Ini ──────────────────────────────────────
  const [orders, sessions] = await Promise.all([
    prisma.cateringOrder.findMany({ where: { date: today }, include: { mealSession: true } }),
    prisma.mealSession.findMany({ where: { isActive: true }, orderBy: { startTime: "asc" } }),
  ]);

  // Hitung jumlah diambil per sesi (total) + per lokasi. Makan & snack dipisah.
  const takenBySession: Record<string, number> = {};
  const snackTakenBySession: Record<string, number> = {};
  // takenLoc[sessionId] = { kantin, pos, warehouse }
  const takenLoc: Record<string, { kantin: number; pos: number; warehouse: number }> = {};
  const ensureLoc = (k: string) => (takenLoc[k] ??= { kantin: 0, pos: 0, warehouse: 0 });

  for (const c of employeeClaims) {
    const key = c.mealSessionId ?? "_none";
    if (c.claimType === "SNACK") {
      snackTakenBySession[key] = (snackTakenBySession[key] ?? 0) + 1;
      continue;
    }
    takenBySession[key] = (takenBySession[key] ?? 0) + 1;
    const l = ensureLoc(key);
    if (c.location === "POS") l.pos += 1;
    else if (c.location === "WAREHOUSE") l.warehouse += 1;
    else l.kantin += 1; // default KANTIN
  }
  for (const g of guestClaims) {
    const key = g.mealSessionId ?? "_none";
    takenBySession[key] = (takenBySession[key] ?? 0) + 1;
    ensureLoc(key).kantin += 1; // tamu dihitung di Kantin (self-service)
  }
  for (const b of bulkPickups) {
    const key = b.mealSessionId ?? "_none";
    takenBySession[key] = (takenBySession[key] ?? 0) + b.qty;
    const l = ensureLoc(key);
    if (b.location === "WAREHOUSE") l.warehouse += b.qty;
    else l.pos += b.qty;
  }

  // Susun rekap per sesi: gabungkan sesi yang punya order ATAU punya pengambilan
  const orderBySession: Record<string, typeof orders[number]> = {};
  for (const o of orders) orderBySession[o.mealSessionId] = o;

  const sessionRecap = sessions
    .map((s) => {
      const o = orderBySession[s.id];
      const received = o?.deliveredQty ?? null; // total kedatangan hasil cek checker
      return {
        id: s.id,
        name: s.name,
        time: `${s.startTime}–${s.endTime}`,
        ordered: o?.orderedQty ?? 0,
        orderStatus: o?.status ?? null,
        taken: takenBySession[s.id] ?? 0,
        received,
        // Snack (long-shift): dipesan, diambil, diterima
        snackOrdered: o?.snackQty ?? 0,
        snackTaken: snackTakenBySession[s.id] ?? 0,
        snackReceived: o?.recvSnack ?? null,
        // Dipesan per lokasi + Diambil per lokasi
        orderLoc: o ? { kantin: o.qtyKantin, pos: o.qtyPos, warehouse: o.qtyWarehouse } : null,
        takenLoc: takenLoc[s.id] ?? { kantin: 0, pos: 0, warehouse: 0 },
        // Rincian per lokasi: dipesan vs diterima (hasil cek checker)
        loc: o ? {
          kantin: { pesan: o.qtyKantin, terima: o.recvKantin },
          pos: { pesan: o.qtyPos, terima: o.recvPos },
          warehouse: { pesan: o.qtyWarehouse, terima: o.recvWarehouse },
        } : null,
        // Grand total per jenis menu (hasil cek checker)
        menu: o ? { ayam: o.qtyAyam ?? 0, ikan: o.qtyIkan ?? 0, daging: o.qtyDaging ?? 0, telur: o.qtyTelur ?? 0, lainnya: o.qtyLainnya ?? 0, lainnyaLabel: o.lainnyaLabel } : null,
      };
    })
    .filter((r) => r.ordered > 0 || r.taken > 0 || r.snackOrdered > 0 || r.snackTaken > 0)
    .map((r) => ({ ...r, balance: r.ordered - r.taken }));

  // Pengambilan tanpa sesi (di luar jam sesi manapun)
  const takenNoSession = takenBySession["_none"] ?? 0;
  const snackTakenNoSession = snackTakenBySession["_none"] ?? 0;
  const totalSnackOrdered = sessionRecap.reduce((s, r) => s + r.snackOrdered, 0);
  const totalSnackTaken = sessionRecap.reduce((s, r) => s + r.snackTaken, 0) + snackTakenNoSession;

  const totalOrdered = sessionRecap.reduce((s, r) => s + r.ordered, 0);
  const totalTaken = sessionRecap.reduce((s, r) => s + r.taken, 0) + takenNoSession;
  const totalBalance = totalOrdered - sessionRecap.reduce((s, r) => s + r.taken, 0);

  return {
    totalEmployees, todayClaims, todayRepeats, totalGuests, activities,
    sessionRecap, takenNoSession, totalOrdered, totalTaken, totalBalance,
    totalSnackOrdered, totalSnackTaken, snackTakenNoSession,
  };
}

export default async function DashboardPage() {
  const session = await auth();
  const stats = await getDashboardStats();

  const cards = [
    {
      label: "Total Karyawan Aktif",
      value: stats.totalEmployees,
      color: "bg-blue-500",
      icon: (
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
    {
      label: "Pengambilan Hari Ini",
      value: stats.todayClaims,
      color: "bg-green-500",
      icon: (
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: "Ambil Ulang (>1x)",
      value: stats.todayRepeats,
      color: "bg-amber-500",
      icon: (
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
    },
    {
      label: "Tamu Hari Ini",
      value: stats.totalGuests,
      color: "bg-purple-500",
      icon: (
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
    },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          Selamat datang, {session?.user.name}
        </h1>
        <p className="text-sm text-gray-500 mt-1">{formatDate(new Date())}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-xl shadow-sm p-5 flex items-center gap-4">
            <div className={`${card.color} w-12 h-12 rounded-xl flex items-center justify-center shrink-0`}>
              {card.icon}
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{card.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{card.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Rekap Porsi per Sesi Hari Ini */}
      <div className="bg-white rounded-xl shadow-sm mb-6">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">Rekap Porsi Hari Ini</h2>
            <p className="text-[11px] text-gray-400 mt-0.5">Lokasi: K = Kantin 2nd Fl · P = Pos Security · W = Warehouse</p>
          </div>
          <span className="text-sm font-bold text-indigo-600">Total Pesanan: {stats.totalOrdered} porsi{stats.totalSnackOrdered > 0 ? <span className="text-amber-600"> + {stats.totalSnackOrdered} snack</span> : null}</span>
        </div>
        {stats.sessionRecap.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-400">
            Belum ada pesanan catering hari ini. Buat di menu <strong>Pesanan Catering</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Sesi</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center">Dipesan</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center">Diambil</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center">Sisa</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center">Status</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center">Status Cek</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-1/5">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {stats.sessionRecap.map((r) => {
                  const pct = r.ordered > 0 ? Math.min(100, Math.round((r.taken / r.ordered) * 100)) : 0;
                  const over = r.taken > r.ordered;
                  const areas = [
                    { label: "Kantin 2nd Fl", pesan: r.orderLoc?.kantin ?? 0, ambil: r.takenLoc.kantin },
                    { label: "Pos Security", pesan: r.orderLoc?.pos ?? 0, ambil: r.takenLoc.pos },
                    { label: "Warehouse", pesan: r.orderLoc?.warehouse ?? 0, ambil: r.takenLoc.warehouse },
                  ];
                  return (
                    <Fragment key={r.id}>
                      {/* Baris sesi = total 3 area */}
                      <tr className="bg-gray-50/60">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-gray-900">{r.name}</p>
                          <p className="text-xs text-gray-400">{r.time}</p>
                        </td>
                        <td className="px-5 py-3 text-center font-bold text-gray-900">{r.ordered}</td>
                        <td className="px-5 py-3 text-center font-bold text-green-600">{r.taken}</td>
                        <td className={`px-5 py-3 text-center font-bold ${over ? "text-red-600" : r.balance === 0 ? "text-gray-400" : "text-indigo-600"}`}>
                          {over ? `+${r.taken - r.ordered}` : r.balance}
                        </td>
                        <td className="px-5 py-3 text-center">
                          {r.ordered === 0 && r.taken === 0 ? (
                            <span className="text-xs text-gray-300">—</span>
                          ) : r.taken === r.ordered ? (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">OK</span>
                          ) : r.taken < r.ordered ? (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">LEBIH</span>
                          ) : (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">KURANG</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-center">
                          {r.orderStatus === "VERIFIED" ? (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">✓ Terverifikasi</span>
                          ) : r.ordered > 0 ? (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">Belum Dicek</span>
                          ) : (
                            <span className="text-xs text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                              <div className={`h-2 rounded-full ${over ? "bg-red-500" : "bg-green-500"}`} style={{ width: `${over ? 100 : pct}%` }} />
                            </div>
                            <span className="text-xs text-gray-400 w-9 text-right">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                      {/* Sub-baris per area */}
                      {areas.map((a) => {
                        const sisa = a.pesan - a.ambil;
                        return (
                          <tr key={r.id + a.label} className="text-sm">
                            <td className="pl-10 pr-5 py-1.5 text-gray-500">↳ {a.label}</td>
                            <td className="px-5 py-1.5 text-center text-gray-700">{a.pesan}</td>
                            <td className="px-5 py-1.5 text-center text-green-600">{a.ambil}</td>
                            <td className={`px-5 py-1.5 text-center ${sisa < 0 ? "text-red-600" : sisa === 0 ? "text-gray-400" : "text-indigo-500"}`}>
                              {sisa < 0 ? `+${-sisa}` : sisa}
                            </td>
                            <td className="px-5 py-1.5 text-center">
                              {a.pesan === 0 && a.ambil === 0 ? (
                                <span className="text-[11px] text-gray-300">—</span>
                              ) : a.ambil === a.pesan ? (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">OK</span>
                              ) : a.ambil < a.pesan ? (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">LEBIH</span>
                              ) : (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">KURANG</span>
                              )}
                            </td>
                            <td className="px-5 py-1.5"></td>
                            <td className="px-5 py-1.5"></td>
                          </tr>
                        );
                      })}
                      {/* Sub-baris Snack (long-shift) — tampil di semua shift bila ada snack hari ini */}
                      {(stats.totalSnackOrdered > 0 || stats.totalSnackTaken > 0) && (() => {
                        const sisa = r.snackOrdered - r.snackTaken;
                        return (
                          <tr className="text-sm bg-amber-50/40">
                            <td className="pl-10 pr-5 py-1.5 text-amber-600 font-medium">↳ Snack</td>
                            <td className="px-5 py-1.5 text-center text-amber-700 font-semibold">{r.snackOrdered}</td>
                            <td className="px-5 py-1.5 text-center text-amber-600">{r.snackTaken}</td>
                            <td className={`px-5 py-1.5 text-center ${sisa < 0 ? "text-red-600" : sisa === 0 ? "text-gray-400" : "text-amber-600"}`}>
                              {sisa < 0 ? `+${-sisa}` : sisa}
                            </td>
                            <td className="px-5 py-1.5 text-center">
                              {r.snackOrdered === 0 && r.snackTaken === 0 ? (
                                <span className="text-[11px] text-gray-300">—</span>
                              ) : r.snackTaken === r.snackOrdered ? (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">OK</span>
                              ) : r.snackTaken < r.snackOrdered ? (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">LEBIH</span>
                              ) : (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">KURANG</span>
                              )}
                            </td>
                            <td className="px-5 py-1.5 text-center">
                              {r.snackReceived != null ? (
                                <span className="text-[11px] text-gray-500">diterima {r.snackReceived}</span>
                              ) : <span className="text-[11px] text-gray-300">—</span>}
                            </td>
                            <td className="px-5 py-1.5"></td>
                          </tr>
                        );
                      })()}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50 font-bold border-t-2 border-gray-200">
                  <td className="px-5 py-3 text-gray-900">TOTAL</td>
                  <td className="px-5 py-3 text-center text-gray-900">{stats.totalOrdered}</td>
                  <td className="px-5 py-3 text-center text-green-600">{stats.totalTaken}</td>
                  <td className={`px-5 py-3 text-center ${stats.totalBalance < 0 ? "text-red-600" : "text-indigo-600"}`}>{stats.totalBalance}</td>
                  <td className="px-5 py-3 text-center">
                    {stats.totalTaken === stats.totalOrdered ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">OK</span>
                    ) : stats.totalTaken < stats.totalOrdered ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">LEBIH</span>
                    ) : (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">KURANG</span>
                    )}
                  </td>
                  <td className="px-5 py-3"></td>
                  <td className="px-5 py-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {stats.takenNoSession > 0 && (
          <div className="px-5 py-3 border-t border-gray-100 bg-amber-50">
            <p className="text-xs text-amber-700">
              <strong>{stats.takenNoSession} pengambilan</strong> di luar jam sesi manapun (tidak terhitung ke sesi di atas).
            </p>
          </div>
        )}
      </div>

      {/* Hasil Pengecekan Penerimaan oleh Checker */}
      <div className="bg-white rounded-xl shadow-sm mb-6">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Hasil Pengecekan Penerimaan (Checker)</h2>
          <p className="text-xs text-gray-400 mt-0.5">Rincian kedatangan per jenis menu vs jumlah pesanan</p>
        </div>
        <div className="divide-y divide-gray-50">
          {stats.sessionRecap.filter((r) => r.ordered > 0 || r.snackOrdered > 0).length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-400">Belum ada pesanan untuk dicek</div>
          ) : (
            stats.sessionRecap.filter((r) => r.ordered > 0 || r.snackOrdered > 0).map((r) => {
              const checked = r.orderStatus === "VERIFIED" && r.received != null;
              const diff = checked ? (r.received as number) - r.ordered : 0;
              return (
                <div key={r.id} className="px-5 py-4">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-semibold text-gray-900">{r.name}</span>
                      <span className="text-xs text-gray-400 ml-2">{r.time}</span>
                    </div>
                    {!checked ? (
                      <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">Belum Dicek Checker</span>
                    ) : diff === 0 ? (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-green-100 text-green-700">✓ PAS — {r.received} = pesanan {r.ordered}</span>
                    ) : diff < 0 ? (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-700">KURANG {Math.abs(diff)} — datang {r.received} dari {r.ordered}</span>
                    ) : (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">LEBIH {diff} — datang {r.received} dari {r.ordered}</span>
                    )}
                  </div>
                  {checked && r.loc ? (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {([["Kantin 2nd Fl", r.loc.kantin],["Pos Security", r.loc.pos],["Warehouse", r.loc.warehouse]] as const).map(([label, v]) => {
                          const terima = v.terima ?? 0;
                          const d = terima - v.pesan;
                          return (
                            <div key={label} className="bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
                              <p className="text-[11px] text-gray-400">{label}</p>
                              <p className="text-sm font-bold text-gray-900">
                                {terima} <span className="text-xs font-normal text-gray-400">/ {v.pesan}</span>
                                {d !== 0 && <span className={`ml-1 text-xs font-semibold ${d < 0 ? "text-red-600" : "text-blue-600"}`}>({d > 0 ? "+" : ""}{d})</span>}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                      {r.menu && (r.menu.ayam + r.menu.ikan + r.menu.daging + r.menu.telur + r.menu.lainnya) > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <span className="text-[11px] text-gray-400 self-center">Jenis:</span>
                          {r.menu.ayam > 0 && <span className="text-[11px] px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full">Ayam {r.menu.ayam}</span>}
                          {r.menu.ikan > 0 && <span className="text-[11px] px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full">Ikan {r.menu.ikan}</span>}
                          {r.menu.daging > 0 && <span className="text-[11px] px-2 py-0.5 bg-red-50 text-red-700 rounded-full">Daging {r.menu.daging}</span>}
                          {r.menu.telur > 0 && <span className="text-[11px] px-2 py-0.5 bg-yellow-50 text-yellow-700 rounded-full">Telur {r.menu.telur}</span>}
                          {r.menu.lainnya > 0 && <span className="text-[11px] px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">{r.menu.lainnyaLabel || "Lainnya"} {r.menu.lainnya}</span>}
                        </div>
                      )}
                      {r.snackOrdered > 0 && (() => {
                        const sr = r.snackReceived ?? 0;
                        const d = sr - r.snackOrdered;
                        return (
                          <div className="mt-2">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${d === 0 ? "bg-green-100 text-green-700" : d < 0 ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}>
                              Snack: diterima {sr} / dipesan {r.snackOrdered}{d !== 0 ? ` (${d > 0 ? "+" : ""}${d})` : ""}
                            </span>
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <p className="text-xs text-gray-400">
                      Dipesan {r.ordered} porsi{r.snackOrdered > 0 ? ` + ${r.snackOrdered} snack` : ""} — menunggu checker mengecek kedatangan
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Aktivitas Pengambilan Catering Hari Ini</h2>
          <span className="text-xs text-gray-400">{stats.activities.length} pengambilan</span>
        </div>
        <div className="divide-y divide-gray-50 max-h-[480px] overflow-y-auto">
          {stats.activities.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              Belum ada aktivitas hari ini
            </div>
          ) : (
            stats.activities.map((act) => {
              const typeBadge =
                act.type === "TAMU" ? "bg-green-100 text-green-700" :
                act.type === "OUTSOURCING" ? "bg-purple-100 text-purple-700" :
                act.type === "POS" ? "bg-amber-100 text-amber-700" :
                act.type === "WAREHOUSE" ? "bg-orange-100 text-orange-700" :
                "bg-blue-100 text-blue-700";
              const typeLabel =
                act.type === "TAMU" ? "Tamu" :
                act.type === "OUTSOURCING" ? "Outsourcing" :
                act.type === "POS" ? "Kolektif POS" :
                act.type === "WAREHOUSE" ? "Kolektif WH" : "Karyawan";
              return (
                <div key={act.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-semibold text-gray-500 tabular-nums shrink-0">
                      {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(act.at))}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{act.name}</p>
                      <p className="text-xs text-gray-500 truncate">
                        {act.detail}{act.sessionName ? ` • ${act.sessionName}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${act.claimType === "SNACK" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                      {act.claimType === "SNACK" ? "Snack" : "Makan"}
                    </span>
                    {act.sequence > 1 && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                        ke-{act.sequence}
                      </span>
                    )}
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${typeBadge}`}>
                      {typeLabel}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
