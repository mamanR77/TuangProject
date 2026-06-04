"use client";

import { useEffect, useState } from "react";

type CateringOrder = {
  id: string;
  date: string;
  mealSession: { name: string; startTime: string; endTime: string };
  orderedQty: number;
  confirmedQty: number | null;
  deliveredQty: number | null;
  qtyKantin: number;
  qtyPos: number;
  qtyWarehouse: number;
  status: string;
  hrganotes: string | null;
  vendorNotes: string | null;
};

const STEPS = [
  { key: "DRAFT",     label: "Draft" },
  { key: "SENT",      label: "Diterima" },
  { key: "CONFIRMED", label: "Dikonfirmasi" },
  { key: "DELIVERED", label: "Dikirim" },
  { key: "VERIFIED",  label: "Terverifikasi" },
];

function StatusStepper({ status }: { status: string }) {
  const idx = STEPS.findIndex((s) => s.key === status);
  return (
    <div className="flex items-center gap-1">
      {STEPS.map((s, i) => (
        <div key={s.key} className="flex items-center">
          <div className={`w-2 h-2 rounded-full ${i <= idx ? "bg-orange-500" : "bg-gray-200"}`} />
          {i < STEPS.length - 1 && <div className={`w-6 h-0.5 ${i < idx ? "bg-orange-500" : "bg-gray-200"}`} />}
        </div>
      ))}
      <span className="text-xs text-gray-500 ml-1">{STEPS[idx]?.label}</span>
    </div>
  );
}

