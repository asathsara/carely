import { z } from "zod";

export const staffRoleEnum = z.enum(["doctor", "nurse", "pharmacist", "receptionist"]);
export type StaffRole = z.infer<typeof staffRoleEnum>;

export const createStaffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(120, "Name must not exceed 120 characters"),
    email: z.email("Please provide a valid email address"),
    role: staffRoleEnum,
    specialtyId: z
      .string()
      .uuid("Invalid specialty identifier")
      .optional()
      .or(z.literal("")),
  })
  .strict()
  .refine((data) => data.role !== "doctor" || !!data.specialtyId, {
    message: "Medical specialty is required when adding a doctor",
    path: ["specialtyId"],
  });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffStatusSchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export type UpdateStaffStatusInput = z.infer<typeof updateStaffStatusSchema>;

export interface StaffListItem {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  inviteStatus: "pending" | "claimed";
  specialty?: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
}

// Email and existing doctor specialty changes have separate ownership/workflows.
export const updateStaffDetailsSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: staffRoleEnum.optional(),
    specialtyId: z.uuid().optional(),
  })
  .strict()
  .refine((input) => input.name !== undefined || input.role !== undefined, {
    message: "Provide a name or role to update",
  });
export type UpdateStaffDetailsInput = z.infer<typeof updateStaffDetailsSchema>;
