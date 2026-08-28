'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getUser, SessionUser } from '@/lib/api';
import { Card, PageHeader } from '@/components/ui';

interface DashboardData {
  academicYear?: { id: number; name: string; isActive: boolean };
  students?: number;
  classes?: number;
  subjects?: number;
  unplaced?: number;
  exams?: number;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    setUser(getUser());
    api<DashboardData>('/dashboard')
      .then((d) => setData(d))
      .catch((e) => console.error('Gagal memuat dashboard:', e))
      .finally(() => setLoading(false));
  }, []);

  const totalStudents = data?.students ?? 0;
  const unplacedStudents = data?.unplaced ?? 0;
  const placedStudents = Math.max(0, totalStudents - unplacedStudents);
  const placementRate = totalStudents > 0 ? Math.round((placedStudents / totalStudents) * 100) : 0;

  // Interactive Metric Cards linking to their respective pages
  const metricCards = [
    {
      title: 'Total Siswa',
      value: data?.students ?? 0,
      label: 'Siswa & Guru',
      description: 'Identitas, kelas asal & akun siswa',
      href: '/admin/students',
      icon: '👥',
      bgGradient: 'from-blue-500/10 to-indigo-500/10',
      accentColor: 'text-blue-700',
      badgeBg: 'bg-blue-100 text-blue-800',
    },
    {
      title: 'Rombel Kelas',
      value: data?.classes ?? 0,
      label: 'Kelas X & XI',
      description: 'Daftar kelas reguler & paket XI',
      href: '/admin/classes',
      icon: '🏫',
      bgGradient: 'from-sky-500/10 to-cyan-500/10',
      accentColor: 'text-sky-700',
      badgeBg: 'bg-sky-100 text-sky-800',
    },
    {
      title: 'Mata Pelajaran',
      value: data?.subjects ?? 0,
      label: 'Struktur Mapel',
      description: 'Mapel umum, peminatan & seleksi',
      href: '/admin/subjects',
      icon: '📚',
      bgGradient: 'from-violet-500/10 to-purple-500/10',
      accentColor: 'text-violet-700',
      badgeBg: 'bg-violet-100 text-violet-800',
    },
    {
      title: 'Belum Ditempatkan',
      value: data?.unplaced ?? 0,
      label: 'Placement XI',
      description: 'Siswa butuh penempatan paket',
      href: '/admin/placement',
      icon: '🎯',
      bgGradient: 'from-amber-500/10 to-orange-500/10',
      accentColor: 'text-amber-700',
      badgeBg: 'bg-amber-100 text-amber-800',
    },
    {
      title: 'Nilai & Pilihan',
      value: totalStudents > 0 ? `${totalStudents} Data` : '0',
      label: 'Nilai Akademik',
      description: 'Rapor S1–2, TKA & Pilihan 1-3',
      href: '/admin/scores',
      icon: '📊',
      bgGradient: 'from-emerald-500/10 to-teal-500/10',
      accentColor: 'text-emerald-700',
      badgeBg: 'bg-emerald-100 text-emerald-800',
    },
  ];

  // Quick Action / Step Pipeline Cards
  const workflowSteps = [
    {
      step: '1',
      title: 'Siswa & Guru',
      subtitle: 'Impor & kelola data siswa, NIS, dan kelas asal',
      href: '/admin/students',
      tag: 'Data Utama',
      icon: '👤',
    },
    {
      step: '2',
      title: 'Nilai Akademik',
      subtitle: 'Input rapor S1-S2, TKA, dan rekapitulasi pilihan',
      href: '/admin/scores',
      tag: 'Kriteria Seleksi',
      icon: '📝',
    },
    {
      step: '3',
      title: 'Paket Kelas XI',
      subtitle: 'Konfigurasi paket peminatan, kuota, & mapel prasyarat',
      href: '/admin/packages',
      tag: 'Konfigurasi Rombel',
      icon: '📦',
    },
    {
      step: '4',
      title: 'Seleksi & Ranking',
      subtitle: 'Simulasi bobot, passing grade, & ranking eligible',
      href: '/admin/selection',
      tag: 'Algoritma Scoring',
      icon: '🏆',
    },
    {
      step: '5',
      title: 'Placement & Plotting',
      subtitle: 'Penempatan otomatis, pemindahan siswa, & finalisasi',
      href: '/admin/placement',
      tag: 'Hasil Akhir',
      icon: '✅',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard EduPath XI"
        description={`Tahun Ajaran Aktif: ${data?.academicYear?.name ?? 'Memuat...'}. Klik pada salah satu kartu statistik atau langkah alur kerja di bawah untuk langsung menuju ke menu yang dipilih.`}
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {data?.academicYear?.name ? `Tahun Aktif: ${data.academicYear.name}` : 'Aktif'}
            </span>
            {user?.role === 'SUPER_ADMIN' && (
              <Link
                href="/admin/settings"
                className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 hover:bg-gray-50 transition shadow-2xs"
              >
                ⚙️ Kebijakan & Sistem
              </Link>
            )}
          </div>
        }
      />

      {/* INTERACTIVE METRIC CARDS */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-gray-800 tracking-wide uppercase">
            Ringkasan Statistik Sistem
          </h2>
          <span className="text-xs text-gray-500">Pilih kartu untuk membuka menu</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {metricCards.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="group block focus:outline-hidden"
              title={`Klik untuk membuka menu ${c.label}`}
            >
              <Card className="h-full border-2 border-transparent transition-all duration-200 hover:border-[#2457d6] hover:shadow-lg hover:-translate-y-1 bg-white relative overflow-hidden flex flex-col justify-between">
                <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-br ${c.bgGradient} rounded-bl-full pointer-events-none transition-transform group-hover:scale-110`} />
                
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-2xl">{c.icon}</span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${c.badgeBg}`}>
                      {c.label}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className={`text-3xl font-black ${c.accentColor}`}>
                      {loading ? (
                        <span className="inline-block h-8 w-16 bg-gray-200 animate-pulse rounded-md"></span>
                      ) : (
                        c.value
                      )}
                    </div>
                    <div className="text-xs font-bold text-gray-900 mt-1">{c.title}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5 line-clamp-1">{c.description}</div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-[#2457d6] group-hover:text-blue-700">
                  <span>Buka Menu</span>
                  <span className="transform transition-transform group-hover:translate-x-1">→</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* PLACEMENT READINESS & PROGRESS BANNER */}
      <Card className="bg-gradient-to-r from-[#10285f] to-[#1c4096] text-white p-6 relative overflow-hidden">
        <div className="relative z-10 grid gap-6 md:grid-cols-3 items-center">
          <div className="md:col-span-2 space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-xs px-3 py-1 text-xs font-semibold text-blue-200">
              <span>🎯 Status Penempatan Siswa Kelas XI</span>
            </div>
            <h3 className="text-xl font-black text-white tracking-tight">
              {placementRate}% Siswa Telah Ditempatkan ke Rombel XI
            </h3>
            <p className="text-xs text-blue-100 max-w-xl leading-relaxed">
              Sebanyak <b>{placedStudents}</b> dari <b>{totalStudents}</b> siswa telah dialokasikan ke kelas paket peminatan. 
              {unplacedStudents > 0
                ? ` Masih ada ${unplacedStudents} siswa yang belum mendapatkan kelas atau butuh review manual.`
                : ' Seluruh siswa telah berhasil mendapatkan kelas XI.'}
            </p>

            <div className="pt-2">
              <div className="w-full bg-white/20 rounded-full h-3 overflow-hidden backdrop-blur-xs">
                <div
                  className="bg-emerald-400 h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${placementRate}%` }}
                ></div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col justify-center items-stretch">
            <Link
              href="/admin/placement"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-[#10285f] shadow-md hover:bg-blue-50 transition active:scale-95 text-center"
            >
              <span>Kelola Plotting & Placement</span>
              <span>→</span>
            </Link>
            <Link
              href="/admin/selection"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition active:scale-95 text-center"
            >
              <span>Jalankan Simulasi Seleksi</span>
            </Link>
          </div>
        </div>
      </Card>

      {/* PIPELINE & WORKFLOW QUICK ACCESS */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-gray-800 tracking-wide uppercase">
              Alur Kerja Penjurusan EduPath XI
            </h2>
            <p className="text-xs text-gray-500">
              Akses cepat setiap tahapan proses peminatan dari persiapan data hingga finalisasi penempatan.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {workflowSteps.map((s) => (
            <Link
              key={s.step}
              href={s.href}
              className="group block focus:outline-hidden"
            >
              <Card className="h-full border border-gray-200 transition duration-200 hover:border-[#2457d6] hover:shadow-md bg-white p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#10285f] text-white text-xs font-black">
                      {s.step}
                    </span>
                    <span className="text-lg">{s.icon}</span>
                  </div>

                  <div className="mt-3">
                    <h4 className="font-black text-sm text-gray-900 group-hover:text-[#2457d6] transition">
                      {s.title}
                    </h4>
                    <span className="inline-block mt-0.5 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
                      {s.tag}
                    </span>
                    <p className="mt-2 text-[11px] text-gray-500 leading-normal">
                      {s.subtitle}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] font-bold text-gray-600 group-hover:text-[#2457d6]">
                  <span>Masuk Menu</span>
                  <span className="transform transition-transform group-hover:translate-x-1">→</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

