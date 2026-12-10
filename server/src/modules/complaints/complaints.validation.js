import { z } from 'zod';

export const COMPLAINT_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_FOR_STUDENT',
  'RESOLVED',
  'REJECTED',
  'REOPENED',
  'CLOSED',
];

export const createComplaintSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(80),
  departmentId: z.string().min(1).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().min(15, 'Please provide at least 15 characters').max(4000),
  privacyLevel: z.enum(['CONFIDENTIAL', 'ANONYMOUS_TO_DEPARTMENT']).default('CONFIDENTIAL'),
});

export const listComplaintsQuerySchema = z.object({
  scope: z.enum(['mine', 'assigned', 'department', 'all']).optional(),
  status: z.enum(COMPLAINT_STATUSES).optional(),
  departmentId: z.string().min(1).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const assignComplaintSchema = z.object({
  assigneeId: z.string().min(1, 'Assignee user ID is required'),
  departmentId: z.string().min(1).optional(),
});

export const addCommentSchema = z.object({
  body: z.string().trim().min(2, 'Comment cannot be empty').max(2000),
  isInternal: z.boolean().optional().default(false),
});

export const updateComplaintStatusSchema = z
  .object({
    status: z.enum(COMPLAINT_STATUSES),
    note: z.string().trim().max(500).optional(),
    resolutionSummary: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'REJECTED' && (!data.note || data.note.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A reason note is required when rejecting a complaint',
        path: ['note'],
      });
    }
    if (
      data.status === 'RESOLVED' &&
      (!data.resolutionSummary || data.resolutionSummary.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide a resolution summary when resolving a complaint',
        path: ['resolutionSummary'],
      });
    }
  });
