import mongoose, { Schema, type Model } from "mongoose";

export type PlanningAllocationMode = "amount" | "percent";
export interface PlanningAllocation {
  categoryId: mongoose.Types.ObjectId;
  mode: PlanningAllocationMode;
  amountCents: number;
  percentageBps: number;
}
export interface PlanningPlanDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  month: string;
  incomeMode: "fixed" | "variable";
  incomeCents: number;
  investmentMode: PlanningAllocationMode;
  investmentAmountCents: number;
  investmentPercentageBps: number;
  allocations: PlanningAllocation[];
  createdAt: Date;
  updatedAt: Date;
}
const AllocationSchema = new Schema<PlanningAllocation>({
  categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
  mode: { type: String, enum: ["amount", "percent"], required: true },
  amountCents: { type: Number, min: 0, default: 0 },
  percentageBps: { type: Number, min: 0, max: 10000, default: 0 },
}, { _id: false });
const PlanningPlanSchema = new Schema<PlanningPlanDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  incomeMode: { type: String, enum: ["fixed", "variable"], default: "fixed", required: true },
  incomeCents: { type: Number, min: 0, required: true, default: 0 },
  investmentMode: { type: String, enum: ["amount", "percent"], default: "amount" },
  investmentAmountCents: { type: Number, min: 0, default: 0 },
  investmentPercentageBps: { type: Number, min: 0, max: 10000, default: 0 },
  allocations: { type: [AllocationSchema], default: [] },
}, { timestamps: true });
PlanningPlanSchema.index({ userId: 1, month: 1 }, { unique: true });
export default (mongoose.models.PlanningPlan as Model<PlanningPlanDocument>) || mongoose.model<PlanningPlanDocument>("PlanningPlan", PlanningPlanSchema);
