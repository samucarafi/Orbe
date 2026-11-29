// Legacy model: kept to preserve existing goal documents; the active product flow is Planning.
import mongoose, { Schema, type Model } from "mongoose";
export interface FinancialGoalDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId; name: string; description?: string; targetCents: number;
  savedCents: number; deadline?: Date; color: string; active: boolean; createdAt: Date; updatedAt: Date;
}
const FinancialGoalSchema = new Schema<FinancialGoalDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 240 },
  targetCents: { type: Number, required: true, min: 1 },
  savedCents: { type: Number, default: 0, min: 0 },
  deadline: { type: Date }, color: { type: String, default: "#0f766e", match: /^#[0-9A-Fa-f]{6}$/ },
  active: { type: Boolean, default: true },
}, { timestamps: true });
FinancialGoalSchema.index({ userId: 1, active: 1, deadline: 1 });
export default (mongoose.models.FinancialGoal as Model<FinancialGoalDocument>) || mongoose.model<FinancialGoalDocument>("FinancialGoal", FinancialGoalSchema);
