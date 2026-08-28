import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { hash } from 'bcryptjs';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import { parseWorkbook, workbookBuffer } from '../common/excel';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@Controller()
export class UsersController {
  constructor(private prisma: PrismaService) {}

  @Get('users')
  async list(
    @Query('search') search = '',
    @Query('sortBy') sortBy = 'name',
    @Query('sortOrder') sortOrder: 'asc' | 'desc' = 'asc',
    @Query('academicYearId') academicYearId?: string,
  ) {
    let orderBy: any = { name: sortOrder };
    if (sortBy === 'originClass') {
      orderBy = { student: { originClass: { name: sortOrder } } };
    } else if (['name', 'username', 'role', 'isActive', 'createdAt'].includes(sortBy)) {
      orderBy = { [sortBy]: sortOrder };
    }

    const whereConditions: any[] = [];

    if (search) {
      whereConditions.push({
        OR: [
          { name: { contains: search } },
          { username: { contains: search } },
          { student: { originClass: { name: { contains: search } } } },
        ],
      });
    }

    let targetYearId: number | undefined;
    if (academicYearId && academicYearId !== 'undefined' && !isNaN(Number(academicYearId))) {
      targetYearId = Number(academicYearId);
    } else if (academicYearId !== 'ALL') {
      const activeYear = await this.prisma.academicYear.findFirst({ where: { isActive: true } });
      if (activeYear) targetYearId = activeYear.id;
    }

    if (targetYearId) {
      whereConditions.push({
        OR: [
          { student: { academicYearId: targetYearId } },
          { role: { not: UserRole.STUDENT } },
        ],
      });
    }

    const where = whereConditions.length > 0 ? { AND: whereConditions } : undefined;

    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        teacherId: true,
        studentId: true,
        createdAt: true,
        student: {
          select: {
            id: true,
            academicYearId: true,
            originClass: { select: { id: true, name: true } },
            placedClass: { select: { id: true, name: true } },
            preference: {
              select: {
                id: true,
                isLocked: true,
                confirmedAt: true,
                choices: { select: { id: true, priority: true } },
              },
            },
          },
        },
      },
      orderBy,
    });
  }

  @Post('users/admin')
  async createAdmin(
    @Body()
    body: {
      username: string;
      name: string;
      password: string;
      teacherId?: number;
    },
  ) {
    return this.prisma.user.create({
      data: {
        username: body.username,
        name: body.name,
        passwordHash: await hash(body.password, 12),
        role: UserRole.ADMIN,
        teacherId: body.teacherId,
        mustChangePassword: true,
      },
      select: { id: true, username: true, name: true, role: true },
    });
  }

  @Patch('users/:id/password')
  async reset(
    @Param('id') id: string,
    @Body() body: { password: string; mustChangePassword?: boolean },
  ) {
    return this.prisma.user.update({
      where: { id: Number(id) },
      data: {
        passwordHash: await hash(body.password, 12),
        mustChangePassword: body.mustChangePassword ?? true,
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        mustChangePassword: true,
      },
    });
  }

  @Patch('users/:id/status')
  status(@Param('id') id: string, @Body() body: { isActive: boolean }) {
    return this.prisma.user.update({
      where: { id: Number(id) },
      data: { isActive: body.isActive },
      select: { id: true, username: true, name: true, isActive: true },
    });
  }

  @Get('teachers')
  teachers(@Query('search') search = '') {
    return this.prisma.teacher.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search } },
              { employeeNo: { contains: search } },
            ],
          }
        : undefined,
      include: {
        user: { select: { id: true, username: true, role: true, isActive: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  @Get('teachers/template')
  template(@Res() res: Response) {
    const b = workbookBuffer('Guru', [
      {
        'NIP/NIK': '19880001',
        Nama: 'Guru BK',
        'Mata Pelajaran': 'Bimbingan Konseling',
        Email: 'bk@sekolah.sch.id',
        'No HP': '081234567890',
        'Buat Akun Admin': 'YA',
        Username: 'guru.bk',
        Password: 'GuruBK123!',
      },
    ]);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="template-import-guru.xlsx"',
    );
    res
      .type(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
      .send(b);
  }

  @Post('teachers/import')
  @UseInterceptors(FileInterceptor('file'))
  async importTeachers(@UploadedFile() file: Express.Multer.File) {
    const rows = parseWorkbook(file);
    let success = 0;
    const errors: any[] = [];
    for (let i = 0; i < rows.length; i++)
      try {
        const row = rows[i],
          name = String(row.Nama ?? '').trim();
        if (!name) throw new Error('Nama kosong');
        await this.prisma.$transaction(async (tx) => {
          const emp = String(row['NIP/NIK'] ?? '').trim();
          const teacher = emp
            ? await tx.teacher.upsert({
                where: { employeeNo: emp },
                update: {
                  name,
                  subjectText: String(row['Mata Pelajaran'] ?? ''),
                  email: String(row.Email ?? ''),
                  phone: String(row['No HP'] ?? ''),
                },
                create: {
                  employeeNo: emp,
                  name,
                  subjectText: String(row['Mata Pelajaran'] ?? ''),
                  email: String(row.Email ?? ''),
                  phone: String(row['No HP'] ?? ''),
                },
              })
            : await tx.teacher.create({
                data: {
                  name,
                  subjectText: String(row['Mata Pelajaran'] ?? ''),
                  email: String(row.Email ?? ''),
                  phone: String(row['No HP'] ?? ''),
                },
              });
          if (String(row['Buat Akun Admin'] ?? '').toUpperCase() === 'YA') {
            const username = String(row.Username ?? '').trim(),
              password = String(row.Password ?? '').trim();
            if (!username || !password)
              throw new Error('Username/Password wajib');
            await tx.user.upsert({
              where: { username },
              update: {
                name,
                passwordHash: await hash(password, 12),
                role: UserRole.ADMIN,
                teacherId: teacher.id,
                isActive: true,
              },
              create: {
                username,
                name,
                passwordHash: await hash(password, 12),
                role: UserRole.ADMIN,
                teacherId: teacher.id,
                mustChangePassword: true,
              },
            });
          }
        });
        success++;
      } catch (error) {
        errors.push({
          row: i + 2,
          message: error instanceof Error ? error.message : 'Gagal',
        });
      }
    return { success, failed: errors.length, errors };
  }
}

