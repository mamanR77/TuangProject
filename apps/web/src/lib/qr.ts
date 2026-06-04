import { createHmac, randomBytes } from "crypto";

const SECRET = process.env.NEXTAUTH_SECRET ?? "tuang-secret";

export function formatQRDate(date: Date): string {
  // Pakai komponen tanggal LOKAL (bukan UTC) agar tidak bergeser hari
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

// ── Karyawan & Outsourcing ──────────────────────────────────────────────
// Format: TUANG:{NIK}:{YYYYMMDD}:{HMAC8}

export function generateQRPayload(nik: string, date?: Date): string {
  const dateStr = formatQRDate(date ?? new Date());
  const hmac = createHmac("sha256", SECRET)
    .update(`EMP:${nik}:${dateStr}`)
    .digest("hex").slice(0, 8).toUpperCase();
  return `TUANG:${nik}:${dateStr}:${hmac}`;
}

// ── Tamu ────────────────────────────────────────────────────────────────
// Format: TUANG-GUEST:{guestId}:{YYYYMMDD}:{HMAC8}

export function generateGuestQRPayload(guestId: string, date?: Date): string {
  const dateStr = formatQRDate(date ?? new Date());
  const hmac = createHmac("sha256", SECRET)
    .update(`GUEST:${guestId}:${dateStr}`)
    .digest("hex").slice(0, 8).toUpperCase();
  return `TUANG-GUEST:${guestId}:${dateStr}:${hmac}`;
}

// ── Access Code (kode unik diberikan Business Support ke tamu) ───────────
// Format: TAMU-XXXXXX (6 karakter alphanumeric uppercase)

export function generateAccessCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  const code = Array.from(bytes).map((b) => chars[b % chars.length]).join("");
  return `TAMU-${code}`;
}

// ── Validasi QR Scanner ─────────────────────────────────────────────────

export type QRValidationResult =
  | { valid: true; type: "EMPLOYEE"; nik: string; date: string }
  | { valid: true; type: "GUEST"; guestId: string; date: string }
  | { valid: false; reason: string };

export function validateQRPayload(payload: string): QRValidationResult {
  const todayStr = formatQRDate(new Date());

  // Guest QR
  if (payload.startsWith("TUANG-GUEST:")) {
    const parts = payload.split(":");
    if (parts.length !== 4) return { valid: false, reason: "QR tamu tidak valid" };
    const [, guestId, dateStr, hmac] = parts;
    if (dateStr !== todayStr) {
      const d = `${dateStr.slice(0,4)}-${dateStr.slice(4,6)}-${dateStr.slice(6,8)}`;
      return { valid: false, reason: `QR tamu hanya berlaku untuk tanggal kunjungan ${d}` };
    }
    const expected = createHmac("sha256", SECRET)
      .update(`GUEST:${guestId}:${dateStr}`)
      .digest("hex").slice(0, 8).toUpperCase();
    if (hmac !== expected) return { valid: false, reason: "QR tamu tidak autentik" };
    return { valid: true, type: "GUEST", guestId, date: dateStr };
  }

  // Employee / Outsourcing QR
  if (payload.startsWith("TUANG:")) {
    const parts = payload.split(":");
    if (parts.length !== 4) return { valid: false, reason: "QR tidak valid" };
    const [, nik, dateStr, hmac] = parts;
    if (dateStr !== todayStr) {
      return { valid: false, reason: `QR kadaluarsa — berlaku ${dateStr.slice(0,4)}-${dateStr.slice(4,6)}-${dateStr.slice(6,8)}` };
    }
    const expected = createHmac("sha256", SECRET)
      .update(`EMP:${nik}:${dateStr}`)
      .digest("hex").slice(0, 8).toUpperCase();
    if (hmac !== expected) return { valid: false, reason: "QR tidak autentik" };
    return { valid: true, type: "EMPLOYEE", nik, date: dateStr };
  }

  return { valid: false, reason: "Format QR tidak dikenali" };
}
