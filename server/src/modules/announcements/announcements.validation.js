import { z } from 'zod';

export const audienceRuleSchema = z
  .object({
    audienceType: z.enum(['ALL', 'STUDENTS', 'FACULTY', 'DEPARTMENT', 'ACADEMIC_YEAR', 'CLUB']),
    departmentId: z.string().min(1).nullable().optional(),
    academicYear: z.coerce.number().int().min(1).max(6).nullable().optional(),
    clubId: z.string().min(1).nullable().optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.audienceType === 'DEPARTMENT' && !rule.departmentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'departmentId is required for DEPARTMENT audience targeting',
        path: ['departmentId'],
      });
    }
    if (rule.audienceType === 'ACADEMIC_YEAR' && !rule.academicYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'academicYear is required for ACADEMIC_YEAR audience targeting',
        path: ['academicYear'],
      });
    }
    if (rule.audienceType === 'CLUB' && !rule.clubId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'clubId is required for CLUB audience targeting',
        path: ['clubId'],
      });
    }
  });

function validateDates(data, ctx) {
  if (data.publishAt && data.expiresAt && new Date(data.expiresAt) <= new Date(data.publishAt)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Expiry date must be after publish date',
      path: ['expiresAt'],
    });
  }
}

export const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
    body: z.string().trim().min(10, 'Body must be at least 10 characters').max(5000),
    category: z.string().trim().min(2, 'Category is required').max(60),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
    publishAt: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
    audiences: z
      .array(audienceRuleSchema)
      .min(1, 'At least one target audience is required')
      .max(10),
  })
  .superRefine(validateDates);

export const updateAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    body: z.string().trim().min(10).max(5000).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    publishAt: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
    audiences: z.array(audienceRuleSchema).min(1).max(10).optional(),
  })
  .superRefine(validateDates);

export const listAnnouncementsQuerySchema = z.object({
  scope: z.enum(['feed', 'mine', 'pending', 'all']).default('feed'),
  category: z.string().trim().max(60).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const approveAnnouncementSchema = z.object({
  publishNow: z.boolean().optional().default(false),
});

export const rejectAnnouncementSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a rejection reason').max(500),
});
