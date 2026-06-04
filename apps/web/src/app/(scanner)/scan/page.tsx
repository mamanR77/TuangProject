"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";

// Subset API html5-qrcode yang kita pakai
type QrScanner = {
  start: (
    camera: { facingMode: string },
    config: object,
    onSuccess: (text: string) => void,
    onError: () => void
  ) => Promise<void>;
  stop: () => Promise<void>;
  getState?: () => number;
  clear?: () => void;
};

type ScanResult = {
  success: boolean;
  status: string;
  message: string;
  person?: { name: string; type: string; nik?: string; department?: string; company?: string };
  claimedAt?: string;
};

const STATUS_CONFIG: Record<string, { bg: string; border: string; icon: string; label: string }> = {
  SUCCESS:         { bg: "bg-green-50",  border: "border-green-400", icon: "✓", label: "BERHASIL" },
  REPEAT:          { bg: "bg-amber-50",  border: "border-amber-400", icon: "!", label: "PENGAMBILAN ULANG" },
  TOO_SOON:        { bg: "bg-yellow-50", border: "border-yellow-400",icon: "⏱", label: "BARU SAJA SCAN" },
  DOUBLE_CLAIM:    { bg: "bg-red-50",    border: "border-red-400",   icon: "✕", label: "DOUBLE AMBIL" },
  OUT_OF_SCHEDULE: { bg: "bg-yellow-50", border: "border-yellow-400",icon: "⚠", label: "DI LUAR JAM" },
  NOT_FOUND:       { bg: "bg-red-50",    border: "border-red-400",   icon: "✕", label: "TIDAK TERDAFTAR" },
  INVALID_QR:      { bg: "bg-red-50",    border: "border-red-400",   icon: "✕", label: "QR TIDAK VALID" },
};

const LOCATION_OPTS = [
  { key: "KANTIN", label: "Kantin 2nd Fl", mode: "scan" },
  { key: "POS", label: "Pos Security", mode: "bulk" },
  { key: "WAREHOUSE", label: "Warehouse", mode: "bulk" },
] as const;
type LocKey = typeof LOCATION_OPTS[number]["key"];

