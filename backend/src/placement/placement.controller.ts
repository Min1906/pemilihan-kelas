import { BadRequestException, Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { PlacementStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
@Controller('placement')
export class PlacementController {
  constructor(private prisma: PrismaService) {}

  private async activeYear() {
    const active = await this.prisma.academicYear.findFirst({ where: { isActive: true } });
    if (active) return active;
    const latest = await this.prisma.academicYear.findFirst({ orderBy: { id: 'desc' } });
    if (latest) return latest;
    throw new BadRequestException('Belum ada data tahun ajaran aktif di database.');
  }

  @Post('simulate')
  async simulate() {
    const year = await this.activeYear();
    const policy = (year.policy as any) ?? {};
    const maxChoices = Number(policy.maxChoices ?? 3);
    const academicYearId = year.id;

    // 1. Dapatkan config scoring aktif / terbaru / buat default jika belum ada
    let config = await this.prisma.scoringConfig.findFirst({
      where: { academicYearId, isActive: true },
    });
    if (!config) {
      config = await this.prisma.scoringConfig.findFirst({
        where: { academicYearId },
        orderBy: { createdAt: 'desc' },
      });
    }
    if (!config) {
      config = await this.prisma.scoringConfig.create({
        data: {
          academicYearId,
          name: 'Default 60-30-10',
          academicWeight: 60,
          tkaWeight: 30,
          preferenceWeight: 10,
          passingGrade: 70,
          isActive: true,
        },
      });
    }

    // 2. Dapatkan seluruh paket kelas XI aktif
    const packages = await this.prisma.classPackage.findMany({
      where: {
        academicYearId,
        status: { not: 'ARCHIVED' },
      },
      include: {
        class: true,
        subjects: true,
      },
    });

    if (!packages.length) {
      throw new BadRequestException('Belum ada paket kelas XI pada tahun ajaran ini. Silakan buat paket kelas di menu Paket Kelas XI terlebih dahulu.');
    }

    // 3. Dapatkan seluruh siswa pada tahun ajaran aktif
    const students = await this.prisma.student.findMany({
      where: { academicYearId },
      include: {
        reportScores: true,
        tkaScore: true,
        preference: { include: { choices: { orderBy: { priority: 'asc' } } } },
        packageScores: { where: { configId: config.id } },
      },
    });

    if (!students.length) {
      throw new BadRequestException('Belum ada data siswa pada tahun ajaran ini untuk disimulasikan.');
    }

    // 4. Pastikan nilai seleksi studentPackageScores terhitung
    const usePassingGrade = policy.usePassingGrade !== false;
    const requireComplete = policy.requireCompleteSelectionSubjects !== false;
    const minAcademicFit = Number(policy.minAcademicFit ?? 0);
    const minTka = Number(policy.minTka ?? 0);
    const minFinalScore = Number(policy.minFinalScore ?? config.passingGrade);

    for (const pkg of packages) {
      const selectionSubjects = pkg.subjects.filter((item) => item.isSelection);
      for (const student of students) {
        const existingScore = student.packageScores.find((ps) => ps.packageId === pkg.id);
        if (!existingScore) {
          let academicFit = 0;
          let complete = selectionSubjects.length > 0;
          for (const relation of selectionSubjects) {
            const scores = student.reportScores.filter((row) => row.subjectId === relation.subjectId);
            if (!scores.length) {
              complete = false;
              continue;
            }
            const average = scores.reduce((sum, row) => sum + Number(row.score), 0) / scores.length;
            academicFit += average * (Number(relation.selectionWeight) / 100);
          }
          const choice = student.preference?.choices.find((item) => item.packageId === pkg.id);
          const preferenceScore = choice?.priority === 1 ? 100 : choice?.priority === 2 ? 80 : choice?.priority === 3 ? 60 : 0;
          const tka = student.tkaScore ? Number(student.tkaScore.score) : 0;
          const finalScore = academicFit * (Number(config.academicWeight) / 100)
            + tka * (Number(config.tkaWeight) / 100)
            + preferenceScore * (Number(config.preferenceWeight) / 100);
          const completeEligible = requireComplete ? complete : true;
          const gradeEligible = usePassingGrade
            ? academicFit >= minAcademicFit && tka >= minTka && finalScore >= minFinalScore
            : true;
          const eligible = completeEligible && gradeEligible;

          const savedScore = await this.prisma.studentPackageScore.upsert({
            where: { studentId_packageId_configId: { studentId: student.id, packageId: pkg.id, configId: config.id } },
            update: { academicFit, tkaScore: tka, preferenceScore, finalScore, eligible },
            create: { studentId: student.id, packageId: pkg.id, configId: config.id, academicFit, tkaScore: tka, preferenceScore, finalScore, eligible },
          });
          student.packageScores.push(savedScore);
        }
      }
    }

    // 5. Algoritma Penempatan Siswa Berdasarkan Pilihan & Skor Tertinggi
    const assigned = new Map<number, number>(); // studentId -> packageId
    for (let priority = 1; priority <= maxChoices; priority++) {
      for (const pkg of packages) {
        const slots = pkg.capacity - [...assigned.values()].filter((x) => x === pkg.id).length;
        if (slots <= 0) continue;
        const candidates = students
          .filter(
            (s) =>
              !assigned.has(s.id) &&
              s.preference?.choices.some((c) => c.priority === priority && c.packageId === pkg.id),
          )
          .map((s) => ({ s, score: s.packageScores.find((x) => x.packageId === pkg.id) }))
          .filter((x) => x.score?.eligible)
          .sort((a, b) => Number(b.score!.finalScore) - Number(a.score!.finalScore))
          .slice(0, slots);
        for (const c of candidates) assigned.set(c.s.id, pkg.id);
      }
    }

    // 6. Simpan Hasil Penempatan ke Database
    await this.prisma.$transaction(async (tx: any) => {
      for (const s of students) {
        const pkgId = assigned.get(s.id);
        const cls = pkgId ? packages.find((p) => p.id === pkgId)?.class : null;
        await tx.student.update({
          where: { id: s.id },
          data: { placedClassId: cls?.id ?? null },
        });
        await tx.placement.upsert({
          where: { studentId: s.id },
          update: {
            classId: cls?.id ?? null,
            status: pkgId ? PlacementStatus.TEMPORARY : PlacementStatus.UNPLACED,
            reason: pkgId ? 'Sesuai prioritas pilihan dan ranking' : 'Tidak memperoleh semua pilihan paket',
          },
          create: {
            studentId: s.id,
            classId: cls?.id ?? null,
            status: pkgId ? PlacementStatus.TEMPORARY : PlacementStatus.UNPLACED,
            reason: pkgId ? 'Sesuai prioritas pilihan dan ranking' : 'Tidak memperoleh semua pilihan paket',
          },
        });
      }
    });

    return { assigned: assigned.size, unplaced: students.length - assigned.size };
  }

  @Get('occupancy')
  async occupancy() {
    const year = await this.activeYear();
    const classes = await this.prisma.schoolClass.findMany({
      where: {
        academicYearId: year.id,
        OR: [{ gradeLevel: 'XI' }, { isPackageClass: true }],
      },
      include: {
        placedStudents: {
          select: {
            id: true,
            nis: true,
            name: true,
            gender: true,
            originClass: { select: { name: true } },
            placement: true,
            preference: {
              include: {
                choices: {
                  include: { package: { include: { class: true } } },
                  orderBy: { priority: 'asc' },
                },
              },
            },
          },
        },
        package: true,
      },
    });

    return classes.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
    );
  }

  @Get('recap')
  async recap() {
    const year = await this.activeYear();
    const academicYearId = year.id;

    const [classes, students] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: {
          academicYearId,
          OR: [{ gradeLevel: 'XI' }, { isPackageClass: true }],
        },
        include: {
          package: true,
          placedStudents: {
            select: {
              id: true,
              nis: true,
              name: true,
              gender: true,
              originClass: { select: { name: true } },
              placement: true,
              preference: {
                include: {
                  choices: {
                    include: { package: { include: { class: true } } },
                    orderBy: { priority: 'asc' },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.student.findMany({
        where: { academicYearId },
        include: {
          originClass: true,
          placedClass: true,
          placement: true,
          preference: {
            include: {
              choices: {
                include: { package: { include: { class: true } } },
                orderBy: { priority: 'asc' },
              },
            },
          },
        },
      }),
    ]);

    const sortedClasses = classes.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
    );

    const totalStudents = students.length;
    const placedStudents = students.filter((s) => s.placedClassId != null);
    const unplacedStudents = students.filter((s) => s.placedClassId == null);

    let countP1 = 0;
    let countP2 = 0;
    let countP3 = 0;
    let countAdjustment = 0;
    let countNoPreference = 0;

    placedStudents.forEach((s) => {
      const choices = s.preference?.choices ?? [];
      if (!choices.length) {
        countNoPreference++;
      } else {
        const match = choices.find((c) => c.package.classId === s.placedClassId);
        if (match?.priority === 1) countP1++;
        else if (match?.priority === 2) countP2++;
        else if (match?.priority === 3) countP3++;
        else countAdjustment++;
      }
    });

    const classSummaries = sortedClasses.map((cls) => {
      const placed = cls.placedStudents;
      const countL = placed.filter((s) => s.gender === 'L').length;
      const countP = placed.filter((s) => s.gender === 'P').length;
      const countOther = placed.length - countL - countP;
      const available = Math.max(0, cls.capacity - placed.length);
      const isFull = placed.length >= cls.capacity;

      const studentList = placed.map((s) => {
        const choices = s.preference?.choices ?? [];
        let choiceLabel = 'Penyesuaian';
        if (!choices.length) {
          choiceLabel = 'Tanpa Pilihan';
        } else {
          const match = choices.find((c) => c.package?.classId === cls.id);
          if (match?.priority === 1) choiceLabel = 'Pilihan 1';
          else if (match?.priority === 2) choiceLabel = 'Pilihan 2';
          else if (match?.priority === 3) choiceLabel = 'Pilihan 3';
        }

        return {
          id: s.id,
          nis: s.nis,
          name: s.name,
          gender: s.gender,
          originClass: s.originClass?.name ?? '-',
          status: s.placement?.status ?? 'TEMPORARY',
          choiceLabel,
        };
      });

      return {
        id: cls.id,
        name: cls.name,
        packageTitle: cls.package?.title ?? 'Paket Kelas',
        capacity: cls.capacity,
        totalPlaced: placed.length,
        available,
        isFull,
        countL,
        countP,
        countOther,
        occupancyPercent: cls.capacity > 0 ? Number(((placed.length / cls.capacity) * 100).toFixed(1)) : 0,
        students: studentList,
      };
    });

    const totalCapacity = sortedClasses.reduce((sum, c) => sum + c.capacity, 0);

    return {
      academicYearName: year.name,
      finalizedAt: new Date(),
      totals: {
        totalStudents,
        totalPlaced: placedStudents.length,
        totalUnplaced: unplacedStudents.length,
        totalCapacity,
        totalAvailable: Math.max(0, totalCapacity - placedStudents.length),
      },
      choiceDistribution: {
        p1: countP1,
        p2: countP2,
        p3: countP3,
        adjustment: countAdjustment,
        noPreference: countNoPreference,
        percentP1: placedStudents.length ? Number(((countP1 / placedStudents.length) * 100).toFixed(1)) : 0,
        percentP2: placedStudents.length ? Number(((countP2 / placedStudents.length) * 100).toFixed(1)) : 0,
        percentP3: placedStudents.length ? Number(((countP3 / placedStudents.length) * 100).toFixed(1)) : 0,
        percentAdjustment: placedStudents.length ? Number(((countAdjustment / placedStudents.length) * 100).toFixed(1)) : 0,
      },
      classes: classSummaries,
    };
  }

  @Get('unplaced')
  async unplaced() {
    const year = await this.activeYear();
    const academicYearId = year.id;
    let config = await this.prisma.scoringConfig.findFirst({ where: { academicYearId, isActive: true } });
    if (!config) {
      config = await this.prisma.scoringConfig.findFirst({ where: { academicYearId }, orderBy: { createdAt: 'desc' } });
    }
    const packages = await this.prisma.classPackage.findMany({
      where: { academicYearId, status: { not: 'ARCHIVED' } },
      include: { class: { include: { _count: { select: { placedStudents: true } } } } },
    });
    const students = await this.prisma.student.findMany({
      where: { academicYearId, placedClassId: null },
      include: {
        packageScores: { where: config ? { configId: config.id } : undefined, orderBy: { finalScore: 'desc' } },
        preference: {
          include: {
            choices: {
              include: { package: { include: { class: true } } },
              orderBy: { priority: 'asc' },
            },
          },
        },
      },
    });

    return students.map((student) => ({
      student,
      recommendations: student.packageScores
        .filter((s) => s.eligible)
        .map((s) => {
          const p = packages.find((x) => x.id === s.packageId);
          return p
            ? {
                packageId: p.id,
                classId: p.classId,
                className: p.class.name,
                score: Number(s.finalScore),
                available: p.capacity - p.class._count.placedStudents,
              }
            : null;
        })
        .filter((x: any) => x && x.available > 0)
        .slice(0, 3),
    }));
  }

  @Post('move')
  async move(@Body() b: { studentId: number; classId: number; reason: string }) {
    if (!b.reason?.trim()) throw new BadRequestException('Alasan pemindahan wajib diisi');
    return this.prisma.$transaction(async (tx: any) => {
      const cls = await tx.schoolClass.findUniqueOrThrow({
        where: { id: b.classId },
        include: { _count: { select: { placedStudents: true } } },
      });
      const old = await tx.placement.findUnique({ where: { studentId: b.studentId } });
      if (old?.classId !== b.classId && cls._count.placedStudents >= cls.capacity) {
        throw new BadRequestException('Kelas tujuan sudah penuh');
      }
      await tx.student.update({ where: { id: b.studentId }, data: { placedClassId: b.classId } });
      const p = await tx.placement.upsert({
        where: { studentId: b.studentId },
        update: {
          classId: b.classId,
          reason: b.reason,
          status: old?.status === PlacementStatus.FINAL ? PlacementStatus.FINAL : PlacementStatus.TEMPORARY,
        },
        create: {
          studentId: b.studentId,
          classId: b.classId,
          reason: b.reason,
          status: PlacementStatus.TEMPORARY,
        },
      });
      await tx.auditLog.create({
        data: { action: 'PLACEMENT_MOVE', entity: 'Placement', entityId: String(p.id), detail: b },
      });
      return p;
    });
  }

  @Post('finalize')
  async finalize() {
    const year = await this.activeYear();
    await this.prisma.placement.updateMany({
      where: { student: { academicYearId: year.id }, classId: { not: null } },
      data: { status: PlacementStatus.FINAL },
    });
    return { message: 'Placement berhasil difinalisasi menjadi hasil resmi. Penyesuaian pemindahan tetap dapat dilakukan dengan catatan alasan dan audit.' };
  }

  @Get('fairness-info')
  fairness() {
    return {
      title: 'Fairness Audit',
      description: 'Pemeriksaan anomali agar keputusan penempatan dapat dijelaskan secara transparan.',
    };
  }
}

