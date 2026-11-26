import { z } from "zod";

export const loginSchema = z
  .object({
    email: z.string().trim().email("Valid email is required").max(255),
    password: z.string().min(1, "Password is required").max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(128),
    newPassword: z.string().min(10, "Password must be at least 10 characters").max(128),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
