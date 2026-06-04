"use client";

import { useEffect, useState, useCallback } from "react";

type Session = { id: string; name: string; startTime: string; endTime: string };
type Order = { mealSessionId: string; orderedQty: number; snackQty: number };
type GateCheck = {
  id: string;
  arrivedAt: string;
  totalQty: number;
  mealQty: number;
  snackQty: number;
  orderedQty: number | null;
  orderedMeal: number | null;
  orderedSnack: number | null;
  driverName: string | null;
  vehicleInfo: string | null;
  notes: string | null;
  mealSession: { name: string; startTime: string; endTime: string } | null;
};

function ymd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Status pembanding dibawa vs dipesan
function statusOf(dibawa: number, dipesan: number | null) {
  if (dipesan == null) return { label: "Tanpa data pesanan", cls: "bg-gray-100 text-gray-500" };
  if (dibawa === dipesan) return { label: "Sesuai Pesanan", cls: "bg-green-100 text-green-700" };
  if (dibawa < dipesan) return { label: `Kurang ${dipesan - dibawa}`, cls: "bg-red-100 text-red-700" };
  return { label: `Lebih ${dibawa - dipesan}`, cls: "bg-blue-100 text-blue-700" };
}

export default function GatePage() {
  const [date, setDate] = useState(ymd(new Date()));
  const [sessions, setSessions] = useState<Session[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [checks, setChecks] = useState<GateCheck[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  // Form
  const [mealSessionId, setMealSessionId] = useState("");
  const [mealBrought, setMealBrought] = useState("");
  const [snackBrought, setSnackBrought] = useState("");
  const [driverName, setDriverName] = useState("");
  const [vehicleInfo, setVehicleInfo] = useState("");
  const [notes, setNotes] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [gcRes, ordRes] = await Promise.all([
        fetch(`/api/gate-check?date=${date}`),
        fetch(`/api/catering-orders?date=${date}`),
      ]);
      const gcT = await gcRes.text();
      setChecks(gcRes.ok && gcT ? JSON.parse(gcT) : []);
      const ordT = await ordRes.text();
      setOrders(ordRes.ok && ordT ? JSON.parse(ordT) : []);
    } catch { setChecks([]); setOrders([]); }
    finally { setLoading(false); }
  }, [date]);

  useEffect(() => {
    fetch("/api/meals").then((r) => r.ok ? r.text() : "").then((t) => { if (t) setSessions(JSON.parse(t)); }).catch(() => {});
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Jumlah dipesan BS utk sesi terpilih
  const selectedOrder = mealSessionId ? orders.find((o) => o.mealSessionId === mealSessionId) : undefined;
  const mealForSelected = selectedOrder?.orderedQty ?? null;
  const snackForSelected = selectedOrder?.snackQty ?? 0;
  // Total dipesan = makan + snack (yang harus dibawa supir)
  const totalDipesan = mealForSelected != null ? mealForSelected + snackForSelected : null;
  const mealNum = Number(mealBrought) || 0;
  const snackNum = Number(snackBrought) || 0;
  const dibawaNum = mealNum + snackNum;
  const mealStatus = mealSessionId && mealNum > 0 ? statusOf(mealNum, mealForSelected) : null;
  const snackStatus = mealSessionId && snackNum > 0 ? statusOf(snackNum, snackForSelected) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !mealSessionId || dibawaNum <= 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/gate-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, mealSessionId, mealQty: mealNum, snackQty: snackNum, driverName, vehicleInfo, notes }),
      });
      const data = await res.json();
      if (res.ok) {
        setFlash(`Tercatat: ${mealNum} makan + ${snackNum} snack dibawa`);
        setMealSessionId(""); setMealBrought(""); setSnackBrought(""); setDriverName(""); setVehicleInfo(""); setNotes("");
        await fetchAll();
        setTimeout(() => setFlash(null), 5000);
      } else {
        alert(data.message ?? "Gagal mencatat");
      }
    } catch {
      alert("Koneksi error, coba lagi");
    } finally {
      setSaving(false);
    }
  }

  const grandTotal = checks.reduce((s, c) => s + c.totalQty, 0);
  const fmtTime = (s: string) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(s));

  return (
    <div className="space-y-6">
      {/* Header tanggal */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Catat Kedatangan Catering</h1>
          <p className="text-sm text-gray-500 mt-1">
            {new Date(date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-500" />
      </div>

      {flash && (
        <div className="bg-green-50 border-2 border-green-300 rounded-xl px-4 py-3 text-sm font-medium text-green-700">
          ✓ {flash}
        </div>
      )}

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-slate-700">{checks.length}</p>
          <p className="text-xs text-gray-500">Kali Kedatangan</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-indigo-600">{grandTotal}</p>
          <p className="text-xs text-gray-500">Total Porsi Masuk</p>
        </div>
      </div>

      {/* Form catat */}
      <div className="bg-white rounded-2xl shadow-sm p-5">
        <p className="font-semibold text-gray-900 mb-1">Catatan Kedatangan Baru</p>
        <p className="text-xs text-gray-500 mb-4">Langkah: 1) Pilih shift → 2) Lihat jumlah pesanan → 3) Tanya & catat jumlah yang dibawa supir</p>
        <form onSubmit={submit} className="space-y-4">
          {/* 1. Pilih shift */}
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1.5">1. Pilih Shift / Sesi Makan *</label>
            <div className="grid grid-cols-1 gap-1.5">
              {sessions.length === 0 && <p className="text-xs text-gray-400">Belum ada sesi makan.</p>}
              {sessions.map((s) => {
                const o = orders.find((ord) => ord.mealSessionId === s.id);
                const tot = o ? o.orderedQty + o.snackQty : null;
                return (
                  <button key={s.id} type="button" onClick={() => setMealSessionId(s.id)}
                    className={`px-3 py-2.5 rounded-xl text-sm font-medium text-left flex items-center justify-between transition-colors ${mealSessionId === s.id ? "bg-slate-700 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
                    <span>{s.name} <span className={`text-xs ${mealSessionId === s.id ? "text-slate-300" : "text-gray-400"}`}>· {s.startTime}–{s.endTime}</span></span>
                    <span className={`text-xs ${mealSessionId === s.id ? "text-slate-200" : "text-gray-400"}`}>
                      {tot != null ? `dipesan ${tot}${o && o.snackQty > 0 ? ` (${o.orderedQty}+${o.snackQty} snack)` : ""}` : "tdk ada pesanan"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Jumlah dipesan BS — Makan & Snack terpisah, tampil besar */}
          {mealSessionId && (
            totalDipesan == null ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                Belum ada pesanan Business Support untuk sesi ini — tetap bisa dicatat.
              </div>
            ) : (
              <div>
                <p className="text-xs font-medium text-gray-600 mb-1.5">Jumlah dipesan Business Support (harus dibawa)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-4 text-center">
                    <p className="text-5xl font-bold text-indigo-700 leading-none">{mealForSelected}</p>
                    <p className="text-sm font-semibold text-indigo-500 mt-2">Porsi Makan</p>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-center">
                    <p className="text-5xl font-bold text-amber-600 leading-none">{snackForSelected}</p>
                    <p className="text-sm font-semibold text-amber-500 mt-2">Snack</p>
                  </div>
                </div>
              </div>
            )
          )}

          {/* 3. Jumlah dibawa supir — Makan & Snack terpisah */}
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1.5">2. Jumlah yang Dibawa Supir *</label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <input type="text" inputMode="numeric" value={mealBrought} disabled={!mealSessionId}
                  onChange={(e) => setMealBrought(e.target.value.replace(/\D/g, ""))}
                  className="w-full px-4 py-3 border border-indigo-300 rounded-xl text-center font-bold text-3xl text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-300"
                  placeholder="0" />
                <p className="text-xs font-semibold text-indigo-500 text-center mt-1">Porsi Makan</p>
                {mealStatus && (
                  <div className="flex justify-center mt-1.5">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${mealStatus.cls}`}>{mealStatus.label}</span>
                  </div>
                )}
              </div>
              <div>
                <input type="text" inputMode="numeric" value={snackBrought} disabled={!mealSessionId}
                  onChange={(e) => setSnackBrought(e.target.value.replace(/\D/g, ""))}
                  className="w-full px-4 py-3 border border-amber-300 rounded-xl text-center font-bold text-3xl text-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-300"
                  placeholder="0" />
                <p className="text-xs font-semibold text-amber-500 text-center mt-1">Snack</p>
                {snackStatus && (
                  <div className="flex justify-center mt-1.5">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${snackStatus.cls}`}>{snackStatus.label}</span>
                  </div>
                )}
              </div>
            </div>
            {!mealSessionId && <p className="text-[11px] text-gray-400 mt-1">Pilih shift dulu di atas.</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1">Nama Pengantar / Sopir</label>
              <input type="text" value={driverName} onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-500"
                placeholder="Nama" autoComplete="off" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 block mb-1">Plat / Kendaraan</label>
              <input type="text" value={vehicleInfo} onChange={(e) => setVehicleInfo(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-500"
                placeholder="B 1234 XX" autoComplete="off" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">Catatan (opsional)</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-500"
              placeholder="Mis. terlambat 15 menit, kemasan basah, dll" autoComplete="off" />
          </div>

          <button type="submit" disabled={saving || !mealSessionId || dibawaNum <= 0}
            className="w-full py-3 bg-slate-700 hover:bg-slate-800 disabled:bg-slate-300 text-white font-semibold rounded-xl transition-colors">
            {saving ? "Menyimpan..." : "Catat Kedatangan (jam otomatis)"}
          </button>
        </form>
      </div>

      {/* Riwayat hari ini */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Riwayat Kedatangan</h2>
          <span className="text-xs text-gray-400">{checks.length} entri</span>
        </div>
        {loading ? (
          <div className="py-12 text-center text-gray-400 text-sm">Memuat...</div>
        ) : checks.length === 0 ? (
          <div className="py-12 text-center text-gray-400 text-sm">Belum ada kedatangan dicatat untuk tanggal ini</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {checks.map((c) => {
              const stMeal = statusOf(c.mealQty, c.orderedMeal);
              const stSnack = c.snackQty > 0 || (c.orderedSnack ?? 0) > 0 ? statusOf(c.snackQty, c.orderedSnack) : null;
              return (
                <div key={c.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-semibold text-gray-700 tabular-nums">{fmtTime(c.arrivedAt)}</span>
                      {c.mealSession && <span className="text-xs px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full">{c.mealSession.name}</span>}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {[c.driverName, c.vehicleInfo].filter(Boolean).join(" · ") || "—"}
                      {c.notes && <span className="text-gray-400"> — {c.notes}</span>}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-xs text-gray-400">Makan</span>
                      <span className="text-sm font-bold text-gray-900">{c.mealQty}<span className="text-xs font-normal text-gray-400">/{c.orderedMeal ?? "—"}</span></span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${stMeal.cls}`}>{stMeal.label}</span>
                    </div>
                    {stSnack && (
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-xs text-amber-500">Snack</span>
                        <span className="text-sm font-bold text-amber-600">{c.snackQty}<span className="text-xs font-normal text-amber-300">/{c.orderedSnack ?? "—"}</span></span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${stSnack.cls}`}>{stSnack.label}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
