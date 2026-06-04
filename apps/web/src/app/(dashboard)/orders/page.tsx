"use client";

import { useEffect, useState } from "react";

type MealSession = { id: string; name: string; startTime: string; endTime: string };
type CateringOrder = {
  id: string;
  date: string;
  mealSessionId: string;
  mealSession: MealSession;
  orderedQty: number;
  confirmedQty: number | null;
  deliveredQty: number | null;
  qtyKantin: number;
  qtyPos: number;
  qtyWarehouse: number;
  snackQty: number;
  status: string;
  hrganotes: string | null;
  vendorNotes: string | null;
};

// Lokasi penyimpanan/pengiriman catering per shift
const LOCATIONS = [
  { key: "qtyKantin", label: "Kantin 2nd Fl", short: "Kantin" },
  { key: "qtyPos", label: "Pos Security", short: "Pos" },
  { key: "qtyWarehouse", label: "Warehouse", short: "WH" },
] as const;

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
function ymd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function getMonday(d: Date) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const day = x.getDay(); x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}
// state mingguan: weekly[sessionId][dayIdx] = { qtyKantin, qtyPos, qtyWarehouse }
type Loc3 = { qtyKantin: string; qtyPos: string; qtyWarehouse: string; snack: string };

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Difinalisasi (siap dicek)",
  CONFIRMED: "Dikonfirmasi Vendor",
  DELIVERED: "Sudah Dikirim",
  VERIFIED: "Terverifikasi Checker",
};
const STATUS_COLOR: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  SENT: "bg-blue-100 text-blue-700",
  CONFIRMED: "bg-yellow-100 text-yellow-700",
  DELIVERED: "bg-orange-100 text-orange-700",
  VERIFIED: "bg-green-100 text-green-700",
};

