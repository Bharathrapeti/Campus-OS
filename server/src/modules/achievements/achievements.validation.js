import { z } from 'zod';

export const issueAchievementSchema = z.object({
  userId: z.string().min(1, 'Recipient userId is required'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().min(2, 'Category is required').max(60),
  sourceType: z.string().trim().min(2).max(60).default('Award'),
  sourceId: z.string().trim().min(1).max(120),
});

export const updateVisibilitySchema = z.object({
  isPublic: z.boolean(),
});
