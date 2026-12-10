import { z } from 'zod';

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid application URL')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Application URL must use http:// or https://');

export const OPPORTUNITY_TYPES = [
  'INTERNSHIP',
  'HACKATHON',
  'SCHOLARSHIP',
  'RESEARCH',
  'WORKSHOP',
  'OTHER',
];

export const APPLICATION_STATUSES = [
  'SAVED',
  'APPLIED',
  'INTERVIEWING',
  'OFFERED',
  'REJECTED',
  'WITHDRAWN',
];

export const createOpportunitySchema = z.object({
  provider: z.string().trim().min(2, 'Provider is required').max(120),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  type: z.enum(OPPORTUNITY_TYPES),
  departmentId: z.string().min(1).nullable().optional(),
  eligibilityNotes: z.string().trim().max(500).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  isRemote: z.boolean().optional().default(false),
  applicationUrl: safeHttpUrlSchema,
  deadline: z.coerce.date(),
  requiredSkills: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

export const updateOpportunitySchema = z.object({
  provider: z.string().trim().min(2).max(120).optional(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  type: z.enum(OPPORTUNITY_TYPES).optional(),
  departmentId: z.string().min(1).nullable().optional(),
  eligibilityNotes: z.string().trim().max(500).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  isRemote: z.boolean().optional(),
  applicationUrl: safeHttpUrlSchema.optional(),
  deadline: z.coerce.date().optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
});

export const listOpportunitiesQuerySchema = z.object({
  scope: z.enum(['browse', 'recommended', 'bookmarks', 'mine', 'pending', 'all']).default('browse'),
  type: z.enum(OPPORTUNITY_TYPES).optional(),
  isRemote: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  skill: z.string().trim().max(50).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const upsertApplicationSchema = z.object({
  status: z.enum(APPLICATION_STATUSES).default('APPLIED'),
  notes: z.string().trim().max(1000).nullable().optional(),
});
