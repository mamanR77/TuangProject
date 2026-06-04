"use client";

import { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";

type Step = "nik" | "pin" | "change-pin" | "qr";
type Employee = { nik: string; name: string; department: string };

function PinBoxes({
  value,
  onChange,
  onKeyDown,
  refs,
  disabled,
  hasError,
}: {
  value: string[];
  onChange: (idx: number, val: string) => void;
  onKeyDown: (idx: number, e: React.KeyboardEvent) => void;
  refs: React.MutableRefObject<(HTMLInputElement | null)[]>;
  disabled?: boolean;
  hasError?: boolean;
}) {
  return (
    <div className="flex justify-center gap-2">
      {value.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => { refs.current[idx] = el; }}
          type="password"
          inputMode="numeric"
          maxLength={1}
          value={digit}
          onChange={(e) => onChange(idx, e.target.value)}
          onKeyDown={(e) => onKeyDown(idx, e)}
          className={`w-11 h-12 text-center text-xl font-bold border-2 rounded-xl focus:outline-none transition-colors ${
            digit ? "border-indigo-500 bg-indigo-50" : "border-slate-200 focus:border-indigo-400"
          } ${hasError ? "border-red-400 bg-red-50" : ""}`}
          disabled={disabled}
          autoComplete="off"
        />
      ))}
    </div>
  );
}

