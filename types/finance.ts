import type { TransactionStatus, TransactionType } from "@/models/Transaction";

export type AccountOption = {
  id: string;
  name: string;
  isArchived?: boolean;
};

export type TransactionOption = {
  id: string;
  name: string;
  type: TransactionType;
};

export type TransactionFormData = {
  id?: string;
  description: string;
  type: TransactionType;
  amountCents: number;
  accountId: string;
  categoryId: string;
  date: string;
  status: TransactionStatus;
  notes?: string;
  mode?: "single" | "installment" | "recurring";
};
