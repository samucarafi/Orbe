import mongoose, { Schema, type Model } from "mongoose";
export const INVESTMENT_ASSET_TYPES = ["fixed_income", "stock", "fund", "reit", "crypto", "other"] as const;
export type InvestmentAssetType = typeof INVESTMENT_ASSET_TYPES[number];
export interface InvestmentAssetDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: InvestmentAssetType;
  institution?: string;
  ticker?: string;
  marketValueCents?: number;
  investedCents: number;
  active: boolean;
  quantity?: number;
  averagePriceCents?: number;
  fixedIncomeIndex?: "cdi" | "selic" | "ipca" | "prefixado" | "igpm";
  fixedIncomeRate?: number;
  maturityDate?: Date;
  treasurySymbol?: string;
  lastQuoteAt?: Date;
  referencePriceCents?: number;
  createdAt: Date;
  updatedAt: Date;
}
const AssetSchema = new Schema<InvestmentAssetDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  type: { type: String, enum: INVESTMENT_ASSET_TYPES, required: true },
  institution: { type: String, trim: true, maxlength: 80 },
  ticker: { type: String, trim: true, uppercase: true, maxlength: 16 },
  marketValueCents: { type: Number, min: 0 },
  investedCents: { type: Number, min: 0, default: 0 },
  active: { type: Boolean, default: true },
  quantity: { type: Number, min: 0, default: 0 },
  averagePriceCents: { type: Number, min: 0 },
  fixedIncomeIndex: { type: String, enum: ["cdi", "selic", "ipca", "prefixado", "igpm"] },
  fixedIncomeRate: { type: Number, min: 0 },
  maturityDate: { type: Date },
  treasurySymbol: { type: String, trim: true, maxlength: 80 },
  lastQuoteAt: { type: Date },
  referencePriceCents: { type: Number, min: 0 },
}, { timestamps: true });
AssetSchema.index({ userId: 1, active: 1, name: 1 });
export default (mongoose.models.InvestmentAsset as Model<InvestmentAssetDocument>) || mongoose.model<InvestmentAssetDocument>("InvestmentAsset", AssetSchema);
