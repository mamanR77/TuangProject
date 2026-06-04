"use client";

import { useEffect, useState, useCallback } from "react";
import * as XLSX from "xlsx";

type GateCheck = {
  id: string;
  date: string;
  arrivedAt: string;
  totalQty: number;
  orderedQty: number | null;
  driverName: string | null;
  vehicleInfo: string | null;
  notes: string | null;
  mealSession: { name: string; startTime: string; endTime: string } | null;
};

function statusOf(dibawa: number, dipesan: number | null) {
  if (dipesan == null) return { label: "—", cls: "bg-gray-100 text-gray-400" };
  if (dibawa === dipesan) return { label: "Sesuai", cls: "bg-green-100 text-green-700" };
  if (dibawa < dipesan) return { label: `Kurang ${dipesan - dibawa}`, cls: "bg-red-100 text-red-700" };
  return { label: `Lebih ${dibawa - dipesan}`, cls: "bg-blue-100 text-blue-700" };
}

function ymd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function startOfMonth() { const d = new Date(); d.setDate(1); return ymd(d); }

export default function ArrivalsPage() {
  const [from, setFrom] = useState(startOfMonth());
  const [to, setTo] = useState(ymd(new Date()));
  const [checks, setChecks] = useState<GateCheck[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/gate-check?from=${from}&to=${to}`);
      const t = await res.text();
      setChecks(res.ok && t ? JSON.parse(t) : []);
    } catch { setChecks([]); }
    finally { setLoading(false); }
  }, [from, to]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const totalQty = checks.reduce((s, c) => s + c.totalQty, 0);
  const fmtDate = (s: string) => new Date(s).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  const fmtTime = (s: string) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(s));

  function exportExcel() {
    if (checks.length === 0) return;
    const rows = [
      ["LAPORAN KEDATANGAN CATERING DI GERBANG — TUANG"],
      [`Periode: ${fmtDate(from)} s/d ${fmtDate(to)}`],
      [`Total kedatangan: ${checks.length} · Total porsi: ${totalQty}`],
      [],
      ["Tanggal", "Jam", "Sesi", "Dipesan", "Dibawa", "Status", "Pengantar/Sopir", "Plat/Kendaraan", "Catatan"],
      ...checks.map((c) => [
        fmtDate(c.date), fmtTime(c.arrivedAt), c.mealSession?.name ?? "-",
        c.orderedQty ?? "", c.totalQty, statusOf(c.totalQty, c.orderedQty).label,
        c.driverName ?? "", c.vehicleInfo ?? "", c.notes ?? "",
      ]),
      [],
      ["", "", "", "", "TOTAL", totalQty, "", "", ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 14 }, { wch: 8 }, { wch: 16 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Kedatangan Gerbang");
    XLSX.writeFile(wb, `Kedatangan-Catering-${from}_sd_${to}.xlsx`);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Kedatangan Catering (Gerbang)</h1>
        <p className="text-sm text-gray-500 mt-1">Hasil pencatatan tim Security saat catering masuk gerbang</p>
      </div>

      {/* Filter */}
      <div className="bg-white rounded-xl shadow-sm p-4 mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">Dari Tanggal</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">Sampai Tanggal</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        <button onClick={exportExcel} disabled={checks.length === 0}
          className="px-5 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white text-sm font-semibold rounded-xl flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export Excel
        </button>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-slate-700">{checks.length}</p>
          <p className="text-xs text-gray-500">Kali Kedatangan</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-indigo-600">{totalQty}</p>
          <p className="text-xs text-gray-500">Total Porsi Masuk</p>
        </div>
      </div>

      {/* Tabel */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Detail Kedatangan</h2>
          <span className="text-xs text-gray-400">{checks.length} entri</span>
        </div>
        {loading ? (
          <div className="py-16 text-center text-gray-400 text-sm">Memuat...</div>
        ) : checks.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-sm">Belum ada catatan kedatangan pada periode ini</div>
        ) : (
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  {["Tanggal", "Jam", "Sesi", "Dipesan", "Dibawa", "Status", "Pengantar/Sopir", "Plat/Kendaraan", "Catatan"].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {checks.map((c) => {
                  const st = statusOf(c.totalQty, c.orderedQty);
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtDate(c.date)}</td>
                      <td className="px-4 py-2 font-mono text-gray-500 tabular-nums">{fmtTime(c.arrivedAt)}</td>
                      <td className="px-4 py-2">
                        {c.mealSession ? <span className="text-xs px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full">{c.mealSession.name}</span> : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-4 py-2 text-gray-600">{c.orderedQty ?? <span className="text-gray-300">—</span>}</td>
                      <td className="px-4 py-2 font-bold text-gray-900">{c.totalQty}</td>
                      <td className="px-4 py-2"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span></td>
                      <td className="px-4 py-2 text-gray-700">{c.driverName || <span className="text-gray-300">—</span>}</td>
                      <td className="px-4 py-2 text-gray-600">{c.vehicleInfo || <span className="text-gray-300">—</span>}</td>
                      <td className="px-4 py-2 text-gray-500">{c.notes || <span className="text-gray-300">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-gray-50 sticky bottom-0">
                <tr className="font-bold">
                  <td className="px-4 py-2.5 text-gray-700" colSpan={4}>TOTAL</td>
                  <td className="px-4 py-2.5 text-indigo-700">{totalQty}</td>
                  <td colSpan={4}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
