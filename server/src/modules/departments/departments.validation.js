import { z } from 'zod';

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Department code must be at least 2 characters')
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/, 'Department code may only contain letters, numbers, - and _')
    .transform((val) => val.toUpperCase()),
  isActive: z.boolean().optional().default(true),
});

export const updateDepartmentSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    code: z
      .string()
      .trim()
      .min(2)
      .max(16)
      .regex(/^[A-Za-z0-9_-]+$/, 'Department code may only contain letters, numbers, - and _')
      .transform((val) => val.toUpperCase())
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update a department',
  });
