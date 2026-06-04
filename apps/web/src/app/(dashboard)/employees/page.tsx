"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import QRCode from "qrcode";
import * as XLSX from "xlsx";

type ImportResult = {
  createdCount: number;
  skippedCount: number;
  created: { employeeId: string; name: string; pin: string }[];
  skipped: { row: number; employeeId: string; reason: string }[];
};

type Employee = {
  id: string; employeeId: string; name: string; department: string;
  position: string; isActive: boolean; employeeType: string; entity: string;
  mustChangePin: boolean; pin: string | null; qrCode: string; createdAt: string;
};

const TYPE_BADGE: Record<string, string> = {
  KARYAWAN:    "bg-blue-100 text-blue-700",
  OUTSOURCING: "bg-purple-100 text-purple-700",
};

const DEPARTMENTS = ["HR", "Quality", "EHS", "Engineering", "Finance", "Production", "Factory Planning", "Plant"];
const ENTITIES = ["GMI", "GID", "GAP", "TG"];
const ENTITY_BADGE: Record<string, string> = {
  GMI: "bg-indigo-100 text-indigo-700",
  GID: "bg-teal-100 text-teal-700",
  GAP: "bg-orange-100 text-orange-700",
  TG:  "bg-pink-100 text-pink-700",
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterEntity, setFilterEntity] = useState("");
  const [filterActive, setFilterActive] = useState("true");

  const [showAdd, setShowAdd] = useState(false);
  const [editEmp, setEditEmp] = useState<Employee | null>(null);
  const [pinModal, setPinModal] = useState<{ emp: Employee; pin?: string } | null>(null);
  const [qrModal, setQrModal] = useState<{ emp: Employee; dataUrl: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [revealPin, setRevealPin] = useState<Set<string>>(new Set());

  // Import Excel
  const [showImport, setShowImport] = useState(false);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({ employeeId: "", name: "", department: "Production", position: "", employeeType: "KARYAWAN", entity: "GMI", initialPin: "" });

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (filterDept) params.set("department", filterDept);
      if (filterType) params.set("type", filterType);
      if (filterEntity) params.set("entity", filterEntity);
      if (filterActive) params.set("active", filterActive);
      const res = await fetch(`/api/employees?${params}`);
      if (!res.ok) { setEmployees([]); return; }
      const text = await res.text();
      if (!text) { setEmployees([]); return; }
      const data = JSON.parse(text);
      setEmployees(Array.isArray(data) ? data : []);
    } catch {
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [search, filterDept, filterType, filterEntity, filterActive]);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

  function toggleReveal(id: string) {
    setRevealPin((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (res.ok) {
        setShowAdd(false);
        setForm({ employeeId: "", name: "", department: "Production", position: "", employeeType: "KARYAWAN", entity: "GMI", initialPin: "" });
        setPinModal({ emp: data, pin: data.pin });
        await fetchEmployees();
      } else {
        alert(data.error ?? "Gagal menambahkan karyawan");
      }
    } catch {
      alert("Terjadi kesalahan, coba lagi");
    } finally {
      setSaving(false);
    }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editEmp) return;
    setSaving(true);
    try {
      await fetch(`/api/employees/${editEmp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editEmp.name, department: editEmp.department, position: editEmp.position, employeeType: editEmp.employeeType, entity: editEmp.entity }),
      });
      setEditEmp(null);
      await fetchEmployees();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(emp: Employee) {
    await fetch(`/api/employees/${emp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !emp.isActive }),
    });
    await fetchEmployees();
  }

  async function handleResetPin(emp: Employee) {
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/pin`, { method: "POST" });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (res.ok) {
        await fetchEmployees();
        setPinModal({ emp, pin: data.pin });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleShowQR(emp: Employee) {
    // Ambil QR payload dari server (HMAC-signed dengan secret yang benar)
    const res = await fetch(`/api/employees/${emp.id}/qr`);
    if (!res.ok) { alert("Gagal memuat QR"); return; }
    const { qrPayload } = await res.json();
    const dataUrl = await QRCode.toDataURL(qrPayload, {
      width: 300, margin: 2,
      color: { dark: "#1e293b", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
    setQrModal({ emp, dataUrl });
  }

  // ── Import Excel ────────────────────────────────────────────────────────
  function downloadTemplate() {
    const ws = XLSX.utils.aoa_to_sheet([
      ["NIK", "Nama", "Departemen", "Entitas", "Tipe", "PIN"],
      ["EMP100", "Contoh Budi", "Production", "GMI", "KARYAWAN", "123456"],
      ["EMP101", "Contoh Siti", "Quality", "GID", "OUTSOURCING", ""],
    ]);
    ws["!cols"] = [{ wch: 12 }, { wch: 24 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 10 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Karyawan");
    XLSX.writeFile(wb, "template-karyawan.xlsx");
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError("");
    setImportResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
        // Map kolom (fleksibel terhadap nama header)
        const rows = json.map((r) => {
          const get = (keys: string[]) => {
            for (const k of Object.keys(r)) {
              if (keys.includes(k.trim().toLowerCase())) return String(r[k]).trim();
            }
            return "";
          };
          return {
            employeeId: get(["nik", "employeeid", "id"]),
            name: get(["nama", "name"]),
            department: get(["departemen", "department", "dept"]),
            entity: get(["entitas", "entity"]) || "GMI",
            employeeType: get(["tipe", "type", "employeetype"]) || "KARYAWAN",
            pin: get(["pin"]),
          };
        }).filter((r) => r.employeeId || r.name);
        if (rows.length === 0) { setImportError("File kosong atau format kolom tidak dikenali."); return; }
        setImportRows(rows);
      } catch {
        setImportError("Gagal membaca file. Pastikan file Excel (.xlsx) atau CSV valid.");
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function submitImport() {
    setSaving(true);
    try {
      const res = await fetch("/api/employees/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: importRows }),
      });
      const data = await res.json();
      if (res.ok) {
        setImportResult(data);
        setImportRows([]);
        await fetchEmployees();
      } else {
        setImportError(data.error ?? "Gagal impor");
      }
    } catch {
      setImportError("Terjadi kesalahan saat impor");
    } finally {
      setSaving(false);
    }
  }

  function closeImport() {
    setShowImport(false);
    setImportRows([]);
    setImportResult(null);
    setImportError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  function downloadImportResult() {
    if (!importResult) return;
    const ws = XLSX.utils.aoa_to_sheet([
      ["NIK", "Nama", "PIN"],
      ...importResult.created.map((c) => [c.employeeId, c.name, c.pin]),
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Hasil Import");
    XLSX.writeFile(wb, "karyawan-baru-dengan-pin.xlsx");
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manajemen Karyawan</h1>
          <p className="text-sm text-gray-500 mt-1">{employees.length} karyawan ditemukan</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImport(true)}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Import Excel
          </button>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Tambah Karyawan
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm p-4 mb-5 flex flex-wrap gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari NIK atau nama..."
          className="flex-1 min-w-48 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <select value={filterDept} onChange={(e) => setFilterDept(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
          <option value="">Semua Dept</option>
          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="">Semua Tipe</option>
          <option value="KARYAWAN">Karyawan Tetap</option>
          <option value="OUTSOURCING">Outsourcing</option>
        </select>
        <select value={filterEntity} onChange={(e) => setFilterEntity(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="">Semua Entitas</option>
          {ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
        </select>
        <select value={filterActive} onChange={(e) => setFilterActive(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="true">Aktif</option>
          <option value="false">Non-aktif</option>
          <option value="">Semua</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-gray-400">Memuat...</div>
        ) : employees.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <p className="font-medium">Tidak ada karyawan ditemukan</p>
            <p className="text-sm mt-1">Tambahkan karyawan atau ubah filter</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  {["NIK", "Nama", "Departemen", "Entitas", "Tipe", "PIN", "Aksi"].map((h) => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {employees.map((emp) => (
                  <tr key={emp.id} className={!emp.isActive ? "opacity-50" : ""}>
                    <td className="px-4 py-3 font-mono font-semibold text-gray-900">{emp.employeeId}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{emp.name}</td>
                    <td className="px-4 py-3 text-gray-600">{emp.department}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${ENTITY_BADGE[emp.entity] ?? "bg-gray-100 text-gray-600"}`}>
                        {emp.entity ?? "GMI"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_BADGE[emp.employeeType] ?? "bg-gray-100 text-gray-600"}`}>
                        {emp.employeeType === "KARYAWAN" ? "Tetap" : "Outsourcing"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {emp.pin ? (
                          <>
                            <span className="font-mono text-sm font-bold text-gray-800 tracking-widest">
                              {revealPin.has(emp.id) ? emp.pin : "••••••"}
                            </span>
                            <button onClick={() => toggleReveal(emp.id)}
                              className="p-1 text-gray-400 hover:text-indigo-600 transition-colors" title={revealPin.has(emp.id) ? "Sembunyikan" : "Lihat PIN"}>
                              {revealPin.has(emp.id) ? (
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                                </svg>
                              ) : (
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                              )}
                            </button>
                            {emp.mustChangePin && (
                              <span className="text-xs text-amber-500" title="Belum ganti PIN">⚠</span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-red-400">Belum set</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleShowQR(emp)} title="Lihat QR"
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                          </svg>
                        </button>
                        <button onClick={() => handleResetPin(emp)} title="Reset PIN" disabled={saving}
                          className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                          </svg>
                        </button>
                        <button onClick={() => setEditEmp({ ...emp })} title="Edit"
                          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button onClick={() => handleToggleActive(emp)} title={emp.isActive ? "Non-aktifkan" : "Aktifkan"}
                          className={`p-1.5 rounded-lg transition-colors ${emp.isActive ? "text-gray-400 hover:text-red-600 hover:bg-red-50" : "text-gray-400 hover:text-green-600 hover:bg-green-50"}`}>
                          {emp.isActive
                            ? <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" /></svg>
                            : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Import Excel Modal */}
      {showImport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Import Karyawan dari Excel</h3>
              <button onClick={closeImport} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* HASIL IMPORT */}
            {importResult ? (
              <div>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
                    <p className="text-3xl font-bold text-green-600">{importResult.createdCount}</p>
                    <p className="text-xs text-gray-600">Berhasil ditambahkan</p>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center">
                    <p className="text-3xl font-bold text-amber-600">{importResult.skippedCount}</p>
                    <p className="text-xs text-gray-600">Dilewati</p>
                  </div>
                </div>

                {importResult.created.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm font-semibold text-gray-700">Karyawan baru + PIN</p>
                      <button onClick={downloadImportResult} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                        Download daftar PIN (Excel)
                      </button>
                    </div>
                    <div className="border border-gray-200 rounded-lg max-h-40 overflow-y-auto divide-y divide-gray-50">
                      {importResult.created.map((c) => (
                        <div key={c.employeeId} className="flex items-center justify-between px-3 py-1.5 text-sm">
                          <span><span className="font-mono font-semibold">{c.employeeId}</span> · {c.name}</span>
                          <span className="font-mono font-bold text-indigo-700">{c.pin}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-amber-600 mt-1">Catat/Download PIN ini — karyawan wajib ganti PIN saat login pertama.</p>
                  </div>
                )}

                {importResult.skipped.length > 0 && (
                  <div className="mb-3">
                    <p className="text-sm font-semibold text-gray-700 mb-1.5">Baris dilewati</p>
                    <div className="border border-gray-200 rounded-lg max-h-32 overflow-y-auto divide-y divide-gray-50">
                      {importResult.skipped.map((s, idx) => (
                        <div key={idx} className="px-3 py-1.5 text-xs text-gray-600">
                          Baris {s.row} ({s.employeeId}): <span className="text-red-500">{s.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button onClick={closeImport} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold">Selesai</button>
              </div>
            ) : (
              <div>
                {/* Petunjuk + template */}
                <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-4">
                  <p className="text-sm font-semibold text-blue-800 mb-1">Cara import</p>
                  <ol className="text-xs text-blue-600 list-decimal list-inside space-y-0.5">
                    <li>Download template Excel di bawah</li>
                    <li>Isi data: <strong>NIK, Nama, Departemen</strong> wajib. Entitas, Tipe & PIN opsional.</li>
                    <li>Departemen: HR, Quality, EHS, Engineering, Finance, Production, Factory Planning, Plant</li>
                    <li>Entitas: GMI, GID, GAP, TG (kosong = GMI)</li>
                    <li>PIN kosong = default <strong>123456</strong> (karyawan wajib ganti saat login pertama)</li>
                    <li>Upload file, periksa preview, lalu klik Import</li>
                  </ol>
                  <button onClick={downloadTemplate} className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                    ⬇ Download Template Excel
                  </button>
                </div>

                {/* Upload */}
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile}
                  className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-semibold hover:file:bg-indigo-100 mb-3" />

                {importError && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{importError}</p>}

                {/* Preview */}
                {importRows.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-gray-700 mb-1.5">Preview — {importRows.length} baris</p>
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <div className="max-h-56 overflow-y-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-gray-50 sticky top-0">
                            <tr>
                              {["NIK", "Nama", "Departemen", "Entitas", "Tipe", "PIN"].map((h) => (
                                <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {importRows.map((r, idx) => (
                              <tr key={idx}>
                                <td className="px-3 py-1.5 font-mono">{r.employeeId}</td>
                                <td className="px-3 py-1.5">{r.name}</td>
                                <td className="px-3 py-1.5">{r.department}</td>
                                <td className="px-3 py-1.5">{r.entity}</td>
                                <td className="px-3 py-1.5">{r.employeeType}</td>
                                <td className="px-3 py-1.5 font-mono text-gray-400">{r.pin || "123456"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <button onClick={closeImport} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">Batal</button>
                  <button onClick={submitImport} disabled={saving || importRows.length === 0}
                    className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-semibold">
                    {saving ? "Mengimpor..." : `Import ${importRows.length || ""} Karyawan`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Tambah Karyawan Baru</h3>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">NIK *</label>
                  <input value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="EMP006" required />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Tipe</label>
                  <select value={form.employeeType} onChange={(e) => setForm({ ...form, employeeType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="KARYAWAN">Karyawan Tetap</option>
                    <option value="OUTSOURCING">Outsourcing</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Nama Lengkap *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Nama lengkap" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Departemen *</label>
                  <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required>
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Entitas *</label>
                  <select value={form.entity} onChange={(e) => setForm({ ...form, entity: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required>
                    {ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  PIN (6 digit) — kosongkan untuk pakai default <span className="font-mono font-bold">123456</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.initialPin}
                  onChange={(e) => setForm({ ...form, initialPin: e.target.value.replace(/\D/g, "") })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Kosong = default 123456"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setShowAdd(false)}
                  className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">Batal</button>
                <button type="submit" disabled={saving}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-semibold">
                  {saving ? "Menyimpan..." : "Tambahkan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editEmp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Edit — {editEmp.employeeId}</h3>
            <form onSubmit={handleEdit} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Nama Lengkap</label>
                <input value={editEmp.name} onChange={(e) => setEditEmp({ ...editEmp, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Departemen</label>
                  <select value={editEmp.department} onChange={(e) => setEditEmp({ ...editEmp, department: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Entitas</label>
                  <select value={editEmp.entity ?? "GMI"} onChange={(e) => setEditEmp({ ...editEmp, entity: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    {ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Tipe</label>
                <select value={editEmp.employeeType} onChange={(e) => setEditEmp({ ...editEmp, employeeType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="KARYAWAN">Karyawan Tetap</option>
                  <option value="OUTSOURCING">Outsourcing</option>
                </select>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setEditEmp(null)}
                  className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">Batal</button>
                <button type="submit" disabled={saving}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-semibold">
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PIN Modal — tampil setelah tambah/reset */}
      {pinModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl text-center">
            <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">PIN Karyawan</h3>
            <p className="text-sm text-gray-500 mb-4">
              <strong>{pinModal.emp.name}</strong> ({pinModal.emp.employeeId})
            </p>
            <div className="bg-indigo-50 border-2 border-indigo-300 rounded-xl py-4 mb-4">
              <p className="text-4xl font-bold font-mono tracking-widest text-indigo-700">{pinModal.pin}</p>
            </div>
            <p className="text-xs text-gray-400 mb-4">
              PIN tersimpan di sistem dan bisa dilihat kapanpun di tabel karyawan (ikon 👁️).
            </p>
            <button onClick={() => setPinModal(null)}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700">
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* QR Modal */}
      {qrModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl text-center">
            <p className="text-lg font-bold text-gray-900">{qrModal.emp.name}</p>
            <p className="text-sm text-gray-500 mb-1">{qrModal.emp.department}</p>
            <p className="text-xs font-mono text-gray-400 mb-4">NIK: {qrModal.emp.employeeId}</p>
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <img src={qrModal.dataUrl} alt="QR" className="w-60 h-60" />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => {
                const a = document.createElement("a");
                a.href = qrModal.dataUrl;
                a.download = `QR-${qrModal.emp.employeeId}.png`;
                a.click();
              }} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">
                Download PNG
              </button>
              <button onClick={() => setQrModal(null)}
                className="flex-1 py-2.5 bg-gray-800 text-white rounded-xl text-sm font-medium hover:bg-gray-700">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