export default function MyQRPage() {
  const [step, setStep] = useState<Step>("nik");
  const [nik, setNik] = useState("");
  const [pin, setPin] = useState(["", "", "", "", "", ""]);
  const [newPin, setNewPin] = useState(["", "", "", "", "", ""]);
  const [confirmPin, setConfirmPin] = useState(["", "", "", "", "", ""]);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [showChangePin, setShowChangePin] = useState(false);

  const pinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const newPinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const confirmPinRefs = useRef<(HTMLInputElement | null)[]>([]);

  const today = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  useEffect(() => {
    if (step === "pin") setTimeout(() => pinRefs.current[0]?.focus(), 100);
    if (step === "change-pin") setTimeout(() => newPinRefs.current[0]?.focus(), 100);
  }, [step]);

  function handlePinInput(
    pinState: string[],
    setPinState: React.Dispatch<React.SetStateAction<string[]>>,
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    onComplete?: (val: string) => void
  ) {
    return {
      onChange: (idx: number, val: string) => {
        if (!/^\d*$/.test(val)) return;
        const updated = [...pinState];
        updated[idx] = val.slice(-1);
        setPinState(updated);
        if (val && idx < 5) refs.current[idx + 1]?.focus();
        if (updated.every((d) => d !== "") && onComplete) {
          onComplete(updated.join(""));
        }
      },
      onKeyDown: (idx: number, e: React.KeyboardEvent) => {
        if (e.key === "Backspace" && !pinState[idx] && idx > 0) {
          refs.current[idx - 1]?.focus();
        }
      },
    };
  }

  // Step 1 → 2
  function handleNikSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nik.trim()) return;
    setError("");
    setPin(["", "", "", "", "", ""]);
    setStep("pin");
  }

  // Step 2: validate PIN
  async function submitPin(pinValue: string) {
    setLoading(true);
    setError("");
    const res = await fetch("/api/validate-employee", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nik: nik.trim().toUpperCase(), pin: pinValue }),
    });
    const data = await res.json();
    setLoading(false);

    if (data.valid) {
      setEmployee(data.employee);
      setAttempts(0);
      if (data.mustChangePin) {
        // Force PIN change
        setStep("change-pin");
        setNewPin(["", "", "", "", "", ""]);
        setConfirmPin(["", "", "", "", "", ""]);
        setError("");
      } else {
        await renderQR(data.qrPayload);
        setStep("qr");
      }
    } else {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      setPin(["", "", "", "", "", ""]);
      setTimeout(() => pinRefs.current[0]?.focus(), 50);
      if (data.rateLimited) {
        setError(data.message);
        setStep("nik");
      } else {
        const remaining = 5 - newAttempts;
        setError(`${data.message}${remaining > 0 ? ` (${remaining} percobaan tersisa)` : ""}`);
      }
    }
  }

  // Step 3: change PIN (forced or voluntary)
  async function submitChangePIN() {
    const np = newPin.join("");
    const cp = confirmPin.join("");
    if (np.length !== 6 || cp.length !== 6) {
      setError("Isi semua 6 digit PIN");
      return;
    }
    if (np !== cp) {
      setError("Konfirmasi PIN tidak cocok");
      setConfirmPin(["", "", "", "", "", ""]);
      setTimeout(() => confirmPinRefs.current[0]?.focus(), 50);
      return;
    }
    setLoading(true);
    setError("");
    const res = await fetch("/api/change-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nik: nik.trim().toUpperCase(), currentPin: pin.join(""), newPin: np }),
    });
    const data = await res.json();
    setLoading(false);
    if (data.success) {
      setSuccessMsg("PIN berhasil diubah!");
      setShowChangePin(false);
      setPin(newPin); // update current pin to new one
      await renderQR(data.qrPayload);
      setStep("qr");
    } else {
      setError(data.message);
    }
  }

  // QR payload datang dari server (sudah HMAC-signed dengan secret yang benar)
  async function renderQR(payload: string) {
    if (!payload) return;
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 260,
      margin: 2,
      color: { dark: "#1e293b", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
    setQrDataUrl(dataUrl);
  }

  function reset() {
    setStep("nik");
    setNik("");
    setPin(["", "", "", "", "", ""]);
    setNewPin(["", "", "", "", "", ""]);
    setConfirmPin(["", "", "", "", "", ""]);
    setEmployee(null);
    setQrDataUrl("");
    setError("");
    setSuccessMsg("");
    setAttempts(0);
    setShowChangePin(false);
  }

  const stepIndex = { nik: 0, pin: 1, "change-pin": 2, qr: 2 };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-indigo-600 rounded-2xl mb-3">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-800">QR Catering</h1>
          <p className="text-sm text-slate-500 mt-0.5">{today}</p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2 mb-5">
          {["NIK", "PIN", "QR"].map((label, i) => (
            <div key={label} className="flex items-center">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                i < stepIndex[step] ? "bg-indigo-200 text-indigo-700" :
                i === stepIndex[step] ? "bg-indigo-600 text-white" :
                "bg-gray-200 text-gray-400"
              }`}>
                {i < stepIndex[step] ? "✓" : i + 1}
              </div>
              {i < 2 && (
                <div className={`w-8 h-0.5 transition-colors ${i < stepIndex[step] ? "bg-indigo-300" : "bg-gray-200"}`} />
              )}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">

          {/* STEP 1 — NIK */}
          {step === "nik" && (
            <div className="p-6">
              <h2 className="text-base font-semibold text-slate-800 mb-1">Masukkan NIK</h2>
              <p className="text-sm text-slate-500 mb-4">Nomor Induk Karyawan kamu</p>
              <form onSubmit={handleNikSubmit} className="space-y-3">
                <input
                  type="text"
                  value={nik}
                  onChange={(e) => setNik(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center text-xl font-mono tracking-widest uppercase"
                  placeholder="Contoh: EMP001"
                  maxLength={20}
                  required
                  autoComplete="off"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={!nik.trim()}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl transition-colors"
                >
                  Lanjut
                </button>
              </form>
            </div>
          )}

          {/* STEP 2 — PIN */}
          {step === "pin" && (
            <div className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <button onClick={() => { setStep("nik"); setError(""); }} className="text-slate-400 hover:text-slate-600">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <h2 className="text-base font-semibold text-slate-800">Masukkan PIN</h2>
              </div>
              <p className="text-sm text-slate-500 mb-5">
                PIN 6 digit untuk NIK <span className="font-mono font-semibold text-slate-700">{nik.toUpperCase()}</span>
              </p>
              <PinBoxes
                value={pin}
                refs={pinRefs}
                disabled={loading}
                hasError={!!error}
                {...handlePinInput(pin, setPin, pinRefs, submitPin)}
              />
              {loading && <p className="text-center text-sm text-slate-400 animate-pulse mt-3">Memverifikasi...</p>}
              {error && (
                <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2.5 mt-3">
                  <svg className="w-4 h-4 mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {error}
                </div>
              )}
              <p className="text-center text-xs text-slate-400 mt-4">Lupa PIN? Hubungi Business Support untuk reset</p>
            </div>
          )}

          {/* STEP 3 — WAJIB GANTI PIN (first time) atau sukarela */}
          {step === "change-pin" && (
            <div className="p-6">
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-5">
                <p className="text-sm font-semibold text-amber-700">Buat PIN Baru</p>
                <p className="text-xs text-amber-600 mt-0.5">
                  {showChangePin
                    ? "Masukkan PIN lama dan PIN baru kamu"
                    : "Ini pertama kali kamu login. Wajib buat PIN sendiri sebelum bisa ambil QR."}
                </p>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">PIN Baru</p>
                  <PinBoxes
                    value={newPin}
                    refs={newPinRefs}
                    disabled={loading}
                    {...handlePinInput(newPin, setNewPin, newPinRefs, () => setTimeout(() => confirmPinRefs.current[0]?.focus(), 50))}
                  />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">Konfirmasi PIN Baru</p>
                  <PinBoxes
                    value={confirmPin}
                    refs={confirmPinRefs}
                    disabled={loading}
                    hasError={!!error && error.includes("cocok")}
                    {...handlePinInput(confirmPin, setConfirmPin, confirmPinRefs)}
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2.5 mt-4">
                  <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {error}
                </div>
              )}

              <button
                onClick={submitChangePIN}
                disabled={loading || newPin.some((d) => !d) || confirmPin.some((d) => !d)}
                className="w-full mt-5 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl transition-colors"
              >
                {loading ? "Menyimpan..." : "Simpan PIN Baru"}
              </button>
            </div>
          )}

          {/* STEP 4 — QR */}
          {step === "qr" && employee && !showChangePin && (
            <div className="p-6 text-center">
              {successMsg && (
                <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-2.5 mb-4 text-sm text-green-700 font-medium">
                  ✓ {successMsg}
                </div>
              )}

              <p className="text-lg font-bold text-slate-900">{employee.name}</p>
              <p className="text-sm text-slate-500">{employee.department}</p>
              <p className="text-xs font-mono text-slate-400 mt-0.5 mb-4">NIK: {employee.nik}</p>

              <div className="flex justify-center mb-4">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                  {qrDataUrl && <img src={qrDataUrl} alt="QR Code" className="w-52 h-52" />}
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4 text-left">
                <p className="text-xs font-semibold text-amber-700 mb-0.5">Tunjukkan ke petugas catering</p>
                <p className="text-xs text-amber-600">QR ini hanya berlaku hari ini. Jangan bagikan ke orang lain.</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => { setShowChangePin(true); setStep("change-pin"); setNewPin(["","","","","",""]); setConfirmPin(["","","","","",""]); setError(""); setSuccessMsg(""); }}
                  className="flex-1 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-500 text-sm font-medium rounded-xl transition-colors"
                >
                  Ganti PIN
                </button>
                <button
                  onClick={reset}
                  className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium rounded-xl transition-colors"
                >
                  Selesai
                </button>
              </div>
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
