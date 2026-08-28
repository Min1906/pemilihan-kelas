'use client';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { Button, Card, Input, Label, Modal, PageHeader, Select } from '@/components/ui';

export default function SubjectsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [years, setYears] = useState<any[]>([]);
  const [yearId, setYearId] = useState<string>('');
  const [q, setQ] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ code: string; name: string; groupName: string; isActive: boolean }>({
    code: '',
    name: '',
    groupName: 'UMUM',
    isActive: true,
  });

  async function loadYears() {
    try {
      const y = await api<any[]>('/academic-years');
      setYears(y || []);
      const active = y?.find((x: any) => x.isActive);
      if (active) {
        setYearId(String(active.id));
      } else if (y && y.length > 0) {
        setYearId(String(y[0].id));
      }
    } catch (e: any) {
      console.error('Gagal memuat tahun ajaran:', e);
    }
  }

  async function loadSubjects(selectedYearId?: string) {
    setLoading(true);
    try {
      const queryParam = selectedYearId && selectedYearId !== 'ALL' ? `?academicYearId=${selectedYearId}` : selectedYearId === 'ALL' ? '?academicYearId=ALL' : '';
      const data = await api<any[]>(`/subjects${queryParam}`);
      setRows(data || []);
    } catch (e: any) {
      setMsg(`Gagal memuat mata pelajaran: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadYears();
  }, []);

  useEffect(() => {
    if (yearId) {
      loadSubjects(yearId);
    } else {
      loadSubjects();
    }
  }, [yearId]);

  const activeYearObj = useMemo(() => {
    return years.find((y) => String(y.id) === String(yearId));
  }, [years, yearId]);

  const filtered = useMemo(() => {
    return rows
      .filter((r) => {
        const matchQ = `${r.code} ${r.name}`.toLowerCase().includes(q.toLowerCase());
        const matchGroup = groupFilter === 'ALL' || r.groupName === groupFilter;
        return matchQ && matchGroup;
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [rows, q, groupFilter]);

  // Statistik Ringkas untuk Tahun Terpilih
  const stats = useMemo(() => {
    const total = rows.length;
    const withScores = rows.filter((r) => r.avgScore !== null && r.avgScore !== undefined && r.scoreCount > 0);
    const totalScoresCount = rows.reduce((acc, r) => acc + (r.scoreCount || 0), 0);
    const overallAvg =
      withScores.length > 0
        ? withScores.reduce((acc, r) => acc + Number(r.avgScore || 0), 0) / withScores.length
        : 0;
    const totalClassLinked = rows.reduce((acc, r) => acc + (r.classCount || r._count?.classSubjects || 0), 0);

    return {
      total,
      withScoresCount: withScores.length,
      totalScoresCount,
      overallAvg: overallAvg.toFixed(2),
      totalClassLinked,
    };
  }, [rows]);

  function start(r?: any) {
    setEdit(r);
    setForm({
      code: r?.code ?? '',
      name: r?.name ?? '',
      groupName: r?.groupName ?? 'UMUM',
      isActive: r?.isActive ?? true,
    });
    setOpen(true);
  }

  async function save() {
    if (!form.code.trim()) {
      alert('Kode mata pelajaran wajib diisi');
      return;
    }
    if (!form.name.trim()) {
      alert('Nama mata pelajaran wajib diisi');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        groupName: form.groupName,
        isActive: form.isActive,
      };
      await api(edit ? `/subjects/${edit.id}` : '/subjects', {
        method: edit ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setOpen(false);
      setMsg(edit ? 'Mata pelajaran berhasil diperbarui.' : 'Mata pelajaran baru berhasil ditambahkan.');
      loadSubjects(yearId);
    } catch (e: any) {
      alert(`Gagal menyimpan: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function del(id: number, name: string) {
    if (!confirm(`Hapus mata pelajaran "${name}"?`)) return;
    try {
      await api(`/subjects/${id}`, { method: 'DELETE' });
      setMsg(`Mata pelajaran "${name}" berhasil dihapus / dinonaktifkan.`);
      loadSubjects(yearId);
    } catch (e: any) {
      alert(`Gagal menghapus: ${e.message}`);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mata Pelajaran"
        description="Pengelolaan katalog mata pelajaran, pemetaan kelas rombel, dan agregasi nilai rapor siswa."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {years.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">Tahun Pelajaran:</span>
                <select
                  value={yearId}
                  onChange={(e) => setYearId(e.target.value)}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="ALL">Semua Tahun (Global)</option>
                  {years.map((y) => (
                    <option key={y.id} value={String(y.id)}>
                      {y.name} {y.isActive ? '★ [SEDANG AKTIF]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Button onClick={() => start()}>+ Tambah Mapel</Button>
          </div>
        }
      />

      {msg && (
        <div className="flex items-center justify-between rounded-xl bg-blue-50 p-4 text-sm text-blue-800 border border-blue-200">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="font-bold text-blue-600 hover:text-blue-900">
            ✕
          </button>
        </div>
      )}

      {/* Metric Cards Banner */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Total Mata Pelajaran</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-black text-gray-900">{stats.total}</span>
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">Katalog</span>
          </div>
          <p className="mt-1 text-xs text-gray-500">Seluruh mapel aktif dalam sistem</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Mapel Berdata Nilai</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700">{stats.withScoresCount}</span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
              {stats.totalScoresCount} Entri
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {activeYearObj ? `Tahun ${activeYearObj.name}` : 'Semua Tahun'}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Rata-rata Nilai Rapor</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-black text-indigo-700">
              {Number(stats.overallAvg) > 0 ? stats.overallAvg : '-'}
            </span>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">Skala 0-100</span>
          </div>
          <p className="mt-1 text-xs text-gray-500">Agregat nilai rapor siswa</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Alokasi Kelas Rombel</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-black text-sky-700">{stats.totalClassLinked}</span>
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800">Tautan Kelas</span>
          </div>
          <p className="mt-1 text-xs text-gray-500">Relasi mapel ke rombel kelas</p>
        </div>
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <Input
              className="max-w-xs"
              placeholder="Cari mapel atau kode..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-gray-500">Kelompok:</span>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="ALL">Semua Kelompok</option>
                <option value="UMUM">UMUM</option>
                <option value="IPA">IPA</option>
                <option value="IPS">IPS</option>
                <option value="TEKNOLOGI">TEKNOLOGI</option>
                <option value="SENI">SENI</option>
                <option value="BAHASA">BAHASA</option>
                <option value="VOKASI">VOKASI</option>
              </select>
            </div>
          </div>
          <div className="text-xs text-gray-500">
            Menampilkan <span className="font-bold text-gray-800">{filtered.length}</span> mata pelajaran
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="w-12 text-center">No</th>
                <th className="w-24">Kode</th>
                <th>Mata Pelajaran</th>
                <th>Kelompok</th>
                <th className="text-center">
                  Rata-rata Nilai
                  <div className="text-[10px] font-normal text-gray-400">
                    {activeYearObj ? `(${activeYearObj.name})` : '(Semua Tahun)'}
                  </div>
                </th>
                <th className="text-center">Jml Nilai</th>
                <th className="text-center">Kelas Terkait</th>
                <th className="text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, i) => {
                const hasScore = r.avgScore !== null && r.avgScore !== undefined;
                const avgVal = Number(r.avgScore || 0);

                let scoreBadgeColor = 'bg-gray-100 text-gray-600';
                if (hasScore) {
                  if (avgVal >= 80) scoreBadgeColor = 'bg-emerald-100 text-emerald-800 font-bold';
                  else if (avgVal >= 70) scoreBadgeColor = 'bg-blue-100 text-blue-800 font-bold';
                  else scoreBadgeColor = 'bg-amber-100 text-amber-800 font-bold';
                }

                return (
                  <tr key={r.id}>
                    <td className="text-center text-gray-500">{i + 1}</td>
                    <td>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {r.code}
                      </span>
                    </td>
                    <td>
                      <div className="font-bold text-gray-900">{r.name}</div>
                      {!r.isActive && (
                        <span className="inline-block mt-0.5 text-[10px] text-rose-600 font-semibold uppercase">
                          (Nonaktif)
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="badge font-semibold">{r.groupName}</span>
                    </td>
                    <td className="text-center">
                      {hasScore ? (
                        <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs ${scoreBadgeColor}`}>
                          {avgVal.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400 italic">Belum ada nilai</span>
                      )}
                    </td>
                    <td className="text-center">
                      <span className="text-xs font-semibold text-gray-700">{r.scoreCount ?? 0}</span>
                    </td>
                    <td className="text-center">
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700">
                        {r.classCount ?? r._count?.classSubjects ?? 0}
                      </span>
                    </td>
                    <td className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Button variant="ghost" onClick={() => start(r)}>
                          Edit
                        </Button>
                        <Button variant="danger" onClick={() => del(r.id, r.name)}>
                          Hapus
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    {loading ? 'Memuat data mata pelajaran...' : 'Tidak ada data mata pelajaran yang cocok.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={open}
        title={edit ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Kode Mapel</Label>
            <Input
              placeholder="Contoh: BIO, MAT, FIS"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
            <p className="mt-1 text-[11px] text-gray-500">Kode unik singkatan mapel (huruf kapital).</p>
          </div>
          <div>
            <Label>Nama Mapel</Label>
            <Input
              placeholder="Contoh: Biologi"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <p className="mt-1 text-[11px] text-gray-500">Nama lengkap mata pelajaran.</p>
          </div>
          <div className="sm:col-span-2">
            <Label>Kelompok Peminatan / Bidang</Label>
            <Select
              value={form.groupName}
              onChange={(e) => setForm({ ...form, groupName: e.target.value })}
            >
              <option value="UMUM">UMUM (Wajib)</option>
              <option value="IPA">IPA (MIPA)</option>
              <option value="IPS">IPS (Sosial Humaniora)</option>
              <option value="TEKNOLOGI">TEKNOLOGI (Informatika / Rekayasa)</option>
              <option value="SENI">SENI & BUDAYA</option>
              <option value="BAHASA">BAHASA & SASTRA</option>
              <option value="VOKASI">VOKASI / TERAPAN</option>
            </Select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
