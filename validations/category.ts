import { z } from "zod";
import { CATEGORY_TYPES } from "@/models/Category";


export const categorySchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da categoria").max(50),
  type: z.enum(CATEGORY_TYPES),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#64748b"),
  icon: z.string().trim().max(40).optional(),
});
export type CategoryInput = z.infer<typeof categorySchema>;
