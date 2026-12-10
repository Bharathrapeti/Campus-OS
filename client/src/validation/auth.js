import { z } from 'zod';

export const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid college email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerFormSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid college email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters'),
});

export function extractZodFieldErrors(zodError) {
  const flattened = zodError.flatten().fieldErrors;
  const result = {};
  for (const [key, messages] of Object.entries(flattened)) {
    if (messages?.length) {
      result[key] = messages[0];
    }
  }
  return result;
}
