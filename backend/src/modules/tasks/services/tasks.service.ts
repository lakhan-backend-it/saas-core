import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../common/errors/app-error';
import { paginate } from '../../../common/helpers/pagination.helper';
import type { PaginationQuery } from '../../../common/schemas/pagination.schema';

export async function listTasks(tenantId: string, page: PaginationQuery, projectId?: string) {
  const where = {
    tenantId,
    deletedAt: null,
    ...(projectId ? { projectId } : {}),
  };
  return paginate(
    page,
    () => prisma.task.count({ where }),
    ({ skip, take }) =>
      prisma.task.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      })
  );
}

export async function createTask(
  tenantId: string,
  input: { projectId: string; title: string; description?: string }
) {
  const project = await prisma.project.findFirst({
    where: { id: input.projectId, tenantId, deletedAt: null },
  });
  if (!project) throw AppError.notFound('Project');

  return prisma.task.create({
    data: {
      tenantId,
      projectId: input.projectId,
      title: input.title,
      description: input.description,
    },
  });
}

export async function updateTask(
  tenantId: string,
  id: string,
  input: { title?: string; description?: string; isDone?: boolean; isActive?: boolean }
) {
  const existing = await prisma.task.findFirst({ where: { id, tenantId, deletedAt: null } });
  if (!existing) throw AppError.notFound('Task');
  return prisma.task.update({ where: { id }, data: input });
}

export async function deleteTask(tenantId: string, id: string) {
  const existing = await prisma.task.findFirst({ where: { id, tenantId, deletedAt: null } });
  if (!existing) throw AppError.notFound('Task');
  return prisma.task.update({
    where: { id },
    data: { deletedAt: new Date(), isActive: false },
  });
}
