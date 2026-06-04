"use client";

import { useEffect, useState, Fragment } from "react";
import QRCode from "qrcode";

type MealSession = { id: string; name: string; startTime: string; endTime: string };
type GuestMeal = {
  id: string;
  name: string;
  company: string | null;
  purpose: string | null;
  phone: string | null;
  picName: string | null;
  picDepartment: string | null;
  accessCode: string;
  date: string;
  mealSession: { name: string };
  qrGeneratedAt: string | null;
  isUsed: boolean;
  usedAt: string | null;
  notes: string | null;
  createdAt: string;
};

const STATUS_CONFIG = {
  used:      { label: "Sudah Scan",       cls: "bg-green-100 text-green-700" },
  generated: { label: "QR Sudah Di-buka", cls: "bg-blue-100 text-blue-700" },
  pending:   { label: "Menunggu",         cls: "bg-yellow-100 text-yellow-700" },
};

function getStatus(g: GuestMeal) {
  if (g.isUsed) return "used";
  if (g.qrGeneratedAt) return "generated";
  return "pending";
}

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export default function GuestsPage() {
  const [guests, setGuests] = useState<GuestMeal[]>([]); // hari ini + besok
  const [sessions, setSessions] = useState<MealSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrModal, setQrModal] = useState<{ name: string; code: string; session: string; dataUrl: string } | null>(null);
  // Riwayat
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<GuestMeal[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const todayStr = ymd(new Date());
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = ymd(tomorrow);

  async function showQR(guestId: string) {
    const res = await fetch(`/api/guests/${guestId}/qr`);
    if (!res.ok) { alert("Gagal generate QR"); return; }
    const data = await res.json();
    const dataUrl = await QRCode.toDataURL(data.qrPayload, {
      width: 320, margin: 2,
      color: { dark: "#1e293b", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
    setQrModal({ name: data.guest.name, code: data.guest.accessCode, session: data.guest.mealSession, dataUrl });
    fetchGuests();
  }

  // Form state — visitDate default hari ini
  const [form, setForm] = useState({
    name: "", company: "", purpose: "", phone: "",
    mealSessionId: "", notes: "", picName: "", picDepartment: "",
    visitDate: todayStr,
  });

  async function safeJson<T>(res: Response, fallback: T): Promise<T> {
    try { const t = await res.text(); return t ? JSON.parse(t) : fallback; }
    catch { return fallback; }
  }

  // Tampilan utama: hari ini sampai besok saja
  async function fetchGuests() {
    setLoading(true);
    try {
      const res = await fetch(`/api/guests?from=${todayStr}&to=${tomorrowStr}`);
      setGuests(await safeJson(res, []));
    } catch { setGuests([]); }
    finally { setLoading(false); }
  }

  async function fetchSessions() {
    try {
      const res = await fetch("/api/meals");
      if (res.ok) setSessions(await safeJson(res, []));
    } catch { setSessions([]); }
  }

  async function openHistory() {
    setShowHistory(true);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/guests?all=true`);
      setHistory(await safeJson(res, []));
    } catch { setHistory([]); }
    finally { setHistoryLoading(false); }
  }

  useEffect(() => { fetchGuests(); fetchSessions(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.mealSessionId || !form.visitDate) return;
    setSaving(true);
    const visitDate = form.visitDate;
    await fetch("/api/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, date: visitDate }),
    });
    setForm({ name: "", company: "", purpose: "", phone: "", mealSessionId: "", notes: "", picName: "", picDepartment: "", visitDate: todayStr });
    setShowForm(false);
    setSaving(false);
    await fetchGuests();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus data tamu ini?")) return;
    await fetch("/api/guests", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchGuests();
  }

  function copyCode(code: string) {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manajemen Tamu</h1>
          <p className="text-sm text-gray-500 mt-1">Tamu hari ini & besok · {guests.length} tamu</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openHistory}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Detail / Riwayat
          </button>
          <button
            onClick={() => { setForm((f) => ({ ...f, visitDate: todayStr })); setShowForm(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Tambah Tamu
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {(["pending", "generated", "used"] as const).map((s) => {
          const cfg = STATUS_CONFIG[s];
          const count = guests.filter((g) => getStatus(g) === s).length;
          return (
            <div key={s} className="bg-white rounded-xl p-4 shadow-sm">
              <p className="text-2xl font-bold text-gray-900">{count}</p>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${cfg.cls}`}>{cfg.label}</span>
            </div>
          );
        })}
      </div>

      {/* Info box */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-6 flex items-start gap-3">
        <svg className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div>
          <p className="text-sm font-semibold text-blue-800">Cara kerja kode tamu</p>
          <p className="text-xs text-blue-600 mt-0.5">
            Setelah tambah tamu, sistem generate kode unik (contoh: <code className="font-mono bg-blue-100 px-1 rounded">TAMU-AB12CD</code>).
            Berikan kode ke tamu melalui WhatsApp/verbal. Tamu masuk ke <strong>Tuang.com/tamu</strong>, masukkan kode, dan dapat QR untuk scan di petugas catering.
          </p>
        </div>
      </div>

      {/* Guest List */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Memuat...</div>
      ) : guests.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm py-16 text-center">
          <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-500">Belum ada tamu terdaftar</p>
          <p className="text-xs text-gray-400 mt-1">Klik "Tambah Tamu" untuk mendaftarkan tamu</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="divide-y divide-gray-50">
            {guests.map((g, i) => {
              const status = getStatus(g);
              const cfg = STATUS_CONFIG[status];
              const gDay = ymd(new Date(g.date));
              const showHeader = i === 0 || gDay !== ymd(new Date(guests[i - 1].date));
              const dDate = new Date(g.date);
              return (
                <Fragment key={g.id}>
                  {showHeader && (
                    <div className="px-5 py-2 bg-gray-50 border-y border-gray-100">
                      <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">
                        {HARI[dDate.getDay()]}, {dDate.toLocaleDateString("id-ID", { day: "numeric", month: "long" })}
                        {gDay === todayStr && <span className="ml-2 text-indigo-600">• Hari Ini</span>}
                        {gDay === tomorrowStr && <span className="ml-2 text-amber-600">• Besok</span>}
                      </p>
                    </div>
                  )}
                <div className="px-5 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-semibold text-gray-900">{g.name}</p>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${cfg.cls}`}>{cfg.label}</span>
                      </div>
                      {g.company && <p className="text-sm text-gray-500">{g.company}</p>}
                      {g.purpose && <p className="text-xs text-gray-400">Keperluan: {g.purpose}</p>}
                      {g.phone && <p className="text-xs text-gray-400">HP: {g.phone}</p>}
                      {(g.picName || g.picDepartment) && (
                        <p className="text-xs text-indigo-500 mt-0.5">
                          PIC: {g.picName ?? "-"}{g.picDepartment ? ` · ${g.picDepartment}` : ""}
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-1">
                        Kunjungan: {new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(g.date))} · {g.mealSession.name}
                      </p>
                      {g.isUsed && g.usedAt && (
                        <p className="text-xs text-green-600 mt-0.5">
                          Scan pukul {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(g.usedAt))}
                        </p>
                      )}
                    </div>

                    {/* Access Code */}
                    <div className="text-right shrink-0">
                      <p className="text-xs text-gray-400 mb-1">Kode Tamu</p>
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200">
                          {g.accessCode}
                        </code>
                        <button
                          onClick={() => copyCode(g.accessCode)}
                          title="Salin kode"
                          className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-400 hover:text-gray-600 transition-colors"
                        >
                          {copiedCode === g.accessCode ? (
                            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center justify-end gap-3 mt-2">
                        {!g.isUsed && (
                          <button onClick={() => showQR(g.id)}
                            className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                            </svg>
                            Lihat / Kirim QR
                          </button>
                        )}
                        {!g.isUsed && (
                          <button onClick={() => handleDelete(g.id)} className="text-xs text-red-400 hover:text-red-600">
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Riwayat / Detail Tamu */}
      {showHistory && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Riwayat Tamu</h3>
                <p className="text-xs text-gray-400">{history.length} tamu (terbaru di atas)</p>
              </div>
              <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Ringkasan */}
            {!historyLoading && history.length > 0 && (
              <div className="grid grid-cols-3 gap-3 px-6 py-3 border-b border-gray-100">
                <div className="text-center">
                  <p className="text-xl font-bold text-gray-900">{history.length}</p>
                  <p className="text-xs text-gray-500">Total Tamu</p>
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold text-green-600">{history.filter((g) => g.isUsed).length}</p>
                  <p className="text-xs text-gray-500">Sudah Makan</p>
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold text-amber-600">{history.filter((g) => !g.isUsed).length}</p>
                  <p className="text-xs text-gray-500">Belum Makan</p>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              {historyLoading ? (
                <div className="py-16 text-center text-gray-400">Memuat riwayat...</div>
              ) : history.length === 0 ? (
                <div className="py-16 text-center text-gray-400">Belum ada riwayat tamu</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      {["Tanggal", "Nama / Perusahaan", "PIC", "Sesi", "Status"].map((h) => (
                        <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {history.map((g) => {
                      const d = new Date(g.date);
                      const isPast = ymd(d) < todayStr;
                      return (
                        <tr key={g.id} className={isPast ? "bg-gray-50/40" : ""}>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className="text-gray-700">{d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</span>
                            {ymd(d) === todayStr && <span className="ml-1 text-xs text-indigo-600">(hari ini)</span>}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-gray-900">{g.name}</p>
                            {g.company && <p className="text-xs text-gray-400">{g.company}</p>}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 text-xs">
                            {g.picName ?? "-"}{g.picDepartment ? ` · ${g.picDepartment}` : ""}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600">{g.mealSession.name}</td>
                          <td className="px-4 py-2.5">
                            {g.isUsed ? (
                              <span className="text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                                Makan {g.usedAt ? new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(g.usedAt)) : ""}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">Belum makan</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-6 py-3 border-t border-gray-100">
              <button onClick={() => setShowHistory(false)} className="w-full py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-xl text-sm font-medium">Tutup</button>
            </div>
          </div>
        </div>
      )}

      {/* QR Modal — Business Support lihat/kirim QR tamu */}
      {qrModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl text-center">
            <div className="inline-flex items-center gap-1.5 bg-green-100 text-green-700 text-xs font-semibold px-3 py-1 rounded-full mb-3">Tamu</div>
            <p className="text-lg font-bold text-gray-900">{qrModal.name}</p>
            <p className="text-xs text-gray-500 mb-1">{qrModal.session}</p>
            <p className="text-xs font-mono text-gray-400 mb-4">{qrModal.code}</p>
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <img src={qrModal.dataUrl} alt="QR Tamu" className="w-60 h-60" />
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 mb-4 text-left">
              <p className="text-xs text-amber-700">Download lalu kirim QR ini ke tamu via WhatsApp. Berlaku hari ini, sekali pakai.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => {
                const a = document.createElement("a");
                a.href = qrModal.dataUrl;
                a.download = `QR-Tamu-${qrModal.name.replace(/\s+/g, "-")}.png`;
                a.click();
              }} className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold">
                Download QR
              </button>
              <button onClick={() => setQrModal(null)}
                className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">Tutup</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Guest Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Daftarkan Tamu</h3>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Nama Tamu *</label>
                <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Nama lengkap tamu" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Tanggal Kunjungan *</label>
                <input type="date" value={form.visitDate} onChange={(e) => setForm({...form, visitDate: e.target.value})} required
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <p className="text-xs text-gray-400 mt-1">QR hanya bisa di-scan pada tanggal ini.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1">Perusahaan</label>
                  <input value={form.company} onChange={(e) => setForm({...form, company: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Nama perusahaan" />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1">No. HP</label>
                  <input value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="08xx-xxxx-xxxx" />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Keperluan</label>
                <input value={form.purpose} onChange={(e) => setForm({...form, purpose: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Misal: Rapat dengan manajemen, audit, dll" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1">PIC Tamu</label>
                  <input value={form.picName} onChange={(e) => setForm({...form, picName: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Karyawan penanggung jawab" />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1">Dept PIC</label>
                  <select value={form.picDepartment} onChange={(e) => setForm({...form, picDepartment: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="">-- Pilih dept --</option>
                    {["HR","Quality","EHS","Engineering","Finance","Production","Factory Planning","Plant"].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Sesi Makan *</label>
                <select value={form.mealSessionId} onChange={(e) => setForm({...form, mealSessionId: e.target.value})} required
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">-- Pilih sesi makan --</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Catatan (opsional)</label>
                <input value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Catatan tambahan" />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)}
                  className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">
                  Batal
                </button>
                <button type="submit" disabled={saving || !form.name || !form.mealSessionId || !form.visitDate}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-semibold">
                  {saving ? "Mendaftarkan..." : "Daftarkan & Generate Kode"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
