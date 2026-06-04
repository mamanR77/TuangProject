"use client";

import { useEffect, useState, useCallback } from "react";

type MealSession = { id: string; name: string; startTime: string; endTime: string };
type Shift = {
  id: string; name: string; shiftType: string;
  startTime: string; endTime: string; isActive: boolean;
  mealSessions: { mealSession: MealSession }[];
};
type Employee = { id: string; employeeId: string; name: string; department: string; employeeType: string };
type Assignment = {
  id: string; employeeId: string; shiftId: string; date: string;
  employee: Employee; shift: Shift;
};

const SHIFT_COLORS: Record<string, string> = {
  PAGI:  "bg-yellow-50 border-yellow-300 text-yellow-800",
  SIANG: "bg-blue-50 border-blue-300 text-blue-800",
  MALAM: "bg-indigo-50 border-indigo-300 text-indigo-800",
};

export default function ShiftsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sessions, setSessions] = useState<MealSession[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"assign" | "manage">("assign");

  // Assign state
  const [selectedShift, setSelectedShift] = useState("");
  const [selectedEmps, setSelectedEmps] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [empSearch, setEmpSearch] = useState("");

  // Manage shift modal
  const [showAddShift, setShowAddShift] = useState(false);
  const [editShift, setEditShift] = useState<Shift | null>(null);
  const [shiftForm, setShiftForm] = useState({ name: "", shiftType: "PAGI", startTime: "", endTime: "", mealSessionIds: [] as string[] });

  async function safeJson<T>(res: Response, fallback: T): Promise<T> {
    try {
      const text = await res.text();
      return text ? JSON.parse(text) : fallback;
    } catch { return fallback; }
  }

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [shiftsRes, empsRes, sessionsRes] = await Promise.all([
        fetch("/api/shifts"),
        fetch("/api/employees?active=true"),
        fetch("/api/meals"),
      ]);
      setShifts(await safeJson(shiftsRes, []));
      setEmployees(await safeJson(empsRes, []));
      setSessions(await safeJson(sessionsRes, []));
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  const fetchAssignments = useCallback(async () => {
    try {
      const res = await fetch(`/api/shifts/assign?date=${date}`);
      setAssignments(await safeJson(res, []));
    } catch { setAssignments([]); }
  }, [date]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => { fetchAssignments(); }, [fetchAssignments]);

  const assignedEmpIds = new Set(assignments.map((a) => a.employeeId));
  const filteredEmps = employees.filter((e) =>
    !empSearch || e.name.toLowerCase().includes(empSearch.toLowerCase()) ||
    e.employeeId.toLowerCase().includes(empSearch.toLowerCase()) ||
    e.department.toLowerCase().includes(empSearch.toLowerCase())
  );

  function toggleEmp(id: string) {
    setSelectedEmps((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleAssign() {
    if (!selectedShift || selectedEmps.size === 0) return;
    setSaving(true);
    await fetch("/api/shifts/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeIds: Array.from(selectedEmps), shiftId: selectedShift, date }),
    });
    setSelectedEmps(new Set());
    await fetchAssignments();
    setSaving(false);
  }

  async function handleRemoveAssignment(empId: string) {
    await fetch("/api/shifts/assign", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: empId, date }),
    });
    await fetchAssignments();
  }

  async function handleSaveShift(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    if (editShift) {
      await fetch(`/api/shifts/${editShift.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shiftForm),
      });
      setEditShift(null);
    } else {
      await fetch("/api/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shiftForm),
      });
      setShowAddShift(false);
    }
    setShiftForm({ name: "", shiftType: "PAGI", startTime: "", endTime: "", mealSessionIds: [] });
    await fetchAll();
    setSaving(false);
  }

  const todayLabel = new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long",
  });

  // Group assignments by shift
  const byShift: Record<string, Assignment[]> = {};
  for (const a of assignments) {
    if (!byShift[a.shiftId]) byShift[a.shiftId] = [];
    byShift[a.shiftId].push(a);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shift & Jadwal</h1>
          <p className="text-sm text-gray-500 mt-1">Kelola shift dan assign karyawan</p>
        </div>
        <div className="flex gap-2">
          <div className="flex bg-gray-100 rounded-xl p-1">
            <button onClick={() => setActiveTab("assign")}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${activeTab === "assign" ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"}`}>
              Assign Jadwal
            </button>
            <button onClick={() => setActiveTab("manage")}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${activeTab === "manage" ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"}`}>
              Kelola Shift
            </button>
          </div>
        </div>
      </div>

      {/* TAB: ASSIGN JADWAL */}
      {activeTab === "assign" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Kiri: Form assign */}
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Assign Shift ke Karyawan</h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-600 block mb-1">Tanggal</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <p className="text-xs text-gray-400 mt-1">{todayLabel}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 block mb-1">Shift</label>
                  <select value={selectedShift} onChange={(e) => setSelectedShift(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="">-- Pilih Shift --</option>
                    {shifts.filter((s) => s.isActive).map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 block mb-1">
                    Pilih Karyawan ({selectedEmps.size} dipilih)
                  </label>
                  <input value={empSearch} onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Cari karyawan..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <div className="border border-gray-200 rounded-xl divide-y divide-gray-50 max-h-64 overflow-y-auto">
                    {filteredEmps.length === 0 ? (
                      <p className="text-center py-4 text-sm text-gray-400">Tidak ada karyawan</p>
                    ) : filteredEmps.map((emp) => {
                      const isAssigned = assignedEmpIds.has(emp.id);
                      const isSelected = selectedEmps.has(emp.id);
                      return (
                        <label key={emp.id} className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-gray-50 ${isAssigned ? "opacity-50" : ""}`}>
                          <input type="checkbox" checked={isSelected} disabled={isAssigned}
                            onChange={() => toggleEmp(emp.id)}
                            className="rounded border-gray-300 text-indigo-600" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{emp.name}</p>
                            <p className="text-xs text-gray-400">{emp.employeeId} · {emp.department}</p>
                          </div>
                          {isAssigned && <span className="text-xs text-green-600 shrink-0">Sudah assign</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <button onClick={handleAssign} disabled={saving || !selectedShift || selectedEmps.size === 0}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl text-sm transition-colors">
                  {saving ? "Menyimpan..." : `Assign ${selectedEmps.size} Karyawan ke Shift`}
                </button>
              </div>
            </div>
          </div>

          {/* Kanan: Hasil assignment hari ini */}
          <div className="bg-white rounded-xl shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Assignment {todayLabel}</h3>
              <span className="text-sm text-gray-500">{assignments.length} karyawan</span>
            </div>
            {assignments.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-400">
                Belum ada karyawan yang di-assign untuk tanggal ini
              </div>
            ) : (
              <div className="space-y-3">
                {shifts.map((shift) => {
                  const shiftAssigns = byShift[shift.id] ?? [];
                  if (shiftAssigns.length === 0) return null;
                  return (
                    <div key={shift.id} className={`rounded-xl border p-3 ${SHIFT_COLORS[shift.shiftType] ?? "bg-gray-50 border-gray-200"}`}>
                      <p className="text-xs font-bold uppercase tracking-wide mb-2">
                        {shift.name} · {shift.startTime}–{shift.endTime} ({shiftAssigns.length} orang)
                      </p>
                      <div className="space-y-1">
                        {shiftAssigns.map((a) => (
                          <div key={a.id} className="flex items-center justify-between bg-white/70 rounded-lg px-3 py-1.5">
                            <div>
                              <span className="text-sm font-medium">{a.employee.name}</span>
                              <span className="text-xs text-gray-500 ml-2">{a.employee.employeeId}</span>
                            </div>
                            <button onClick={() => handleRemoveAssignment(a.employeeId)}
                              className="text-xs text-red-400 hover:text-red-600 ml-2">Hapus</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: KELOLA SHIFT */}
      {activeTab === "manage" && (
        <div>
          <div className="flex justify-end mb-4">
            <button onClick={() => { setShowAddShift(true); setShiftForm({ name: "", shiftType: "PAGI", startTime: "", endTime: "", mealSessionIds: [] }); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Tambah Shift
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {shifts.map((shift) => (
              <div key={shift.id} className={`bg-white rounded-xl shadow-sm border p-5 ${!shift.isActive ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-semibold text-gray-900">{shift.name}</p>
                    <p className="text-sm text-gray-500">{shift.startTime} – {shift.endTime}</p>
                    <span className={`inline-block mt-1 text-xs font-medium px-2 py-0.5 rounded-full border ${SHIFT_COLORS[shift.shiftType]}`}>
                      {shift.shiftType}
                    </span>
                  </div>
                  <button onClick={() => { setEditShift(shift); setShiftForm({ name: shift.name, shiftType: shift.shiftType, startTime: shift.startTime, endTime: shift.endTime, mealSessionIds: shift.mealSessions.map((ms) => ms.mealSession.id) }); }}
                    className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1.5">Sesi Makan:</p>
                  {shift.mealSessions.length === 0 ? (
                    <p className="text-xs text-gray-400">Belum ada sesi makan</p>
                  ) : shift.mealSessions.map(({ mealSession }) => (
                    <div key={mealSession.id} className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1 mb-1">
                      {mealSession.name} · {mealSession.startTime}–{mealSession.endTime}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add/Edit Shift Modal */}
      {(showAddShift || editShift) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{editShift ? "Edit Shift" : "Tambah Shift Baru"}</h3>
            <form onSubmit={handleSaveShift} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Nama Shift</label>
                <input value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Contoh: Shift Pagi" required />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Tipe Shift</label>
                <select value={shiftForm.shiftType} onChange={(e) => setShiftForm({ ...shiftForm, shiftType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="PAGI">Pagi</option>
                  <option value="SIANG">Siang</option>
                  <option value="MALAM">Malam</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Jam Mulai</label>
                  <input type="time" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Jam Selesai</label>
                  <input type="time" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Sesi Makan (bisa pilih lebih dari 1)</label>
                <div className="border border-gray-200 rounded-xl divide-y max-h-40 overflow-y-auto">
                  {sessions.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                      <input type="checkbox"
                        checked={shiftForm.mealSessionIds.includes(s.id)}
                        onChange={(e) => {
                          const ids = e.target.checked
                            ? [...shiftForm.mealSessionIds, s.id]
                            : shiftForm.mealSessionIds.filter((id) => id !== s.id);
                          setShiftForm({ ...shiftForm, mealSessionIds: ids });
                        }}
                        className="rounded border-gray-300 text-indigo-600" />
                      <span className="text-sm text-gray-700">{s.name} ({s.startTime}–{s.endTime})</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => { setShowAddShift(false); setEditShift(null); }}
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
    </div>
  );
}