export default function ScanPage() {
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrRef = useRef<unknown>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const resultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cooldownUntilRef = useRef<number>(0);
  const RESULT_MS = 5000;

  // Lokasi petugas (Kantin = scan individual; Pos/WH = ambil kolektif)
  const [scanLocation, setScanLocation] = useState<LocKey>("KANTIN");
  const locationRef = useRef<LocKey>("KANTIN");
  const currentMode = LOCATION_OPTS.find((l) => l.key === scanLocation)!.mode;
  // Jenis pengambilan: Makan utama atau Snack (utk long-shift 12 jam)
  const [claimType, setClaimType] = useState<"MEAL" | "SNACK">("MEAL");
  const claimTypeRef = useRef<"MEAL" | "SNACK">("MEAL");
  // Form ambil kolektif (POS/WH)
  const [bulkPic, setBulkPic] = useState("");
  const [bulkQty, setBulkQty] = useState("");
  const [bulkSession, setBulkSession] = useState("");
  const [sessions, setSessions] = useState<{ id: string; name: string; startTime: string; endTime: string }[]>([]);

  useEffect(() => {
    fetch("/api/meals").then((r) => r.ok ? r.text() : "").then((t) => { if (t) setSessions(JSON.parse(t)); }).catch(() => {});
  }, []);

  async function sendScan(body: Record<string, string>) {
    if (submitting) return;
    setSubmitting(true);
    cooldownUntilRef.current = Date.now() + RESULT_MS;
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, location: locationRef.current, claimType: claimTypeRef.current }),
      });
      const text = await res.text();
      const data: ScanResult = text ? JSON.parse(text) : { success: false, status: "ERROR", message: "Respon kosong" };
      setScanResult(data);
      if (resultTimerRef.current) clearTimeout(resultTimerRef.current);
      resultTimerRef.current = setTimeout(() => setScanResult(null), RESULT_MS);
    } catch {
      setScanResult({ success: false, status: "ERROR", message: "Koneksi error, coba lagi" });
    } finally {
      setSubmitting(false);
    }
  }

  async function processScan(qrPayload: string) {
    await sendScan({ qrPayload });
  }

  async function submitBulk(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkSession || !bulkPic.trim() || !bulkQty || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/bulk-pickup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location: scanLocation, mealSessionId: bulkSession, picName: bulkPic.trim(), qty: parseInt(bulkQty) }),
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : { success: false, message: "Respon kosong" };
      setScanResult({ success: !!data.success, status: data.success ? "SUCCESS" : "ERROR", message: data.message ?? "Gagal" });
      if (data.success) { setBulkPic(""); setBulkQty(""); }
      if (resultTimerRef.current) clearTimeout(resultTimerRef.current);
      resultTimerRef.current = setTimeout(() => setScanResult(null), RESULT_MS);
    } catch {
      setScanResult({ success: false, status: "ERROR", message: "Koneksi error" });
    } finally {
      setSubmitting(false);
    }
  }

  // Sinkron lokasi ke ref (dipakai closure kamera)
  useEffect(() => { locationRef.current = scanLocation; }, [scanLocation]);
  useEffect(() => { claimTypeRef.current = claimType; }, [claimType]);

  useEffect(() => {
    // Kamera hanya untuk mode scan (Kantin)
    if (currentMode !== "scan") return;
    let cancelled = false;
    let started = false; // true setelah start() (termasuk video.play) resolve
    let scanner: QrScanner | null = null;

    // stop() pada html5-qrcode MELEMPAR error sinkron bila scanner belum running/paused.
    // Bungkus try/catch + cek state agar tidak memunculkan Runtime Error.
    const safeStop = (s: QrScanner) => {
      try {
        const state = s.getState?.();
        // 2 = SCANNING, 3 = PAUSED → baru boleh stop
        if (state === undefined || state === 2 || state === 3) {
          s.stop().then(() => { try { s.clear?.(); } catch { /* abaikan */ } }).catch(() => {});
        } else {
          try { s.clear?.(); } catch { /* abaikan */ }
        }
      } catch { /* scanner belum running — abaikan */ }
    };

    async function startScanner() {
      if (!scannerRef.current) return;
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled) return; // effect sudah di-cleanup sebelum import selesai
      const instance = new Html5Qrcode("qr-reader") as unknown as QrScanner;
      scanner = instance;
      html5QrRef.current = instance;
      setScanning(true);
      try {
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decodedText: string) => {
            if (Date.now() < cooldownUntilRef.current) return;
            await processScan(decodedText);
          },
          () => {}
        );
        started = true;
        // Bila effect sudah di-cleanup saat start masih berjalan, baru hentikan
        // SEKARANG (play() sudah resolve, jadi tidak memicu AbortError)
        if (cancelled) safeStop(instance);
      } catch {
        setScanning(false);
      }
    }

    startScanner();
    return () => {
      cancelled = true;
      // Hanya stop bila start() (video.play) sudah resolve. Bila masih pending,
      // biarkan handler setelah await yang menghentikan → cegah AbortError "play() interrupted".
      if (scanner && started) safeStop(scanner);
      scanner = null;
      html5QrRef.current = null;
      setScanning(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMode]);

  const resultConfig = scanResult ? (STATUS_CONFIG[scanResult.status] ?? STATUS_CONFIG.INVALID_QR) : null;

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center p-4 pt-8">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="relative text-center mb-6">
          <h1 className="text-xl font-bold text-white">Scanner Catering</h1>
          <p className="text-sm text-gray-400 mt-1">
            {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="absolute right-0 top-0 flex items-center gap-1.5 text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Keluar
          </button>
        </div>

        {/* Pemilih Lokasi Petugas */}
        <div className="mb-3">
          <p className="text-xs text-gray-400 mb-1.5">Lokasi penyajian:</p>
          <div className="flex gap-1 bg-gray-800 rounded-xl p-1">
            {LOCATION_OPTS.map((l) => (
              <button key={l.key} onClick={() => { setScanLocation(l.key); setScanResult(null); }}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${scanLocation === l.key ? "bg-indigo-600 text-white" : "text-gray-400 hover:text-white"}`}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            {currentMode === "scan" ? "Karyawan scan QR sendiri (1 orang = 1 porsi)" : "PIC ambil kolektif (1 transaksi banyak porsi)"}
          </p>
        </div>

        {/* Jenis pengambilan — Makan / Snack (hanya mode scan Kantin) */}
        {currentMode === "scan" && (
          <div className="mb-3">
            <p className="text-xs text-gray-400 mb-1.5">Jenis pengambilan:</p>
            <div className="flex gap-1 bg-gray-800 rounded-xl p-1">
              {([{ k: "MEAL", label: "Makan" }, { k: "SNACK", label: "Snack" }] as const).map((j) => (
                <button key={j.k} onClick={() => { setClaimType(j.k); setScanResult(null); }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${claimType === j.k ? (j.k === "SNACK" ? "bg-amber-500 text-white" : "bg-indigo-600 text-white") : "text-gray-400 hover:text-white"}`}>
                  {j.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              {claimType === "SNACK" ? "Snack untuk pekerja long-shift (12 jam) di akhir kerja" : "Hak makan utama per sesi"}
            </p>
          </div>
        )}

        {/* Result Banner */}
        {scanResult && resultConfig && (
          <div className={`mb-4 p-4 rounded-2xl border-2 ${resultConfig.bg} ${resultConfig.border} transition-all`}>
            <div className="flex items-start gap-3">
              <span className={`text-2xl font-bold ${
                scanResult.status === "SUCCESS" ? "text-green-600" :
                scanResult.status === "REPEAT" || scanResult.status === "TOO_SOON" ? "text-amber-600" :
                "text-red-500"
              }`}>
                {resultConfig.icon}
              </span>
              <div className="flex-1">
                <p className={`text-xs font-bold uppercase tracking-wide mb-0.5 ${
                  scanResult.status === "SUCCESS" ? "text-green-700" :
                  scanResult.status === "REPEAT" || scanResult.status === "TOO_SOON" ? "text-amber-700" :
                  "text-red-700"
                }`}>
                  {resultConfig.label}
                </p>
                <p className="text-sm font-medium text-gray-800">{scanResult.message}</p>
                {scanResult.person && (
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      scanResult.person.type === "TAMU" ? "bg-green-100 text-green-700" :
                      scanResult.person.type === "OUTSOURCING" ? "bg-purple-100 text-purple-700" :
                      "bg-blue-100 text-blue-700"
                    }`}>
                      {scanResult.person.type === "KARYAWAN" ? "Karyawan Tetap" : scanResult.person.type}
                    </span>
                    {scanResult.person.nik && <span className="text-xs text-gray-500">NIK: {scanResult.person.nik}</span>}
                    {scanResult.person.department && <span className="text-xs text-gray-500">{scanResult.person.department}</span>}
                    {scanResult.person.company && <span className="text-xs text-gray-500">{scanResult.person.company}</span>}
                  </div>
                )}
                {scanResult.claimedAt && (
                  <p className="text-xs text-green-600 mt-1 font-medium">
                    Tercatat: {new Date(scanResult.claimedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} WIB
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Mode AMBIL KOLEKTIF (Pos Security / Warehouse) */}
        {currentMode === "bulk" && (
          <div className="bg-gray-800 rounded-2xl p-5">
            <p className="text-sm font-semibold text-white text-center mb-1">
              Ambil Kolektif — {LOCATION_OPTS.find((l) => l.key === scanLocation)!.label}
            </p>
            <p className="text-xs text-gray-500 mb-4 text-center">PIC ambil banyak porsi sekaligus untuk lokasi ini</p>
            <form onSubmit={submitBulk} className="space-y-3">
              <div>
                <label className="text-xs text-gray-400 block mb-1">Pilih Shift / Sesi Makan</label>
                <div className="grid grid-cols-1 gap-1.5">
                  {sessions.map((s) => (
                    <button key={s.id} type="button" onClick={() => setBulkSession(s.id)}
                      className={`px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors ${bulkSession === s.id ? "bg-indigo-600 text-white" : "bg-gray-700 text-gray-300 hover:bg-gray-600"}`}>
                      {s.name} <span className={`text-xs ${bulkSession === s.id ? "text-indigo-200" : "text-gray-500"}`}>· {s.startTime}–{s.endTime}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 block mb-1">Nama PIC</label>
                <input type="text" value={bulkPic} onChange={(e) => setBulkPic(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Nama penanggung jawab" autoComplete="off" />
              </div>
              <div>
                <label className="text-xs text-gray-400 block mb-1">Jumlah Porsi Diambil</label>
                <input type="text" inputMode="numeric" value={bulkQty}
                  onChange={(e) => setBulkQty(e.target.value.replace(/\D/g, ""))}
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-xl text-white placeholder-gray-400 font-bold text-center text-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="0" />
              </div>
              <button type="submit" disabled={submitting || !bulkSession || !bulkPic.trim() || !bulkQty}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-900 text-white font-semibold rounded-xl transition-colors">
                {submitting ? "Memproses..." : "Catat Pengambilan"}
              </button>
            </form>
          </div>
        )}

        {/* Camera Scanner — hanya Kantin */}
        {currentMode === "scan" && (
          <div className="bg-gray-800 rounded-2xl overflow-hidden">
            <div id="qr-reader" ref={scannerRef} className="w-full" />
            {!scanning && (
              <div className="flex items-center justify-center h-48">
                <p className="text-gray-400 text-sm">Memuat kamera...</p>
              </div>
            )}
            <div className="px-4 py-3 text-center">
              <p className="text-xs text-gray-500">Arahkan kamera ke QR code karyawan, outsourcing, atau tamu</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
