import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(time: string): string {
  const [hours, minutes] = time.split(":");
  const h = parseInt(hours);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${minutes} ${ampm}`;
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

// True jika rentang melewati tengah malam (mis. 23:00–03:00)
export function isOvernightRange(startTime: string, endTime: string): boolean {
  return toMinutes(endTime) <= toMinutes(startTime);
}

// Durasi rentang dalam menit, sadar overnight (23:00–03:00 = 240 menit)
export function rangeDurationMinutes(startTime: string, endTime: string): number {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  return end > start ? end - start : 24 * 60 - start + end;
}

export function isWithinTimeRange(
  currentTime: string,
  startTime: string,
  endTime: string
): boolean {
  const cur = toMinutes(currentTime);
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (start <= end) {
    // Rentang normal dalam 1 hari
    return cur >= start && cur <= end;
  }
  // Rentang lewat tengah malam: cocok jika setelah start ATAU sebelum end
  return cur >= start || cur <= end;
}

// True jika waktu sekarang berada di bagian "setelah tengah malam" dari sesi overnight
// (mis. sesi 23:00–03:00, sekarang 01:00 → true → tanggal operasional = kemarin)
export function isAfterMidnightPortion(currentTime: string, startTime: string, endTime: string): boolean {
  if (!isOvernightRange(startTime, endTime)) return false;
  const cur = toMinutes(currentTime);
  const end = toMinutes(endTime);
  return cur <= end;
}
