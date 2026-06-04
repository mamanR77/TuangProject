"use client";

import { useEffect, useState } from "react";

type GateCheck = {
  id: string;
  totalQty: number;
  arrivedAt: string;
  mealSessionId: string | null;
  driverName: string | null;
  vehicleInfo: string | null;
  notes: string | null;
  mealSession: { name: string } | null;
};

type CateringOrder = {
  id: string;
  date: string;
  mealSessionId: string;
  mealSession: { name: string; startTime: string; endTime: string };
  orderedQty: number;
  confirmedQty: number | null;
  deliveredQty: number | null;
  qtyAyam: number | null;
  qtyIkan: number | null;
  qtyDaging: number | null;
  qtyTelur: number | null;
  qtyLainnya: number | null;
  lainnyaLabel: string | null;
  qtyKantin: number;
  qtyPos: number;
  qtyWarehouse: number;
  snackQty: number;
  recvKantin: number | null;
  recvPos: number | null;
  recvWarehouse: number | null;
  recvSnack: number | null;
  recvDetailJson: string | null;
  status: string;
  hrganotes: string | null;
  vendorNotes: string | null;
  checkerNotes: string | null;
  confirmedAt: string | null;
  deliveredAt: string | null;
  verifiedAt: string | null;
};

const BADGE: Record<string, string> = {
  DRAFT:     "bg-gray-100 text-gray-500",
  SENT:      "bg-blue-100 text-blue-700",
  CONFIRMED: "bg-yellow-100 text-yellow-700",
  DELIVERED: "bg-orange-100 text-orange-700",
  VERIFIED:  "bg-green-100 text-green-700",
};
const BADGE_LABEL: Record<string, string> = {
  DRAFT: "Draft", SENT: "Difinalisasi — siap dicek", CONFIRMED: "Dikonfirmasi",
  DELIVERED: "Sudah Dikirim", VERIFIED: "Terverifikasi",
};