export default function OrdersPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [orders, setOrders] = useState<CateringOrder[]>([]);
  const [sessions, setSessions] = useState<MealSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLoc, setEditLoc] = useState<Loc3>({ qtyKantin: "", qtyPos: "", qtyWarehouse: "", snack: "" });
  const [editNote, setEditNote] = useState("");
  // newLoc[sessionId] = Loc3
  const [newLoc, setNewLoc] = useState<Record<string, Loc3>>({});
  const [saving, setSaving] = useState(false);

  const loc3Total = (c?: Loc3) => c ? (parseInt(c.qtyKantin) || 0) + (parseInt(c.qtyPos) || 0) + (parseInt(c.qtyWarehouse) || 0) : 0;
  const getNewLoc = (sid: string): Loc3 => newLoc[sid] ?? { qtyKantin: "", qtyPos: "", qtyWarehouse: "", snack: "" };
  const setNewLocCell = (sid: string, field: keyof Loc3, val: string) =>
    setNewLoc((p) => ({ ...p, [sid]: { ...getNewLoc(sid), [field]: val.replace(/\D/g, "") } }));

  // Pesan / Edit Mingguan
  const [showWeekly, setShowWeekly] = useState(false);
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));
  // weekly[sessionId][dayIdx] = Loc3
  const [weekly, setWeekly] = useState<Record<string, Loc3[]>>({});
  const [weekLoading, setWeekLoading] = useState(false);
  // weekLocked["{sid}-{idx}"] = true → pesanan sudah difinalisasi, tidak bisa diedit
  const [weekLocked, setWeekLocked] = useState<Record<string, boolean>>({});

  // Rekap/monitoring mingguan
  const [showRecap, setShowRecap] = useState(false);
  const [recapMonday, setRecapMonday] = useState<Date>(() => getMonday(new Date()));
  const [recapOrders, setRecapOrders] = useState<CateringOrder[]>([]);
  const [recapLoading, setRecapLoading] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  // Finalisasi semua draft dalam minggu rekap sekaligus
  async function finalizeAllRecap() {
    const drafts = recapOrders.filter((o) => o.status === "DRAFT");
    if (drafts.length === 0) return;
    if (!confirm(`Finalisasi ${drafts.length} pesanan draft minggu ini sekaligus? Setelah final, pesanan langsung masuk antrian checker dan tidak bisa diedit.`)) return;
    setFinalizing(true);
    await Promise.all(drafts.map((o) =>
      fetch(`/api/catering-orders/${o.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SEND" }),
      })
    ));
    setFinalizing(false);
    await openRecap(recapMonday);
    await fetchOrders();
  }

  async function openRecap(monday?: Date) {
    const mon = monday ?? getMonday(new Date());
    setRecapMonday(mon);
    setShowRecap(true);
    setRecapLoading(true);
    const end = new Date(mon); end.setDate(mon.getDate() + 6);
    try {
      const res = await fetch(`/api/catering-orders?from=${ymd(mon)}&to=${ymd(end)}`);
      const t = await res.text();
      setRecapOrders(t ? JSON.parse(t) : []);
    } catch { setRecapOrders([]); }
    finally { setRecapLoading(false); }
  }
  function shiftRecapWeek(delta: number) {
    const n = new Date(recapMonday); n.setDate(recapMonday.getDate() + delta);
    openRecap(n);
  }

  function emptyWeek(): Loc3[] {
    return Array.from({ length: 7 }, () => ({ qtyKantin: "", qtyPos: "", qtyWarehouse: "", snack: "" }));
  }
  function openWeekly() {
    loadWeekInto(getMonday(new Date()));
    setShowWeekly(true);
  }
  // Muat pesanan minggu terpilih ke grid (untuk edit), kunci yang sudah difinalisasi
  async function loadWeekInto(monday: Date) {
    setWeekMonday(monday);
    const blank: Record<string, Loc3[]> = {};
    sessions.forEach((s) => { blank[s.id] = emptyWeek(); });
    setWeekly(blank);
    setWeekLocked({});
    setWeekLoading(true);
    const end = new Date(monday); end.setDate(monday.getDate() + 6);
    try {
      const res = await fetch(`/api/catering-orders?from=${ymd(monday)}&to=${ymd(end)}`);
      const t = await res.text();
      const data: CateringOrder[] = t ? JSON.parse(t) : [];
      const grid: Record<string, Loc3[]> = {};
      sessions.forEach((s) => { grid[s.id] = emptyWeek(); });
      const locked: Record<string, boolean> = {};
      for (const o of data) {
        const od = new Date(o.date); od.setHours(0, 0, 0, 0);
        const idx = Math.round((od.getTime() - monday.getTime()) / 864e5);
        if (idx < 0 || idx > 6) continue;
        if (!grid[o.mealSessionId]) grid[o.mealSessionId] = emptyWeek();
        grid[o.mealSessionId][idx] = {
          qtyKantin: o.qtyKantin ? String(o.qtyKantin) : "",
          qtyPos: o.qtyPos ? String(o.qtyPos) : "",
          qtyWarehouse: o.qtyWarehouse ? String(o.qtyWarehouse) : "",
          snack: o.snackQty ? String(o.snackQty) : "",
        };
        if (o.status === "VERIFIED") locked[`${o.mealSessionId}-${idx}`] = true;
      }
      setWeekly(grid);
      setWeekLocked(locked);
    } catch { /* biarkan grid kosong */ }
    finally { setWeekLoading(false); }
  }
  function setWeeklyCell(sid: string, dayIdx: number, field: keyof Loc3, val: string) {
    setWeekly((prev) => {
      const next = { ...prev };
      const arr = [...(next[sid] ?? emptyWeek())];
      arr[dayIdx] = { ...arr[dayIdx], [field]: val.replace(/\D/g, "") };
      next[sid] = arr;
      return next;
    });
  }
  // Salin nilai hari Senin (index 0) ke semua hari untuk satu sesi
  function copyFirstDay(sid: string) {
    setWeekly((prev) => {
      const arr = prev[sid] ?? emptyWeek();
      const first = arr[0];
      return { ...prev, [sid]: arr.map(() => ({ ...first })) };
    });
  }
  function dayTotal(c: Loc3) {
    return (parseInt(c.qtyKantin) || 0) + (parseInt(c.qtyPos) || 0) + (parseInt(c.qtyWarehouse) || 0);
  }

  async function submitWeekly() {
    setSaving(true);
    const rows: { date: string; mealSessionId: string; qtyKantin: number; qtyPos: number; qtyWarehouse: number; snackQty: number }[] = [];
    Object.entries(weekly).forEach(([sid, days]) => {
      days.forEach((c, idx) => {
        const snack = parseInt(c.snack) || 0;
        if (dayTotal(c) <= 0 && snack <= 0) return;
        const d = new Date(weekMonday); d.setDate(weekMonday.getDate() + idx);
        rows.push({
          date: ymd(d), mealSessionId: sid,
          qtyKantin: parseInt(c.qtyKantin) || 0,
          qtyPos: parseInt(c.qtyPos) || 0,
          qtyWarehouse: parseInt(c.qtyWarehouse) || 0,
          snackQty: snack,
        });
      });
    });
    if (rows.length === 0) { alert("Belum ada jumlah porsi yang diisi"); setSaving(false); return; }
    const res = await fetch("/api/catering-orders/bulk", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const data = await res.json();
    setSaving(false);
    if (res.ok) {
      alert(`${data.saved} pesanan tersimpan untuk minggu ini.`);
      setShowWeekly(false);
      // pindah ke tanggal Senin minggu itu agar terlihat
      setDate(ymd(weekMonday));
      await fetchOrders();
    } else {
      alert(data.error ?? "Gagal menyimpan");
    }
  }

  async function fetchOrders() {
    setLoading(true);
    try {
      const res = await fetch(`/api/catering-orders?date=${date}`);
      if (!res.ok) { setOrders([]); return; }
      const text = await res.text();
      if (!text) { setOrders([]); return; }
      const data = JSON.parse(text);
      // Urutkan berdasarkan jam mulai sesi (Shift 1 → 2 → 3)
      const sorted = Array.isArray(data)
        ? data.sort((a: CateringOrder, b: CateringOrder) => a.mealSession.startTime.localeCompare(b.mealSession.startTime))
        : [];
      setOrders(sorted);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }

  async function fetchSessions() {
    try {
      const res = await fetch("/api/meals");
      if (!res.ok) return;
      const text = await res.text();
      if (text) setSessions(JSON.parse(text));
    } catch {
      setSessions([]);
    }
  }

  useEffect(() => { fetchOrders(); fetchSessions(); }, [date]);

  async function createOrder(mealSessionId: string) {
    const c = getNewLoc(mealSessionId);
    if (loc3Total(c) <= 0 && (parseInt(c.snack) || 0) <= 0) return;
    setSaving(true);
    await fetch("/api/catering-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date, mealSessionId,
        qtyKantin: parseInt(c.qtyKantin) || 0,
        qtyPos: parseInt(c.qtyPos) || 0,
        qtyWarehouse: parseInt(c.qtyWarehouse) || 0,
        snackQty: parseInt(c.snack) || 0,
      }),
    });
    setNewLoc((prev) => ({ ...prev, [mealSessionId]: { qtyKantin: "", qtyPos: "", qtyWarehouse: "", snack: "" } }));
    await fetchOrders();
    setSaving(false);
  }

  async function sendOrder(orderId: string) {
    setSaving(true);
    await fetch(`/api/catering-orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SEND" }),
    });
    await fetchOrders();
    setSaving(false);
  }

  async function unfinalizeOrder(orderId: string) {
    if (!confirm("Batalkan finalisasi pesanan ini? Status kembali ke draft dan hilang dari antrian checker sampai difinalisasi lagi.")) return;
    setSaving(true);
    await fetch(`/api/catering-orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UNFINALIZE" }),
    });
    await fetchOrders();
    setSaving(false);
  }

  async function saveEdit(orderId: string) {
    if (loc3Total(editLoc) <= 0 && (parseInt(editLoc.snack) || 0) <= 0) return;
    setSaving(true);
    await fetch(`/api/catering-orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "EDIT_ORDER", hrganotes: editNote,
        qtyKantin: parseInt(editLoc.qtyKantin) || 0,
        qtyPos: parseInt(editLoc.qtyPos) || 0,
        qtyWarehouse: parseInt(editLoc.qtyWarehouse) || 0,
        snackQty: parseInt(editLoc.snack) || 0,
      }),
    });
    setEditId(null);
    await fetchOrders();
    setSaving(false);
  }

  const orderedSessionIds = new Set(orders.map((o) => o.mealSessionId));
  const unorderedSessions = sessions.filter((s) => !orderedSessionIds.has(s.id));

  // Cetak Purchase Order (PDF via print) untuk dikirim manual ke vendor
  function printPO() {
    if (orders.length === 0) { alert("Belum ada pesanan untuk dicetak"); return; }
    const tgl = new Date(date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const sorted = [...orders].sort((a, b) => a.mealSession.startTime.localeCompare(b.mealSession.startTime));
    const grand = sorted.reduce((s, o) => s + o.orderedQty, 0);
    const grandSnack = sorted.reduce((s, o) => s + (o.snackQty || 0), 0);
    const rows = sorted.map((o) => `
      <tr>
        <td>${o.mealSession.name}<br><span class="muted">${o.mealSession.startTime}–${o.mealSession.endTime}</span></td>
        <td class="c">${o.qtyKantin}</td>
        <td class="c">${o.qtyPos}</td>
        <td class="c">${o.qtyWarehouse}</td>
        <td class="c b">${o.orderedQty}</td>
        <td class="c">${o.snackQty || 0}</td>
      </tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>PO Catering ${date}</title>
      <style>
        *{font-family:Arial,Helvetica,sans-serif;box-sizing:border-box}
        body{padding:32px;color:#1e293b}
        h1{margin:0;font-size:20px}
        .sub{color:#64748b;font-size:13px;margin-top:2px}
        .hdr{border-bottom:2px solid #334155;padding-bottom:12px;margin-bottom:16px}
        table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}
        th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}
        th{background:#f1f5f9;font-size:12px;text-transform:uppercase;color:#475569}
        .c{text-align:center}.b{font-weight:bold}.muted{color:#94a3b8;font-size:11px}
        tfoot td{background:#f8fafc;font-weight:bold}
        .note{margin-top:20px;font-size:12px;color:#64748b}
        .sign{margin-top:48px;display:flex;justify-content:space-between;font-size:13px}
        .sign div{width:40%;text-align:center}
        .line{margin-top:56px;border-top:1px solid #94a3b8;padding-top:4px}
      </style></head><body>
      <div class="hdr">
        <h1>PURCHASE ORDER — Catering</h1>
        <p class="sub">Tuang · Smart Catering Management by GMI</p>
        <p class="sub">Tanggal pesanan: <b>${tgl}</b></p>
      </div>
      <table>
        <thead><tr><th>Sesi Makan</th><th class="c">Kantin 2nd Fl</th><th class="c">Pos Security</th><th class="c">Warehouse</th><th class="c">Total Makan</th><th class="c">Snack</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td>TOTAL</td>
          <td class="c">${sorted.reduce((s,o)=>s+o.qtyKantin,0)}</td>
          <td class="c">${sorted.reduce((s,o)=>s+o.qtyPos,0)}</td>
          <td class="c">${sorted.reduce((s,o)=>s+o.qtyWarehouse,0)}</td>
          <td class="c">${grand}</td>
          <td class="c">${grandSnack}</td></tr></tfoot>
      </table>
      <p class="note">Total makan: <b>${grand} porsi</b>${grandSnack > 0 ? ` · Total snack: <b>${grandSnack}</b>` : ""}. Mohon dikirim sesuai rincian lokasi di atas.</p>
      <div class="sign">
        <div><div class="line">Business Support</div></div>
        <div><div class="line">Vendor Catering</div></div>
      </div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`;
    const w = window.open("", "_blank", "width=800,height=900");
    if (w) { w.document.write(html); w.document.close(); }
  }

  // Cetak PO Mingguan (PDF) — semua hari dalam minggu rekap
  function printWeeklyPO() {
    if (recapOrders.length === 0) { alert("Belum ada pesanan pada minggu ini"); return; }
    const end = new Date(recapMonday); end.setDate(recapMonday.getDate() + 6);
    const periode = `${recapMonday.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })} – ${end.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}`;
    // Group by day
    const byDay: Record<string, CateringOrder[]> = {};
    for (const o of recapOrders) {
      const k = ymd(new Date(o.date));
      (byDay[k] ??= []).push(o);
    }
    const dayKeys = Object.keys(byDay).sort();
    const grandAll = recapOrders.reduce((s, o) => s + o.orderedQty, 0);
    const grandSnack = recapOrders.reduce((s, o) => s + (o.snackQty || 0), 0);
    const daySections = dayKeys.map((k) => {
      const list = byDay[k].sort((a, b) => a.mealSession.startTime.localeCompare(b.mealSession.startTime));
      const d = new Date(k + "T00:00:00");
      const dayLabel = d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const dayTotal = list.reduce((s, o) => s + o.orderedQty, 0);
      const rows = list.map((o) => `
        <tr><td>${o.mealSession.name}<br><span class="muted">${o.mealSession.startTime}–${o.mealSession.endTime}</span></td>
        <td class="c">${o.qtyKantin}</td><td class="c">${o.qtyPos}</td><td class="c">${o.qtyWarehouse}</td><td class="c b">${o.orderedQty}</td><td class="c">${o.snackQty || 0}</td></tr>`).join("");
      return `<h3 style="margin:18px 0 4px">${dayLabel}</h3>
        <table><thead><tr><th>Sesi</th><th class="c">Kantin 2nd Fl</th><th class="c">Pos Security</th><th class="c">Warehouse</th><th class="c">Total Makan</th><th class="c">Snack</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td>Total hari ini</td>
          <td class="c">${list.reduce((s,o)=>s+o.qtyKantin,0)}</td>
          <td class="c">${list.reduce((s,o)=>s+o.qtyPos,0)}</td>
          <td class="c">${list.reduce((s,o)=>s+o.qtyWarehouse,0)}</td>
          <td class="c">${dayTotal}</td>
          <td class="c">${list.reduce((s,o)=>s+(o.snackQty||0),0)}</td></tr></tfoot></table>`;
    }).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>PO Mingguan ${periode}</title>
      <style>
        *{font-family:Arial,Helvetica,sans-serif;box-sizing:border-box}
        body{padding:32px;color:#1e293b}
        h1{margin:0;font-size:20px} h3{font-size:14px;color:#334155}
        .sub{color:#64748b;font-size:13px;margin-top:2px}
        .hdr{border-bottom:2px solid #334155;padding-bottom:12px;margin-bottom:8px}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #cbd5e1;padding:6px 9px;text-align:left}
        th{background:#f1f5f9;font-size:11px;text-transform:uppercase;color:#475569}
        .c{text-align:center}.b{font-weight:bold}.muted{color:#94a3b8;font-size:10px}
        tfoot td{background:#f8fafc;font-weight:bold}
        .grand{margin-top:16px;font-size:14px;font-weight:bold;color:#1e293b}
        .sign{margin-top:40px;display:flex;justify-content:space-between;font-size:13px}
        .sign div{width:40%;text-align:center}
        .line{margin-top:48px;border-top:1px solid #94a3b8;padding-top:4px}
      </style></head><body>
      <div class="hdr">
        <h1>PURCHASE ORDER MINGGUAN — Catering</h1>
        <p class="sub">Tuang · Smart Catering Management by GMI</p>
        <p class="sub">Periode: <b>${periode}</b></p>
      </div>
      ${daySections}
      <p class="grand">GRAND TOTAL MINGGU INI: ${grandAll} porsi makan${grandSnack > 0 ? ` + ${grandSnack} snack` : ""}</p>
      <div class="sign">
        <div><div class="line">Business Support</div></div>
        <div><div class="line">Vendor Catering</div></div>
      </div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`;
    const w = window.open("", "_blank", "width=800,height=1000");
    if (w) { w.document.write(html); w.document.close(); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pesanan Catering</h1>
          <p className="text-sm text-gray-500 mt-1">Buat pesanan, finalisasi, lalu cetak PO untuk dikirim manual ke vendor</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={printPO} disabled={orders.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white text-sm font-semibold rounded-xl">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Cetak PO (PDF)
          </button>
          <button onClick={() => openRecap()}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Rekap Mingguan
          </button>
          <button onClick={openWeekly}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            Pesan Mingguan
          </button>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400">Memuat...</div>
      ) : (
        <div className="space-y-4">
          {/* Existing Orders */}
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{order.mealSession.name}</p>
                    <p className="text-xs text-gray-500">{order.mealSession.startTime} – {order.mealSession.endTime}</p>
                  </div>
                </div>
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${STATUS_COLOR[order.status]}`}>
                  {STATUS_LABEL[order.status]}
                </span>
              </div>

              <div className="px-5 py-4">
                {editId === order.id ? (
                  <div className="space-y-3">
                    <div className="flex items-end gap-3 flex-wrap">
                      {LOCATIONS.map((l) => (
                        <div key={l.key}>
                          <label className="text-xs text-gray-500 block mb-1">{l.label}</label>
                          <input type="text" inputMode="numeric" value={editLoc[l.key]}
                            onChange={(e) => setEditLoc((p) => ({ ...p, [l.key]: e.target.value.replace(/\D/g, "") }))}
                            className="w-24 px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-center" placeholder="0" />
                        </div>
                      ))}
                      <div className="px-3 py-1.5 bg-gray-100 rounded-lg">
                        <p className="text-xs text-gray-500">Total Makan</p>
                        <p className="text-lg font-bold text-gray-900">{loc3Total(editLoc)}</p>
                      </div>
                      <div>
                        <label className="text-xs text-amber-600 block mb-1">Snack (long-shift)</label>
                        <input type="text" inputMode="numeric" value={editLoc.snack}
                          onChange={(e) => setEditLoc((p) => ({ ...p, snack: e.target.value.replace(/\D/g, "") }))}
                          className="w-24 px-3 py-1.5 border border-amber-300 rounded-lg text-sm text-center" placeholder="0" />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Catatan</label>
                      <input type="text" value={editNote} onChange={(e) => setEditNote(e.target.value)}
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                        placeholder="Catatan untuk vendor/checker (opsional)" />
                    </div>
                    <p className="text-xs text-amber-600">⚠ Menyimpan perubahan otomatis mengirim pesanan untuk diverifikasi ulang oleh checker.</p>
                    <div className="flex gap-2">
                      <button onClick={() => saveEdit(order.id)} disabled={saving || loc3Total(editLoc) <= 0} className="px-4 py-1.5 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50">Simpan & Minta Verifikasi</button>
                      <button onClick={() => setEditId(null)} className="px-4 py-1.5 border border-gray-300 text-sm rounded-lg hover:bg-gray-50">Batal</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex gap-8">
                      <div>
                        <p className="text-xs text-gray-500">Dipesan Business Support</p>
                        <p className="text-2xl font-bold text-gray-900">{order.orderedQty} <span className="text-sm font-normal text-gray-400">porsi</span></p>
                      </div>
                      {order.snackQty > 0 && (
                        <div>
                          <p className="text-xs text-amber-600">Snack (long-shift)</p>
                          <p className="text-2xl font-bold text-amber-600">{order.snackQty} <span className="text-sm font-normal text-amber-400">snack</span></p>
                        </div>
                      )}
                      {order.confirmedQty != null && (
                        <div>
                          <p className="text-xs text-gray-500">Konfirmasi Vendor</p>
                          <p className={`text-2xl font-bold ${order.confirmedQty !== order.orderedQty ? "text-red-600" : "text-green-600"}`}>
                            {order.confirmedQty} <span className="text-sm font-normal text-gray-400">porsi</span>
                            {order.confirmedQty !== order.orderedQty && (
                              <span className="ml-2 text-xs text-red-500">({order.confirmedQty > order.orderedQty ? "+" : ""}{order.confirmedQty - order.orderedQty})</span>
                            )}
                          </p>
                        </div>
                      )}
                      {order.deliveredQty != null && (
                        <div>
                          <p className="text-xs text-gray-500">Dikirim</p>
                          <p className={`text-2xl font-bold ${order.deliveredQty !== order.orderedQty ? "text-orange-600" : "text-green-600"}`}>
                            {order.deliveredQty} <span className="text-sm font-normal text-gray-400">porsi</span>
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {order.status === "DRAFT" && (
                        <>
                          <button onClick={() => { setEditId(order.id); setEditLoc({ qtyKantin: String(order.qtyKantin || ""), qtyPos: String(order.qtyPos || ""), qtyWarehouse: String(order.qtyWarehouse || ""), snack: String(order.snackQty || "") }); setEditNote(order.hrganotes ?? ""); }} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Edit</button>
                          <button onClick={() => sendOrder(order.id)} disabled={saving} className="px-4 py-1.5 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">Finalisasi</button>
                        </>
                      )}
                      {order.status === "SENT" && (
                        <>
                          <button onClick={() => { setEditId(order.id); setEditLoc({ qtyKantin: String(order.qtyKantin || ""), qtyPos: String(order.qtyPos || ""), qtyWarehouse: String(order.qtyWarehouse || ""), snack: String(order.snackQty || "") }); setEditNote(order.hrganotes ?? ""); }} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Edit</button>
                          <button onClick={() => unfinalizeOrder(order.id)} disabled={saving} className="px-3 py-1.5 text-sm border border-amber-300 text-amber-700 rounded-lg hover:bg-amber-50 disabled:opacity-50">Batalkan Finalisasi</button>
                        </>
                      )}
                      {order.status === "VERIFIED" && (
                        <button onClick={() => { if (!confirm("Pesanan ini sudah diverifikasi checker. Edit akan menghapus hasil pengecekan dan mengembalikannya ke antrian verifikasi. Lanjutkan?")) return; setEditId(order.id); setEditLoc({ qtyKantin: String(order.qtyKantin || ""), qtyPos: String(order.qtyPos || ""), qtyWarehouse: String(order.qtyWarehouse || ""), snack: String(order.snackQty || "") }); setEditNote(order.hrganotes ?? ""); }} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Edit (cek ulang)</button>
                      )}
                    </div>
                  </div>
                )}
                {/* Rincian lokasi pengiriman */}
                {!editId && (order.qtyKantin + order.qtyPos + order.qtyWarehouse) > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-50">
                    <span className="text-xs text-gray-400">Pengiriman:</span>
                    {order.qtyKantin > 0 && <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full">Kantin 2nd Fl: {order.qtyKantin}</span>}
                    {order.qtyPos > 0 && <span className="text-xs px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full">Pos Security: {order.qtyPos}</span>}
                    {order.qtyWarehouse > 0 && <span className="text-xs px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">Warehouse: {order.qtyWarehouse}</span>}
                  </div>
                )}
                {order.hrganotes && !editId && (
                  <p className="text-xs text-gray-400 mt-2">Catatan: {order.hrganotes}</p>
                )}
                {order.vendorNotes && (
                  <p className="text-xs text-blue-500 mt-1">Vendor: {order.vendorNotes}</p>
                )}
              </div>
            </div>
          ))}

          {/* Create new orders for sessions not yet ordered */}
          {unorderedSessions.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-dashed border-gray-300 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Tambah Pesanan Baru</h3>
              <div className="space-y-3">
                {unorderedSessions.map((s) => {
                  const c = getNewLoc(s.id);
                  const total = loc3Total(c);
                  return (
                    <div key={s.id} className="border border-gray-100 rounded-xl p-3 bg-gray-50/50">
                      <div className="flex items-end gap-3 flex-wrap">
                        <div className="w-32">
                          <p className="text-sm font-medium text-gray-800">{s.name}</p>
                          <p className="text-xs text-gray-400">{s.startTime} – {s.endTime}</p>
                        </div>
                        {LOCATIONS.map((l) => (
                          <div key={l.key}>
                            <label className="text-xs text-gray-500 block mb-1">{l.label}</label>
                            <input type="text" inputMode="numeric" value={c[l.key]}
                              onChange={(e) => setNewLocCell(s.id, l.key, e.target.value)}
                              className="w-20 px-2 py-1.5 border border-gray-300 rounded-lg text-sm text-center" placeholder="0" />
                          </div>
                        ))}
                        <div className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg">
                          <p className="text-xs text-gray-400">Total Makan</p>
                          <p className="text-base font-bold text-gray-900">{total}</p>
                        </div>
                        <div>
                          <label className="text-xs text-amber-600 block mb-1">Snack</label>
                          <input type="text" inputMode="numeric" value={c.snack}
                            onChange={(e) => setNewLocCell(s.id, "snack", e.target.value)}
                            className="w-20 px-2 py-1.5 border border-amber-300 rounded-lg text-sm text-center" placeholder="0" />
                        </div>
                        <button
                          onClick={() => createOrder(s.id)}
                          disabled={saving || (total <= 0 && (parseInt(c.snack) || 0) <= 0)}
                          className="px-4 py-1.5 text-sm bg-gray-800 text-white rounded-lg hover:bg-gray-700 disabled:opacity-40"
                        >
                          Buat Order
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {orders.length === 0 && unorderedSessions.length === 0 && (
            <div className="text-center py-16 text-gray-400 text-sm">Belum ada sesi makan aktif</div>
          )}
        </div>
      )}

      {/* Modal Rekap / Monitoring Mingguan */}
      {showRecap && (() => {
        const end = new Date(recapMonday); end.setDate(recapMonday.getDate() + 6);
        const periode = `${recapMonday.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })} – ${end.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}`;
        const byDay: Record<string, CateringOrder[]> = {};
        for (const o of recapOrders) { const k = ymd(new Date(o.date)); (byDay[k] ??= []).push(o); }
        const grandTotal = recapOrders.reduce((s, o) => s + o.orderedQty, 0);
        const verifiedCount = recapOrders.filter((o) => o.status === "VERIFIED").length;
        const draftCount = recapOrders.filter((o) => o.status === "DRAFT").length;
        // Susun 7 hari
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(recapMonday); d.setDate(recapMonday.getDate() + i); return d; });
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Rekap Pesanan Mingguan</h3>
                  <p className="text-xs text-gray-400">{recapOrders.length} pesanan · {grandTotal} porsi · {draftCount} draft · {verifiedCount} terverifikasi</p>
                </div>
                <div className="flex items-center gap-2">
                  {draftCount > 0 && (
                    <button onClick={finalizeAllRecap} disabled={finalizing}
                      className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-sm font-semibold rounded-lg">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      {finalizing ? "Memproses..." : `Finalisasi Semua (${draftCount})`}
                    </button>
                  )}
                  <button onClick={printWeeklyPO} disabled={recapOrders.length === 0}
                    className="flex items-center gap-1.5 px-3 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-300 text-white text-sm font-semibold rounded-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2z" /></svg>
                    Cetak PO Mingguan
                  </button>
                  <button onClick={() => setShowRecap(false)} className="text-gray-400 hover:text-gray-600">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </div>
              </div>

              {/* Navigasi minggu */}
              <div className="px-6 py-2.5 border-b border-gray-100 flex items-center gap-2">
                <button onClick={() => shiftRecapWeek(-7)} className="px-2 py-1 text-gray-500 hover:bg-gray-100 rounded">‹</button>
                <span className="text-sm font-semibold text-gray-700 tabular-nums">{periode}</span>
                <button onClick={() => shiftRecapWeek(7)} className="px-2 py-1 text-gray-500 hover:bg-gray-100 rounded">›</button>
                <button onClick={() => openRecap(getMonday(new Date()))} className="ml-2 text-xs text-indigo-600 hover:underline">Minggu ini</button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                {recapLoading ? (
                  <div className="py-12 text-center text-gray-400">Memuat...</div>
                ) : recapOrders.length === 0 ? (
                  <div className="py-12 text-center text-sm text-gray-400">Belum ada pesanan pada minggu ini</div>
                ) : (
                  <div className="space-y-4">
                    {days.map((d) => {
                      const k = ymd(d);
                      const list = (byDay[k] ?? []).sort((a, b) => a.mealSession.startTime.localeCompare(b.mealSession.startTime));
                      if (list.length === 0) return null;
                      const dayTot = list.reduce((s, o) => s + o.orderedQty, 0);
                      return (
                        <div key={k} className="border border-gray-200 rounded-xl overflow-hidden">
                          <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex items-center justify-between">
                            <span className="text-sm font-semibold text-gray-800">
                              {HARI[d.getDay()]}, {d.toLocaleDateString("id-ID", { day: "numeric", month: "long" })}
                            </span>
                            <span className="text-xs text-gray-500">{dayTot} porsi</span>
                          </div>
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-xs text-gray-500 text-left">
                                <th className="px-4 py-1.5 font-medium">Sesi</th>
                                <th className="px-2 py-1.5 font-medium text-center">Kantin</th>
                                <th className="px-2 py-1.5 font-medium text-center">Pos</th>
                                <th className="px-2 py-1.5 font-medium text-center">WH</th>
                                <th className="px-2 py-1.5 font-medium text-center">Total</th>
                                <th className="px-2 py-1.5 font-medium text-center text-amber-600">Snack</th>
                                <th className="px-3 py-1.5 font-medium text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                              {list.map((o) => (
                                <tr key={o.id}>
                                  <td className="px-4 py-1.5">{o.mealSession.name}</td>
                                  <td className="px-2 py-1.5 text-center">{o.qtyKantin}</td>
                                  <td className="px-2 py-1.5 text-center">{o.qtyPos}</td>
                                  <td className="px-2 py-1.5 text-center">{o.qtyWarehouse}</td>
                                  <td className="px-2 py-1.5 text-center font-bold">{o.orderedQty}</td>
                                  <td className="px-2 py-1.5 text-center text-amber-600 font-semibold">{o.snackQty || 0}</td>
                                  <td className="px-3 py-1.5 text-center">
                                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${STATUS_COLOR[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Pesan Mingguan */}
      {showWeekly && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Pesan / Edit Catering Mingguan</h3>
                <p className="text-xs text-gray-400">Isi atau ubah porsi per lokasi untuk tiap hari & sesi. Hanya pesanan yang sudah diverifikasi checker yang terkunci (🔒).</p>
              </div>
              <button onClick={() => setShowWeekly(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Pilih minggu */}
            <div className="px-6 py-3 border-b border-gray-100 flex items-center gap-3">
              <span className="text-sm text-gray-600">Mulai minggu (Senin):</span>
              <input type="date" value={ymd(weekMonday)}
                onChange={(e) => loadWeekInto(getMonday(new Date(e.target.value + "T00:00:00")))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
              <span className="text-xs text-gray-400">
                {weekMonday.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })} – {new Date(weekMonday.getTime() + 6 * 864e5).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {weekLoading && <p className="text-sm text-indigo-500 text-center py-2">Memuat pesanan minggu ini...</p>}
              {sessions.length === 0 && <p className="text-sm text-gray-400 text-center py-8">Belum ada sesi makan. Buat di menu Sesi Makan.</p>}
              {sessions.map((s) => {
                const days = weekly[s.id] ?? emptyWeek();
                const sessionTotal = days.reduce((sum, c) => sum + dayTotal(c), 0);
                return (
                  <div key={s.id} className="border border-gray-200 rounded-xl overflow-hidden">
                    <div className="flex items-center justify-between bg-gray-50 px-4 py-2.5 border-b border-gray-100">
                      <div>
                        <span className="font-semibold text-gray-900">{s.name}</span>
                        <span className="text-xs text-gray-400 ml-2">{s.startTime}–{s.endTime}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500">Total minggu: <strong className="text-gray-800">{sessionTotal}</strong> porsi</span>
                        <button onClick={() => copyFirstDay(s.id)} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                          Salin Senin ke semua hari
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-gray-500">
                            <th className="px-3 py-2 font-medium">Hari</th>
                            {LOCATIONS.map((l) => <th key={l.key} className="px-2 py-2 font-medium text-center">{l.short}</th>)}
                            <th className="px-3 py-2 font-medium text-center">Total</th>
                            <th className="px-2 py-2 font-medium text-center text-amber-600">Snack</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {days.map((c, idx) => {
                            const d = new Date(weekMonday); d.setDate(weekMonday.getDate() + idx);
                            const t = dayTotal(c);
                            const isLocked = !!weekLocked[`${s.id}-${idx}`];
                            return (
                              <tr key={idx} className={isLocked ? "bg-gray-50/70" : ""}>
                                <td className="px-3 py-1.5 whitespace-nowrap">
                                  <span className="text-gray-700">{HARI[d.getDay()]}</span>
                                  <span className="text-xs text-gray-400 ml-1">{d.getDate()}/{d.getMonth() + 1}</span>
                                  {isLocked && <span className="ml-1 text-xs" title="Sudah diverifikasi checker">🔒</span>}
                                </td>
                                {LOCATIONS.map((l) => (
                                  <td key={l.key} className="px-2 py-1.5">
                                    <input type="text" inputMode="numeric" value={c[l.key]} disabled={isLocked}
                                      onChange={(e) => setWeeklyCell(s.id, idx, l.key, e.target.value)}
                                      className="w-16 px-2 py-1 border border-gray-300 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                                      placeholder="0" />
                                  </td>
                                ))}
                                <td className="px-3 py-1.5 text-center font-semibold text-gray-700">{t || "-"}</td>
                                <td className="px-2 py-1.5">
                                  <input type="text" inputMode="numeric" value={c.snack} disabled={isLocked}
                                    onChange={(e) => setWeeklyCell(s.id, idx, "snack", e.target.value)}
                                    className="w-16 px-2 py-1 border border-amber-300 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                                    placeholder="0" />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-3 border-t border-gray-100 flex gap-2">
              <button onClick={() => setShowWeekly(false)} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">Batal</button>
              <button onClick={submitWeekly} disabled={saving || weekLoading}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-semibold">
                {saving ? "Menyimpan..." : "Simpan Pesanan Mingguan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
