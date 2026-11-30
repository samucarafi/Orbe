import mongoose, { Schema, type Model } from "mongoose";
export interface InvestmentContributionDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  amountCents: number;
  date: Date;
  status: "pending" | "settled";
  notes?: string;
  recurringRuleId?: mongoose.Types.ObjectId;
  occurrenceKey?: string;
  transactionId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const SchemaDef = new Schema<InvestmentContributionDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true, index: true },
  amountCents: { type: Number, required: true, min: 1 },
  date: { type: Date, required: true },
  status: { type: String, enum: ["pending", "settled"], default: "pending", required: true },
  notes: { type: String, trim: true, maxlength: 250 },
  recurringRuleId: { type: Schema.Types.ObjectId, ref: "InvestmentRecurringRule", index: true },
  occurrenceKey: { type: String },
  transactionId: { type: Schema.Types.ObjectId, ref: "Transaction", index: true },
}, { timestamps: true });
SchemaDef.index({ userId: 1, date: -1 });
SchemaDef.index({ recurringRuleId: 1, occurrenceKey: 1 }, { unique: true, sparse: true });
export default (mongoose.models.InvestmentContribution as Model<InvestmentContributionDocument>) || mongoose.model<InvestmentContributionDocument>("InvestmentContribution", SchemaDef);
