import { z } from "zod";
import { ACCOUNT_TYPES } from "@/models/Account";


export const accountSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da conta").max(80),
  institution: z.string().trim().max(100).optional(),
  type: z.enum(ACCOUNT_TYPES),
  initialBalanceCents: z.number().int().default(0),
  currency: z.string().trim().length(3).default("BRL"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#64748b"),
  icon: z.string().trim().max(40).optional(),
});
export type AccountInput = z.infer<typeof accountSchema>;
