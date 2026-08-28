import { Controller, Get, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import { parseWorkbook, workbookBuffer } from '../common/excel';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
@Controller('scores')
export class ScoresController {
  constructor(private prisma: PrismaService) {}

  private async year() {
    const active = await this.prisma.academicYear.findFirst({ where: { isActive: true } });
    if (active) return active;
    const latest = await this.prisma.academicYear.findFirst({ orderBy: { id: 'desc' } });
    if (latest) return latest;
    throw new Error('Belum ada data tahun ajaran aktif di database.');
  }

  private async state() {
    const y = await this.year();
    return { year: y, frozen: Boolean((y.policy as any)?.scoresFrozen) };
  }

  @Get('summary')
  async summary(@Query('search') search = '') {
    const y = await this.year();
    const students = await this.prisma.student.findMany({
      where: {
        academicYearId: y.id,
        ...(search ? { OR: [{ name: { contains: search } }, { nis: { contains: search } }] } : {}),
      },
      include: {
        reportScores: { include: { subject: true } },
        tkaScore: true,
        preference: {
          include: {
            choices: {
              include: { package: { include: { class: true } } },
              orderBy: { priority: 'asc' },
            },
          },
        },
        originClass: true,
      },
      orderBy: { name: 'asc' },
    });

    return students.map((s) => {
      const semesters = [1, 2].map((sem) => {
        const rows = s.reportScores.filter((r) => r.semester === sem);
        return rows.length ? rows.reduce((a, b) => a + Number(b.score), 0) / rows.length : null;
      });
      return {
        id: s.id,
        nis: s.nis,
        name: s.name,
        originClass: s.originClass?.name ?? '-',
        semester1: semesters[0],
        semester2: semesters[1],
        reportAverage: s.reportScores.length
          ? s.reportScores.reduce((a, b) => a + Number(b.score), 0) / s.reportScores.length
          : null,
        tka: s.tkaScore ? Number(s.tkaScore.score) : null,
        choices:
          s.preference?.choices.map((c) => ({
            priority: c.priority,
            packageId: c.packageId,
            className: c.package.class.name,
          })) ?? [],
      };
    });
  }

  @Get('status')
  async status() {
    const s = await this.state();
    return { frozen: s.frozen, academicYearId: s.year.id };
  }

  @Post('freeze')
  async freeze() {
    const y = await this.year();
    await this.prisma.academicYear.update({
      where: { id: y.id },
      data: {
        policy: {
          ...((y.policy as any) ?? {}),
          scoresFrozen: true,
          scoresFrozenAt: new Date().toISOString(),
        },
      },
    });
    return { frozen: true };
  }

  @Post('unfreeze')
  async unfreeze() {
    const y = await this.year();
    await this.prisma.academicYear.update({
      where: { id: y.id },
      data: {
        policy: {
          ...((y.policy as any) ?? {}),
          scoresFrozen: false,
        },
      },
    });
    return { frozen: false };
  }

  @Get('report-template')
  async reportTemplate(@Res() res: Response) {
    const subjects = await this.prisma.subject.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    const row: any = { NIS: '10001', Semester: 1 };
    for (const s of subjects) row[s.name] = 80;
    const b = workbookBuffer('Nilai Rapor', [row]);
    res.setHeader('Content-Disposition', 'attachment; filename="template-import-rapor.xlsx"');
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(b);
  }

  @Get('tka-template')
  tkaTemplate(@Res() res: Response) {
    const b = workbookBuffer('Nilai TKA', [{ NIS: '10001', 'Nilai TKA': 85 }]);
    res.setHeader('Content-Disposition', 'attachment; filename="template-import-tka.xlsx"');
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(b);
  }

  @Post('import-report')
  @UseInterceptors(FileInterceptor('file'))
  async importReport(@UploadedFile() file: Express.Multer.File) {
    const st = await this.state();
    if (st.frozen) throw new Error('Data sedang di-freeze');
    const rows = parseWorkbook(file);
    const subjects = await this.prisma.subject.findMany();
    const byName = new Map(subjects.map((s) => [s.name.toLowerCase(), s]));
    let success = 0;
    const errors: any[] = [];

    for (let i = 0; i < rows.length; i++)
      try {
        const row = rows[i];
        const nis = String(row.NIS ?? '').trim();
        const semester = Number(row.Semester);
        const student = await this.prisma.student.findUniqueOrThrow({
          where: { academicYearId_nis: { academicYearId: st.year.id, nis } },
        });
        if (![1, 2].includes(semester)) throw new Error('Semester harus 1 atau 2');
        for (const [key, value] of Object.entries(row)) {
          if (['NIS', 'Semester'].includes(key) || value === '') continue;
          let subject = byName.get(key.toLowerCase());
          if (!subject) {
            subject = await this.prisma.subject.create({
              data: {
                code: key.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30),
                name: key,
                groupName: 'IMPORT',
              },
            });
            byName.set(key.toLowerCase(), subject);
          }
          const score = Number(value);
          if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error(`${key} harus 0-100`);
          await this.prisma.reportScore.upsert({
            where: {
              studentId_subjectId_semester: {
                studentId: student.id,
                subjectId: subject.id,
                semester,
              },
            },
            update: { score },
            create: {
              studentId: student.id,
              subjectId: subject.id,
              semester,
              score,
            },
          });
        }
        success++;
      } catch (error) {
        errors.push({ row: i + 2, message: error instanceof Error ? error.message : 'Gagal' });
      }
    await this.prisma.importBatch.create({
      data: {
        kind: 'REPORT_SCORE',
        fileName: file.originalname,
        totalRows: rows.length,
        successRows: success,
        failedRows: errors.length,
        errors,
      },
    });
    return { success, failed: errors.length, errors };
  }

  @Post('import-tka')
  @UseInterceptors(FileInterceptor('file'))
  async importTka(@UploadedFile() file: Express.Multer.File) {
    const st = await this.state();
    if (st.frozen) throw new Error('Data sedang di-freeze');
    const rows = parseWorkbook(file);
    let success = 0;
    const errors: any[] = [];

    for (let i = 0; i < rows.length; i++)
      try {
        const row = rows[i];
        const nis = String(row.NIS ?? '').trim();
        const score = Number(row['Nilai TKA']);
        if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error('Nilai TKA harus 0-100');
        const s = await this.prisma.student.findUniqueOrThrow({
          where: { academicYearId_nis: { academicYearId: st.year.id, nis } },
        });
        await this.prisma.tkaScore.upsert({
          where: { studentId: s.id },
          update: { score, source: 'IMPORT' },
          create: { studentId: s.id, score, source: 'IMPORT' },
        });
        success++;
      } catch (error) {
        errors.push({ row: i + 2, message: error instanceof Error ? error.message : 'Gagal' });
      }
    return { success, failed: errors.length, errors };
  }
}
