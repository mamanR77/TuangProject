"use client";

import { useEffect, useState } from "react";
import * as XLSX from "xlsx";

type Pickup = {
  tanggal: string; jam: string; nik: string; nama: string;
  tipe: string; departemen: string; sesi: string; pengambilanKe: number;
};
type Order = {
  tanggal: string; sesi: string; dipesan: number; dikonfirmasi: number | null;
  diterima: number | null; status: string;
  ayam: number | null; ikan: number | null; daging: number | null; telur: number | null; lainnya: number | null;
};
type ReportData = { range: { from: string; to: string }; pickups: Pickup[]; orders: Order[] };

function ymd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function startOfMonth() { const d = new Date(); d.setDate(1); return ymd(d); }

const TYPE_LABEL: Record<string, string> = { KARYAWAN: "Karyawan", OUTSOURCING: "Outsourcing", TAMU: "Tamu" };
const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft", SENT: "Dikirim", CONFIRMED: "Dikonfirmasi", DELIVERED: "Dikirim Vendor", VERIFIED: "Terverifikasi",
};

export default function ReportsPage() {
  const [from, setFrom] = useState(startOfMonth());
  const [to, setTo] = useState(ymd(new Date()));
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"pickups" | "orders" | "biaya">("pickups");
  // Harga catering per porsi (flat)
  const [price, setPrice] = useState(0);
  const [priceInput, setPriceInput] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.ok ? r.json() : null).then((d) => {
      if (d) { setPrice(d.pricePerPortion ?? 0); setPriceInput(String(d.pricePerPortion ?? 0)); }
    }).catch(() => {});
  }, []);

  async function savePrice() {
    setSavingPrice(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pricePerPortion: Number(priceInput) || 0 }),
      });
      if (res.ok) { const d = await res.json(); setPrice(d.pricePerPortion ?? 0); setPriceInput(String(d.pricePerPortion ?? 0)); }
    } finally { setSavingPrice(false); }
  }

  const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

  async function generate() {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports?from=${from}&to=${to}`);
      if (res.ok) setData(await res.json());
      else setData(null);
    } catch { setData(null); }
    finally { setLoading(false); }
  }

  function fmtDate(s: string) {
    return new Date(s).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }
  function fmtTime(s: string) {
    return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(s));
  }

  // Ringkasan
  const totalPickups = data?.pickups.length ?? 0;
  const byType = (t: string) => data?.pickups.filter((p) => p.tipe === t).length ?? 0;
  const byDept: Record<string, number> = {};
  data?.pickups.forEach((p) => { if (p.tipe !== "TAMU") byDept[p.departemen] = (byDept[p.departemen] ?? 0) + 1; });
  const totalOrdered = data?.orders.reduce((s, o) => s + o.dipesan, 0) ?? 0;
  const totalReceived = data?.orders.reduce((s, o) => s + (o.diterima ?? 0), 0) ?? 0;

  // Biaya — hanya pesanan yang sudah diverifikasi checker (acuan biaya riil)
  const verifiedOrders = data?.orders.filter((o) => o.status === "VERIFIED") ?? [];
  const qtyOf = (o: Order) => o.diterima ?? o.dipesan; // porsi acuan biaya = diterima hasil cek
  const totalVerifiedPortions = verifiedOrders.reduce((s, o) => s + qtyOf(o), 0);
  const totalCost = totalVerifiedPortions * price;

  function exportExcel() {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    // Sheet 1: Ringkasan
    const ringkasan = [
      ["LAPORAN CATERING — TUANG"],
      [`Periode: ${fmtDate(data.range.from)} s/d ${fmtDate(data.range.to)}`],
      [],
      ["RINGKASAN PENGAMBILAN"],
      ["Total Pengambilan", totalPickups],
      ["Karyawan Tetap", byType("KARYAWAN")],
      ["Outsourcing", byType("OUTSOURCING")],
      ["Tamu", byType("TAMU")],
      [],
      ["PER DEPARTEMEN"],
      ...Object.entries(byDept).map(([d, n]) => [d, n]),
      [],
      ["RINGKASAN PESANAN"],
      ["Total Dipesan", totalOrdered],
      ["Total Diterima", totalReceived],
      ["Selisih", totalReceived - totalOrdered],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ringkasan), "Ringkasan");

    // Sheet 2: Detail Pengambilan
    const pickupRows = [
      ["Tanggal", "Jam", "NIK", "Nama", "Tipe", "Departemen/Perusahaan", "Sesi", "Pengambilan ke-"],
      ...data.pickups.map((p) => [fmtDate(p.tanggal), fmtTime(p.jam), p.nik, p.nama, TYPE_LABEL[p.tipe] ?? p.tipe, p.departemen, p.sesi, p.pengambilanKe]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pickupRows), "Detail Pengambilan");

    // Sheet 3: Pesanan
    const orderRows = [
      ["Tanggal", "Sesi", "Dipesan", "Dikonfirmasi", "Diterima", "Status", "Ayam", "Ikan", "Daging", "Telur", "Lainnya"],
      ...data.orders.map((o) => [fmtDate(o.tanggal), o.sesi, o.dipesan, o.dikonfirmasi ?? "", o.diterima ?? "", STATUS_LABEL[o.status] ?? o.status, o.ayam ?? "", o.ikan ?? "", o.daging ?? "", o.telur ?? "", o.lainnya ?? ""]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(orderRows), "Pesanan Catering");

    // Sheet 4: Biaya (pesanan terverifikasi)
    const biayaRows = [
      ["LAPORAN BIAYA CATERING — TUANG"],
      [`Periode: ${fmtDate(data.range.from)} s/d ${fmtDate(data.range.to)}`],
      [`Harga per porsi: ${rupiah(price)}`],
      [],
      ["Tanggal", "Sesi", "Dipesan", "Diterima", "Harga/porsi", "Biaya"],
      ...verifiedOrders.map((o) => [fmtDate(o.tanggal), o.sesi, o.dipesan, qtyOf(o), price, qtyOf(o) * price]),
      [],
      ["", "TOTAL", "", totalVerifiedPortions, "", totalCost],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(biayaRows), "Biaya");

    XLSX.writeFile(wb, `Laporan-Catering-${from}_sd_${to}.xlsx`);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Laporan</h1>
        <p className="text-sm text-gray-500 mt-1">Tarik laporan aktivitas catering per periode</p>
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
        <button onClick={generate} disabled={loading}
          className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-sm font-semibold rounded-xl">
          {loading ? "Memuat..." : "Tampilkan Laporan"}
        </button>
        {data && (
          <button onClick={exportExcel}
            className="px-5 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold rounded-xl flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export Excel
          </button>
        )}
      </div>

      {!data ? (
        <div className="bg-white rounded-xl shadow-sm py-16 text-center text-gray-400">
          <p className="font-medium">Pilih periode lalu klik "Tampilkan Laporan"</p>
          <p className="text-sm mt-1">Laporan mencakup pengambilan catering & pesanan</p>
        </div>
      ) : (
        <>
          {/* Ringkasan cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-xl shadow-sm p-4">
              <p className="text-2xl font-bold text-gray-900">{totalPickups}</p>
              <p className="text-xs text-gray-500">Total Pengambilan</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-4">
              <p className="text-2xl font-bold text-blue-600">{byType("KARYAWAN")}</p>
              <p className="text-xs text-gray-500">Karyawan</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-4">
              <p className="text-2xl font-bold text-purple-600">{byType("OUTSOURCING")}</p>
              <p className="text-xs text-gray-500">Outsourcing</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-4">
              <p className="text-2xl font-bold text-green-600">{byType("TAMU")}</p>
              <p className="text-xs text-gray-500">Tamu</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-4 w-fit">
            <button onClick={() => setTab("pickups")}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === "pickups" ? "bg-white shadow-sm text-gray-900" : "text-gray-500"}`}>
              Pengambilan ({data.pickups.length})
            </button>
            <button onClick={() => setTab("orders")}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === "orders" ? "bg-white shadow-sm text-gray-900" : "text-gray-500"}`}>
              Pesanan ({data.orders.length})
            </button>
            <button onClick={() => setTab("biaya")}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === "biaya" ? "bg-white shadow-sm text-gray-900" : "text-gray-500"}`}>
              Biaya ({verifiedOrders.length})
            </button>
          </div>

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            {tab === "pickups" ? (
              data.pickups.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400">Tidak ada pengambilan pada periode ini</div>
              ) : (
                <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        {["Tanggal", "Jam", "NIK", "Nama", "Tipe", "Dept/Perusahaan", "Sesi", "Ke-"].map((h) => (
                          <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {data.pickups.map((p, i) => (
                        <tr key={i} className={p.pengambilanKe > 1 ? "bg-amber-50/40" : ""}>
                          <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtDate(p.tanggal)}</td>
                          <td className="px-4 py-2 font-mono text-gray-500">{fmtTime(p.jam)}</td>
                          <td className="px-4 py-2 font-mono text-gray-700">{p.nik}</td>
                          <td className="px-4 py-2 font-medium text-gray-900">{p.nama}</td>
                          <td className="px-4 py-2"><span className="text-xs">{TYPE_LABEL[p.tipe] ?? p.tipe}</span></td>
                          <td className="px-4 py-2 text-gray-500">{p.departemen}</td>
                          <td className="px-4 py-2 text-gray-500">{p.sesi}</td>
                          <td className="px-4 py-2 text-center">{p.pengambilanKe > 1 ? <span className="text-amber-600 font-semibold">{p.pengambilanKe}</span> : "1"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : tab === "orders" ? (
              data.orders.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400">Tidak ada pesanan pada periode ini</div>
              ) : (
                <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        {["Tanggal", "Sesi", "Dipesan", "Diterima", "Selisih", "Status"].map((h) => (
                          <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {data.orders.map((o, i) => {
                        const diff = (o.diterima ?? 0) - o.dipesan;
                        return (
                          <tr key={i}>
                            <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtDate(o.tanggal)}</td>
                            <td className="px-4 py-2 text-gray-700">{o.sesi}</td>
                            <td className="px-4 py-2 font-semibold">{o.dipesan}</td>
                            <td className="px-4 py-2 font-semibold text-green-600">{o.diterima ?? "-"}</td>
                            <td className={`px-4 py-2 font-semibold ${o.diterima == null ? "text-gray-300" : diff === 0 ? "text-gray-400" : diff < 0 ? "text-red-600" : "text-blue-600"}`}>
                              {o.diterima == null ? "-" : diff === 0 ? "Pas" : `${diff > 0 ? "+" : ""}${diff}`}
                            </td>
                            <td className="px-4 py-2"><span className="text-xs">{STATUS_LABEL[o.status] ?? o.status}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              /* TAB BIAYA */
              <div className="p-5">
                {/* Pengaturan harga per porsi */}
                <div className="flex flex-wrap items-end gap-3 mb-5 pb-5 border-b border-gray-100">
                  <div>
                    <label className="text-xs font-medium text-gray-600 block mb-1">Harga per porsi (Rp)</label>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-400">Rp</span>
                      <input type="text" inputMode="numeric" value={priceInput}
                        onChange={(e) => setPriceInput(e.target.value.replace(/\D/g, ""))}
                        className="w-40 px-3 py-2 border border-gray-300 rounded-lg text-sm text-right focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="0" />
                      <button onClick={savePrice} disabled={savingPrice || priceInput === String(price)}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-sm font-semibold rounded-lg">
                        {savingPrice ? "..." : "Simpan Harga"}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-400 pb-2">Harga berlaku untuk semua porsi. Biaya dihitung dari porsi diterima (hasil cek checker).</p>
                </div>

                {/* Ringkasan biaya */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5">
                  <div className="bg-indigo-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-indigo-700">{verifiedOrders.length}</p>
                    <p className="text-xs text-gray-500">Pesanan Terverifikasi</p>
                  </div>
                  <div className="bg-green-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-green-700">{totalVerifiedPortions}</p>
                    <p className="text-xs text-gray-500">Total Porsi (diterima)</p>
                  </div>
                  <div className="bg-amber-50 rounded-xl p-4">
                    <p className="text-2xl font-bold text-amber-700">{rupiah(totalCost)}</p>
                    <p className="text-xs text-gray-500">Total Biaya</p>
                  </div>
                </div>

                {verifiedOrders.length === 0 ? (
                  <div className="py-10 text-center text-sm text-gray-400">Belum ada pesanan terverifikasi pada periode ini</div>
                ) : (
                  <div className="overflow-x-auto max-h-[440px] overflow-y-auto border border-gray-100 rounded-xl">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 sticky top-0">
                        <tr>
                          {["Tanggal", "Sesi", "Dipesan", "Diterima", "Harga/porsi", "Biaya"].map((h) => (
                            <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {verifiedOrders.map((o, i) => (
                          <tr key={i}>
                            <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtDate(o.tanggal)}</td>
                            <td className="px-4 py-2 text-gray-700">{o.sesi}</td>
                            <td className="px-4 py-2 text-gray-500">{o.dipesan}</td>
                            <td className="px-4 py-2 font-semibold text-green-600">{qtyOf(o)}</td>
                            <td className="px-4 py-2 text-gray-500">{rupiah(price)}</td>
                            <td className="px-4 py-2 font-semibold text-gray-900">{rupiah(qtyOf(o) * price)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-gray-50 sticky bottom-0">
                        <tr className="font-bold">
                          <td className="px-4 py-2.5 text-gray-700" colSpan={3}>TOTAL</td>
                          <td className="px-4 py-2.5 text-green-700">{totalVerifiedPortions}</td>
                          <td></td>
                          <td className="px-4 py-2.5 text-gray-900">{rupiah(totalCost)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
