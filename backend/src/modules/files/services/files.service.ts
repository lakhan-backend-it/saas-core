import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../common/errors/app-error';
import { FEATURES } from '../../../common/constants/features';
import { assertWithinLimit, incrementUsage } from '../../../common/helpers/usage.helper';
import { paginate } from '../../../common/helpers/pagination.helper';
import type { PaginationQuery } from '../../../common/schemas/pagination.schema';

const MAX_BYTES = 5 * 1024 * 1024;

const publicSelect = {
  id: true,
  tenantId: true,
  uploadedById: true,
  key: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  url: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listFiles(tenantId: string, page: PaginationQuery) {
  const where = { tenantId, deletedAt: null };
  return paginate(
    page,
    () => prisma.fileObject.count({ where }),
    ({ skip, take }) =>
      prisma.fileObject.findMany({
        where,
        select: publicSelect,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      })
  );
}

export async function uploadFile(input: {
  tenantId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  contentBase64: string;
  limit: number | null | undefined;
}) {
  await assertWithinLimit(input.tenantId, FEATURES.FILE_UPLOADS, input.limit);

  const content = Buffer.from(input.contentBase64, 'base64');
  if (content.byteLength === 0) throw AppError.badRequest('Empty file');
  if (content.byteLength > MAX_BYTES) throw AppError.badRequest('File too large (max 5MB)');

  const ext = path.extname(input.fileName).slice(0, 20);
  const key = `${randomUUID()}${ext}`;
  const created = await prisma.fileObject.create({
    data: {
      tenantId: input.tenantId,
      uploadedById: input.userId,
      key,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: content.byteLength,
      content,
      url: 'pending',
    },
    select: { id: true },
  });

  return prisma.fileObject.update({
    where: { id: created.id },
    data: { url: `/api/v1/files/${created.id}/download` },
    select: publicSelect,
  });
}

export async function downloadFile(tenantId: string, id: string) {
  const row = await prisma.fileObject.findFirst({
    where: { id, tenantId, deletedAt: null },
  });
  if (!row?.content) throw AppError.notFound('File');
  return row;
}

export async function deleteFile(tenantId: string, id: string) {
  const existing = await prisma.fileObject.findFirst({
    where: { id, tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) throw AppError.notFound('File');
  return prisma.fileObject.update({
    where: { id: existing.id },
    data: { deletedAt: new Date(), content: null },
    select: publicSelect,
  });
}

export async function recordUpload(tenantId: string) {
  await incrementUsage(tenantId, FEATURES.FILE_UPLOADS, 1);
}
