import { z } from "zod";
import { TRANSACTION_TYPES, TRANSACTION_STATUSES } from "@/models/Transaction";
export const transactionSchema = z.object({
  description: z.string().trim().min(1, "Informe a descrição").max(120),
  type: z.enum(TRANSACTION_TYPES),
  status: z.enum(TRANSACTION_STATUSES).default("pending"),
  amountCents: z.number().int().positive("O valor deve ser maior que zero"),
  accountId: z.string().min(1, "Selecione uma conta"),
  categoryId: z.string().min(1, "Selecione uma categoria"),
  date: z.coerce.date(),
  notes: z.string().trim().max(500).optional(),
});
export type TransactionInput = z.infer<typeof transactionSchema>;
