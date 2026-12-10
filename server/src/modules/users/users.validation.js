import { z } from 'zod';

export const onboardingSchema = z.discriminatedUnion('profileType', [
  z.object({
    profileType: z.literal('STUDENT'),
    departmentId: z.string().min(1, 'Department is required'),
    studentIdentifier: z.string().trim().min(2, 'Student ID is required').max(64),
    academicYear: z.coerce.number().int().min(1).max(6),
    programme: z.string().trim().min(2).max(120),
    bio: z.string().trim().max(500).optional(),
    interests: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
    skills: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  }),
  z.object({
    profileType: z.literal('FACULTY'),
    departmentId: z.string().min(1, 'Department is required'),
    employeeIdentifier: z.string().trim().min(2, 'Employee ID is required').max(64),
    designation: z.string().trim().min(2).max(120),
    officeLocation: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(500).optional(),
  }),
]);

// Strict schema enforces field-level permissions: restricted fields are rejected.
export const updateOwnProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    bio: z.string().trim().max(500).nullable().optional(),
    interests: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    skills: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
    officeLocation: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export const listUsersQuerySchema = z.object({
  departmentId: z.string().min(1).optional(),
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'DISABLED', 'REJECTED']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listStudentsQuerySchema = z.object({
  departmentId: z.string().min(1).optional(),
  academicYear: z.coerce.number().int().min(1).max(6).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateUserStatusSchema = z.object({
  accountStatus: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'DISABLED', 'REJECTED']),
  reason: z.string().trim().max(300).optional(),
});

export const updateUserRolesSchema = z.object({
  roles: z
    .array(
      z.object({
        roleName: z.enum([
          'STUDENT',
          'FACULTY',
          'CLUB_COORDINATOR',
          'DEPARTMENT_ADMIN',
          'SUPER_ADMIN',
        ]),
        departmentId: z.string().min(1).nullable().optional(),
        clubId: z.string().min(1).nullable().optional(),
      })
    )
    .min(1, 'At least one role assignment is required'),
});