function DiffBadge({ a, b, label }: { a: number; b: number | null; label: string }) {
  if (b == null) return <span className="text-xs text-gray-300">-</span>;
  const diff = b - a;
  return (
    <div className="text-center">
      <p className={`text-xl font-bold ${diff !== 0 ? "text-red-600" : "text-green-600"}`}>{b}</p>
      {diff !== 0 && (
        <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${diff > 0 ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
          {diff > 0 ? "+" : ""}{diff}
        </span>
      )}
      <p className="text-xs text-gray-400 mt-0.5">{label}</p>
    </div>
  );
}

export default function CheckerPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [orders, setOrders] = useState<CateringOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [checkerNote, setCheckerNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [gateChecks, setGateChecks] = useState<GateCheck[]>([]);
  // Matriks DITERIMA: matrix[lokasi][menu] = string angka
  const MENUS = [
    { key: "ayam", label: "Ayam" }, { key: "ikan", label: "Ikan" },
    { key: "daging", label: "Daging" }, { key: "telur", label: "Telur" }, { key: "lainnya", label: "Lainnya" },
  ] as const;
  const LOCS = [
    { key: "kantin", label: "Kantin 2nd Fl", ordered: "qtyKantin" as const },
    { key: "pos", label: "Pos Security", ordered: "qtyPos" as const },
    { key: "warehouse", label: "Warehouse", ordered: "qtyWarehouse" as const },
  ] as const;
  type Matrix = Record<string, Record<string, string>>;
  const emptyMatrix = (): Matrix => ({
    kantin: { ayam: "", ikan: "", daging: "", telur: "", lainnya: "" },
    pos: { ayam: "", ikan: "", daging: "", telur: "", lainnya: "" },
    warehouse: { ayam: "", ikan: "", daging: "", telur: "", lainnya: "" },
  });
  const [matrix, setMatrix] = useState<Matrix>(emptyMatrix());
  const [lainnyaLabel, setLainnyaLabel] = useState("");
  const [snackRecv, setSnackRecv] = useState("");
  const cellNum = (l: string, m: string) => parseInt(matrix[l]?.[m] ?? "") || 0;
  const locSubtotal = (l: string) => MENUS.reduce((s, m) => s + cellNum(l, m.key), 0);
  const menuTotal = (m: string) => LOCS.reduce((s, l) => s + cellNum(l.key, m), 0);
  const grandTotal = LOCS.reduce((s, l) => s + locSubtotal(l.key), 0);

  async function fetchOrders() {
    setLoading(true);
    try {
      const res = await fetch(`/api/catering-orders?date=${date}`);
      if (!res.ok) { setOrders([]); return; }
      const text = await res.text();
      if (!text) { setOrders([]); return; }
      const data = JSON.parse(text);
      const sorted = Array.isArray(data)
        ? data.sort((a: CateringOrder, b: CateringOrder) => a.mealSession.startTime.localeCompare(b.mealSession.startTime))
        : [];
      setOrders(sorted);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }

  async function fetchGateChecks() {
    try {
      const res = await fetch(`/api/gate-check?date=${date}`);
      const t = await res.text();
      setGateChecks(res.ok && t ? JSON.parse(t) : []);
    } catch { setGateChecks([]); }
  }

  useEffect(() => { fetchOrders(); fetchGateChecks(); }, [date]);

  function openVerify(o: CateringOrder) {
    setVerifyId(o.id);
    setCheckerNote("");
    setLainnyaLabel(o.lainnyaLabel ?? "");
    setSnackRecv(o.recvSnack != null ? String(o.recvSnack) : "");
    // Muat matriks tersimpan jika ada, else kosong
    if (o.recvDetailJson) {
      try {
        const parsed = JSON.parse(o.recvDetailJson) as Record<string, Record<string, number>>;
        const m = emptyMatrix();
        for (const l of LOCS) for (const me of MENUS) {
          const v = parsed?.[l.key]?.[me.key];
          m[l.key][me.key] = v != null ? String(v) : "";
        }
        setMatrix(m);
      } catch { setMatrix(emptyMatrix()); }
    } else {
      setMatrix(emptyMatrix());
    }
  }

  function setCell(l: string, m: string, val: string) {
    setMatrix((prev) => ({ ...prev, [l]: { ...prev[l], [m]: val.replace(/\D/g, "") } }));
  }

  async function verify(orderId: string) {
    setSaving(true);
    const recvDetail: Record<string, Record<string, number>> = {};
    for (const l of LOCS) {
      recvDetail[l.key] = {};
      for (const me of MENUS) recvDetail[l.key][me.key] = cellNum(l.key, me.key);
    }
    await fetch(`/api/catering-orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "VERIFY", checkerNotes: checkerNote, recvDetail, lainnyaLabel: lainnyaLabel || null, recvSnack: parseInt(snackRecv) || 0 }),
    });
    setVerifyId(null);
    setCheckerNote("");
    setMatrix(emptyMatrix());
    setLainnyaLabel("");
    setSnackRecv("");
    await fetchOrders();
    setSaving(false);
  }

  const today = new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  // Order yang perlu dicek checker = sudah difinalisasi Business Support tapi belum diverifikasi
  // (SENT = alur internal langsung; CONFIRMED/DELIVERED = sisa alur lama vendor)
  const needCheck = orders.filter((o) => ["SENT", "CONFIRMED", "DELIVERED"].includes(o.status));
  const verified = orders.filter((o) => o.status === "VERIFIED");
  const discrepancies = [...needCheck, ...verified].filter((o) => {
    const deliveredOk = o.deliveredQty != null && o.deliveredQty !== o.orderedQty;
    const confirmedOk = o.confirmedQty != null && o.confirmedQty !== o.orderedQty;
    return deliveredOk || confirmedOk;
  });

  const totalOrdered = orders.reduce((s, o) => s + o.orderedQty, 0);
  const totalVerified = verified.reduce((s, o) => s + (o.deliveredQty ?? o.orderedQty), 0);

  // Kedatangan gerbang (Security) — langkah antara Pesanan BS dan Verifikasi Checker
  const securityGrand = gateChecks.reduce((s, g) => s + g.totalQty, 0);
  const securityBySession: Record<string, number> = {};
  let securityGeneral = 0; // catatan security tanpa sesi tertentu
  for (const g of gateChecks) {
    if (g.mealSessionId) securityBySession[g.mealSessionId] = (securityBySession[g.mealSessionId] ?? 0) + g.totalQty;
    else securityGeneral += g.totalQty;
  }
  const securityForOrder = (o: CateringOrder) => securityBySession[o.mealSessionId] ?? 0;
  // Sesi yang sudah dicek security di gerbang
  const securitySessions = new Set(gateChecks.map((g) => g.mealSessionId).filter(Boolean) as string[]);
  const securityChecked = (o: CateringOrder) => securitySessions.has(o.mealSessionId);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Verifikasi Pesanan</h1>
          <p className="text-sm text-gray-500 mt-1">{today}</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className={`rounded-xl p-4 shadow-sm ${needCheck.length > 0 ? "bg-amber-50 border border-amber-200" : "bg-white"}`}>
          <p className={`text-2xl font-bold ${needCheck.length > 0 ? "text-amber-600" : "text-gray-900"}`}>{needCheck.length}</p>
          <p className="text-xs text-gray-500">Belum Dicek</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <p className="text-2xl font-bold text-blue-700">{totalOrdered}</p>
          <p className="text-xs text-gray-500">Total Dipesan</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <p className="text-2xl font-bold text-green-600">{totalVerified}</p>
          <p className="text-xs text-gray-500">Total Terverifikasi</p>
        </div>
        <div className={`rounded-xl p-4 shadow-sm ${discrepancies.length > 0 ? "bg-red-50 border border-red-200" : "bg-white"}`}>
          <p className={`text-2xl font-bold ${discrepancies.length > 0 ? "text-red-600" : "text-gray-900"}`}>
            {discrepancies.length}
          </p>
          <p className="text-xs text-gray-500">Selisih Ditemukan</p>
        </div>
      </div>

      {/* Alur & Kedatangan Gerbang (Security) */}
      <div className={`rounded-xl p-4 mb-6 border ${gateChecks.length > 0 ? "bg-slate-50 border-slate-200" : "bg-amber-50 border-amber-200"}`}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <p className="text-sm font-semibold text-slate-700">Kedatangan Gerbang (Security)</p>
          </div>
          {gateChecks.length > 0 ? (
            <span className="text-sm text-slate-600">{gateChecks.length} kali datang · total <strong className="text-slate-900">{securityGrand}</strong> porsi masuk gerbang</span>
          ) : (
            <span className="text-sm text-amber-700">Belum ada catatan kedatangan dari Security untuk tanggal ini</span>
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-1.5">Alur: Pesanan Business Support → Pengecekan Security (gerbang) → Verifikasi Checker</p>
        {(Object.keys(securityBySession).length > 0 || securityGeneral > 0) && (
          <div className="flex flex-wrap gap-2 mt-2">
            {orders.filter((o) => securityBySession[o.mealSessionId]).map((o) => (
              <span key={o.id} className="text-xs px-2 py-0.5 bg-white border border-slate-200 text-slate-700 rounded-full">
                {o.mealSession.name}: {securityBySession[o.mealSessionId]} porsi
              </span>
            ))}
            {securityGeneral > 0 && (
              <span className="text-xs px-2 py-0.5 bg-white border border-slate-200 text-slate-500 rounded-full">Tanpa sesi: {securityGeneral} porsi</span>
            )}
          </div>
        )}
      </div>

      {/* Discrepancy Alert */}
      {discrepancies.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p className="text-sm font-semibold text-red-700">Perhatian — Ada Selisih Jumlah</p>
          </div>
          <div className="space-y-1">
            {discrepancies.map((o) => (
              <div key={o.id} className="flex items-center justify-between text-sm">
                <span className="text-red-800 font-medium">{o.mealSession.name}</span>
                <span className="text-red-600">
                  Dipesan {o.orderedQty} → Dikirim {o.deliveredQty ?? "-"}
                  {o.deliveredQty != null && o.deliveredQty !== o.orderedQty && (
                    <span className="font-bold ml-1">({o.deliveredQty - o.orderedQty > 0 ? "+" : ""}{(o.deliveredQty ?? 0) - o.orderedQty})</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Orders Table */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Memuat data...</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Detail Per Sesi Makan</h2>
          </div>
          {orders.length === 0 ? (
            <div className="py-16 text-center text-sm text-gray-400">Belum ada order untuk tanggal ini</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {orders.map((order) => (
                <div key={order.id} className={`px-5 py-4 ${["SENT","CONFIRMED","DELIVERED"].includes(order.status) ? "bg-amber-50/40" : ""}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      {/* Session info */}
                      <div className="min-w-[140px]">
                        <p className="font-semibold text-gray-900">{order.mealSession.name}</p>
                        <p className="text-xs text-gray-400">{order.mealSession.startTime}–{order.mealSession.endTime}</p>
                        <span className={`mt-1 inline-block text-xs font-medium px-2 py-0.5 rounded-full ${BADGE[order.status]}`}>
                          {BADGE_LABEL[order.status]}
                        </span>
                        {(order.qtyKantin + order.qtyPos + order.qtyWarehouse) > 0 && (
                          <div className="mt-1.5 space-y-0.5">
                            {order.qtyKantin > 0 && <p className="text-[11px] text-gray-500">Kantin 2nd Fl: <strong>{order.qtyKantin}</strong></p>}
                            {order.qtyPos > 0 && <p className="text-[11px] text-gray-500">Pos Security: <strong>{order.qtyPos}</strong></p>}
                            {order.qtyWarehouse > 0 && <p className="text-[11px] text-gray-500">Warehouse: <strong>{order.qtyWarehouse}</strong></p>}
                          </div>
                        )}
                      </div>

                      {/* Qty comparison: Pesan BS → Dibawa Security → Diterima Checker */}
                      <div className="flex items-center gap-5">
                        <div className="text-center">
                          <p className="text-xl font-bold text-gray-900">{order.orderedQty}</p>
                          <p className="text-xs text-gray-400">BS Pesan</p>
                        </div>
                        <span className="text-gray-300 text-lg">→</span>
                        <div className="text-center">
                          {securityForOrder(order) > 0 ? (
                            <p className={`text-xl font-bold ${securityForOrder(order) !== (order.orderedQty + (order.snackQty || 0)) ? "text-amber-600" : "text-slate-700"}`}>{securityForOrder(order)}</p>
                          ) : (
                            <p className="text-xl font-bold text-gray-300">–</p>
                          )}
                          <p className="text-xs text-gray-400">Pengecekan Security</p>
                          {order.snackQty > 0 && <p className="text-[10px] text-amber-500">vs {order.orderedQty}+{order.snackQty} snack</p>}
                        </div>
                        <span className="text-gray-300 text-lg">→</span>
                        <DiffBadge a={order.orderedQty} b={order.deliveredQty} label="Diterima (cek)" />
                      </div>
                    </div>

                    {/* Verify button */}
                    <div>
                      {["SENT", "CONFIRMED", "DELIVERED"].includes(order.status) && verifyId !== order.id && (
                        <div className="text-right">
                          {securityChecked(order) ? (
                            <>
                              {order.recvDetailJson ? (
                                <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 mb-1.5">Perlu Cek Ulang (ada revisi)</span>
                              ) : (
                                <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 mb-1.5">Belum Dicek</span>
                              )}
                              <button
                                onClick={() => openVerify(order)}
                                className="block px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-xl transition-colors"
                              >
                                {order.recvDetailJson ? "Cek Ulang & Verifikasi" : "Cek & Verifikasi"}
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 mb-1.5">Menunggu Security</span>
                              <button
                                disabled
                                title="Security belum mencatat kedatangan untuk sesi ini"
                                className="block px-4 py-2 bg-gray-200 text-gray-400 text-sm font-semibold rounded-xl cursor-not-allowed"
                              >
                                Cek & Verifikasi
                              </button>
                              <p className="text-[11px] text-amber-600 mt-1 max-w-[160px]">Security belum melakukan pengecekan</p>
                            </>
                          )}
                        </div>
                      )}
                      {order.status === "VERIFIED" && verifyId !== order.id && (
                        <div className="text-right">
                          <span className="text-xs font-semibold text-green-600">✓ Terverifikasi</span>
                          {order.verifiedAt && (
                            <p className="text-xs text-gray-400">
                              {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(order.verifiedAt))}
                            </p>
                          )}
                          <button
                            onClick={() => openVerify(order)}
                            className="block mt-1.5 px-3 py-1.5 text-sm border border-teal-300 text-teal-700 rounded-lg hover:bg-teal-50 transition-colors"
                          >
                            Edit Verifikasi
                          </button>
                        </div>
                      )}
                      {order.status === "DRAFT" && (
                        <span className="text-xs text-gray-400">Masih draft — belum difinalisasi</span>
                      )}
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="mt-2 space-y-1">
                    {order.hrganotes && <p className="text-xs text-gray-400">Business Support: {order.hrganotes}</p>}
                    {order.vendorNotes && <p className="text-xs text-blue-500">Vendor: {order.vendorNotes}</p>}
                    {order.checkerNotes && <p className="text-xs text-teal-600">Checker: {order.checkerNotes}</p>}
                  </div>

                  {/* Inline verify form — matriks lokasi × jenis menu */}
                  {verifyId === order.id && (
                    <div className="mt-3 p-4 bg-teal-50 border border-teal-200 rounded-xl">
                      <p className="text-sm font-semibold text-teal-800 mb-1">Cek Fisik Kedatangan — per Lokasi & Jenis Menu</p>
                      <p className="text-xs text-gray-500 mb-1">Isi jumlah tiap jenis di tiap lokasi. Grand total dibanding pesanan ({order.orderedQty} porsi).</p>
                      {order.recvDetailJson && (
                        <p className="text-xs text-orange-600 mb-3">↻ Pesanan direvisi Business Support. Angka di bawah adalah hasil cek sebelumnya — sesuaikan bila perlu lalu verifikasi ulang.</p>
                      )}

                      <div className="overflow-x-auto bg-white rounded-lg border border-gray-200 mb-3">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-gray-50 text-xs text-gray-500">
                              <th className="px-3 py-2 text-left font-medium">Lokasi</th>
                              {MENUS.map((m) => <th key={m.key} className="px-2 py-2 text-center font-medium">{m.label}</th>)}
                              <th className="px-3 py-2 text-center font-semibold text-gray-700">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {LOCS.map((l) => {
                              const sub = locSubtotal(l.key);
                              const pesan = order[l.ordered];
                              const d = sub - pesan;
                              return (
                                <tr key={l.key}>
                                  <td className="px-3 py-1.5">
                                    <p className="font-medium text-gray-800 text-xs">{l.label}</p>
                                    <p className="text-[11px] text-gray-400">pesan {pesan}{sub > 0 && d !== 0 ? <span className={d < 0 ? "text-red-500" : "text-blue-500"}> ({d > 0 ? "+" : ""}{d})</span> : ""}</p>
                                  </td>
                                  {MENUS.map((m) => (
                                    <td key={m.key} className="px-1 py-1.5">
                                      <input type="text" inputMode="numeric" value={matrix[l.key][m.key]}
                                        onChange={(e) => setCell(l.key, m.key, e.target.value)}
                                        className="w-14 px-1 py-1.5 border border-gray-300 rounded-md text-sm text-center focus:outline-none focus:ring-2 focus:ring-teal-500"
                                        placeholder="0" />
                                    </td>
                                  ))}
                                  <td className="px-3 py-1.5 text-center font-bold text-gray-800">{sub || "-"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-50 border-t-2 border-gray-200 text-xs">
                              <td className="px-3 py-2 font-semibold text-gray-700">Total per menu</td>
                              {MENUS.map((m) => <td key={m.key} className="px-2 py-2 text-center font-bold text-teal-700">{menuTotal(m.key) || "-"}</td>)}
                              <td className="px-3 py-2 text-center font-bold text-teal-800">{grandTotal || "-"}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      {/* Grand total balance */}
                      <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2 mb-3 border border-gray-200">
                        <span className="text-sm text-gray-600">Grand Total Diterima: <strong className="text-gray-900">{grandTotal}</strong> / Dipesan: <strong>{order.orderedQty}</strong></span>
                        {grandTotal === order.orderedQty ? (
                          <span className="text-xs font-semibold text-green-600">✓ PAS / Sesuai</span>
                        ) : grandTotal < order.orderedQty ? (
                          <span className="text-xs font-semibold text-red-600">KURANG {order.orderedQty - grandTotal} porsi</span>
                        ) : (
                          <span className="text-xs font-semibold text-blue-600">LEBIH {grandTotal - order.orderedQty} porsi</span>
                        )}
                      </div>

                      {/* Cek Snack (long-shift) */}
                      {order.snackQty > 0 && (() => {
                        const sr = parseInt(snackRecv) || 0;
                        return (
                          <div className="flex items-center justify-between bg-amber-50 rounded-lg px-3 py-2 mb-3 border border-amber-200">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-amber-700">Snack diterima</span>
                              <input type="text" inputMode="numeric" value={snackRecv}
                                onChange={(e) => setSnackRecv(e.target.value.replace(/\D/g, ""))}
                                className="w-20 px-2 py-1.5 border border-amber-300 rounded-md text-sm text-center font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                                placeholder="0" />
                              <span className="text-sm text-gray-500">/ dipesan <strong>{order.snackQty}</strong></span>
                            </div>
                            {sr === order.snackQty ? (
                              <span className="text-xs font-semibold text-green-600">✓ Sesuai</span>
                            ) : sr < order.snackQty ? (
                              <span className="text-xs font-semibold text-red-600">KURANG {order.snackQty - sr}</span>
                            ) : (
                              <span className="text-xs font-semibold text-blue-600">LEBIH {sr - order.snackQty}</span>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex gap-2 items-end">
                        <div className="flex-1">
                          <label className="text-xs text-gray-600 block mb-1">Catatan checker (opsional)</label>
                          <input type="text" value={checkerNote}
                            onChange={(e) => setCheckerNote(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                            placeholder="Misal: kantin kurang 2 ayam" />
                        </div>
                        <button onClick={() => verify(order.id)} disabled={saving || (grandTotal === 0 && (parseInt(snackRecv) || 0) === 0)} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-sm font-semibold rounded-lg">
                          {saving ? "..." : "Konfirmasi Kedatangan"}
                        </button>
                        <button onClick={() => setVerifyId(null)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Batal</button>
                      </div>
                    </div>
                  )}

                  {/* Rincian hasil cek per lokasi (VERIFIED) */}
                  {order.status === "VERIFIED" && verifyId !== order.id && order.recvKantin != null && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full">Kantin: {order.recvKantin}{order.recvKantin !== order.qtyKantin ? ` (pesan ${order.qtyKantin})` : ""}</span>
                      <span className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full">Pos: {order.recvPos}{order.recvPos !== order.qtyPos ? ` (pesan ${order.qtyPos})` : ""}</span>
                      <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">WH: {order.recvWarehouse}{order.recvWarehouse !== order.qtyWarehouse ? ` (pesan ${order.qtyWarehouse})` : ""}</span>
                      {order.snackQty > 0 && (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-medium">Snack: {order.recvSnack ?? 0}{(order.recvSnack ?? 0) !== order.snackQty ? ` (pesan ${order.snackQty})` : ""}</span>
                      )}
                      {(order.qtyAyam || order.qtyIkan || order.qtyDaging || order.qtyTelur || order.qtyLainnya) ? (
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                          Menu — Ayam {order.qtyAyam ?? 0}, Ikan {order.qtyIkan ?? 0}, Daging {order.qtyDaging ?? 0}, Telur {order.qtyTelur ?? 0}{order.qtyLainnya ? `, ${order.lainnyaLabel || "Lainnya"} ${order.qtyLainnya}` : ""}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
