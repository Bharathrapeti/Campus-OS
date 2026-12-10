import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function listDepartments({ includeInactive = false } = {}) {
  return prisma.department.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      code: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function createDepartment(actorId, input, meta = {}) {
  const existing = await prisma.department.findFirst({
    where: {
      OR: [
        { name: { equals: input.name, mode: 'insensitive' } },
        { code: { equals: input.code, mode: 'insensitive' } },
      ],
    },
  });

  if (existing) {
    throw new AppError('A department with this name or code already exists', {
      statusCode: 409,
      code: 'DEPARTMENT_ALREADY_EXISTS',
    });
  }

  return prisma.$transaction(async (tx) => {
    const department = await tx.department.create({
      data: {
        name: input.name,
        code: input.code,
        isActive: input.isActive ?? true,
      },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'DEPARTMENT_CREATED',
        targetType: 'Department',
        targetId: department.id,
        metadata: { name: department.name, code: department.code },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return department;
  });
}

export async function updateDepartment(actorId, departmentId, input, meta = {}) {
  const existing = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!existing) {
    throw new AppError('Department not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (input.name || input.code) {
    const conflict = await prisma.department.findFirst({
      where: {
        id: { not: departmentId },
        OR: [
          ...(input.name ? [{ name: { equals: input.name, mode: 'insensitive' } }] : []),
          ...(input.code ? [{ code: { equals: input.code, mode: 'insensitive' } }] : []),
        ],
      },
    });
    if (conflict) {
      throw new AppError('Another department already uses that name or code', {
        statusCode: 409,
        code: 'DEPARTMENT_ALREADY_EXISTS',
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.department.update({
      where: { id: departmentId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'DEPARTMENT_UPDATED',
        targetType: 'Department',
        targetId: departmentId,
        metadata: input,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}
