'use client';
import { useEffect, useMemo, useState } from 'react';
import { api, download, upload } from '@/lib/api';
import { Button, Card, Input, PageHeader, Pagination, Select } from '@/components/ui';

export default function ScoresPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState('asc');
  const [classFilter, setClassFilter] = useState('ALL');
  const [studentPage, setStudentPage] = useState(1);
  const [studentPageSize, setStudentPageSize] = useState(25);
  const [recapPage, setRecapPage] = useState(1);
  const [recapPageSize, setRecapPageSize] = useState(25);
  const [viewTab, setViewTab] = useState<'students' | 'recap'>('students');
  const [frozen, setFrozen] = useState(false);
  const [rf, setRf] = useState<File | null>(null);
  const [tf, setTf] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [d, s, pkgs] = await Promise.all([
        api<any[]>(`/scores/summary?search=${encodeURIComponent(q)}`),
        api<any>('/scores/status'),
        api<any[]>('/packages').catch(() => []),
      ]);
      setRows(d);
      setFrozen(s.frozen);
      setPackages(pkgs);
    } catch (e: any) {
      setMsg(`Gagal memuat data: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Distinct origin classes for filter
  const distinctClasses = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.originClass && r.originClass !== '-') set.add(r.originClass);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filteredStudents = useMemo(() => {
    return rows.filter((r) => {
      if (classFilter !== 'ALL' && r.originClass !== classFilter) return false;
      return true;
    });
  }, [rows, classFilter]);

  const sortedStudents = useMemo(() => {
    return [...filteredStudents].sort((a, b) => {
      const x = a[sort] ?? '';
      const y = b[sort] ?? '';
      const v = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return order === 'asc' ? v : -v;
    });
  }, [filteredStudents, sort, order]);

  const paginatedStudents = useMemo(() => {
    if (studentPageSize >= 999999) return sortedStudents;
    const start = (studentPage - 1) * studentPageSize;
    return sortedStudents.slice(start, start + studentPageSize);
  }, [sortedStudents, studentPage, studentPageSize]);

  function handleSort(column: string) {
    if (sort === column) {
      setOrder(order === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(column);
      setOrder('asc');
    }
    setStudentPage(1);
  }

  function getSortIndicator(column: string) {
    if (sort !== column) return <span className="text-gray-300 ml-1">⇅</span>;
    return <span className="text-blue-700 font-black ml-1">{order === 'asc' ? '▲' : '▼'}</span>;
  }

  // Rekapitulasi Pilihan Paket (P1, P2, P3)
  const choiceRecap = useMemo(() => {
    const recapMap = new Map<string, { id: number; name: string; title: string; capacity: number; p1: number; p2: number; p3: number; total: number }>();

    // Inisialisasi dari paket yang ada
    packages.forEach((pkg) => {
      recapMap.set(pkg.class.name, {
        id: pkg.id,
        name: pkg.class.name,
        title: pkg.title,
        capacity: pkg.capacity,
        p1: 0,
        p2: 0,
        p3: 0,
        total: 0,
      });
    });

    // Hitung dari data siswa
    rows.forEach((student) => {
      student.choices?.forEach((c: any) => {
        const entry = recapMap.get(c.className) ?? {
          id: c.packageId,
          name: c.className,
          title: '',
          capacity: 36,
          p1: 0,
          p2: 0,
          p3: 0,
          total: 0,
        };

        if (c.priority === 1) entry.p1 += 1;
        if (c.priority === 2) entry.p2 += 1;
        if (c.priority === 3) entry.p3 += 1;
        entry.total += 1;

        recapMap.set(c.className, entry);
      });
    });

    return [...recapMap.values()].sort((a, b) => b.p1 - a.p1 || b.total - a.total);
  }, [rows, packages]);

  // Statistik Ringkas
  const stats = useMemo(() => {
    const total = rows.length;
    const withReport = rows.filter((r) => r.reportAverage !== null).length;
    const withTka = rows.filter((r) => r.tka !== null).length;
    const withChoices = rows.filter((r) => r.choices && r.choices.length > 0).length;
    return { total, withReport, withTka, withChoices };
  }, [rows]);

  async function imp(path: string, f: File | null) {
    if (!f) return;
    try {
      const r: any = await upload(path, f);
      setMsg(`${r.success} baris berhasil diimpor, ${r.failed} gagal.`);
      load();
    } catch (e: any) {
      setMsg(`Gagal impor: ${e.message}`);
    }
  }

  async function freeze() {
    try {
      await api(frozen ? '/scores/unfreeze' : '/scores/freeze', { method: 'POST' });
      setMsg(frozen ? 'Freeze data nilai dibuka.' : 'Data nilai berhasil di-freeze (dikunci).');
      load();
    } catch (e: any) {
      setMsg(`Gagal: ${e.message}`);
    }
  }

  return (
    <>
      <PageHeader
        title="Nilai Akademik & Pilihan Siswa"
        description="Ringkasan nilai rapor Semester 1–2, nilai TKA, dan sebaran pilihan paket kelas XI."
        actions={
          <Button
            variant={frozen ? 'secondary' : 'primary'}
            onClick={freeze}
          >
            {frozen ? '🔓 Buka Freeze Data' : '🔒 Freeze Data Nilai'}
          </Button>
        }
      />

      {msg && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-xs text-blue-600 hover:text-blue-900">✕ Tutup</button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-gray-500">Total Siswa</div>
          <div className="mt-1 text-2xl font-black text-gray-900">{stats.total}</div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-gray-500">Ada Nilai Rapor</div>
          <div className="mt-1 text-2xl font-black text-blue-600">{stats.withReport} <span className="text-xs text-gray-400 font-normal">/ {stats.total}</span></div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-gray-500">Ada Nilai TKA</div>
          <div className="mt-1 text-2xl font-black text-indigo-600">{stats.withTka} <span className="text-xs text-gray-400 font-normal">/ {stats.total}</span></div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-gray-500">Sudah Memilih Paket</div>
          <div className="mt-1 text-2xl font-black text-emerald-600">{stats.withChoices} <span className="text-xs text-gray-400 font-normal">/ {stats.total}</span></div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-gray-500">Status Data</div>
          <div className="mt-1">
            <span className={`badge ${frozen ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>
              {frozen ? 'Terkunci (Freeze)' : 'Bebas Diedit'}
            </span>
          </div>
        </div>
      </div>

      {/* TAB NAVIGATION */}
      <div className="mb-4 flex gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
            viewTab === 'students'
              ? 'bg-[#10285f] text-white shadow-sm'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
          onClick={() => setViewTab('students')}
        >
          📋 Tabel Daftar Nilai & Pilihan 1, 2, 3 Siswa
        </button>
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
            viewTab === 'recap'
              ? 'bg-[#10285f] text-white shadow-sm'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
          onClick={() => setViewTab('recap')}
        >
          📊 Tabel Rekapitulasi Peminat Paket (P1, P2, P3)
        </button>
      </div>

      {/* TAB 1: DAFTAR NILAI & PILIHAN SISWA */}
      {viewTab === 'students' && (
        <Card>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_120px_auto]">
            <Input
              placeholder="Cari nama atau NIS siswa..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setStudentPage(1);
              }}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
            <Select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setStudentPage(1);
              }}
            >
              <option value="ALL">Semua Kelas Asal</option>
              {distinctClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </Select>
            <Select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setStudentPage(1);
              }}
            >
              <option value="name">Sort: Nama Siswa</option>
              <option value="nis">Sort: NIS</option>
              <option value="originClass">Sort: Kelas Asal</option>
              <option value="reportAverage">Sort: Rata-rata Rapor</option>
              <option value="tka">Sort: Nilai TKA</option>
              <option value="semester1">Sort: Semester 1</option>
              <option value="semester2">Sort: Semester 2</option>
            </Select>
            <Select
              value={order}
              onChange={(e) => {
                setOrder(e.target.value);
                setStudentPage(1);
              }}
            >
              <option value="asc">Naik (A-Z / Rendah)</option>
              <option value="desc">Turun (Z-A / Tinggi)</option>
            </Select>
            <Button onClick={load}>Cari</Button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('nis')}
                  >
                    <div className="flex items-center">
                      <span>NIS</span>
                      {getSortIndicator('nis')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center">
                      <span>Nama Siswa</span>
                      {getSortIndicator('name')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('originClass')}
                  >
                    <div className="flex items-center">
                      <span>Kelas Asal</span>
                      {getSortIndicator('originClass')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('semester1')}
                  >
                    <div className="flex items-center">
                      <span>S1</span>
                      {getSortIndicator('semester1')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('semester2')}
                  >
                    <div className="flex items-center">
                      <span>S2</span>
                      {getSortIndicator('semester2')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('reportAverage')}
                  >
                    <div className="flex items-center">
                      <span>Rata Rapor</span>
                      {getSortIndicator('reportAverage')}
                    </div>
                  </th>
                  <th
                    className="cursor-pointer hover:bg-gray-100 transition select-none"
                    onClick={() => handleSort('tka')}
                  >
                    <div className="flex items-center">
                      <span>TKA</span>
                      {getSortIndicator('tka')}
                    </div>
                  </th>
                  <th className="min-w-[120px]">Pilihan 1</th>
                  <th className="min-w-[120px]">Pilihan 2</th>
                  <th className="min-w-[120px]">Pilihan 3</th>
                </tr>
              </thead>
              <tbody>
                {paginatedStudents.map((r, i) => {
                  const rowNo = studentPageSize >= 999999 ? i + 1 : (studentPage - 1) * studentPageSize + i + 1;
                  const p1 = r.choices?.find((c: any) => c.priority === 1);
                  const p2 = r.choices?.find((c: any) => c.priority === 2);
                  const p3 = r.choices?.find((c: any) => c.priority === 3);

                  return (
                    <tr key={r.id}>
                      <td className="text-center font-medium text-gray-500">{rowNo}</td>
                      <td><span className="font-mono text-xs font-semibold">{r.nis}</span></td>
                      <td className="font-bold">{r.name}</td>
                      <td><span className="badge">{r.originClass ?? '-'}</span></td>
                      <td>{r.semester1 !== null && r.semester1 !== undefined ? Number(r.semester1).toFixed(2) : '-'}</td>
                      <td>{r.semester2 !== null && r.semester2 !== undefined ? Number(r.semester2).toFixed(2) : '-'}</td>
                      <td>
                        {r.reportAverage !== null && r.reportAverage !== undefined ? (
                          <span className="font-bold text-blue-700">{Number(r.reportAverage).toFixed(2)}</span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td>
                        {r.tka !== null && r.tka !== undefined ? (
                          <span className="font-bold text-indigo-700">{Number(r.tka).toFixed(2)}</span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      {/* Pilihan 1 */}
                      <td>
                        {p1 ? (
                          <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 border border-blue-200">
                            {p1.className}
                          </span>
                        ) : (
                          <span className="text-gray-300 text-xs">-</span>
                        )}
                      </td>
                      {/* Pilihan 2 */}
                      <td>
                        {p2 ? (
                          <span className="inline-flex items-center rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 border border-indigo-200">
                            {p2.className}
                          </span>
                        ) : (
                          <span className="text-gray-300 text-xs">-</span>
                        )}
                      </td>
                      {/* Pilihan 3 */}
                      <td>
                        {p3 ? (
                          <span className="inline-flex items-center rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800 border border-slate-200">
                            {p3.className}
                          </span>
                        ) : (
                          <span className="text-gray-300 text-xs">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {paginatedStudents.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-gray-500">
                      Tidak ada data siswa ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            totalItems={filteredStudents.length}
            currentPage={studentPage}
            pageSize={studentPageSize}
            onPageChange={setStudentPage}
            onPageSizeChange={setStudentPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
            label="siswa"
          />
        </Card>
      )}

      {/* TAB 2: REKAPITULASI PEMINAT PAKET */}
      {viewTab === 'recap' && (
        <Card>
          <div className="mb-3">
            <h3 className="text-base font-bold text-gray-800">Tabel Rekapitulasi Peminat Paket Kelas XI</h3>
            <p className="text-xs text-gray-500">
              Jumlah pemilih masing-masing paket berdasarkan urutan prioritas (Pilihan 1, Pilihan 2, dan Pilihan 3).
            </p>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th>Kelas XI</th>
                  <th>Nama Paket</th>
                  <th>Kapasitas</th>
                  <th className="bg-blue-50 text-blue-900 font-black">Pilihan 1 (P1)</th>
                  <th className="bg-indigo-50 text-indigo-900 font-bold">Pilihan 2 (P2)</th>
                  <th className="bg-slate-50 text-slate-900 font-bold">Pilihan 3 (P3)</th>
                  <th>Total Peminat</th>
                  <th>Status Kuota P1</th>
                </tr>
              </thead>
              <tbody>
                {choiceRecap
                  .slice(
                    recapPageSize >= 999999 ? 0 : (recapPage - 1) * recapPageSize,
                    recapPageSize >= 999999 ? choiceRecap.length : recapPage * recapPageSize,
                  )
                  .map((pkg, idx) => {
                    const rowNo = recapPageSize >= 999999 ? idx + 1 : (recapPage - 1) * recapPageSize + idx + 1;
                    const rasio = pkg.capacity > 0 ? (pkg.p1 / pkg.capacity) * 100 : 0;
                    return (
                      <tr key={pkg.name}>
                        <td className="text-center font-medium text-gray-500">{rowNo}</td>
                        <td className="font-black text-sm">{pkg.name}</td>
                        <td className="text-xs text-gray-600">{pkg.title || '-'}</td>
                        <td><b>{pkg.capacity}</b> siswa</td>
                        <td className="bg-blue-50 font-black text-blue-700 text-base">{pkg.p1}</td>
                        <td className="bg-indigo-50 font-bold text-indigo-700">{pkg.p2}</td>
                        <td className="bg-slate-50 font-bold text-slate-700">{pkg.p3}</td>
                        <td className="font-bold">{pkg.total} pemilih</td>
                        <td>
                          <span
                            className={`badge ${
                              pkg.p1 > pkg.capacity
                                ? 'bg-red-100 text-red-800'
                                : pkg.p1 === pkg.capacity
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {pkg.p1 > pkg.capacity
                              ? `Over demand (+${pkg.p1 - pkg.capacity})`
                              : `${pkg.p1}/${pkg.capacity} (${rasio.toFixed(0)}%)`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                {choiceRecap.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-gray-500">
                      Belum ada paket kelas atau data pilihan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            totalItems={choiceRecap.length}
            currentPage={recapPage}
            pageSize={recapPageSize}
            onPageChange={setRecapPage}
            onPageSizeChange={setRecapPageSize}
            pageSizeOptions={[10, 25, 50]}
            label="paket"
          />
        </Card>
      )}

      {/* IMPORT SECTION */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Import Nilai Rapor (Excel)</h3>
            <Button
              variant="secondary"
              className="text-xs"
              onClick={() => download('/scores/report-template', 'template-import-rapor.xlsx')}
            >
              Unduh Template Rapor
            </Button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Unggah file Excel nilai rapor semester 1 dan semester 2 per mata pelajaran.
          </p>
          <input
            className="mt-3 block text-sm"
            type="file"
            accept=".xlsx,.xls"
            disabled={frozen}
            onChange={(e) => setRf(e.target.files?.[0] ?? null)}
          />
          <Button
            className="mt-3"
            disabled={frozen || !rf}
            onClick={() => imp('/scores/import-report', rf)}
          >
            {frozen ? 'Data Sedang Di-freeze' : 'Import Rapor'}
          </Button>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Import Nilai TKA (Excel)</h3>
            <Button
              variant="secondary"
              className="text-xs"
              onClick={() => download('/scores/tka-template', 'template-import-tka.xlsx')}
            >
              Unduh Template TKA
            </Button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Unggah file Excel nilai Tes Kemampuan Akademik (TKA) siswa.
          </p>
          <input
            className="mt-3 block text-sm"
            type="file"
            accept=".xlsx,.xls"
            disabled={frozen}
            onChange={(e) => setTf(e.target.files?.[0] ?? null)}
          />
          <Button
            className="mt-3"
            disabled={frozen || !tf}
            onClick={() => imp('/scores/import-tka', tf)}
          >
            {frozen ? 'Data Sedang Di-freeze' : 'Import TKA'}
          </Button>
        </Card>
      </div>
    </>
  );
}
