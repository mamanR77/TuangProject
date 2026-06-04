"use client";

import { useState } from "react";
import QRCode from "qrcode";

type GuestInfo = {
  name: string;
  company: string | null;
  purpose: string | null;
  mealSession: string;
  mealTime: string;
};

export default function TamuPage() {
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"input" | "qr">("input");
  const [guest, setGuest] = useState<GuestInfo | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const today = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError("");

    const res = await fetch("/api/guest-qr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: code.trim().toUpperCase() }),
    });
    const data = await res.json();
    setLoading(false);

    if (data.valid) {
      setGuest(data.guest);
      const dataUrl = await QRCode.toDataURL(data.qrPayload, {
        width: 260,
        margin: 2,
        color: { dark: "#1e293b", light: "#ffffff" },
        errorCorrectionLevel: "M",
      });
      setQrDataUrl(dataUrl);
      setStep("qr");
    } else {
      setError(data.message);
    }
  }

  function reset() {
    setStep("input");
    setCode("");
    setGuest(null);
    setQrDataUrl("");
    setError("");
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-green-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-green-600 rounded-2xl mb-3">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-800">Portal Tamu</h1>
          <p className="text-sm text-slate-500 mt-0.5">{today}</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          {step === "input" ? (
            <div className="p-6">
              <h2 className="text-base font-semibold text-slate-800 mb-1">Masukkan Kode Tamu</h2>
              <p className="text-sm text-slate-500 mb-4">
                Kode diperoleh dari tim Business Support saat registrasi tamu
              </p>

              <form onSubmit={handleSubmit} className="space-y-3">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500 text-center text-lg font-mono tracking-widest uppercase"
                  placeholder="TAMU-XXXXXX"
                  maxLength={11}
                  autoComplete="off"
                  autoFocus
                />

                {error && (
                  <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2.5">
                    <svg className="w-4 h-4 mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !code.trim()}
                  className="w-full py-3 bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white font-semibold rounded-xl transition-colors"
                >
                  {loading ? "Memverifikasi..." : "Dapatkan QR Makan"}
                </button>
              </form>

              <div className="mt-4 p-3 bg-slate-50 rounded-xl">
                <p className="text-xs text-slate-500 text-center">
                  Belum punya kode? Hubungi tim Business Support untuk mendaftarkan diri sebagai tamu
                </p>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center">
              {/* Guest badge */}
              <div className="inline-flex items-center gap-1.5 bg-green-100 text-green-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
                Tamu
              </div>

              <p className="text-xl font-bold text-slate-900">{guest?.name}</p>
              {guest?.company && <p className="text-sm text-slate-500 mt-0.5">{guest.company}</p>}
              {guest?.purpose && <p className="text-xs text-slate-400 mt-0.5">Keperluan: {guest.purpose}</p>}

              <div className="flex justify-center my-4">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                  {qrDataUrl && <img src={qrDataUrl} alt="QR Code" className="w-52 h-52" />}
                </div>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4 text-left">
                <p className="text-xs font-semibold text-green-700 mb-0.5">
                  {guest?.mealSession} · {guest?.mealTime}
                </p>
                <p className="text-xs text-green-600">
                  Tunjukkan ke petugas catering. QR hanya berlaku hari ini dan 1 kali pakai.
                </p>
              </div>

              <button
                onClick={reset}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium rounded-xl transition-colors"
              >
                Selesai
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400 mt-4">
          QR expired otomatis setiap tengah malam
        </p>
      </div>
    </div>
  );
}
