import { z } from 'zod';

const eligibilitySchema = z
  .object({
    departmentIds: z.array(z.string().min(1)).max(20).optional(),
    academicYears: z.array(z.coerce.number().int().min(1).max(6)).max(6).optional(),
    clubOnly: z.boolean().optional(),
  })
  .optional()
  .nullable();

function validateEventDates(data, ctx) {
  if (data.startAt && data.endAt && new Date(data.endAt) <= new Date(data.startAt)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Event end time must be after start time',
      path: ['endAt'],
    });
  }
  if (
    data.registrationDeadline &&
    data.endAt &&
    new Date(data.registrationDeadline) > new Date(data.endAt)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Registration deadline cannot be after event end time',
      path: ['registrationDeadline'],
    });
  }
}

export const createEventSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
    category: z.string().trim().min(2, 'Category is required').max(60),
    venue: z.string().trim().min(2, 'Venue is required').max(160),
    departmentId: z.string().min(1).nullable().optional(),
    clubId: z.string().min(1).nullable().optional(),
    rules: z.string().trim().max(2000).nullable().optional(),
    eligibilityJson: eligibilitySchema,
    capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(5000),
    waitlistEnabled: z.boolean().optional().default(false),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    registrationDeadline: z.coerce.date(),
  })
  .superRefine(validateEventDates);

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    venue: z.string().trim().min(2).max(160).optional(),
    departmentId: z.string().min(1).nullable().optional(),
    rules: z.string().trim().max(2000).nullable().optional(),
    eligibilityJson: eligibilitySchema,
    capacity: z.coerce.number().int().min(1).max(5000).optional(),
    waitlistEnabled: z.boolean().optional(),
    startAt: z.coerce.date().optional(),
    endAt: z.coerce.date().optional(),
    registrationDeadline: z.coerce.date().optional(),
  })
  .superRefine(validateEventDates);

export const listEventsQuerySchema = z.object({
  scope: z.enum(['discover', 'mine', 'pending', 'all']).default('discover'),
  category: z.string().trim().max(60).optional(),
  search: z.string().trim().max(100).optional(),
  upcomingOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const rejectEventSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a rejection reason').max(500),
});

export const checkInSchema = z.object({
  token: z.string().trim().min(10, 'Valid check-in token is required').max(256),
});

export const issueCertificatesSchema = z.object({
  userIds: z.array(z.string().min(1)).max(500).optional(),
});
