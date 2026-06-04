"use client";

import * as XLSX from "xlsx";

type ClaimRow = {
  jam: string;
  nik: string;
  nama: string;
  departemen: string;
  jenis: string;
  sesi: string;
  lokasi: string;
  pengambilanKe: number;
};

export default function ExportClaimsButton({
  rows,
  dateStr,
  dateLabel,
}: {
  rows: ClaimRow[];
  dateStr: string;
  dateLabel: string;
}) {
  function exportExcel() {
    if (rows.length === 0) return;

    const wb = XLSX.utils.book_new();

    // Sheet 1: Detail Log
    const detail = [
      ["LOG KLAIM MAKAN — TUANG"],
      [`Tanggal: ${dateLabel}`],
      [`Total pengambilan: ${rows.length}`],
      [],
      ["Jam", "NIK", "Nama", "Departemen", "Jenis", "Sesi", "Lokasi", "Pengambilan ke-"],
      ...rows.map((r) => [r.jam, r.nik, r.nama, r.departemen, r.jenis, r.sesi, r.lokasi, r.pengambilanKe]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(detail);
    ws["!cols"] = [{ wch: 10 }, { wch: 12 }, { wch: 24 }, { wch: 16 }, { wch: 8 }, { wch: 16 }, { wch: 14 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws, "Log Klaim");

    XLSX.writeFile(wb, `Log-Klaim-Makan-${dateStr}.xlsx`);
  }

  return (
    <button
      onClick={exportExcel}
      disabled={rows.length === 0}
      className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white text-sm font-semibold rounded-xl transition-colors"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      Export Excel
    </button>
  );
}
