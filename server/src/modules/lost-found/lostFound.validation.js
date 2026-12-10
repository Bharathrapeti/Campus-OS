import { z } from 'zod';

export const createLostFoundSchema = z.object({
  type: z.enum(['LOST', 'FOUND']),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  category: z.string().trim().min(2, 'Category is required').max(60),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  location: z.string().trim().min(2, 'Location is required').max(160),
  incidentDate: z.coerce.date(),
});

export const listLostFoundQuerySchema = z.object({
  scope: z.enum(['public', 'mine', 'moderation']).default('public'),
  type: z.enum(['LOST', 'FOUND']).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(['OPEN', 'CLAIMED', 'RESOLVED', 'REMOVED', 'ARCHIVED']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createClaimSchema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Provide specific identifying details to verify ownership')
    .max(1000),
});

export const claimDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'COMPLETED']),
});

export const moderateItemSchema = z.object({
  status: z.enum(['OPEN', 'REMOVED', 'ARCHIVED']),
  reason: z.string().trim().max(300).optional(),
});
