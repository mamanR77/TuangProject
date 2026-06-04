import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import ExportClaimsButton from "./ExportClaimsButton";

async function getClaimsData(dateStr?: string) {
  const date = dateStr ? new Date(dateStr) : new Date();
  date.setHours(0, 0, 0, 0);

  const claims = await prisma.mealClaim.findMany({
    where: { date },
    include: {
      employee: { select: { employeeId: true, name: true, department: true, position: true } },
      mealSession: { select: { name: true } },
    },
    orderBy: { claimedAt: "desc" },
  });

  return { claims, date };
}


export default async function ClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date: dateParam } = await searchParams;
  const { claims, date } = await getClaimsData(dateParam);

  // Group by employee NIK
  const byNik: Record<string, { name: string; nik: string; department: string; claims: typeof claims }> = {};
  for (const c of claims) {
    const nik = c.employee.employeeId;
    if (!byNik[nik]) byNik[nik] = { name: c.employee.name, nik, department: c.employee.department, claims: [] };
    byNik[nik].claims.push(c);
  }

  const uniqueEmployees = Object.keys(byNik).length;
  const multipleClaimers = Object.values(byNik).filter((e) => e.claims.length > 1);

  // Baris untuk export Excel (urut sesuai tabel: terbaru dulu)
  const LOC_LABEL: Record<string, string> = { KANTIN: "Kantin 2nd Fl", POS: "Pos Security", WAREHOUSE: "Warehouse" };
  const exportRows = claims.map((c) => ({
    jam: new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(c.claimedAt),
    nik: c.employee.employeeId,
    nama: c.employee.name,
    departemen: c.employee.department,
    jenis: c.claimType === "SNACK" ? "Snack" : "Makan",
    sesi: c.mealSession?.name ?? "—",
    lokasi: LOC_LABEL[c.location] ?? c.location,
    pengambilanKe: c.sequence,
  }));
  const dateStr = date.toISOString().slice(0, 10);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Log Klaim Makan</h1>
          <p className="text-sm text-gray-500 mt-1">{formatDate(date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportClaimsButton rows={exportRows} dateStr={dateStr} dateLabel={formatDate(date)} />
          <form method="GET">
            <input
              type="date"
              name="date"
              defaultValue={dateStr}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </form>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-gray-900">{claims.length}</p>
          <p className="text-xs text-gray-500 mt-0.5">Total Pengambilan</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-4">
          <p className="text-2xl font-bold text-indigo-600">{uniqueEmployees}</p>
          <p className="text-xs text-gray-500 mt-0.5">Karyawan</p>
        </div>
        <div className={`rounded-xl shadow-sm p-4 ${multipleClaimers.length > 0 ? "bg-amber-50 border border-amber-200" : "bg-white"}`}>
          <p className={`text-2xl font-bold ${multipleClaimers.length > 0 ? "text-amber-600" : "text-gray-900"}`}>{multipleClaimers.length}</p>
          <p className="text-xs text-gray-500 mt-0.5">Ambil Lebih dari 1x</p>
        </div>
      </div>

      {/* Karyawan dengan pengambilan >1x (untuk ditinjau Business Support) */}
      {multipleClaimers.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <h3 className="text-sm font-semibold text-amber-700 mb-2">Karyawan Ambil Lebih dari 1x Hari Ini</h3>
          <div className="space-y-1">
            {multipleClaimers.map((e) => (
              <div key={e.nik} className="flex items-center justify-between text-sm">
                <span className="font-mono text-amber-800 font-medium">{e.nik} · {e.name}</span>
                <span className="text-amber-600">
                  {e.claims.length}x — {e.claims.map((c) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(c.claimedAt)).reverse().join(", ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Log Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Detail Log Scan</h2>
          <span className="text-xs text-gray-400">{claims.length} entri</span>
        </div>

        {claims.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-400">
            Belum ada data scan untuk tanggal ini
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Jam</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">NIK</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Nama</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Dept</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Jenis</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Sesi</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Pengambilan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {claims.map((claim) => (
                  <tr key={claim.id} className={claim.sequence > 1 ? "bg-amber-50/40" : ""}>
                    <td className="px-4 py-3 font-mono text-gray-600 text-xs tabular-nums">
                      {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(claim.claimedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-gray-900">{claim.employee.employeeId}</td>
                    <td className="px-4 py-3 text-gray-800">{claim.employee.name}</td>
                    <td className="px-4 py-3 text-gray-500">{claim.employee.department}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${claim.claimType === "SNACK" ? "bg-amber-100 text-amber-700" : "bg-indigo-50 text-indigo-700"}`}>
                        {claim.claimType === "SNACK" ? "Snack" : "Makan"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{claim.mealSession?.name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${claim.sequence > 1 ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>
                        ke-{claim.sequence}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
