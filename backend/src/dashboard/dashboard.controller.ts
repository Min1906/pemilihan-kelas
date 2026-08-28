import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
@Controller('dashboard')
export class DashboardController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async get() {
    let y = await this.prisma.academicYear.findFirst({ where: { isActive: true } });
    if (!y) {
      y = await this.prisma.academicYear.findFirst({ orderBy: { id: 'desc' } });
    }
    if (!y) {
      return { academicYear: null, students: 0, classes: 0, subjects: 0, unplaced: 0, exams: 0 };
    }
    const [students, classes, subjects, unplaced, exams] = await Promise.all([
      this.prisma.student.count({ where: { academicYearId: y.id } }),
      this.prisma.schoolClass.count({ where: { academicYearId: y.id } }),
      this.prisma.subject.count({ where: { isActive: true } }),
      this.prisma.student.count({ where: { academicYearId: y.id, placedClassId: null } }),
      this.prisma.exam.count({ where: { academicYearId: y.id } }),
    ]);
    return { academicYear: y, students, classes, subjects, unplaced, exams };
  }
}
