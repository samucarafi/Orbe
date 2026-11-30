import mongoose, { Schema, type Model } from "mongoose";
export interface InvestmentValuationSnapshotDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  day: string;
  investedCents: number;
  marketValueCents: number;
  dividendsCents: number;
  netFlowsCents: number;
  createdAt: Date;
  updatedAt: Date;
}
const SnapshotSchema = new Schema<InvestmentValuationSnapshotDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  day: { type: String, required: true },
  investedCents: { type: Number, min: 0, default: 0 },
  marketValueCents: { type: Number, min: 0, default: 0 },
  dividendsCents: { type: Number, min: 0, default: 0 },
  netFlowsCents: { type: Number, default: 0 },
}, { timestamps: true });
SnapshotSchema.index({ userId: 1, day: 1 }, { unique: true });
export default (mongoose.models.InvestmentValuationSnapshot as Model<InvestmentValuationSnapshotDocument>) || mongoose.model<InvestmentValuationSnapshotDocument>("InvestmentValuationSnapshot", SnapshotSchema);
