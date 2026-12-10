import { z } from 'zod';

export const createClubSchema = z.object({
  name: z.string().trim().min(2, 'Club name must be at least 2 characters').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  category: z.string().trim().min(2, 'Category is required').max(60),
  departmentId: z.string().min(1).nullable().optional(),
  facultyAdvisorId: z.string().min(1).nullable().optional(),
  contactPolicy: z.string().trim().max(500).nullable().optional(),
  membershipRules: z.string().trim().max(1000).nullable().optional(),
});

export const updateClubSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(10).max(3000).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    contactPolicy: z.string().trim().max(500).nullable().optional(),
    membershipRules: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update club profile',
  });

export const listClubsQuerySchema = z.object({
  scope: z.enum(['discover', 'mine', 'pending', 'all']).default('discover'),
  category: z.string().trim().max(60).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const assignCoordinatorSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

export const createPositionSchema = z.object({
  title: z.string().trim().min(2, 'Position title is required').max(80),
  description: z.string().trim().max(400).nullable().optional(),
});

export const applicationDecisionSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT']),
  positionId: z.string().min(1).nullable().optional(),
});

export const updateMemberSchema = z
  .object({
    positionId: z.string().min(1).nullable().optional(),
    status: z.enum(['ACTIVE', 'LEFT']).optional(),
  })
  .refine((data) => data.positionId !== undefined || data.status !== undefined, {
    message: 'Provide positionId or status to update member',
  });
