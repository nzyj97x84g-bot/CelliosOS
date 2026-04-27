/**
 * Purpose:
 *   Defines starter validation schemas for module inputs.
 *
 * Architecture:
 *   Domain layer schema definitions for server-side validation.
 *
 * Notes:
 *   Server validation is authoritative.
 */
import { z } from "zod";

export const createExampleSchema = z.object({
  name: z.string().min(1, "Name is required"),
});

export type CreateExampleInput = z.infer<typeof createExampleSchema>;
