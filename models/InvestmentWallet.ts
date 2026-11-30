import mongoose, { Schema, type Model } from "mongoose";
export interface InvestmentWalletDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  availableCents: number;
  allocationTargets?: { scope: "type" | "asset"; key: string; groupKey?: string; targetPercent: number }[];
  createdAt: Date;
  updatedAt: Date;
}
const WalletSchema = new Schema<InvestmentWalletDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  availableCents: { type: Number, required: true, min: 0, default: 0 },
  allocationTargets: { type: [{ scope: { type: String, enum: ["type", "asset"], required: true }, key: { type: String, required: true, maxlength: 80 }, groupKey: { type: String, maxlength: 80 }, targetPercent: { type: Number, min: 0, max: 100, required: true } }], default: [] },
}, { timestamps: true });
export default (mongoose.models.InvestmentWallet as Model<InvestmentWalletDocument>) || mongoose.model<InvestmentWalletDocument>("InvestmentWallet", WalletSchema);
