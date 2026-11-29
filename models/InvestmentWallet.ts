import mongoose, { Schema, type Model } from "mongoose";
export interface InvestmentWalletDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  availableCents: number;
  createdAt: Date;
  updatedAt: Date;
}
const WalletSchema = new Schema<InvestmentWalletDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  availableCents: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true });
export default (mongoose.models.InvestmentWallet as Model<InvestmentWalletDocument>) || mongoose.model<InvestmentWalletDocument>("InvestmentWallet", WalletSchema);
