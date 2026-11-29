import mongoose, { Schema, type Model } from "mongoose";
export interface FinancialCardDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId; name: string; brand: string; lastFour: string;
  limitCents: number; closingDay: number; dueDay: number; color: string; active: boolean;
  createdAt: Date; updatedAt: Date;
}
const FinancialCardSchema = new Schema<FinancialCardDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  brand: { type: String, required: true, enum: ["Visa", "Mastercard", "Elo", "American Express", "Hipercard", "Outro"] },
  lastFour: { type: String, required: true, match: /^\d{4}$/ },
  limitCents: { type: Number, required: true, min: 1 },
  closingDay: { type: Number, required: true, min: 1, max: 31 },
  dueDay: { type: Number, required: true, min: 1, max: 31 },
  color: { type: String, default: "#334155", match: /^#[0-9A-Fa-f]{6}$/ },
  active: { type: Boolean, default: true },
}, { timestamps: true });
FinancialCardSchema.index({ userId: 1, active: 1, createdAt: -1 });
export default (mongoose.models.FinancialCard as Model<FinancialCardDocument>) || mongoose.model<FinancialCardDocument>("FinancialCard", FinancialCardSchema);
