import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx';

export function parseWorkbook(file?: Express.Multer.File) {
  if (!file) throw new BadRequestException('File wajib diunggah');
  const extension = file.originalname.toLowerCase().split('.').pop();
  if (!['xlsx', 'xls'].includes(extension ?? '')) throw new BadRequestException('Format harus .xlsx atau .xls');
  if (file.size > 10 * 1024 * 1024) throw new BadRequestException('Ukuran file maksimum 10 MB');
  const workbook = XLSX.read(file.buffer, { type: 'buffer', raw: false });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  const matrix = XLSX.utils.sheet_to_json<any[]>(firstSheet, { header: 1, defval: '', raw: false });
  const headerIndex = matrix.findIndex((row) => Array.isArray(row) && row.filter((cell) => String(cell ?? '').trim() !== '').length >= 2);
  if (headerIndex < 0) return [];
  const headers = matrix[headerIndex].map((value) => String(value ?? '').trim());
  return matrix
    .slice(headerIndex + 1)
    .filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? '']).filter(([header]) => Boolean(header))));
}

export function workbookBuffer(sheetName: string, rows: Record<string, unknown>[]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}
