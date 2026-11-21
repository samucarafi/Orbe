import mongoose, { Schema, type Model } from "mongoose";

export const TRANSACTION_TYPES = ["income", "expense"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export const TRANSACTION_STATUSES = ["settled", "realized", "pending"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
export const TRANSACTION_MODES = ["single", "installment", "recurring"] as const;
export type TransactionMode = (typeof TRANSACTION_MODES)[number];

export interface TransactionDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  type: TransactionType;
  description: string;
  amountCents: number;
  date: Date;
  status: TransactionStatus;
  notes?: string;
  groupId?: string;
  mode?: TransactionMode;
  installmentNumber?: number;
  installmentCount?: number;
  recurrenceInterval?: string;
  recurrenceIndex?: number;
  recurrenceRuleId?: mongoose.Types.ObjectId;
  recurrenceDateKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<TransactionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    type: { type: String, enum: TRANSACTION_TYPES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    amountCents: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    status: { type: String, enum: TRANSACTION_STATUSES, default: "settled", required: true },
    notes: { type: String, trim: true, maxlength: 500 },
    groupId: { type: String, index: true },
    mode: { type: String, enum: TRANSACTION_MODES, default: "single" },
    installmentNumber: { type: Number, min: 1 },
    installmentCount: { type: Number, min: 1 },
    recurrenceInterval: { type: String },
    recurrenceIndex: { type: Number, min: 1 },
    recurrenceRuleId: { type: Schema.Types.ObjectId, ref: "RecurringRule", index: true },
    recurrenceDateKey: { type: String },
  },
  { timestamps: true },
);
TransactionSchema.index({ userId: 1, date: -1 });
TransactionSchema.index({ userId: 1, accountId: 1, date: -1 });
TransactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
TransactionSchema.index({ userId: 1, status: 1, date: 1 });
TransactionSchema.index({ userId: 1, recurrenceRuleId: 1, recurrenceDateKey: 1 }, { unique: true, partialFilterExpression: { recurrenceRuleId: { $exists: true }, recurrenceDateKey: { $exists: true } } });
const Transaction = (mongoose.models.Transaction as Model<TransactionDocument>) || mongoose.model<TransactionDocument>("Transaction", TransactionSchema);
export default Transaction;
