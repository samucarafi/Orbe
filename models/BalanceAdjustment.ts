import mongoose, { Schema, type Model } from "mongoose";

export interface BalanceAdjustmentDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  deltaCents: number;
  effectiveAt: Date;
  note?: string;
  transferGroupId?: string;
  createdAt: Date;
  updatedAt: Date;
}


const BalanceAdjustmentSchema = new Schema<BalanceAdjustmentDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true, index: true },
    deltaCents: { type: Number, required: true },
    effectiveAt: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, maxlength: 250 },
    transferGroupId: { type: String, index: true },
  },
  { timestamps: true },
);

BalanceAdjustmentSchema.index({ userId: 1, accountId: 1, effectiveAt: 1 });

const BalanceAdjustment = (mongoose.models.BalanceAdjustment as Model<BalanceAdjustmentDocument>) || mongoose.model<BalanceAdjustmentDocument>("BalanceAdjustment", BalanceAdjustmentSchema);
export default BalanceAdjustment;