export default function VendorPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [orders, setOrders] = useState<CateringOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeModal, setActiveModal] = useState<{ orderId: string; action: "CONFIRM" | "DELIVER" } | null>(null);
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function fetchOrders() {
    setLoading(true);
    try {
      const res = await fetch(`/api/catering-orders?date=${date}`);
      if (!res.ok) { setOrders([]); return; }
      const text = await res.text();
      if (!text) { setOrders([]); return; }
      const data = JSON.parse(text);
      // vendor only sees SENT and above, urut by jam sesi (Shift 1 → 2 → 3)
      const list = Array.isArray(data)
        ? data.filter((o: CateringOrder) => o.status !== "DRAFT")
            .sort((a: CateringOrder, b: CateringOrder) => a.mealSession.startTime.localeCompare(b.mealSession.startTime))
        : [];
      setOrders(list);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchOrders(); }, [date]);

  function openModal(orderId: string, action: "CONFIRM" | "DELIVER", defaultQty: number) {
    setActiveModal({ orderId, action });
    setQty(String(defaultQty));
    setNote("");
  }

  async function submitAction() {
    if (!activeModal) return;
    setSaving(true);
    const { orderId, action } = activeModal;
    const payload =
      action === "CONFIRM"
        ? { action: "CONFIRM", confirmedQty: parseInt(qty), vendorNotes: note }
        : { action: "DELIVER", deliveredQty: parseInt(qty), vendorNotes: note };

    await fetch(`/api/catering-orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setActiveModal(null);
    await fetchOrders();
    setSaving(false);
  }

  const today = new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  const pendingConfirm = orders.filter((o) => o.status === "SENT").length;
  const pendingDeliver = orders.filter((o) => o.status === "CONFIRMED").length;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Order Masuk</h1>
          <p className="text-sm text-gray-500 mt-1">{today}</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        />
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <p className="text-2xl font-bold text-gray-900">{orders.length}</p>
          <p className="text-xs text-gray-500">Total Order</p>
        </div>
        <div className={`rounded-xl p-4 shadow-sm ${pendingConfirm > 0 ? "bg-orange-50 border border-orange-200" : "bg-white"}`}>
          <p className="text-2xl font-bold text-orange-600">{pendingConfirm}</p>
          <p className="text-xs text-gray-500">Perlu Konfirmasi Penerimaan</p>
        </div>
        <div className={`rounded-xl p-4 shadow-sm ${pendingDeliver > 0 ? "bg-blue-50 border border-blue-200" : "bg-white"}`}>
          <p className="text-2xl font-bold text-blue-600">{pendingDeliver}</p>
          <p className="text-xs text-gray-500">Perlu Konfirmasi Pengiriman</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400">Memuat pesanan...</div>
      ) : orders.length === 0 ? (
        <div className="text-center py-16 text-gray-400 bg-white rounded-xl">
          <p className="text-lg font-medium mb-1">Tidak ada pesanan masuk</p>
          <p className="text-sm">Pesanan akan muncul setelah Business Support mengirimkan order</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              {/* Card Header */}
              <div className={`px-5 py-3 border-b flex items-center justify-between ${
                order.status === "SENT" ? "bg-orange-50 border-orange-200" :
                order.status === "CONFIRMED" ? "bg-blue-50 border-blue-200" :
                order.status === "DELIVERED" ? "bg-green-50 border-green-200" : "bg-gray-50 border-gray-200"
              }`}>
                <div>
                  <p className="font-semibold text-gray-900">{order.mealSession.name}</p>
                  <p className="text-xs text-gray-500">{order.mealSession.startTime} – {order.mealSession.endTime}</p>
                </div>
                <StatusStepper status={order.status} />
              </div>

              {/* Quantities */}
              <div className="px-5 py-4">
                <div className="flex gap-8 mb-4">
                  <div className="text-center">
                    <p className="text-3xl font-bold text-gray-900">{order.orderedQty}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Dipesan Business Support</p>
                  </div>
                  {order.confirmedQty != null && (
                    <>
                      <div className="flex items-center text-gray-300">→</div>
                      <div className="text-center">
                        <p className={`text-3xl font-bold ${order.confirmedQty !== order.orderedQty ? "text-orange-600" : "text-green-600"}`}>
                          {order.confirmedQty}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">Konfirmasi Anda</p>
                        {order.confirmedQty !== order.orderedQty && (
                          <p className="text-xs text-orange-500">
                            {order.confirmedQty > order.orderedQty ? "+" : ""}{order.confirmedQty - order.orderedQty} dari pesanan
                          </p>
                        )}
                      </div>
                    </>
                  )}
                  {order.deliveredQty != null && (
                    <>
                      <div className="flex items-center text-gray-300">→</div>
                      <div className="text-center">
                        <p className={`text-3xl font-bold ${order.deliveredQty !== (order.confirmedQty ?? order.orderedQty) ? "text-red-600" : "text-green-600"}`}>
                          {order.deliveredQty}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">Dikirim Aktual</p>
                      </div>
                    </>
                  )}
                </div>

                {/* Lokasi pengiriman — vendor antar ke sini */}
                {(order.qtyKantin + order.qtyPos + order.qtyWarehouse) > 0 && (
                  <div className="bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2.5 mb-3">
                    <p className="text-xs font-semibold text-indigo-700 mb-1.5">Antar catering ke:</p>
                    <div className="flex flex-wrap gap-2">
                      {order.qtyKantin > 0 && <span className="text-xs font-medium px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-gray-700">Kantin 2nd Fl: <strong>{order.qtyKantin}</strong></span>}
                      {order.qtyPos > 0 && <span className="text-xs font-medium px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-gray-700">Pos Security: <strong>{order.qtyPos}</strong></span>}
                      {order.qtyWarehouse > 0 && <span className="text-xs font-medium px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-gray-700">Warehouse: <strong>{order.qtyWarehouse}</strong></span>}
                    </div>
                  </div>
                )}

                {order.hrganotes && (
                  <div className="bg-gray-50 rounded-lg px-3 py-2 mb-3">
                    <p className="text-xs text-gray-500"><span className="font-medium text-gray-700">Catatan Business Support:</span> {order.hrganotes}</p>
                  </div>
                )}
                {order.vendorNotes && (
                  <div className="bg-orange-50 rounded-lg px-3 py-2 mb-3">
                    <p className="text-xs text-orange-700"><span className="font-medium">Catatan Anda:</span> {order.vendorNotes}</p>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex gap-2 pt-1">
                  {order.status === "SENT" && (
                    <button
                      onClick={() => openModal(order.id, "CONFIRM", order.orderedQty)}
                      className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl text-sm transition-colors"
                    >
                      Konfirmasi Penerimaan Order
                    </button>
                  )}
                  {order.status === "CONFIRMED" && (
                    <button
                      onClick={() => openModal(order.id, "DELIVER", order.confirmedQty ?? order.orderedQty)}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition-colors"
                    >
                      Konfirmasi Sudah Dikirim
                    </button>
                  )}
                  {(order.status === "DELIVERED" || order.status === "VERIFIED") && (
                    <div className="flex-1 py-2.5 bg-green-100 text-green-700 font-semibold rounded-xl text-sm text-center">
                      {order.status === "VERIFIED" ? "Terverifikasi Checker ✓" : "Menunggu Verifikasi Checker"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Konfirmasi */}
      {activeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-1">
              {activeModal.action === "CONFIRM" ? "Konfirmasi Penerimaan Order" : "Konfirmasi Pengiriman"}
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {activeModal.action === "CONFIRM"
                ? "Masukkan jumlah yang bisa Anda siapkan. Default sesuai pesanan Business Support."
                : "Masukkan jumlah porsi yang benar-benar Anda kirim."}
            </p>
            <div className="mb-4">
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                Jumlah Porsi
              </label>
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-center text-2xl font-bold focus:outline-none focus:ring-2 focus:ring-orange-500"
                min={1}
              />
            </div>
            <div className="mb-5">
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                Catatan (opsional)
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm resize-none focus:outline-none focus:ring-2 focus:ring-orange-500"
                rows={2}
                placeholder="Misal: stok ayam terbatas, diganti menu lain..."
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setActiveModal(null)}
                className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                onClick={submitAction}
                disabled={saving || !qty}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-orange-300 text-white rounded-xl text-sm font-semibold transition-colors"
              >
                {saving ? "Menyimpan..." : "Konfirmasi"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
