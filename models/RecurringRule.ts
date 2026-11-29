import mongoose, { Schema, type Model } from "mongoose";
import { TRANSACTION_TYPES, TRANSACTION_STATUSES, type TransactionType, type TransactionStatus } from "./Transaction";
export type RecurrenceInterval = "weekly" | "fortnightly" | "monthly" | "yearly";
export interface RecurringRuleDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  type: TransactionType;
  description: string;
  amountCents: number;
  startDate: string;
  status: TransactionStatus;
  notes?: string;
  interval: RecurrenceInterval;
  active: boolean;
  settledOccurrences: string[];
  skippedOccurrences: string[];
  createdAt: Date;
  updatedAt: Date;
}
const RecurringRuleSchema = new Schema<RecurringRuleDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
  type: { type: String, enum: TRANSACTION_TYPES, required: true },
  description: { type: String, trim: true, required: true, maxlength: 120 },
  amountCents: { type: Number, required: true, min: 1 },
  startDate: { type: String, required: true },
  status: { type: String, enum: TRANSACTION_STATUSES, default: "pending", required: true },
  notes: { type: String, trim: true, maxlength: 500 },
  interval: { type: String, enum: ["weekly", "fortnightly", "monthly", "yearly"], default: "monthly", required: true },
  active: { type: Boolean, default: true, index: true },
  settledOccurrences: { type: [String], default: [] },
  skippedOccurrences: { type: [String], default: [] },
}, { timestamps: true });
RecurringRuleSchema.index({ userId: 1, active: 1, startDate: 1 });
const RecurringRule = (mongoose.models.RecurringRule as Model<RecurringRuleDocument>) || mongoose.model<RecurringRuleDocument>("RecurringRule", RecurringRuleSchema);
export default RecurringRule;
