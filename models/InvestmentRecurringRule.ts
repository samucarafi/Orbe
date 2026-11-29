import mongoose, { Schema, type Model } from "mongoose";
export type InvestmentRecurrenceInterval = "weekly" | "fortnightly" | "monthly" | "yearly";
export interface InvestmentRecurringRuleDocument extends mongoose.Document {
 userId: mongoose.Types.ObjectId; accountId: mongoose.Types.ObjectId; amountCents: number;
 startDate: string; interval: InvestmentRecurrenceInterval; notes?: string; active: boolean;
 createdAt: Date; updatedAt: Date;
}
const RuleSchema = new Schema<InvestmentRecurringRuleDocument>({
 userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
 accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
 amountCents: { type: Number, required: true, min: 1 },
 startDate: { type: String, required: true },
 interval: { type: String, enum: ["weekly", "fortnightly", "monthly", "yearly"], required: true },
 notes: { type: String, trim: true, maxlength: 250 },
 active: { type: Boolean, default: true, index: true },
}, { timestamps: true });
RuleSchema.index({ userId: 1, active: 1, startDate: 1 });
export default (mongoose.models.InvestmentRecurringRule as Model<InvestmentRecurringRuleDocument>) || mongoose.model<InvestmentRecurringRuleDocument>("InvestmentRecurringRule", RuleSchema);
