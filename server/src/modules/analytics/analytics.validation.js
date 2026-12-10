import { z } from 'zod';

export const analyticsQuerySchema = z.object({
  departmentId: z.string().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  format: z.enum(['json', 'csv']).optional().default('json'),
});

export const auditLogQuerySchema = z.object({
  action: z.string().trim().max(80).optional(),
  targetType: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
