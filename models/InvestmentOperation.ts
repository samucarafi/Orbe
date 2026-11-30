import mongoose, { Schema, type Model } from "mongoose";
export type InvestmentOperationKind = "allocation" | "redemption" | "withdrawal" | "dividend" | "capital_gain";
export interface InvestmentOperationDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  kind: InvestmentOperationKind;
  amountCents: number;
  date: Date;
  assetId?: mongoose.Types.ObjectId;
  accountId?: mongoose.Types.ObjectId;
  notes?: string;
  quantity?: number;
  unitPriceCents?: number;
  feesCents?: number;
  indexer?: string;
  ratePercent?: number;
  createdAt: Date;
  updatedAt: Date;
}
const OperationSchema = new Schema<InvestmentOperationDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  kind: { type: String, enum: ["allocation", "redemption", "withdrawal", "dividend", "capital_gain"], required: true },
  amountCents: { type: Number, required: true, min: 1 },
  date: { type: Date, required: true },
  assetId: { type: Schema.Types.ObjectId, ref: "InvestmentAsset" },
  accountId: { type: Schema.Types.ObjectId, ref: "Account" },
  notes: { type: String, trim: true, maxlength: 250 },
  quantity: { type: Number, min: 0 },
  unitPriceCents: { type: Number, min: 0 },
  feesCents: { type: Number, min: 0 },
  indexer: { type: String, trim: true, maxlength: 20 },
  ratePercent: { type: Number, min: 0 },
}, { timestamps: true });
OperationSchema.index({ userId: 1, date: -1 });
OperationSchema.index({ userId: 1, assetId: 1, kind: 1 });
export default (mongoose.models.InvestmentOperation as Model<InvestmentOperationDocument>) || mongoose.model<InvestmentOperationDocument>("InvestmentOperation", OperationSchema);
