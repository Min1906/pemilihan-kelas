import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('subjects')
export class SubjectsController {
  constructor(private prisma: PrismaService) {}

  private async yearId(input?: string | number) {
    if (input && input !== 'undefined' && !isNaN(Number(input))) return Number(input);
    const active = await this.prisma.academicYear.findFirst({ where: { isActive: true } });
    if (active) return active.id;
    const latest = await this.prisma.academicYear.findFirst({ orderBy: { id: 'desc' } });
    if (latest) return latest.id;
    return undefined;
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.STUDENT)
  @Get()
  async list(
    @Query('search') search = '',
    @Query('academicYearId') year?: string,
  ) {
    let targetYearId: number | undefined;
    if (year && year !== 'ALL' && year !== 'undefined' && !isNaN(Number(year))) {
      targetYearId = Number(year);
    } else if (year !== 'ALL') {
      targetYearId = await this.yearId();
    }

    const subjects = await this.prisma.subject.findMany({
      where: search ? { OR: [{ code: { contains: search } }, { name: { contains: search } }] } : undefined,
      include: {
        _count: {
          select: {
            questions: true,
            classSubjects: targetYearId ? { where: { class: { academicYearId: targetYearId } } } : true,
            reportScores: targetYearId ? { where: { student: { academicYearId: targetYearId } } } : true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const avgs = await this.prisma.reportScore.groupBy({
      by: ['subjectId'],
      where: targetYearId ? { student: { academicYearId: targetYearId } } : undefined,
      _avg: { score: true },
      _count: { score: true },
    });

    const avgMap = new Map(
      avgs.map((item) => [
        item.subjectId,
        {
          avgScore: item._avg.score !== null ? Number(item._avg.score) : null,
          count: item._count.score,
        },
      ]),
    );

    return subjects.map((sub) => {
      const stats = avgMap.get(sub.id);
      return {
        ...sub,
        avgScore: stats?.avgScore ?? null,
        scoreCount: stats?.count ?? 0,
        classCount: sub._count?.classSubjects ?? 0,
        academicYearId: targetYearId,
      };
    });
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @Post()
  create(@Body() body: { code: string; name: string; groupName?: string }) {
    return this.prisma.subject.create({
      data: {
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        groupName: body.groupName ?? 'UMUM',
      },
    });
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @Patch(':id')
  update(@Param('id') id: string, @Body() body: any) {
    const data: any = {};
    if (body.code !== undefined && body.code !== null) {
      data.code = String(body.code).trim().toUpperCase();
    }
    if (body.name !== undefined && body.name !== null) {
      data.name = String(body.name).trim();
    }
    if (body.groupName !== undefined && body.groupName !== null) {
      data.groupName = String(body.groupName).trim();
    }
    if (body.isActive !== undefined) {
      data.isActive = Boolean(body.isActive);
    }
    return this.prisma.subject.update({
      where: { id: Number(id) },
      data,
    });
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    const row = await this.prisma.subject.findUnique({
      where: { id: Number(id) },
      include: {
        _count: {
          select: { reportScores: true, questions: true, classSubjects: true },
        },
      },
    });
    if (!row) return { deleted: false };
    if (row._count.reportScores + row._count.questions + row._count.classSubjects > 0) {
      return this.prisma.subject.update({
        where: { id: row.id },
        data: { isActive: false },
      });
    }
    await this.prisma.subject.delete({ where: { id: row.id } });
    return { deleted: true };
  }
}
